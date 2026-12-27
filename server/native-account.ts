import {RECEIZ_V113_PROTOCOL_LIMITS} from '../native/receiz/packages/receiz-sdk/src/verificationLimits.js';
import {ORIGINAL_DOWNLOAD_ROUTE,isOriginalPurchasePath} from '../src/receiz/original-checkout-path.js';
import {relayTwinWorkspace} from './twin-workspace.js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { Readable } from 'node:stream';
import { once } from 'node:events';
import { permittedNativePath,nativeRequestTimeout,currencyDeliveryPath } from '../src/receiz/native-transport.js';
import { profileUsernameSelectionError } from '../src/receiz/account-name.js';
import { isNativeChatStreamPath } from '../src/receiz/native-chat-paths.js';
import { probeNativeQualification } from './native-qualification-probe.js';
import {relayBusinessDns,dnsConnectionReturn} from './business-dns-route.js';
import {relayBusinessSetup} from './business-setup.js';
import {relayTwinUpgrade,twinUpgradeCheckoutReturn} from './twin-upgrade.js';
const PREFIX = '/api/bank/native'; const LIMIT = 32 * 1024 * 1024;
function profileWriteProblem(body:string):'invalid_payload'|'username_invalid'|'username_reserved'|null {
  const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
  let value:unknown;
  try{value=JSON.parse(body);}catch{return 'invalid_payload';}
  // The same SDK envelope and flat legacy patch the Receiz adapter accepts.
  const profile=record(value)&&Object.hasOwn(value,'profile')?value.profile:value;
  if(!record(profile))return 'invalid_payload';
  if(!Object.hasOwn(profile,'username'))return null;
  const error=profileUsernameSelectionError(profile.username);
  return error==='PROFILE_USERNAME_RESERVED'?'username_reserved':error?'username_invalid':null;
}
export function nativeRequestPath(path: string, method: string): string | null {
  if (!path.startsWith(PREFIX)) return null;
  const native = path.slice(PREFIX.length); return native.startsWith('/api/') && permittedNativePath(native, method) ? native : null;
}
async function bytes(stream: ReadableStream<Uint8Array> | null, max = LIMIT, signal?: AbortSignal): Promise<Buffer> {
  if (!stream) return Buffer.alloc(0);
  const reader = stream.getReader(), parts: Buffer[] = []; let length = 0;
  const stop = () => { void reader.cancel(signal?.reason).catch(() => {}); }; signal?.addEventListener('abort',stop,{once:true});
  try { signal?.throwIfAborted(); for (;;) { const {value,done} = await reader.read(); signal?.throwIfAborted(); if (done) break; length += value.length; if (length > max) throw Error('Source exceeds supported transport capacity.'); parts.push(Buffer.from(value)); } }
  finally { signal?.removeEventListener('abort',stop); await reader.cancel().catch(() => {}); }
  return Buffer.concat(parts);
}
function streamingBody(body: ReadableStream<Uint8Array>, signal: AbortSignal, abort: AbortController, limit = LIMIT) {
  const reader = body.getReader(); let size = 0, stopped = false, pending: Uint8Array | undefined, offset = 0;
  let target: ReadableStreamDefaultController<Uint8Array>;
  const cleanup = () => signal.removeEventListener('abort', onAbort);
  const onAbort = () => { if (stopped) return; stopped = true; cleanup(); target.error(signal.reason); void reader.cancel(signal.reason).catch(() => {}); };
  return new ReadableStream<Uint8Array>({
    start(controller) { target = controller; signal.addEventListener('abort', onAbort, {once:true}); if (signal.aborted) onAbort(); },
    async pull(controller) {
      if (stopped) return;
      try {
        if (!pending) {
          const next = await reader.read(); if (stopped) return;
          if (next.done) { stopped = true; cleanup(); controller.close(); return; }
          size += next.value.length; if (size > limit) throw Error('Source exceeds supported transport capacity.');
          pending = next.value; offset = 0;
        }
        const end = Math.min(offset + 64 * 1024, pending.length);
        controller.enqueue(pending.subarray(offset,end)); offset = end;
        if (offset === pending.length) pending = undefined;
      } catch (cause) {
        if (stopped) return; stopped = true; cleanup(); controller.error(cause); abort.abort(cause); await reader.cancel(cause).catch(() => {});
      }
    },
    async cancel(reason) { stopped = true; cleanup(); abort.abort(reason); await reader.cancel(reason).catch(() => {}); },
  });
}
function completeBody(output: Uint8Array) {
  let offset = 0;
  return new ReadableStream<Uint8Array>({pull(controller) {
    if (offset >= output.length) { controller.close(); return; }
    const end = Math.min(offset + 64 * 1024, output.length); controller.enqueue(output.subarray(offset,end)); offset = end;
  }});
}
/** Same bounded, cookie-free transport in development and production. Exact
 * message/call effects and authorization remain in the existing Receiz host. */
