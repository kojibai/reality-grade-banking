import {afterEach,expect,it,vi} from 'vitest';
import {relayNativeAccount} from '../server/native-account';
const uid='11111111-1111-4111-8111-111111111111',sessionId='cs_test_upgrade12345678',sessionCookie='receiz_session='+('signed-session.'.repeat(4));
const original=' { "keyId":"synthetic-public-proof", "signatureB64Url":"not-live" } ';
const request=(body:Record<string,unknown>,origin='https://bankeiz.com')=>new Request('https://bankeiz.com/api/bank/native/twin-upgrade',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({accountUid:uid,continuation:original,...body})});
afterEach(()=>vi.unstubAllGlobals());
it('uses only the fresh same-account Receiz session for canonical subscription checkout, without exposing it',async()=>{
 const fetcher=vi.fn<typeof fetch>(async(url,init)=>{
  const headers=new Headers(init?.headers);expect(init?.redirect).toBe('error');expect(init?.credentials).toBe('omit');expect(headers.has('authorization')).toBe(false);
  if(String(url).endsWith('/api/auth/receiz-id/continue')){expect(headers.has('cookie')).toBe(false);expect(init?.body).toBe(original);return Response.json({ok:true,session:{uid,plan:'free',entitlementPlan:'free'}},{headers:{'set-cookie':sessionCookie+'; Path=/; HttpOnly; Secure; SameSite=Lax'}});}
  if(String(url).endsWith('/api/stripe/billing/summary'))return Response.json({ok:true,summary:null});
  expect(String(url)).toBe('https://receiz.com/api/stripe/checkout');expect(headers.get('cookie')).toBe(sessionCookie);expect(JSON.parse(String(init?.body))).toEqual({plan:'business',interval:'year',uiMode:'embedded',bankeizReturnOrigin:'https://bankeiz.com'});
  return Response.json({ok:true,mode:'embedded',clientSecret:sessionId+'_secret_fixture',sessionId});
 });vi.stubGlobal('fetch',fetcher);
 const reply=await relayNativeAccount(request({action:'checkout',interval:'year'}));expect(reply.status).toBe(200);expect(reply.headers.get('set-cookie')).toBeNull();expect(reply.headers.get('cache-control')).toBe('no-store');const raw=await reply.text();expect(raw).not.toContain('signed-session');expect(JSON.parse(raw)).toEqual({ok:true,accountUid:uid,twinAccess:false,checkout:{sessionId,clientSecret:sessionId+'_secret_fixture',interval:'year'}});expect(fetcher).toHaveBeenCalledTimes(3);
});
it.each(['wrong-owner','no-fresh-cookie','signin-refused'])('refuses %s before any checkout',async mode=>{
 const fetcher=vi.fn<typeof fetch>(async()=>Response.json({ok:mode!=='signin-refused',session:{uid:mode==='wrong-owner'?'22222222-2222-4222-8222-222222222222':uid,plan:'free'}},{status:mode==='signin-refused'?403:200,headers:mode==='no-fresh-cookie'?{}:{'set-cookie':sessionCookie+'; HttpOnly; Secure'}}));vi.stubGlobal('fetch',fetcher);
 expect((await relayNativeAccount(request({action:'checkout',interval:'month'}))).status).toBeGreaterThanOrEqual(400);expect(fetcher).toHaveBeenCalledTimes(1);
});
it('rejects foreign origins and unsupported plans before any upstream work',async()=>{
 const fetcher=vi.fn<typeof fetch>();vi.stubGlobal('fetch',fetcher);
 const ambient=request({action:'checkout',interval:'month'});ambient.headers.set('cookie','private-bank-cookie');
 for(const entry of [ambient,request({action:'checkout',interval:'month'},'https://foreign.example'),request({action:'checkout',interval:'month',plan:'enterprise'}),request({action:'checkout',interval:'weekly'})])expect((await relayNativeAccount(entry)).status).toBeGreaterThanOrEqual(400);
 expect(fetcher).not.toHaveBeenCalled();
});
it.each(['business','pro','enterprise'])('recognizes an existing %s entitlement without starting another subscription',async entitlementPlan=>{
 const fetcher=vi.fn<typeof fetch>(async()=>Response.json({ok:true,session:{uid,plan:'premium',entitlementPlan}}));vi.stubGlobal('fetch',fetcher);
 const reply=await relayNativeAccount(request({action:'checkout',interval:'month'}));expect(await reply.json()).toEqual({ok:true,accountUid:uid,twinAccess:true});expect(fetcher).toHaveBeenCalledTimes(1);
});
it('routes an existing subscription to Receiz billing management rather than opening a second subscription',async()=>{
 const fetcher=vi.fn<typeof fetch>(async(url)=>{
  if(String(url).endsWith('/continue'))return Response.json({ok:true,session:{uid,plan:'premium'}},{headers:{'set-cookie':sessionCookie+'; HttpOnly; Secure'}});
  if(String(url).endsWith('/summary'))return Response.json({ok:true,summary:{subscriptionId:'sub_existing',status:'active',plan:'premium'}});
  expect(String(url)).toBe('https://receiz.com/api/stripe/portal');return new Response(null,{status:303,headers:{location:'https://billing.stripe.com/p/session/test_current'}});
 });vi.stubGlobal('fetch',fetcher);
 expect(await(await relayNativeAccount(request({action:'checkout',interval:'month'}))).json()).toEqual({ok:true,accountUid:uid,twinAccess:false,billingPortal:'https://billing.stripe.com/p/session/test_current'});expect(fetcher.mock.calls.some(([url])=>String(url).endsWith('/checkout'))).toBe(false);
});
it('confirms the original checkout through Receiz and enables Twin only from its actual upgraded account plan',async()=>{
 for(const plan of ['free','business']){
  const fetcher=vi.fn<typeof fetch>(async(url,init)=>String(url).endsWith('/continue')?Response.json({ok:true,session:{uid,plan:'free'}},{headers:{'set-cookie':sessionCookie+'; HttpOnly; Secure'}}):(()=>{expect(String(url)).toBe('https://receiz.com/api/premium/sync?session_id='+sessionId);expect(new Headers(init?.headers).get('cookie')).toBe(sessionCookie);return Response.json({ok:true,plan,status:plan==='business'?'active':'incomplete'});})());vi.stubGlobal('fetch',fetcher);
  const reply=await relayNativeAccount(request({action:'status',sessionId}));expect(await reply.json()).toEqual({ok:true,accountUid:uid,twinAccess:plan==='business'});expect(fetcher).toHaveBeenCalledTimes(2);
 }
});
it('distinguishes a refused billing preflight from a checkout whose response was lost',async()=>{
 for(const lostCheckout of [false,true]){
  const fetcher=vi.fn<typeof fetch>(async url=>{
   if(String(url).endsWith('/continue'))return Response.json({ok:true,session:{uid,plan:'free'}},{headers:{'set-cookie':sessionCookie+'; HttpOnly; Secure'}});
   if(String(url).endsWith('/summary'))return lostCheckout?Response.json({ok:true,summary:null}):Response.json({ok:false},{status:503});
   throw Error('Checkout response lost');
  });vi.stubGlobal('fetch',fetcher);
  const reply=await relayNativeAccount(request({action:'checkout',interval:'month'}));
  expect(reply.status).toBe(503);expect((await reply.json()).checkoutOutcome).toBe(lostCheckout?'unknown':'not-started');
 }
});
it('refreshes billing access without creating a subscription, even if the previous subscription has ended',async()=>{
 for(const active of [false,true]){
  const fetcher=vi.fn<typeof fetch>(async url=>{
   if(String(url).endsWith('/continue'))return Response.json({ok:true,session:{uid,plan:'free'}},{headers:{'set-cookie':sessionCookie+'; HttpOnly; Secure'}});
   if(String(url).endsWith('/summary'))return Response.json({ok:true,summary:active?{subscriptionId:'sub_existing',status:'active'}:null});
   expect(String(url)).toBe('https://receiz.com/api/stripe/portal');return new Response(null,{status:303,headers:{location:'https://billing.stripe.com/p/session/fresh'}});
  });vi.stubGlobal('fetch',fetcher);
  const reply=await relayNativeAccount(request({action:'billing'}));expect(reply.status).toBe(200);
  expect((await reply.json()).billingPortal).toBe(active?'https://billing.stripe.com/p/session/fresh':undefined);
  expect(fetcher.mock.calls.some(([url])=>String(url).endsWith('/checkout'))).toBe(false);
 }
});
it('uses the additive native balance endpoint only for its explicitly selected funding policy',async()=>{
 const operationId='balance-operation-001',quote={schema:'receiz.usage.balance-purchase.quote.v1',ownerUserId:uid,clientOperationId:operationId,fundingPolicy:'reserve-settlement-card',credits:'1000',amountUsdCents:'1000',bankContributionUsdCents:'975',reserveContributionUsdCents:'600',settlementContributionUsdCents:'375',cardShortfallUsdCents:'25',minimumCardDepositUsdCents:'50',exactCardDepositAvailable:false,expiresAt:'2099-01-01T00:00:00Z'};
 const fetcher=vi.fn<typeof fetch>(async(url,init)=>String(url).endsWith('/continue')?Response.json({ok:true,session:{uid,plan:'business'}},{headers:{'set-cookie':sessionCookie+'; HttpOnly; Secure'}}):(()=>{expect(String(url)).toBe('https://receiz.com/api/usage/balance-purchase');expect(JSON.parse(String(init?.body))).toEqual({action:'quote',clientOperationId:operationId,amountUsd:'10'});return Response.json({ok:true,quote});})());vi.stubGlobal('fetch',fetcher);
 const response=await relayNativeAccount(request({action:'credits-quote',fundingMode:'balance',operationId,amountUsd:'10'}));expect(response.status).toBe(200);expect((await response.json()).creditFunding.quote).toEqual(quote);expect(fetcher).toHaveBeenCalledTimes(2);
});

