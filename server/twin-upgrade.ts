import {creatorCode,creatorReport} from '../src/receiz/creator-report.js';
import {createHash} from 'node:crypto';
import {BANK_PAYMENT_ORIGINS} from '../src/receiz/config.js';
import {readTwinCreditFunding,validNeuronQuantity} from '../src/receiz/twin-credit-funding.js';
import {ownerTwinAccountAccess} from '../src/receiz/twin-access.js';
import {twinCheckoutSession,twinCheckoutSecret,twinBillingPortalUrl} from '../src/receiz/twin-upgrade.js';
const root='https://receiz.com';
function creditCents(value:unknown):string|null{if(typeof value!=='string'||!/^\d{1,4}(?:\.\d{1,2})?$/.test(value))return null;const [whole,fraction='']=value.split('.'),cents=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));return cents>=1000n&&cents<=100000n?String(cents):null;}
const object=(value:unknown):Record<string,unknown>=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
async function boundedText(response:Response|Request,limit:number){
 if(!response.body)return '';const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let raw='',length=0;
 try{for(;;){const part=await reader.read();if(part.done)break;length+=part.value.byteLength;if(length>limit)throw Error('UPGRADE_CAPACITY');raw+=decoder.decode(part.value,{stream:true});}return raw+decoder.decode();}finally{await reader.cancel().catch(()=>{});}
}
function freshSession(headers:Headers):string|null {
 const cookies=headers.getSetCookie(),matches=cookies.flatMap(cookie=>{const match=/^receiz_session=([A-Za-z0-9_.-]{20,8192})(?:;|$)/.exec(cookie);return match&&/;\s*HttpOnly(?:;|$)/i.test(cookie)?['receiz_session='+match[1]]:[];});
 return matches.length===1?matches[0]:null;
}
const upgradeReturnHeaders={
 'cache-control':'no-store',
 'content-type':'text/html; charset=utf-8',
 'referrer-policy':'no-referrer',
 'x-content-type-options':'nosniff',
 'x-frame-options':'SAMEORIGIN',
};
/** An iframe return only asks the open app to check its original checkout. */
export function twinUpgradeCheckoutReturn(request:Request):Response {
 const url=new URL(request.url),sessions=url.searchParams.getAll('session_id');
 if(request.method!=='GET'||sessions.length!==1||!twinCheckoutSession(sessions[0])||
  [...url.searchParams.keys()].some(key=>key!=='session_id'))return json({ok:false,error:'Invalid account upgrade return.'},400);
 const sessionId=sessions[0];
 const signal=JSON.stringify({source:'receiz-bank-card-return',type:'checkout-returned',sessionId});
 const script=`if(window.parent!==window)window.parent.postMessage(${signal},${JSON.stringify(url.origin)});`;
 const hash=createHash('sha256').update(script).digest('base64');
 return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Business upgrade · Bankeiz</title><main><h1>Return to Bankeiz</h1><p>Bankeiz checks the payment on your existing Receiz account.</p><a href="/" target="_top">Open Bankeiz</a></main><script>${script}</script></html>`,{headers:{...upgradeReturnHeaders,
  'content-security-policy':`default-src 'none'; script-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'`,
 }});
}
/** A single-request adapter to the existing Receiz website checkout. Its fresh
 * session stays in server memory and never becomes a Bank cookie or bearer. */
