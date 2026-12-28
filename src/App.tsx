import type {CurrencyActivityTarget} from './features/ledger/CurrencyActivityDetail';
import type {EmailMessageObservation} from './receiz/email-message-entry';
import {useMeetingEntry} from './features/messages/useMeetingEntry';
import {InlineOpening} from './components/InlineOpening';
import {clearNotificationUrl,notificationFromUrl,notificationTarget,type NotificationTarget} from './pwa/notification-target';
import {publishAccountAppearance} from './receiz/account-appearance';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal, flushSync } from 'react-dom';
import {bankTwinContextRecords} from './receiz/twin-bank-context';
import {mergePublicRecords} from './receiz/public-network';
import {useAssetEntry} from './features/assets/useAssetEntry';
import {useBusinessEntry} from './features/messages/useBusinessEntry';
import {MessagesPanel} from './features/messages/MessagesPanel';
import {identityProfileAvatar,identityProfileName,identityProfileUsername} from './receiz/profile-avatar';
import { ConsoleShell } from './components/ConsoleShell';
import { BottomNav, type Panel } from './components/BottomNav';
import { Market } from './features/market/Market';
import {ReceiptView} from './features/receipts/ReceiptView';
import { Ledger } from './features/ledger/Ledger';
import { Entrance } from './features/identity/Entrance';
import {AccountOpening} from './features/identity/AccountOpening';
import { LiveAccount } from './features/account/LiveAccount';
import { LiveActions } from './features/account/LiveActions';
import { parseRoute, pushBankRoute, routeHash, sheetCloseBehavior } from './core/routes';
import {requestBankNavigation} from './core/bank-navigation';
import {useScrollReveal} from './core/useScrollReveal';
import type { UIAction } from './core/useBank';
import { useNativeAccount } from './receiz/useNativeAccount';
import { projectPersonalHistory } from './receiz/personal-history';
import { usePrivateHistory } from './receiz/usePrivateHistory';
import { usePublicMarket } from './receiz/usePublicMarket';
import { displayAsset } from './receiz/market-categories';
import { projectAccountShowcase } from './receiz/account-showcase';
import {useMarketPortfolio} from './receiz/useMarketPortfolio';
import {useInvestmentHistory} from './receiz/market-projection/useInvestmentHistory';
import { LiveAssets } from './features/assets/LiveAssets';
import { BANK_PUBLIC_ORIGIN } from './receiz/config';
import { parsePaymentRequest } from './receiz/payment-request';
import { CardDepositReturn, readCardReturn, readCardResume } from './features/deposit/CardDepositReturn';
import {PublicAssetTradePortal} from './features/market/PublicAssetTradePortal';
import {PublicProfilePortal} from './features/account/PublicProfilePortal';
import {consumeProfileAccountAction,readProfileAccountAction,subscribeProfileActions} from './receiz/profile-actions';
import {BankDrive, GuestDrive} from './drive/BankDrive';
import {driveRoute,openDrive} from './drive/navigation';
import type {Grant as DriveGrant} from './drive/model';
import {driveInvitation} from './drive/invitation';
import {pushRouteEntry} from './core/route-history';
import {BankMark} from './components/BankMark';
import {vaultLocation} from './receiz/vault/location';
import './styles/bank-dock.css';
const VaultPage=lazy(()=>import('./features/vault/VaultPage').then(module=>({default:module.VaultPage})));
const EmailPaymentEntry=lazy(()=>import('./features/account/EmailPaymentEntry').then(module=>({default:module.EmailPaymentEntry})));
const EmailMeetingEntry=lazy(()=>import('./features/account/EmailMeetingEntry').then(module=>({default:module.EmailMeetingEntry})));
const EmailMessageEntry=lazy(()=>import('./features/account/EmailMessageEntry').then(module=>({default:module.EmailMessageEntry})));
export default function App() {
 const [emailMeetingOpened,setEmailMeetingOpened]=useState(false);
 const [emailMessageOpened,setEmailMessageOpened]=useState<EmailMessageObservation|null>(null);
 if(!emailMeetingOpened&&location.pathname==='/'&&new URLSearchParams(location.search).getAll('emailMeeting').length===1&&new URLSearchParams(location.search).get('emailMeeting')==='1')return <Suspense fallback={<AccountOpening resuming/>}><EmailMeetingEntry onOpened={()=>setEmailMeetingOpened(true)}/></Suspense>;
 if(!emailMessageOpened&&location.pathname==='/'&&new URLSearchParams(location.search).getAll('emailMessage').length===1&&new URLSearchParams(location.search).get('emailMessage')==='1')return <Suspense fallback={<AccountOpening resuming/>}><EmailMessageEntry onOpened={setEmailMessageOpened}/></Suspense>;
 if(['/receive','/receive/'].includes(location.pathname))return <Suspense fallback={<InlineOpening label="Reading your invitation"/>}><EmailPaymentEntry/></Suspense>;
 return <MainApp verifiedEmailMessage={emailMessageOpened}/>;
}
function MainApp({verifiedEmailMessage}:{verifiedEmailMessage?:EmailMessageObservation|null}) {
 const [receipt,setReceipt]=useState(location.pathname==='/receipt/'?location.href:null);
 const [vault,setVault]=useState(()=>vaultLocation(location.href));
 const bankMounted=useRef(!receipt&&!vault);
 useEffect(()=>{const changed=()=>{setReceipt(location.pathname==='/receipt/'&&!document.getElementById('root')?.hidden?location.href:null);setVault(vaultLocation(location.href));if(location.pathname==='/')bankMounted.current=true;};addEventListener('popstate',changed);addEventListener('bankeiz:receipt',changed);addEventListener('receiz-bank:surface',changed);return()=>{removeEventListener('popstate',changed);removeEventListener('bankeiz:receipt',changed);removeEventListener('receiz-bank:surface',changed);};},[]);
 const session=readCardReturn(location.search);
 return <>{(bankMounted.current||!receipt&&!vault)&&<div hidden={!!receipt||!!vault} inert={!!receipt||!!vault}>{session?<CardDepositReturn sessionId={session}/>:<BankApp verifiedEmailMessage={verifiedEmailMessage}/>}</div>}{vault&&<Suspense fallback={<main className="vault-loading" role="status"><InlineOpening label="Preparing the record"/></main>}><VaultPage route={vault}/></Suspense>}{receipt&&document.body.dataset.bankSurface!=='receipt'&&<ReceiptView key={receipt} onBack={()=>{if(history.state?.bankReceipt)history.back();else{history.replaceState(null,'','/#ledger');dispatchEvent(new Event('bankeiz:receipt'));dispatchEvent(new Event('receiz-bank:surface'));}}}/>}</>;
}
function RetainedBankNavigation({onBank,panel,navigate,deposit}:{onBank:boolean;panel:Panel|null;navigate:(panel:Panel)=>void;deposit:()=>void}) {
 const {away,reveal}=useScrollReveal(!onBank,'#retained-bank-navigation button:focus-visible',undefined,true);
 return createPortal(<div id="retained-bank-navigation" data-public={!onBank||undefined} data-tucked={!onBank&&away||undefined} onFocus={reveal}>
  <BottomNav panel={onBank?panel:null}
    onNavigate={next=>{if(onBank)navigate(next);else requestBankNavigation(routeHash(next));}}
    onDeposit={()=>{if(onBank)deposit();else requestBankNavigation(routeHash('account',{kind:'deposit'}));}}/>
 </div>,document.body);
}
const EMPTY_MARKET_ITEMS:import('./receiz/public-market').PublicMarketItem[]=[];
function BankApp({verifiedEmailMessage}:{verifiedEmailMessage?:EmailMessageObservation|null}) {
  const [onBank, setOnBank] = useState(location.pathname === '/');
  const [drive,setDrive]=useState(driveRoute);
  const [invitation]=useState(driveInvitation);
  const account = useNativeAccount(invitation);
  const leaveDrive=useCallback((next:Panel='account',action:UIAction|null=null)=>{
    const path='/'+routeHash(next,action);
    const state={panel:next,sheet:action,overlayEntry:!!action};
    if(!pushRouteEntry(state,path))history.replaceState(state,'',path);
    dispatchEvent(new Event('receiz-bank:surface'));
    scrollTo(0,0);
  },[]);
  const driveHome=useCallback(()=>leaveDrive(),[leaveDrive]);
  const [arrival,setArrival]=useState<DriveGrant>();
  const consume=useCallback(()=>setArrival(undefined),[]);
  const enterDrive=async(item:DriveGrant,stay=false)=>{
    if(driveRoute()!==item.id || account.opening || account.busy)return;
    if(!account.identity){
      if(account.error || invitation)throw Error("Open the original account to continue.");
      await account.create(true);
    }
    if(stay||driveRoute()!==item.id)return;
    setArrival(item);
  };
  useEffect(()=>{
    if(!arrival)return;
    if(!account.identity && !account.busy){consume();return;}
    if(drive===arrival.id && account.identity)openDrive();
    else if(drive!=="")consume();
  },[arrival,account.identity,account.busy,drive,consume]);
  const businessEntry=useBusinessEntry(account,onBank);
  const meetingEntry=useMeetingEntry(account,onBank);
  useAssetEntry(account,onBank);
  const [profileRevision,setProfileRevision]=useState(0);
  useEffect(()=>{const updated=()=>setProfileRevision(value=>value+1);addEventListener('bankeiz:profile-updated',updated);return()=>removeEventListener('bankeiz:profile-updated',updated);},[]);
  const identityImage=useMemo(()=>account.identity?identityProfileAvatar(account.identity):null,[account.identity,profileRevision]);
  const identityUsername=account.identity?identityProfileUsername(account.identity):null;
  useEffect(()=>{if(account.identity)publishAccountAppearance({avatarUrl:identityImage,name:identityProfileName(account.identity),username:identityUsername??undefined,accountUid:account.identity.knownProfile?.()?.userId??account.identity.knownWallet?.()?.wallet.userId,identityKeyId:account.identity.binding.keyId});else if(!account.opening&&!account.busy)publishAccountAppearance(null);},[account.identity,identityImage,identityUsername,account.opening,account.busy,profileRevision]);
  const profileAction=useSyncExternalStore(subscribeProfileActions,readProfileAccountAction,()=>null);
  const messageEntryAttempt=useRef<number|null>(null);
  useEffect(()=>{
    // The explicit Message tap continues through the existing account owner.
    // Let saved-account restoration finish first; a failure must never replace it.
    if(!onBank||profileAction?.kind!=='messages'||account.identity||account.opening||account.busy||account.error||messageEntryAttempt.current===profileAction.id)return;
    messageEntryAttempt.current=profileAction.id;void account.create(true);
  },[onBank,profileAction,account.identity,account.opening,account.busy,account.error,account.create]);
  const [notification,setNotification]=useState<NotificationTarget|null>(()=>notificationFromUrl(location.search));
  useEffect(()=>{if(!('serviceWorker'in navigator))return;const receive=(event:MessageEvent)=>{if(event.data?.type!=='BANK_NOTIFICATION_OPEN')return;const target=notificationTarget(event.data.target);setNotification(target);history.replaceState({panel:'account',sheet:{kind:'messages'}},'', '/'+location.search+'#account/messages');dispatchEvent(new PopStateEvent('popstate'));};navigator.serviceWorker.addEventListener('message',receive);return()=>navigator.serviceWorker.removeEventListener('message',receive);},[]);
  const [messageRecipient,setMessageRecipient]=useState<{owner:typeof account.identity;id:number;person:{userId:string;username:string;displayName:string;avatarUrl:string|null}}|null>(null);
  // The entrance has no market consumers. Reuse any carried catalog when
  // the account opens, then start the existing live reconciliation.
  const entryRoute=useMemo(()=>parseRoute(location.hash),[]);
  const [panel, setPanel] = useState<Panel>(entryRoute.panel), [sheet, setSheet] = useState<UIAction | null>(entryRoute.sheet);
  const investments=useMarketPortfolio(account.identity,onBank);
  // Account displays investment values, plus titles for the public showcase.
  // Preserve the full held catalog. Price the rest synchronously on navigation.
  const accountPricing=useMemo(()=>{
    const ids=new Set<string>();
    for(const position of investments.data?.positions??[]){
      ids.add(position.marketItemId);
      if(position.assetId)ids.add(position.assetId);
    }
    return ids;
  },[investments.data?.positions]);
  const marketActive=onBank&&Boolean(account.identity);
  // These sheets use their own data. Opening one over Account or Ledger
  // must not start repricing the entire hidden Market on every pulse.
  const accountOnly=(panel==='account'||panel==='ledger')&&
    (!sheet||sheet.kind==='currencies'||sheet.kind==='neurons'||sheet.kind==='messages'||sheet.kind==='receive'||sheet.kind==='balance'
      ||sheet.kind==='send'||sheet.kind==='profile'||sheet.kind==='deposit'||sheet.kind==='account-proof'
      ||sheet.kind==='growth'||sheet.kind==='business'||sheet.kind==='rules');
  // The editor fully covers Market. Keep its held catalog subscription
  // for local admissions, but pause remote refresh and chart calculations.
  const creatingAsset=sheet?.kind==='currency';
  const publicMarket = usePublicMarket(marketActive&&!creatingAsset,marketActive,
    onBank&&accountOnly?accountPricing:undefined);
  const accountName = account.identity?.accountUsername?.() ?? account.identity?.username ?? null;
  const showcaseUid = account.wallet?.userId ?? account.identity?.walletReceivingAddress?.();
  const showcase = useMemo(() => {
    const name = identityUsername && identityUsername !== accountName && showcaseUid && publicMarket.catalog?.publicProfileHeads?.some(({profile})=>profile.userId===showcaseUid&&profile.username===identityUsername) ? identityUsername : accountName;
    return projectAccountShowcase(publicMarket.catalog, name, displayAsset);
  }, [publicMarket.catalog, identityUsername, accountName, showcaseUid]);
  const [paymentRequest] = useState(() => { try { return location.search ? parsePaymentRequest(`${BANK_PUBLIC_ORIGIN}/${location.search}`) : null; } catch { return null; } });
  const [cardResumeSessionId,setCardResumeSessionId]=useState(()=>readCardResume(location.search));
  const consumeCardResume=()=>{setCardResumeSessionId(null);const url=new URL(location.href);url.searchParams.delete('resumeCardSession');history.replaceState(history.state,'',url.pathname+url.search+url.hash);};
  const [sourceRevision, setSourceRevision] = useState(0);
  const [currencyActivity,setCurrencyActivity]=useState<CurrencyActivityTarget|null>(null);
  const privateHistory = usePrivateHistory(account.identity, account.wallet?.userId, onBank && Boolean(account.identity),
    onBank && (panel==='ledger'||Boolean(currencyActivity)));
  useEffect(()=>{
    if(onBank&&showcaseUid)return account.identity?.watchCurrencyDelivery?.(showcaseUid,privateHistory.refresh);
  },[onBank,account.identity,showcaseUid,privateHistory.refresh]);
  const investmentPricing=publicMarket.pricingSource??null;
  const investmentHistory=useInvestmentHistory(investments.data,publicMarket.historyCatalog?.items??EMPTY_MARKET_ITEMS,investmentPricing,publicMarket.pulse,marketActive&&!creatingAsset,panel==='assets');
  const messagesMounted=useRef(false);if(sheet?.kind==='messages')messagesMounted.current=true;
  const positions = useRef<Partial<Record<Panel, number>>>({});
  const personalHistory = useMemo(() => { if (!account.identity) return null; try { return projectPersonalHistory(account.identity.localHistory, account.wallet?.userId); } catch { return { records: [], available: false, completeAtSealedHead: false }; } }, [account.identity, account.wallet?.userId]);
  // The ledger itself remains held. Build the separate conversation view
  // only when Messages needs it, and format its context on the first question.
  const messagesReady=messagesMounted.current;
  const twinLedger=useMemo(()=>{
    if(!messagesReady)return;
    try{const records=mergePublicRecords(personalHistory?.records??[],privateHistory.cache?.records??[]);
      let context:ReturnType<typeof bankTwinContextRecords>|undefined;
      return{records,context:()=>context??=bankTwinContextRecords(records),accountUid:account.wallet?.userId??privateHistory.cache?.accountUid??''};}catch{return undefined;}},[messagesReady,personalHistory,privateHistory.cache?.records,privateHistory.cache?.accountUid,account.wallet?.userId]);
  const refreshAccountSources=()=>{setSourceRevision(value=>value+1);void account.refresh();void privateHistory.refresh();};
  const transientParent=useRef<UIAction|null|undefined>(undefined);
  const open = (action: UIAction) => {
    if(drive!==null)return leaveDrive(panel,action);
    transientParent.current=pushBankRoute(panel,action)?undefined:sheet;
    setSheet(action);
  };
  const consumeVaultsEntry=useCallback(()=>{const route=parseRoute(location.hash);if(location.pathname!=='/'||route.sheet?.kind!=='profile'||route.sheet.vaults!=='create')return;const action:UIAction={kind:'profile'};history.replaceState({...history.state,panel:route.panel,sheet:action},'',location.search+routeHash(route.panel,action));setSheet(action);},[]);
  const consumeLinkedPayment = (token:string) => {
    const route=parseRoute(location.hash);
    if(route.sheet?.kind!=='receive'||route.sheet.nearbyPayment!==token)return;
    const action:UIAction={kind:'receive'};
    history.replaceState({...history.state,sheet:action},'',routeHash(route.panel,action));
  };
  const restoreMessages=()=>{if(location.pathname==='/')open({kind:'messages'});else requestBankNavigation(routeHash(panel,{kind:'messages'}));};
  const close = () => {
    if (transientParent.current!==undefined) {
      setSheet(transientParent.current);
      transientParent.current=undefined;
    } else if (sheetCloseBehavior(history.state)==='back') history.back();
    else {
      history.replaceState({panel,sheet:null},'',routeHash(panel));
      setSheet(null);
    }
  };
  const navigate = (next: Panel) => {
    if(drive!==null)return leaveDrive(next);
    const hash = routeHash(next);
    if (onBank && !sheet && next === panel && location.hash === hash) return;
    positions.current[panel] = scrollY;
    if(next==='market')positions.current.market??=0;
    transientParent.current=undefined;
    const recorded=pushBankRoute(next,null);
    setPanel(next);
    setSheet(null);
    requestAnimationFrame(() => {
      if (location.pathname === '/' && (!recorded || location.hash === hash)) scrollTo(0, positions.current[next] ?? 0);
    });
  };
  useEffect(()=>{
    const selectRoute=()=>{
      transientParent.current=undefined;
      const active=location.pathname==='/';
      flushSync(()=>{
        const target=driveRoute();
        setDrive(target);
        if(target!==null)setSheet(null);
        setOnBank(active);
        if(active){const route=parseRoute(location.hash);setPanel(route.panel);setSheet(route.sheet);}
      });
    };
    const selectPaymentLink=()=>{
      const {sheet:next}=parseRoute(location.hash);
      if(location.pathname==='/'&&next?.kind==='receive'&&next.nearbyPayment)selectRoute();
    };
    addEventListener('popstate',selectRoute);addEventListener('receiz-bank:surface',selectRoute);
    addEventListener('hashchange',selectPaymentLink);
    return ()=>{
      removeEventListener('popstate',selectRoute);removeEventListener('receiz-bank:surface',selectRoute);
      removeEventListener('hashchange',selectPaymentLink);
    };
  },[]);
  useEffect(() => { if (account.identity && onBank) { if(notification)clearNotificationUrl();const route = paymentRequest ? { panel: 'account' as const, sheet: { kind: 'send' as const } } : parseRoute(location.hash); setPanel(route.panel); setSheet(route.sheet); history.replaceState({...history.state,...route}, '', `${location.search}${routeHash(route.panel, route.sheet)}`); } }, [account.identity, paymentRequest, onBank]);
  useEffect(()=>{
    if(!onBank||!account.identity||!profileAction)return;
    const {profile,id,kind}=profileAction;
    const action:UIAction=kind==='send'?{kind:'send',recipient:{userId:profile.userId,username:profile.username}}:{kind:'messages'};
    if(kind==='messages')setMessageRecipient({owner:account.identity,id,person:{userId:profile.userId,username:profile.username,displayName:profile.displayName,avatarUrl:profile.avatarUrl}});
    setPanel('account');setSheet(action);history.replaceState({panel:'account',sheet:action},'',routeHash('account',action));consumeProfileAccountAction(id);
  },[onBank,account.identity,profileAction]);
  if (!account.identity && drive!==null) {
    return <div className="console">
      <header className="app-header bank-live-header" style={{display:"flex",alignItems:"center",justifyContent:"flex-start",marginBottom:16}}>
        <button className="bank-home-mark" aria-label="Bankeiz home" onClick={driveHome}><BankMark/></button>
        <div id="drive-image-action" style={{marginInlineStart:"auto"}}/>
      </header>
      <main className="main-panel" id="main-content">
        {account.opening?<InlineOpening label="Opening Drive"/>:
          invitation?<p role="alert">Use the original invitation with the invited account.</p>:
          drive?<>{account.error&&<p role="alert">{account.error}</p>}<GuestDrive share={drive} onEnter={enterDrive} onAccount={driveHome}/></>:<><h1>Drive</h1><button className="secondary-button" onClick={driveHome}>Sign in to Drive</button></>}
      </main>
    </div>;
  }
  if (!account.identity) {
    return <><PublicProfilePortal identity={null} userId={null}/><PublicAssetTradePortal account={account} fallback={<Entrance active={onBank} opening={account.opening} openingStage={account.openingStage} busy={account.busy} error={account.error} onCreate={account.create} onImport={account.importId} onPbi={account.pbi}/>}/></>;
  }
  const dock=<RetainedBankNavigation onBank={onBank||drive!==null} panel={drive===null?panel:null} navigate={navigate} deposit={()=>open({kind:'deposit'})}/>;
  return <><PublicProfilePortal identity={account.identity} userId={account.wallet?.userId??account.identity.walletReceivingAddress?.()??null} marketItems={publicMarket.catalog?.items??EMPTY_MARKET_ITEMS} onRefresh={refreshAccountSources}/><PublicAssetTradePortal account={account}/><ConsoleShell identityImage={identityImage} active={onBank||drive!==null} panel={panel} onNavigate={navigate} onDeposit={() => open({ kind: 'deposit' })} onProfile={() => open({ kind: 'profile' })} onMessages={()=>open({kind:'messages'})} navigation={dock} appChrome={{updateAllowed:!sheet && !account.busy,heldPulse:account.wallet?.pulse?Number(account.wallet.pulse):undefined}}>
    <BankDrive arrival={arrival} consume={consume} onEnter={enterDrive} identity={account.identity} route={drive} onAccount={driveHome}/>
    <div hidden={drive!==null||panel !== 'account'}><LiveAccount onCurrencies={()=>open({kind:'currencies'})} neuronOwner={account.identity} neuronsActive={onBank&&panel==='account'&&!sheet} onNeurons={()=>open({kind:'neurons'})} portfolio={investments.data} marketItems={publicMarket.catalog?.items??EMPTY_MARKET_ITEMS} receivedNotes={account.receivedNotes} walletHistory={account.walletHistory} historyComplete={account.historyComplete} showcase={showcase} wallet={account.wallet} busy={account.busy} error={account.error} observedAt={account.observedAt} syncPending={account.syncPending} onRefresh={() => void account.refresh()} onSend={() => open({ kind: 'send' })} onReceive={() => open({ kind: 'receive' })} onBalance={() => open({ kind: 'balance' })} onAvailability={() => open({kind:'balance',focus:'settlement'})} onAssets={() => navigate('assets')} onInvestments={() => { positions.current.assets=0; navigate('assets'); }} onLedger={() => navigate('ledger')} /></div>
    <div hidden={drive!==null||panel !== 'market'}><Market restoringY={positions.current.market} source={publicMarket} active={onBank && panel === 'market' && !creatingAsset} onAction={open}
      currencyManagement={{identity:account.identity,accountUid:account.wallet?.userId??account.identity.walletReceivingAddress?.()??null,onRefresh:refreshAccountSources}} /></div>
    <div hidden={drive!==null||panel !== 'assets'}><LiveAssets identity={account.identity} active={onBank && panel === 'assets'} revision={sourceRevision} investments={investments} investmentHistory={investmentHistory} marketItems={publicMarket.catalog?.items??EMPTY_MARKET_ITEMS} historyItems={publicMarket.historyCatalog?.items??EMPTY_MARKET_ITEMS} pulse={publicMarket.pulse} showcase={showcase} showcaseBusy={publicMarket.status === 'loading'} accountUid={showcaseUid??null} onRefresh={refreshAccountSources} onOpen={open} /></div>
    <div hidden={drive!==null||panel !== 'ledger'}><Ledger identity={account.identity} currencyActivity={onBank&&sheet?.kind==='currencies'?currencyActivity:null}
      onCurrencyLedger={()=>{positions.current.ledger=0;navigate('ledger');}} sourceReader={account.identity?.readHeldLedgerOriginal} active={onBank && panel === 'ledger'} personalHistory={personalHistory} privateHistory={privateHistory} /></div>
    {messagesMounted.current&&<MessagesPanel onVisit={destination=>{
      if(destination==='profile'||destination==='neurons')open({kind:destination});
      else navigate(destination==='wallet'?'account':destination);
    }} initialTwin={onBank&&sheet?.kind==='messages'&&!!sheet.twin} initialEmailMessage={verifiedEmailMessage} initialMeeting={meetingEntry} initialBusinessRequest={businessEntry.request?.owner===account.identity?businessEntry.request:null} onBusinessConsumed={businessEntry.consume} identity={account.identity} initialNotification={notification} initialRecipient={messageRecipient?.owner===account.identity?messageRecipient:null} active={onBank&&sheet?.kind==='messages'} twinContextRecords={twinLedger?.context} heldLedger={twinLedger} onOpen={restoreMessages} onClose={close} onRefresh={refreshAccountSources} onReceive={()=>open({kind:'receive'})} onPreparePayment={recipient=>open({kind:'send',...(recipient?{recipient}:{})})}/>}
    {sheet && sheet.kind!=='messages' && <LiveActions currencyActivity={setCurrencyActivity} onOpen={open} onVaultsEntryConsumed={consumeVaultsEntry} onLinkedPaymentSaved={consumeLinkedPayment} onOpenAssistant={()=>{if(location.pathname==='/'&&parseRoute(location.hash).sheet?.kind==='business')open({kind:'messages'});}} marketItems={publicMarket.catalog?.items} showcase={showcase} key={sheet.kind==='send'?'send:'+(sheet.recipient?.userId??'')+':'+(sheet.recipient?.username??''):sheet.kind} active={onBank} action={sheet} identity={account.identity} wallet={account.wallet} paymentRequest={paymentRequest} cardResumeSessionId={cardResumeSessionId} onCardResumeConsumed={consumeCardResume} onClose={close} onRefresh={refreshAccountSources} onForget={async () => { await account.forget(); setSheet(null); }} />}
  </ConsoleShell></>;
}
