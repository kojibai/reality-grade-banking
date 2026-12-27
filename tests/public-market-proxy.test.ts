import { afterEach, expect, it, vi } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { publicMarketMiddleware, resolvePublicMarketTarget } from '../server/public-market';
afterEach(() => vi.unstubAllGlobals());
const selectedRevision='a'.repeat(64);
const membership=(itemCount:number)=>({version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount,revision:selectedRevision});
const selectedHeaders={'x-receiz-public-material-revision':selectedRevision,etag:'"'+selectedRevision+'"'};

it('preserves an Original download purchase refusal without forwarding upstream fields, credentials or caching it as a source',async()=>{
 const fetchSource=vi.fn<typeof fetch>(async()=>Response.json({ok:false,error:'payment_required',privateField:'do-not-copy'},{status:402}));vi.stubGlobal('fetch',fetchSource);
 const path='/api/profile/originals/download?receizId=creator-paid-image&kind=original',url='/api/bank/public-market/original?path='+encodeURIComponent(path);
 for(let attempt=0;attempt<2;attempt++){
  let status=0,body='';const response={setHeader:vi.fn(),writeHead:(value:number)=>{status=value;},end:(value:string)=>{body=value;}}as unknown as ServerResponse;
  await publicMarketMiddleware({method:'GET',url,headers:{cookie:'do-not-copy',authorization:'Bearer do-not-copy'}}as IncomingMessage,response,vi.fn());
  expect(status).toBe(402);expect(JSON.parse(body)).toEqual({ok:false,error:'original_purchase_required'});expect(body).not.toContain('do-not-copy');
 }
 expect(fetchSource).toHaveBeenCalledTimes(2);expect(fetchSource.mock.calls[0]?.[1]).toMatchObject({credentials:'omit',redirect:'error'});
 let status=0;await publicMarketMiddleware({method:'GET',url:'/api/bank/public-market/quotes',headers:{}}as IncomingMessage,{setHeader:vi.fn(),writeHead:(code:number)=>{status=code;},end:vi.fn()}as unknown as ServerResponse,vi.fn());expect(status).toBe(503);
});
it('allows only fixed public Receiz contracts with bounded query arguments', () => {
  expect(resolvePublicMarketTarget('/api/bank/public-market/membership')?.href).toBe('https://receiz.com/api/market/public-membership');
  expect(resolvePublicMarketTarget('/api/bank/public-market/quotes')?.href).toBe('https://receiz.com/api/market/public-snapshot?detail=full&projection=asset-quotes');
  expect(resolvePublicMarketTarget('/api/bank/public-market/membership?url=https://evil.test')).toBeNull();
  expect(resolvePublicMarketTarget('/api/bank/public-market/secret')).toBeNull();
  const provenance='/api/bank/public-market/provenance?collectibleId=rsc_0123456789abcdef&claimHash='+'a'.repeat(64);
  expect(resolvePublicMarketTarget(provenance)?.href).toBe('https://receiz.com/api/game/sports/baseball/cards/rsc_0123456789abcdef/provenance?claimHash='+'a'.repeat(64));
  for(const value of [provenance+'&url=https://evil.test',provenance+'&claimHash='+'b'.repeat(64),provenance.replace('rsc_0123456789abcdef','invalid')])expect(resolvePublicMarketTarget(value)).toBeNull();
  expect(resolvePublicMarketTarget('/api/bank/public-market/original?path=https%3A%2F%2Fevil.test')).toBeNull();
  expect(resolvePublicMarketTarget('/api/bank/public-market/original?path=%2Fapi%2Fconnect%2Fwallet%2Fme')).toBeNull();
  const path = '/api/profile/originals/download?receizId=a1&kind=original';
  expect(resolvePublicMarketTarget(`/api/bank/public-market/original?path=${encodeURIComponent(path)}`)?.pathname).toBe('/api/profile/originals/download');
  const materialPath = '/api/proof-material/packages/' + 'c'.repeat(64) + '/artifact';
  expect(resolvePublicMarketTarget(`/api/bank/public-market/original?path=${encodeURIComponent(materialPath)}`)?.href).toBe('https://receiz.com' + materialPath);
  for (const bad of [materialPath + '?download=1', materialPath + '/extra', materialPath.replace('/artifact', '/manifest'), '/api/proof-material/packages/not-a-digest/artifact']) expect(resolvePublicMarketTarget(`/api/bank/public-market/original?path=${encodeURIComponent(bad)}`)).toBeNull();
});
it('curates only exact public card history metadata without forwarding private authority',async()=>{
 const cardId='rsc_0123456789abcdef',claimHash='a'.repeat(64),fetchSource=vi.fn<typeof fetch>(async()=>Response.json({ok:true,cardId,claimHash,count:1,privateSession:'do-not-copy',provenance:[{collectibleId:cardId,claimHash,eventKind:'issue',appendHash:'b'.repeat(64),occurredAt:'2026-10-01T12:00:00Z',owner:{username:'public',displayName:'Public',userId:'do-not-copy',email:'do-not-copy'},append:{secret:'do-not-copy'}}]}));
 vi.stubGlobal('fetch',fetchSource);let status=0,body='';const response={setHeader:vi.fn(),writeHead:(value:number)=>{status=value;},end:(value:Uint8Array)=>{body=new TextDecoder().decode(value);}}as unknown as ServerResponse;
 await publicMarketMiddleware({method:'GET',url:`/api/bank/public-market/provenance?collectibleId=${cardId}&claimHash=${claimHash}`,headers:{authorization:'Bearer do-not-copy'}}as IncomingMessage,response,vi.fn());
 expect(status).toBe(200);expect(JSON.parse(body).provenance[0].owner).toEqual({username:'public',displayName:'Public'});expect(body).not.toContain('do-not-copy');expect(fetchSource.mock.calls[0]?.[1]).toMatchObject({credentials:'omit',redirect:'error'});
});
it('resolves only a bounded public post coordinate to its read-only Moment carrier',()=>{
 const path='/v/20261012_1401/0C19C291/14611069?a=cd412215&ms=1791828092396',route='/api/bank/public-market/record?path=';
 expect(resolvePublicMarketTarget(route+encodeURIComponent(path))?.href).toBe('https://receiz.com/api/receiz/download?a=cd412215&ms=1791828092396&p=14611069&c=0C19C291');
 for(const value of ['https://evil.example'+path,path+'&paymentSessionId=x',path+'&a=deadbeef',path.replace('cd412215','not-an-anchor'),path.replace('&ms=1791828092396','')])expect(resolvePublicMarketTarget(route+encodeURIComponent(value))).toBeNull();
});
it('reads only public GET data and never forwards cookies or bearer authority', async () => {
  const coordinate='/v/20261018_1200/AB12CD34/14700000#material=rmc1%3A'+'c'.repeat(64);
  const livePulseSeed={kind:'sigil',claimPulse:14700000,beat:2,stepIndex:3,creatorVerified:true,kaiSignature:'alice',userPhiKey:'public-object-model'};
  const artworkUrl='https://receiz.com/api/profile/originals/media?receizId=a&slot=audioCover',proof={circuit:'Poseidon',groth16Id:'groth16-public',poseidon:'proof-public'},attachment={id:'proof-row',name:'Proof row',src:'/v/20261018_1200/AB12CD34/14700000',downloadName:'source.txt',sha256Hex:'e'.repeat(64)};
  const fetchSource = vi.fn(async () => new Response(JSON.stringify({ ok: true, transport: { generatedAt: 'now', publicMembership: membership(1), wallet: { private: true }, publicOriginals: [{ id: 'a', receizId: 'a', title: 'A', ownerAvatarUrl:'https://receiz.com/artwork/alice.png',pulse:'14700000',livePulseSeed:{...livePulseSeed,unrelated:'omit-this-field'}, profileOriginal: { code:'AB12CD34',pulse:'14700000',verifyPath:coordinate,proof:{...proof,privateSession:'omit-this-field'},claimHashHex:'f'.repeat(64),pbiReceiptHash:'1'.repeat(64),attachments:[{...attachment,privateSession:'omit-this-field'}],longForm: { text: 'Full work' }, media: { kind:'audio',audioDistribution:{releaseTitle:'Actual release title',privateSession:'omit-this-field'},audioCoverSrc:artworkUrl,videoPosterSrc:'https://private.example/omit-this-field',sha256Hex:'c'.repeat(64),originalDownloadSrc: '/api/profile/originals/download?receizId=a&kind=original',material:{sealedArtifactSha256Hex:'d'.repeat(64),proofObjectUrl:coordinate} } } }] } }), { headers: { 'Content-Type': 'application/json',...selectedHeaders } }));
  vi.stubGlobal('fetch', fetchSource);
  let body = '', status = 0;
  const res = { setHeader: vi.fn(), writeHead: (code: number) => { status = code; }, end: (bytes: Uint8Array) => { body = new TextDecoder().decode(bytes); } } as unknown as ServerResponse;
  await publicMarketMiddleware({ method: 'GET', url: '/api/bank/public-market/membership', headers: { cookie: 'secret-cookie', authorization: 'Bearer secret' } } as IncomingMessage, res, vi.fn());
  expect(status).toBe(200);
  const options = fetchSource.mock.calls[0] as unknown as [URL, RequestInit];
  expect(options[0].origin).toBe('https://receiz.com'); expect(options[1].credentials).toBe('omit'); expect(options[1].redirect).toBe('error');
  expect(JSON.stringify(options[1])).not.toContain('secret'); expect(body).not.toContain('Full work'); expect(body).not.toContain('wallet');
  expect(JSON.parse(body).transport.publicOriginals[0].profileOriginal.media.material).toEqual({sealedArtifactSha256Hex:'d'.repeat(64),originalArtifactSrc:'https://receiz.com/api/proof-material/packages/'+'c'.repeat(64)+'/artifact'});
  expect(JSON.parse(body).transport.publicOriginals[0].livePulseSeed).toEqual(livePulseSeed);
  expect(JSON.parse(body).transport.publicOriginals[0].profileOriginal.mediaKind).toBe('audio');
  expect(JSON.parse(body).transport.publicOriginals[0].title).toBe('Actual release title');
  expect(JSON.parse(body).transport.publicOriginals[0].ownerAvatarUrl).toBe('https://receiz.com/artwork/alice.png');
  expect(JSON.parse(body).transport.publicOriginals[0].profileOriginal).toMatchObject({artworkUrl,code:'AB12CD34',pulse:'14700000',verifyPath:coordinate,proof,claimHashHex:'f'.repeat(64),pbiReceiptHash:'1'.repeat(64),attachments:[attachment],media:{sha256Hex:'c'.repeat(64)}});
  expect(body).not.toContain('omit-this-field');
});
it.each(['original','record'])('relays complete %s carrier bytes without interpreting them as discovery JSON',async(kind)=>{
 const bytes=new Uint8Array([137,80,78,71,255]),fetchSource=vi.fn<typeof fetch>(async()=>new Response(bytes,{headers:{'Content-Type':'image/png'}}));vi.stubGlobal('fetch',fetchSource);
 let status=0,body:Uint8Array|undefined;const res={setHeader:vi.fn(),writeHead:(code:number)=>{status=code;},end:(value:Uint8Array)=>{body=value;}}as unknown as ServerResponse;
 const path=kind==='original'?'/api/proof-material/packages/'+'c'.repeat(64)+'/artifact':'/v/20261012_1401/0C19C291/14611069?a=cd412215&ms=1791828092396';
 await publicMarketMiddleware({method:'GET',url:`/api/bank/public-market/${kind}?path=${encodeURIComponent(path)}`,headers:{cookie:'private',authorization:'Bearer private'}}as IncomingMessage,res,vi.fn());
 expect(status).toBe(200);expect(body).toEqual(bytes);expect(String(fetchSource.mock.calls[0]?.[0])).toBe(kind==='original'?'https://receiz.com'+path:'https://receiz.com/api/receiz/download?a=cd412215&ms=1791828092396&p=14611069&c=0C19C291');
 expect(fetchSource.mock.calls[0]?.[1]).toMatchObject({credentials:'omit',redirect:'error'});
});
it('rejects mutation methods before contacting Receiz', async () => {
  const fetchSource = vi.fn(); vi.stubGlobal('fetch', fetchSource); let status = 0;
  const res = { setHeader: vi.fn(), writeHead: (code: number) => { status = code; }, end: vi.fn() } as unknown as ServerResponse;
  await publicMarketMiddleware({ method: 'POST', url: '/api/bank/public-market/membership' } as IncomingMessage, res, vi.fn());
  expect(status).toBe(405); expect(fetchSource).not.toHaveBeenCalled();
});
it('carries exact per-copy sealed values and only public owner names through sports discovery',async()=>{
 const copy={collectibleId:'rsc_1123456789abcdef',claimHash:'b'.repeat(64),sealedAt:'2026-10-01T12:00:00Z',birthUsdValue:10,proofValueUsd:20,currentValueUsd:21,ownerUsername:'current_holder',ownerDisplayName:'Current Holder',ownerUserId:'private-account',email:'private-email'};
 const sealedBirthsObservedAt='2026-10-19T12:00:00Z',birth={...copy,proofValueUsd:undefined,currentValueUsd:undefined};
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json({ok:true,schema:'receiz.sports_economy.live_inventory.v1',sealedBirthsObservedAt,cards:[{collectibleId:copy.collectibleId,claimHash:copy.claimHash,cardId:'one',proofValueUsd:20,sealedCopies:[copy],sealedBirths:[birth]}]})));
 let body='';const res={setHeader:vi.fn(),writeHead:vi.fn(),end:(bytes:Uint8Array)=>{body=new TextDecoder().decode(bytes);}}as unknown as ServerResponse;
 await publicMarketMiddleware({method:'GET',url:'/api/bank/public-market/sports',headers:{}}as IncomingMessage,res,vi.fn());
 const result=JSON.parse(body),card=result.cards[0];expect(card.sealedCopies[0]).toMatchObject({sealedAt:copy.sealedAt,birthUsdValue:10,ownerUsername:'current_holder'});expect(card.valuationRow.sealedCopies[0]).not.toHaveProperty('ownerUsername');expect(body).not.toContain('private-');
 expect(result.sealedBirthsObservedAt).toBe(sealedBirthsObservedAt);expect(card.sealedBirths[0]).toMatchObject({sealedAt:copy.sealedAt,birthUsdValue:10,ownerUsername:'current_holder'});expect(card.valuationRow.sealedBirths[0]).toEqual({collectibleId:copy.collectibleId,claimHash:copy.claimHash,sealedAt:copy.sealedAt,birthUsdValue:10});
});
it('keeps native public card artwork in the existing sports response without forwarding private fields or another read',async()=>{
 vi.resetModules();const {publicMarketMiddleware:freshMiddleware}=await import('../server/public-market');
 const imageUrl='/api/game/sports/baseball/player-image/694819',fetcher=vi.fn(async()=>Response.json({ok:true,schema:'receiz.sports_economy.live_inventory.v1',cards:[{collectibleId:'rsc_abcdef0123456789',claimHash:'f'.repeat(64),imageUrl,privateAccount:'never-forward'}]}));vi.stubGlobal('fetch',fetcher);
 let body='';await freshMiddleware({method:'GET',url:'/api/bank/public-market/sports',headers:{}}as IncomingMessage,{setHeader:vi.fn(),writeHead:vi.fn(),end:(bytes:Uint8Array)=>{body=new TextDecoder().decode(bytes);}}as unknown as ServerResponse,vi.fn());
 expect(JSON.parse(body).cards[0].imageUrl).toBe('https://receiz.com'+imageUrl);expect(body).not.toContain('never-forward');expect(fetcher).toHaveBeenCalledOnce();
});
it('keeps the native public card face and reverse fields in the same response without copying arbitrary fields',async()=>{
 vi.resetModules();const {publicMarketMiddleware:freshMiddleware}=await import('../server/public-market');
 const collectibleId='rsc_abcdef0123456789',claimHash='f'.repeat(64),fetcher=vi.fn(async()=>Response.json({ok:true,schema:'receiz.sports_economy.live_inventory.v1',cards:[{collectibleId,claimHash,athlete:'Public athlete',sport:'baseball',rarity:'Rare',issueLine:'#2 / 10 issued',pulledFromPack:'Opening Pack',card:{position:'Pitcher',rating:94,teamCode:'NYY',projectedScore:12.5,currentScore:0,baseCard:{sealedCardId:'rsc_mlb_694819',basisHash:'a'.repeat(64)},playerBio:{bats:'Right',height:'6 ft 2',privateEmail:'never-forward'},media:{source:'mlb',sourceId:'694819',deterministicAssetId:'sports.mlb.card_media.694819.v1'},privateSession:'never-forward'},privateAccount:'never-forward'}]}));vi.stubGlobal('fetch',fetcher);
 let body='';await freshMiddleware({method:'GET',url:'/api/bank/public-market/sports',headers:{}}as IncomingMessage,{setHeader:vi.fn(),writeHead:vi.fn(),end:(bytes:Uint8Array)=>{body=new TextDecoder().decode(bytes);}}as unknown as ServerResponse,vi.fn());
 const presentation=JSON.parse(body).cards[0].presentation;
 expect(presentation).toMatchObject({collectibleId,claimHash});
 expect(presentation.facts).toEqual(expect.arrayContaining([{label:'Position',value:'Pitcher'},{label:'Rating',value:'94'},{label:'Base seal',value:'rsc_mlb_694819'},{label:'Height',value:'6 ft 2'},{label:'Pack',value:'Opening Pack'}]));
 expect(body).not.toContain('never-forward');expect(fetcher).toHaveBeenCalledOnce();
});
it('uses a bounded publication hint to bypass a stale membership response without forwarding the hint upstream',async()=>{
 const digest='9'.repeat(64),url='/api/bank/public-market/membership?afterPublication='+digest;
 expect(resolvePublicMarketTarget(url)?.href).toBe('https://receiz.com/api/market/public-membership');
 for(const bad of [url+'&afterPublication='+digest,url+'&url=https://evil.test',url.replace(digest,'not-a-digest')])expect(resolvePublicMarketTarget(bad)).toBeNull();
 const before=()=>Response.json({ok:true,transport:{publicMembership:membership(0),publicOriginals:[]}},{headers:selectedHeaders});
 const fetcher=vi.fn<typeof fetch>().mockImplementationOnce(async()=>before()).mockImplementationOnce(async()=>before()).mockResolvedValueOnce(Response.json({ok:true,transport:{publicMembership:membership(1),publicOriginals:[{id:'publication-new',receizId:'publication-new',title:'A new work'}]}},{headers:selectedHeaders}));vi.stubGlobal('fetch',fetcher);
 const request=async(path:string)=>{let body='';await publicMarketMiddleware({method:'GET',url:path,headers:{}}as IncomingMessage,{setHeader:vi.fn(),writeHead:vi.fn(),end:(bytes:Uint8Array)=>{body=new TextDecoder().decode(bytes);}}as unknown as ServerResponse,vi.fn());return JSON.parse(body);};
 await request('/api/bank/public-market/membership?afterPublication='+'8'.repeat(64));await request('/api/bank/public-market/membership');const fresh=await request(url);expect(fresh.transport.publicOriginals[0].id).toBe('publication-new');expect(fetcher.mock.calls.at(-1)?.[0].toString()).toBe('https://receiz.com/api/market/public-membership');expect(fetcher.mock.calls.at(-1)?.[1]).toMatchObject({cache:'no-store'});
});
it('allows a bounded post-trade freshness reference without widening the upstream destination',async()=>{
 const nonce='10000000-0000-4000-8000-000000000001',path='/api/bank/public-market/quotes?afterTrade='+nonce;
 expect(resolvePublicMarketTarget(path)?.href).toBe('https://receiz.com/api/market/public-snapshot?detail=full&projection=asset-quotes&afterTrade='+nonce);
 for(const bad of [path+'&afterTrade='+nonce,path+'&url=https://other.test',path.replace(nonce,'not-a-reference')])expect(resolvePublicMarketTarget(bad)).toBeNull();
 const fetcher=vi.fn<typeof fetch>(async()=>Response.json({ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:[]}}));vi.stubGlobal('fetch',fetcher);
 await publicMarketMiddleware({method:'GET',url:path,headers:{}}as IncomingMessage,{setHeader:vi.fn(),writeHead:vi.fn(),end:vi.fn()}as unknown as ServerResponse,vi.fn());
 expect(fetcher.mock.calls[0]?.[1]).toMatchObject({cache:'no-store',credentials:'omit',redirect:'error'});
});
it('publishes fresh post-trade quotes into the same normal quote cache entry',async()=>{
 const nonce='20000000-0000-4000-8000-000000000001',fetcher=vi.fn<typeof fetch>(async()=>Response.json({ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:[{itemId:'post-trade-asset',priceUsd:88}]}}));vi.stubGlobal('fetch',fetcher);
 const request=async(url:string)=>{let body='';await publicMarketMiddleware({method:'GET',url,headers:{}}as IncomingMessage,{setHeader:vi.fn(),writeHead:vi.fn(),end:(v:Uint8Array)=>{body=new TextDecoder().decode(v);}}as unknown as ServerResponse,vi.fn());return JSON.parse(body);};
 await request('/api/bank/public-market/quotes?afterTrade='+nonce);fetcher.mockClear();const result=await request('/api/bank/public-market/quotes');expect(result.data.liveMarkets[0].priceUsd).toBe(88);expect(fetcher).not.toHaveBeenCalled();
});

