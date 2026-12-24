import {creatorCode} from '../receiz/creator-report';
import {pushRouteEntry} from './route-history';
import type { Panel } from '../components/BottomNav';
import { businessCheckoutHash } from '../content/business-offer.mjs';
import type { UIAction } from './useBank';
import { nearbyPaymentHashPrefix, nearbyPaymentLinkToken } from '../receiz/wallet-nearby-link';
const storeOwnerId=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export interface ConsoleRoute { panel: Panel; sheet: UIAction | null; }
export function sheetCloseBehavior(state: { overlayEntry?: boolean; sheet?: UIAction } | null): 'back' | 'replace' { return state?.overlayEntry ? 'back' : 'replace'; }
export function routeHash(panel: Panel, action: UIAction | null = null): string {
  if(action?.kind==='messages'&&action.business)return businessCheckoutHash;
  if(action?.kind==='messages'&&action.twin)return '#account/messages/twin';
  if(action?.kind==='profile'&&action.creators)return creatorCode(action.invite)?'#account/profile/invite/'+action.invite:'#account/profile/creators';
  if(action?.kind==='profile'&&action.vaults==='create')return '#account/profile/vaults/create';
  if(action?.kind==='balance'&&action.focus==='settlement')return `#${panel}/balance/settlement`;
  if (!action) return `#${panel}`;
  if(action.kind==='store')return `#${panel}/store/${encodeURIComponent(action.ownerUid)}`;
  if(action.kind==='receive'&&action.nearbyPayment)return nearbyPaymentHashPrefix+action.nearbyPayment;
  if(action.kind==='send'&&action.nearbyGuide)return `#${panel}/send/nearby`;
  if(action.kind==='send'&&action.recipient)return `#${panel}/send/to/${encodeURIComponent(action.recipient.userId)}/${encodeURIComponent(action.recipient.username)}`;
  if(action.kind==='market-trade')return `#${panel}/market-trade/${encodeURIComponent(action.marketItemId)}/${action.side}`;
  const id = 'assetId' in action ? action.assetId : 'depositId' in action ? action.depositId : undefined;
  return `#${panel}/${action.kind}${id ? `/${encodeURIComponent(id)}` : ''}${action.kind === 'trade' ? `/${action.mode}` : ''}`;
}
export function pushBankRoute(panel:Panel,sheet:UIAction|null,stack:Pick<History,'pushState'>=history) {
  return pushRouteEntry(sheet?{panel,sheet,overlayEntry:true}:{panel,sheet},routeHash(panel,sheet),stack);
}
export function parseRoute(hash: string): ConsoleRoute {
  try {
    const [panelPart, kind, id, mode, recipientUsername] = hash.replace(/^#/, '').split('/').map(decodeURIComponent);
    const panel: Panel = ['account', 'market', 'assets', 'ledger'].includes(panelPart) ? panelPart as Panel : 'account';
    if (!kind) return { panel, sheet: null };
    if (['asset', 'proof', 'bridge'].includes(kind) && id) return { panel, sheet: { kind: kind as 'asset' | 'proof' | 'bridge', assetId: id } };
    if(kind==='market-trade'&&id&&['buy','sell'].includes(mode))return{panel,sheet:{kind:'market-trade',marketItemId:id,side:mode as 'buy'|'sell'}};
    if (kind === 'trade' && id && ['buy', 'sell'].includes(mode)) return { panel, sheet: { kind: 'trade', assetId: id, mode: mode as 'buy' | 'sell' } };
    if (kind === 'pending' && id) return { panel, sheet: { kind: 'pending', depositId: id } };
    if(kind==='send'&&id==='nearby')return {panel,sheet:{kind:'send',nearbyGuide:{}}};
    if(kind==='send'&&id==='to')return {panel,sheet:{kind:'send',...(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(mode??'')&&/^[a-z0-9_]{3,24}$/.test(recipientUsername??'')?{recipient:{userId:mode,username:recipientUsername}}:{})}};
    if(kind==='messages')return {panel,sheet:{kind:'messages',...(id==='business'?{business:true as const}:id==='twin'?{twin:true as const}:{})}};
    if(kind==='store'&&storeOwnerId.test(id??'')&&mode===undefined)return {panel,sheet:{kind:'store',ownerUid:id}};
    if(kind==='profile'&&panelPart==='account'&&id==='creators'&&hash==='#account/profile/creators')return {panel,sheet:{kind:'profile',creators:true}};
    if(kind==='profile'&&panelPart==='account'&&id==='invite'&&creatorCode(mode)&&hash==='#account/profile/invite/'+mode)return {panel,sheet:{kind:'profile',creators:true,invite:mode}};
    if(kind==='profile')return {panel,sheet:{kind:'profile',...(id==='vaults'&&mode==='create'?{vaults:'create' as const}:{})}};
    if(kind==='receive'){
      const nearbyPayment=nearbyPaymentLinkToken(hash);
      return {panel,sheet:{kind:'receive',...(nearbyPayment?{nearbyPayment}:{})}};
    }
    if(kind==='currencies'&&!id)return {panel,sheet:{kind:'currencies'}};
    if(kind==='neurons')return {panel,sheet:{kind:'neurons'}};
    if(kind==='balance')return {panel,sheet:{kind:'balance',...(id==='settlement'?{focus:'settlement' as const}:{})}};
    if (kind === 'send') return { panel, sheet: { kind: 'send', assetId: id } };
    if (['earn-originals', 'account-proof', 'deposit', 'growth', 'currency', 'exchange', 'rules', 'business'].includes(kind)) return { panel, sheet: { kind: kind as 'earn-originals' | 'account-proof' | 'deposit' | 'growth' | 'currency' | 'exchange' | 'rules' | 'business' } };
    return { panel, sheet: null };
  } catch { return { panel: 'account', sheet: null }; }
}