export async function relayTwinUpgrade(request:Request):Promise<Response>{
 let checkoutStarted=false;
 const url=new URL(request.url),fail=(status=503)=>json({ok:false,error:'Account upgrade could not be confirmed.',checkoutOutcome:checkoutStarted?'unknown':'not-started'},status);
 if(request.method!=='POST'||url.search||request.headers.get('origin')!==url.origin||request.headers.has('cookie')||request.headers.has('authorization')||request.headers.get('content-type')?.split(';')[0]!=='application/json')return fail(403);
 try{
  const input=object(JSON.parse(await boundedText(request,64*1024))),action=input.action;
  const creator=action==='creator-report'||action==='creator-invite';
  if((action==='creator-invite'||input.ref!==undefined)&&!creatorCode(input.ref))return fail(400);
  const share=action==='visitor-share'||action==='visitor-move';
  const reserve=['credits-quote','credits-purchase','credits-purchase-status'].includes(String(action));const credits=share||reserve||['credits-checkout','credits-status','credits-balance'].includes(String(action));
  if(action==='visitor-move'&&(
    typeof input.operation!=='string'||!/^[A-Za-z0-9_-]{8,80}$/.test(input.operation)||
    typeof input.period!=='string'||!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(input.period)||
    typeof input.delta!=='string'||! /^-?[1-9]\d{0,4}$/.test(input.delta)||Math.abs(Number(input.delta))>55000
  ))return fail(400);
  const allowed=creator?['accountUid','action','continuation',...(action==='creator-invite'?['ref']:[])]:share?['accountUid','action','continuation',...(action==='visitor-move'?['operation','period','delta']:[])]:reserve?(action==='credits-quote'?['accountUid','action','continuation','amountUsd','operationId','fundingMode']:['accountUid','action','continuation','operationId','fundingMode']):action==='credits-checkout'?['accountUid','action','continuation','amountUsd','operationId']:action==='credits-status'?['accountUid','action','continuation','sessionId']:action==='credits-balance'?['accountUid','action','continuation']:action==='checkout'?['accountUid','action','continuation','interval','plan','ref']:action==='status'?['accountUid','action','continuation','sessionId','plan']:action==='billing'?['accountUid','action','continuation']:[];
  if(!allowed.length||Object.keys(input).some(key=>!allowed.includes(key))||typeof input.accountUid!=='string'||!/^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(input.accountUid)||typeof input.continuation!=='string'||input.continuation.length>32*1024||action==='checkout'&&!['month','year'].includes(String(input.interval))||action==='status'&&input.sessionId!==undefined&&!twinCheckoutSession(input.sessionId))return fail(400);
  if(action==='credits-checkout'&&(!creditCents(input.amountUsd)||typeof input.operationId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$/.test(input.operationId))||action==='credits-status'&&!twinCheckoutSession(input.sessionId))return fail(400);
  if(reserve&&(typeof input.operationId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$/.test(input.operationId)||action==='credits-quote'&&!creditCents(input.amountUsd)))return fail(400);
  if(reserve&&input.fundingMode!==undefined&&input.fundingMode!=='balance')return fail(400);
  if(input.plan!==undefined&&input.plan!=='business'&&input.plan!=='premium'&&input.plan!=='pro')return fail(400);
  const plan=input.plan??'business';
  const access=ownerTwinAccountAccess;
  const bankeizReturnOrigin=BANK_PAYMENT_ORIGINS.find(origin=>origin===url.origin);
  const proof=object(JSON.parse(input.continuation));
  if(typeof proof.keyId!=='string'||typeof proof.signatureB64Url!=='string'||Object.keys(proof).some(key=>!['keyId','alg','publicKeyRawB64u','localUid','username','displayName','deviceName','createdAt','challengeB64Url','signatureB64Url','next'].includes(key)))return fail(400);
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(60_000)]),base={credentials:'omit' as const,redirect:'error' as const,signal};
  const continued=await fetch(root+'/api/auth/receiz-id/continue',{...base,method:'POST',headers:{'content-type':'application/json'},body:input.continuation});
  const data=object(JSON.parse(await boundedText(continued,4*1024*1024))),session=object(data.session);
  if(!continued.ok||data.ok!==true||session.uid!==input.accountUid)return fail(403);
  if(creator){
   const cookie=freshSession(continued.headers);
   if(!cookie)return fail(403);
   const result={ok:true,accountUid:session.uid,twinAccess:access(session)===true};
   if(action==='creator-invite'){
    // Only a deliberate invite acceptance records a click. Receiz owns
    // resolution, deduplication, self-referral checks and payment events.
    const visitor=createHash('sha256').update('bankeiz:creator-visit:'+session.uid).digest('hex');
    const visitorId=visitor.slice(0,8)+'-'+visitor.slice(8,12)+'-4'+visitor.slice(13,16)+'-a'+visitor.slice(17,20)+'-'+visitor.slice(20,32);
    const response=await fetch(root+'/api/affiliate/track',{...base,method:'POST',
     headers:{'content-type':'application/json',cookie:'receiz_aff_vid='+visitorId},
     body:JSON.stringify({ref:input.ref,stage:'click',source:'bankeiz_profile',ignoreCookie:true})});
    const track=object(JSON.parse(await boundedText(response,4096)));
    if(!response.ok||track.ok!==true||track.tracked!==true||track.stage!=='click'||track.referralCode!==input.ref)return fail(409);
    return json({...result,invite:input.ref});
   }
   const response=await fetch(root+'/api/affiliate/summary',{...base,headers:{cookie},cache:'no-store'});
   const payload=object(JSON.parse(await boundedText(response,256*1024)));
   if(!response.ok||payload.ok!==true)return fail();
   const summary=object(payload.summary);
   let confirmed;
   if(summary.mode==='simulated'){
    const check=await fetch(root+'/api/affiliate/code',{...base,headers:{cookie},cache:'no-store'});
    const issued=object(JSON.parse(await boundedText(check,4096)));
    if(!check.ok||issued.ok!==true)return fail();
    confirmed=issued.referralCode;
   }
   return json({...result,creator:creatorReport(summary,confirmed)});
  }
  const currentPlan=session.entitlementPlan??session.plan;
  if(!credits&&input.plan!==undefined&&currentPlan===plan)
    return json({ok:true,accountUid:input.accountUid,twinAccess:access(session)===true,confirmedPlan:plan});
  if(!credits&&ownerTwinAccountAccess(session)===true&&input.plan===undefined)return json({ok:true,accountUid:input.accountUid,twinAccess:true});
  if(action==='status'&&!input.sessionId)return json({ok:true,accountUid:input.accountUid,twinAccess:false});
  const cookie=freshSession(continued.headers);if(!cookie)return fail(403);
  if(share){
    const write=action==='visitor-move';
    const response=await fetch(root+'/api/usage/neurons/wallet',{
      ...base,method:write?'POST':'GET',headers:{cookie,...(write?{'content-type':'application/json'}:{})},
      ...(write?{body:JSON.stringify({operation:input.operation,period:input.period,delta:input.delta})}:{})
    });
    if(!response.ok)return fail(409);
    const {totalRemaining,purchased,grantRemaining,personal,visitors,period,expiresAt}=object(JSON.parse(await boundedText(response,4096)));
    if(![personal,visitors,totalRemaining,purchased,grantRemaining].every(n=>typeof n==='string'&&/^\d{1,19}$/.test(n))||
       (period!=null&&(typeof period!=='string'||!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(period)||
        typeof expiresAt!=='string'||!Number.isFinite(Date.parse(expiresAt)))))return fail(502);
    return json({ok:true,accountUid:input.accountUid,twinAccess:access(session)===true,
      share:{totalRemaining,purchased,grantRemaining,personal,visitors,...(period?{period,expiresAt}:{})}});
  }
  if(reserve){const status=action==='credits-purchase-status';if(action==='credits-purchase')checkoutStarted=true;const response=await fetch(root+(input.fundingMode==='balance'?'/api/usage/balance-purchase':'/api/usage/reserve-purchase')+(status?'?clientOperationId='+encodeURIComponent(String(input.operationId)):''),{...base,method:status?'GET':'POST',headers:{cookie,...(status?{}:{'content-type':'application/json'})},...(status?{}:{body:JSON.stringify({action:action==='credits-quote'?'quote':'purchase',clientOperationId:input.operationId,...(action==='credits-quote'?{amountUsd:input.amountUsd}:{})})})}),outcome=object(JSON.parse(await boundedText(response,8192)));if(!response.ok||outcome.ok!==true)return fail();const creditFunding=readTwinCreditFunding(outcome,input.accountUid,input.operationId as string);if((input.fundingMode==='balance')!==(creditFunding.quote.schema==='receiz.usage.balance-purchase.quote.v1'))return fail();return json({ok:true,accountUid:input.accountUid,twinAccess:ownerTwinAccountAccess(session)===true,creditFunding});}
  if(credits){
   const post=action!=='credits-balance';if(action==='credits-checkout')checkoutStarted=true;
   const path=action==='credits-checkout'?'/api/usage/checkout':action==='credits-status'?'/api/usage/checkout/session?session_id='+encodeURIComponent(String(input.sessionId)):'/api/usage/balance';
   const response=await fetch(root+path,{...base,method:post?'POST':'GET',headers:{cookie,...(post?{'content-type':'application/json'}:{})},...(action==='credits-checkout'?{body:JSON.stringify({amountUsd:input.amountUsd,uiMode:'embedded',returnPath:'/wallet/neurons',balanceQuote:true,clientOperationId:input.operationId,...(bankeizReturnOrigin?{bankeizReturnOrigin}:{})})}:{})});
   const outcome=object(JSON.parse(await boundedText(response,8192)));if(!response.ok||outcome.ok!==true)return fail();
   const reply:Record<string,unknown>={ok:true,accountUid:input.accountUid,twinAccess:ownerTwinAccountAccess(session)===true};
   if(action==='credits-checkout'){
    const c=object(outcome.checkout),cents=creditCents(input.amountUsd);if(outcome.mode!=='embedded'||!twinCheckoutSession(c.sessionId)||!twinCheckoutSecret(c.sessionId,c.clientSecret)||typeof c.credits!=='string'||typeof c.amountUsdCents!=='string'||c.amountUsdCents!==cents||!validNeuronQuantity({credits:c.credits,amountUsdCents:c.amountUsdCents,neuronPriceMicros:c.neuronPriceMicros as number|undefined,neuronPulse:c.neuronPulse as number|undefined}))return fail();reply.creditsCheckout={sessionId:c.sessionId,clientSecret:c.clientSecret,credits:c.credits,amountUsdCents:c.amountUsdCents};
   }else{
    const b=object(outcome.balance);if(outcome.balance!==null){if(!['grantRemaining','purchasedRemaining','totalRemaining'].every(key=>typeof b[key]==='string'&&/^\d{1,40}$/.test(b[key] as string))||BigInt(b.grantRemaining as string)+BigInt(b.purchasedRemaining as string)!==BigInt(b.totalRemaining as string))return fail();reply.creditsBalance=b;}
    if(action==='credits-status'){const status=object(outcome.session);if(status.sessionId!==input.sessionId||typeof status.settled!=='boolean'||typeof status.state!=='string'||status.settled&&outcome.balance===null)return fail();reply.creditsStatus=status;}
   }
   return json(reply);
  }
  const checkout=action==='checkout';
  if(checkout||action==='billing'){
   const billing=await fetch(root+'/api/stripe/billing/summary',{...base,headers:{cookie}}),summaryReply=object(JSON.parse(await boundedText(billing,64*1024)));
   if(!billing.ok||summaryReply.ok!==true)return fail();
   const summary=object(summaryReply.summary);
   if(summary.subscriptionId&&!['canceled','incomplete_expired'].includes(String(summary.status))){
    const portal=await fetch(root+'/api/stripe/portal',{...base,redirect:'manual',headers:{cookie}});await portal.body?.cancel();
    const location=portal.headers.get('location');if(![302,303,307,308].includes(portal.status)||!twinBillingPortalUrl(location))return fail();
    return json({ok:true,accountUid:input.accountUid,twinAccess:false,billingPortal:location});
   }
   if(action==='billing')return json({ok:true,accountUid:input.accountUid,twinAccess:false});
  }
  if(checkout)checkoutStarted=true;
  const result=await fetch(root+(checkout?'/api/stripe/checkout':'/api/premium/sync?session_id='+encodeURIComponent(input.sessionId as string)),{...base,method:checkout?'POST':'GET',headers:{'content-type':'application/json',cookie},...(checkout?{body:JSON.stringify({plan,interval:input.interval,uiMode:'embedded',...(input.ref?{ref:input.ref,source:'bankeiz_profile'}:{}),...(bankeizReturnOrigin?{bankeizReturnOrigin}:{})})}:{})});
  const outcome=object(JSON.parse(await boundedText(result,8192)));if(!result.ok||outcome.ok!==true)return fail(result.status===403?403:503);
  if(!checkout)return json({ok:true,accountUid:input.accountUid,twinAccess:ownerTwinAccountAccess({plan:outcome.plan})===true,...(input.plan!==undefined&&outcome.status==='active'&&outcome.plan===plan?{confirmedPlan:plan}:{})});
  if(!twinCheckoutSession(outcome.sessionId)||!twinCheckoutSecret(outcome.sessionId,outcome.clientSecret)||outcome.mode!=='embedded')return fail();
  return json({ok:true,accountUid:input.accountUid,twinAccess:false,checkout:{sessionId:outcome.sessionId,clientSecret:outcome.clientSecret,interval:input.interval,...(input.plan!==undefined?{plan}:{})}});
 }catch{return fail();}
}