it('bypasses stale quotes for one exact publication without forwarding a trade or publication argument upstream',async()=>{
 vi.resetModules();const {publicMarketMiddleware:freshMiddleware,resolvePublicMarketTarget:resolve}=await import('../server/public-market');
 const digest='a'.repeat(64),url='/api/bank/public-market/quotes?afterPublication='+digest;
 expect(resolve(url)?.href).toBe('https://receiz.com/api/market/public-snapshot?detail=full&projection=asset-quotes');
 for(const bad of [url+'&afterPublication='+digest,url+'&afterTrade=10000000-0000-4000-8000-000000000001',url+'&url=https://evil.test',url.replace(digest,'invalid')])expect(resolve(bad)).toBeNull();
 const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:[]}})).mockResolvedValueOnce(Response.json({ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:[{itemId:'new',visibility:'public',priceUsd:20}]}}));vi.stubGlobal('fetch',fetcher);
 const request=async(path:string)=>{let body='';await freshMiddleware({method:'GET',url:path,headers:{cookie:'private',authorization:'Bearer private'}}as IncomingMessage,{setHeader:vi.fn(),writeHead:vi.fn(),end:(v:Uint8Array)=>{body=new TextDecoder().decode(v);}}as unknown as ServerResponse,vi.fn());return JSON.parse(body);};
 await request('/api/bank/public-market/quotes');const fresh=await request(url);expect(fresh.data.liveMarkets[0].itemId).toBe('new');
 expect(String(fetcher.mock.calls[1][0])).toBe('https://receiz.com/api/market/public-snapshot?detail=full&projection=asset-quotes');expect(fetcher.mock.calls[1][1]).toMatchObject({cache:'no-store',credentials:'omit',redirect:'error'});
 await request('/api/bank/public-market/quotes');expect(fetcher).toHaveBeenCalledTimes(2);
});

