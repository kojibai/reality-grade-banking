import type {CurrencyActivityTarget} from '../ledger/CurrencyActivityDetail';
import {retainPublicAsset} from '../../receiz/public-asset-page';
import {BalanceDetails} from './BalanceDetails';
import {currentAvailabilityDifference} from '../../receiz/wallet-availability';
import {AccountProofPanel} from './AccountProofPanel';
import {EarnFromOriginals} from '../qualification/EarnFromOriginals';
import {BusinessUpgradePanel} from '../messages/BusinessUpgradePanel';
import {MarketTradeFlow} from '../market/MarketTradeFlow';
import {lazy,Suspense,useEffect} from 'react';
import {CurrencySheet} from '../assets/CurrencySheet';
import {TwinNeurons} from '../messages/TwinNeurons';
import type { UIAction } from '../../core/useBank';
import type { OpenIdentity } from '../../receiz/native-identity';
import type { SharedWallet } from '../../receiz/shared-wallet';
import { Sheet } from '../../components/Sheet';
import { formatMoney } from '../../core/money';
import { LiveDeposit } from '../deposit/LiveDeposit';
import { LiveSend, LiveReceive } from './LivePayments';
import StoreManagement from './counter/StoreManagement';
import { FundedWalletBalance } from './FundedWalletPayments';
import type { PaymentRequest } from '../../receiz/payment-request';
import { LiveAssetDetail } from '../assets/LiveAssets';
import { LiveOwnership } from '../assets/LiveOwnership';
import { LiveExchange } from '../market/LiveExchange';
import type { PublicMarketItem } from '../../receiz/public-market';
import { CreateAsset } from '../assets/CreateAsset';
import {AssetCreationSheet} from '../assets/AssetCreationSheet';
import { IdentityProfile } from './IdentityProfile';
const CreatorCircle=lazy(()=>import('./CreatorCircle').then(m=>({default:m.CreatorCircle})));
export function LiveActions({ currencyActivity, action, identity, wallet, onClose, onForget, onRefresh, paymentRequest, cardResumeSessionId, onCardResumeConsumed, onOpenAssistant = onClose, onVaultsEntryConsumed, onLinkedPaymentSaved, active = true, marketItems = [], showcase, onOpen }: { currencyActivity?:(node:CurrencyActivityTarget|null)=>void;onOpen?:(action:UIAction)=>void; onOpenAssistant?:()=>void;onVaultsEntryConsumed?:()=>void; onLinkedPaymentSaved?:(token:string)=>void; cardResumeSessionId?:string|null;onCardResumeConsumed?:()=>void;marketItems?: PublicMarketItem[]; showcase?: PublicMarketItem[]; active?: boolean; action: UIAction; identity: OpenIdentity; wallet: SharedWallet | null; onClose: () => void; onForget: () => Promise<void>; onRefresh: () => void; paymentRequest?: PaymentRequest | null }) {
  useEffect(()=>{if(action.kind==='send'&&cardResumeSessionId)onCardResumeConsumed?.();},[action.kind,cardResumeSessionId,onCardResumeConsumed]);
  const titles: Record<string, string> = { neurons:'Neurons', business: 'Business', 'market-trade':'Market trade','account-proof':'Your account proof','earn-originals':'Earn from Originals',deposit: 'Add', send: 'Send', receive: 'Receive', store: 'Store', balance: 'Your balance', growth: 'Settlement', profile: 'Your Receiz ID', currency: 'New original', exchange: 'Exchange', rules: 'Money rules' };
  if(action.kind==='currencies')return <CurrencySheet activityRef={currencyActivity} key={identity.binding.artifactSha256} identity={identity} active={active} items={marketItems} onClose={onClose} onRefresh={onRefresh}/>;
  let body;
  if (action.kind === 'balance' || action.kind === 'growth') {
    const observation=identity.knownWallet?.()??null;
    const difference=currentAvailabilityDifference(wallet,observation?.history??[],observation?.observedAt??null);
    const showOfflineBalance=action.kind==='balance'&&active&&!!identity.fundedWallet;
    body=<>
      <p className="balance-label">Available balance</p>
      <div className="success-amount navy-text balance-sheet-amount">{wallet?formatMoney(wallet.totalUsdCents):'—'}</div>
      <p className="body-copy small-copy">{wallet?difference!==null?'Your Settlement calculation is below.':'Ready to send, receive or keep with you.':'Your verified account balance appears here.'}</p>
      <p className="balance-local-time">{new Date().toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})} · Local time</p>
      {showOfflineBalance&&<FundedWalletBalance key={identity.binding.artifactSha256} identity={identity} onRefresh={onRefresh} onSendNearby={onOpen?()=>onOpen({kind:'send',nearbyGuide:{}}):undefined}/>}
      <BalanceDetails wallet={wallet} observation={observation} focusSettlement={action.kind==='balance'&&action.focus==='settlement'}/>
    </>;
  }
  else if(action.kind==='earn-originals') body=<EarnFromOriginals key={`${identity.binding?.artifactSha256}:${wallet?.userId??identity.walletReceivingAddress?.()??''}`} identity={identity} accountUid={wallet?.userId??identity.walletReceivingAddress?.()??null} onOpen={onOpen}/>;
  else if (action.kind === 'neurons') body = <Suspense fallback={<p>Opening Neurons…</p>}><TwinNeurons identity={identity} onRefresh={onRefresh} onBack={onClose} onReceive={onOpen?()=>onOpen({kind:'receive'}):undefined} account active={active}/></Suspense>;
  else if (action.kind === 'account-proof') body = <AccountProofPanel identity={identity}/>;
  else if (action.kind === 'business') body = <BusinessUpgradePanel identity={identity} onOpenAssistant={onOpenAssistant} active={active}/>;
  else if(action.kind==='profile'&&action.creators){
    titles.profile=action.invite?'Creator invite':'Creator Circle';
    body=<Suspense fallback={<p>Opening Creator Circle…</p>}><CreatorCircle identity={identity} active={active} onRefresh={onRefresh} marketItems={marketItems} key={identity.binding.artifactSha256+':'+(action.invite??'')} invite={action.invite} onClose={onClose}/></Suspense>;
  }
  else if (action.kind === 'profile') body = <IdentityProfile active={active} marketItems={marketItems} accountUid={wallet?.userId} vaultsEntry={action.vaults} onUseSendNearby={onOpen?amount=>onOpen({kind:'send',nearbyGuide:{amount}}):undefined} onVaultsEntryConsumed={onVaultsEntryConsumed} identity={identity} onForget={onForget} onRefresh={onRefresh} />;
  else if (action.kind === 'currency') body = <CreateAsset marketItems={marketItems} active={active} identity={identity} onRefresh={onRefresh} onClose={onClose} />;
  else if(action.kind==='market-trade') body=<MarketTradeFlow key={`${identity.binding?.artifactSha256}:${action.marketItemId}:${action.side}`} identity={identity} wallet={wallet} intent={{itemId:action.marketItemId,side:action.side,title:marketItems.find(item=>item.id===action.marketItemId)?.title??'Proof object'}} onRefresh={onRefresh}/>;
  else if (action.kind === 'trade') body = <LiveOwnership identity={identity} mode={action.mode} initialDigest={action.assetId} onRefresh={onRefresh} />;
  else if (action.kind === 'exchange') body = <LiveExchange identity={identity} items={marketItems} onRefresh={onRefresh} />;
  else if(action.kind==='store'){
    const ownerUid=identity.walletReceivingAddress?.()??wallet?.userId;
    body=ownerUid===action.ownerUid&&identity.merchantCounter
      ? <StoreManagement key={ownerUid} identity={identity} username={identity.confirmedAccountUsername?.()??identity.accountUsername?.()??''} onBack={onClose} backLabel="Account"/>
      : <p className="body-copy">Open the Receiz ID that owns this store to manage it.</p>;
  }
  else if (action.kind === 'receive') {
    const payment=action.nearbyPayment;
    body=<LiveReceive identity={identity} onRefresh={onRefresh} active={active} linkedPayment={payment}
      onLinkedPaymentSaved={payment?()=>onLinkedPaymentSaved?.(payment):undefined}/>;
  }
  else if (action.kind === 'deposit') body = <LiveDeposit identity={identity} onClose={onClose} onRefresh={onRefresh} resumeSessionId={cardResumeSessionId} onResumeConsumed={onCardResumeConsumed} onCreateAsset={onOpen?()=>onOpen({kind:'currency'}):undefined} />;
  else if (action.kind === 'send') body = <LiveSend onBuyCurrency={onOpen?item=>{retainPublicAsset(item);onOpen({kind:'market-trade',side:'buy',marketItemId:item.id});}:undefined} onNeurons={onOpen?()=>onOpen({kind:'neurons'}):undefined} marketItems={marketItems} showcase={showcase} active={active} identity={identity} onRefresh={onRefresh} wallet={wallet} initialRequest={action.nearbyGuide?null:action.paymentRequest??(action.recipient?null:paymentRequest)} initialRecipient={action.recipient} initialNearbyGuide={action.nearbyGuide} onClose={onClose} />;
  else if (action.kind === 'pending' || action.kind === 'asset' || action.kind === 'proof') body = <LiveAssetDetail identity={identity} active={active} onRefresh={onRefresh} marketItems={marketItems} onTrade={onOpen?(side,marketItemId)=>onOpen({kind:'market-trade',side,marketItemId}):undefined} digest={action.kind === 'pending' ? action.depositId : action.assetId} />;
  else if (action.kind === 'bridge') body = <LiveOwnership identity={identity} marketItems={marketItems} showcase={showcase} mode="send" initialDigest={action.assetId} onRefresh={onRefresh} />;
  else body = <div className="empty-state"><h3>Automatic transfers are not available yet.</h3><p>You can review and approve each transfer from Send.</p></div>;
  return action.kind==='currency'?<AssetCreationSheet active={active} onClose={onClose}>{body}</AssetCreationSheet>:<Sheet active={active} title={titles[action.kind] ?? 'Your asset'} onClose={onClose}>{body}</Sheet>;
}