export async function relayNativeAccount(request: Request): Promise<Response> {
  if(new URL(request.url).pathname.startsWith(PREFIX+'/email-payment/'))return(await import('./email-payment-entry.js')).handleEmailPaymentEntry(request);
  if(new URL(request.url).pathname.startsWith(PREFIX+'/email-meeting/'))return(await import('./email-meeting-entry.js')).handleEmailMeetingEntry(request);
  if(new URL(request.url).pathname.startsWith(PREFIX+'/email-message/'))return(await import('./email-message-entry.js')).handleEmailMessageEntry(request);
  if(new URL(request.url).pathname.startsWith(PREFIX+'/email-drive/'))return(await import('./email-drive-entry.js')).emailDriveEntry(request);
  if(new URL(request.url).pathname.startsWith(PREFIX+'/pbi/'))return(await import('./pbi-account-transport.js')).relayPbiAccount(request);
  if(new URL(request.url).pathname===PREFIX+'/twin-upgrade')return relayTwinUpgrade(request);
  if(new URL(request.url).pathname===PREFIX+'/twin-upgrade-return')return twinUpgradeCheckoutReturn(request);
  const url = new URL(request.url), path = nativeRequestPath(url.pathname + url.search, request.method);
  const base = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  const fail = (status: number) => Response.json({ok:false,error:'Receiz account transport is temporarily unavailable.'},{status,headers:base});
  if (!path) return fail(400);
  if (request.headers.has('origin') && request.headers.get('origin') !== url.origin) return fail(403);
  const nativeUrl=new URL(path,'https://receiz.com');
  if(nativeUrl.pathname==='/api/profile/username/availability'){
    const username=nativeUrl.searchParams.get('username')!;
    if(profileUsernameSelectionError(username))return Response.json({ok:true,availability:{
      normalized:username,available:false,isCurrent:false,reason:'invalid',suggestions:[],
    }},{headers:base});
  }
  const abort = new AbortController(), streamPath = isNativeChatStreamPath(nativeUrl.pathname)||currencyDeliveryPath(nativeUrl.pathname,request.headers);
  const signal = AbortSignal.any([request.signal,abort.signal,AbortSignal.timeout(nativeRequestTimeout(path,request.method,request.headers))]);
  try {
    const paidDownload=nativeUrl.pathname===ORIGINAL_DOWNLOAD_ROUTE&&isOriginalPurchasePath(nativeUrl,request.method)&&nativeUrl.searchParams.get('bankeiz')==='download';
    const attachmentUpload=path==='/api/receiz/attachments/upload',attachmentDownload=/^\/api\/chat\/messages\/[a-f0-9-]{36}\/attachment(?:\?inline=1)?$/i.test(path);
    const certificateExport=path==='/api/connect/market/shares/export'||/^\/api\/connect\/market\/share-certificates\/[^/]+\/download$/.test(path),certificateImport=path==='/api/connect/market/shares/import',originalPath=/^\/api\/chat\/messages\/[a-f0-9-]{36}\/original$/i.test(path),artifactPath=paidDownload||path==='/api/receiz/ownership/bearer-claim'||certificateExport||originalPath||attachmentDownload,multipartPath=artifactPath&&!certificateExport&&!attachmentDownload||certificateImport||attachmentUpload||path==='/api/document-verify'||path==='/api/profile/me/media';
    const headers: Record<string, string> = { Accept: streamPath?'text/event-stream':originalPath?'message/rfc822, image/png':artifactPath?'application/vnd.receiz.bundle+json, application/octet-stream':'application/json' };
    let multipart=false;
    const authorization = request.headers.get('authorization'); if (authorization) headers.Authorization = authorization;
    if(path==='/api/auth/receiz-id/account-match'){
      headers.Origin=url.origin;
      for(const key of ['x-receiz-local-action-id','x-receiz-local-action-key-id','x-receiz-local-action-public-key','x-receiz-local-action-challenge','x-receiz-local-action-signature']){
        const value=request.headers.get(key);if(!value||value.length>8192)return fail(400);headers[key]=value;
      }
    }
    if(new URL(path,'https://receiz.com').pathname==='/api/connect/profile/showcase/publication'){
      for(const key of ['x-receiz-owner-id','x-receiz-profile-username','x-receiz-local-action-id','x-receiz-local-action-key-id','x-receiz-local-action-public-key','x-receiz-local-action-challenge','x-receiz-local-action-signature','x-receiz-local-outbox-replay']){
        const value=request.headers.get(key);if(value){if(value.length>8192)return fail(400);headers[key]=value;}
      }
    }
    let body: Buffer | undefined;
    if (['POST','PATCH','PUT'].includes(request.method) || request.method==='DELETE' && path==='/api/chat/notifications/push') {
      const contentType=request.headers.get('content-type');multipart=!!multipartPath&&typeof contentType==='string'&&/^multipart\/form-data;\s*boundary=(?:[A-Za-z0-9'()+_,.\/=:?-]{1,100}|"[A-Za-z0-9'()+_,.\/=:?-]{1,100}")$/i.test(contentType);
      if (!multipart&&!contentType?.startsWith('application/json')||multipartPath&&!multipart) return fail(415);
      headers['Content-Type'] = multipart?contentType!:'application/json'; body = await bytes(request.body,attachmentUpload?25*1024*1024+64*1024:certificateImport?26*1024*1024:multipart?4*1024*1024:LIMIT,signal);
    }
    signal.throwIfAborted();
    const outboundBody=multipart&&body?new Uint8Array(body):body?.toString('utf8');
    if(path==='/api/receiz/identity/profile'){
      const problem=profileWriteProblem(typeof outboundBody==='string'?outboundBody:'');
      if(problem)return Response.json({ok:false,error:problem},{status:400,headers:base});
    }
    const response = await fetch(`https://receiz.com${path}`, { method: request.method, headers, body:outboundBody, credentials: 'omit', redirect: 'error', signal });
    if (!response.ok && path.startsWith('/api/sdk/v1/runtime/qualify?')) {
      const requestId = response.headers.get('x-vercel-id');
      // Public transport correlation only: never log a bearer, query, body,
      // proof, response payload or arbitrary upstream diagnostic header.
      console.warn('receiz-bank native qualification', { status: response.status, requestId: requestId && /^[a-zA-Z0-9:.-]{1,160}$/.test(requestId) ? requestId : null });
    }
    const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (type === 'text/event-stream') {
      if (!streamPath || !response.ok || !response.body) { await response.body?.cancel(); return fail(503); }
      return new Response(streamingBody(response.body,signal,abort), {status:response.status,headers:{...base,'Cache-Control':'no-store, no-transform','Content-Type':response.headers.get('content-type')!,'X-Accel-Buffering':'no'}});
    }
    if(originalPath&&response.ok&&(!['message/rfc822','image/png'].includes(type??'')||type==='message/rfc822'&&!/^attachment;\s*filename="[A-Za-z0-9._ -]{1,150}\.eml"$/i.test(response.headers.get('content-disposition')??''))){await response.body?.cancel();return fail(503);}
    if(attachmentDownload&&response.ok&&(!type||! /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(type)||! /^(?:attachment|inline);\s*filename="[A-Za-z0-9._-]{1,160}"$/.test(response.headers.get('content-disposition')??''))){await response.body?.cancel();return fail(503);}
    if(paidDownload&&response.ok){
      const disposition=response.headers.get('content-disposition'),length=Number(response.headers.get('content-length')),sha256=response.headers.get('x-receiz-original-sha256');
      if(!disposition?.startsWith('attachment;')||!type||!response.body||!sha256||! /^[a-f0-9]{64}$/.test(sha256)||!Number.isSafeInteger(length)||length<1||length>RECEIZ_V113_PROTOCOL_LIMITS.exactArtifactBytes){
        await response.body?.cancel();return fail(503);
      }
      return new Response(streamingBody(response.body,signal,abort,length),{status:response.status,headers:{...base,
        'Content-Type':'application/octet-stream','Content-Disposition':disposition,'Content-Length':String(length),'X-Receiz-Original-Sha256':sha256}});
    }
    let output = await bytes(response.body,originalPath||attachmentDownload?25*1024*1024:certificateExport?26*1024*1024:LIMIT,signal);
    // Older certificate projections can omit an Original's pricing operands.
    // Reuse the exact public source already shipped for that same artifact;
    // no account, quote or discovery request belongs in this public read.
    if(response.ok&&request.method==='GET'&&/^\/api\/market\/share-certificates\/[^/]+$/.test(path)){
      try{const raw=JSON.parse(new TextDecoder().decode(output)),item=raw?.ok===true?raw.state?.item:null;
        if(item&&item.livePulseSeed==null&&typeof item.id==='string'&&typeof item.assetId==='string'){
          const {assetPreviewItem}=await import('./asset-runtime/asset-preview.mjs'),held=await assetPreviewItem(item.id,{shippedOnly:true});
          if(held&&held.id===item.id&&held.assetId===item.assetId&&held.livePulseSeed){item.livePulseSeed=held.livePulseSeed;output=Buffer.from(JSON.stringify(raw),'utf8');}
        }
      }catch{/* Exact upstream certificate remains usable without display operands. */}
    }
    if (process.env.RECEIZ_BANK_QUALIFICATION_DIAGNOSTICS === '1' && response.status === 503 && path.startsWith('/api/sdk/v1/runtime/qualify?') && body) {
      const probes = await probeNativeQualification(body.toString('utf8'), authorization ?? undefined);
      for (const probe of probes) console.warn('receiz-bank native qualification probe', probe);
    }
    const responseHeaders:Record<string,string>={...base,'Content-Type':artifactPath&&response.ok?response.headers.get('content-type')??'application/octet-stream':'application/json'};
    for(const key of ['x-receiz-actor-user','x-receiz-share-certificate','x-receiz-market-item']){const value=response.headers.get(key);if(value)responseHeaders[key]=value;}
    const challenge = response.headers.get('www-authenticate'); if (challenge) responseHeaders['WWW-Authenticate'] = challenge;
    if(artifactPath&&response.ok)for(const key of ['content-disposition','x-receiz-continuity','x-receiz-owner','x-receiz-record-id','x-receiz-claim-id','x-receiz-verify-path','x-receiz-signature-version']){const value=response.headers.get(key);if(value)responseHeaders[key]=value;}
    return new Response([204,205,304].includes(response.status)?null:completeBody(output),{status:response.status,headers:responseHeaders});
  } catch { abort.abort(); return fail(503); }
}
export async function nativeAccountMiddleware(req: IncomingMessage, res: ServerResponse, next: () => void) {
  if (!req.url?.startsWith(PREFIX)&&!['/api/bank/twin-workspace','/api/bank/business/setup','/api/bank/business/dns','/api/bank/business/dns-return'].includes(req.url?.split('?')[0]??'')) { next(); return; }
  const controller = new AbortController(), abort = () => controller.abort();
  const close = () => { if (!res.writableFinished) abort(); };
  req.once('aborted',abort); res.once('close',close);
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    const host = req.headers.host ?? 'localhost', scheme = /^(localhost|127\.0\.0\.1)(:|$)/.test(host)?'http':'https';
    const body = ['POST','PATCH'].includes(req.method ?? '') || req.method==='DELETE' && req.url?.split('?')[0]===PREFIX+'/api/chat/notifications/push' ? Readable.toWeb(req) as unknown as ReadableStream<Uint8Array> : undefined;
    const request = new Request(`${scheme}://${host}${req.url}`,{method:req.method,headers:Object.fromEntries(Object.entries(req.headers).filter((entry):entry is [string,string]=>typeof entry[1]==='string')),body,signal:controller.signal,...body?{duplex:'half'}:{}});
    const response = await (new URL(request.url).pathname==='/api/bank/twin-workspace'?relayTwinWorkspace(request):new URL(request.url).pathname==='/api/bank/business/setup'?relayBusinessSetup(request):new URL(request.url).pathname==='/api/bank/business/dns'?relayBusinessDns(request):new URL(request.url).pathname==='/api/bank/business/dns-return'&&request.method==='GET'?dnsConnectionReturn(request):relayNativeAccount(request));
    const responseHeaders:Record<string,string|string[]>=Object.fromEntries(response.headers),setCookies=response.headers.getSetCookie();
    if(setCookies.length)responseHeaders['set-cookie']=setCookies;
    res.writeHead(response.status,responseHeaders);
    reader = response.body?.getReader();
    if (reader) for (;;) { const part = await reader.read(); if (part.done) break; if (!res.write(part.value)) await once(res,'drain',{signal:controller.signal}); }
    res.end();
  } catch { if (res.headersSent) res.destroy(); else { res.writeHead(503,{'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:'Receiz account transport is temporarily unavailable.'})); } }
  finally { await reader?.cancel().catch(()=>{}); req.removeListener('aborted',abort); res.removeListener('close',close); }
}
export function nativeAccountPlugin(): Plugin { return { name: 'receiz-native-account', configureServer(server) { server.middlewares.use((req, res, next) => { void nativeAccountMiddleware(req, res, next); }); }, configurePreviewServer(server) { server.middlewares.use((req, res, next) => { void nativeAccountMiddleware(req, res, next); }); } }; }