it('carries bounded public lyrics in the existing membership response without private fields or another request',async()=>{const longForm={title:'Song lyrics',text:'Every word\nAlready carried',sha256Hex:'a'.repeat(64)},fetchSource=vi.fn(async()=>Response.json({ok:true,transport:{publicMembership:membership(1),publicOriginals:[{id:'song',receizId:'song',title:'Song',profileOriginal:{longForm:{...longForm,privateField:'omit-this-field'},media:{kind:'audio'}}}]}},{headers:selectedHeaders}));vi.stubGlobal('fetch',fetchSource);let body='';await publicMarketMiddleware({method:'GET',url:'/api/bank/public-market/membership?afterPublication='+'f'.repeat(64),headers:{cookie:'secret'}}as IncomingMessage,{setHeader:vi.fn(),writeHead:vi.fn(),end:(bytes:Uint8Array)=>{body=new TextDecoder().decode(bytes);}}as unknown as ServerResponse,vi.fn());expect(JSON.parse(body).transport.publicOriginals[0].profileOriginal.longForm).toEqual(longForm);expect(body).not.toContain('omit-this-field');expect(fetchSource).toHaveBeenCalledTimes(1);});

it('carries the exact description claim digest through the existing membership read without carrying the text or fetching again',async()=>{
 vi.resetModules();const {publicMarketMiddleware:fresh}=await import('../server/public-market');
 const claim='A complete sealed description.\nΦ stays with the source.',expected=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(claim))).toString('hex');
 const fetcher=vi.fn(async()=>Response.json({ok:true,transport:{publicMembership:membership(1),publicOriginals:[{id:'claim-projection',receizId:'claim-projection',title:'Exact description',profileOriginal:{claim,claimHashHex:null}}]}},{headers:selectedHeaders}));vi.stubGlobal('fetch',fetcher);
 let body='';await fresh({method:'GET',url:'/api/bank/public-market/membership',headers:{}}as IncomingMessage,{setHeader:vi.fn(),writeHead:vi.fn(),end:(bytes:Uint8Array)=>{body=new TextDecoder().decode(bytes);}}as unknown as ServerResponse,vi.fn());
 expect(JSON.parse(body).transport.publicOriginals[0].profileOriginal.claimHashHex).toBe(expected);expect(body).not.toContain(claim);expect(fetcher).toHaveBeenCalledOnce();
});
it('forwards the already-held selection on a cold server and delivers304 without opening the catalog body',async()=>{
 vi.resetModules();const {publicMarketMiddleware:read}=await import('../server/public-market');
 const etag='"'+'d'.repeat(64)+'"',fetcher=vi.fn<typeof fetch>(async()=>new Response(null,{status:304,headers:{etag}}));
 vi.stubGlobal('fetch',fetcher);
 let status=0;const end=vi.fn();
 await read({method:'GET',url:'/api/bank/public-market/membership',headers:{'if-none-match':etag}}as IncomingMessage,
  {setHeader:vi.fn(),writeHead:(value:number)=>{status=value;},end}as unknown as ServerResponse,vi.fn());
 expect(status).toBe(304);expect(end).toHaveBeenCalledWith();
 expect(fetcher).toHaveBeenCalledOnce();expect(fetcher.mock.calls[0]?.[1]).toMatchObject({headers:{'If-None-Match':etag},credentials:'omit'});
});


