import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { readReceizPublicMarketSource } from './public-market.js';
import type { PublicSource } from '../src/receiz/public-network';
import {createHash} from 'node:crypto';

const PATH = '/api/bank/public-network';
export function parsePublicNetworkRequest(requestUrl: string): { source: PublicSource; cursor?: string;afterSeq?:string;afterPublication?:string } | null {
  const url = new URL(requestUrl, 'http://localhost'), source = url.searchParams.get('source'), cursor = url.searchParams.get('cursor'),afterPublication=url.searchParams.get('afterPublication'),afterSeq=url.searchParams.get('afterSeq');
  if (url.pathname !== PATH || [...url.searchParams.keys()].some(key => !['source', 'cursor','afterPublication','afterSeq'].includes(key)) || url.searchParams.getAll('source').length !== 1 || url.searchParams.getAll('cursor').length > 1 ||url.searchParams.getAll('afterPublication').length>1|| !['wallet', 'actions', 'graph', 'proofs'].includes(source ?? '')) return null;
  if (cursor !== null && (!/^[a-zA-Z0-9_-]{1,2048}$/.test(cursor) || !['wallet', 'actions'].includes(source!))) return null;
  if(afterSeq!==null&&(source!=='actions'||url.searchParams.getAll('afterSeq').length!==1||!/^[1-9]\d{0,15}$/.test(afterSeq)||!Number.isSafeInteger(Number(afterSeq))))return null;
  if(afterPublication!==null&&(source!=='proofs'||!/^[a-f0-9]{64}$/.test(afterPublication)))return null;
  return { source: source as PublicSource, ...(cursor ? { cursor } : {}),...(afterSeq?{afterSeq}:{}),...(afterPublication?{afterPublication}:{}) };
}
async function publicFetch(input: string | URL | Request, init?: RequestInit,fresh=false): Promise<Response> {
  const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
  if (url.origin !== 'https://receiz.com' || !['/api/wallet/ledger/public', '/api/ledger/actions/public', '/api/proof-graph/ledger'].includes(url.pathname) || init?.method && init.method !== 'GET') throw new Error('Public source path required.');
  const response = await fetch(url, { method: 'GET', credentials: 'omit', redirect: 'error',...(fresh?{cache:'no-store' as const}:{}), headers: { Accept: 'application/json',...(fresh?{'Cache-Control':'no-cache'}:{}) }, signal: AbortSignal.timeout(30_000) });
  if (Number(response.headers.get('content-length')) > 32 * 1024 * 1024) throw new Error('Public source exceeds supported capacity.');
  const reader = response.body?.getReader(); if (!reader) throw new Error('Public source returned no bytes.');
  const chunks: Uint8Array[] = []; let size = 0;
  try { for (;;) { const chunk = await reader.read(); if (chunk.done) break; size += chunk.value.length; if (size > 32 * 1024 * 1024) throw new Error('Public source exceeds supported capacity.'); chunks.push(chunk.value); } }
  catch (error) { await reader.cancel().catch(() => {}); throw error; }
  const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return new Response(bytes, { status: response.status, headers: { 'Content-Type': response.headers.get('content-type') ?? 'application/json' } });
}
let sdkClient: Promise<ReturnType<typeof import('@receiz/sdk').createReceizClient>> | undefined;
let freshSdkClient:typeof sdkClient;
function client(fresh=false) {
 if(fresh)return freshSdkClient??=import('@receiz/sdk').then(sdk=>sdk.createReceizClient({baseUrl:'https://receiz.com',fetchImpl:(input,init)=>publicFetch(input,init,true)}));
 return sdkClient ??= import('@receiz/sdk').then(sdk => sdk.createReceizClient({ baseUrl: 'https://receiz.com', fetchImpl: publicFetch }));
}
const pending = new Map<string, Promise<unknown>>();
export async function readSharedPublicSource(source: PublicSource, cursor?: string,afterPublication?:string,options?:{fresh:true;afterSeq?:string}): Promise<unknown> {
  if(afterPublication!==undefined&&(source!=='proofs'||cursor!==undefined||!/^[a-f0-9]{64}$/.test(afterPublication)))throw Error('Unsupported publication freshness reference.');
  const fresh=options?.fresh===true;
  if(options!==undefined&&(!fresh||source==='proofs'))throw Error('Unsupported background public source freshness.');
  const afterSeq=options?.afterSeq;
  if(afterSeq!==undefined&&(source!=='actions'||!/^[1-9]\d{0,15}$/.test(afterSeq)||!Number.isSafeInteger(Number(afterSeq))))throw Error('Invalid action sequence.');
  const key = `${afterSeq??''}:${source}:${cursor ?? ''}:${afterPublication??''}${fresh?':fresh':''}`, existing = pending.get(key); if (existing) return existing;
  const request = (async () => {
    if (source === 'proofs') return readReceizPublicMarketSource('membership',afterPublication);
    if (source === 'graph') { const response = await publicFetch('https://receiz.com/api/proof-graph/ledger',undefined,fresh); if (!response.ok) throw new Error('Public graph unavailable.'); return response.json(); }
    const sdk = await client(fresh);
    if(source==='wallet')return sdk.wallet.publicLedger({limit:256,cursor});
    const response=await sdk.wallet.actionLedger({limit:256,cursor,...(afterSeq?{afterSeq,rollup:0}:{})});
    // The two public feeds name the same transfer differently. Derive the
    // Wallet's existing public commitment from the Action's exact foreign key
    // in this response; no ancestry lookup or additional request is needed.
    const rows=(response as {actions?:unknown}).actions;
    if(!Array.isArray(rows))return response;
    return {...response,actions:rows.map(row=>{
      if(!row||row.actionKind!=='wallet.transfer.connect'||typeof row.transferId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(row.transferId))return row;
      return {...row,publicTransferId:'tx:'+createHash('sha256').update(`wallet_public_ledger:transfer:${row.transferId}`).digest('hex').slice(0,24)};
    })};
  })().finally(() => pending.delete(key));
  pending.set(key, request); return request;
}
export async function publicNetworkMiddleware(req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> {
  if (!req.url?.startsWith(PATH)) { next(); return; }
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') { res.writeHead(405, { Allow: 'GET' }); res.end(); return; }
  const parsed = parsePublicNetworkRequest(req.url); if (!parsed) { res.writeHead(400); res.end(); return; }
  try {
    const financialHead=parsed.source!=='proofs'&&!parsed.cursor;
    const result=await readSharedPublicSource(parsed.source,parsed.cursor,parsed.afterPublication,financialHead||parsed.afterSeq?{fresh:true,...(parsed.afterSeq?{afterSeq:parsed.afterSeq}:{})}:undefined);
    res.writeHead(200,{ 'Content-Type':'application/json', ...(financialHead?{'X-Bankeiz-Source-Observed-At':new Date().toISOString()}:{}) });
    res.end(JSON.stringify(result));
  }
  catch { res.writeHead(503, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: 'Public source temporarily unavailable.' })); }
}
export function publicNetworkPlugin(): Plugin { return { name: 'receiz-shared-public-network', configureServer(server) { server.middlewares.use((req, res, next) => { void publicNetworkMiddleware(req, res, next); }); }, configurePreviewServer(server) { server.middlewares.use((req, res, next) => { void publicNetworkMiddleware(req, res, next); }); } }; }