it('signals the original session on a same-origin return without looking up or advertising payment',async()=>{
 const fetcher=vi.fn<typeof fetch>();
 vi.stubGlobal('fetch',fetcher);
 const href='https://bankeiz.com/api/bank/native/twin-upgrade-return?session_id='+sessionId;
 const result=await relayNativeAccount(new Request(href));
 expect(result.status).toBe(200);
 expect(result.headers.get('content-security-policy')).toContain("frame-ancestors 'self'");
 expect(result.headers.get('cache-control')).toBe('no-store');
 const html=await result.text();
 expect(html).toContain('"type":"checkout-returned","sessionId":"'+sessionId+'"');
 expect(html).toContain(',"https://bankeiz.com")');
 expect(html).not.toContain('client_secret');
 expect((await relayNativeAccount(new Request(href+'&session_id='+sessionId))).status).toBe(400);
 expect((await relayNativeAccount(new Request(href+'&returnUrl=https://foreign.example'))).status).toBe(400);
 expect((await relayNativeAccount(new Request(href,{method:'POST'}))).status).toBe(400);
 expect(fetcher).not.toHaveBeenCalled();
});

it.each(['premium','pro'])('keeps %s inside the authenticated frame and separates plan confirmation from bank access',async plan=>{
 const fetcher=vi.fn<typeof fetch>(async(url,init)=>{
  if(String(url).endsWith('/continue'))return Response.json({ok:true,session:{uid,plan:'free'}},{headers:{'set-cookie':sessionCookie+'; HttpOnly; Secure'}});
  if(String(url).endsWith('/summary'))return Response.json({ok:true,summary:null});
  if(String(url).includes('/sync?'))return Response.json({ok:true,plan,status:'active'});
  expect(JSON.parse(String(init?.body))).toEqual({plan,interval:'month',uiMode:'embedded',bankeizReturnOrigin:'https://bankeiz.com'});
  return Response.json({ok:true,mode:'embedded',clientSecret:sessionId+'_secret_fixture',sessionId});
 });vi.stubGlobal('fetch',fetcher);
 const reply=await relayNativeAccount(request({action:'checkout',interval:'month',plan}));
 expect(await reply.json()).toMatchObject({ok:true,twinAccess:false,checkout:{plan,sessionId}});
 const status=await relayNativeAccount(request({action:'status',sessionId,plan}));
 expect(await status.json()).toMatchObject({ok:true,confirmedPlan:plan,twinAccess:plan==='pro'});
});