const nativeMembership=(count:number)=>({ok:true,transport:{publicMembership:{version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount:count,revision:count+':21b129a474850ca4'},publicOriginals:Array.from({length:count},(_,index)=>({id:'native-'+index,receizId:'native-'+index,title:'Native Original '+index}))}});
it('delivers native accepted membership before prepared material catches up while keeping preparation on its selected root',async()=>{
 vi.resetModules();const {publicMarketMiddleware:read,readReceizPublicMarketSource:prepare}=await import('../server/public-market');
 const raw=nativeMembership(1693),older=nativeMembership(1692);older.transport.publicMembership.revision=selectedRevision;
 const fetcher=vi.fn<typeof fetch>(async input=>new URL(String(input)).searchParams.get('representation')==='selected'?Response.json(older,{headers:selectedHeaders}):Response.json(raw,{headers:{etag:'"1693:21b129a474850ca4"'}}));vi.stubGlobal('fetch',fetcher);
 let status=0,body='';await read({method:'GET',url:'/api/bank/public-market/membership',headers:{cookie:'never-forward',authorization:'Bearer never-forward'}}as IncomingMessage,{setHeader:vi.fn(),writeHead:(code:number)=>{status=code;},end:(value:Uint8Array)=>{body=new TextDecoder().decode(value);}}as unknown as ServerResponse,vi.fn());
 expect(status).toBe(200);const displayed=JSON.parse(body);expect(displayed.transport.publicOriginals).toHaveLength(1693);expect(displayed.transport.publicOriginals.at(-1).id).toBe('native-1692');expect(displayed.transport.publicMembership.revision).toBe(raw.transport.publicMembership.revision);expect(String(fetcher.mock.calls[0][0])).toBe('https://receiz.com/api/market/public-membership');expect(JSON.stringify(fetcher.mock.calls[0][1])).not.toContain('never-forward');
 const prepared=await prepare('membership',undefined,{fresh:true,selectionKey:'b'.repeat(64)})as typeof older;expect(prepared.transport.publicOriginals).toHaveLength(1692);expect(String(fetcher.mock.calls[1][0])).toBe('https://receiz.com/api/market/public-membership?representation=selected&generation='+'b'.repeat(64));
});
it.each(['missing','mismatch'])('refuses %s selected material coordinates during explicit preparation',async mode=>{
 vi.resetModules();const {readReceizPublicMarketSource:prepare}=await import('../server/public-market'),input=nativeMembership(1);input.transport.publicMembership.revision=selectedRevision;
 const fetcher=vi.fn<typeof fetch>(async()=>Response.json(input,{headers:mode==='missing'?{}:{'x-receiz-public-material-revision':'b'.repeat(64)}}));vi.stubGlobal('fetch',fetcher);
 await expect(prepare('membership',undefined,{fresh:true,selectionKey:'c'.repeat(64)})).rejects.toThrow('The selected public collection is unavailable.');expect(String(fetcher.mock.calls[0][0])).toBe('https://receiz.com/api/market/public-membership?representation=selected&generation='+'c'.repeat(64));
});
it.each(['"1693:21b129a474850ca4"','W/"native:opaque:1693"'])('forwards the bounded opaque native ETag %s on a cold conditional read',async etag=>{
 vi.resetModules();const {publicMarketMiddleware:read}=await import('../server/public-market'),fetcher=vi.fn<typeof fetch>(async()=>new Response(null,{status:304,headers:{etag}}));vi.stubGlobal('fetch',fetcher);
 let status=0;const end=vi.fn();await read({method:'GET',url:'/api/bank/public-market/membership',headers:{'if-none-match':etag}}as IncomingMessage,{setHeader:vi.fn(),writeHead:(code:number)=>{status=code;},end}as unknown as ServerResponse,vi.fn());
 expect(status).toBe(304);expect(end).toHaveBeenCalledWith();expect(new Headers(fetcher.mock.calls[0][1]?.headers).get('If-None-Match')).toBe(etag);
});
it('refuses an incomplete native response rather than borrowing prepared completeness',async()=>{
 vi.resetModules();const {publicMarketMiddleware:read}=await import('../server/public-market'),input=nativeMembership(1);input.transport.publicMembership.itemCount=2;
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json(input)));let status=0;await read({method:'GET',url:'/api/bank/public-market/membership',headers:{}}as IncomingMessage,{setHeader:vi.fn(),writeHead:(code:number)=>{status=code;},end:vi.fn()}as unknown as ServerResponse,vi.fn());expect(status).toBe(503);
});

