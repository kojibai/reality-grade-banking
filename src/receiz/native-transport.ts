import {markTransportFailure} from './payment-recovery.js';
import {COUNTER_PRODUCT_PATH,permittedCounterProductQuery} from './counter/product-links.js';
import {isOriginalPurchasePath,ORIGINAL_TRANSFER_ROUTE} from './original-checkout-path.js';
import {governanceCursorKey} from './governance-cursor.js';
import {isPeopleSearchQuery} from './people-search.js';
import {permittedOrganizerPath} from './organizer-paths.js';
import {permittedTwinConversationRead} from './twin-conversations.js';
import { BANK_APPLICATION_ID, isBankNativeApplicationId, bankNoteRpId } from './config.js';
import { NATIVE_EXECUTION_POST_PATHS, permittedNativeExecutionRead } from './native-execution-paths.js';
import { isNativeChatStreamPath, NATIVE_CHAT_STREAM_TIMEOUT_MS, permittedNativeChatPath } from './native-chat-paths.js';

export const NATIVE_PATHS: Readonly<Record<string, string>> = {
  '/api/drive': 'POST',
  '/api/signer/v4/receiz/enroll': 'POST',
  '/api/receiz/ownership/bearer-claim': 'POST',
  '/api/document-verify': 'POST',
  '/api/auth/receiz-id/continue': 'POST',
  '/api/auth/receiz-id/account-match': 'POST',
  '/api/auth/receiz-id/switch': 'POST',
  '/api/sdk/v1/identity/proof-authority/exchange': 'POST',
  '/api/sdk/v1/auth/granted-scopes': 'GET',
  '/api/connect/wallet/me': 'GET',
  '/api/connect/market/portfolio': 'GET',
  '/api/connect/market/shares/trade/cancel': 'POST',
  '/api/connect/transfers': 'POST',
  '/api/connect/transfers/public-note': 'POST',
  [ORIGINAL_TRANSFER_ROUTE]: 'POST',
  '/api/connect/transfers/cancel': 'POST',
  '/api/chat/conversations': 'POST',
  '/api/connect/payments/checkout': 'POST',
  '/api/connect/payments/session': 'GET',
  '/api/sdk/v1/runtime/qualify': 'POST',
  '/api/sdk/v1/sources/publish': 'POST',
  '/api/sdk/v1/runtime/authority-sessions/open': 'POST',
  '/api/sdk/v1/runtime/authority-sessions/refresh': 'POST',
  '/api/sdk/v1/runtime/authority-sessions/close': 'POST',
  '/api/sdk/v1/subjects/admit': 'POST',
};
export function permittedNativePath(path: string, method: string): boolean {
  let url: URL; try { url = new URL(path, 'https://receiz.com'); } catch { return false; }
  if (url.origin !== 'https://receiz.com' || url.username || url.password || url.hash) return false;
  if(url.pathname===COUNTER_PRODUCT_PATH)return method.toUpperCase()==='POST'?!url.search:method.toUpperCase()==='GET'&&permittedCounterProductQuery(url.searchParams);
  if(isOriginalPurchasePath(url,method.toUpperCase()))return true;
  if(/^\/api\/public-proof\/bankeiz-voting-[a-f0-9]{64}$/.test(url.pathname))return method.toUpperCase()==='GET'&&!url.search;
  if(url.pathname==='/api/public-proof/registry/feed')return method.toUpperCase()==='POST'&&!url.search;
  if(url.pathname==='/api/public-proof/namespace/bankeiz-voting')return method.toUpperCase()==='GET'&&url.searchParams.getAll('limit').length===1&&url.searchParams.get('limit')==='12'&&[...url.searchParams.keys()].every(k=>k==='limit'||k==='after')&&url.searchParams.getAll('after').length<=1&&(!url.searchParams.has('after')||Boolean(governanceCursorKey(url.searchParams.get('after'))));
  if(url.pathname==='/api/connect/merchant-counter'){const keys=[...url.searchParams.keys()];return method.toUpperCase()==='POST'?!url.search:method.toUpperCase()==='GET'&&(keys.length===0||keys.length===1&&(url.searchParams.getAll('after').length===1&&/^(0|[1-9]\d{0,14})$/.test(url.searchParams.get('after')??'')||url.searchParams.getAll('resume').length===1&&/^(0|[1-9]\d{0,14})$/.test(url.searchParams.get('resume')??'')||url.searchParams.getAll('saleDigest').length===1&&/^[a-f0-9]{64}$/.test(url.searchParams.get('saleDigest')??'')||url.searchParams.getAll('image').length===1&&/^[a-f0-9]{64}$/.test(url.searchParams.get('image')??'')||url.searchParams.getAll('request').length===1&&/^[a-f0-9]{64}$/.test(url.searchParams.get('request')??'')));}
  if(permittedOrganizerPath(url,method))return true;
  if(url.pathname==='/api/connect/profile/analytics')return method.toUpperCase()==='GET'&&!url.search;
  if(permittedTwinConversationRead(url))return method.toUpperCase()==='GET';
  if(url.pathname==='/api/connect/payments/session'&&method.toUpperCase()==='DELETE')return [...url.searchParams.keys()].length===1&&url.searchParams.getAll('sessionId').length===1&&/^cs_[a-zA-Z0-9_]{8,200}$/.test(url.searchParams.get('sessionId')??'');
  if(url.pathname==='/api/receiz/identity/profile')return method.toUpperCase()==='PATCH'&&!url.search;
  if(/^\/api\/connect\/vault\/(?:custody|market-shares\/(?:prepare|execute|recover|portfolio|source))$/.test(url.pathname))return method.toUpperCase()==='POST'&&[...url.searchParams.keys()].length===1&&url.searchParams.getAll('applicationId').length===1&&url.searchParams.get('applicationId')===BANK_APPLICATION_ID;
  if(url.pathname==='/api/connect/vault/public')return method.toUpperCase()==='GET'&&[...url.searchParams.keys()].length===2&&url.searchParams.getAll('vaultId').length===1&&url.searchParams.getAll('proof').length===1&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(url.searchParams.get('vaultId')??'')&&/^[a-f0-9]{64}$/.test(url.searchParams.get('proof')??'');
  if(url.pathname==='/api/profile/me/media')return method.toUpperCase()==='POST'&&!url.search;
  if(url.pathname==='/api/profile/username/availability')return method.toUpperCase()==='GET'&&[...url.searchParams.keys()].length===1&&url.searchParams.getAll('username').length===1&&/^[a-z0-9_]{3,24}$/.test(url.searchParams.get('username')??'');
  if (url.pathname === '/api/connect/profile/showcase/publication') {
    const keys=[...url.searchParams.keys()],single=(key:string)=>url.searchParams.getAll(key).length===1;
    if(!single('applicationId')||url.searchParams.get('applicationId')!==BANK_APPLICATION_ID||keys.some(key=>!['applicationId','username','block','action','cursor'].includes(key)||!single(key)))return false;
    if(method.toUpperCase()==='POST')return keys.length===1||(keys.length===2&&url.searchParams.get('action')==='private-original-upload');
    if(method.toUpperCase()!=='GET'||!single('username')||!/^[a-z0-9_]{3,24}$/.test(url.searchParams.get('username')??''))return false;
    if(url.searchParams.has('action'))return url.searchParams.get('action')==='inventory'&&!url.searchParams.has('block')&&(!url.searchParams.has('cursor')||(url.searchParams.get('cursor')!.length<=4096&&!/[\u0000-\u001f\u007f]/.test(url.searchParams.get('cursor')!)));
    return !url.searchParams.has('cursor')&&(!url.searchParams.has('block')||(url.searchParams.get('block')!.length<=8192&&!/[\u0000-\u001f\u007f]/.test(url.searchParams.get('block')!)));
  }
  if (url.pathname === '/api/connect/offline-notes/connected') {
    const keys=[...url.searchParams.keys()],verb=method.toUpperCase();
    if(!['POST','GET'].includes(verb)||url.searchParams.getAll('origin').length!==1||!bankNoteRpId(url.searchParams.get('origin')??'')||keys.some(key=>!['origin','allocationId','noteId','intent','recipientUserId'].includes(key)||url.searchParams.getAll(key).length!==1))return false;
    if(verb==='POST')return keys.length===1;
    if(url.searchParams.has('recipientUserId'))return keys.length===3&&url.searchParams.get('intent')==='quote'
      &&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(url.searchParams.get('recipientUserId')??'');
    return keys.length===2&&(url.searchParams.has('intent')?url.searchParams.get('intent')==='quote':url.searchParams.has('allocationId')?/^[a-f0-9]{64}$/.test(url.searchParams.get('allocationId')??''):/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(url.searchParams.get('noteId')??''));
  }
  if(url.pathname==='/api/mcp/account')return method.toUpperCase()==='POST'&&!url.search;
  if(/^\/api\/mcp\/device\/attempt\/[A-Za-z0-9_-]{1,160}$/.test(url.pathname))return method.toUpperCase()==='GET'&&!url.search;
  if (permittedNativeChatPath(url, method)) return true;
  if (/^\/api\/developers\/twin\/[a-z0-9_]{3,24}\/money$/.test(url.pathname)) {const keys=[...url.searchParams.keys()];return method.toUpperCase()==='POST'?!url.search:method.toUpperCase()==='GET'&&keys.every(k=>k==='cursor')&&url.searchParams.getAll('cursor').length<=1&&(!url.searchParams.has('cursor')||/^[A-Za-z0-9_-]{1,500}$/.test(url.searchParams.get('cursor')??''));}
  if (/^\/api\/developers\/twin\/[a-z0-9_]{3,24}\/message$/.test(url.pathname)) return method.toUpperCase()==='POST'&&!url.search;
  if(url.pathname==='/api/connect/market/share-certificates/operations/close')return method.toUpperCase()==='POST'&&!url.search;
  if(url.pathname==='/api/connect/market/share-certificates')return method.toUpperCase()==='GET'&&[...url.searchParams.keys()].every(k=>k==='cursor')&&url.searchParams.getAll('cursor').length<=1&&(!url.searchParams.has('cursor')||/^[a-f0-9-]{36}$/i.test(url.searchParams.get('cursor')??''));
  if(['/api/connect/market/shares/export','/api/connect/market/shares/import'].includes(url.pathname))return method.toUpperCase()==='POST'&&!url.search;
  const certificate=/^\/api\/(connect\/market|market)\/share-certificates\/([^/]+)(?:\/(download|trade))?$/.exec(url.pathname);
  if(certificate){let token:string;try{token=decodeURIComponent(certificate[2]);}catch{return false;}return /^[A-Za-z0-9._:-]{16,200}$/.test(token)&&!url.search&&(certificate[1]==='market'?!certificate[3]&&method.toUpperCase()==='GET':method.toUpperCase()===(certificate[3]==='trade'?'POST':'GET'));}
  if (url.pathname === '/api/connect/market/shares/trade') return method.toUpperCase()==='POST'?!url.search:method.toUpperCase()==='GET'&&[...url.searchParams.keys()].length===1&&url.searchParams.getAll('clientNonce').length===1&&/^[A-Za-z0-9._:-]{8,120}$/.test(url.searchParams.get('clientNonce')??'');
  if (url.pathname === '/api/connect/market/shares/quote') {
    const side=url.searchParams.get('side'),amount=url.searchParams.has('amountUsd')?'amountUsd':'shareQuantity',id=url.searchParams.get('marketItemId');
    return method.toUpperCase()==='GET'&&['buy','sell'].includes(side??'')&&(side==='sell'||amount==='amountUsd')&&!!id&&id.length<=512&&!/[\u0000-\u0020\u007f]/.test(id)&&(!url.searchParams.has('balance')||side==='sell'&&url.searchParams.getAll('balance').length===1&&url.searchParams.get('balance')==='omit')&&[...url.searchParams.keys()].length===(url.searchParams.has('balance')?4:3)&&['marketItemId','side',amount].every(key=>url.searchParams.getAll(key).length===1)&&(amount==='amountUsd'?/^(0|[1-9]\d{0,15})\.\d{2}$/:/^(0|[1-9]\d{0,11})\.\d{6}$/).test(url.searchParams.get(amount)??'');
  }
  if (url.pathname === '/api/chat/users/search') return method.toUpperCase()==='GET' && [...url.searchParams.keys()].length===1 && url.searchParams.getAll('q').length===1 && isPeopleSearchQuery(url.searchParams.get('q'));
  if (url.pathname === '/api/connect/transfers' && method.toUpperCase()==='GET') {
    const keys=[...url.searchParams.keys()];
    if(url.searchParams.has('saleDigest'))return /^[a-f0-9]{64}$/.test(url.searchParams.get('saleDigest')??'')&&keys.every(key=>['saleDigest','cursor'].includes(key)&&url.searchParams.getAll(key).length===1)&&(!url.searchParams.has('cursor')||/^[A-Za-z0-9_-]{1,2048}$/.test(url.searchParams.get('cursor')??''));
    if(keys.length===2)return url.searchParams.getAll('clientNonce').length===1&&url.searchParams.getAll('transferId').length===1&&/^[A-Za-z0-9._:-]{8,120}$/.test(url.searchParams.get('clientNonce')??'')&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(url.searchParams.get('transferId')??'');
    return keys.length===1 && (url.searchParams.has('clientNonce') ? /^[A-Za-z0-9._:-]{8,120}$/.test(url.searchParams.get('clientNonce')??'') : /^\d{1,18}\.\d{2}$/.test(url.searchParams.get('amountUsd')??''));
  }
  if (/^\/api\/connect\/bank\/(?:payments\/(?:prepare|execute|recover)|assets\/(?:prepare|execute|recover|portfolio|governance|public-projection))$/.test(url.pathname)) return method.toUpperCase() === 'POST' && [...url.searchParams.keys()].length === 1 && url.searchParams.getAll('applicationId').length === 1 && (url.pathname.endsWith('/recover') ? isBankNativeApplicationId(url.searchParams.get('applicationId')) : url.searchParams.get('applicationId') === BANK_APPLICATION_ID);
  if (url.pathname === '/api/connect/bank/original-pieces') {
    return method.toUpperCase() === 'POST' && url.searchParams.size === 1 && url.searchParams.get('applicationId') === BANK_APPLICATION_ID;
  }
  if (url.pathname === '/api/connect/bank/offline-reserve') {
    return method.toUpperCase() === 'POST' && url.searchParams.size === 1 && url.searchParams.get('applicationId') === BANK_APPLICATION_ID;
  }
  if (url.pathname === '/api/connect/bank/prepare') return method.toUpperCase() === 'POST' && [...url.searchParams.keys()].length === 1 && url.searchParams.get('applicationId') === BANK_APPLICATION_ID;
  if (url.pathname === '/api/connect/account-proof') return method.toUpperCase() === 'GET' && [...url.searchParams.keys()].length === 1 && url.searchParams.get('applicationId') === BANK_APPLICATION_ID;
  if (url.pathname === '/api/connect/account-proof/sources') return method.toUpperCase() === 'POST' && [...url.searchParams.keys()].length === 1 && url.searchParams.get('applicationId') === BANK_APPLICATION_ID;
  if (url.pathname === '/api/connect/account-proof/sharing') return ['GET', 'POST'].includes(method.toUpperCase()) && [...url.searchParams.keys()].length === 1 && isBankNativeApplicationId(url.searchParams.get('applicationId'));
  if (url.pathname.startsWith('/api/sdk/v1/execution/') && !NATIVE_EXECUTION_POST_PATHS.includes(url.pathname)) return permittedNativeExecutionRead(url, method);
  if (NATIVE_EXECUTION_POST_PATHS.includes(url.pathname)) return method.toUpperCase() === 'POST' && [...url.searchParams.keys()].length === 1 && url.searchParams.get('applicationId') === BANK_APPLICATION_ID;
  if (['/api/connect/offline-notes/funding', '/api/connect/offline-notes/redemption'].includes(url.pathname)) {
    const verb = method.toUpperCase(), recoveryKey = url.pathname.endsWith('/funding') ? 'allocationId' : 'noteId';
    const allowed = verb === 'POST' ? ['origin'] : ['origin', recoveryKey];
    if (!['GET', 'POST'].includes(verb) || [...url.searchParams.keys()].some(key => !allowed.includes(key) || url.searchParams.getAll(key).length !== 1) || !bankNoteRpId(url.searchParams.get('origin') ?? '')) return false;
    return verb === 'POST' ? !url.searchParams.has(recoveryKey) : recoveryKey === 'allocationId' ? /^[a-f0-9]{64}$/.test(url.searchParams.get(recoveryKey) ?? '') : /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(url.searchParams.get(recoveryKey) ?? '');
  }
  if (url.pathname === '/api/connect/offline-notes/custody/attestation') {
    const origins = url.searchParams.getAll('origin');
    const platforms = url.searchParams.getAll('platform');
    if (!['GET', 'POST'].includes(method.toUpperCase()) || origins.length !== 1
      || url.searchParams.size !== origins.length + platforms.length) return false;
    return platforms.length === 0 ? Boolean(bankNoteRpId(origins[0]))
      : platforms.length === 1 && origins[0] === 'https://bankeiz.com'
        && ['android', 'android-note', 'android-note-reserve'].includes(platforms[0]);
  }
  if(url.pathname==='/api/connect/originals-qualification')return method.toUpperCase()==='GET'&&[...url.searchParams.keys()].length===1&&url.searchParams.getAll('applicationId').length===1&&url.searchParams.get('applicationId')===BANK_APPLICATION_ID;
  if (url.pathname === '/api/wallet/ledger') return method.toUpperCase() === 'GET' && url.searchParams.get('limit') === '100' && url.searchParams.get('includeReceiz') === '0' && [...url.searchParams.keys()].every(key => (['limit', 'includeReceiz', 'cursor'].includes(key) || key==='currencyActivity'&&url.searchParams.get(key)==='1') && url.searchParams.getAll(key).length === 1) && (!url.searchParams.has('cursor') || /^[A-Za-z0-9_-]{1,2048}$/.test(url.searchParams.get('cursor')!));
  if (/^\/api\/sdk\/v1\/subjects\/receiz%3Asubject%3A[a-f0-9]{64}\/state$/.test(url.pathname)) return method.toUpperCase() === 'GET' && !url.search;
  if (NATIVE_PATHS[url.pathname] !== method.toUpperCase()) return false;
  if (url.pathname === '/api/sdk/v1/runtime/qualify' || url.pathname === '/api/sdk/v1/sources/publish' || url.pathname.startsWith('/api/sdk/v1/runtime/authority-sessions/')) return [...url.searchParams.keys()].length === 1 && url.searchParams.get('applicationId') === BANK_APPLICATION_ID;
  if (url.pathname === '/api/connect/wallet/me' && url.search) return url.searchParams.get('history') === '1' && [...url.searchParams.keys()].every(key => ['history','after'].includes(key) && url.searchParams.getAll(key).length===1) && (!url.searchParams.has('after') || /^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|\+00:00)$/.test(url.searchParams.get('after')!) && url.searchParams.get('after')!.length<=40);
  if (!url.search) return url.pathname !== '/api/connect/payments/session';
  return url.pathname === '/api/connect/payments/session' && [...url.searchParams.keys()].length === 1 && /^cs_[a-zA-Z0-9_]{8,200}$/.test(url.searchParams.get('sessionId') ?? '');
}
export function currencyDeliveryPath(path:string,headers?:HeadersInit){
  return path==='/api/connect/bank/assets/portfolio'&&new Headers(headers).get('accept')==='text/event-stream';
}
export function nativeRequestTimeout(input: RequestInfo | URL,method=input instanceof Request ? input.method : 'GET',headers?:HeadersInit): number {
  const url = new URL(input instanceof Request ? input.url : String(input), 'https://receiz.com');
  if(currencyDeliveryPath(url.pathname,headers))return 100_000;
  // Keep the signed publication response inside the deployed 300s relay
  // budget, with time for the relay to return and clean up.
  if(url.pathname==='/api/connect/profile/showcase/publication'&&method.toUpperCase()==='POST')return 280_000;
  return isNativeChatStreamPath(url.pathname) ? NATIVE_CHAT_STREAM_TIMEOUT_MS : 60_000;
}
export const nativeFetch: typeof fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), 'https://receiz.com');
  const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
  if (!permittedNativePath(url.href, method)) throw new Error('Unsupported Receiz bank transport.');
  const response = fetch(`/api/bank/native${url.pathname}${url.search}`, { ...init, credentials: 'omit', redirect: 'error', signal: init?.signal ?? AbortSignal.timeout(nativeRequestTimeout(input,method,init?.headers)) });
  return url.pathname.startsWith('/api/connect/transfers') || url.pathname.startsWith('/api/connect/offline-notes/') ||
    url.pathname === '/api/chat/conversations' || url.pathname === '/api/chat/users/search' ?
    response.catch(markTransportFailure) : response;
};