it('relays only a bounded visitor allocation for the continued owner and returns no session details',async()=>{
 const move={operation:'reviewed-visitor-move',delta:'-100',period:uid};
 const share={purchased:'0',grantRemaining:'600',personal:'600',visitors:'0',totalRemaining:'600',period:uid,expiresAt:'2027-01-01T00:00:00Z'};
 const calls=vi.fn<typeof fetch>(async(url,init)=>{
   if(String(url).endsWith('/api/auth/receiz-id/continue'))
     return Response.json({ok:true,session:{uid,plan:'premium'}},{headers:{'set-cookie':sessionCookie+'; HttpOnly; Secure'}});
   expect(String(url)).toBe('https://receiz.com/api/usage/neurons/wallet');
   expect(new Headers(init?.headers).get('cookie')).toBe(sessionCookie);
   expect(JSON.parse(String(init?.body))).toEqual(move);
   return Response.json({...share,username:'private'});
 });
 vi.stubGlobal('fetch',calls);
 for(const delta of ['0','1.2','-55001','10e2']){
   expect((await relayNativeAccount(request({action:'visitor-move',...move,delta}))).status).toBe(400);
 }
 expect(calls).not.toHaveBeenCalled();
 const result=await relayNativeAccount(request({action:'visitor-move',...move}));
 expect((await result.json()).share).toEqual(share);
 expect(calls).toHaveBeenCalledTimes(2);
});
it('confirms a new code without returning Receiz demonstration earnings or contact details',async()=>{
 const referralCode='STUDIO11';
 const fetcher=vi.fn<typeof fetch>(async(url,init)=>{
  if(String(url).endsWith('/continue'))return Response.json({ok:true,session:{uid,plan:'free'}},{headers:{'set-cookie':sessionCookie+'; HttpOnly; Secure'}});
  expect(new Headers(init?.headers).get('cookie')).toBe(sessionCookie);
  if(String(url).endsWith('/affiliate/summary'))return Response.json({ok:true,summary:{mode:'simulated',profile:{referralCode,status:'active',payoutEmail:'private'},recentConversions:[{status:'paid'}]}});
  expect(String(url)).toBe('https://receiz.com/api/affiliate/code');
  return Response.json({ok:true,referralCode});
 });
 vi.stubGlobal('fetch',fetcher);
 const response=await relayNativeAccount(request({action:'creator-report'}));
 expect(await response.json()).toEqual({ok:true,accountUid:uid,twinAccess:false,creator:{code:referralCode,status:'active',activity:null,clicks:null,paidSignups:null}});
 expect(fetcher).toHaveBeenCalledTimes(3);
});
it('accepts only resolved invitations and forwards the chosen code to the existing plan checkout',async()=>{
 const ref='STUDIO11';
 const fetcher=vi.fn<typeof fetch>(async(url,init)=>{
  if(String(url).endsWith('/continue'))return Response.json({ok:true,session:{uid,plan:'free'}},{headers:{'set-cookie':sessionCookie+'; HttpOnly; Secure'}});
  if(String(url).endsWith('/affiliate/track')){
   expect(new Headers(init?.headers).get('cookie')).toMatch(/^receiz_aff_vid=[a-f0-9-]{36}$/);
   const body=JSON.parse(String(init?.body));
   expect(body.stage).toBe('click');
   return Response.json({ok:true,tracked:true,stage:'click',referralCode:ref});
  }
  if(String(url).endsWith('/summary'))return Response.json({ok:true,summary:null});
  expect(String(url)).toBe('https://receiz.com/api/stripe/checkout');
  expect(JSON.parse(String(init?.body))).toMatchObject({ref,source:'bankeiz_profile',plan:'premium'});
  return Response.json({ok:true,mode:'embedded',clientSecret:sessionId+'_secret_fixture',sessionId});
 });
 vi.stubGlobal('fetch',fetcher);
 expect((await relayNativeAccount(request({action:'creator-invite',ref:'abc?'}))).status).toBe(400);
 expect((await relayNativeAccount(request({action:'billing',ref}))).status).toBe(400);
 expect(fetcher).not.toHaveBeenCalled();
 expect((await relayNativeAccount(request({action:'creator-invite',ref:'OTHER'}))).status).toBe(409);
 expect(await (await relayNativeAccount(request({action:'creator-invite',ref}))).json()).toMatchObject({invite:ref});
 expect((await relayNativeAccount(request({action:'checkout',ref,plan:'premium',interval:'month'}))).status).toBe(200);
 expect(fetcher).toHaveBeenCalledTimes(7);
});