it.each(['membership','quotes'])('shares overlapping %s publication reads only before dispatch',async kind=>{
 const reads:Array<(response:Response)=>void>=[];
 const fetcher=vi.fn<typeof fetch>(()=>new Promise<Response>(resolve=>reads.push(resolve)));
 vi.stubGlobal('fetch',fetcher);
 function result(id:string){
  return kind==='membership'
   ?Response.json({ok:true,transport:{publicMembership:membership(1),publicOriginals:[{id,receizId:id,title:id}]}},{headers:selectedHeaders})
   :Response.json({ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:[{itemId:id,priceUsd:2}]}});
 }
 async function request(index:number){
  let status=0,body='';
  await publicMarketMiddleware({method:'GET',headers:{},url:'/api/bank/public-market/'+kind+'?afterPublication='+index.toString(16).padStart(64,'0')} as IncomingMessage,
   {setHeader(){},writeHead(code:number){status=code;},end(bytes:Uint8Array){body=new TextDecoder().decode(bytes);}} as unknown as ServerResponse,vi.fn());
  expect(status).toBe(200);
  const value=JSON.parse(body);
  return kind==='membership'?value.transport.publicOriginals[0].id:value.data.liveMarkets[0].itemId;
 }
 const first=request(1),same=request(1);
 expect(reads).toHaveLength(1);
 const burst=Array.from({length:128},(_,i)=>request(i+2));
 await new Promise<void>(resolve=>setTimeout(resolve,0));
 expect(reads).toHaveLength(2);
 const newer=request(200);
 await new Promise<void>(resolve=>setTimeout(resolve,0));
 expect(reads).toHaveLength(3);
 reads[2](result('newest'));expect(await newer).toBe('newest');
 reads[1](result('second'));expect(await Promise.all(burst)).toEqual(Array(128).fill('second'));
 reads[0](result('first'));expect(await Promise.all([first,same])).toEqual(['first','first']);
 const next=request(201);expect(reads).toHaveLength(4);
 reads[3](result('next'));expect(await next).toBe('next');
 for(const [,options] of fetcher.mock.calls)expect(options).toMatchObject({cache:'no-store',credentials:'omit',headers:{}});
});

it('only reuses an identical body during overlapping reads and preserves each response ETag',async()=>{
 const releases:Array<(response:Response)=>void>=[];
 vi.stubGlobal('fetch',vi.fn(()=>new Promise<Response>(resolve=>releases.push(resolve))));
 async function request(i:number){
  let status=0,body:Uint8Array|undefined,etag='';
  await publicMarketMiddleware({method:'GET',headers:{},url:'/api/bank/public-market/membership?afterPublication='+String(i).repeat(64)} as IncomingMessage,
   {setHeader(name:string,value:string){if(name==='ETag')etag=value;},writeHead(code:number){status=code;},end(bytes:Uint8Array){body=bytes;}} as unknown as ServerResponse,vi.fn());
  return {body,status,etag};
 }
 const reply=(i:number,title:string,etag:string)=>releases[i](Response.json({ok:true,transport:{publicMembership:membership(1),publicOriginals:[{id:'same',receizId:'same',title}]}},{headers:{etag}}));
 const a=request(1),b=request(2);
 await new Promise<void>(resolve=>setTimeout(resolve,0));
 const c=request(3);
 await new Promise<void>(resolve=>setTimeout(resolve,0));
 const d=request(4);
 await new Promise<void>(resolve=>setTimeout(resolve,0));
 reply(0,'first','"one"');const first=await a;
 reply(1,'first','"two"');const second=await b;
 expect(first.status).toBe(200);expect(second.status).toBe(200);
 expect(second.body).toBe(first.body);expect(second.etag).toBe('"two"');
 reply(2,'changed','"two"');const different=await c;
 expect(different.status).toBe(200);
 expect(JSON.parse(new TextDecoder().decode(different.body)).transport.publicOriginals[0].title).toBe('changed');
 releases[3](new Response(null,{status:503}));expect((await d).status).toBe(503);
});

it('rejoins one changed public selection, never a withdrawal, with the same conditional read',async()=>{
 const refused=(reason:string)=>new Response(null,{status:503,headers:{'x-receiz-public-membership-refusal':reason}});
 const etag='"'+selectedRevision+'"';
 const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(refused('selection-changed'))
   .mockResolvedValueOnce(new Response(null,{status:304,headers:{etag}})).mockResolvedValueOnce(refused('privacy-withdrawn'));
 vi.stubGlobal('fetch',fetcher);
 const read=async()=>{
  let status=0;
  await publicMarketMiddleware({method:'GET',url:'/api/bank/public-market/membership',headers:{'if-none-match':etag}} as IncomingMessage,
   {setHeader:vi.fn(),writeHead:(code:number)=>{status=code;},end:vi.fn()} as unknown as ServerResponse,vi.fn());
  return status;
 };
 expect(await read()).toBe(304);
 expect(fetcher.mock.calls[0]?.[1]).toBe(fetcher.mock.calls[1]?.[1]);
 expect(await read()).toBe(503);expect(fetcher).toHaveBeenCalledTimes(3);
});
