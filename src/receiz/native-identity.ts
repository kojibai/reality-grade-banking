import {paymentRetry} from './payment-recovery';
import {prepareActionKai} from './prepare-kai';
import {bankAndroidWalletHardware,bankAndroidWalletHardwareForSetup} from './android-wallet-hardware';
import {createWalletDebitWitness} from './wallet-debit-witness';
import {createHeldLedgerOriginalReader} from './held-ledger-original';
import {waitForAssetPublicationDelivery,projectAssetPublicationReceipt} from './asset-publication';
import {keepsWalletCashComposition} from './wallet-cash-basis';
import {currentWalletObservation,advanceCurrentWalletObservation} from './current-wallet-valuation';
import {createNativeMessaging} from './native-messaging';
import {createNativeTwin} from './native-twin';
import {isPeopleSearchQuery} from './people-search.js';
import {permittedTwinConversationRead} from './twin-conversations';
import {createHeldSourceView} from './held-source-view';
import {withDeviceIdentityEntry} from './device-identity-entry';
import {buildCheckoutReturn} from './checkout-request';
import {loadHostedCheckoutState,saveHostedCheckoutState,loadMerchantCounterState,saveMerchantCounterState,loadShareCertificateState} from './identity-vault';
import {BANK_MESSAGING_SCOPES,BANK_MESSAGING_CONSENT,BANK_ORGANIZER_SCOPES,BANK_ORGANIZER_CONSENT} from './config';
import {openMessagingRetention} from './messaging-retention';
import {loadMessagingConsent,saveMessagingConsent,loadMessagingDisplay,saveMessagingDisplay} from './identity-vault';
import {permittedNativeChatPath} from './native-chat-paths';
import {loadReceivedProofState,saveReceivedProofState} from './identity-vault';
import {loadExecutionGuardStates,loadMarketTradeState,saveMarketTradeState} from './identity-vault';
import {BANK_MARKET_READ_SCOPES,BANK_MARKET_TRADE_SCOPES,BANK_MARKET_CONSENT,BANK_MARKET_READ_CONSENT} from './config';
import {loadWalletSendState,saveWalletSendState,assertWalletSendCustody,loadDeferredWalletSends,saveDeferredWalletSends,loadNearbyWalletReceipts,saveNearbyWalletReceipts} from './identity-vault';
import {loadTwinCreditPurchaseState,saveTwinCreditPurchaseState} from './identity-vault';
import {createTwinCreditPurchaseCoordination,readTwinCreditPurchaseIntent,type RecoveredTwinCreditPurchase} from './twin-credit-purchase-intent';
import {BANK_WALLET_SEND_SCOPES,BANK_WALLET_SEND_CONSENT} from './config';
import { loadNativePaymentState, saveNativePaymentState, loadNativeAssetState, saveNativeAssetState, loadOfflineNoteState, saveOfflineNoteState, loadPreparedNoteState, savePreparedNoteState, saveOfflineNoteBlob, loadOfflineNoteBlob } from './identity-vault';
import { createBankNoteAttestationFetch } from './note-attestation-transport';
import { loadBankNoteRuntime, bankNoteArtwork, type BankOfflineNotes, type BankNoteRail, type BankNoteRuntime } from './offline-notes';
import type { ReceizClient, ReceizIdentityPublicBinding, ReceizKeyFile, ReceizIdentityAccountProjection } from '@receiz/sdk';
import { loadReceiz } from './client';
import { BANK_APPLICATION_ID, BANK_PREVIOUS_NATIVE_APPLICATION_ID, isBankNativeApplicationId, BANK_CARD_APPLICATION_IDS, BANK_READ_CONSENT, BANK_READ_SCOPES, BANK_CARD_CONSENT, BANK_CARD_SCOPES, BANK_NATIVE_CONSENT, BANK_NATIVE_SCOPES, BANK_RECOVERY_SCOPES, BANK_RECOVERY_CONSENT } from './config';
import { cancelCardCheckout, parseCardCheckout, parseCardDepositStatus, parseDepositDollars, readCardOperation, type CardCheckout, type CardDepositStatus } from './card-deposit';
import {observeCurrencyDelivery} from './currency-delivery';
import { nativeFetch, nativeRequestTimeout } from './native-transport';
import { loadDeviceIdentity, saveDeviceIdentity, saveProtectedIdentityTransport, loadAccountLedgerState, saveAccountLedgerState, loadWalletObservation, saveWalletObservation, loadDepositSources, saveDepositSource, loadCardOperation, loadCardOperations, loadCardOperationSet, saveCardOperation, loadBankSessionIntent, saveBankSessionIntent, loadProofArchive, loadExportableRecoveries, retainProofBatch } from './identity-vault';
import { projectHeldDeposit, validateAssetIntake, type AssetIntake, type HeldDeposit } from './deposit-source';
import { protectIdentityKeyFile, unprotectIdentityKeyFile } from './identity-protection';
import type { ProtectedIdentityTransport } from './identity-vault';
import { identityNeedsPhrase,readIdentityFileOnce } from './identity-lock';
import { parseSharedWallet, projectUnchangedWalletPhiSplit, retainWalletPhiSplit } from './shared-wallet';
import { physicalDeliveryInstructions } from './custody-delivery';
import { BANK_NATIVE_OPERATIONS, summarizeNativeBankReadiness, type BankNativeReadiness } from './bank-native-readiness';
import { BankConnectionError } from './bank-connection-error';
import { createBankSubjectSource, openBankSubjectSource, type BankSubjectSource } from './bank-native-source';
import { createBankNativeSession } from './bank-native-session';
import { browserBankKaiFactory } from './bank-kai';
import { GENESIS_TS, microPulsesSinceGenesisEpochMsV124 } from '../../native/receiz/packages/receiz-sdk/src/v124KaiBridge.generated';
import { epochMsFromPulse } from '../../native/receiz/app/utils/kai_pulse';
import { validateAssetDefinition, type AssetDefinition } from './asset-definition';
import { readCarriedWalletObservation, createWalletQuoteHold, isWalletQuoteHeld, sameWalletFinancialState } from './wallet-observation';
import { appendWalletPoint, successorChartTime, walletPointTime } from './wallet-series';
import { parsePrivateHistoryPage, privateHistoryPath, type PrivateHistoryPage } from './private-history';
import { createBankExecutionRecovery, type BankExecutionRecovery } from './bank-execution-recovery';
import { deviceBankExecutionStore } from './bank-execution-vault';
import { createBankCommittedSourceRestoration } from './bank-committed-sources';
import {restoreDisplayKai} from './display-kai';
import { initializeFreshBankAccount } from './new-account-genesis';
import {loadBankProofResources} from './proof-resource-continuity';
import {readLocalAccountCheckpoint} from './local-account-checkpoint';
import {BANK_PREPARED_NOTE_CREDIT_ENABLED} from './config';
import { readNoteAccountObservation } from './note-account-observation';
import {canAdvanceCompositeWalletSource,readCompositeWalletSource,compositeWalletEndpointMatches,advanceCompositeWalletObservation,mergeCompositeWalletSources,reconcileCompositeWalletObservation,validCursor} from './composite-wallet-source';
import { hasSettledAccountView } from './account-view';
import {createLocalNoteInventory,createLocalNoteDepositQueue} from './note-local-inventory';
import {loadReceivedNoteDepositState,saveReceivedNoteDepositState} from './identity-vault';
import {createNoteHandoffWitness} from './note-handoff-witness';
import {atNoteStage} from './note-stage';
import {createReceivingUsernamePreparation,publicAccountUsername} from './receiving-username';
import {atIdentityCreationStage} from './identity-creation-stage';
import {certificateTimeSafeStore,certificateTimeSafeFetch} from './device-signer-time';
import {isUnsupportedProofBrowser,proofBrowserUpdateNotice} from './proof-browser-support';
import type {AssetComposerDraft} from './asset-composer';
import type {AssetMomentDraft} from './asset-moment';
import {loadConnectedNoteState,saveConnectedNoteState} from './identity-vault';
import {noteHandoffKai,createConnectedNoteApplication,openConnectedAccountNote,prepareConnectedAccountNoteClaim,submitConnectedAccountNoteClaim,isConnectedNote,readConnectedNote} from './connected-note-application';
import {createNoteImageExporter} from './note-image-seal';
import {recoverConnectedNoteDeposit,validateNativeNoteDeposit,holdsLegacyNoteReceivingCustody} from './native-note-deposit';
import {BANK_CONNECTED_NOTE_ISSUANCE_ENABLED} from './config';
import {ownerTwinAccountAccess} from './twin-access';
import {publishOpenPortfolio} from './market-portfolio-presentation';
import {createMarketPortfolio,parseMarketPortfolio,readSealedMarketPortfolio,type MarketPortfolio,type MarketPortfolioClient} from './market-portfolio';
import {loadMarketPortfolioState,saveMarketPortfolioState,loadOrganizerDisplay,loadHeldReceivingName,retainHeldReceivingName} from './identity-vault';
import {projectOrganizerDisplay,readOrganizerDisplay,type OrganizerDisplay} from './organizer-types';
import {heldCalendarRecords,projectCalendarFinancialRecords,projectCalendarOriginal,mergeCalendarSourceEvents,createCalendarStatementProjection} from './calendar-source-projection';

export interface OpenIdentity {
  drive?:()=>Promise<import('../drive/model').Host>;
  readonly freshAccount?: true;
  matchesAccountEmail?:(email:string,accountUid?:string)=>Promise<boolean>;
  readHeldLedgerOriginal?:import('./held-ledger-original').HeldLedgerOriginalReader;
  governanceExecution?:()=>Promise<import('./governance-execution').GovernanceExecution>;
  verifyWalletRecoveryOwner?(bytes:Uint8Array):Promise<boolean>;
  currencyNotes?:()=>Promise<import('./currency-notes').CurrencyNotes>;
  currencyGovernance?(input:Record<string,unknown>):Promise<unknown>;
  authorizeGovernanceOriginal?(original:import('./governance-documents').GovernanceOriginal):Promise<import('./currency-governance').SignedGovernanceOriginal>;
  publishGovernanceOriginal?:(original:import('./governance-documents').GovernanceOriginal)=>Promise<void>;
  sealRecordExport?:(input:import('./record-proof-export').RecordProofExportInput)=>Promise<File>;
  readRecordExport?:(descriptor:import('./record-proof-export').RecordProofExportDescriptor)=>Promise<File|null>;
  signDocumentConsent?:(input:import('./document-consent').DocumentConsentRequest)=>Promise<File>;
  knownCalendarAccountProof?:(sourceDigest:string)=>import('./account-proof').VerifiedAccountProof|null;
  calendarAccountProof?:(sourceDigest:string)=>Promise<import('./account-proof').VerifiedAccountProof|null>;
  meetingArchive?:()=>Promise<import('./meeting-capture').MeetingArchive>;
  profileInsights?:()=>Promise<import('./profile-insights').ProfileInsightsSource>;
  originalsQualification?:()=>Promise<import('../qualification/source').QualifiedProgress>;
  knownOriginalsQualification?:()=>import('../qualification/source').QualifiedProgress|null;
  pendingOwnershipShare?:()=>Promise<boolean>;
  ownershipShares?:()=>Promise<import('./ownership-share-transfer').OwnershipShareTransfer>;
  shareCertificates?:()=>Promise<import('./share-certificates').ShareCertificates>;
  vaults?:()=>Promise<import('./vault/manager').VaultManager>;
  noteVaults?:()=>Promise<import('./vault/note-manager').NoteVaultManager>;
  hostedCheckout?:()=>Promise<import('./hosted-checkout').HostedCheckoutController>;
  originalPurchase?:import('./original-checkout').OriginalPurchaseClient;
  paidBooking?:(input:{username:string;options?:URLSearchParams})=>Promise<import('./paid-booking').PaidBookingController>;
  merchantCounter?:()=>Promise<import('./merchant-counter').MerchantCounterController>;
  moneyTools?:()=>Promise<import('./money-workspace').MoneyWorkspace & import('./money-conversation-retention').MoneyConversationRetention & {downloadSource(digest:string):Promise<File>}>;
  businessSetup?:()=>Promise<import('./business-chat').BusinessChat>;
  twinWorkspace?:()=>Promise<import('./twin-workspace').TwinWorkspace>;
  knownTwinWorkspace?:()=>import('./twin-workspace').TwinWorkspace|null;
  profile?:()=>Promise<import('./profile-edit').ProfileEditor>;
  knownProfile?:()=>import('./profile-edit').OwnerProfilePresentation|null;
  /** Current confirmed account name only; no device-name fallback or request. */
  confirmedAccountUsername?:()=>string|null;
  knownReceivingUsername?:()=>string|null;
  prepareAccountView: (options?:{resume?:boolean}) => Promise<import('./wallet-observation').WalletObservation>;
  refreshLocalValuation?: () => Promise<import('./wallet-observation').WalletObservation | null>;
  walletReceivingAddress?: () => string | null;
  prepareReceivingUsername?: () => Promise<string>;
  marketTrade?: () => Promise<import('./market-trade').MarketTrade>;
  marketPortfolio?: () => Promise<MarketPortfolioClient>;
  knownMarketPortfolio?: () => MarketPortfolio|null;
  fundedWallet?: () => Promise<import('./funded-wallet').FundedWallet>;
  witnessedWallet?: () => Promise<import('./witnessed-wallet').WitnessedWallet>;
  walletSend?: () => Promise<import('./wallet-send').WalletSend>;
  nearbyWalletReceive?: () => Promise<import('./wallet-nearby-receive').NearbyWalletReceive>;
  deferredWalletSend?: () => Promise<import('./wallet-send-deferred').DeferredWalletSend>;
  operations?: () => Promise<import('./bank-operations').BankOperations>;
  accountProof?: (options?: Readonly<{refreshIfSuperseded?: boolean}>) => Promise<import('./account-proof').VerifiedAccountProof>;
  retainAccountArtifactSource?: (file:File) => Promise<string>;
  accountProofSharing?: () => Promise<import('./account-proof-sharing').AccountProofSharing>;
  proofLibrary?: () => Promise<import('./proof-library').ProofLibrary>;
  originalPieces?: () => Promise<import('./original-pieces').OriginalPieces>;
  executionRecovery?: () => BankExecutionRecovery;
  knownOrganizerDisplay?:()=>import('./organizer-types').OrganizerDisplay|null;
  knownOrganizer?:()=>import('./native-organizer').NativeOrganizer|null;
  knownMessagingDisplay?: () => import('./messaging-retention').MessagingDisplay|null;
  retainTwinHistory?: (ownerUid:string,value:Partial<import('./twin-history-display').TwinHistoryDisplay>)=>void;
  knownTwinAccess?: () => boolean|null;
  retainTwinAccessQuestions?: (questions:readonly import('./messaging-retention').TwinAccessQuestion[]) => void;
  upgradeTwin?: (input:import('./twin-upgrade').TwinUpgradeInput) => Promise<import('./twin-upgrade').TwinUpgradeResult>;
  recoverTwinCreditPurchase?:()=>Promise<RecoveredTwinCreditPurchase|null>;
  messaging?: (approved?:boolean) => Promise<import('./native-messaging').NativeMessaging>;
  receizTools?:()=>Promise<import('./native-receiz-tools').NativeReceizTools>;
  organizer?: () => Promise<import('./native-organizer').NativeOrganizer>;
  offlineNotes?: () => Promise<BankOfflineNotes>;
  knownReceivedNotes?: () => readonly import('./offline-notes').BankNoteDepositResult[];
  cancelUnsentNotes?: () => Promise<void>;
  binding: ReceizIdentityPublicBinding; needsPhrase: boolean; knownWallet: () => import('./wallet-observation').WalletObservation | null;
  username: string | null; accountUsername?: () => string | null; localHistory: ReceizIdentityAccountProjection; readWallet: () => Promise<ReturnType<typeof parseSharedWallet>>;
  beginCardDeposit: (amount: string, approved: boolean) => Promise<CardCheckout>; checkCardDeposit: (checkout: CardCheckout) => Promise<CardDepositStatus>;
  cancelCardDeposit?: (checkout:CardCheckout) => Promise<CardDepositStatus>;
  pendingCardDeposit: () => Promise<CardCheckout | null>;
  pendingCardDeposits?: () => Promise<CardCheckout[]>;
  startAssetIntake: (asset: AssetIntake, attachment?: File) => Promise<HeldDeposit>; holdProof: (file: File) => Promise<HeldDeposit>;
  listDeposits: () => Promise<readonly HeldDeposit[]>;
  readHeldDeposits?: () => Promise<readonly HeldDeposit[]>;
  watchCurrencyDelivery?:(owner:string,changed:()=>void)=>()=>void;
  refreshHeldCurrencyPositions?: () => Promise<void>;
  connectedCurrencyReceipts?: Pick<ReturnType<typeof createHeldSourceView<import('./native-asset-protocol').NativeAssetReceipt>>, 'known'|'read'>;
  knownDeposits?:()=>readonly HeldDeposit[]|null;
  receivedProof?:()=>Promise<import('./received-proof').ReceivedProof>;
  createAsset: (definition: AssetDefinition, moment?: AssetMomentDraft) => Promise<HeldDeposit>;
  backedAssetPublication:()=>Promise<import('./backed-asset-client').BackedAssetClient>;
  publishAssetToMarket:(source:HeldDeposit)=>Promise<HeldDeposit>;
  signPublishedOriginal?:(reference:import('../../native/receiz/app/lib/profile/showcase/importedSourceReference').ImportedProofSourceReference,signal:AbortSignal)=>Promise<boolean>;
  createComposedAsset: (definition:AssetDefinition,draft:AssetComposerDraft,onProgress?:(progress:import('./asset-publication').AssetCreationProgress)=>void)=>Promise<HeldDeposit>;
  pendingAssetPublication?: () => Promise<HeldDeposit | null>;
  retryAssetPublication?: (sourceDigest?:string) => Promise<HeldDeposit>;
  retryAssetSignatureOnOpen?: (sourceDigest:string,source?:HeldDeposit,originalUrl?:string|null) => void;
  dismissAssetCreation?: (digest:string) => Promise<void>;
  readCurrencyHistory?: (cursor?: string) => Promise<PrivateHistoryPage>;
  readPrivateHistory: (cursor?: string, proof?: 'poll'|'retry') => Promise<PrivateHistoryPage>;
  readNoteHistory?: () => Promise<import('./public-network').PublicRecord[]>;
  nativeReadiness: (approveNativeAccess?: boolean) => Promise<BankNativeReadiness>;
  connectNativeAccount: (approved: boolean) => Promise<{ subjectId: string; sourceDigest: string; sessionExpiresKaiUPulse: number; readyToTransact: false }>;
  persistDeviceCustody: (onlyIfEmpty?:boolean) => Promise<void>;
  exportIdentityRecord?:()=>Promise<import('./identity-record-export').IdentityRecordBackup>;
  dispose: () => void; backup: () => { bytes: Uint8Array; filename: string; phrase: string };
}
// Exact private material is retained only inside this closure and encrypted device custody.
export function openCanonicalIdentity(bytes: Uint8Array, phrase: string, filename: string, consentApproved = false, protectedTransport?: ProtectedIdentityTransport, messagingIncludedAtEntry = false): Promise<OpenIdentity> {
  return openIdentity(bytes, phrase, filename, consentApproved, protectedTransport, messagingIncludedAtEntry);
}
async function openIdentity(bytes: Uint8Array, phrase: string, filename: string, consentApproved = false, protectedTransport?: ProtectedIdentityTransport, messagingIncludedAtEntry = false, freshAccountCreation = false): Promise<OpenIdentity> {
  if (!bytes.length || bytes.length > 32 * 1024 * 1024) throw new Error('Identity Record exceeds the supported device capacity.');
  const sdk = await loadReceiz();
  // Restore the SDK's verified reader alongside admission. Held identity,
  // media and wallet data remain usable without a head service response.
  void restoreDisplayKai().catch(()=>{});
  const verification = await sdk.verifyReceizArtifact(bytes);
  if (verification.status !== 'verified-artifact') throw new Error('Import your complete Receiz Identity Record. This file is not a verified identity proof.');
  const admission = await sdk.createReceizArtifactAdmissionEngine()(verification, { profile: 'identity', identityPassphrase: phrase });
  if (admission.verdict !== 'canonical-identity' || !sdk.isSdkIssuedReceizArtifactAdmission(admission)) throw new Error('This Identity Record could not be opened with that recovery phrase.');
  const ownerAdmission = admission;
  const [binding,keyFile] = await Promise.all([
    sdk.readReceizIdentityPublicBinding(admission),sdk.readReceizIdentityArtifact(bytes),
  ]);
  // v129 already verified this segmented account projection during canonical
  // identity admission. Reuse that SDK-held result rather than verifying every
  // carried segment a second time on the entry path.
  const recovered = admission.recoveredState as unknown as ReceizIdentityAccountProjection | undefined;
  const localHistory = recovered?.schema === 'receiz.sdk.identity_account_projection.v1' && recovered.keyId === keyFile.keyId && recovered.owner?.uid === keyFile.owner.uid
    ? recovered : await sdk.projectReceizIdentityAccount(keyFile);
  // The admitted carrier selects its recovered account. Device-key ownership
  // and the account bound to that key are distinct; recency cannot replace the
  // signed account selection. The host still checks the active binding.
  const carriedAccountState=localHistory.verifiedState as {schema?:unknown;account?:{userId?:unknown}}|null;
  const carriedAccountUid=localHistory.schema==='receiz.sdk.identity_account_projection.v1'
    &&localHistory.keyId===keyFile.keyId&&localHistory.owner?.uid===keyFile.owner.uid
    &&localHistory.authority==='verified-identity-portable-state'&&localHistory.portableStateVerified
    &&carriedAccountState?.schema==='receiz.account.state.v3'
    &&typeof carriedAccountState.account?.userId==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(carriedAccountState.account.userId)
    ?carriedAccountState.account.userId.toLowerCase():null;
  // Read this existing encrypted slot alongside the account's other local
  // records, never for the first time on the Calendar/Contacts icon tap.
  // It is optional and is deliberately not awaited by account entry.
  let savedOrganizer:unknown=null;
  const organizerDisplayRead=Promise.resolve().then(()=>freshAccountCreation?null:loadOrganizerDisplay(binding)).catch(()=>null).then(value=>{savedOrganizer=value;return value;});
  const [savedWallet,savedPortfolio,savedReceivingName] = await Promise.all([
    loadWalletObservation(binding),
    Promise.resolve().then(()=>loadMarketPortfolioState(binding)).catch(()=>null),
    freshAccountCreation?null:Promise.resolve().then(()=>loadHeldReceivingName(binding)).catch(()=>null),
  ]);
  let knownWallet = savedWallet&&(!carriedAccountUid||savedWallet.wallet.userId===carriedAccountUid)?savedWallet:null;
  let walletRevision = 0;
  let activeNoteOperations = 0, noteOperationEpoch = 0;
  let walletPersistence = Promise.resolve();
  let displayedOnly:NonNullable<typeof knownWallet>|undefined;
  let pendingSave:{observation:NonNullable<typeof knownWallet>}|undefined;
  function persistWalletObservation(observation: NonNullable<typeof knownWallet>) {
    if (knownWallet !== observation) return Promise.resolve();
    displayedOnly=undefined;
    const request=pendingSave={observation};
    const write = walletPersistence.catch(() => {}).then(async () => {
      if (pendingSave!==request) return;
      pendingSave=undefined;
      const {observation}=request;
      if (lifetime.signal.aborted || knownWallet !== observation) return;
      await saveWalletObservation(binding, observation.wallet, observation.observedAt, observation.history, observation.source, observation.localHeadDigest, observation.historyBasis, observation.walletScope, observation.quoteHold, observation.chartSource);
    });
    walletPersistence = write;
    return write;
  }
  // Known same-owner source truth paints immediately. Foreign account placement
  // still requires continuation plus a protected same-account wallet read.
  const carriedWallet = readCarriedWalletObservation(localHistory);
  knownWallet ??= carriedWallet;
  let enrichedCarriedHistory = false;
  const carriedRows=(localHistory.verifiedState as {wallet?:{ledgerEntries?:unknown[]}}|null)?.wallet?.ledgerEntries;
  const cachedStart=knownWallet?.historyBasis?.startKaiUPulse;
  const hasEarlierCarriedBalance=!!cachedStart&&Array.isArray(carriedRows)&&carriedRows.some(value=>{const kai=(value as {kai_upulse?:unknown}|null)?.kai_upulse;return (typeof kai==='string'||typeof kai==='number'&&Number.isSafeInteger(kai))&&/^\d{1,30}$/.test(String(kai))&&BigInt(String(kai))<BigInt(cachedStart);});
  if (knownWallet && carriedWallet && knownWallet.source !== 'local-note-head' && localHistory.completeAtSealedHead && (!hasSettledAccountView(knownWallet)||hasEarlierCarriedBalance)) {
    try {
      const {mergeCarriedWalletHistory}=await import('./carried-wallet-history');
      const enriched=mergeCarriedWalletHistory(knownWallet,carriedWallet,localHistory);
      if(enriched!==knownWallet){knownWallet=enriched;enrichedCarriedHistory=true;}
    }catch{/* An optional earlier display source cannot prevent identity entry. */}
  }
  const lifetime = new AbortController();
  if (enrichedCarriedHistory && knownWallet) void persistWalletObservation(knownWallet).catch(() => {});
  const {createLocalAccountLedger,canAdoptAccountLedgerObservation,mergeAccountLedgerObservation}=await import('./account-ledger');
  const {extendWalletHistory}=await import('./extend-wallet-history');
  const localLedger=createLocalAccountLedger({owner:binding,read:()=>loadAccountLedgerState(binding),write:(value,expected)=>saveAccountLedgerState(binding,value,expected),assertOpen:()=>{if(lifetime.signal.aborted)throw Error('ACCOUNT_LEDGER_IDENTITY_CLOSED');}});
  let accountUid: string | null = null;
  async function restoreLedger() {
    try {
      const restored = await localLedger.restore(knownWallet);
      if (!restored || lifetime.signal.aborted || carriedAccountUid&&restored.observation.wallet.userId!==carriedAccountUid) return;
      if (canAdoptAccountLedgerObservation(knownWallet, restored.observation)) {
        const observation = mergeAccountLedgerObservation(knownWallet, restored.observation);
        if (observation !== knownWallet) {
          const financialChange = !knownWallet || (['totalUsdCents','reserveUsdCents','settlementUsdCents','balancePhiMicro','kaiUpulse'] as const).some(key=>observation.wallet[key]!==knownWallet!.wallet[key]);
          knownWallet = observation; if (financialChange) walletRevision++;
          void persistWalletObservation(observation).catch(()=>{});
          if (typeof dispatchEvent === 'function') dispatchEvent(new Event('bankeiz:account-observation'));
        }
      }
      if (!accountUid && knownWallet?.wallet.userId === restored.observation.wallet.userId) accountUid = restored.observation.wallet.userId;
    } catch { /* Optional source enrichment cannot replace the verified identity or invent a balance. */ }
  }
  // A complete retained frame needs no second verification/repricing pass on
  // entry. Balance-only legacy caches must finish their original history first.
  const restoringLedger = restoreLedger();
  if (!knownWallet) await restoringLedger;

  const heldFetch: typeof fetch = (input, init) => nativeFetch(input, { ...init, signal: AbortSignal.any([lifetime.signal, ...(init?.signal ? [init.signal] : []), AbortSignal.timeout(nativeRequestTimeout(input,init?.method,init?.headers))]) });
  const unsigned = sdk.createReceizClient({ applicationId: BANK_APPLICATION_ID, baseUrl: 'https://receiz.com', fetchImpl: heldFetch });
  let sealingResources: { wasm: Uint8Array; zkey: Uint8Array } | undefined;
  async function ownedSealer() {
    sealingResources ??= await loadBankProofResources(fetch, undefined, lifetime.signal);
    const { createReceizOfflineSealer, createReceizIndexedDbSealStore } = await import('@receiz/sdk/offline');
    const sealer = createReceizOfflineSealer({ ownerIdentityAdmission: admission, store: certificateTimeSafeStore(createReceizIndexedDbSealStore('receiz-bank-canonical-device-signer')), resources: sealingResources, fetch: certificateTimeSafeFetch(heldFetch) });
    try { await sealer.enroll(); }
    catch (cause) {
      if (await isUnsupportedProofBrowser(cause)) throw new Error(proofBrowserUpdateNotice, { cause });
      throw cause;
    }
    return sealer;
  }
  let transportKeyFile = keyFile, transportPhrase = phrase, transportBytes = bytes, transportBinding = binding;
  if (keyFile.crypto.privateKeyPkcs8B64u && !consentApproved) throw new Error('Approve account opening before protecting this ID for Receiz transport.');
  const suppliedTransport = protectedTransport;
  let transportReady = !keyFile.crypto.privateKeyPkcs8B64u, transportOpening: Promise<void> | undefined;
  async function prepareTransport() {
    if (transportReady) return;
    if (lifetime.signal.aborted) throw new Error('This identity was closed. Reopen your account to continue.');
    if (transportOpening) return transportOpening;
    const attempt = (async () => {
      if (!protectedTransport) {
        const protectionPhrase = sdk.receizBase64UrlEncode(crypto.getRandomValues(new Uint8Array(32))), protectedKey = await protectIdentityKeyFile(keyFile, protectionPhrase);
        const sealer = await ownedSealer();
        const sealed = await sealer.seal({ bytes: new TextEncoder().encode(sdk.serializeReceizIdentityArtifact(protectedKey)), filename: 'protected-identity.receizkey', mimeType: 'application/json' });
        protectedTransport = { bytes: new Uint8Array(sealed.artifactBytes), phrase: protectionPhrase };
      }
      const protectedVerification = await sdk.verifyReceizArtifact(protectedTransport.bytes), protectedAdmission = await sdk.createReceizArtifactAdmissionEngine()(protectedVerification, { profile: 'identity', identityPassphrase: protectedTransport.phrase });
      if (protectedAdmission.verdict !== 'canonical-identity' || !sdk.isSdkIssuedReceizArtifactAdmission(protectedAdmission)) throw new Error('Your ID could not be protected for account opening.');
      const nextBinding = await sdk.readReceizIdentityPublicBinding(protectedAdmission), nextKeyFile = await sdk.readReceizIdentityArtifact(protectedTransport.bytes);
      if (nextKeyFile.crypto.privateKeyPkcs8B64u || nextBinding.keyId !== binding.keyId || nextBinding.identityOwnerReceizId !== binding.identityOwnerReceizId || nextKeyFile.crypto.publicKeyRawB64u !== keyFile.crypto.publicKeyRawB64u) throw new Error('Protected custody does not carry the same identity.');
      if (lifetime.signal.aborted) throw new Error('This identity was closed. Reopen your account to continue.');
      transportBinding = nextBinding; transportKeyFile = nextKeyFile; transportPhrase = protectedTransport.phrase; transportBytes = protectedTransport.bytes;
      // This derived encrypted carrier is optional reuse beneath exact original
      // custody. Its guarded save runs alongside access, without holding login
      // open or replacing a changed identity, wallet head or pending operation.
      if (!suppliedTransport) void saveProtectedIdentityTransport(binding, protectedTransport).catch(() => {});
      transportReady = true;
    })();
    transportOpening = attempt;
    try { await attempt; } finally { if (transportOpening === attempt) transportOpening = undefined; }
  }
  let client: ReceizClient | null = null, clientApplicationId: string | null = null, expiresAtKai = 0, grantedScopes: readonly string[] = [];
  let grantClock: { observedAtKai: number; receivedAtMs: number } | undefined;
  function millisecondsSinceObservation(clock: NonNullable<typeof grantClock>) {
    return Math.floor(performance.now() - clock.receivedAtMs);
  }
  function grantKaiNow(clock = grantClock){
    if(!clock)return sdk.receizKaiNow().pulse;
    const elapsedMs = BigInt(millisecondsSinceObservation(clock));
    const elapsedPulses = microPulsesSinceGenesisEpochMsV124(BigInt(GENESIS_TS) + elapsedMs) / 1_000_000n;
    return clock.observedAtKai + Number(elapsedPulses);
  }
  const grantClockEpochMs = (clock: NonNullable<typeof grantClock>) =>
    Number(epochMsFromPulse(clock.observedAtKai)) + millisecondsSinceObservation(clock);
  let callCleanupUntil=Infinity;
  const callMembershipAttempts=new Map<string,string|undefined>(),callMembershipQueue=new Map<string,Promise<unknown>>();
  function orderCallMembership<T>(path:string,operation:()=>Promise<T>):Promise<T>{
    const previous=callMembershipQueue.get(path)??Promise.resolve();
    const next=previous.catch(()=>{}).then(operation);callMembershipQueue.set(path,next);
    void next.finally(()=>{if(callMembershipQueue.get(path)===next)callMembershipQueue.delete(path);}).catch(()=>{});return next;
  }
  const callMembershipCleanup=new Map<string,()=>Promise<Response>>();
  const clientCallCleanup=new WeakMap<ReceizClient,(path:string)=>Promise<Response>>();
  const callMembershipPath=/^\/api\/chat\/conversations\/[a-f0-9-]{36}\/calls\/[a-f0-9-]{36}\/participants$/i;
  const clientFetches = new WeakMap<ReceizClient,(path:string,init?:RequestInit)=>Promise<Response>>();
  const governanceGrants = new WeakMap<ReceizClient, Pick<import('@receiz/sdk').ReceizProofAuthorityV123,'authorityDigest'|'applicationId'|'keyId'|'artifactDigest'|'revocationHead'>>();
  const clientAccounts = new WeakMap<ReceizClient, { applicationId: string; accountUid: string; accessToken: string }>();
  type WalletReadRequest = { prefetched?: { client: ReceizClient; applicationId: string; accountUid: string; response: Promise<unknown> } };
  let presentationUsername = keyFile.owner.username;
  let confirmedUsername:string|null=null;
  let confirmedReceivingName:typeof savedReceivingName=null;
  let retainedReceivingName=savedReceivingName;
  let receivingNameWrite=Promise.resolve();
  const knownReceivingUsername=()=>{
    if(lifetime.signal.aborted)return null;
    const uid=accountUid??carriedAccountUid??knownWallet?.wallet.userId;
    if(!uid)return null;
    if(confirmedReceivingName?.accountUid===uid)return confirmedReceivingName.username;
    return retainedReceivingName?.accountUid===uid?retainedReceivingName.username:null;
  };
  function acceptConfirmedUsername(username:string,uid:string) {
    if(lifetime.signal.aborted||accountUid!==uid)throw Error('RECEIVING_USERNAME_IDENTITY_CHANGED');
    presentationUsername=confirmedUsername=username;
    const next=confirmedReceivingName={username,accountUid:uid};
    const write=receivingNameWrite.then(async()=>{
      if(lifetime.signal.aborted||accountUid!==uid||confirmedUsername!==username)return;
      if(retainedReceivingName?.username===username&&retainedReceivingName.accountUid===uid)return;
      if(await retainHeldReceivingName(binding,next,retainedReceivingName))retainedReceivingName=next;
    });
    receivingNameWrite=write.catch(()=>{/* Retention cannot withhold an already-confirmed name. */});
    return receivingNameWrite;
  }
  let confirmedTwinAccess:boolean|null=null;
  function knownTwinAccess(){return confirmedTwinAccess??knownMessagingDisplay()?.twinAccess??null;}
  async function continueAccountPresentation(targetUnsigned=unsigned, nowMs = grantClock ? grantClockEpochMs(grantClock) : undefined){
    async function switchCarriedAccount(){
      noteOpen();
      const challengeB64Url=sdk.receizBase64UrlEncode(new TextEncoder().encode([
        'RECEIZ_DEVICE_SWITCH_V1',`keyId=${keyFile.keyId}`,`localUid=${keyFile.owner.uid}`,
        `targetUid=${carriedAccountUid}`,`issuedAtMs=${nowMs??Date.now()}`,
        `nonce=${sdk.receizBase64UrlEncode(crypto.getRandomValues(new Uint8Array(16)))}`,
      ].join('\n')));
      const signed=await targetUnsigned.identity.signLoginProof({keyFile:transportKeyFile,passphrase:transportPhrase,challengeB64Url});
      noteOpen();
      const switched=await targetUnsigned.request('/api/auth/receiz-id/switch',{method:'POST',body:{
        keyId:keyFile.keyId,alg:keyFile.alg,publicKeyRawB64u:keyFile.crypto.publicKeyRawB64u,
        localUid:keyFile.owner.uid,targetUid:carriedAccountUid,challengeB64Url,signatureB64Url:signed.signatureB64Url,
      }}) as {ok?:unknown;session?:{uid?:unknown;username?:unknown};profileProjectionPending?:unknown};
      if(switched.ok!==true||switched.session?.uid!==carriedAccountUid)throw Error('Your Identity Record did not open the same account. Your saved proof is unchanged.');
      return switched;
    }
    let continued=carriedAccountUid&&carriedAccountUid!==keyFile.owner.uid?await switchCarriedAccount():await targetUnsigned.identity.continueReceizId({schema:'receiz.device.identity.v1',createdAt:keyFile.issuedAt,updatedAt:keyFile.issuedAt,localUid:keyFile.owner.uid,username:keyFile.owner.username??keyFile.keyId,displayName:keyFile.owner.displayName??keyFile.owner.username??'Receiz account',deviceName:null,keyFile:transportKeyFile},{passphrase:transportPhrase,...(nowMs===undefined?{}:{nowMs})});
    if(carriedAccountUid&&continued.session&&typeof continued.session==='object'&&(continued.session as {uid?:unknown}).uid!==carriedAccountUid)continued=await switchCarriedAccount();
    const session=continued.session as {uid?:unknown;username?:unknown}|undefined;
    if(continued.ok!==true||typeof session?.uid!=='string')throw Error('Your Receiz account could not be opened. Your local Identity Record remains available.');
    return {uid:session.uid,username:session.username,twinAccess:ownerTwinAccountAccess(session),profileProjectionPending:continued.profileProjectionPending===true};
  }
  async function openClient(scopes: readonly string[], statement: string, applicationId: string = BANK_APPLICATION_ID, walletRead?: WalletReadRequest) {
    if (!consentApproved || lifetime.signal.aborted) throw new Error('Receiz account read consent is required.');
    if (!BANK_CARD_APPLICATION_IDS.some(id => id === applicationId)) throw new Error('Unsupported bank registration.');
    await prepareTransport();
    if (lifetime.signal.aborted) throw new Error('Receiz account read consent is required.');
    if (!client || clientApplicationId !== applicationId || grantKaiNow() >= expiresAtKai || scopes.some(scope => !grantedScopes.includes(scope))) {
      const targetUnsigned = applicationId === BANK_APPLICATION_ID ? unsigned : sdk.createReceizClient({ applicationId, baseUrl: 'https://receiz.com', fetchImpl: heldFetch });
      // Signed transport metadata comes from the genuine admitted identity. It is not a replacement source.
      let clock = grantClock;
      let continuing = continueAccountPresentation(targetUnsigned);
      // Existing key bindings can grant access while continuation is in flight.
      // Either operation can fail first; neither result alone opens the account.
      void continuing.catch(() => {});
      let retriedContinuation = false;
      async function continuedAccount() {
        try { return await continuing; }
        catch (cause) {
          const refusal = cause instanceof sdk.ReceizHttpError && cause.status === 409 ? cause.payload as { error?: unknown } | null : null;
          // This refusal occurs before signature admission or replay custody.
          if (!clock || retriedContinuation || refusal?.error !== 'challenge_action_mismatch') throw cause;
          noteOpen();
          retriedContinuation = true;
          continuing = continueAccountPresentation(targetUnsigned, grantClockEpochMs(clock));
          return continuing;
        }
      }
      const statementDigest = await sdk.sha256ReceizBytes(new TextEncoder().encode(statement));
      const challengeInput = { applicationId, artifactDigest: transportBinding.artifactSha256, scopes, consentStatementDigest: statementDigest, ttlPulses: 30 };
      const createChallenge = () => {
        if (!clock) return sdk.createReceizProofAuthorityChallenge(challengeInput);
        const issuedAtKai = grantKaiNow(clock);
        const challenge = {
          schema: 'receiz.identity.proof-authority-challenge.v123' as const,
          audience: applicationId,
          nonce: sdk.receizBase64UrlEncode(crypto.getRandomValues(new Uint8Array(32))),
          issuedAtKai,
          expiresAtKai: issuedAtKai + challengeInput.ttlPulses,
          consent: { approved: true as const, statementDigest },
        };
        const basis = sdk.proofAuthorityChallengeBasisV123({ ...challengeInput, challenge });
        return { challenge, challengeB64Url: sdk.receizBase64UrlEncode(new TextEncoder().encode(sdk.canonicalizeReceizV122(basis))) };
      };
      const exchange = async () => {
        if (!clock && 'prepareReceizKai' in sdk) { await prepareActionKai(sdk); noteOpen(); }
        const { challenge, challengeB64Url } = createChallenge();
        const proof = await targetUnsigned.identity.signLoginProof({ keyFile: transportKeyFile, passphrase: transportPhrase, challengeB64Url });
        return targetUnsigned.identity.exchangeProofAuthority({ artifact: transportBytes, challenge: { ...challenge, proof }, applicationId, scopes });
      };
      async function exchangeWithRecovery() {
        let retriedClock = false, retriedBinding = false;
        for (;;) {
          try { return await exchange(); }
          catch (cause) {
            const payload = cause instanceof sdk.ReceizHttpError ? cause.payload as { code?: unknown; writes?: unknown; observedAtKai?: unknown } | null : null;
            if (payload?.writes !== 0) throw cause;
            const observedAtKai = payload.observedAtKai;
            if (cause instanceof sdk.ReceizHttpError && cause.status === 400 && payload.code === 'CHALLENGE_EXPIRED' && !retriedClock
              && typeof observedAtKai === 'number' && Number.isSafeInteger(observedAtKai) && observedAtKai >= 0 && observedAtKai <= Math.floor(Number.MAX_SAFE_INTEGER / 1_000_000) - 30) {
              retriedClock = true;
              // Correct only this authority exchange, keeping the signed identity
              // and the Source coordinates on their existing Kai path.
              clock = { observedAtKai, receivedAtMs: performance.now() };
            } else if (payload.code === 'IDENTITY_NOT_BOUND' && !retriedBinding) {
              retriedBinding = true;
              await continuedAccount();
            } else throw cause;
            if (lifetime.signal.aborted) throw new Error('This identity was closed. Reopen your account to continue.');
          }
        }
      }
      const grant = await exchangeWithRecovery();
      if (lifetime.signal.aborted) throw new Error('This identity was closed. Reopen your account to continue.');
      if (grant.applicationId !== applicationId || grant.keyId !== transportBinding.keyId || grant.artifactDigest !== transportBinding.artifactSha256 || scopes.some(scope => !grant.grantedScopes.includes(scope))) throw new Error('Receiz did not grant this bank access to the same identity and scopes.');
      const protectedClient = sdk.createReceizClient({ applicationId, baseUrl: 'https://receiz.com', accessToken: grant.accessToken, fetchImpl: heldFetch });
      // The exact exchange above already returned and checked this grant's
      // scopes. Resource endpoints enforce their bearer scope and revocation;
      // reading the same token's scope claims again adds no new permission.
      const granted = [...grant.grantedScopes];
      // Keep the prefetched wallet private until account continuation succeeds.
      const walletResponse = walletRead ? (knownWallet || typeof protectedClient.request !== 'function' ? protectedClient.connect.wallet() : protectedClient.request('/api/connect/wallet/me?history=1', {method:'GET'}).then<unknown>(response => response && typeof response === 'object' && 'wallet' in response ? response : protectedClient.connect.wallet())) : undefined;
      // The HTTP read can reject before account continuation completes.
      if (walletResponse) void walletResponse.catch(() => {});
      const session = await continuedAccount();
      if (lifetime.signal.aborted) throw new Error('This identity was closed. Reopen your account to continue.');
      client = protectedClient; clientApplicationId = applicationId; grantedScopes = granted; expiresAtKai = grant.expiresAtKai; grantClock = clock; accountUid = session.uid;
      if(session.twinAccess!==null)confirmedTwinAccess=session.twinAccess;
      const {authorityDigest,applicationId:grantApp,keyId,artifactDigest,revocationHead}=grant;
      governanceGrants.set(protectedClient,{authorityDigest,applicationId:grantApp,keyId,artifactDigest,revocationHead});
      clientAccounts.set(protectedClient, { applicationId, accountUid: session.uid, accessToken: grant.accessToken });
      clientCallCleanup.set(protectedClient,path=>{
        if(!callMembershipPath.test(path)||Date.now()>callCleanupUntil)throw Error('MESSAGING_CLEANUP_CLOSED');
        return nativeFetch(`https://receiz.com${path}`,{method:'DELETE',headers:{authorization:`Bearer ${grant.accessToken}`},signal:AbortSignal.timeout(20_000),keepalive:true});
      });
      clientFetches.set(protectedClient,(path,init)=>{
        const headers=new Headers(init?.headers);headers.set('authorization',`Bearer ${grant.accessToken}`);
        return heldFetch(`https://receiz.com${path}`,{...init,headers});
      });
      if (walletRead && walletResponse) walletRead.prefetched = { client: protectedClient, applicationId, accountUid: session.uid, response: walletResponse };
      // The confirmed account's profile name is display metadata, never proof ownership.
      const username=publicAccountUsername(session.username);if(username)await acceptConfirmedUsername(username,session.uid);
    }
    return client;
  }
  let connectionOpening: { applicationId: string; statement: string; scopes: readonly string[]; promise: Promise<ReceizClient> } | null = null;
  async function connectClient(scopes: readonly string[], statement: string, applicationId: string = BANK_APPLICATION_ID, walletRead?: WalletReadRequest): Promise<ReceizClient> {
    if (!consentApproved || lifetime.signal.aborted) throw new Error('Receiz account read consent is required.');
    const pendingConnection = connectionOpening;
    if (pendingConnection) {
      if (pendingConnection.applicationId === applicationId && pendingConnection.statement === statement && scopes.every(scope => pendingConnection.scopes.includes(scope))) {
        const connected = await pendingConnection.promise;
        if (lifetime.signal.aborted) throw new Error('Receiz account read consent is required.');
        return connected;
      }
      // A different registration or approved scope must get its own checked
      // grant after the existing connection completes, never borrow its token.
      await pendingConnection.promise.catch(() => {});
      return connectClient(scopes, statement, applicationId, walletRead);
    }
    const attempt = { applicationId, statement, scopes: [...scopes], promise: openClient(scopes, statement, applicationId, walletRead) };
    connectionOpening = attempt;
    try {
      const connected = await attempt.promise;
      if (lifetime.signal.aborted) throw new Error('Receiz account read consent is required.');
      return connected;
    }
    finally { if (connectionOpening === attempt) connectionOpening = null; }
  }
  let vaultManager:import('./vault/manager').VaultManager|undefined,vaultOpening:Promise<import('./vault/manager').VaultManager>|undefined;
  let noteVaultManager:import('./vault/note-manager').NoteVaultManager|undefined,noteVaultOpening:Promise<import('./vault/note-manager').NoteVaultManager>|undefined;
  function noteVaults(){
    lifetime.signal.throwIfAborted();
    if(noteVaultManager)return Promise.resolve(noteVaultManager);
    return noteVaultOpening??=Promise.all([import('./vault/note-manager'),import('./vault/export')]).then(([{createNoteVaultManager},{rasterizeVaultArtwork}])=>{
      lifetime.signal.throwIfAborted();
      return noteVaultManager=createNoteVaultManager({owner:{keyId:binding.keyId,receizId:binding.artifactOwnerReceizId},signal:lifetime.signal,
        images:{render:rasterizeVaultArtwork,verify:async source=>{noteOpen();const result=await sdk.verifyReceizArtifact(source);noteOpen();return result.status==='verified-artifact';},
          sealPrivate:async prepare=>{
            noteOpen();
            noteFileSealer??=ownedSealer().catch(error=>{noteFileSealer=undefined;throw error;});
            const sealed=await(await noteFileSealer).sealPreparedReplay(async({kai})=>{
              noteOpen();const image=await prepare(String(kai.uPulse));noteOpen();return image;
            });
            noteOpen();return sealed;
          },
          seal:async input=>{noteOpen();noteFileSealer??=ownedSealer().catch(error=>{noteFileSealer=undefined;throw error;});const sealed=await(await noteFileSealer).seal(input);noteOpen();return sealed;},
        },
      });
    }).catch(error=>{noteVaultOpening=undefined;throw error;});
  }
  function vaults(){
    if(lifetime.signal.aborted)return Promise.reject(Error('VAULT_CLOSED'));
    if(vaultManager)return Promise.resolve(vaultManager);
    return vaultOpening??=import('./vault/manager').then(({createVaultManager})=>{
      lifetime.signal.throwIfAborted();
      vaultManager=createVaultManager({ownerKeyId:binding.keyId,signal:lifetime.signal,parent:async()=>{
        const scopes=[...new Set([...BANK_NATIVE_SCOPES,...BANK_MARKET_TRADE_SCOPES,'receiz:vault.custody'])];
        const current=await connectClient(scopes,'Allow Bankeiz to create and open the separate Vault custody I choose, read its native sources, and prepare only my reviewed money and in-kind ownership movements. My ordinary account stays open separately. Each card deposit, transfer and ownership movement requires its own exact approval.');
        lifetime.signal.throwIfAborted();
        return{userId:receivingUid(),receizId:binding.artifactOwnerReceizId,identity:transportKeyFile,passphrase:transportPhrase,
          request:(path,options)=>current.request(path,options),
          beginCard:async(_amount,_referenceId,request,signal)=>{
            const {admitVaultCardCheckout,readVaultCardCheckoutRequest}=await import('./vault/card');
            const exact=readVaultCardCheckoutRequest(request),card=await connectClient(BANK_CARD_SCOPES,BANK_CARD_CONSENT);
            if(exact.referenceId!==_referenceId||parseDepositDollars(_amount).amountUsdCents!==exact.amountUsdCents)throw Error('VAULT_CARD_CONFLICT');
            const transport=clientFetches.get(card);if(!transport)throw Error('VAULT_CARD_UNAVAILABLE');
            signal?.throwIfAborted();
            const response=await transport('/api/connect/payments/checkout',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({vaultCheckout:exact}),signal});
            signal?.throwIfAborted();if(!response.ok)throw Error('VAULT_CARD_RESULT_UNKNOWN');const result=await response.json();
            return admitVaultCardCheckout(result,exact,receivingUid(),BANK_APPLICATION_ID);
          },
          // The Vault original carries the exact checkout. It can be checked on
          // a fresh device after the parent is separately opened, without an
          // ordinary-device checkout cache manufacturing or blocking authority.
          checkCard:async(checkout,beforeCredit)=>{const card=await connectClient(BANK_CARD_SCOPES,BANK_CARD_CONSENT);const status=parseCardDepositStatus(await card.connect.checkoutSession({sessionId:checkout.sessionId}),checkout.sessionId,checkout.amountUsdCents,receivingUid());if(status.status==='credited')await beforeCredit();return status;},
        };
      }});return vaultManager;
    }).catch(error=>{vaultOpening=undefined;throw error;});
  }
  // No organizer import, storage read or grant request runs during entry or
  // ordinary messaging. The same open ID supplies the account on explicit use.
  let receizToolsPromise:Promise<import('./native-receiz-tools').NativeReceizTools>|undefined;
  async function receizTools(){
    noteOpen();return receizToolsPromise??=(async()=>{
      const {createNativeReceizTools}=await import('./native-receiz-tools');const uid=receivingUid();noteOpen();
      let grant:Awaited<ReturnType<typeof unsigned.identity.exchangeProofAuthority>>|undefined,opening:Promise<void>|undefined;
      const assertOpen=()=>{noteOpen();if(receivingUid()!==uid)throw Error('RECEIZ_TOOL_OWNER_CHANGED');};
      const authorize=async()=>{assertOpen();if(grant&&sdk.receizKaiNow().pulse<grant.expiresAtKai)return;if(opening)return opening;
        opening=(async()=>{await prepareTransport();assertOpen();const scopes=['mcp:execute'],statementDigest=await sdk.sha256ReceizBytes(new TextEncoder().encode('Use my existing Receiz tools on my behalf. Each operation retains its native consent, custody and proof rules.'));
          const created=sdk.createReceizProofAuthorityChallenge({applicationId:BANK_APPLICATION_ID,artifactDigest:transportBinding.artifactSha256,scopes,consentStatementDigest:statementDigest,ttlPulses:30});
          const proof=await unsigned.identity.signLoginProof({keyFile:transportKeyFile,passphrase:transportPhrase,challengeB64Url:created.challengeB64Url});
          const actual=await unsigned.identity.exchangeProofAuthority({artifact:transportBytes,challenge:{...created.challenge,proof},applicationId:BANK_APPLICATION_ID,scopes});assertOpen();
          if(actual.applicationId!==BANK_APPLICATION_ID||actual.keyId!==transportBinding.keyId||actual.artifactDigest!==transportBinding.artifactSha256||!actual.grantedScopes.includes('mcp:execute'))throw Error('RECEIZ_TOOL_ACCESS_UNAVAILABLE');grant=actual;
        })().finally(()=>{opening=undefined;});return opening;
      };
      return createNativeReceizTools({assertOpen,request:async(path,init)=>{await authorize();assertOpen();const headers=new Headers(init?.headers);headers.set('authorization',`Bearer ${grant!.accessToken}`);return heldFetch('https://receiz.com'+path,{...init,headers});}});
    })().catch(cause=>{receizToolsPromise=undefined;throw cause;});
  }
  let insightsPromise:Promise<import('./profile-insights').ProfileInsightsSource>|undefined;
  function profileInsights(){
    const assertOpen=()=>{if(lifetime.signal.aborted)throw Error('PROFILE_INSIGHTS_IDENTITY_CLOSED');};assertOpen();
    if(insightsPromise)return insightsPromise;
    const attempt=(async()=>{
      const {createProfileInsights}=await import('./profile-insights');assertOpen();
      const uid=carriedAccountUid??accountUid??knownWallet?.wallet.userId;if(!uid)throw Error('PROFILE_INSIGHTS_ACCOUNT_REQUIRED');
      return createProfileInsights({accountUid:uid,assertOpen,request:async path=>{
        const current=await connectClient(['receiz:app_state.read'],'Read my existing private profile insights inside Bankeiz. This does not change my profile, publish private information or authorize payments.');assertOpen();
        if(clientAccounts.get(current)?.accountUid!==uid||clientAccounts.get(current)?.applicationId!==BANK_APPLICATION_ID)throw Error('PROFILE_INSIGHTS_IDENTITY_CHANGED');
        const send=clientFetches.get(current);if(!send)throw Error('PROFILE_INSIGHTS_UNAVAILABLE');return send(path);
      }});
    })();insightsPromise=attempt;void attempt.catch(()=>{if(insightsPromise===attempt)insightsPromise=undefined;});return attempt;
  }
  let heldOrganizer:import('./native-organizer').NativeOrganizer|null=null;
  const calendarStatements=createCalendarStatementProjection(binding);
  async function calendarAccountProof(sourceDigest:string){
    noteOpen();
    const uid=accountUid??carriedAccountUid??knownWallet?.wallet.userId;
    if(!uid||!(/^[a-f0-9]{64}$/i.test(sourceDigest)))return null;
    const known=calendarStatements.file(sourceDigest,uid)??localLedger.knownOriginal?.(uid);
    if(known?.sourceDigest===sourceDigest)return known;
    // Explicit file saving may reopen this device's exact retained statement.
    // It never requests a newer statement or adopts its balance into the wallet.
    const held=await localLedger.original(uid);noteOpen();
    return held?.sourceDigest===sourceDigest?held:null;
  }
  let recordProofExports:Promise<ReturnType<typeof import('./record-proof-export').createRecordProofExports>>|undefined;
  async function currencyNotes(){
    const [{createCurrencyNotes},storage]=await Promise.all([import('./currency-notes'),import('./identity-vault')]);
    noteOpen();
    return createCurrencyNotes({owner:binding.artifactOwnerReceizId,assertOpen:noteOpen,
      readAssetState:()=>storage.loadNativeAssetState(binding),
      readDraft:digest=>storage.loadCurrencyNoteDraft(binding,digest),
      saveDraft:(digest,draft)=>storage.saveCurrencyNoteDraft(binding,digest,draft),
    });
  }
  async function currencyGovernance(input:Record<string,unknown>){
    const setup=input.schema==='receiz.bank.managed-currency-worker.v1';
    const current=await connectClient(setup?[...BANK_READ_SCOPES,'receiz:domains.write']:BANK_READ_SCOPES,setup
      ?'Create a dedicated Receiz identity and starting voting register for the currency I issued. The worker can act only in the role named by my signed charter.'
      :BANK_READ_CONSENT);
    noteOpen();
    return current.request(`/api/connect/bank/assets/governance?applicationId=${BANK_APPLICATION_ID}`,{method:'POST',body:input});
  }
  async function authorizeGovernanceOriginal(original:import('./governance-documents').GovernanceOriginal){
    noteOpen();
    if(original.document.author!==binding.artifactOwnerReceizId)throw Error('Open the identity that issued this governance Original.');
    const current=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT),account=clientAccounts.get(current);
    noteOpen();
    if(!account||account.applicationId!==BANK_APPLICATION_ID)throw Error('Open the author’s Bankeiz account.');
    const {governanceOriginalAuthorization,openGovernanceCommandSchema}=await import('./currency-governance');
    return governanceOriginalAuthorization(original,{
      ...account,accountId:account.accountUid,keyId:binding.keyId,
      request:artifact=>current.request(`/api/connect/bank/assets/governance?applicationId=${BANK_APPLICATION_ID}`,{
        method:'POST',body:{schema:openGovernanceCommandSchema,action:'challenge',artifact},
      }),
      sign:async challengeB64Url=>{
        noteOpen();
        const proof=await sdk.signReceizIdentityLoginProof({keyFile,passphrase:phrase,challengeB64Url});
        noteOpen();
        return proof;
      },
    });
  }
  async function publishGovernanceOriginal(original:import('./governance-documents').GovernanceOriginal){
    noteOpen();
    if(original.document.author!==binding.artifactOwnerReceizId)throw Error('Open the identity that issued this governance Original.');
    const directory=await import('./governance-directory'),record=await directory.publicationRecord(original);
    const client=await connectClient([...BANK_READ_SCOPES,'receiz:record'],'Publish the exact public governance Original I reviewed, with my public author identity and its exact contents.');
    noteOpen();
    const documents=original.document.terms.attachments;
    if(documents?.length)await (await import('./governance-material')).publishGovernanceFiles(documents,noteOpen);
    noteOpen();const response=await client.appState.publishRecord(record);
    noteOpen();const row=response.records?.[0];
    if(!response.ok||response.accepted!==1||response.rejected!==0||!row||(row.appProjectionData as {digest?:unknown}|null)?.digest!==original.digest)throw Error('Publication is unconfirmed. Keep the Original and retry delivery.');
    await directory.admitPublicGovernanceRow(row);
    if(!directory.governanceRows().some(item=>item.digest===original.digest))throw Error('The exact governance Original was not acknowledged.');
    noteOpen();
  }
  function recordExports(){
    noteOpen();recordProofExports??=Promise.all([import('./record-proof-export'),import('./identity-vault')]).then(([{createRecordProofExports},storage])=>createRecordProofExports({
      assertOpen:noteOpen,read:key=>storage.loadRecordProofExport(binding,key),write:(key,value,expected)=>storage.saveRecordProofExport(binding,key,value,expected),retain:bytes=>storage.saveOfflineNoteBlob(binding,bytes),restore:digest=>storage.loadOfflineNoteBlob(binding,digest),
      seal:async source=>{noteOpen();const result=await(await ownedSealer()).seal(source);noteOpen();return result;},
      exclusive:async(key,work)=>await(typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request(`bankeiz-record-export:${binding.artifactSha256}:${key}`,()=>work()):work()),
    })).catch(error=>{recordProofExports=undefined;throw error;});return recordProofExports;
  }
  function sealRecordExport(input:import('./record-proof-export').RecordProofExportInput,existingOnly=false):Promise<File>{
    noteOpen();if(!(input.bytes instanceof Uint8Array)||input.bytes.length>32*1024*1024)throw Error('RECORD_PROOF_INPUT_INVALID');const source={bytes:new Uint8Array(input.bytes),filename:input.filename,mimeType:input.mimeType,recordHash:input.recordHash};return recordExports().then(exports=>existingOnly?exports.read(source):exports.export(source));
  }
  function readRecordExport(input:import('./record-proof-export').RecordProofExportDescriptor):Promise<File|null>{
    noteOpen();const selected={recordHash:input.recordHash,payloadSha256:input.payloadSha256,filename:input.filename,mimeType:input.mimeType};return recordExports().then(exports=>exports.readDescriptor(selected));
  }
  let documentConsentSigner:Promise<ReturnType<typeof import('./document-consent').createDocumentConsentSigner>>|undefined;
  function signDocumentConsent(input:import('./document-consent').DocumentConsentRequest):Promise<File>{
    noteOpen();const uid=receivingUid();if(!uid||input.signerUid!==uid)throw Error('DOCUMENT_CONSENT_SIGNER_MISMATCH');
    const request={...input,partyUids:[...input.partyUids]},assertCurrent=()=>{noteOpen();if(receivingUid()!==uid)throw Error('DOCUMENT_CONSENT_SIGNER_MISMATCH');};
    documentConsentSigner??=Promise.all([import('./document-consent'),import('./identity-vault'),import('./proof-capture')]).then(([{createDocumentConsentSigner},storage,{openCanonicalProofFile}])=>{
      const indexKey=(digest:string)=>sdk.sha256ReceizBytes(new TextEncoder().encode('bankeiz.document-consent-checkpoint.v1:'+digest));
      return createDocumentConsentSigner({ownerReceizId:binding.artifactOwnerReceizId,accountUid:uid,assertOpen:assertCurrent,seal:sealRecordExport,
        read:async digest=>{
          assertCurrent();const raw=await storage.loadRecordProofExport(binding,await indexKey(digest));assertCurrent();if(raw===null||raw===undefined)return null;
          const state=raw as import('./record-proof-export').RecordProofExportCheckpoint,a=state.artifact;
          if(state.schema!=='bankeiz.local-record-export.v1'||state.recordHash!==digest||!a||!(/^[a-f0-9]{64}$/.test(a.digest))||!Number.isSafeInteger(a.size)||a.size<=0||a.size>16*1024*1024||typeof a.filename!=='string'||!a.filename||/[\x00-\x1f\x7f/\\]/.test(a.filename)||typeof a.mimeType!=='string'||!a.mimeType)throw Error('DOCUMENT_CONSENT_CHECKPOINT_INVALID');
          const exact=await storage.loadOfflineNoteBlob(binding,a.digest);assertCurrent();if(exact.length!==a.size||await sdk.sha256ReceizBytes(exact)!==a.digest)throw Error('DOCUMENT_CONSENT_SOURCE_CHANGED');assertCurrent();return new File([new Uint8Array(exact)],a.filename,{type:a.mimeType});
        },
        retain:async(digest,file)=>{
          assertCurrent();const opened=await openCanonicalProofFile(file);assertCurrent();const key=await indexKey(digest),previous=await storage.loadRecordProofExport(binding,key);assertCurrent();
          const checkpoint:import('./record-proof-export').RecordProofExportCheckpoint={schema:'bankeiz.local-record-export.v1',recordHash:digest,payloadSha256:opened.verifiedPayload.sha256,filename:opened.verifiedPayload.filename,mimeType:opened.verifiedPayload.mimeType,artifact:{digest:opened.sealedArtifact.artifactSha256,filename:file.name,mimeType:file.type,size:file.size}};
          if(previous!==null&&previous!==undefined){if(JSON.stringify(previous)!==JSON.stringify(checkpoint))throw Error('DOCUMENT_CONSENT_CHECKPOINT_CONFLICT');return;}
          await storage.saveRecordProofExport(binding,key,checkpoint,previous);assertCurrent();
        },
        exclusive:async(digest,work)=>await(typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request(`bankeiz-document-consent:${binding.artifactSha256}:${digest}`,work):work()),
      });
    }).catch(error=>{documentConsentSigner=undefined;throw error;});
    return documentConsentSigner.then(sign=>{assertCurrent();return sign(request);});
  }
  let calendarProof:import('./account-proof').VerifiedAccountProof|null= null;
  let localCalendarEvents:import('./organizer-types').OrganizerEvent[]=[];
  let calendarRecords:readonly import('./public-network').PublicRecord[]|undefined,calendarOriginals=localCalendarEvents,calendarEvents=localCalendarEvents;
  const heldCalendarEvents=()=>{
    const uid=accountUid??carriedAccountUid??knownWallet?.wallet.userId;if(!uid||lifetime.signal.aborted)return[];
    const records=heldCalendarRecords(openedIdentity,uid),proof=localLedger.knownOriginal?.(uid)??null;
    if(records!==calendarRecords||calendarOriginals!==localCalendarEvents||proof!==calendarProof){calendarRecords=records;calendarOriginals=localCalendarEvents;calendarProof=proof;calendarEvents=mergeCalendarSourceEvents(localCalendarEvents.filter(event=>event.ownerUserId===uid),[...projectCalendarFinancialRecords(uid,records),...calendarStatements.events(uid,proof,records)]);}
    return calendarEvents;
  };
  const retainCalendarOriginal=(uid:string,original:unknown)=>{
    if(lifetime.signal.aborted||uid!==(accountUid??carriedAccountUid??knownWallet?.wallet.userId))return;
    localCalendarEvents=mergeCalendarSourceEvents(localCalendarEvents,projectCalendarOriginal(uid,original));
    try{heldOrganizer?.syncHeldEvents();}catch{/* Calendar display observers cannot veto the already-held Original or its publication. */}
  };

  const knownOrganizer=()=>{if(lifetime.signal.aborted)return null;return heldOrganizer?.accountUid===(accountUid??carriedAccountUid??knownWallet?.wallet.userId)?heldOrganizer:null;};
  let organizerSeed:{uid:string;saved:unknown;events:unknown;display:OrganizerDisplay}|undefined;
  const knownOrganizerDisplay=()=>{
    if(lifetime.signal.aborted)return null;
    const uid=accountUid??carriedAccountUid??knownWallet?.wallet.userId;if(!uid)return null;
    const held=heldOrganizer?.known();if(held?.accountUid===uid)return held;
    const events=heldCalendarEvents();
    if(!organizerSeed||organizerSeed.uid!==uid||organizerSeed.saved!==savedOrganizer||organizerSeed.events!==events){
      const display=projectOrganizerDisplay(uid,savedOrganizer,localHistory.portableStateVerified&&carriedAccountUid===uid?localHistory.verifiedState:null);
      if(events.length)display.events=mergeCalendarSourceEvents(display.events??[],events);
      organizerSeed={uid,saved:savedOrganizer,events,display};
    }
    const value=organizerSeed.display;return value.contacts!==null||value.events!==null?value:null;
  };
  let organizerPromise:Promise<import('./native-organizer').NativeOrganizer>|undefined;
  let organizerRequest:import('./native-organizer').OrganizerRequest|undefined;
  const organizer=()=>openOrganizer();
  async function openOrganizer(acceptedContactOwner?:string){
    const assertOpen=()=>{if(lifetime.signal.aborted)throw Error('ORGANIZER_IDENTITY_CLOSED');};assertOpen();
    if(acceptedContactOwner&&(acceptedContactOwner!==accountUid||carriedAccountUid&&carriedAccountUid!==acceptedContactOwner))throw Error('ORGANIZER_IDENTITY_CHANGED');
    if(organizerPromise)return organizerPromise;
    const attempt=(async()=>{
      const [{createNativeOrganizer},{openOrganizerRetention},storage,{permittedOrganizerPath},saved]=await Promise.all([import('./native-organizer'),import('./organizer-retention'),import('./identity-vault'),import('./organizer-paths'),organizerDisplayRead]);assertOpen();
      let uid=carriedAccountUid??accountUid??knownWallet?.wallet.userId;
      let connected:ReceizClient|null=null,expires=0;
      // First-use wallet placement can precede account continuation. Bind a
      // missing organizer to that same checked connection before capturing its
      // owner. Complete retained/carried records still open without a grant.
      if(!acceptedContactOwner&&!carriedAccountUid&&!(uid&&readOrganizerDisplay(saved,uid))){
        connected=await connectClient(BANK_ORGANIZER_SCOPES,BANK_ORGANIZER_CONSENT);assertOpen();
        const owner=clientAccounts.get(connected);if(!owner||owner.applicationId!==BANK_APPLICATION_ID)throw Error('ORGANIZER_IDENTITY_CHANGED');
        uid=owner.accountUid;expires=expiresAtKai;
      }
      if(!uid)throw Error('ORGANIZER_ACCOUNT_REQUIRED');
      const retention=await openOrganizerRetention({accountUid:uid,load:async()=>saved,save:(value,expected)=>storage.saveOrganizerDisplay(binding,value,expected),isOpen:()=>!lifetime.signal.aborted});assertOpen();
      const request=async(path:string,init?:RequestInit)=>{
        assertOpen();if(!permittedOrganizerPath(new URL(path,'https://receiz.com'),init?.method??'GET'))throw Error('ORGANIZER_PATH_DENIED');
        if(!connected||grantKaiNow()>=expires){connected=await connectClient(BANK_ORGANIZER_SCOPES,BANK_ORGANIZER_CONSENT);expires=expiresAtKai;}
        assertOpen();const owner=clientAccounts.get(connected);if(owner?.accountUid!==uid||owner.applicationId!==BANK_APPLICATION_ID)throw Error('ORGANIZER_IDENTITY_CHANGED');const send=clientFetches.get(connected);if(!send)throw Error('ORGANIZER_TRANSPORT_UNAVAILABLE');return send(path,init);
      };
      organizerRequest=request;
      return heldOrganizer=createNativeOrganizer({accountUid:uid,request,retained:retention.known(),carried:localHistory.portableStateVerified&&carriedAccountUid===uid?localHistory.verifiedState:null,heldEvents:heldCalendarEvents,onChange:display=>retention.capture(display),assertOpen});
    })();organizerPromise=attempt;void attempt.catch(()=>{if(organizerPromise===attempt)organizerPromise=undefined;});return attempt;
  }
  let messagingPromise:Promise<import('./native-messaging').NativeMessaging>|undefined;
  // Fresh account entry discloses messaging in the same approval. Legacy
  // read-only custody still needs its own exact retained messaging approval.
  let messagingApproved=consentApproved&&messagingIncludedAtEntry;
  const exactMessagingConsent=()=>({schema:'bankeiz.messaging-consent.v1',applicationId:BANK_APPLICATION_ID,keyId:binding.keyId,artifactDigest:binding.artifactSha256,scopes:[...BANK_MESSAGING_SCOPES],statement:BANK_MESSAGING_CONSENT});
  // Start the local-only read during identity preparation, never on icon tap.
  // The exact retained consent gates private display just as it gates transport.
  const messagingConsent=Promise.resolve().then(()=>loadMessagingConsent(binding)).catch(()=>null);
  const messagingRetention=openMessagingRetention({
    load:async()=>messagingApproved||JSON.stringify(await messagingConsent)===JSON.stringify(exactMessagingConsent())?loadMessagingDisplay(binding):null,
    save:(value,expected)=>saveMessagingDisplay(binding,value,expected),
    isOpen:()=>!lifetime.signal.aborted,
  });
  async function messaging(approved=false){
    if(lifetime.signal.aborted)throw Error('MESSAGING_IDENTITY_CLOSED');
    if(messagingPromise)return messagingPromise;
    const attempt=(async()=>{
      const previous=await messagingConsent;
      const exact=exactMessagingConsent();
      if(approved)messagingApproved=true;
      if(!messagingApproved&&JSON.stringify(previous)!==JSON.stringify(exact))throw Error('MESSAGING_CONSENT_REQUIRED');
      const current=await connectClient(BANK_MESSAGING_SCOPES,BANK_MESSAGING_CONSENT);
      const bound=clientAccounts.get(current);
      if(!bound||bound.applicationId!==BANK_APPLICATION_ID)throw Error('MESSAGING_IDENTITY_CHANGED');
      const uid=bound.accountUid;
      let messagingClient=current,messagingExpires=expiresAtKai;
      const assertOpen=()=>{if(lifetime.signal.aborted)throw Error('MESSAGING_IDENTITY_CLOSED');};
      const request=async(path:string,init?:RequestInit,controllerId?:string)=>{
        const perform=async()=>{
        const verb=(init?.method??'GET').toUpperCase();
        // A closed identity can only finish leaving a membership whose exact
        // join was already attempted under its admitted grant. Never refresh
        // credentials or accept a new selector after closure.
        if(verb==='DELETE'&&callMembershipCleanup.has(path)&&callMembershipAttempts.get(path)!==controllerId)throw Error('CALL_MEMBERSHIP_SUPERSEDED');
        if(lifetime.signal.aborted&&verb==='DELETE'&&init?.signal===null&&callMembershipCleanup.has(path)&&Date.now()<=callCleanupUntil)return callMembershipCleanup.get(path)!();
        assertOpen();const url=new URL(path,'https://receiz.com');
        const search=url.pathname==='/api/chat/users/search'&&verb==='GET'&&[...url.searchParams.keys()].join(',')==='q'&&isPeopleSearchQuery(url.searchParams.get('q'));
        const moneyJournal=url.pathname===`/api/developers/twin/${presentationUsername}/money`&&(['GET','POST'].includes(verb))&&(verb==='POST'?!url.search:[...url.searchParams.keys()].every(key=>key==='cursor')&&url.searchParams.getAll('cursor').length<=1&&(url.searchParams.get('cursor')===null||/^[A-Za-z0-9_-]{1,500}$/.test(url.searchParams.get('cursor')!)));
        const twin=url.pathname===`/api/developers/twin/${presentationUsername}/message`&&verb==='POST'&&!url.search;
        const twinHistory=url.pathname===`/api/developers/twin/${presentationUsername}/conversations`&&verb==='GET'&&permittedTwinConversationRead(url,uid);
        if(!path.startsWith('/api/')||url.origin!=='https://receiz.com'||url.hash||!permittedNativeChatPath(url,verb)&&!search&&!twin&&!moneyJournal&&!twinHistory)throw Error('MESSAGING_PATH_DENIED');
        const connected=grantKaiNow()<messagingExpires?messagingClient:await connectClient(BANK_MESSAGING_SCOPES,BANK_MESSAGING_CONSENT),owner=clientAccounts.get(connected);
        if(connected!==messagingClient){messagingClient=connected;messagingExpires=expiresAtKai;}
        assertOpen();if(owner?.accountUid!==uid||owner.applicationId!==BANK_APPLICATION_ID)throw Error('MESSAGING_IDENTITY_CHANGED');
        const send=clientFetches.get(connected);if(!send)throw Error('MESSAGING_TRANSPORT_UNAVAILABLE');
        if(verb==='POST'&&callMembershipPath.test(path)&&typeof init?.body==='string'){
          let joining=false;try{joining=JSON.parse(init.body)?.action==='join';}catch{/* Existing host validates malformed input. */}
          const cleanup=clientCallCleanup.get(connected);if(joining&&cleanup){callMembershipAttempts.set(path,controllerId);callMembershipCleanup.set(path,()=>cleanup(path));}
        }
        return send(path,init);
        };
        return callMembershipPath.test(path)&&['POST','DELETE'].includes((init?.method??'GET').toUpperCase())?orderCallMembership(path,perform):perform();
      };
      assertOpen();
      // Profile display coordinates come from continuation; Receiz independently
      // enforces that this handle belongs to the bearer subject on every ask.
      const twin=createNativeTwin({accountUid:uid,username:()=>presentationUsername??'',request,assertOpen});
      const callTransport={heldFetch:request,forController:()=>{const controllerId=crypto.randomUUID();return{heldFetch:(path:string,init?:RequestInit)=>request(path,init,controllerId)};}};
      const retention=await messagingRetention;assertOpen();
      const api=Object.assign(createNativeMessaging({request,accountUid:uid,callTransport,retained:retention.known(),persist:async(conversationId,value)=>{await retention.flushRequired();const held=retention.known();if(held?.accountUid!==uid||JSON.stringify(held.proposalDrafts?.find(row=>row.conversationId===conversationId)?.value??null)!==JSON.stringify(value))throw Error('CHAT_PROPOSAL_DRAFT_NOT_SAVED');},persistOwnerWork:async(threadKey,value)=>{await retention.flushRequired();const held=retention.known();if(held?.accountUid!==uid||JSON.stringify(held.ownerDocumentWork?.find(row=>row.threadKey===threadKey)?.value??null)!==JSON.stringify(value))throw Error('CHAT_PROPOSAL_DRAFT_NOT_SAVED');},onChange:source=>{const twinAccess=knownTwinAccess();retention.capture({...source,...(twinAccess===null?{}:{twinAccess})});}}),{twin,knownTwinAccess});
      if(approved)await saveMessagingConsent(binding,exact,previous).catch(()=>{});
      assertOpen();return api;
    })();
    messagingPromise=attempt;
    try{return await attempt;}catch(cause){if(messagingPromise===attempt)messagingPromise=undefined;throw cause;}
  }
  async function requestNativeTwinUpgrade(input:import('./twin-upgrade').TwinUpgradeInput){
      if(lifetime.signal.aborted)throw Error('MESSAGING_IDENTITY_CLOSED');
      await prepareTransport();
      if(!accountUid)await connectClient(BANK_MESSAGING_SCOPES,BANK_MESSAGING_CONSENT);
      const uid=accountUid;if(!uid)throw Error('MESSAGING_IDENTITY_CHANGED');
      // Both reads use the open identity. Debit still rechecks custody under the execution locks.
      const [creditsReserveEligible,proof]=await Promise.all([
        input.action==='credits-quote'?qualifyTwinReserveCredits():undefined,
        unsigned.identity.buildReceizIdContinueRequest({schema:'receiz.device.identity.v1',createdAt:keyFile.issuedAt,updatedAt:keyFile.issuedAt,localUid:keyFile.owner.uid,username:keyFile.owner.username??keyFile.keyId,displayName:keyFile.owner.displayName??keyFile.owner.username??'Receiz account',deviceName:null,keyFile:transportKeyFile},{passphrase:transportPhrase}),
      ]);
      const {requestTwinUpgrade}=await import('./twin-upgrade');
      if(lifetime.signal.aborted||accountUid!==uid)throw Error('MESSAGING_IDENTITY_CHANGED');
      const result=await requestTwinUpgrade(uid,proof,input);
      if(lifetime.signal.aborted||accountUid!==uid)throw Error('MESSAGING_IDENTITY_CHANGED');
      // A referral read carries no subscription transition. Preserve the held entitlement.
      if(input.action==='creator-report'||input.action==='creator-invite')return result;
      confirmedTwinAccess=result.twinAccess;
      (await messagingRetention).retainTwinAccess(uid,result.twinAccess);
      return creditsReserveEligible===undefined?result:{...result,creditsReserveEligible};
  }
  async function twinCreditPurchaseCoordination(){
    noteOpen();await prepareTransport();
    if(!accountUid)await connectClient(BANK_MESSAGING_SCOPES,BANK_MESSAGING_CONSENT);
    const uid=accountUid;if(!uid)throw Error('MESSAGING_IDENTITY_CHANGED');
    return createTwinCreditPurchaseCoordination({ownerUid:uid,identityDigest:binding.artifactSha256,
      read:()=>loadTwinCreditPurchaseState(binding),write:(next,previous)=>saveTwinCreditPurchaseState(binding,next,previous),
      request:requestNativeTwinUpgrade,onCompleted:result=>recordTwinReserveCompletion(result,uid)});
  }
  async function upgradeTwin(input:import('./twin-upgrade').TwinUpgradeInput){
    if(input.action==='credits-purchase')return withAccountExecutionLock(()=>noteLock(async()=>{await assertWalletSendReady(undefined,input.operationId);return(await twinCreditPurchaseCoordination()).execute(input.operationId,input.fundingMode);}));
    if(input.action==='credits-purchase-status')return(await twinCreditPurchaseCoordination()).status(input.operationId,input.fundingMode);
    if(input.action==='credits-checkout')await assertNoPendingTwinCreditPurchase();
    return requestNativeTwinUpgrade(input);
  }
  async function recoverTwinCreditPurchase():Promise<RecoveredTwinCreditPurchase|null>{
    return withAccountExecutionLock(()=>noteLock(async()=>{
      if(!await readPendingTwinCreditPurchase())return null;
      return(await twinCreditPurchaseCoordination()).recover();
    }));
  }
  let twinWorkspacePromise:Promise<import('./twin-workspace').TwinWorkspace>|undefined;
  let heldTwinWorkspace:import('./twin-workspace').TwinWorkspace|null=null;
  const knownTwinWorkspace=()=>!lifetime.signal.aborted&&heldTwinWorkspace?.accountUid===accountUid?heldTwinWorkspace:null;
  async function twinWorkspace(){
    lifetime.signal.throwIfAborted();
    return twinWorkspacePromise??=(async()=>{
      const [current,{createTwinWorkspace}]=await Promise.all([connectClient(BANK_MESSAGING_SCOPES,BANK_MESSAGING_CONSENT),import('./twin-workspace')]);
      const uid=clientAccounts.get(current)?.accountUid;
      if(!uid||uid!==accountUid)throw Error('TWIN_WORKSPACE_IDENTITY_CHANGED');
      const assertOpen=()=>{lifetime.signal.throwIfAborted();if(accountUid!==uid)throw Error('TWIN_WORKSPACE_IDENTITY_CHANGED');};
      assertOpen();
      return heldTwinWorkspace=createTwinWorkspace({accountUid:uid,assertOpen,retainedSettings:knownMessagingDisplay()?.twinHistory?.settings,onSettings:settings=>retainTwinHistory(uid,{settings}),onWork:work=>retainTwinHistory(uid,{work}),onContacts:async(owner,contacts)=>{const held=await openOrganizer(owner);assertOpen();held.mergeSavedContacts(owner,contacts);},request:async(input,file,watchSignal)=>{
        assertOpen();await prepareTransport();assertOpen();
        const continuation=await unsigned.identity.buildReceizIdContinueRequest({schema:'receiz.device.identity.v1',createdAt:keyFile.issuedAt,updatedAt:keyFile.issuedAt,localUid:keyFile.owner.uid,username:keyFile.owner.username??keyFile.keyId,displayName:keyFile.owner.displayName??keyFile.owner.username??'Receiz account',deviceName:null,keyFile:transportKeyFile},{passphrase:transportPhrase});assertOpen();
        const data={...input,accountUid:uid,continuation:typeof continuation==='string'?continuation:JSON.stringify(continuation)};
        const form=file?new FormData():null;if(form){form.set('input',JSON.stringify(data));form.set('image',file!);}
        const headers=new Headers(form?undefined:{'content-type':'application/json'});
        if(input.action==='task'||input.action==='manage-work'&&input.workAction==='send'){
          const launch=await connectClient(BANK_MESSAGING_SCOPES,BANK_MESSAGING_CONSENT);
          assertOpen();
          const grant=clientAccounts.get(launch);
          if(grant?.accountUid!==uid||grant.applicationId!==BANK_APPLICATION_ID)throw Error('TWIN_WORKSPACE_IDENTITY_CHANGED');
          headers.set('authorization','Bearer '+grant.accessToken);
        }
        if(input.action==='connections'&&input.command?.op==='chat-put')headers.set('x-bankeiz-chat-upload','1');
        const response=await fetch('/api/bank/twin-workspace',{method:'POST',credentials:'omit',redirect:'error',signal:watchSignal?AbortSignal.any([lifetime.signal,watchSignal]):lifetime.signal,headers,body:form??JSON.stringify(data)});assertOpen();return watchSignal?response:response.json();
      }});
    })().catch(error=>{twinWorkspacePromise=undefined;throw error;});
  }
  let businessChat:Promise<import('./business-chat').BusinessChat>|undefined;
  async function businessSetup(){
    lifetime.signal.throwIfAborted();
    return businessChat??=(async()=>{
      const [current,[{createBusinessChat},{createBusinessSetupTools},{createBusinessProfileTools},{createBusinessDnsTools}]]=await Promise.all([connectClient(BANK_MESSAGING_SCOPES,BANK_MESSAGING_CONSENT),Promise.all([import('./business-chat'),import('./business-setup'),import('./business-profile-tools'),import('./business-dns-tools')])]);
      const uid=clientAccounts.get(current)?.accountUid;
      if(!uid||uid!==accountUid)throw Error('BUSINESS_SETUP_IDENTITY_CHANGED');
      const assertOpen=()=>{lifetime.signal.throwIfAborted();if(accountUid!==uid)throw Error('BUSINESS_SETUP_IDENTITY_CHANGED');};assertOpen();
      const requestHost=async(path:'/api/bank/business/setup'|'/api/bank/business/dns',details:Record<string,unknown>)=>{
        assertOpen();await prepareTransport();assertOpen();
        const continuation=await unsigned.identity.buildReceizIdContinueRequest({schema:'receiz.device.identity.v1',createdAt:keyFile.issuedAt,updatedAt:keyFile.issuedAt,localUid:keyFile.owner.uid,username:keyFile.owner.username??keyFile.keyId,displayName:keyFile.owner.displayName??keyFile.owner.username??'Receiz account',deviceName:null,keyFile:transportKeyFile},{passphrase:transportPhrase});assertOpen();
        const response=await fetch(path,{method:'POST',credentials:'omit',redirect:'error',headers:{'content-type':'application/json'},signal:lifetime.signal,body:JSON.stringify({...details,accountUid:uid,continuation:typeof continuation==='string'?continuation:JSON.stringify(continuation)})});assertOpen();return await response.json();
      };
      const setup=createBusinessSetupTools({accountUid:uid,assertOpen,invoke:call=>requestHost('/api/bank/business/setup',call)});
      const profiles=createBusinessProfileTools({accountUid:uid,ownerReceizId:binding.artifactOwnerReceizId,assertOpen,profile,verifyOriginal:async file=>unsigned.artifacts.verifyAndOpen(file),publication:()=>openAssetPublicationRuntime(),prepareOriginal:async draft=>{
        assertOpen();const [sealDocument,{prepareConnectedComposerSource}]=await Promise.all([
          (async()=>{const native=await loadBankNoteRuntime(),sealer=await ownedSealer();return native.createBankNativeNoteSealer({enrollment:await sealer.enroll(),resources:sealingResources!});})(),
          import('./business-seal-runtime').then(module=>module.loadBusinessSealRuntime()),
        ]);assertOpen();
        return prepareConnectedComposerSource({draft,ownerReceizId:binding.artifactOwnerReceizId,creatorUsername:publicAccountUsername(presentationUsername??keyFile.owner.username)??undefined,sealDocument,assertCurrent:assertOpen});
      }});
      const dns=async(provider?:string,expectedHostname?:string)=>createBusinessDnsTools({accountUid:uid,expectedHostname,assertOpen,execute:(tool,args)=>setup.execute(tool,args),connection:async hostname=>{
        const names:Record<string,string>={cloudflare:'cloudflare',godaddy:'godaddy',vercel:'vercel',digitalocean:'digitalocean',dnsimple:'dnsimple',porkbun:'porkbun',route53:'route53','aws route 53':'route53','google cloud dns':'google-cloud-dns','google-cloud-dns':'google-cloud-dns','azure dns':'azure-dns','azure-dns':'azure-dns',namecheap:'namecheap'};
        const selected=provider?names[provider.toLowerCase().trim()]:null;if(!selected)return null;
        const result=await requestHost('/api/bank/business/dns',{provider:selected,hostname,action:'connect'});assertOpen();
        if(result.accountUid!==uid||result.hostname!==hostname)throw Error('BUSINESS_DNS_CONNECTION_UNCONFIRMED');
        if(result.status==='manual')return typeof result.reason==='string'&&result.reason.length<=2000?{accountUid:uid,provider:selected,canWrite:false,reason:result.reason,apply:async()=>{throw Error('BUSINESS_DNS_PROVIDER_ACTION_REQUIRED');}}:null;
        if(result.status==='connect'){
          const action=result.action,url=new URL(action?.href);if(!['https://vercel.com','https://connect.vercel.com'].includes(url.origin)||url.username||url.password||url.hash||typeof action.label!=='string')throw Error('BUSINESS_DNS_CONNECTION_UNCONFIRMED');
          const {BusinessDnsConnectionRequired}=await import('./business-dns-tools');throw new BusinessDnsConnectionRequired({label:action.label,href:url.href},hostname);
        }
        if(result.status!=='ready')throw Error('BUSINESS_DNS_CONNECTION_UNCONFIRMED');
        return{accountUid:uid,provider:selected,canWrite:true,apply:async plan=>{const response=await requestHost('/api/bank/business/dns',{provider:selected,hostname:plan.hostname,action:'apply'});assertOpen();if(response.accountUid!==uid||response.hostname!==hostname)throw Error('BUSINESS_DNS_CONNECTION_UNCONFIRMED');return response.result;}};
      }});
      return createBusinessChat({accountUid:uid,assertOpen,organizer,receizTools,twinWorkspace,username:()=>presentationUsername||confirmedUsername||undefined,setup:async()=>setup,profile:async()=>profiles,dns,retainOriginal:async file=>{await holdProof(file);assertOpen();}});
    })().catch(cause=>{businessChat=undefined;throw cause;});
  }
  let moneyWorkspace:Promise<import('./money-workspace').MoneyWorkspace & import('./money-conversation-retention').MoneyConversationRetention & {downloadSource(digest:string):Promise<File>}>|undefined;
  async function moneyTools(){
    lifetime.signal.throwIfAborted();
    return moneyWorkspace??=(async()=>{
      const [api,[{createMoneyWorkspace},{createMoneyLedgerHistory},{heldAccountProofBytes},vault,{createMoneyConversationRetention},historyCache]]=await Promise.all([messaging(),Promise.all([import('./money-workspace'),import('./money-ledger-history'),import('./account-proof'),import('./identity-vault'),import('./money-conversation-retention'),import('./private-history-restore')])]);noteOpen();const uid=api.accountUid;
      const assertOpen=()=>{noteOpen();if(accountUid!==uid)throw Error('MONEY_IDENTITY_CHANGED');};assertOpen();
      const sources=new Map<string,import('./account-proof').VerifiedAccountProof>();let heldSourceJson:string|undefined,heldProof:import('./account-proof').VerifiedAccountProof|null=null;
      const proof=async()=>{
        assertOpen();const state=await loadAccountLedgerState(binding) as {sourceJson?:string}|null;assertOpen();
        if(!heldProof||state?.sourceJson!==heldSourceJson){heldProof=await localLedger.original();heldSourceJson=state?.sourceJson;}
        heldProof??=await accountProof();assertOpen();sources.set(heldProof.sourceDigest,heldProof);return heldProof;
      };
      const history=createMoneyLedgerHistory({accountUid:uid,assertOpen,retained:()=>historyCache.preloadPrivateHistory(openedIdentity,uid),read:cursor=>readPrivateHistory(cursor,false),remember:value=>{historyCache.updatePrivateHistory(openedIdentity,uid,value);}});
      const workspace=createMoneyWorkspace({accountUid:uid,identityDigest:binding.artifactSha256,assertOpen,
        store:{read:()=>vault.loadMoneyWorkspaceState(binding),write:(next,previous)=>vault.saveMoneyWorkspaceState(binding,next,previous)},
        lock:async work=>{assertOpen();if(!navigator.locks)throw Error('MONEY_DEVICE_LOCK_REQUIRED');return navigator.locks.request(`receiz-bank-money-workspace:${binding.artifactSha256}`,{signal:lifetime.signal},work);},
        journal:api.twin.moneyJournal,counter:merchantCounter,messages:async()=>api,history:query=>history.search(query),
      });
      const continuation=createMoneyConversationRetention({accountUid:uid,identityDigest:binding.artifactSha256,assertOpen,
        store:{read:()=>vault.loadMoneyConversationState(binding),write:(next,previous)=>vault.saveMoneyConversationState(binding,next,previous)},
        lock:async work=>{assertOpen();if(!navigator.locks)throw Error('MONEY_DEVICE_LOCK_REQUIRED');return navigator.locks.request(`receiz-bank-money-workspace:${binding.artifactSha256}`,{signal:lifetime.signal},work);},
      });
      return Object.freeze({...workspace,...continuation,async downloadSource(digest:string){assertOpen();if(!/^[a-f0-9]{64}$/.test(digest))throw Error('MONEY_SOURCE_REQUIRED');let source=sources.get(digest);if(!source){const current=await proof();if(current.sourceDigest===digest)source=current;}if(!source)throw Error('MONEY_EXACT_SOURCE_NOT_HELD');return new File([new Uint8Array(heldAccountProofBytes(source))],`account-proof-${digest.slice(0,16)}.json`,{type:'application/json'});}});
    })().catch(cause=>{moneyWorkspace=undefined;throw cause;});
  }
  const prepareReceivingUsername=createReceivingUsernamePreparation({signal:lifetime.signal,confirmed:()=>confirmedUsername,
    connect:async()=>{const current=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT),bound=clientAccounts.get(current);if(!bound||bound.applicationId!==BANK_APPLICATION_ID)throw Error('RECEIVING_USERNAME_IDENTITY_CHANGED');return bound.accountUid;},
    read:()=>continueAccountPresentation(),publish:acceptConfirmedUsername,
  });
  function protectedChartFrame(){return knownWallet?.source==='local-note-head'||knownWallet?.walletScope==='native-full'||!!knownWallet&&isWalletQuoteHeld(knownWallet);}
  let profileEditor:import('./profile-edit').ProfileEditor|undefined,profilePresentation:import('./profile-edit').OwnerProfilePresentation|null=null;
  async function profile(){
    if(profileEditor)return profileEditor;
    const statement='Update the profile of my existing Receiz account with the details I choose. This changes public presentation and does not authorize a payment.';
    const connect=()=>connectClient([...BANK_READ_SCOPES,'profile'],statement);
    const [current,{createProfileEditor,readProfileImageUpdate,ownerProfilePresentation}]=await Promise.all([connect(),import('./profile-edit')]);
    const uid=clientAccounts.get(current)?.accountUid;
    if(!uid||lifetime.signal.aborted)throw Error('PROFILE_ACCOUNT_CLOSED');
    return profileEditor=createProfileEditor({accountUid:uid,current:()=>!lifetime.signal.aborted&&accountUid===uid,
      update:async input=>{const next=await connect();if(clientAccounts.get(next)?.accountUid!==uid)throw Error('PROFILE_ACCOUNT_MISMATCH');return next.profile.update(input);},availability:async username=>{const next=await connect();if(clientAccounts.get(next)?.accountUid!==uid)throw Error('PROFILE_ACCOUNT_MISMATCH');return next.identity.checkUsernameAvailability(username);},
      uploadImage:async(file,kind)=>{const next=await connect();if(clientAccounts.get(next)?.accountUid!==uid)throw Error('PROFILE_ACCOUNT_MISMATCH');const request=clientFetches.get(next);if(!request)throw Error('PROFILE_ACCOUNT_CLOSED');const body=new FormData();body.set('kind',kind);body.set('file',file);const response=await request('/api/profile/me/media',{method:'POST',body,signal:lifetime.signal}),value=await response.json();if(!response.ok||value?.ok!==true)throw Error('PROFILE_IMAGE_UNAVAILABLE');return readProfileImageUpdate(value,uid,kind);},
      publish:async result=>{
        profilePresentation=ownerProfilePresentation(result);
        const view=result.profile as {profile?:{username?:unknown;isPrivate?:boolean}};
        const username=publicAccountUsername(view.profile?.username);if(username)await acceptConfirmedUsername(username,uid);
        if(lifetime.signal.aborted||accountUid!==uid)return;
        dispatchEvent(new Event('bankeiz:profile-updated'));
        void import('./public-profile').then(module=>{if(lifetime.signal.aborted||accountUid!==uid)return;try{if(view.profile?.isPrivate){module.forgetPublicProfilesForAccount(uid);module.forgetPublicProfile(username!);dispatchEvent(new Event('bankeiz:profile-updated'));return;}const next=module.parsePublicProfile({ok:true,profile:result.profile},username!);module.retainPublicProfile(next);dispatchEvent(new Event('bankeiz:profile-updated'));}catch{/* Private profile fields are never retained in public presentation. */}});
      }});
  }
  // Only an optional display extension. The admitted wallet and Note already
  // carry their own endpoints. Never require or invent a newer one to show them.
  function walletDisplayKai():string|undefined {
    try { return String(sdk.receizKaiNow({scope:'local'}).uPulse); }
    catch(error){
      if(error instanceof Error&&error.message==='KAI_RECONNECT_REQUIRED')return undefined;
      throw error;
    }
  }
  async function adoptChartResponse(response:unknown, expectedUserId:string) {
    if(protectedChartFrame())return null;
    const raw=(response as {wallet?:{chartSource?:import('./composite-wallet-history').CompositeWalletSource}}|null)?.wallet?.chartSource;
    if(!raw||raw.userId!==expectedUserId)return null;
    let source;
    try{if(raw.transport?.after){
      if(!knownWallet?.chartSource||raw.transport.after!==knownWallet.chartSource.transport?.cursor)return null;
      source=readCompositeWalletSource(mergeCompositeWalletSources(knownWallet.chartSource,raw),expectedUserId);
    }else source=readCompositeWalletSource(knownWallet?.chartSource?mergeCompositeWalletSources(knownWallet.chartSource,raw):raw,expectedUserId);}catch{return null;}
    if(!source)return null;
    source={...source,transport:{after:source.transport?.after??null,cursor:source.transport?.cursor??null,capturedKaiUPulse:source.transport?.capturedKaiUPulse??source.throughKaiUPulse}};
    const {prepareCompositeWallet}=await import('./prepare-composite-wallet');
    const parsedWallet=parseSharedWallet(response,expectedUserId),wallet=knownWallet?retainWalletPhiSplit(knownWallet.wallet,parsedWallet):parsedWallet,retained=knownWallet?.historyBasis?.kind==='portfolio-model-v129'?knownWallet:undefined;
    const {projectCompositeWalletAt}=await import('./composite-wallet-history');
    const originalPoint=projectCompositeWalletAt(source,source.throughKaiUPulse);
    if(!compositeWalletEndpointMatches(source,wallet,originalPoint))return null;
    const now=walletDisplayKai();
    if(now&&canAdvanceCompositeWalletSource(source)&&/^\d{1,30}$/.test(now)&&BigInt(now)>BigInt(source.throughKaiUPulse)){source={...source,throughKaiUPulse:now};const point=projectCompositeWalletAt(source,now);const projected={...wallet,totalUsdCents:point.totalUsdCents,settlementUsdCents:point.settlementUsdCents,reserveUsdCents:point.reserveUsdCents,balancePhiMicro:point.balancePhiMicro??wallet.balancePhiMicro};Object.assign(wallet,projected,projectUnchangedWalletPhiSplit(wallet,projected));}
    const observation=await prepareCompositeWallet({wallet,observedAt:new Date().toISOString()},source,lifetime.signal,retained);noteOpen();
    if(protectedChartFrame())return null;
    const latest=observation?walletDisplayKai():undefined;
    return observation&&latest ? advanceCompositeWalletObservation(observation,latest) ?? observation : observation;
  }
  async function prepareCompositeChart() {
    if(protectedChartFrame())return null;
    const walletAtStart=knownWallet?.wallet;
    const financialHeadChanged=()=>knownWallet?.wallet!==walletAtStart&&(!knownWallet||!walletAtStart||!sameWalletFinancialState(knownWallet.wallet,walletAtStart));
    const startedRevision=walletRevision,current=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT),bound=clientAccounts.get(current);
    if(!bound||bound.applicationId!==BANK_APPLICATION_ID)return null;
    const cursor=knownWallet?.chartSource?.transport?.cursor,cashUpgrade=knownWallet?.wallet.currentBalanceSource?.cashBasis&&knownWallet.chartSource?.composition!=='cash-plus-originals',after=!cashUpgrade&&validCursor(cursor)?`&after=${encodeURIComponent(cursor)}`:'';
    let response=await current.request(`/api/connect/wallet/me?history=1${after}`,{method:'GET'});noteOpen();
    if(financialHeadChanged())return knownWallet;
    if(walletRevision!==startedRevision||hasLocalWalletHead())return null;
    const returnedSource=(response as {wallet?:{chartSource?:import('./composite-wallet-history').CompositeWalletSource}}|null)?.wallet?.chartSource;
    if(after&&knownWallet?.chartSource&&returnedSource
      &&(returnedSource.composition??'profile-plus-ledger')!==(knownWallet.chartSource.composition??'profile-plus-ledger')){
      // Composition changed, so a suffix cannot reclassify earlier seed rows.
      // Request the complete source once; ordinary unchanged reads retain it.
      response=await current.request('/api/connect/wallet/me?history=1',{method:'GET'});noteOpen();
    }
    if(financialHeadChanged())return knownWallet;
    if(walletRevision!==startedRevision||hasLocalWalletHead())return null;
    const observation=await adoptChartResponse(response,bound.accountUid);
    // Entry may now finish while this display read/worker is pending. A newer
    // ordinary wallet refresh is as decisive as a recorded payment revision.
    if(financialHeadChanged())return knownWallet;
    if(!observation||walletRevision!==startedRevision||protectedChartFrame())return null;
    knownWallet=observation;void persistWalletObservation(observation).catch(()=>{});return observation;
  }
  const hasLocalWalletHead = () => knownWallet?.source === 'local-note-head';
  let walletReading: Promise<ReturnType<typeof parseSharedWallet>> | undefined;
  function readWallet(): Promise<ReturnType<typeof parseSharedWallet>> {
    if (lifetime.signal.aborted) return Promise.reject(new Error('This identity was closed. Reopen your account to continue.'));
    if (hasLocalWalletHead() && knownWallet) return Promise.resolve(knownWallet.wallet);
    if (walletReading) return walletReading;
    const attempt = readAndAdoptWallet();
    walletReading = attempt;
    void attempt.finally(() => { if (walletReading === attempt) walletReading = undefined; }).catch(() => {});
    return attempt;
  }
  async function readAndAdoptWallet() {
    const startedRevision = walletRevision;
    const walletRead: WalletReadRequest = {};
    const current = await connectClient(BANK_READ_SCOPES, BANK_READ_CONSENT, BANK_APPLICATION_ID, walletRead);
    const bound = clientAccounts.get(current), prefetched = walletRead.prefetched;
    delete walletRead.prefetched;
    const response = await (prefetched && prefetched.client === current && prefetched.applicationId === BANK_APPLICATION_ID && prefetched.accountUid === bound?.accountUid
      ? prefetched.response : current.connect.wallet());
    if (lifetime.signal.aborted) throw new Error('This identity was closed. Reopen your account to continue.');
    return adoptConnectedWalletResponse(response,bound?.applicationId === BANK_APPLICATION_ID ? bound.accountUid : '',startedRevision);
  }
  async function adoptConnectedWalletResponse(response:unknown,expectedUserId:string,startedRevision:number,publishBeforeChart=false){
    noteOpen();let wallet = parseSharedWallet(response,expectedUserId);
    // A read that began before a completed local note result cannot overwrite
    // that result when its delayed response finally arrives. A later shared
    // transaction can supersede a read-only projection only with a strictly
    // newer carried coordinate. Prepared local custody always wins.
    const laterSharedCoordinate = () => knownWallet && wallet.userId === knownWallet.wallet.userId && wallet.kaiUpulse && knownWallet.wallet.kaiUpulse
      && /^\d{1,30}$/.test(wallet.kaiUpulse) && /^\d{1,30}$/.test(knownWallet.wallet.kaiUpulse)
      && BigInt(wallet.kaiUpulse) > BigInt(knownWallet.wallet.kaiUpulse);
    const olderSharedCoordinate = () => knownWallet && wallet.userId === knownWallet.wallet.userId && wallet.kaiUpulse && knownWallet.wallet.kaiUpulse
      && /^\d{1,30}$/.test(wallet.kaiUpulse) && /^\d{1,30}$/.test(knownWallet.wallet.kaiUpulse)
      && BigInt(wallet.kaiUpulse) < BigInt(knownWallet.wallet.kaiUpulse);
    if ((hasLocalWalletHead() || olderSharedCoordinate() || startedRevision !== walletRevision && !laterSharedCoordinate()) && knownWallet) return knownWallet.wallet;
    if(knownWallet)wallet=retainWalletPhiSplit(knownWallet.wallet,wallet);
    if(knownWallet&&!keepsWalletCashComposition([knownWallet.wallet.currentBalanceSource,knownWallet.chartSource],wallet.currentBalanceSource)){
      if(!publishBeforeChart&&!laterSharedCoordinate())return knownWallet.wallet;
      // A completed financial result still moves immediately. Retain the older
      // exact calculation only as context. Equal amounts are not evidence that
      // an older capture includes this completed result's new movements.
      wallet={...wallet,currentBalanceSource:knownWallet.wallet.currentBalanceSource?{...knownWallet.wallet.currentBalanceSource,historicalContextOnly:true}:undefined};
    }
    const candidateKai=wallet.currentBalanceSource?walletDisplayKai():undefined;
    const currentCandidate=wallet.currentBalanceSource?currentWalletObservation(wallet,knownWallet,candidateKai):null;
    if(wallet.currentBalanceSource&&knownWallet?.historyBasis?.kind==='current-valuation-v129'&&!currentCandidate&&!publishBeforeChart&&!laterSharedCoordinate())return knownWallet.wallet;
    if (publishBeforeChart && !lifetime.signal.aborted) {
      // The authenticated absolute balance is already admitted. A chart worker
      // enriches its presentation; it must not hold a retained payment open.
      const previous = knownWallet?.source === 'account-genesis' ? {...knownWallet, history: knownWallet.history?.map(point=>({...point,userId:wallet.userId}))} : knownWallet;
      const projectedPulse=(response as {wallet?:{sync?:{profileProjectionKaiPulse?:unknown}}}).wallet?.sync?.profileProjectionKaiPulse;
      const retained=previous&&reconcileCompositeWalletObservation(previous,wallet,
        typeof projectedPulse==='number'&&Number.isSafeInteger(projectedPulse)&&projectedPulse>=0?String(BigInt(projectedPulse)*1000000n)
        :previous.chartSource?.composition==='account-only'&&sameWalletFinancialState(previous.wallet,wallet)?previous.historyBasis?.endKaiUPulse??'': '');
      const published=retained??currentCandidate??{...extendWalletHistory(previous,wallet,new Date().toISOString(),candidateKai??(wallet.currentBalanceSource?undefined:walletDisplayKai())??wallet.kaiUpulse),...(previous?.chartSource?{chartSource:previous.chartSource}:{})};
      knownWallet=published;void persistWalletObservation(published).catch(()=>{});
      if(typeof dispatchEvent==='function')dispatchEvent(new Event('bankeiz:account-observation'));
      setTimeout(()=>{void (async()=>{
        if(lifetime.signal.aborted||knownWallet!==published||hasLocalWalletHead())return;
        const chart=await adoptChartResponse(response,wallet.userId);noteOpen();
        if(knownWallet!==published||hasLocalWalletHead()||protectedChartFrame())return;
        if(chart){knownWallet=chart;void persistWalletObservation(chart).catch(()=>{});if(typeof dispatchEvent==='function')dispatchEvent(new Event('bankeiz:account-observation'));}
        else if(previous?.chartSource&&!retained)await prepareCompositeChart();
      })().catch(()=>{});},0);
      return published.wallet;
    }
    if (!lifetime.signal.aborted) {
      const beforeChart = knownWallet;
      const chart=await adoptChartResponse(response,wallet.userId);noteOpen();
      // Chart preparation may yield while a completed Send adopts a new head.
      // Compare against that current head, never the pre-await observation.
      if((hasLocalWalletHead()||olderSharedCoordinate()||protectedChartFrame()&&knownWallet!==beforeChart||startedRevision!==walletRevision&&!laterSharedCoordinate())&&knownWallet)return knownWallet.wallet;
      const previous = knownWallet?.source === 'account-genesis' ? {...knownWallet, history: knownWallet.history?.map(point=>({...point,userId:wallet.userId}))} : knownWallet;
      const projectedPulse=(response as {wallet?:{sync?:{profileProjectionKaiPulse?:unknown}}}).wallet?.sync?.profileProjectionKaiPulse;
      const retained=previous&&reconcileCompositeWalletObservation(previous,wallet,
        typeof projectedPulse==='number'&&Number.isSafeInteger(projectedPulse)&&projectedPulse>=0?String(BigInt(projectedPulse)*1000000n)
        :previous.chartSource?.composition==='account-only'&&sameWalletFinancialState(previous.wallet,wallet)?previous.historyBasis?.endKaiUPulse??'': '');
      knownWallet = chart ?? retained ?? currentCandidate ?? {...extendWalletHistory(previous, wallet, new Date().toISOString(), candidateKai??(wallet.currentBalanceSource?undefined:walletDisplayKai())??wallet.kaiUpulse),...(previous?.chartSource?{chartSource:previous.chartSource}:{})};
      if(previous?.chartSource&&!chart&&!retained)void prepareCompositeChart().catch(()=>{});
      void persistWalletObservation(knownWallet).catch(()=>{});
    }
    return knownWallet?.chartSource||knownWallet?.historyBasis?.kind==='current-valuation-v129'||startedRevision!==walletRevision?knownWallet?.wallet??wallet:wallet;
  }
  // A display pulse extends the same held source. Persist real changes through
  // the existing writer immediately. Derived points ride the next observation
  // or background transition, without re-encrypting the identity on every tick.
  function advanceDisplay(next:NonNullable<typeof knownWallet>) {
    // A display tick must never cancel an already queued source save.
    if(pendingSave&&pendingSave.observation===knownWallet)pendingSave.observation=next;
    else displayedOnly=next;
    knownWallet=next;
    return next;
  }
  function flushDisplay(){
    const observation=displayedOnly;
    displayedOnly=undefined;
    if(observation&&knownWallet===observation&&!lifetime.signal.aborted)
      void persistWalletObservation(observation).catch(()=>{});
  }
  if(typeof document!=='undefined'&&typeof document.addEventListener==='function'){
    document.addEventListener('visibilitychange',()=>{if(document.hidden)flushDisplay();},{signal:lifetime.signal});
  }
  if(typeof addEventListener==='function')addEventListener('pagehide',flushDisplay,{signal:lifetime.signal});
  async function refreshLocalValuation() {
    const before = knownWallet, basis = before?.historyBasis, startedNoteEpoch = noteOperationEpoch;
    if(before?.chartSource&&basis?.kind==='portfolio-model-v129'&&!activeNoteOperations&&!lifetime.signal.aborted){
      const kai=walletDisplayKai();
      if(!kai||BigInt(kai)/1000000n<=BigInt(basis.endKaiUPulse)/1000000n)return null;
      const next=advanceCompositeWalletObservation(before,kai);
      if(next&&knownWallet===before&&startedNoteEpoch===noteOperationEpoch)return advanceDisplay(next);
      return null;
    }
    if(before?.wallet.currentBalanceSource&&basis?.kind==='current-valuation-v129'&&!activeNoteOperations&&!lifetime.signal.aborted){
      const kai=walletDisplayKai();if(!kai)return null;
      const next=advanceCurrentWalletObservation(before,kai);
      if(next&&knownWallet===before&&startedNoteEpoch===noteOperationEpoch)return advanceDisplay(next);
      return null;
    }
    if (lifetime.signal.aborted || activeNoteOperations || !before || isWalletQuoteHeld(before) || !basis || basis.kind !== undefined || before.walletScope !== 'native-full' || before.wallet.projectionComplete !== true
      || basis.balancePhiMicro !== before.wallet.balancePhiMicro || basis.reserveUsdCents !== before.wallet.reserveUsdCents
      || typeof basis.settlementPhiMicro !== 'string' || !/^\d{1,30}$/.test(basis.endKaiUPulse)) return null;
    // Whole-pulse prices do not change on the intervening one-second checks.
    const kai = walletDisplayKai();
    if (!kai || !/^\d{1,30}$/.test(kai) || BigInt(kai) / 1_000_000n <= BigInt(basis.endKaiUPulse) / 1_000_000n) return null;
    try {
      const { revalueKnownWallet } = await import('./local-wallet-valuation');
      if (lifetime.signal.aborted || activeNoteOperations || startedNoteEpoch !== noteOperationEpoch || knownWallet !== before) return null;
      const next = revalueKnownWallet(before, kai, walletPointTime(kai));
      if (!next || lifetime.signal.aborted || activeNoteOperations || startedNoteEpoch !== noteOperationEpoch || knownWallet !== before) return null;
      knownWallet = next;
      // A quote changes no financial revision. A genuine same-head account read
      // may still replace it with its independently authenticated observation.
      void persistWalletObservation(next).catch(() => {});
      return next;
    } catch { return null; }
  }
  function matchesNoteDisplay(source: ReturnType<typeof parseSharedWallet>, display: NonNullable<typeof knownWallet> | null) {
    const withoutDisplayOperands=(wallet:ReturnType<typeof parseSharedWallet>)=>Object.fromEntries(Object.entries(wallet).filter(([field])=>!['reservePhiMicro','settlementPhiMicro','originalProofReferences','reserveFundingSource','currentBalanceSource','balanceSourceSha256'].includes(field)));
    if (!display || sdk.canonicalizeReceizConstitution(withoutDisplayOperands(source)) === sdk.canonicalizeReceizConstitution(withoutDisplayOperands(display.wallet))) return true;
    const basis = display.historyBasis;
    if (isWalletQuoteHeld(display) || display.walletScope !== 'native-full' || !hasSettledAccountView(display) || !basis || basis.kind !== undefined
      || display.wallet.projectionComplete !== true || display.history?.at(-1)?.valuation !== 'deterministic-v129'
      || basis.balancePhiMicro !== display.wallet.balancePhiMicro || basis.reserveUsdCents !== display.wallet.reserveUsdCents
      || typeof basis.settlementPhiMicro !== 'string' || !/^(0|[1-9]\d{0,39})$/.test(basis.settlementPhiMicro)
      || BigInt(basis.settlementPhiMicro) > BigInt(display.wallet.balancePhiMicro)
      || !display.wallet.kaiUpulse || !/^\d{1,30}$/.test(display.wallet.kaiUpulse)
      || !sameWalletFinancialState(source, display.wallet)) return false;
    // Only the two display quotes can differ beneath this unchanged native
    // source. Funding still uses the exact protected response, never this match.
    const withoutQuotes = (wallet: ReturnType<typeof parseSharedWallet>) => Object.fromEntries(Object.entries(withoutDisplayOperands(wallet)).filter(([field])=>field!=='totalUsdCents'&&field!=='settlementUsdCents'));
    return sdk.canonicalizeReceizConstitution(withoutQuotes(source)) === sdk.canonicalizeReceizConstitution(withoutQuotes(display.wallet));
  }
  let noteRuntime: BankNoteRuntime | undefined;
  let preparedNoteRuntime: import('./offline-notes').BankPreparedNoteRuntime | undefined;
  const noteOpen = () => { if (lifetime.signal.aborted) throw new Error('This identity was closed. Reopen your account to continue.'); };
  async function matchesAccountEmail(email:string,expectedAccountUid?:string):Promise<boolean>{
    noteOpen();const {matchesCheckoutAccountEmail}=await import('./checkout-account-match');noteOpen();
    const matched=await matchesCheckoutAccountEmail({sdk,keyFile,phrase,accountUid:expectedAccountUid??carriedAccountUid??accountUid??knownWallet?.wallet.userId??keyFile.owner.uid,request:heldFetch},email);noteOpen();return matched;
  }
  let localNotes:BankOfflineNotes|undefined;
  let localNoteInventory:ReturnType<typeof createLocalNoteInventory>|undefined;
  let receivedNoteQueue:ReturnType<typeof createLocalNoteDepositQueue>|undefined;
  let receivedNoteQueueUid:string|undefined;
  let receivedNoteDisplay:import('./offline-notes').BankNoteDepositResult[]=[];
  let connectedNotes:ReturnType<typeof createConnectedNoteApplication>|undefined,connectedNotesUid:string|undefined;
  let noteFileSealer:ReturnType<typeof ownedSealer>|undefined;
  const noteImages=createNoteImageExporter({assertOpen:noteOpen,
    inspect:async image=>(await offlineNotes()).inspect(image),
    verify:async image=>(await sdk.verifyReceizArtifact(new File([new Uint8Array(image)],'note.png',{type:'image/png'}))).status==='verified-artifact',
    seal:async input=>{
      noteFileSealer??=ownedSealer().catch(error=>{noteFileSealer=undefined;throw error;});
      const sealed=await(await noteFileSealer).seal(input);noteOpen();return sealed;
    },
  });
  let noteHistory:ReturnType<typeof import('./note-history').createNoteHistoryReader>|undefined,noteHistoryUid:string|undefined;
  async function noteHistoryReader(){
    noteOpen();const uid=receivingUid();
    if(!noteHistory||noteHistoryUid!==uid){
      const {createNoteHistoryReader}=await import('./note-history');noteOpen();
      if(receivingUid()!==uid)throw Error('BANK_NOTE_IDENTITY_CHANGED');
      // A live receipt and the initial history view can share this lazy import.
      // Recheck after it resolves so both keep the same admitted-source reuse.
      if(!noteHistory||noteHistoryUid!==uid){noteHistoryUid=uid;noteHistory=createNoteHistoryReader({accountUid:uid,keyId:binding.keyId,readConnected:()=>loadConnectedNoteState(binding),readReceived:()=>loadReceivedNoteDepositState(binding),restore:ref=>loadOfflineNoteBlob(binding,ref),module:loadBankNoteRuntime});}
    }
    return noteHistory;
  }
  async function readNoteHistory(){const records=await(await noteHistoryReader()).read();noteOpen();return records;}
  function noteHistoryRecorded(){if(typeof dispatchEvent==='function')dispatchEvent(new CustomEvent('bankeiz:note-history-recorded',{detail:{identityDigest:binding.artifactSha256,accountUid:receivingUid()}}));}
  async function connectedContext(){
    await prepareTransport();const current=await connectClient(BANK_NATIVE_SCOPES,BANK_NATIVE_CONSENT);noteOpen();
    return{uid:receivingUid(),identity:transportKeyFile,passphrase:transportPhrase,request:(path:string,options:{method:'GET'|'POST';body?:Record<string,unknown>})=>current.request(path,options),wallet:()=>current.connect.wallet()};
  }
  const noteHandoffWitness=createNoteHandoffWitness(binding.keyId,()=>{
    try{return typeof window==='undefined'?undefined:window.localStorage;}
    catch{return undefined;}
  });
  function localConnectedNotes(){
    const uid=receivingUid();if(connectedNotes&&connectedNotesUid===uid)return connectedNotes;
    connectedNotesUid=uid;
    connectedNotes=createConnectedNoteApplication({uid,keyId:binding.keyId,assertOpen:()=>{noteOpen();if(receivingUid()!==uid)throw Error('BANK_NOTE_IDENTITY_CHANGED');},
      read:()=>loadConnectedNoteState(binding),write:(next,previous)=>saveConnectedNoteState(binding,next,previous),retain:bytes=>saveOfflineNoteBlob(binding,bytes),restore:ref=>loadOfflineNoteBlob(binding,ref),
      handoffWitness:noteHandoffWitness,module:loadBankNoteRuntime,context:connectedContext,sdk,artwork:bankNoteArtwork,sealImage:noteImages.exportImage,
      deliveryImage:async(source,note,noteIdentityBytes,artwork)=>{
        const module=await loadBankNoteRuntime(),{attachConnectedNoteDelivery,assertConnectedNoteDeliveryPreserved}=await import('./note-delivery');
        const bare=await module.exportBankConnectedNoteImage(source,artwork??await bankNoteArtwork(note.amountUsdCents,note.noteId,false,note.rail));noteOpen();
        const prepared=await attachConnectedNoteDelivery({native:module,image:bare,source,noteIdentityBytes});noteOpen();
        const sealed=await noteImages.exportImage(prepared,note.noteId);noteOpen();
        assertConnectedNoteDeliveryPreserved(prepared,sealed);return sealed;
      },
      onFundingVerified:(source,opening,proof)=>{void noteHistoryReader().then(reader=>reader.rememberFunding(source,opening,proof)).catch(()=>{});},
      onIssued:()=>{walletRevision++;if(knownWallet){knownWallet={...knownWallet,historyBasis:undefined,walletScope:undefined,quoteHold:createWalletQuoteHold(knownWallet.wallet)};void persistWalletObservation(knownWallet).catch(()=>{});}noteHistoryRecorded();},
    });return connectedNotes;
  }
  function receivingUid(){return accountUid??carriedAccountUid??knownWallet?.wallet.userId??keyFile.owner.uid;}
  const retryNoteDeposits=paymentRetry(lifetime.signal,()=>synchronizeReceivedNotes());
  function localReceivedNotes(){
    const uid=receivingUid(),context={receiverUserId:uid,receiverKeyId:binding.keyId};
    if(receivedNoteQueue&&receivedNoteQueueUid===uid)return receivedNoteQueue;
    // An empty local genesis may become a native account after first binding.
    // Reopen under that destination; load() still refuses any nonempty foreign
    // checkpoint. Never rewrite or discard a financial row to rebind it.
    receivedNoteQueueUid=uid;
    const assertQueueOpen=()=>{noteOpen();if(receivingUid()!==uid)throw Error('BANK_NOTE_IDENTITY_CHANGED');};
    receivedNoteQueue=createLocalNoteDepositQueue({uid,retry:retryNoteDeposits,keyId:binding.keyId,assertOpen:assertQueueOpen,
      handoffWitness:noteHandoffWitness,read:()=>loadReceivedNoteDepositState(binding),write:(next,previous)=>saveReceivedNoteDepositState(binding,next,previous),
      retain:bytes=>saveOfflineNoteBlob(binding,bytes),restore:ref=>loadOfflineNoteBlob(binding,ref),
      verify:async bytes=>{
        const module=await loadBankNoteRuntime();
        if(!await isConnectedNote(module,bytes))return module.openBankNoteAccountDeposit(bytes,context);
        const held=await openConnectedAccountNote(module,bytes,context);
        return {...held,...(held.funding.recipientKeyIds&&module.createBankConnectedNoteSuccessor?{forwardable:true as const}:{})};
      },
      forward:async(source,request)=>{
        const module=await loadBankNoteRuntime();assertQueueOpen();
        if(!module.createBankConnectedNoteSuccessor)throw Error('BANK_NOTE_FORWARD_UNAVAILABLE');
        return module.createBankConnectedNoteSuccessor({sourceBytes:source,receivingRequestBytes:request,
          identity:keyFile,passphrase:phrase,accountUserId:uid,kai:noteHandoffKai(sdk)});
      },
      verifyForward:async(source,successor)=>{
        const module=await loadBankNoteRuntime();
        const [previous,next]=await Promise.all([openConnectedAccountNote(module,source,context),module.readBankConnectedNoteSource(successor)]);
        assertQueueOpen();
        if(next.kind!=='handover'||next.noteId!==previous.noteId||next.fundingArtifactSha256!==previous.fundingArtifactSha256
          ||next.predecessorSha256s?.at(-1)!==previous.terminalArtifactSha256)throw Error('BANK_NOTE_EXACT_TRANSFER_REQUIRED');
      },
      prepare:async bytes=>{
        const module=await loadBankNoteRuntime();assertQueueOpen();
        const body=await isConnectedNote(module,bytes)?await prepareConnectedAccountNoteClaim({module,bytes,context:await connectedContext(),encode:sdk.receizBase64UrlEncode}):new TextEncoder().encode(JSON.stringify(await module.prepareBankNoteAccountDepositSubmission(bytes,context)));
        assertQueueOpen();return body;
      },
      submit:async(bytes,{recoverFirst,preparedRequestBytes})=>{
        assertQueueOpen();
        const module=await loadBankNoteRuntime();
        if(await isConnectedNote(module,bytes)){
          if(!preparedRequestBytes)throw Error('BANK_NOTE_SOURCE_REQUIRED');
          const credited=await submitConnectedAccountNoteClaim({module,bytes,prepared:preparedRequestBytes,recoverFirst,context:await connectedContext(),decode:sdk.receizBase64UrlDecode,onCreditVerified:(source,proof)=>{void noteHistoryReader().then(reader=>reader.rememberCredit(source,proof)).catch(()=>{});}});assertQueueOpen();return credited;
        }
        const held=await module.openBankNoteAccountDeposit(bytes,context);
        const current=await connectClient(BANK_NATIVE_SCOPES,BANK_NATIVE_CONSENT),path=`/api/connect/offline-notes/redemption?origin=${encodeURIComponent(location.origin)}`;
        assertQueueOpen();
        const recovered=recoverFirst?await current.request(`${path}&noteId=${encodeURIComponent(held.noteId)}`,{method:'GET'})as {found?:boolean}:{found:false};assertQueueOpen();
        let response:unknown=recovered;
        if(recovered.found===false){
          const body=preparedRequestBytes?JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(preparedRequestBytes)):await module.prepareBankNoteAccountDepositSubmission(held.terminalSourceBytes,context);
          response=await current.request(path,{method:'POST',body});
        }
        const credit=await module.verifyBankNoteAccountDepositCredit(response,bytes,context);noteOpen();return credit;
      },
    });return receivedNoteQueue;
  }
  async function paintReceivedNotes(){receivedNoteDisplay=await localReceivedNotes().list({pendingOnly:true});noteOpen();if(typeof dispatchEvent==='function')dispatchEvent(new Event('bankeiz:account-observation'));}
  async function finishSelfDeposits(){const connected=localConnectedNotes();for(const id of await connected.pendingSelfDeposits()){const confirmed=await localReceivedNotes().confirmed(id);noteOpen();if(confirmed)await connected.confirmSelfDeposit(id,confirmed.proofBytes);}}
  async function reconcileReceivedNotesLocked(refresh=false,retryFailed=false){
    const queue=localReceivedNotes(),before=await queue.list({pendingOnly:true});
    if(!before.some(note=>note.status==='received'&&(retryFailed||!note.depositError))){await finishSelfDeposits();return;}
    if(typeof navigator!=='undefined'&&navigator.onLine===false)throw Error('BANK_NOTE_DEPOSIT_RECONCILIATION_REQUIRED');
    // Each exact credit is committed durably before the next submission. A
    // later failure must not leave a confirmed amount in Received Notes or let
    // an older in-flight wallet observation replace the execution boundary.
    try{await queue.reconcile({retryFailed});}
    finally{noteOpen();await finishSelfDeposits();walletRevision++;await paintReceivedNotes();noteHistoryRecorded();}
    if(refresh)await readAndAdoptWallet();
  }
  let syncingNotes:Promise<void>|undefined;
  function synchronizeReceivedNotes(retryFailed=false){
    if(!retryFailed&&syncingNotes)return syncingNotes;
    const pending=withAccountExecutionLock(async()=>{await navigator.locks.request(`receiz-bank-notes:${binding.keyId}`,{signal:lifetime.signal},async()=>{await assertNoOtherPending(false);await reconcileReceivedNotesLocked(true,retryFailed);});}).finally(()=>{
      if(syncingNotes===pending)syncingNotes=undefined;
    });
    syncingNotes=pending;
    return pending;
  }
  let receivedNotesStarted=false;
  function startReceivedNotes(){
    if(receivedNotesStarted)return;receivedNotesStarted=true;
    // Optional retention opens after the admitted account frame. Empty queues
    // load neither the native proof module nor a transport session.
    void paintReceivedNotes().then(()=>{if(receivedNoteDisplay.some(note=>note.status==='received')&&navigator.onLine!==false)return synchronizeReceivedNotes();}).catch(()=>{});
  }
  async function assertNoPendingWalletSend(){noteOpen();if(await hasPendingMarketTrade(await loadMarketTradeState(binding)))throw Error('BANK_EXECUTION_PENDING');if(hasPendingWalletSend(await loadWalletSendState(binding)))throw Error('BANK_EXECUTION_PENDING');noteOpen();}
  async function notePending(){
    const legacy=await localNoteInventory!.pending(),connected=await localConnectedNotes().pending();
    if(legacy&&connected)throw Error('BANK_NOTE_COMPETING_ATTEMPTS');return connected??legacy;
  }
  async function assertNoteCreateState(){if(!await notePending())await assertNoOtherPending();if(!BANK_PREPARED_NOTE_CREDIT_ENABLED&&await localNoteInventory!.preparedPending())throw Error('BANK_NOTE_PREPARED_RECOVERY_REQUIRED');}
  async function noteLock<T>(run:()=>Promise<T>){if(!navigator.locks)throw Error('BANK_EXECUTION_DEVICE_LOCK_REQUIRED');return navigator.locks.request(`receiz-bank-notes:${binding.keyId}`,{signal:lifetime.signal},run);}
  async function offlineNotes():Promise<BankOfflineNotes>{
    noteOpen();if(localNotes)return localNotes;
    // Inspection opens the complete note image, without constructing signing
    // custody or modifying either encrypted financial state family.
    async function preparedReader(uid:string) {
      const module=await loadBankNoteRuntime();
      if(!module.createBankPreparedBrowserRuntime)return null;
      const deny=async()=>{throw Error('BANK_NOTE_EXPLICIT_ACTION_REQUIRED');};
      const passphrase=transportKeyFile.crypto.privateKeyPkcs8B64u?sdk.receizBase64UrlEncode(crypto.getRandomValues(new Uint8Array(32))):transportPhrase;
      const identity=transportKeyFile.crypto.privateKeyPkcs8B64u?await protectIdentityKeyFile(transportKeyFile,passphrase):transportKeyFile;
      return module.createBankPreparedBrowserRuntime({identity,keyId:binding.keyId,uid,localUid:keyFile.owner.uid,passphrase,origin:location.origin,assertOpen:noteOpen,
        read:()=>loadPreparedNoteState(binding),restore:(ref:string)=>loadOfflineNoteBlob(binding,ref),write:deny,retain:deny,fetchImpl:deny,sealDocument:deny,artwork:deny});
    }
    const inspect=async(image:Uint8Array)=>{
      const module=await loadBankNoteRuntime();noteOpen();
      if(await isConnectedNote(module,image)){const note=await readConnectedNote(module,image);noteOpen();return {...note,consumption:'connection-required' as const};}
      if(module.isBankNoteAccountDeposit(image)){const note=await module.readBankNoteAccountDeposit(image);noteOpen();return {rail:note.rail,noteId:note.noteId,amountPhiMicro:note.amountPhiMicro,amountUsdCents:note.amountUsdCents};}
      const readonly=module.createBankOfflineNotesRuntime({keyId:binding.keyId,uid:accountUid??carriedAccountUid??knownWallet?.wallet.userId??keyFile.owner.uid,localUid:keyFile.owner.uid,origin:location.origin,passphrase:phrase,
        request:async()=>{throw Error('BANK_NOTE_EXPLICIT_ACTION_REQUIRED');},fetchImpl:async()=>{throw Error('BANK_NOTE_EXPLICIT_ACTION_REQUIRED');},sealDocument:async()=>{throw Error('BANK_NOTE_EXPLICIT_ACTION_REQUIRED');},
        read:async()=>{throw Error('BANK_NOTE_EXPLICIT_ACTION_REQUIRED');},write:async()=>{throw Error('BANK_NOTE_EXPLICIT_ACTION_REQUIRED');},retain:async()=>{throw Error('BANK_NOTE_EXPLICIT_ACTION_REQUIRED');},restore:(ref:string)=>loadOfflineNoteBlob(binding,ref),assertOpen:noteOpen,artwork:bankNoteArtwork});
      const inspected=await readonly.inspectNote(image);
      if(bankAndroidWalletHardware()&&await (await preparedReader(receivingUid()))?.holdsAndroidReceivingCustody(image))
        return {...inspected,nativeHandoff:true as const};
      return inspected;
    };
    const inventory=createLocalNoteInventory({keyId:binding.keyId,uid:()=>accountUid??knownWallet?.wallet.userId??null,readLegacy:()=>atNoteStage('saved-notes',()=>loadOfflineNoteState(binding)),readPrepared:()=>atNoteStage('prepared-notes',()=>loadPreparedNoteState(binding)),restore:ref=>atNoteStage('note-image',()=>loadOfflineNoteBlob(binding,ref)),inspect,assertOpen:noteOpen});
    localNoteInventory=inventory;
    const action=async<T,>(operation:()=>Promise<T>):Promise<T>=>{noteOpen();activeNoteOperations++;noteOperationEpoch++;try{return await operation();}finally{activeNoteOperations--;}};
    const ownedHandoffResult=async(bytes:Uint8Array)=>{
      const held=await(await loadBankNoteRuntime()).readBankConnectedNoteSource(bytes);noteOpen();
      return {status:'forwarded' as const,noteId:held.noteId,rail:held.rail,amountUsdCents:held.amountUsdCents,
        amountPhiMicro:held.amountPhiMicro,...(held.fundingParts?{fundingParts:held.fundingParts}:{}),proofBytes:held.terminalSourceBytes};
    };
    const reviewCreation=(amount:string,recipientUserId?:string,connectedOpen=false)=>action(()=>withAccountExecutionLock(async()=>{
      await assertNoteCreateState();const pending=await notePending();
      if(pending){if(pending.amountUsdCents!==amount||pending.recipientUserId!==recipientUserId)throw Error('BANK_NOTE_EXACT_RESUME_REQUIRED');return{...pending,rail:pending.rail??'reserve'};}
      if(navigator.onLine===false)throw Error('BANK_NOTE_OFFLINE_CREATION_REQUIRES_CONNECTION');
      if(!BANK_CONNECTED_NOTE_ISSUANCE_ENABLED)throw Error('BANK_NOTE_SERVICE_UNAVAILABLE');
      await connectedContext();
      return noteLock(async()=>{
        const reviewed=await localConnectedNotes().review(amount,recipientUserId);
        if(!recipientUserId&&!connectedOpen&&reviewed.rail==='composite')throw Error('BANK_NOTE_OPEN_REQUIRES_SINGLE_RAIL');
        return reviewed;
      });
    }));
    const createConnected=(amount:string,rail?:BankNoteRail,recipientUserId?:string,artwork?:Blob)=>noteLock(async()=>{
      await assertNoteCreateState();
      const notes=localConnectedNotes();
      const result=await (artwork?notes.create(amount,rail,recipientUserId,artwork):notes.create(amount,rail,recipientUserId));
      return {...result,consumption:'connection-required' as const};
    });
    localNotes={addressedCreationByDefault:true,
      ...(BANK_CONNECTED_NOTE_ISSUANCE_ENABLED?{openConnected:{
        review:amount=>reviewCreation(amount,undefined,true),
        create:(amount,rail)=>action(()=>withAccountExecutionLock(async()=>{
          if(navigator.onLine===false)throw Error('BANK_NOTE_OFFLINE_CREATION_REQUIRES_CONNECTION');
          await assertNoteCreateState();
          if(await inventory.pending())throw Error('BANK_NOTE_EXACT_RESUME_REQUIRED');
          await connectedContext();
          return createConnected(amount,rail);
        })),
      }}:{}),
      ...(bankAndroidWalletHardware()?{
        nativeReceivingRequest:()=>action(async()=>{
          const execution=await openNotesExecution();
          if(!execution.nativeReceivingRequest)throw Error('BANK_ANDROID_WALLET_HARDWARE_UNAVAILABLE');
          return execution.nativeReceivingRequest();
        }),
        acceptNativeNote:(image:Uint8Array)=>action(async()=>{
          const execution=await openNotesExecution();
          if(!execution.acceptNativeNote)throw Error('BANK_ANDROID_WALLET_HARDWARE_UNAVAILABLE');
          return execution.acceptNativeNote(image);
        }),
      }:{}),exportImage:noteImages.exportImage,exportNote:id=>action(()=>withAccountExecutionLock(()=>noteLock(async()=>{
      if(await localConnectedNotes().hasNote(id))return localConnectedNotes().exportNote(id);
      const note=(await inventory.savedNotes()).find(note=>note.noteId===id);if(!note)throw Error('BANK_NOTE_SOURCE_REQUIRED');
      return{...note,image:await noteImages.exportImage(note.image,id)};
    }))),savedNotes:async()=>[...await inventory.savedNotes(),...(await localConnectedNotes().savedNotes()).map(note=>({...note,consumption:'connection-required' as const}))],pending:notePending,inspect,exportReceivedNote:id=>localReceivedNotes().exportOriginalImage(id),receivedNotes:()=>localReceivedNotes().list(),
      forwardReceivedNote:(noteId,request,expectedRecipient)=>action(()=>withAccountExecutionLock(()=>noteLock(async()=>{
        if(expectedRecipient&&(await(await loadBankNoteRuntime()).verifyBankNoteAccountReceivingRequest(request)).receiverUserId!==expectedRecipient)
          throw Error('BANK_NOTE_RECIPIENT_MISMATCH');
        const result=await localReceivedNotes().forward(noteId,request);await paintReceivedNotes();return result;
      }))),
      forwardOwnedNote:(noteId,request)=>action(()=>withAccountExecutionLock(()=>noteLock(async()=>
        ownedHandoffResult(await localConnectedNotes().transferSource(noteId,request))))),
      recoverNoteHandoff:(noteId,owned,proof)=>action(()=>withAccountExecutionLock(()=>noteLock(async()=>{
        let source=proof;
        if(proof?.[0]===137){
          const {openConnectedNoteDelivery}=await import('./note-delivery'),module=await loadBankNoteRuntime();
          source=(await openConnectedNoteDelivery({native:module,bytes:proof})).source.terminalSourceBytes;
        }
        if(owned)return ownedHandoffResult(await localConnectedNotes().recoverTransferSource(noteId,source));
        const result=await localReceivedNotes().recoverHandoff(noteId,source);await paintReceivedNotes();return result;
      }))),
      receivedNoteHandoffSource:noteId=>localReceivedNotes().retainedSource(noteId),
      reconcileReceivedNotes:async(retryFailed=false)=>{await synchronizeReceivedNotes(retryFailed);return localReceivedNotes().list();},
      validateDeposit:async image=>{
        const module=await loadBankNoteRuntime(),uid=receivingUid();noteOpen();
        if(await isConnectedNote(module,image)){
          const {openConnectedNoteDelivery,prepareConnectedNoteDelivery}=await import('./note-delivery'),delivery=await openConnectedNoteDelivery({native:module,bytes:image});noteOpen();
          if(delivery.noteIdentity){if(noteHandoffWitness.read(delivery.source.terminalArtifactSha256))throw Error('BANK_NOTE_HANDOFF_PROOF_REQUIRED');if(delivery.source.funding.recipientUserId&&delivery.source.funding.recipientUserId!==uid)throw Error('BANK_NOTE_RECIPIENT_MISMATCH');if(receivingUid()!==uid)throw Error('BANK_NOTE_IDENTITY_CHANGED');return;}
          if(delivery.source.kind==='funding'){
            const retained=await localReceivedNotes().retainedSource(delivery.source.noteId);noteOpen();
            if(retained){await prepareConnectedNoteDelivery({native:module,delivery,identity:keyFile,accountUserId:uid,kai:null,retainedSource:retained});noteOpen();if(receivingUid()!==uid)throw Error('BANK_NOTE_IDENTITY_CHANGED');return;}
          }
        }
        await validateNativeNoteDeposit({image,module,context:{receiverUserId:uid,receiverKeyId:binding.keyId},connected:localConnectedNotes(),savedNotes:()=>inventory.savedNotes(),inspectLegacy:inspect,
          holdsLegacyReceivingCustody:source=>holdsLegacyNoteReceivingCustody({image:source,uid,keyId:binding.keyId,read:()=>loadOfflineNoteState(binding),inspectCommitment:async bytes=>(await import('./note-proof-portability')).inspectLegacyReceivingCommitment(bytes)}),
          holdsReceivingCustody:async source=>{
            if(!BANK_PREPARED_NOTE_CREDIT_ENABLED)return false;
            return await (await preparedReader(uid))?.holdsReceivingCustody(source) ?? false;
          },
        });
        noteOpen();if(receivingUid()!==uid)throw Error('BANK_NOTE_IDENTITY_CHANGED');
      },
      recoverDeposit:async image=>{
        const module=await loadBankNoteRuntime();noteOpen();
        if(await isConnectedNote(module,image)||module.isBankNoteAccountDeposit(image)){
          const connected=await isConnectedNote(module,image),row=connected?await readConnectedNote(module,image):await inspect(image);
          return withAccountExecutionLock(()=>noteLock(async()=>{
            await assertNoOtherPending(false);
            return recoverConnectedNoteDeposit({noteId:row.noteId,funding:connected&&'kind'in row&&row.kind==='funding',connected:localConnectedNotes(),received:localReceivedNotes(),reconcile:()=>reconcileReceivedNotesLocked(true,true)});
          }));
        }
        const row=await inspect(image),saved=await loadOfflineNoteState(binding) as {schema?:string;deposits?:Record<string,unknown>}|null;noteOpen();
        // The existing runtime reopens its original intent and GET recovery.
        // No saved attempt means Check must not create a new redemption.
        if(saved?.schema!=='receiz.bank.offline-notes-device.v1'||!saved.deposits?.[row.noteId])return null;
        return(await openNotesExecution()).deposit(image);
      },
      review:reviewCreation,
      prepareResources:count=>action(()=>withAccountExecutionLock(async()=>{await assertNoPendingWalletSend();return(await openNotesExecution()).prepareResources!(count);})),
      create:(amount,rail,recipientUserId,artwork)=>action(()=>withAccountExecutionLock(async()=>{
        if(artwork&&!recipientUserId)throw Error('BANK_NOTE_ARTWORK_RECIPIENT_REQUIRED');
        await assertNoteCreateState();
        const connected=await localConnectedNotes().pending();let legacy=await inventory.pending();
        if(!connected&&recipientUserId&&BANK_CONNECTED_NOTE_ISSUANCE_ENABLED&&legacy&&navigator.onLine!==false){
          // A pre-upgrade registration attempt has no allocation while it is
          // still preparing. Retire it through the existing local cancellation
          // checks before selecting connected creation. Funded, unknown and
          // issuing attempts retain their original recovery path.
          await noteLock(async()=>{const held=await loadOfflineNoteState(binding) as {create?:{phase?:string}}|null;if(held?.create?.phase==='preparing')await cancelUnsentNotesLocked();});
          legacy=await inventory.pending();
        }
        if(connected||recipientUserId&&!legacy){
          if(!connected&&navigator.onLine===false)throw Error('BANK_NOTE_OFFLINE_CREATION_REQUIRES_CONNECTION');
          if(!connected&&!BANK_CONNECTED_NOTE_ISSUANCE_ENABLED)throw Error('BANK_NOTE_SERVICE_UNAVAILABLE');
          if(!connected)await connectedContext();
          return createConnected(amount,rail,recipientUserId,artwork);
        }
        if(recipientUserId)throw Error('BANK_NOTE_RECIPIENT_BINDING_UNAVAILABLE');
        if(rail==='composite')throw Error('BANK_NOTE_OPEN_REQUIRES_SINGLE_RAIL');
        if(!legacy&&navigator.onLine===false&&!BANK_PREPARED_NOTE_CREDIT_ENABLED)throw Error('BANK_NOTE_OFFLINE_CREATION_REQUIRES_CONNECTION');
        try{return await(await openNotesExecution()).create(amount,rail??legacy?.rail);}
        catch(cause){await cancelRejectedNotePreparation(cause);throw cause;}
      })),
      cancelUnfunded:()=>action(()=>withAccountExecutionLock(async()=>{if(await localConnectedNotes().pending())return noteLock(()=>localConnectedNotes().cancelUnfunded());if(await inventory.preparedPending())throw Error('BANK_NOTE_PREPARED_RECOVERY_REQUIRED');return(await openNotesExecution()).cancelUnfunded();})),
      receivingRequest:()=>action(async()=>{
        // First native binding is necessary routing discovery, using the same
        // admitted account access. Known destinations require no request.
        if(receivingUid().startsWith('receiz_device_'))await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT);
        const module=await loadBankNoteRuntime();noteOpen();return module.createBankNoteAccountReceivingRequest({identity:keyFile,passphrase:phrase,accountUserId:receivingUid()});
      }),
      transfer:(id,request)=>action(async()=>await localConnectedNotes().hasNote(id)?withAccountExecutionLock(()=>noteLock(()=>localConnectedNotes().transfer(id,request))):(await openNotesExecution()).transfer(id,request)),
      deposit:image=>action(async()=>{
        const module=await loadBankNoteRuntime();noteOpen();
        if(!await isConnectedNote(module,image)&&!module.isBankNoteAccountDeposit(image))return(await openNotesExecution()).deposit(image);
        const result=await withAccountExecutionLock(()=>navigator.locks.request(`receiz-bank-notes:${binding.keyId}`,{signal:lifetime.signal},async()=>{
          let original=image,originalImage:Uint8Array|undefined;
          if(await isConnectedNote(module,image)){
            const {openConnectedNoteDelivery,prepareConnectedNoteDelivery}=await import('./note-delivery'),delivery=await openConnectedNoteDelivery({native:module,bytes:image}),held=delivery.source;noteOpen();
            if(receivingUid().startsWith('receiz_device_'))await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT);
            if(held.kind==='funding'&&held.funding.recipientUserId&&held.funding.recipientUserId!==receivingUid())throw Error('BANK_NOTE_RECIPIENT_MISMATCH');
            const queue=localReceivedNotes(),confirmed=await queue.confirmed(held.noteId);if(confirmed)return confirmed;
            original=held.terminalSourceBytes;originalImage=delivery.originalImage;
            if(held.kind==='funding'){
              if(noteHandoffWitness.read(held.terminalArtifactSha256))throw Error('BANK_NOTE_HANDOFF_PROOF_REQUIRED');
              const retained=await queue.retainedSource(held.noteId),self=await localConnectedNotes().recoverSelfDeposit(held.noteId);noteOpen();
              if(self||retained)original=await prepareConnectedNoteDelivery({native:module,delivery,identity:keyFile,passphrase:phrase,accountUserId:receivingUid(),kai:null,retainedSource:self?.sourceBytes??retained!});
              else if(await localConnectedNotes().holdsFundingSource(held.noteId,held.terminalSourceBytes)){
                const request=await module.createBankNoteAccountReceivingRequest({identity:keyFile,passphrase:phrase,accountUserId:receivingUid()});
                original=(await localConnectedNotes().prepareSelfDeposit(held.noteId,request)).sourceBytes;
              }else original=await prepareConnectedNoteDelivery({native:module,delivery,identity:keyFile,passphrase:phrase,accountUserId:receivingUid(),kai:noteHandoffKai(sdk)});
              noteOpen();
            }
          }
          const received=await localReceivedNotes().receive(original,originalImage);
          if(received.status==='confirmed')throw Error('BANK_NOTE_ALREADY_DEPOSITED');
          await paintReceivedNotes();return received;
        }));
        if(navigator.onLine!==false)void synchronizeReceivedNotes().catch(()=>{});
        return result;
      }),
    };
    return localNotes;
  }
  // Called only under execution → Notes locks. The pinned runtime owns the
  // cancellation: preparing is local; funding requires its durable host
  // tombstone. Issuing, prepared custody and unreadable state are never cleared.
  async function cancelUnsentNotesLocked():Promise<void>{
    const pending=await(await offlineNotes()).pending();
    if(!pending?.canCancel)return;
    noteOpen();activeNoteOperations++;noteOperationEpoch++;
    try{
      if(await localConnectedNotes().pending()){await localConnectedNotes().cancelUnfunded();noteOpen();return;}
      const state=await loadOfflineNoteState(binding) as {create?:{phase?:string}}|null;
      if(state?.create?.phase!=='preparing')await atNoteStage('identity-transport',prepareTransport);
      const module=await loadBankNoteRuntime();noteOpen();
      const forbidden=async()=>{throw Error('BANK_NOTE_CANCELLATION_ONLY');};
      const cancellation=module.createBankOfflineNotesRuntime({keyId:binding.keyId,uid:accountUid??carriedAccountUid??knownWallet?.wallet.userId??keyFile.owner.uid,localUid:keyFile.owner.uid,origin:location.origin,passphrase:transportPhrase,
        request:async(path:string,options:{method:'GET'|'POST';body?:Record<string,unknown>})=>{noteOpen();const current=await connectClient(BANK_NATIVE_SCOPES,BANK_NATIVE_CONSENT);const result=await current.request(path,options);noteOpen();return result;},
        fetchImpl:forbidden,sealDocument:forbidden,retain:forbidden,restore:(ref:string)=>loadOfflineNoteBlob(binding,ref),read:()=>loadOfflineNoteState(binding),write:(next:unknown,previous:unknown)=>saveOfflineNoteState(binding,next,previous),assertOpen:noteOpen,artwork:bankNoteArtwork});
      await cancellation.cancelUnfunded();noteOpen();
    }finally{activeNoteOperations--;}
  }
  // The execution lock is still held after Create releases its Note lock.
  // Only a known registration refusal and an independently reopened preparing
  // phase permit local cancellation. Unknown funding and stronger custody stay
  // retained; cleanup failure must never replace the original diagnostic.
  async function cancelRejectedNotePreparation(cause:unknown):Promise<void>{
    if(!(cause instanceof Error)||!/^(?:OFFLINE_NOTE_CUSTODY_UNSUPPORTED:)?OFFLINE_NOTE_CUSTODY_(?:ATTESTATION_NOT_PROVIDED|ATTESTATION_FORMAT_UNSUPPORTED|ATTESTATION_CHAIN_REQUIRED|BACKUP_CAPABLE|BACKUP_ELIGIBLE|BACKUP_STATE|BACKED_UP|COUNTER_UNAVAILABLE)$/.test(cause.message))return;
    try{
      await navigator.locks.request(`receiz-bank-notes:${binding.keyId}`,{signal:lifetime.signal},async()=>{
        noteOpen();
        const state=await loadOfflineNoteState(binding) as {create?:{phase?:string}}|null;
        if(state?.create?.phase==='preparing')await cancelUnsentNotesLocked();
      });
    }catch{/* Keep the exact pending source and original registration error. */}
  }
  const cancelUnsentNotes=async():Promise<void>=>{await withAccountExecutionLock(async()=>{await navigator.locks.request(`receiz-bank-notes:${binding.keyId}`,{signal:lifetime.signal},cancelUnsentNotesLocked);});};
  async function openNotesExecution(): Promise<BankOfflineNotes> {
    noteOpen(); await atNoteStage('identity-transport',prepareTransport); noteOpen();
    accountUid ??= knownWallet?.wallet.userId ?? null;
    if (!accountUid) await connectClient(BANK_READ_SCOPES, BANK_READ_CONSENT);
    const nativeNoteHardware={
      available:()=>bankAndroidWalletHardware()!==null,
      sign:async(challenge:{slotDigest:string;payload:string})=>{
        noteOpen();
        const hardware=bankAndroidWalletHardware();
        if(!hardware)throw Error('BANK_ANDROID_WALLET_HARDWARE_UNAVAILABLE');
        return hardware.sign(challenge);
      },
      enroll:async(purpose:'holding'|'reserve')=>{
        const hardware=bankAndroidWalletHardware();
        if(!hardware)throw Error('BANK_ANDROID_WALLET_HARDWARE_UNAVAILABLE');
        const uid=receivingUid(),origin=location.origin;
        const enrollment=await (await import('@receiz/sdk/offline')).createReceizIndexedDbSealStore('receiz-bank-canonical-device-signer').load();
        if(!enrollment)throw Error('BANK_NOTE_DEVICE_REQUIRED');
        const recordSignerPublicKey=enrollment.cert.subjectPublicKeyRawB64u;
        const [module,client]=await Promise.all([loadBankNoteRuntime(),connectClient(BANK_NATIVE_SCOPES,BANK_NATIVE_CONSENT)]);
        const platform=purpose==='reserve'?'android-note-reserve':'android-note';
        const url='/api/connect/offline-notes/custody/attestation?platform='+platform+'&origin='+encodeURIComponent(origin);
        const request=(method:'GET'|'POST',body?:Record<string,unknown>)=>{
          noteOpen();
          if(clientAccounts.get(client)?.accountUid!==uid)throw Error('BANK_NOTE_IDENTITY_CHANGED');
          return client.request(url,{method,...(body?{body}:{})});
        };
        const begun=await request('GET') as {ok?:boolean;origin?:string;ticket?:string;challengeB64u?:string};
        if(!begun?.ok||begun.origin!==origin||typeof begun.ticket!=='string'||typeof begun.challengeB64u!=='string')
          throw Error('BANK_NOTE_DEVICE_REQUIRED');
        const {ticket,challengeB64u}=begun;
        const scope={applicationId:BANK_APPLICATION_ID,userId:uid,recordSignerPublicKey,origin,challengeB64u,purpose:purpose==='reserve'?'note-reserve' as const:'note' as const,index:0};
        const receive=await hardware.enroll(await module.digestReceizAndroidWalletEnrollmentSlot({...scope,role:'receive'}));
        const spend=await hardware.enroll(await module.digestReceizAndroidWalletEnrollmentSlot({...scope,role:'spend'}));
        const result=await request('POST',{ticket,challengeB64u,recordSignerPublicKey,response:{receive,spend:[spend]}}) as {ok?:boolean;enrollment?:unknown};
        noteOpen();
        if(!result?.ok||!result.enrollment)throw Error('BANK_NOTE_DEVICE_REQUIRED');
        return result.enrollment;
      },
    };
    if (!noteRuntime) {
      const module = await loadBankNoteRuntime(); await atNoteStage('device-signer',ownedSealer);
      const { createReceizIndexedDbSealStore } = await import('@receiz/sdk/offline');
      const enrollment = await createReceizIndexedDbSealStore('receiz-bank-canonical-device-signer').load();
      if (!enrollment || !sealingResources) throw new Error('Your device sealing key is unavailable.');
      const sealDocument = await module.createBankNativeNoteSealer({ enrollment, resources: sealingResources });
      const request = async (path: string, options: { method: 'GET' | 'POST'; body?: Record<string, unknown> }) => { noteOpen(); const current = await connectClient(BANK_NATIVE_SCOPES, BANK_NATIVE_CONSENT); const response = await current.request(path, options); noteOpen(); return response; };
      noteRuntime = module.createBankOfflineNotesRuntime({ keyId: binding.keyId, uid: accountUid!, localUid: keyFile.owner.uid, origin: location.origin, passphrase: transportPhrase, request, android:nativeNoteHardware, fetchImpl: createBankNoteAttestationFetch({ origin: location.origin, request, signal: lifetime.signal }), sealDocument, read: () => loadOfflineNoteState(binding), retain: (bytes: Uint8Array) => saveOfflineNoteBlob(binding, bytes), restore: (digest: string) => loadOfflineNoteBlob(binding, digest), write: (next: unknown, previous: unknown) => saveOfflineNoteState(binding, next, previous), assertOpen: noteOpen, artwork: bankNoteArtwork });
    }
    if (!preparedNoteRuntime) {
      const module = await loadBankNoteRuntime();
      if (typeof module.createBankPreparedBrowserRuntime === 'function') preparedNoteRuntime = module.createBankPreparedBrowserRuntime({
        keyId:binding.keyId,uid:accountUid!,localUid:keyFile.owner.uid,identity:transportKeyFile,passphrase:transportPhrase,origin:location.origin,
        android:{sign:nativeNoteHardware.sign,enroll:()=>nativeNoteHardware.enroll('holding')},
        fetchImpl:createBankNoteAttestationFetch({origin:location.origin,request:async(path:string,options:{method:'GET'|'POST';body?:Record<string,unknown>})=>{noteOpen();const current=await connectClient(BANK_NATIVE_SCOPES,BANK_NATIVE_CONSENT);return current.request(path,options);},signal:lifetime.signal}),
        sealDocument:await module.createBankNativeNoteSealer({enrollment:await (await import('@receiz/sdk/offline')).createReceizIndexedDbSealStore('receiz-bank-canonical-device-signer').load(),resources:sealingResources}),
        read:()=>loadPreparedNoteState(binding),retain:(source:Uint8Array)=>saveOfflineNoteBlob(binding,source),restore:(ref:string)=>loadOfflineNoteBlob(binding,ref),assertOpen:noteOpen,artwork:bankNoteArtwork,
        write:async(next:unknown,previous:unknown,proof?:unknown)=>{
          const observation=proof?await readLocalAccountCheckpoint(proof as ReceizKeyFile,transportKeyFile,accountUid!,knownWallet,new Date().toISOString()):undefined;
          noteOpen();await savePreparedNoteState(binding,next,previous,observation);noteOpen();
          if(observation){knownWallet=observation;walletRevision++;}
        },
      });
    }
    const held = noteRuntime!;
    const lock = async <T,>(operation: () => Promise<T>) => {
      if (!navigator.locks) throw new Error('This browser cannot safely retain Offline Notes. Use a current browser with device custody support.');
      return navigator.locks.request(`receiz-bank-notes:${binding.keyId}`, { signal: lifetime.signal }, async () => {
        noteOpen(); activeNoteOperations++; noteOperationEpoch++;
        // A quote may not replace a captured native-operation baseline. The
        // epoch also discards a quote begun before this operation, even if its
        // async module load finishes after the operation has already ended.
        try { return await operation(); }
        finally { activeNoteOperations--; }
      });
    };
    const prepared = preparedNoteRuntime;
    const local = () => {
      if (!BANK_PREPARED_NOTE_CREDIT_ENABLED || !prepared) throw Error('BANK_LOCAL_CREDIT_QUALIFICATION_REQUIRED');
      return prepared;
    };
    return {
      ...(prepared&&bankAndroidWalletHardware()?{
        nativeReceivingRequest:()=>lock(()=>prepared.androidReceivingRequest()),
        acceptNativeNote:(image:Uint8Array)=>lock(()=>prepared.acceptAndroidNote(image)),
      }:{}),
      prepareResources:count=>lock(async()=>{await assertNoPendingWalletSend();return local().prepareResources(count);}),
      savedNotes: async () => [...await held.savedNotes(), ...(prepared ? await prepared.savedNotes() : [])],
      pending: async () => await prepared?.pending() ?? held.pending(),
      create: (amount, rail = 'reserve') => lock(async () => {
        // Recheck after asynchronous setup, while holding the existing device
        // operation lock. A competing tab may have retained an attempt meanwhile.
        await assertNoteCreateState();
        if (BANK_PREPARED_NOTE_CREDIT_ENABLED && prepared) {
          const pending=await prepared.pending();
          if(pending||await prepared.hasPreparedFunding(rail)){
            // Refill only the resource this explicitly reviewed action needs.
            // Existing ready capacity is discovered locally by the native runtime.
            if(!pending)await prepared.prepareResources({notes:1,receivers:0});
            return prepared.createNote(amount,transportKeyFile,rail);
          }
        }
        const pending = await held.pending();
        const displayBaseline = knownWallet;
        let sourceMatchesDisplay = !displayBaseline;
        let source: unknown = transportKeyFile;
        if (!pending) {
          const current = await connectClient(BANK_NATIVE_SCOPES, BANK_NATIVE_CONSENT), response = await current.connect.wallet() as { ok?: boolean; wallet?: Record<string, unknown> };
          const sourceWallet = parseSharedWallet(response, accountUid!);
          sourceMatchesDisplay = matchesNoteDisplay(sourceWallet, displayBaseline);
          const prior = transportKeyFile.portableState?.snapshot as Record<string, unknown> | undefined;
          source = await sdk.appendReceizIdentityPortableState({ keyFile: transportKeyFile, passphrase: transportPhrase, schema: 'receiz.account.state.v3', snapshot: { ...prior, schema: 'receiz.account.state.v3', account: { ...(prior?.account as Record<string, unknown> | undefined), userId: accountUid! }, wallet: { ...(prior?.wallet as Record<string, unknown> | undefined), routeSummary: response.wallet } } });
        }
        const result = await held.createNote(amount, source, rail); noteOpen();
        // Issuance has already verified and retained its financial sources.
        // Reverify its signed account successor for display without making a
        // second online request a condition of saving the completed note.
        try {
          // A resumed attempt uses its original retained account source. It
          // cannot replace a later observation, even with a new display time.
          if (pending || !sourceMatchesDisplay || knownWallet !== displayBaseline) throw Error('BANK_NOTE_ACCOUNT_BASELINE_CHANGED');
          const observation = await readNoteAccountObservation(result.successorAccountProof as ReceizKeyFile, transportKeyFile, accountUid!); noteOpen();
          if (knownWallet !== displayBaseline) throw Error('BANK_NOTE_ACCOUNT_BASELINE_CHANGED');
          // The verified successor survives a cold restart without a live
          // reading. Only an observed later coordinate can extend its display.
          const current=walletDisplayKai(),carried=observation.wallet.kaiUpulse;
          const kai=current&&(!carried||BigInt(current)>BigInt(carried))?current:carried;
          if(kai&&BigInt(kai)<=BigInt(Number.MAX_SAFE_INTEGER))observation.observedAt=walletPointTime(kai);
          const history=knownWallet?.history??[];
          observation.observedAt=successorChartTime(history,observation.wallet.userId,observation.observedAt);
          observation.history=appendWalletPoint(history,observation.wallet,observation.observedAt,kai);
          // The successor is a real observation, but a new financial movement
          // needs its own complete replay before extending chart coverage.
          knownWallet = observation; walletRevision++;
          await persistWalletObservation(observation); noteOpen();
          return result;
        } catch {
          noteOpen();
          const stale = knownWallet;
          if (stale && displayBaseline && (stale === displayBaseline || sameWalletFinancialState(stale.wallet, displayBaseline.wallet)) && (stale.historyBasis || stale.walletScope || !isWalletQuoteHeld(stale))) {
            // The saved note may have spent these holdings. Keep the observed
            // amounts/source, but stop quoting its old units until a complete
            // current source reopens. A genuinely newer financial state stays.
            knownWallet = { ...stale, historyBasis: undefined, walletScope: undefined, quoteHold: createWalletQuoteHold(stale.wallet) };
            await persistWalletObservation(knownWallet).catch(() => {}); noteOpen();
          }
          return { ...result, accountUpdateWarning: 'Your note is saved. Refresh your account to update its displayed balance.' };
        }
      }),
      cancelUnfunded: () => lock(() => held.cancelUnfunded()),
      receivingRequest: () => lock(async () => {
        if (!BANK_PREPARED_NOTE_CREDIT_ENABLED || !prepared) return held.receivingRequest();
        try {return await prepared.receivingRequest();}
        catch(cause){if(!(cause instanceof Error)||cause.message!=='BANK_NOTE_PREPARED_RECEIVER_REQUIRED')throw cause;}
        // A fresh receiver is an explicit user preparation action. Already held
        // capacity above never depends on refilling unrelated note resources.
        await assertNoPendingWalletSend();await prepared.prepareResources({notes:2,receivers:1});return prepared.receivingRequest();
      }),
      transfer: (noteId, request) => lock(async () => {
        if(prepared&&(BANK_PREPARED_NOTE_CREDIT_ENABLED||bankAndroidWalletHardware())
          &&(await prepared.savedNotes()).some(note=>note.noteId===noteId))return prepared.transferNote(noteId,request);
        return held.transferNote(noteId,request);
      }),
      inspect: image => held.inspectNote(image),
      deposit: image => lock(async () => {
        if (BANK_PREPARED_NOTE_CREDIT_ENABLED && prepared && await prepared.holdsReceivingCustody(image)) return prepared.depositNote(image,transportKeyFile);
        const androidHolder=bankAndroidWalletHardware()&&prepared ? await prepared.androidRedemptionCustody(image) : undefined;
        const result = await held.depositNote(image,androidHolder??undefined); noteOpen(); void readWallet().catch(() => {}); return result; }),
    };
  }
  let qualificationReader:ReturnType<typeof import('../qualification/source').createQualificationProgressReader>|undefined;
  async function originalsQualification(){
    noteOpen();const uid=receivingUid();
    if(!qualificationReader){
      const {createQualificationProgressReader}=await import('../qualification/source');noteOpen();
      qualificationReader=createQualificationProgressReader(uid,async()=>{
        const current=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT);noteOpen();
        if(clientAccounts.get(current)?.accountUid!==uid)throw Error('QUALIFICATION_ACCOUNT_MISMATCH');
        return current.request(`/api/connect/originals-qualification?applicationId=${BANK_APPLICATION_ID}`,{method:'GET'});
      },()=>!lifetime.signal.aborted&&receivingUid()===uid);
    }
    return qualificationReader.read();
  }
  async function readCurrencyHistory(cursor?:string){
    const current=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT);
    const data=await current.request(privateHistoryPath(cursor)+'&currencyActivity=1') as {currencyActions?:unknown};
    if(!Array.isArray(data?.currencyActions))throw Error('PRIVATE_HISTORY_PAGE_INVALID');
    return parsePrivateHistoryPage(data,accountUid!);
  }
  async function readPrivateHistory(cursor?: string,proof: 'poll'|'retry'|false='retry') {
    const path = privateHistoryPath(cursor), current = await connectClient(BANK_READ_SCOPES, BANK_READ_CONSENT);
    const page=parsePrivateHistoryPage(await current.request(path), accountUid!);
    if(!cursor&&proof&&!ledgerProofPending){
      // This owner already holds the authenticated page bytes. Compare the
      // entire page and the selected wallet, including same-ID enrichment.
      // An unavailable optional statement is retried on explicit refresh,
      // reconnect or changed evidence, never by polling an identical page.
      const digest=knownWallet?.wallet.balanceSourceSha256;
      const previous=ledgerProofBasis;
      if(!previous||previous.source!==page.sourceJson||previous.revision!==walletRevision||
         previous.digest!==digest||previous.failed&&proof==='retry'){
        const basis={source:page.sourceJson,revision:walletRevision,digest,failed:false};
        ledgerProofBasis=basis;
        ledgerProofPending=accountProof().then(()=>{}).catch(()=>{basis.failed=true;}).finally(()=>{ledgerProofPending=undefined;});
      }
    }
    return page;
  }
  let ledgerProofBasis:{source:string;revision:number;digest?:string|null;failed:boolean}|null=null,ledgerProofPending:Promise<void>|undefined;
  async function beginCardDeposit(amount: string, approved: boolean, paymentReference?:string, checkoutContext?:import('./wallet-send').CheckoutContext) {
    if (!approved) throw new Error('Approve this card deposit before continuing.');
    const exact = parseDepositDollars(amount);
    let previous: ReturnType<typeof readCardOperation>;
    if(paymentReference){
      if(!/^[a-f0-9-]{36}$/i.test(paymentReference))throw Error('BANK_WALLET_FUNDING_REFERENCE_INVALID');
      const {current,operations}=await loadCardOperationSet(binding);
      const parsed=operations.map(readCardOperation);
      previous=current ? parsed[0] : null;
      const retained=parsed.find(value=>value?.operationId===paymentReference);
      if(retained){if(retained.amountUsdCents!==exact.amountUsdCents||retained.applicationId!==BANK_APPLICATION_ID)throw Error('BANK_WALLET_FUNDING_MISMATCH');if(retained.stage==='ready')return retained.checkout!;throw Error('Your saved checkout is still being confirmed. Keep this device and check again.');}
    } else previous = readCardOperation(await loadCardOperation(binding));
    if (previous?.stage === 'creating') throw new Error(`Your previous checkout’s result is unknown. Keep its reference and resolve it before starting another: ${previous.operationId}`);
    const current = await connectClient(BANK_CARD_SCOPES, BANK_CARD_CONSENT);
    const returnUrl = checkoutContext?(checkoutContext.booking?(await import('./paid-booking')).buildPaidBookingReturn(checkoutContext,location.origin):buildCheckoutReturn(checkoutContext,location.origin)):`${location.origin}/?cardReturn=1${paymentReference?'&sendReturn=1':''}&session_id={CHECKOUT_SESSION_ID}`;
    const operation = { schema: 'receiz.bank.card-operation.v1', applicationId: BANK_APPLICATION_ID, stage: 'creating', operationId: paymentReference??crypto.randomUUID(), amountUsdCents: exact.amountUsdCents };
    await saveCardOperation(binding, operation, true, previous?.operationId, Boolean(previous));
    // A known checkout is retained for explicit resumption; a new reviewed amount
    // is a distinct user intent. A timeout or malformed reply retains this attempt. Never create another
    // checkout merely because the response was not delivered.
    const fundingRequest:Parameters<typeof current.connect.checkout>[0]&{accountFunding:true;cardFields:true}={ accountFunding:true,cardFields:true,amountUsd: exact.amountUsd, currency: 'usd', uiMode: 'embedded', returnUrl, successUrl: returnUrl, referenceId: operation.operationId, description: 'Bankeiz Reserve deposit' };
    const checkout = parseCardCheckout(await current.connect.checkout(fundingRequest), exact.amountUsdCents);
    await saveCardOperation(binding, { ...operation, stage: 'ready', checkout }, false, operation.operationId); return checkout;
  }
  async function pendingCardDeposit() {
    const operation = readCardOperation(await loadCardOperation(binding));
    if (!operation) return null;
    if (operation.stage === 'creating') throw new Error(`Receiz may have opened your previous card checkout. Do not create another until its result is resolved. Deposit reference: ${operation.operationId}`);
    return operation.checkout!;
  }
  async function pendingCardDeposits() {
    const operations = (await loadCardOperations(binding)).map(readCardOperation).filter(value => value !== null);
    // An unresolved current request blocks new creation, but cannot hide older
    // known checkout sessions that remain safe to inspect or explicitly resume.
    return operations.filter(value => value.stage === 'ready').map(value => value.checkout!);
  }
  async function checkCardDeposit(checkout: CardCheckout, beforeCredit?:()=>Promise<void>, cancel=false) {
    const operation = (await loadCardOperations(binding)).map(readCardOperation).find(value => value?.checkout?.sessionId === checkout.sessionId && value.checkout.amountUsdCents === checkout.amountUsdCents);
    if (!operation?.checkout) throw new Error('Open your actual unfinished deposit before checking it.');
    const current = await connectClient(BANK_CARD_SCOPES, BANK_CARD_CONSENT, operation.applicationId);
    const status = cancel?await cancelCardCheckout(current,checkout,accountUid!):parseCardDepositStatus(await current.connect.checkoutSession({ sessionId: checkout.sessionId }), checkout.sessionId, checkout.amountUsdCents, accountUid!);
    if(status.status==='credited'&&beforeCredit)await beforeCredit();
    // A generic deposit-return screen cannot discard the paid session before
    // the saved Send approval has retained its credit and continued payment.
    const send=['credited','expired','unpaid'].includes(status.status)?await loadWalletSendState(binding) as import('./wallet-send').WalletSendState|null:null;
    const matchingSend=send?.current.status==='funding'&&send.current.funding?.amountUsdCents===checkout.amountUsdCents&&(send.current.funding?.checkout?.sessionId===checkout.sessionId||send.current.body.clientNonce===operation.operationId);
    let retainedForSend=matchingSend&&(!beforeCredit||send.current.funding?.stage!=='credited');
    if(cancel&&matchingSend&&['expired','unpaid'].includes(status.status)){
      const api=await walletSend();
      try{await api.cancelFunding(send.current.body.clientNonce);}catch(error){if((await api.retainedResult(send.current.body.clientNonce))?.outcome.status!=='not-sent')throw error;}
      retainedForSend=false;
    }
    if (['credited', 'expired', 'unpaid'].includes(status.status)&&!retainedForSend) await saveCardOperation(binding, null, false, operation.operationId);
    return status;
  }
  async function projectOwnedSource(exact:Uint8Array,filename:string,verified?:import('@receiz/sdk').ReceizOpenedArtifact,retained=false){
    const file=new File([new Uint8Array(exact)],filename),opened=verified??await(await import('./proof-capture')).openCanonicalProofFile(file);
    let payload:unknown;try{payload=JSON.parse(new TextDecoder().decode(opened.verifiedPayload.bytes));}catch{/* Ordinary non-JSON original. */}
    if((payload as {schema?:unknown})?.schema==='receiz.bank.native-asset-holding.v1'){
      const {readRetainedHolding,openNativeAssetHoldingFile}=await import('./native-asset-holding');
      return (await (retained?readRetainedHolding:openNativeAssetHoldingFile)(file,binding)).deposit;
    }
    return projectHeldDeposit(opened,exact,filename,binding.artifactOwnerReceizId);
  }
  async function holdProof(file: File) {
    if (lifetime.signal.aborted) throw new Error('Open your identity before depositing a proof.');
    if (!file.size || file.size > 32 * 1024 * 1024) throw new Error('Choose an original proof up to 32 MB.');
    const exact = new Uint8Array(await file.arrayBuffer()),deposit=await projectOwnedSource(exact,file.name);
    if (lifetime.signal.aborted) throw new Error('The identity was closed before deposit.');
    await saveDepositSource(binding, exact, file.name, deposit.digest);heldSourceView.invalidate();return deposit;
  }
  let receivedProofPromise:Promise<import('./received-proof').ReceivedProof>|undefined;
  const receivedProof=()=>receivedProofPromise??=import('./received-proof').then(({createReceivedProof})=>createReceivedProof({
    owner:binding.artifactOwnerReceizId,assertOpen:()=>lifetime.signal.throwIfAborted(),
    open:file=>unsigned.artifacts.verifyAndOpen(file),
    claim:async source=>{const current=await connectClient([...BANK_READ_SCOPES,'receiz:record','receiz:seal'],'Receive the exact bearer original I review into this Receiz identity. This appends its native ownership claim and retains the complete proof; it does not authorize a payment or credit cash.');lifetime.signal.throwIfAborted();return current.ownership.claimBearerAsset(source);},
    retain:async(sources,opened)=>{const owned=sources.find(source=>source.kind==='owned-source');if(!owned)throw Error('PROOF_RECEIVE_SUCCESSOR_REQUIRED');await projectOwnedSource(owned.bytes,owned.filename,opened);lifetime.signal.throwIfAborted();await retainProofBatch(binding,sources);heldSourceView.invalidate();},
    store:{read:()=>loadReceivedProofState(binding),write:(next,previous)=>saveReceivedProofState(binding,next,previous)},
    lock:async run=>{if(!navigator.locks)throw Error('PROOF_RECEIVE_DEVICE_LOCK_REQUIRED');return navigator.locks.request(`receiz-bank-received-proof:${binding.artifactSha256}`,{signal:lifetime.signal},run);},
  })).catch(cause=>{receivedProofPromise=undefined;throw cause;});
  type Refresh='all'|'currencies';
  let nativeHoldingsReadAt=-Infinity,currencyReadAt=-Infinity,readingMode:Refresh|undefined,nativeHoldingsRefresh:Promise<void>|undefined,queued:Refresh|undefined;
  let projectedEvent:Event|undefined;
  let holdingsRevision=0;
  async function refreshNativeHoldings(mode:Refresh){
    const current=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT);if(lifetime.signal.aborted)return;
    const body=mode==='currencies'?{connectedCurrenciesOnly:true,knownCurrencyHeads:
      (heldSourceView.known()??[]).flatMap(({nativeAsset:a})=>a?.custody==='connected-wallet'&&a.walletHead?[a.walletHead]:[]).slice(0,1000)
    }:{connectedCurrencies:true};
    const wire=await current.request(`/api/connect/bank/assets/portfolio?applicationId=${BANK_APPLICATION_ID}`,{method:'POST',body}) as {schema?:unknown;sources?:unknown;incomplete?:unknown};
    const incomplete=mode==='currencies'&&wire?.incomplete===true;
    if(!wire||Object.keys(wire).sort().join('|')!==(incomplete?'incomplete|schema|sources':'schema|sources')||wire.schema!=='receiz.bank.native-asset-portfolio.v1'||!Array.isArray(wire.sources)||wire.sources.length>1000)throw Error('BANK_ASSET_PORTFOLIO_INVALID');
    if(!wire.sources.length){
      if(incomplete)throw Error('BANK_CURRENCY_DELIVERY_INCOMPLETE');
      return;
    }
    const verified:HeldDeposit[]=[];let bytesTotal=0;
    // This identity's held reader has already admitted these exact certificates.
    // A claimed digest alone never establishes equality with the delivery.
    const admitted=new Set((heldSourceView.known()??[]).filter(source=>source.nativeAsset).map(source=>source.digest));
    const {openNativeAssetHolding,selectNativeAssetHoldings}=await import('./native-asset-holding');
    for(const value of wire.sources){const p=value as {filename:string;mimeType:string;artifactSha256:string;exactBytesB64u:string};
      if(!p||Object.keys(p).sort().join('|')!=='artifactSha256|exactBytesB64u|filename|mimeType'||p.filename!=='native-asset-holding.receizbundle'||p.mimeType!=='application/vnd.receiz.bundle+json'||typeof p.exactBytesB64u!=='string'||p.exactBytesB64u.length>32*1024*1024)throw Error('BANK_ASSET_PORTFOLIO_INVALID');
      const exact=sdk.receizBase64UrlDecode(p.exactBytesB64u);bytesTotal+=exact.length;if(bytesTotal>32*1024*1024)throw Error('BANK_ASSET_PORTFOLIO_CAPACITY');
      if(admitted.has(p.artifactSha256)){
        if(await sdk.sha256ReceizBytes(exact)!==p.artifactSha256)throw Error('BANK_ASSET_PORTFOLIO_INVALID');
        continue;
      }
      const held=await openNativeAssetHolding(exact,p.filename,binding);
      if(held.deposit.digest!==p.artifactSha256)throw Error('BANK_ASSET_PORTFOLIO_INVALID');
      verified.push(held.deposit);admitted.add(held.deposit.digest);
    }
    if(lifetime.signal.aborted)return;
    const knownConnected=new Map((heldSourceView.known()??[]).filter(source=>source.nativeAsset?.custody==='connected-wallet')
      .map(source=>[source.nativeAsset!.assetId,source]));
    const incoming=verified.filter(source=>{
      const asset=source.nativeAsset;
      if(asset?.custody!=='connected-wallet')return true;
      const position=knownConnected.get(asset.assetId);
      return !position||position.executionDigest!==source.executionDigest
        ||position.nativeAsset!.quantityMicro!==asset.quantityMicro||position.nativeAsset!.status!==asset.status;
    });
    if(!incoming.length&&!incomplete)return;
    // Use the vault's bounded digest lookup. Never decrypt or hash unrelated
    // originals to check a portfolio delivery.
    let changed=false;
    for(let offset=0;offset<incoming.length;offset+=8){
      if(lifetime.signal.aborted)return;
      const batch=incoming.slice(offset,offset+8);
      const prior=await loadDepositSources(binding,{digests:batch.map(source=>source.digest)});
      const known=new Set<string>();
      for(const source of prior)known.add(await sdk.sha256ReceizBytes(source.bytes));
      for(const source of batch){
        if(lifetime.signal.aborted)return;
        if(known.has(source.digest))continue;
        await saveDepositSource(binding,source.bytes,source.filename,source.digest);
        changed=true;
      }
    }
    if(changed&&!lifetime.signal.aborted){
      holdingsRevision++;
      const event=new Event('bankeiz:asset-sources');
      if(heldSourceView.advance(held=>selectNativeAssetHoldings([...held,...incoming])))projectedEvent=event;
      try{dispatchEvent(event);}finally{projectedEvent=undefined;}
    }
    if(incomplete)throw Error('BANK_CURRENCY_DELIVERY_INCOMPLETE');
  }
  function scheduleNativeHoldingsRefresh(force=false,mode:Refresh='all'){
    if(lifetime.signal.aborted)return;
    const recent=performance.now()-(mode==='currencies'?currencyReadAt:nativeHoldingsReadAt)<15000;
    if(nativeHoldingsRefresh){
      if((force||mode!==readingMode&&!recent)&&queued!=='all')queued=mode;
      return nativeHoldingsRefresh;
    }
    if(!force&&recent)return;
    const run=async()=>{
      let next:Refresh|undefined=mode;
      try{
        while(next&&!lifetime.signal.aborted){
          queued=undefined;readingMode=next;
          try{
            await refreshNativeHoldings(next);
            if(next==='currencies')currencyReadAt=performance.now();
            if(next==='all')nativeHoldingsReadAt=performance.now();
          }catch(error){if(!queued)throw error;}
          next=queued;
        }
      }finally{nativeHoldingsRefresh=undefined;readingMode=undefined;}
    };
    nativeHoldingsRefresh=run();
    void nativeHoldingsRefresh.catch(()=>{});
    return nativeHoldingsRefresh;
  }
  async function refreshHeldCurrencyPositions(){
    noteOpen();
    // The combined asset endpoint may return only unrelated assets when
    // connected delivery fails. Use the existing incomplete-aware reader.
    await scheduleNativeHoldingsRefresh(false,'currencies');
    noteOpen();
  }
  function watchCurrencyDelivery(owner:string,changed:()=>void){
    return observeCurrencyDelivery({
      lifetime:lifetime.signal,
      async open(signal){
        const current=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT);
        signal.throwIfAborted();noteOpen();
        const send=clientFetches.get(current),account=clientAccounts.get(current);
        if(!send||account?.accountUid!==owner||account.applicationId!==BANK_APPLICATION_ID)throw Error('CURRENCY_READER_MISMATCH');
        return send('/api/connect/bank/assets/portfolio?applicationId='+BANK_APPLICATION_ID,{
          method:'POST',headers:{accept:'text/event-stream','content-type':'application/json'},
          body:JSON.stringify({observeCurrencies:true}),signal,cache:'no-store',
        });
      },
      async reconcile(){
        const before=holdingsRevision;
        try{await scheduleNativeHoldingsRefresh(true,'currencies');}
        finally{if(!lifetime.signal.aborted&&holdingsRevision!==before)changed();}
      },
      fallback:refreshHeldCurrencyPositions,
    });
  }
  const heldSourceView=createHeldSourceView<HeldDeposit>({assertOpen:noteOpen,read:async()=>{
    const sources = await loadDepositSources(binding,{requireComplete:true,originalsOnly:true}), result: HeldDeposit[] = [];
    for (const source of sources) {
      if (source.role === 'account-coordination' || source.role === 'account-genesis') continue;
      // A failed successor cannot replace the settled display with a partial
      // inventory. The held-view reader retains that frame and retries later.
      result.push(await projectOwnedSource(source.bytes,source.filename,undefined,true));
    }
    return (await import('./native-asset-holding')).selectNativeAssetHoldings(result);
  }});
  if(typeof addEventListener==='function')addEventListener('bankeiz:asset-sources',event=>{if(event!==projectedEvent)heldSourceView.invalidate();},{signal:lifetime.signal});
  async function listDeposits(){scheduleNativeHoldingsRefresh();return heldSourceView.read();}
  async function startAssetIntake(input: AssetIntake, attachment?: File) {
    if (lifetime.signal.aborted) throw new Error('Open your identity before depositing an asset.');
    const asset = validateAssetIntake(input);
    if (attachment && attachment.size > 8 * 1024 * 1024) throw new Error('Use a photo or document up to 8 MB.');
    const evidence = attachment ? { filename: attachment.name, mimeType: attachment.type, bytesB64u: sdk.receizBase64UrlEncode(new Uint8Array(await attachment.arrayBuffer())) } : null;
    const requestId = crypto.randomUUID();
    const sealer = await ownedSealer();
    const sealed = await sealer.sealPreparedReplay(async ({kai}) => {
      noteOpen();
      const payload = { schema: 'receiz.bank.asset-intake-request.v1', requestId, asset, evidence, delivery: asset.category === 'physical' ? physicalDeliveryInstructions(requestId) : null, custody: 'awaiting-receipt', createsSpendableValue: false, kai };
      return { bytes: new TextEncoder().encode(JSON.stringify(payload)), filename: 'asset-deposit.json', mimeType: 'application/json' };
    });
    return holdProof(new File([new Uint8Array(sealed.artifactBytes)], sealed.filename, { type: sealed.mimeType }));
  }
  async function nativeReadiness(approveNativeAccess = false) {
    let current: ReceizClient;
    try { current = await connectClient(approveNativeAccess ? BANK_NATIVE_SCOPES : BANK_READ_SCOPES, approveNativeAccess ? BANK_NATIVE_CONSENT : BANK_READ_CONSENT); }
    catch (error) { throw new BankConnectionError('account-access', error); }
    const missingScopes = BANK_NATIVE_SCOPES.filter(scope => !grantedScopes.includes(scope));
    // Report actual permission introspection before attempting native runtime
    // qualification. This is an access check, never an operational success.
    if (missingScopes.length) return { status: 'permissions-needed' as const, missingScopes, unavailableOperations: [], readyToTransact: false as const };
    try { return summarizeNativeBankReadiness(await current.runtime.qualifyV124({ applicationId: BANK_APPLICATION_ID, operations: BANK_NATIVE_OPERATIONS })); }
    catch (error) { throw new BankConnectionError('native-services', error); }
  }
  async function assetDocumentSealer(){
    const nativeRuntime=loadBankNoteRuntime();await ownedSealer();
    const {createReceizIndexedDbSealStore}=await import('@receiz/sdk/offline'),native=await nativeRuntime;
    const enrollment=await createReceizIndexedDbSealStore('receiz-bank-canonical-device-signer').load();
    if(!enrollment||!sealingResources)throw Error('Your device sealing key is unavailable.');
    return native.createBankNativeNoteSealer({enrollment,resources:sealingResources});
  }
  async function openAssetPublicationRuntime(artwork?:Blob,preparedSealer?:Promise<Awaited<ReturnType<typeof assetDocumentSealer>>>,localFirst=false){
    // Signing uses the already-held account route. Preparing a receiving
    // address can connect/read presentation; it belongs only to delivery.
    const heldUsername=localFirst?publicAccountUsername(presentationUsername??keyFile.owner.username):null;
    const [adoption,{createAssetPublicationFetch},username]=await Promise.all([import('./asset-publication-adoption'),import('./asset-publication-runtime'),heldUsername?Promise.resolve(heldUsername):prepareReceivingUsername()]);
    const connectPublication=()=>connectClient([...BANK_READ_SCOPES,'profile','receiz:record','receiz:seal'],'Seal the original I choose and publish its exact verified source, media and full text on my public profile and in Market. This does not authorize a payment or asset funding.');
    const expectedUid=accountUid??knownWallet?.wallet.userId;
    const connected=localFirst&&expectedUid?null:await connectPublication(),account=connected?clientAccounts.get(connected):null;
    const uid=account?.accountUid??expectedUid;
    if(!uid||connected&&(!account||account.applicationId!==BANK_APPLICATION_ID||!clientFetches.get(connected)))throw Error('BANK_ASSET_PUBLICATION_ACCOUNT_CHANGED');
    const assertCurrent=()=>{lifetime.signal.throwIfAborted();if((accountUid??knownWallet?.wallet.userId)!==uid||presentationUsername&&presentationUsername!==username)throw Error('BANK_ASSET_PUBLICATION_ACCOUNT_CHANGED');};
    const publication=await(await import('./asset-publication-runtime')).loadAssetPublicationRuntime();
    let signer=preparedSealer;
    const sealDocument:Parameters<import('./offline-notes').BankNoteRuntimeFactory>[0]['sealDocument']=async args=>(await(signer??=assetDocumentSealer()))(args);
    const privateCustody=(await import('./composer-original-custody')).composerOriginalCustody(binding,assertCurrent);
    return publication.createConnectedAssetPublicationRuntime({identity:new Uint8Array(bytes),passphrase:phrase,account:{uid,username},sealDocument,...privateCustody,assertCurrent,onLocalAdmission:(admission,context)=>{assertCurrent();retainCalendarOriginal(uid,admission.original);adoption.retainAssetPublicationAdmission(admission,{identityDigest:binding.artifactSha256,accountUid:uid,isCurrent:()=>!lifetime.signal.aborted&&(accountUid??knownWallet?.wallet.userId)===uid&&(!presentationUsername||presentationUsername===username),artwork:admission.artwork??artwork});return recordAssetSignatureAdmission(admission,context);},fetchImpl:createAssetPublicationFetch({applicationId:BANK_APPLICATION_ID,username,profileIdentity:uid,assertCurrent,request:async(path,init)=>{const current=await connectPublication(),currentAccount=clientAccounts.get(current),currentRequest=clientFetches.get(current);assertCurrent();if(currentAccount?.accountUid!==uid||!currentRequest)throw Error('BANK_ASSET_PUBLICATION_ACCOUNT_CHANGED');const held=await loadDeviceIdentity();if(!held||await sdk.sha256ReceizBytes(held.bytes)!==binding.artifactSha256)throw Error('BANK_ASSET_PUBLICATION_ACCOUNT_CHANGED');return currentRequest(path,init);}})});
  }
  // One publisher retains its canonically admitted head for this open ID.
  // Rebuilding it on each Create discarded reusable custody and recovery work.
  let composedPublisher:{key:string;runtime:ReturnType<typeof openAssetPublicationRuntime>}|undefined;
  const openComposedPublisher=(signer?:ReturnType<typeof assetDocumentSealer>,localFirst=false)=>{
    const scopeKey=()=>JSON.stringify([accountUid??knownWallet?.wallet.userId,presentationUsername??keyFile.owner.username]),key=scopeKey();
    if(composedPublisher?.key===key)return composedPublisher.runtime;
    const entry={key,runtime:openAssetPublicationRuntime(undefined,signer,localFirst)};
    entry.runtime=entry.runtime.then(runtime=>{entry.key=scopeKey();return runtime;}).catch(error=>{if(composedPublisher===entry)composedPublisher=undefined;throw error;});composedPublisher=entry;return entry.runtime;
  };
  // The existing private transfer bound belongs to execution, beneath public
  // Source delivery. Waiting jobs keep only their already-admitted Source.
  const privateOriginalDeliveries=new Set<Promise<void>>();
  async function runPrivateOriginalDelivery(run:()=>Promise<void>){
    while(privateOriginalDeliveries.size>=2){await Promise.race([...privateOriginalDeliveries].map(job=>job.catch(()=>{})));noteOpen();}
    noteOpen();const job=run();privateOriginalDeliveries.add(job);
    try{await job;}finally{privateOriginalDeliveries.delete(job);}
  }
  async function createAsset(input: AssetDefinition | null, draft?: AssetMomentDraft, localOnly=false, composed?:AssetComposerDraft,onProgress?:(progress:import('./asset-publication').AssetCreationProgress)=>void,sourceDigest?:string): Promise<HeldDeposit> {
    lifetime.signal.throwIfAborted();
    const definition = input ? validateAssetDefinition(input) : null;
    const linked = definition?.linkedProofDigest ? (await listDeposits()).find(source => source.kind === 'proof' && source.digest === definition.linkedProofDigest) : null;
    if (definition?.linkedProofDigest && !linked) throw new Error('The selected original proof is no longer held by this ID.');
    const moment=draft?await(await import('./asset-moment')).prepareAssetMoment(draft):null;
    lifetime.signal.throwIfAborted();
    let intent:unknown=definition?{definition,linkedSource:linked?{digest:linked.digest,filename:linked.filename,exactArtifactB64u:sdk.receizBase64UrlEncode(linked.bytes)}:null,...(moment?{moment}:{})}:undefined;
    const {createAssetPublication}=await import('./asset-publication'),{loadAssetPublicationState,saveAssetPublicationState}=await import('./identity-vault');
    const adoption=await import('./asset-publication-adoption');let publicationDigest:string|undefined;
    let attemptSealer:ReturnType<typeof ownedSealer>|undefined;
    const openAttemptSealer=()=>attemptSealer??=ownedSealer();
    let heldDeposit:HeldDeposit|undefined,restoredComposer=false;
    let documentSealer:ReturnType<typeof assetDocumentSealer>|undefined;
    const openDocumentSealer=()=>documentSealer??=assetDocumentSealer();
    let preparation:Promise<{native:import('./asset-publication-runtime').AssetPublicationRuntimeModule;sealDocument:Awaited<ReturnType<typeof assetDocumentSealer>>}>|undefined;
    const openPreparation=()=>preparation??=Promise.all([(awaitImportPublication()),openDocumentSealer()]).then(([native,sealDocument])=>({native,sealDocument}));
    let publicationModule:Promise<import('./asset-publication-runtime').AssetPublicationRuntimeModule>|undefined;
    const awaitImportPublication=()=>publicationModule??=import('./asset-publication-runtime').then(module=>module.loadAssetPublicationRuntime());
    let publicationRuntime:ReturnType<typeof openAssetPublicationRuntime>|undefined;
    let privateOriginalDelivery:Promise<void>|undefined;
    let admittedComposerSource:Awaited<ReturnType<import('./asset-publication-runtime').AssetPublicationRuntimeModule['admitConnectedComposerSource']>>|undefined;
    let artwork=composed?.files.find(file=>file.role==='cover')?.file??(composed?.kind==='image'?composed.files.find(file=>file.role==='primary')?.file:undefined);
    const openPublicationRuntime=()=>publicationRuntime??=(composed||restoredComposer?openComposedPublisher(composed?openDocumentSealer():undefined):openAssetPublicationRuntime(artwork));
    if(composed){
      if(!definition||definition.linkedProofDigest)throw Error('BANK_ASSET_COMPOSER_DEFINITION_INVALID');
      const {validateComposerAssetDraft,readComposerCapacity}=await import('./asset-composer');
      const selected=validateComposerAssetDraft({...composed,title:definition.name,description:definition.description,definition},readComposerCapacity());
      onProgress?.({stage:'preparing'});
      const native=await awaitImportPublication();
      // Stream and retain the selected bytes while the existing local signer opens.
      const signer=openDocumentSealer();void signer.catch(()=>{});
      const {prepareCreatedAssetPrimary}=await import('./created-asset-file');
      const sealedDraft=await prepareCreatedAssetPrimary({draft:selected,profileIdentity:accountUid??knownWallet?.wallet.userId,assertCurrent:noteOpen,seal:async source=>{onProgress?.({stage:'sealing'});return(await ownedSealer()).seal(source);}});
      artwork=sealedDraft.files.find(file=>file.role==='cover')?.file??(sealedDraft.kind==='image'?sealedDraft.files.find(file=>file.role==='primary')?.file:undefined);
      intent={composer:await native.prepareConnectedComposerContent({draft:sealedDraft,ownerReceizId:binding.artifactOwnerReceizId,creatorUsername:publicAccountUsername(presentationUsername??keyFile.owner.username)??undefined,writeProtectedBlock:(await import('./composer-original-custody')).composerOriginalCustody(binding,noteOpen).writeProtectedBlock,assertCurrent:noteOpen})};await signer;
    }
    const publication=createAssetPublication({ownerReceizId:binding.artifactOwnerReceizId,assertOpen:()=>lifetime.signal.throwIfAborted(),
      lock:async run=>{if(!navigator.locks)throw Error('BANK_ASSET_PUBLICATION_DEVICE_LOCK_REQUIRED');return await navigator.locks.request(`receiz-bank-asset-publication:${binding.artifactSha256}`,{signal:lifetime.signal},async()=>await run());},
      read:()=>loadAssetPublicationState(binding),write:(next,previous)=>saveAssetPublicationState(binding,next,previous),
      readSignature:async file=>restoredComposer&&(accountUid??knownWallet?.wallet.userId)&&publicAccountUsername(presentationUsername??keyFile.owner.username)?(await openComposedPublisher(undefined,true)).readSignedSource(file):null,
      readIntent:async file=>{
        const exact=new Uint8Array(await file.arrayBuffer()),native=await awaitImportPublication();
        const username=publicAccountUsername(presentationUsername??keyFile.owner.username),uid=accountUid??knownWallet?.wallet.userId;
        let admission:import('./asset-publication-runtime').ConnectedAssetLocalAdmission|undefined;
        // Reuse the canonical Source opener and its existing local resources.
        // The same File remains memoized for delivery; no account/network read
        // or second generic verifier precedes the held Original's projection.
        const opened=await native.admitConnectedComposerSource({file,ownerReceizId:binding.artifactOwnerReceizId,username:username??keyFile.owner.username??'',profileIdentity:uid,assertCurrent:noteOpen,onLocalAdmission:value=>{admission=value;}});
        admittedComposerSource=opened;
        const carried=JSON.parse(await opened.source.sourcePayload.text());
        publicationDigest=opened.reference.artifactSha256;adoption.retainAssetPublicationSource(publicationDigest,file);
        const held=(title:string,definition?:AssetDefinition):HeldDeposit=>({digest:opened.reference.artifactSha256,filename:file.name,title,kind:'proof',status:'held-proof',pulse:opened.source.projection.pulse,bytes:exact,...(definition?{assetDefinition:definition}:{})});
        if(carried?.schema==='receiz.bank.asset-content.v2'){
          const composer=(await import('./asset-composer')).readComposerAssetContent(carried,binding.artifactOwnerReceizId);restoredComposer=true;
          heldDeposit=held(composer.title,composer.definition?validateAssetDefinition(composer.definition):undefined);
          if(admission&&username&&uid){retainCalendarOriginal(uid,admission.original);adoption.retainAssetPublicationAdmission(admission,{identityDigest:binding.artifactSha256,accountUid:uid,isCurrent:()=>!lifetime.signal.aborted&&(accountUid??knownWallet?.wallet.userId)===uid,artwork:admission.artwork});}
          return{composer};
        }
        if(carried?.schema!=='receiz.bank.asset-definition.v1')throw Error('BANK_ASSET_PUBLICATION_SOURCE_INVALID');
        if(carried.createsSpendableValue!==false||carried.backingCommitted!==false||carried.issuerReceizId!==binding.artifactOwnerReceizId)throw Error('Unsupported asset definition.');
        const definition=validateAssetDefinition(carried.definition);heldDeposit=held(definition.name,definition);
        if(carried.moment)await(await import('./asset-moment')).readAssetMoment(carried.moment);
        return{definition,linkedSource:carried.linkedSource??null,...(carried.moment?{moment:carried.moment}:{})};
      },
      seal:async()=>{
        if(!intent||!definition)throw Error('BANK_ASSET_PUBLICATION_SOURCE_UNAVAILABLE');
        if(composed){
          const {native,sealDocument}=await openPreparation();onProgress?.({stage:'sealing'});
          return(await native.sealConnectedComposerContent({content:(intent as {composer:import('./asset-composer').ComposerAssetContent}).composer,assertCurrent:noteOpen,
            sealDocument:args=>sealDocument({...args,options:{...args.options,onProgress:(ratio:number)=>{onProgress?.({stage:'sealing',ratio});}}})})).artifact;
        }
        const sealer=await openAttemptSealer();lifetime.signal.throwIfAborted();
        const sealed=await sealer.sealPreparedReplay(async({kai})=>{
          lifetime.signal.throwIfAborted();
          const payload={schema:'receiz.bank.asset-definition.v1',...intent,creatorUsername:publicAccountUsername(presentationUsername??keyFile.owner.username)??undefined,issuerReceizId:binding.artifactOwnerReceizId,createsSpendableValue:false,backingCommitted:false,kai},payloadBytes=new TextEncoder().encode(JSON.stringify(payload));
          if(payloadBytes.length>10*1024*1024)throw Error('This moment and its linked proof exceed the supported combined capacity. Use smaller originals.');
          return {bytes:payloadBytes,filename:`${definition!.symbol.toLowerCase()}.receiz-asset.json`,mimeType:'application/json'};
        });
        return new File([new Uint8Array(sealed.artifactBytes)],sealed.filename,{type:sealed.mimeType});
      },
      retain:async file=>{onProgress?.({stage:'saving'});const held=await holdProof(file);heldDeposit=held;publicationDigest=held.digest;adoption.retainAssetPublicationSource(held.digest,file);return held.digest;},
      restore:async(digest,filename,mimeType)=>{const retained=adoption.retainedAssetPublicationSource(digest);if(retained&&await sdk.sha256ReceizBytes(new Uint8Array(await retained.arrayBuffer()))===digest)return retained;const [source]=await loadDepositSources(binding,{digests:[digest],requireComplete:true});if(source&&await sdk.sha256ReceizBytes(source.bytes)===digest)return new File([new Uint8Array(source.bytes)],filename,{type:mimeType});throw Error('BANK_ASSET_PUBLICATION_SOURCE_UNAVAILABLE');},
      privateOriginalDelivery:async file=>{
        if(!composed&&!restoredComposer)return null;
        const native=await awaitImportPublication(),username=publicAccountUsername(presentationUsername??keyFile.owner.username)??keyFile.owner.username??'',uid=accountUid??knownWallet?.wallet.userId;
        const opened=admittedComposerSource??=await native.admitConnectedComposerSource({file,ownerReceizId:binding.artifactOwnerReceizId,username,profileIdentity:uid,assertCurrent:noteOpen});noteOpen();
        if(!opened.source.projection.bankAsset?.composer?.protectedOriginal)return null;
        // Preparing this one Source's transport starts no external read. The
        // encrypted checkpoint records its unfinished effect before execution.
        return()=>privateOriginalDelivery??=runPrivateOriginalDelivery(async()=>{await(await openPublicationRuntime()).deliverPrivateOriginal(file);noteOpen();});
      },
      publish:async file=>{
        // Connect and admit the one retained source concurrently. Neither leg
        // delays local creation; global delivery begins without a timer.
        const delivery=openPublicationRuntime();void delivery.catch(()=>{});
        const username=presentationUsername??keyFile.owner.username,uid=accountUid??knownWallet?.wallet.userId;
        if(composed&&username&&uid){const native=await awaitImportPublication();await native.admitConnectedComposerSource({file,ownerReceizId:binding.artifactOwnerReceizId,username,profileIdentity:uid,assertCurrent:noteOpen,onLocalAdmission:admission=>{retainCalendarOriginal(uid,admission.original);adoption.retainAssetPublicationAdmission(admission,{identityDigest:binding.artifactSha256,accountUid:uid,isCurrent:()=>!lifetime.signal.aborted,artwork:admission.artwork??artwork});}});}
        const receipt=await(await delivery).publish(file);lifetime.signal.throwIfAborted();if(!publicationDigest)throw Error('BANK_ASSET_PUBLICATION_SOURCE_UNAVAILABLE');adoption.acknowledgeAssetPublication(publicationDigest,receipt);if(receipt.status!=='rejected')void adoption.refreshAssetPublicationCatalog(publicationDigest);return receipt;},
    });
    const result=localOnly?await publication.pending():composed?await publication.createLocal(intent):input?await publication.create(intent):await publication.resume(sourceDigest);
    if(!result)throw Error('BANK_ASSET_PUBLICATION_NONE');
    const deposit=heldDeposit??await projectOwnedSource(new Uint8Array(await result.file.arrayBuffer()),result.file.name);
    heldSourceView.invalidate();
    if(composed)queueMicrotask(()=>startAssetSignatureSync(result.digest));
    return Object.assign(deposit,{publication:result.publication,...(result.pbiSigned?{pbiSigned:true}:{})});
  }
  function assetCreationState(){return{ownerReceizId:binding.artifactOwnerReceizId,assertOpen:noteOpen,read:()=>import('./identity-vault').then(s=>s.loadAssetPublicationState(binding)),write:(next:import('./asset-publication').AssetPublicationState,previous:unknown)=>import('./identity-vault').then(s=>s.saveAssetPublicationState(binding,next,previous)),lock:async<T>(run:()=>Promise<T>)=>await navigator.locks.request(`receiz-bank-asset-publication:${binding.artifactSha256}`,{signal:lifetime.signal},async()=>await run())};}
  type AssetSigningFlight={receipt:Promise<import('./asset-publication').AssetPublicationReceipt|null>;result?:Promise<HeldDeposit>;signaturePbiReceiptHash?:string};
  const assetSigningFlights=new Map<string,AssetSigningFlight>();
  async function recordAssetSignatureAdmission(admission:import('./asset-publication-runtime').ConnectedAssetLocalAdmission,context?:Readonly<{signing:boolean}>){
    const reference=admission.sourceReference as {artifactSha256?:unknown},original=admission.original as {hasPbiSignature?:unknown;pbiReceiptHash?:unknown};
    const flight=typeof reference.artifactSha256==='string'?assetSigningFlights.get(reference.artifactSha256):undefined;
    if(typeof reference.artifactSha256==='string'&&original.hasPbiSignature===true&&typeof original.pbiReceiptHash==='string'&&/^[a-f0-9]{64}$/.test(original.pbiReceiptHash)){
      if(flight)flight.signaturePbiReceiptHash=original.pbiReceiptHash;
      // The SDK already verified and durably retained this exact PBI proof.
      // Editor recovery records it when possible; that index cannot veto Source.
      const {retainAssetCreationSignature}=await import('./asset-publication');
      try{await retainAssetCreationSignature(assetCreationState(),reference.artifactSha256,original.pbiReceiptHash);}catch{/* Cold recovery reuses the native saved-proof selector. */}noteOpen();
      if(flight&&context?.signing){try{await waitForAssetPublicationDelivery(binding.artifactOwnerReceizId,reference.artifactSha256);}catch{/* Join the completed attempt, not its host checkpoint outcome. */}noteOpen();}
    }
  }
  function publishAssetSignature(digest:string,resumeOnly=false):Promise<import('./asset-publication').AssetPublicationReceipt|null>{
    noteOpen();const held=assetSigningFlights.get(digest);if(held)return held.receipt;
    const signing=(async()=>{
    noteOpen();const [held]=await loadDepositSources(binding,{digests:[digest],requireComplete:true});
    if(!held||await sdk.sha256ReceizBytes(held.bytes)!==digest)throw Error('BANK_ASSET_PUBLICATION_SOURCE_UNAVAILABLE');
    const file=new File([new Uint8Array(held.bytes)],held.filename,{type:'application/vnd.receiz.bundle+json'}),runtime=await openComposedPublisher(undefined,true);noteOpen();
    const receipt=resumeOnly?await runtime.resumeSignedPublication(file):await runtime.publish(file,async input=>{
      const {readAssetPbiCredential}=await import('./asset-pbi-credential'),{signAssetMarketPublication}=await import('./asset-market-pbi');noteOpen();
      const uid=accountUid??knownWallet?.wallet.userId;if(!uid)throw Error('PBI_ACCOUNT_MISMATCH');let credential=readAssetPbiCredential(binding.keyId,uid);
      if(!credential){const {connectPbiToAccount}=await import('./pbi-account-connect');await connectPbiToAccount({binding,backup:()=>({bytes:new Uint8Array(bytes),filename,phrase}),knownWallet:()=>knownWallet,readWallet},noteOpen);noteOpen();credential=readAssetPbiCredential(binding.keyId,uid);}
      if(!credential)throw Error('PBI_ACCOUNT_CREDENTIAL_REQUIRED');
      return signAssetMarketPublication(input,credential,noteOpen);
    });noteOpen();
    if(!receipt)return null;
    const signaturePbiReceiptHash=assetSigningFlights.get(digest)?.signaturePbiReceiptHash;
    if(!signaturePbiReceiptHash)throw Error('BANK_ASSET_SIGNATURE_ADMISSION_REQUIRED');
    const adoption=await import('./asset-publication-adoption');adoption.acknowledgeAssetPublication(digest,receipt,signaturePbiReceiptHash);
    if(receipt.status==='published'){
      const {acknowledgePublishedAssetSource}=await import('./asset-publication'),{loadAssetPublicationState,saveAssetPublicationState}=await import('./identity-vault');noteOpen();
      try{await acknowledgePublishedAssetSource({ownerReceizId:binding.artifactOwnerReceizId,assertOpen:noteOpen,read:()=>loadAssetPublicationState(binding),write:(next,previous)=>saveAssetPublicationState(binding,next,previous),lock:async run=>await navigator.locks.request(`receiz-bank-asset-publication:${binding.artifactSha256}`,{signal:lifetime.signal},async()=>await run())},digest,receipt,signaturePbiReceiptHash);}catch{/* A delivered canonical Source does not depend on the editor checkpoint. */}noteOpen();
    }
    // A pending reply can follow accepted public Source (for example a cold
    // saved-page repair). Reconcile its exact public observation as well.
    if(receipt.status!=='rejected')void adoption.refreshAssetPublicationCatalog(digest);
    return receipt;
    })();const flight:AssetSigningFlight={receipt:signing};assetSigningFlights.set(digest,flight);
    void signing.finally(()=>{if(assetSigningFlights.get(digest)===flight)assetSigningFlights.delete(digest);}).catch(()=>{});
    return signing;
  }
  async function signPublishedOriginal(reference:import('../../native/receiz/app/lib/profile/showcase/importedSourceReference').ImportedProofSourceReference,signal:AbortSignal):Promise<boolean>{
    const digest=reference.artifactSha256;
    const assertCurrent=()=>{noteOpen();signal.throwIfAborted();};
    assertCurrent();
    const uid=accountUid??knownWallet?.wallet.userId;
    if(!uid)throw Error('PBI_ACCOUNT_MISMATCH');
    const [runtime,{readAssetPbiCredential},{signAssetMarketPublication}]=await Promise.all([
      openComposedPublisher(undefined,true),import('./asset-pbi-credential'),import('./asset-market-pbi'),
    ]);assertCurrent();
    const {receipt,pbiReceiptHash}=await runtime.signExistingOriginal(reference,async input=>{
      assertCurrent();
      let credential=readAssetPbiCredential(binding.keyId,uid);
      if(!credential){const {connectPbiToAccount}=await import('./pbi-account-connect');assertCurrent();await connectPbiToAccount({binding,backup:()=>({bytes:new Uint8Array(bytes),filename,phrase}),knownWallet:()=>knownWallet,readWallet},assertCurrent);credential=readAssetPbiCredential(binding.keyId,uid);}
      if(!credential)throw Error('PBI_ACCOUNT_CREDENTIAL_REQUIRED');
      return signAssetMarketPublication(input,credential,assertCurrent);
    });noteOpen();
    if(receipt.status==='rejected')return false;
    const adoption=await import('./asset-publication-adoption');noteOpen();
    if((accountUid??knownWallet?.wallet.userId)!==uid)throw Error('PBI_ACCOUNT_MISMATCH');
    adoption.acknowledgeAssetPublication(digest,receipt,pbiReceiptHash);
    void adoption.refreshAssetPublicationCatalog(digest);
    return true;
  }
  function publishAssetToMarket(source:HeldDeposit):Promise<HeldDeposit>{
    const held=assetSigningFlights.get(source.digest);if(held?.result)return held.result;
    const receipt=publishAssetSignature(source.digest),flight=assetSigningFlights.get(source.digest)!;
    return flight.result=receipt.then(receipt=>{
      noteOpen();if(!receipt)return source;
      const delivery:import('./asset-publication').AssetPublicationDelivery=projectAssetPublicationReceipt(receipt);
      return {...source,pbiSigned:true,publication:source.publication?.status==='published'?source.publication:delivery,marketPublication:delivery};
    });
  }
  const openedAssetSignatureRetries=new Map<string,Promise<void>>();
  function retryAssetSignatureOnOpen(digest:string,source?:HeldDeposit,originalUrl?:string|null){
    if(lifetime.signal.aborted||navigator.onLine===false||!/^[a-f0-9]{64}$/.test(digest)||assetSigningFlights.has(digest))return;
    const existing=openedAssetSignatureRetries.get(digest);if(existing)return existing;
    const uid=accountUid??knownWallet?.wallet.userId;
    if(!uid)return;
    const attempt=(async()=>{
      const adoption=await import('./asset-publication-adoption');noteOpen();
      const projected=adoption.readAdmittedAssetSignatureHash(binding.artifactSha256,uid,digest);
      if(projected&&adoption.hasObservedAssetPublicationSignature(binding.artifactSha256,uid,digest,projected))return;
      // An accepted Original from another install can have a local receipt
      // without a held deposit. Recover only the selected exact reference.
      const selectedUrl=originalUrl??adoption.retainedAssetSignatureOriginalUrl(binding.artifactSha256,uid,digest);
      if(selectedUrl){
        const {safeImportedSourceUrl}=await import('./imported-source-url'),coordinate=safeImportedSourceUrl(selectedUrl,'artifact');
        if(coordinate){
          const reference=JSON.parse(new URL(coordinate).searchParams.get('reference')!) as import('../../native/receiz/app/lib/profile/showcase/importedSourceReference').ImportedProofSourceReference;
          if(reference.artifactSha256===digest){
            const native=await(await import('./asset-publication-runtime')).loadAssetPublicationRuntime();
            const proof=await native.createImportedProofSourceCustody().readAuthorship(reference);noteOpen();
            if(proof){
              if(!confirmedUsername){await prepareReceivingUsername();noteOpen();}
              const runtime=await openComposedPublisher(undefined,true);
              try{
                const {receipt,pbiReceiptHash}=await runtime.resumeExistingOriginalSignature(reference,proof);noteOpen();
                adoption.acknowledgeAssetPublication(digest,receipt,pbiReceiptHash);
                if(receipt.status!=='rejected')void adoption.refreshAssetPublicationCatalog(digest);
                return;
              }catch(error){
                // A locally created signed Original can still need its first
                // public placement. The held composer retry owns that path.
                if(!(error instanceof Error)||!['PROFILE_SHOWCASE_SIGNING_ORIGINAL_REQUIRED','PROFILE_SHOWCASE_SIGNING_CURRENT_HEAD_REQUIRED'].includes(error.message))throw error;
              }
            }
          }
        }
      }
      const [{readAssetSignatureCheckpoint},vault]=await Promise.all([import('./asset-publication'),import('./identity-vault')]);
      const saved=await vault.loadAssetPublicationState(binding).catch(()=>null);noteOpen();
      const checkpoint=readAssetSignatureCheckpoint(saved,binding.artifactOwnerReceizId,digest);
      if(checkpoint?.delivered&&(!projected||projected===checkpoint.pbiReceiptHash))return;
      if(!projected&&!checkpoint){
        // A saved native receipt can predate its editor/display index. Look up
        // that one held Original locally before starting any public delivery.
        if(source?.digest!==digest||!source.composerOriginal||!publicAccountUsername(presentationUsername??keyFile.owner.username))return;
        const file=new File([new Uint8Array(source.bytes)],source.filename,{type:'application/vnd.receiz.bundle+json'});
        const runtime=await openComposedPublisher(undefined,true);noteOpen();
        if(!await runtime.readSignedSource(file))return;
        noteOpen();
      }
      if(!confirmedUsername){await prepareReceivingUsername();noteOpen();}
      await publishAssetSignature(digest,true);
    })();
    openedAssetSignatureRetries.set(digest,attempt);
    void attempt.finally(()=>openedAssetSignatureRetries.delete(digest)).catch(()=>{});
    return attempt;
  }
  let assetSignatureSync:Promise<void>|undefined;
  function startAssetSignatureSync(eventOrSource?:Event|string){
    if(lifetime.signal.aborted||assetSignatureSync)return;
    const attempt=(async()=>{
      const adoption=await import('./asset-publication-adoption');noteOpen();
      const uid=accountUid??knownWallet?.wallet.userId;if(!uid)return;
      const username=publicAccountUsername(presentationUsername??keyFile.owner.username);
      // A published editor checkpoint may already have retired. Reopen only
      // this owner's bounded display coordinates from existing exact custody;
      // local media/text never depend on delivery or connectivity.
      if(username){
       const held=adoption.retainedAssetPublicationDigests(binding.artifactSha256,uid,username);
       for(let at=0;at<held.length;at+=2)await Promise.all(held.slice(at,at+2).map(async digest=>{
         try{
           noteOpen();let file=adoption.retainedAssetPublicationSource(digest);
           if(!file){const[source]=await loadDepositSources(binding,{digests:[digest],requireComplete:true});noteOpen();if(!source)return;file=new File([new Uint8Array(source.bytes)],source.filename);}
           if(await sdk.sha256ReceizBytes(new Uint8Array(await file.arrayBuffer()))!==digest)return;
           const native=await(await import('./asset-publication-runtime')).loadAssetPublicationRuntime();noteOpen();
           await native.admitConnectedComposerSource({file,ownerReceizId:binding.artifactOwnerReceizId,username,profileIdentity:uid,assertCurrent:noteOpen,onLocalAdmission:admission=>{retainCalendarOriginal(uid,admission.original);adoption.retainAssetPublicationSource(digest,file!);adoption.retainAssetPublicationAdmission(admission,{identityDigest:binding.artifactSha256,accountUid:uid,isCurrent:()=>!lifetime.signal.aborted&&(accountUid??knownWallet?.wallet.userId)===uid&&(!presentationUsername||presentationUsername===username),artwork:admission.artwork});}});
         }catch{noteOpen();}
       }));
      }
      if(navigator.onLine===false)return;
      // Delivery recovery uses only compact checkpoints for this open owner.
      // New local creation and page opening never await these retries. Two
      // exact sources may reopen together; the native append lock still owns
      // their causal publication order.
      const {activeAssetPublicationReceipt,readPendingAssetPublicationDigests,readPendingAssetSignatureSources,readUnconfirmedAssetPublication}=await import('./asset-publication');
      const {loadAssetPublicationState}=await import('./identity-vault');
      const saved=await loadAssetPublicationState(binding).catch(()=>{noteOpen();return null;});noteOpen();
      const attempted=new Set<string>(typeof eventOrSource==='string'?[eventOrSource]:[]);
      const continuations:Promise<void>[]=[];
      const retrySource=async(digest:string)=>{try{await createAsset(null,undefined,false,undefined,undefined,digest);}catch{noteOpen();}};
      let after:string|undefined;
      for(;;){
        const batch=readPendingAssetPublicationDigests(saved,binding.artifactOwnerReceizId,16,after);if(!batch.length)break;
        after=batch[batch.length-1];
        for(let at=0;at<batch.length;at+=2)await Promise.all(batch.slice(at,at+2).map(async digest=>{
          noteOpen();if(attempted.has(digest))return;
          attempted.add(digest);
          const current=activeAssetPublicationReceipt(binding.artifactOwnerReceizId,digest);
          if(!current){await retrySource(digest);return;}
          // A prior page's owner can be closing while this wake sees its
          // attempt. Reuse that response, then continue only an unconfirmed
          // checkpoint without holding other saved work behind this flight.
          continuations.push(current.catch(()=>undefined).then(async receipt=>{
            noteOpen();if(receipt?.status==='published'||navigator.onLine===false)return;
            const latest=await loadAssetPublicationState(binding);noteOpen();
            if(readUnconfirmedAssetPublication(latest,binding.artifactOwnerReceizId,digest))await retrySource(digest);
          }).catch(()=>{/* The exact checkpoint remains available for the next wake. */}));
        }));
      }
      // Source delivery attempts do not acknowledge PBI. The signed publisher
      // joins an active attempt for this exact Source and reuses its saved proof.
      // A cold identity may still expose its generated handle. Select
      // by the original account binding and obtain a route only for a retry.
      const signatures=new Set(adoption.pendingAssetPublicationSignatures(binding.artifactSha256,uid));
      for(const {sourceDigest,pbiReceiptHash} of readPendingAssetSignatureSources(saved,binding.artifactOwnerReceizId)){
        if(!adoption.hasObservedAssetPublicationSignature(binding.artifactSha256,uid,sourceDigest,pbiReceiptHash))signatures.add(sourceDigest);
      }
      if(signatures.size&&!confirmedUsername){await prepareReceivingUsername();noteOpen();}
      for(const digest of signatures){
        noteOpen();
        try{
          const originalUrl=adoption.retainedAssetSignatureOriginalUrl(binding.artifactSha256,uid,digest);
          if(originalUrl)await retryAssetSignatureOnOpen(digest,undefined,originalUrl);
          else await publishAssetSignature(digest,true);
        }catch{noteOpen();}
      }
      await Promise.all(continuations);
    })();assetSignatureSync=attempt;
    void attempt.finally(()=>{if(assetSignatureSync===attempt)assetSignatureSync=undefined;}).catch(()=>{});
  }
  if(typeof addEventListener==='function'){
    addEventListener('online',startAssetSignatureSync,{signal:lifetime.signal});
    addEventListener('focus',startAssetSignatureSync,{signal:lifetime.signal});
    addEventListener('pageshow',startAssetSignatureSync,{signal:lifetime.signal});
  }
  if(typeof document!=='undefined'&&typeof document.addEventListener==='function')document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')startAssetSignatureSync();},{signal:lifetime.signal});
  queueMicrotask(startAssetSignatureSync);
  let backedPublicationPromise:Promise<import('./backed-asset-client').BackedAssetClient>|undefined;
  const backedAssetPublication=()=>backedPublicationPromise??=import('./backed-asset-client').then(async({createBackedAssetClient})=>{
    const vault=await import('./identity-vault');return createBackedAssetClient({ownerReceizId:binding.artifactOwnerReceizId,assertOpen:noteOpen,
      lock:async run=>await navigator.locks.request(`receiz-bank-backed-publication:${binding.artifactSha256}`,{signal:lifetime.signal},async()=>await run()),
      read:()=>vault.loadBackedAssetPublicationState(binding),write:(next,previous)=>vault.saveBackedAssetPublicationState(binding,next,previous),
      runtime:openAssetPublicationRuntime,prepareDraft:async draft=>{const {prepareCreatedAssetPrimary}=await import('./created-asset-file');return prepareCreatedAssetPrimary({draft,profileIdentity:accountUid??knownWallet?.wallet.userId,assertCurrent:noteOpen,seal:async source=>(await ownedSealer()).seal(source)});},operations,retain:holdProof,
      restore:async(digest,filename,mimeType)=>{
        const [source]=await loadDepositSources(binding,{digests:[digest],requireComplete:true});
        noteOpen();
        if(!source||await sdk.sha256ReceizBytes(source.bytes)!==digest)throw Error('BANK_BACKED_PUBLICATION_SOURCE_UNAVAILABLE');
        return new File([new Uint8Array(source.bytes)],filename,{type:mimeType});
      },
      recoverFunding:async nonce=>(await nativeAssets()).recoverOperation(nonce),
      publicProjection:async assetId=>{const current=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT);noteOpen();return current.request(`/api/connect/bank/assets/public-projection?applicationId=${BANK_APPLICATION_ID}`,{method:'POST',body:{assetId}});},
    });
  }).catch(error=>{backedPublicationPromise=undefined;throw error;});
  let nativeConnectionBusy = false;
  const legacyExecutionRecovery = createBankExecutionRecovery({
    store: deviceBankExecutionStore(binding),
    connect: applicationId => connectClient(BANK_RECOVERY_SCOPES, BANK_RECOVERY_CONSENT, applicationId),
    assertOpen: () => { if (lifetime.signal.aborted) throw new Error('BANK_EXECUTION_IDENTITY_CLOSED'); },
    lock: async operation => {
      if (!navigator.locks) throw new Error('BANK_EXECUTION_DEVICE_LOCK_REQUIRED');
      return navigator.locks.request(`receiz-bank-execution:${binding.artifactSha256}`, { signal: lifetime.signal }, operation);
    },
  });
  function hasPendingNative(value: unknown, family: 'payments' | 'assets'): boolean {
    if (value === null || value === undefined) return false;
    const state = value as { schema?: unknown; current?: { state?: unknown }; history?: { state?: unknown }[] };
    if (state.schema !== `bank.native-${family}.v1` || !state.current || !Array.isArray(state.history) || state.history.length > 1000
      || [...state.history, state.current].some(checkpoint => !checkpoint || !['prepared', 'unknown', 'committed', 'zero-write'].includes(String(checkpoint.state)))) throw Error('BANK_EXECUTION_CHECKPOINT_INVALID');
    return [...state.history, state.current].some(checkpoint => checkpoint.state === 'prepared' || checkpoint.state === 'unknown');
  }
  async function assertNoOtherPending(reconcileNotes=true,continuingFundingNonce?:string,checkedMarket?:{state:import('./market-trade').MarketTradeState|null;snapshot?:Awaited<ReturnType<typeof loadExecutionGuardStates>>},continuingCreditOperation?:string) {
    noteOpen();
    const batch=checkedMarket?.snapshot??await loadExecutionGuardStates(binding);
    noteOpen();
    const pendingCredit=readTwinCreditPurchaseIntent(batch.credits,binding.artifactSha256,accountUid??undefined);
    if(pendingCredit&&pendingCredit.operationId!==continuingCreditOperation)throw Error('BANK_EXECUTION_PENDING');
    const {certificates,checkout:heldCheckout,payments,assets,sends}=batch;
    const market=checkedMarket?checkedMarket.state:batch.market;
    if(certificates&&(await import('./share-certificates')).readShareCertificateCheckpoint(certificates,binding.artifactSha256)?.current.status==='pending')throw Error('BANK_EXECUTION_PENDING');
    const legacy = await deviceBankExecutionStore(binding).load();
    if (legacy && ['prepared', 'unknown'].includes(legacy.state)) throw Error('BANK_EXECUTION_PENDING');
    noteOpen();
    if(heldCheckout){const {readHostedCheckoutState,hasPendingBookingCheckout}=await import('./checkout-state');const bookingState=await readHostedCheckoutState(heldCheckout,binding.artifactSha256);noteOpen();if(bookingState&&hasPendingBookingCheckout(bookingState,continuingFundingNonce))throw Error('BANK_EXECUTION_PENDING');}
    if (hasPendingNative(payments, 'payments') || hasPendingNative(assets, 'assets') || hasPendingWalletSend(sends,continuingFundingNonce) || await hasPendingMarketTrade(market,!!checkedMarket)) throw Error('BANK_EXECUTION_PENDING');
    if(reconcileNotes){
      await reconcileReceivedNotesLocked();
      // An unknown credit outcome retains the existing account spend barrier.
      // A known spent copy grants no new credit and only pauses that Note;
      // incoming Note reconciliation uses reconcileNotes=false and continues.
      const pending=await localReceivedNotes().list({pendingOnly:true});
      if(pending.some(note=>note.status==='received'&&note.depositError!=='BANK_NOTE_ALREADY_DEPOSITED'))throw Error('BANK_NOTE_DEPOSIT_RECONCILIATION_REQUIRED');
    }
  }
  function hasPendingWalletSend(raw:unknown,continuingFundingNonce?:string):boolean {
    if(raw==null)return false;const s=raw as import('./wallet-send').WalletSendState;
    if(s.schema!=='bank.wallet-sends.v1'||s.authority!=='wallet-observation'||!s.current||!Array.isArray(s.history)||s.history.length>1000||[...s.history,s.current].some(c=>!c||!['unknown','recorded','not-sent','funding'].includes(c.status)))throw Error('BANK_WALLET_CHECKPOINT_INVALID');
    return [...s.history,s.current].some(c=>c.status==='unknown'||c.status==='funding'&&!(c===s.current&&continuingFundingNonce&&c.body?.clientNonce===continuingFundingNonce));
  }
  async function hasPendingMarketTrade(raw:unknown,alreadyValidated=false):Promise<boolean>{
    if(raw==null)return false;const s=raw as import('./market-trade').MarketTradeState;
    if(s.schema!=='bank.market-trades.v1'||s.authority!=='market-observation'||!s.current||!Array.isArray(s.history)||s.history.length>1000||[...s.history,s.current].some(c=>!c||!['unknown','recorded','not-sent'].includes(c.status)))throw Error('BANK_MARKET_CHECKPOINT_INVALID');
    if([...s.history,s.current].some(c=>c.status==='unknown'))return true;
    if(!alreadyValidated)await(await import('./market-trade')).validateMarketTradeState(raw,binding.artifactOwnerReceizId);return false;
  }
  async function withAccountExecutionLock<T>(operation:()=>Promise<T>):Promise<T>{
    if(!navigator.locks)throw Error('BANK_EXECUTION_DEVICE_LOCK_REQUIRED');
    return navigator.locks.request(`receiz-bank-execution:${binding.artifactSha256}`,{signal:lifetime.signal},operation);
  }
  async function assertWalletExecutionQualification(reconcileNotes:boolean,continuingFundingNonce?:string,continuingCreditOperation?:string){
    if(hasLocalWalletHead())throw Error('BANK_WALLET_LOCAL_HEAD_REQUIRED');
    if(continuingCreditOperation===undefined)await assertNoOtherPending(reconcileNotes,continuingFundingNonce);
    else await assertNoOtherPending(reconcileNotes,continuingFundingNonce,undefined,continuingCreditOperation);
    if(await(await offlineNotes()).pending())throw Error('BANK_NOTE_ATTEMPT_PENDING');
    await assertWalletSendCustody(binding);
    if(hasLocalWalletHead())throw Error('BANK_WALLET_LOCAL_HEAD_REQUIRED');
  }
  async function assertWalletSendReady(continuingFundingNonce?:string,continuingCreditOperation?:string){
    if(hasLocalWalletHead())throw Error('BANK_WALLET_LOCAL_HEAD_REQUIRED');
    await assertNoPendingTwinCreditPurchase(continuingCreditOperation);
    const certificates=await loadShareCertificateState(binding);
    if(certificates&&(await import('./share-certificates')).readShareCertificateCheckpoint(certificates,binding.artifactSha256)?.current.status==='pending')throw Error('BANK_EXECUTION_PENDING');
    await cancelUnsentNotesLocked();
    await assertWalletExecutionQualification(true,continuingFundingNonce,continuingCreditOperation);
  }
  async function qualifyTwinReserveCredits(){
    try{await assertWalletExecutionQualification(false);return true;}
    catch{noteOpen();return false;}
  }
  async function recordConnectedWalletResponse(response:unknown,uid:string){
    try{if(response&&knownWallet?.walletScope!=='native-full'&&!hasLocalWalletHead()&&(!knownWallet||!isWalletQuoteHeld(knownWallet)))await adoptConnectedWalletResponse(response,uid,walletRevision,true);}
    finally{if(!lifetime.signal.aborted)walletRevision++;}
  }
  function announceConnectedWalletRecord(uid:string){
    if(!lifetime.signal.aborted)dispatchEvent(new CustomEvent('bankeiz:wallet-send-recorded',{detail:{identityDigest:binding.artifactSha256,accountUid:uid}}));
  }
  async function refreshTwinReserveWallet(uid:string,earlierRead:Promise<unknown>|undefined){
    try{
      // A pre-debit reader must drain before reading the newly recorded source.
      // The partial purchase response is never a complete wallet projection.
      await earlierRead?.catch(()=>{});
      if(lifetime.signal.aborted||accountUid!==uid||hasLocalWalletHead())return;
      await readWallet();
      if(!lifetime.signal.aborted&&accountUid===uid)dispatchEvent(new Event('bankeiz:account-observation'));
    }catch{/* Retained purchase remains terminal when optional display is unavailable. */}
  }
  async function readPendingTwinCreditPurchase(){
    return readTwinCreditPurchaseIntent(await loadTwinCreditPurchaseState(binding),binding.artifactSha256,accountUid??undefined);
  }
  async function assertNoPendingTwinCreditPurchase(continuingOperationId?:string){
    const pending=await readPendingTwinCreditPurchase();
    if(pending&&pending.operationId!==continuingOperationId)throw Error('BANK_EXECUTION_PENDING');
  }
  async function recordTwinReserveCompletion(result:import('./twin-upgrade').TwinUpgradeResult,uid:string){
    const debitId=result.creditFunding?.purchase?.walletDebitId;
    if(typeof debitId==='string'&&!recordedTwinReserveDebits.has(debitId)){
      recordedTwinReserveDebits.add(debitId);
      const earlierRead=walletReading;
      await recordConnectedWalletResponse(undefined,uid);
      announceConnectedWalletRecord(uid);
      void refreshTwinReserveWallet(uid,earlierRead);
    }
  }
  const recordedTwinReserveDebits=new Set<string>();
  async function sendWalletFinancial(uid:string,path:string,body:unknown,write:boolean,missingOk=!write){
    noteOpen();if(!navigator.onLine)throw Error('BANK_LOCAL_FINANCIAL_OFFLINE');
    const client=await connectClient(write?BANK_NATIVE_SCOPES:BANK_READ_SCOPES,write?BANK_NATIVE_CONSENT:BANK_READ_CONSENT);
    noteOpen();const owner=clientAccounts.get(client),transport=clientFetches.get(client);
    if(owner?.accountUid!==uid||owner.applicationId!==BANK_APPLICATION_ID||!transport)throw Error('BANK_WALLET_IDENTITY_CHANGED');
    const result=await transport(path+'?applicationId='+encodeURIComponent(BANK_APPLICATION_ID),{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:lifetime.signal});
    noteOpen();
    if(missingOk&&result.status===404)return null;
    if(!result.ok)throw Error('BANK_WALLET_FUNDED_TRANSPORT_UNAVAILABLE');
    return result.json() as Promise<unknown>;
  }
  let witnessedWalletPromise:Promise<import('./witnessed-wallet').WitnessedWallet>|undefined;
  const witnessedWallet=()=>witnessedWalletPromise??=(async()=>{
    noteOpen();
    const uid=accountUid??carriedAccountUid??knownWallet?.wallet.userId;
    if(!uid)throw Error('BANK_WALLET_ACCOUNT_REQUIRED');
    const [{createWitnessedWallet},storage]=await Promise.all([import('./witnessed-wallet'),import('./identity-vault')]);
    noteOpen();
    const identity={keyId:binding.keyId,alg:binding.alg,publicKeyRawB64u:binding.publicKeyRawB64u};
    return createWitnessedWallet({
      applicationId:BANK_APPLICATION_ID,accountUid:uid,ownerReceizId:binding.artifactOwnerReceizId,identity,
      identityArtifact:{artifactSha256:binding.artifactSha256,exactBytesB64u:sdk.receizBase64UrlEncode(bytes)},
      originals:{
        async retain(digest,exact){noteOpen();if(await storage.saveWalletFinancialOriginal(binding,exact)!==digest)throw Error('BANK_WALLET_ORIGINAL_MISMATCH');},
        async read(digest){noteOpen();try{return await storage.loadWalletFinancialOriginal(binding,digest);}
          catch(error){if(error instanceof Error&&error.message==='BANK_NOTE_EXACT_SOURCE_UNAVAILABLE')return null;throw error;}},
      },
      read:()=>storage.loadWalletPairingState(binding,'witness') as ReturnType<Parameters<typeof createWitnessedWallet>[0]['read']>,
      save:(value,prior)=>storage.saveWalletPairingState(binding,'witness',value,prior),
      async lock<T>(work:()=>Promise<T>){
        if(!navigator.locks)throw Error('BANK_EXECUTION_DEVICE_LOCK_REQUIRED');
        return await navigator.locks.request('bankeiz-wallet-witness-owner:'+binding.artifactSha256,{signal:lifetime.signal},async()=>await work());
      },
      request:(body,write)=>sendWalletFinancial(uid,'/api/connect/bank/offline-reserve',body,write,false),
      publishPeerRelease:body=>sendWalletFinancial(uid,'/api/connect/bank/offline-reserve/peer-release',body,true,false),
      signOwner:challengeText=>sdk.signReceizIdentityLoginProof({keyFile,passphrase:phrase,challengeText}),
      encode:sdk.receizBase64UrlEncode,decode:sdk.receizBase64UrlDecode,digest:sdk.sha256ReceizBytes,canonical:sdk.canonicalizeReceizV122,
      assertOpen:noteOpen,online:()=>navigator.onLine,
    });
  })().catch(error=>{witnessedWalletPromise=undefined;throw error;});
  async function verifyWalletRecoveryOwner(bytes:Uint8Array){
    noteOpen();
    const uid=accountUid??carriedAccountUid??knownWallet?.wallet.userId;
    if(!uid)return false;
    const [{loadLocalFinancialRuntime},{readWalletPaymentBundle}]=await Promise.all([import('./local-financial'),import('./wallet-payment-bundle')]);
    const runtime=await loadLocalFinancialRuntime(), inspect=runtime.inspectReceizAccountFinancialWalletPaymentParties;
    if(!inspect)return false;
    const proofs=readWalletPaymentBundle(bytes)?.proofs??[bytes];
    for(const proof of proofs){
      const {payer,payerKeyId}=await inspect(runtime.readReceizAccountFinancialWalletProof(proof));
      noteOpen();
      if(payer.accountUserId!==uid||payer.ownerReceizId!==binding.artifactOwnerReceizId||payerKeyId!==binding.keyId
        ||!isBankNativeApplicationId(runtime.financialSourceApplicationId(payer)))return false;
    }
    return proofs.length>0;
  }
  const supportsBrowserWalletArchive=()=>typeof navigator!=='undefined'
    &&(navigator as Navigator&{standalone?:boolean}).standalone===true
    &&!!navigator.locks&&typeof navigator.storage?.getDirectory==='function'
    &&typeof globalThis.FileSystemFileHandle?.prototype.createWritable==='function';
  let fundedWalletPromise:Promise<import('./funded-wallet').FundedWallet>|undefined,fundedWalletSession:import('./funded-wallet').FundedWallet|undefined;
  const fundedWallet=()=>fundedWalletPromise??=(async()=>{
    noteOpen();
    const walletAccount=accountUid??carriedAccountUid??knownWallet?.wallet.userId;
    if(!walletAccount)throw Error('BANK_WALLET_ACCOUNT_REQUIRED');
    const uid=walletAccount;
    const [{createFundedWallet},storage,{createReceizIndexedDbSealStore},{createWalletDeviceJournal}]=await Promise.all([
      import('./funded-wallet'),import('./identity-vault'),import('@receiz/sdk/offline'),import('./wallet-device-journal'),
    ]);
    const enrollment=await createReceizIndexedDbSealStore('receiz-bank-canonical-device-signer').load();
    noteOpen();if(!enrollment)throw Error('BANK_WALLET_DEVICE_REQUIRED');
    const send=(path:string,body:unknown,write:boolean,missingOk=!write)=>sendWalletFinancial(uid,path,body,write,missingOk);
    const endpoint='/api/connect/bank/offline-reserve';
    const [{loadBankNoteRuntime},{bankNoteRpId}]=await Promise.all([import('./offline-notes'),import('./config')]);
    const walletBrowser=await loadBankNoteRuntime() as unknown as import('./local-financial-runtime').WalletPairingRuntime;
    const identity={keyId:binding.keyId,alg:binding.alg,publicKeyRawB64u:binding.publicKeyRawB64u};
    const recordSignerPublicKey=enrollment.cert.subjectPublicKeyRawB64u;
    const signOwner=(challengeText:string)=>sdk.signReceizIdentityLoginProof({keyFile,passphrase:phrase,challengeText});
    const walletLock=async<T>(work:()=>Promise<T>):Promise<T>=>{
      if(!navigator.locks)throw Error('BANK_EXECUTION_DEVICE_LOCK_REQUIRED');
      return await navigator.locks.request(`bankeiz-funded-wallet:${binding.artifactSha256}`,{signal:lifetime.signal},async()=>await work());
    };
    const deviceWallet=supportsBrowserWalletArchive() ? await walletLock(async()=>{
      const [{openBrowserWalletArchive,createBrowserWalletArchiveReader},{createDeviceWalletRecovery}]=await Promise.all([
        import('./browser-wallet-archive'),import('./device-wallet-recovery'),
      ]);
      const archive=await openBrowserWalletArchive(navigator.storage,navigator.locks,createBrowserWalletArchiveReader(lifetime.signal));
      const privateArchive=await storage.openDeviceWalletArchive(binding,archive,noteOpen);
      const recovery=createDeviceWalletRecovery(privateArchive,{accountUid:uid,keyId:binding.keyId,recordSignerPublicKey});
      if(await recovery.readState('funded-wallet'))return recovery;
      // Existing Wallets and enrollments keep their signed heads, counters
      // and offers in the storage where they were originally admitted.
      const existing=await storage.loadFundedWalletState(binding) as {entries?:unknown[]}|null;
      if(existing&&(!Array.isArray(existing.entries)||existing.entries.length))return undefined;
      if(await storage.loadWalletPairingState(binding,'receiving')||await storage.loadWalletPairingState(binding,'funding'))return undefined;
      return recovery;
    }) : undefined;
    type WalletDeviceSetup=({
      walletWebAuthn:Awaited<ReturnType<typeof walletBrowser.enrollBankFinancialWalletDevice>>;walletAndroid?:never;
    }|{
      walletWebAuthn?:never;walletAndroid:import('./local-financial-runtime').AndroidWalletEnrollment;
    })&{
      account?:{payload:{issuedAtKaiUPulse:string}};claim?:import('./funded-wallet').WalletPairOffer;walletCounterMode?:'device';
      allocationId?:string;
      receiveConsent?:Awaited<ReturnType<typeof signOwner>>;received?:true;
      pending?:{amountUsdCents:string;request:{opening:{funding:Record<string,unknown>;ownerConsent?:unknown}}}};
    const counterJournal=(credentialId:string)=>createWalletDeviceJournal({
      read:()=>deviceWallet?deviceWallet.readState('funded-wallet-counter:'+credentialId) as Promise<import('./wallet-device-journal').WalletDeviceJournalState|null>
        :storage.loadFundedWalletCounterJournal(binding,credentialId),
      save:(next,prior)=>deviceWallet?deviceWallet.writeState('funded-wallet-counter:'+credentialId,next,prior)
        :storage.saveFundedWalletCounterJournal(binding,credentialId,next,prior),
    });
    const loadAssertion=(ref:string)=>deviceWallet
      ?deviceWallet.readState('wallet-assertion:'+ref) as Promise<import('./local-financial-runtime').FinancialWalletCustodyAssertion|null>
      :storage.loadFundedWalletAssertion(binding,ref);
    const saveAssertion=(ref:string,assertion:import('./local-financial-runtime').FinancialWalletCustodyAssertion)=>deviceWallet
      ?deviceWallet.writeState('wallet-assertion:'+ref,assertion,null):storage.saveFundedWalletAssertion(binding,ref,assertion);
    const loadReceiveOffer=(ref:string)=>deviceWallet
      ?deviceWallet.readState('funded-wallet-offer:'+ref):storage.loadWalletReceiveOffer(binding,ref);
    const saveReceiveOffer=(ref:string,state:unknown)=>deviceWallet
      ?deviceWallet.writeState('funded-wallet-offer:'+ref,state,null):storage.saveWalletReceiveOffer(binding,ref,state);
    const loadDevice=(role:'receiving'|'funding')=>(deviceWallet
      ?deviceWallet.readState(`funded-wallet-${role}`):storage.loadWalletPairingState(binding,role)) as Promise<WalletDeviceSetup|null>;
    const persistDevice=(role:'receiving'|'funding',next:WalletDeviceSetup|null,previous:WalletDeviceSetup|null)=>deviceWallet
      ?deviceWallet.writeState(`funded-wallet-${role}`,next,previous):storage.saveWalletPairingState(binding,role,next,previous);
    // Both enrollment variants are admitted before they are saved.
    // This read controls presentation only. All custody mutations still use
    // the existing verifier and assertion bound to their exact action.
    async function hasCashCustody(role:'receiving'|'funding'){
      const enrolledHere=(device:WalletDeviceSetup|null)=>{
        if(device?.walletAndroid){
          const {scope}=device.walletAndroid;
          return !!bankAndroidWalletHardware()&&scope.applicationId===BANK_APPLICATION_ID
            &&scope.userId===uid&&scope.recordSignerPublicKey===recordSignerPublicKey&&scope.origin===location.origin;
        }
        const enrollment=device?.walletWebAuthn,certificate=enrollment?.platformAttestationCertificate;
        return !!enrollment?.rollbackConformanceEvidence&&certificate?.origin===location.origin
          &&certificate.rpId===bankNoteRpId(location.origin);
      };
      const receiver=await loadDevice('receiving');noteOpen();
      if(role==='receiving')return !!receiver?.account&&!receiver.received&&enrolledHere(receiver);
      if(enrolledHere(receiver))return true;
      const funding=await loadDevice('funding');noteOpen();return enrolledHere(funding);
    }
    async function enrolled(role:'receiving'|'funding'):Promise<WalletDeviceSetup>{
      const saved=await loadDevice(role);
      const reusable=saved&&(role==='funding'?!saved.allocationId:!saved.claim)?saved:null;
      // A prepared funding request may already have reached the allocator.
      // Reuse that exact request instead of switching its custody mid-retry.
      if(reusable?.pending)return reusable;
      const origin=location.origin,rpId=bankNoteRpId(origin);if(!rpId)throw Error('BANK_WALLET_DEVICE_REQUIRED');
      const android=await bankAndroidWalletHardwareForSetup(lifetime.signal);
      if(reusable&&(!android||reusable.walletAndroid))return reusable;
      if(android){
        const {digestReceizAndroidWalletEnrollmentSlot,verifyBankAndroidWalletEnrollment}=walletBrowser;
        if(!digestReceizAndroidWalletEnrollmentSlot||!verifyBankAndroidWalletEnrollment)throw Error('BANK_WALLET_DEVICE_REQUIRED');
        const client=await connectClient(BANK_NATIVE_SCOPES,BANK_NATIVE_CONSENT);
        const request=async(method:'GET'|'POST',body?:Record<string,unknown>)=>{
          noteOpen();
          if(clientAccounts.get(client)?.accountUid!==uid)throw Error('BANK_WALLET_IDENTITY_CHANGED');
          return client.request('/api/connect/offline-notes/custody/attestation?platform=android&origin='+encodeURIComponent(origin),{
            method,...(body?{body}:{}),
          });
        };
        const reply=await request('GET') as {ok?:boolean;origin?:string;ticket?:string;challengeB64u?:string};
        if(!reply?.ok||reply.origin!==origin||typeof reply.ticket!=='string'||typeof reply.challengeB64u!=='string')
          throw Error('BANK_WALLET_DEVICE_REQUIRED');
        const {challengeB64u,ticket}=reply;
        const scope={applicationId:BANK_APPLICATION_ID,userId:uid,recordSignerPublicKey,origin,challengeB64u};
        const enroll=async(keyRole:'receive'|'spend',index:number)=>{
          noteOpen();
          return android.enroll(await digestReceizAndroidWalletEnrollmentSlot({...scope,role:keyRole,index}));
        };
        const receive=role==='receiving'?await enroll('receive',0):null;
        const spend:string[][]=[];
        for(let index=0;index<4;index++)spend.push(await enroll('spend',index));
        const result=await request('POST',{ticket,challengeB64u,recordSignerPublicKey,response:{...(receive?{receive}:{}),spend}}) as {ok?:boolean;enrollment?:unknown};
        if(!result?.ok)throw Error('BANK_WALLET_DEVICE_REQUIRED');
        const walletAndroid=await verifyBankAndroidWalletEnrollment({...scope,enrollment:result.enrollment});
        if(walletAndroid.scope.challengeB64u!==challengeB64u||!!walletAndroid.receive!==(role==='receiving'))
          throw Error('BANK_WALLET_DEVICE_MISMATCH');
        noteOpen();const next={walletAndroid};await persistDevice(role,next,saved);return next;
      }
      const fetchImpl=createBankNoteAttestationFetch({origin,signal:lifetime.signal,request:async(path,options)=>{
        const client=await connectClient(BANK_NATIVE_SCOPES,BANK_NATIVE_CONSENT);noteOpen();
        if(clientAccounts.get(client)?.accountUid!==uid)throw Error('BANK_WALLET_IDENTITY_CHANGED');
        return client.request(path,options);
      }});
      const walletWebAuthn=await walletBrowser.enrollBankFinancialWalletDevice({origin,rpId,fetchImpl});
      const next={walletWebAuthn};await persistDevice(role,next,saved);return next;
    }
    async function setupReceiving(mode:'unlock'|'resume'){
      if(!navigator.locks||!navigator.onLine)return;
      await navigator.locks.request(`bankeiz-wallet-enrollment:${binding.artifactSha256}:receiving`,{signal:lifetime.signal},async()=>{
        if(!navigator.onLine)return;
        const saved=await loadDevice('receiving');
        const used=saved?.walletAndroid&&saved.received;
        if(!used&&(saved?.account||saved?.claim||(!saved&&mode==='resume')))return;
        const device=!saved||used?await enrolled('receiving'):saved;
        const account=await send(endpoint,{operation:'receiver',recordSignerPublicKey,
          ...(device.walletAndroid?{walletAndroid:device.walletAndroid}:{walletWebAuthn:device.walletWebAuthn})},true) as WalletDeviceSetup['account'];
        if(!account?.payload.issuedAtKaiUPulse)throw Error('BANK_WALLET_PAIRING_INVALID');
        await persistDevice('receiving',{...device,account},device);
      });
    }
    async function prepareOffline(amountUsdCents?:string){
      if(!amountUsdCents){await setupReceiving('unlock');return null;}
      const role='funding';if(!navigator.locks||!navigator.onLine)throw Error('BANK_LOCAL_FINANCIAL_OFFLINE');
      return await navigator.locks.request(`bankeiz-wallet-enrollment:${binding.artifactSha256}:${role}`,{signal:lifetime.signal},async()=>{
        const device=await enrolled(role);
        let pending=device.pending;
        if(pending&&pending.amountUsdCents!==amountUsdCents)throw Error('BANK_WALLET_PREVIOUS_SEND_PENDING');
        if(!pending){
          const identityArtifact={artifactSha256:binding.artifactSha256,exactBytesB64u:sdk.receizBase64UrlEncode(bytes)};
          const custodian={kind:'existing-sdk-record-signer',publicKeyRawB64u:recordSignerPublicKey,
            ...(device.walletAndroid?{walletAndroid:device.walletAndroid}:{walletWebAuthn:device.walletWebAuthn})};
          const request=await send(endpoint,{operation:'prepare',amountUsdCents,walletFunding:'set-aside',identity,identityArtifact,custodian},true) as NonNullable<WalletDeviceSetup['pending']>['request'];
          if(request?.opening?.funding?.accountUserId!==uid||request.opening.funding.receizKeyId!==binding.keyId)throw Error('BANK_WALLET_SOURCE_INVALID');
          const opening=request.opening as typeof request.opening&{initialState?:{wallet?:{availableUsdCents?:string}};program?:{walletFunding?:string}};
          if(opening.initialState?.wallet?.availableUsdCents!==amountUsdCents||opening.program?.walletFunding!=='set-aside')throw Error('BANK_WALLET_SOURCE_INVALID');
          request.opening.ownerConsent=await signOwner('receiz.account-execution-consent.v1\0'+sdk.canonicalizeReceizV122(request.opening.funding));
          pending={amountUsdCents,request};await persistDevice(role,{...device,pending},device);
        }
        return readFundedPacket(await send(endpoint,{operation:'allocate',request:pending.request},true));
      });
    }
    async function readFundedPacket(result:unknown){
      const packet=result as Record<string,unknown>;
      if(packet?.schema!=='receiz.bank.wallet-funded-source.v1'||typeof packet.artifactBytesB64u!=='string')throw Error('BANK_WALLET_SOURCE_INVALID');
      const exact=sdk.receizBase64UrlDecode(packet.artifactBytesB64u);
      if(await sdk.sha256ReceizBytes(exact)!==packet.artifactSha256)throw Error('BANK_WALLET_ORIGINAL_MISMATCH');
      return exact;
    }
    const retain=async(exact:Uint8Array)=>{
      noteOpen();
      if(!deviceWallet)return storage.saveWalletFinancialOriginal(binding,exact);
      const digest=await sdk.sha256ReceizBytes(exact);
      await deviceWallet.originals.retain(digest,exact);
      noteOpen();
      return digest;
    };
    const reopen=async(digest:string)=>{
      noteOpen();
      if(!deviceWallet)return storage.loadWalletFinancialOriginal(binding,digest);
      const exact=await deviceWallet.originals.read(digest);
      noteOpen();
      if(!exact)throw Error('BANK_NOTE_EXACT_SOURCE_UNAVAILABLE');
      return exact;
    };
    fundedWalletSession=createFundedWallet({
      applicationId:BANK_APPLICATION_ID,accountUid:uid,ownerReceizId:binding.artifactOwnerReceizId,ownerKeyId:binding.keyId,
      assertOpen:noteOpen,online:()=>navigator.onLine,retain,reopen,
      originals:{
        async retain(digest,exact){noteOpen();if(await retain(exact)!==digest)throw Error('BANK_WALLET_ORIGINAL_MISMATCH');},
        async read(digest){noteOpen();try{return await reopen(digest);}catch(error){if(error instanceof Error&&error.message==='BANK_NOTE_EXACT_SOURCE_UNAVAILABLE')return null;throw error;}},
      },
      ...(deviceWallet?{store:deviceWallet.admission}:{}),
      read:()=>deviceWallet?deviceWallet.readState('funded-wallet'):storage.loadFundedWalletState(binding),
      save:(next,prior)=>deviceWallet?deviceWallet.writeState('funded-wallet',next,prior):storage.saveFundedWalletState(binding,next,prior),
      lock:walletLock,
      signOwner,prepareOffline,setupReceiving,hasCashCustody,
      walletDebitWitness:createWalletDebitWitness(binding.keyId,()=>{
        try{return typeof window==='undefined'?undefined:window.localStorage;}
        catch{return undefined;}
      }),
      async approveRemainder(value){
        const deferred=await deferredWalletSend();
        const review=await deferred.prepare(value,value.recipientLabel,true,value.split);
        const {payment}=await deferred.approve(review,review.confirmationDigest);
        if(!payment)throw Error('BANK_WALLET_QUEUE_INVALID');
        return payment;
      },
      async abandonRemainder(conversationId){
        await (await deferredWalletSend()).abandonUnexposedSplit(conversationId);
      },
      async acceptRemainder(payment){
        const inbox=await nearbyWalletReceive();
        await inbox.receive(payment,'funded');
        void inbox.resume().catch(()=>{});
      },
      async onFundingRetained(allocationId){
        if(!navigator.locks)return;
        await navigator.locks.request(`bankeiz-wallet-enrollment:${binding.artifactSha256}:funding`,{signal:lifetime.signal},async()=>{
          const saved=await loadDevice('funding');
          if(saved?.pending?.request.opening.funding.allocationId!==allocationId)return;
          const {pending:_,...device}=saved;
          await persistDevice('funding',{...device,allocationId},saved);
        });
      },
      async onWalletReceived(opening){
        if(!navigator.locks)return;
        await navigator.locks.request(`bankeiz-wallet-enrollment:${binding.artifactSha256}:receiving`,{signal:lifetime.signal},async()=>{
          const saved=await loadDevice('receiving'),offer=saved?.claim;
          if(saved?.walletAndroid&&!saved.received&&offer
            &&offer.allocationId===opening.allocationId&&offer.sourceArtifactSha256===opening.sourceArtifactSha256
            &&offer.conversationId===opening.conversationId&&offer.amountUsdCents===opening.amountUsdCents)
            await persistDevice('receiving',{...saved,received:true},saved);
        }).catch(()=>{});
      },
      readWalletCounterEvents:({credentialIdB64u,lastSignCount})=>counterJournal(credentialIdB64u).eventsAfter(lastSignCount),
      async answerOffer(offer){
        if(!navigator.locks)throw Error('BANK_WALLET_DEVICE_REQUIRED');
        return await navigator.locks.request(`bankeiz-wallet-enrollment:${binding.artifactSha256}:receiving`,{signal:lifetime.signal},async()=>{
        const saved=await loadDevice('receiving');
        if(saved?.walletAndroid){
          const android=bankAndroidWalletHardware(),approve=walletBrowser.approveBankAndroidWalletOffer;
          if(!android||!approve||!saved.account||saved.claim&&JSON.stringify(saved.claim)!==JSON.stringify(offer))
            throw Error('BANK_WALLET_DEVICE_REQUIRED');
          const {account,walletAndroid}=saved;
          const approval=await approve({walletAndroid,fundedAtKaiUPulse:account.payload.issuedAtKaiUPulse,
            offer:{applicationId:offer.applicationId,sourceArtifactSha256:offer.sourceArtifactSha256,allocationId:offer.allocationId,
              conversationId:offer.conversationId,recipientUserId:uid,recipientKeyId:binding.keyId,recipientRecordSignerPublicKey:recordSignerPublicKey,amountUsdCents:offer.amountUsdCents},
            async signOwner(challenge){
              if(saved.receiveConsent)return saved.receiveConsent;
              const receiveConsent=await signOwner(challenge);
              await persistDevice('receiving',{...saved,claim:offer,receiveConsent},saved);
              return receiveConsent;
            },
            assert(request){noteOpen();return android.sign(request);},
          });
          return {schema:'bankeiz.wallet.answer.v1' as const,offer,recipientUserId:uid,scannedRecipient:{account,identity,
            custodian:{kind:'existing-sdk-record-signer',publicKeyRawB64u:recordSignerPublicKey,walletAndroid},...approval}};
        }
        const shared=offer.walletCounterMode==='device';
        // A legacy claim has already used a different assertion contract.
        if(!saved?.account||saved.walletCounterMode&&!shared||saved.claim&&(shared||JSON.stringify(saved.claim)!==JSON.stringify(offer)))throw Error('BANK_WALLET_DEVICE_REQUIRED');
        let device=saved;
        if(shared&&!saved.walletCounterMode){
          device={...saved,walletCounterMode:'device'};
          await persistDevice('receiving',device,saved);
        }
        const account=saved.account,{platformAttestationCertificate:cert}=device.walletWebAuthn;
        const offerRef=shared?await sdk.sha256ReceizBytes(new TextEncoder().encode(sdk.canonicalizeReceizV122(offer))):null;
        type ReceiveOffer=Readonly<{consent:Awaited<ReturnType<typeof signOwner>>;signCount:string}>;
        let storedOffer=offerRef?await loadReceiveOffer(offerRef) as ReceiveOffer|null:null;
        const approval=await walletBrowser.approveBankFinancialWalletOffer({walletWebAuthn:device.walletWebAuthn,
          fundedAtKaiUPulse:account.payload.issuedAtKaiUPulse,
          ...(offerRef?{async readNextSignCount({credentialIdB64u,lastSignCount}){
            return storedOffer?.signCount??counterJournal(credentialIdB64u).nextSignCount(lastSignCount);
          }}:{}),
          async signOwner(challenge,signCount){
            if(offerRef){
              if(storedOffer)return storedOffer.consent;
              if(!signCount)throw Error('BANK_WALLET_PAIRING_INVALID');
              const consent=await signOwner(challenge);
              storedOffer={consent,signCount};
              await saveReceiveOffer(offerRef,storedOffer);
              return consent;
            }
            if(device.receiveConsent)return device.receiveConsent;
            const receiveConsent=await signOwner(challenge);
            const next={...device,claim:offer,receiveConsent};await persistDevice('receiving',next,device);device=next;
            return receiveConsent;
          },
          offer:{applicationId:offer.applicationId,sourceArtifactSha256:offer.sourceArtifactSha256,allocationId:offer.allocationId,
            conversationId:offer.conversationId,recipientUserId:uid,recipientKeyId:binding.keyId,recipientRecordSignerPublicKey:recordSignerPublicKey,amountUsdCents:offer.amountUsdCents},
          async assert(request,header,verify){
            if(header&&verify)return counterJournal(request.credentialIdB64u).assert(request,header,async()=>({
              ...await verify(await walletBrowser.assertBankFinancialWalletDevice({...request,origin:cert.origin,rpId:cert.rpId})),
              credentialIdB64u:request.credentialIdB64u,
            }));
            const ref=await sdk.sha256ReceizBytes(new TextEncoder().encode(request.challengeB64u));
            const saved=await loadAssertion(ref);if(saved)return saved;
            const assertion={...await walletBrowser.assertBankFinancialWalletDevice({...request,origin:cert.origin,rpId:cert.rpId}),credentialIdB64u:request.credentialIdB64u};
            await saveAssertion(ref,assertion);return assertion;
          },
        });
        return {schema:'bankeiz.wallet.answer.v1' as const,offer,recipientUserId:uid,scannedRecipient:{account,identity,
          custodian:{kind:'existing-sdk-record-signer',publicKeyRawB64u:recordSignerPublicKey,walletWebAuthn:device.walletWebAuthn},...approval}};
        });
      },
      async signRecord(exact){noteOpen();return new Uint8Array(await crypto.subtle.sign('Ed25519',enrollment.privateKey,exact.slice().buffer));},
      bindAndroidWalletDevice(device){
        if(device.keyId!==binding.keyId||device.signerPublicKey!==recordSignerPublicKey||device.origin!==location.origin)
          throw Error('BANK_WALLET_DEVICE_MISMATCH');
        return request=>{
          noteOpen();
          const android=bankAndroidWalletHardware();
          if(!android)throw Error('BANK_WALLET_DEVICE_REQUIRED');
          return android.sign(request);
        };
      },
      bindWalletDevice(device,assert){
        if(device.keyId!==binding.keyId||device.signerPublicKey!==enrollment.cert.subjectPublicKeyRawB64u||device.origin!==location.origin)
          throw Error('BANK_WALLET_DEVICE_MISMATCH');
        return async (request,header)=>{
          noteOpen();
          if(header){
            if(!device.sharedWalletCounter||device.credentialIdB64u!==request.credentialIdB64u)throw Error('BANK_WALLET_DEVICE_MISMATCH');
            const {credentialIdB64u:_credential,...assertion}=await counterJournal(request.credentialIdB64u).assert(request,header,async()=>({
              ...await assert(request),credentialIdB64u:request.credentialIdB64u,
            }));
            return assertion;
          }
          const ref=await sdk.sha256ReceizBytes(new TextEncoder().encode(request.challengeB64u));
          const cached=(await loadAssertion(ref));
          if(cached)return cached;
          const assertion=await assert(request);
          await saveAssertion(ref,assertion);
          return assertion;
        };
      },
      async findSource(){
        const result=await send(endpoint,{operation:'source',signerPublicKey:enrollment.cert.subjectPublicKeyRawB64u},false);
        return result?readFundedPacket(result):null;
      },
      async resolveDestination(recipient){
        const result=await send(endpoint,{operation:'destination',recipient},true,true) as import('./funded-wallet').WalletDestination|null;
        if(result===null)return null;
        if(typeof result.payload?.accountUserId!=='string'||typeof result.payload.ownerReceizId!=='string'||!result.signature)
          throw Error('BANK_WALLET_RECIPIENT_MISMATCH');
        return result;
      },
      publish:(allocationId,payload)=>send(endpoint,{operation:'publish',allocationId,payload},true),
      async publishOwnerRelease({allocationId,original,financialOriginals}){
        const result=await send(endpoint,{operation:'release',allocationId,payload:{artifactBytesB64u:sdk.receizBase64UrlEncode(original),
          ...(financialOriginals?{financialOriginalsB64u:financialOriginals.map(sdk.receizBase64UrlEncode)}:{})}},true) as {status?:string;artifactSha256?:string};
        if(result?.status==='released'&&result.artifactSha256===await sdk.sha256ReceizBytes(original)&&navigator.locks){
          await navigator.locks.request(`bankeiz-wallet-enrollment:${binding.artifactSha256}:funding`,{signal:lifetime.signal},async()=>{
            const saved=await loadDevice('funding');
            if(saved?.allocationId===allocationId||saved?.pending?.request.opening.funding.allocationId===allocationId)
              await persistDevice('funding',null,saved);
          });
        }
        return result;
      },
      publishPeerRelease:({walletProof,releaseOriginal,financialOriginals})=>send(endpoint+'/peer-release',{walletProofB64u:sdk.receizBase64UrlEncode(walletProof),releaseOriginalB64u:sdk.receizBase64UrlEncode(releaseOriginal),
        ...(financialOriginals?{financialOriginalsB64u:financialOriginals.map(sdk.receizBase64UrlEncode)}:{})},true),
      async findWalletRecovery(reference){
        const response=await send(endpoint+'/peer-release',{operation:'history',...reference},false) as Record<string,unknown>|null;
        if(response?.schema!=='receiz.bank.wallet-history.v1'||response.sourceArtifactSha256!==reference.sourceArtifactSha256)return null;
        return typeof response.walletProofB64u==='string'?sdk.receizBase64UrlDecode(response.walletProofB64u):null;
      },
      publishSentWalletProof:proof=>send(endpoint+'/peer-release',{
        operation:'sync-sent',walletProofB64u:sdk.receizBase64UrlEncode(proof),
      },true),
      publishPeerPayment:({walletProof,receivingAllocationId})=>send(endpoint+'/peer-release',{
        operation:'sync',walletProofB64u:sdk.receizBase64UrlEncode(walletProof),receivingAllocationId,
      },true),
    });
    return fundedWalletSession;
  })().catch(error=>{fundedWalletPromise=undefined;throw error;});
  const openWalletSend=(nonce?:string,onInterrupted?:()=>void)=>import('./wallet-send').then(({createWalletSend})=>createWalletSend({
    ownerReceizId:binding.artifactOwnerReceizId,assertOpen:noteOpen,onInterrupted,
    onRecorded:recordConnectedWalletResponse,
    afterRecorded:async(_response,uid)=>announceConnectedWalletRecord(uid),
    assertNoOtherPending:assertWalletSendReady,
    store:{read:()=>loadWalletSendState(binding,nonce),write:(next,previous)=>saveWalletSendState(binding,next,previous,nonce)},
    connect:async readOnly=>{const connected=await connectClient(readOnly?BANK_READ_SCOPES:BANK_WALLET_SEND_SCOPES,readOnly?BANK_READ_CONSENT:BANK_WALLET_SEND_CONSENT);noteOpen();const account=clientAccounts.get(connected);if(!account)throw Error('BANK_WALLET_IDENTITY_CHANGED');return{client:connected,accountUid:account.accountUid};},
    lock:async operation=>withAccountExecutionLock(async()=>await navigator.locks.request(`receiz-bank-notes:${binding.keyId}`,{signal:lifetime.signal},operation)),
    ...(!nonce?{funding:{begin:(amount,referenceId,context)=>beginCardDeposit(amount,true,referenceId,context),check:(checkout,beforeCredit)=>checkCardDeposit(checkout,beforeCredit)}}:{}),
  }));
  let walletSendPromise:Promise<import('./wallet-send').WalletSend>|undefined;
  const walletSend=()=>walletSendPromise??=openWalletSend().catch(error=>{walletSendPromise=undefined;throw error;});
  let deferredWalletSendPromise:Promise<import('./wallet-send-deferred').DeferredWalletSend>|undefined;
  const deferredWalletSend=()=>deferredWalletSendPromise??=import('./wallet-send-deferred').then(({createDeferredWalletSend})=>createDeferredWalletSend({
    retry:paymentRetry(lifetime.signal,async()=>{await (await deferredWalletSend()).resume(true);}),
    account:()=>{
      noteOpen();
      const wallet=knownWallet?.wallet;
      const uid=accountUid??carriedAccountUid??wallet?.userId;
      return uid?{accountUid:uid,availableUsdCents:wallet?.userId===uid?wallet.totalUsdCents:null}:null;
    },
    online:()=>!lifetime.signal.aborted&&navigator.onLine!==false,
    store:{read:()=>loadDeferredWalletSends(binding),write:(next,previous)=>saveDeferredWalletSends(binding,next,previous)},
    lock:async work=>{
      noteOpen();
      if(!navigator.locks)throw Error('BANK_EXECUTION_DEVICE_LOCK_REQUIRED');
      return navigator.locks.request(`bankeiz-wallet-deferred:${binding.artifactSha256}`,{signal:lifetime.signal},work);
    },
    async signNearby(review){
      noteOpen();
      const {signNearbyWalletPayment}=await import('./wallet-nearby-consent');
      return signNearbyWalletPayment({applicationId:BANK_APPLICATION_ID,senderUserId:review.accountUid,
        recipientUserId:review.recipientUserId,clientNonce:review.clientNonce,amountUsdCents:review.amountUsdCents,
        ...(review.split?{split:review.split}:{}),note:review.note??null,kaiUPulse:String(sdk.receizKaiNow().uPulse),keyId:binding.keyId,
        alg:keyFile.alg,publicKeyRawB64u:keyFile.crypto.publicKeyRawB64u},
        challengeB64Url=>sdk.signReceizIdentityLoginProof({keyFile,passphrase:phrase,challengeB64Url}));
    },
    async deliver(entry){
      if(entry.payment){
        const connected=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT);
        noteOpen();
        if(clientAccounts.get(connected)?.accountUid!==entry.accountUid)throw Error('BANK_WALLET_IDENTITY_CHANGED');
        const raw=await connected.request('/api/connect/transfers?clientNonce='+encodeURIComponent(entry.clientNonce),{method:'GET'});
        const {readNearbyWalletOriginal}=await import('./wallet-nearby-receive');
        const record=await readNearbyWalletOriginal(entry.payment,raw);
        const storage=await import('./identity-vault');
        if(await storage.loadWalletOriginal(binding,record.transferId)==null)
          await storage.saveWalletOriginal(binding,record.transferId,raw,null);
        return 'recorded';
      }
      let interrupted=false;
      const payment=await openWalletSend(entry.clientNonce,()=>{interrupted=true;});
      let result=await payment.resumeDeferred(entry.clientNonce);
      if(!result){
        const review=await payment.prepare({recipient:entry.recipientUserId,amountUsdCents:entry.amountUsdCents,note:entry.note},{clientNonce:entry.clientNonce});
        if(review.accountUid!==entry.accountUid)throw Error('BANK_WALLET_IDENTITY_CHANGED');
        result=await payment.execute(review,review.digest);
      }
      return result.status==='recorded'||result.status==='not-sent'?result.status:interrupted?'interrupted':'unknown';
    },
  })).catch(error=>{deferredWalletSendPromise=undefined;throw error;});
  let nearbyWalletReceivePromise:Promise<import('./wallet-nearby-receive').NearbyWalletReceive>|undefined;
  const nearbyWalletReceive=()=>nearbyWalletReceivePromise??=import('./wallet-nearby-receive').then(({createNearbyWalletReceive})=>createNearbyWalletReceive({
    retry:paymentRetry(lifetime.signal,async()=>{await (await nearbyWalletReceive()).resume(true);}),
    applicationId:BANK_APPLICATION_ID,
    accountUid:()=>{noteOpen();return receivingUid();},
    online:()=>!lifetime.signal.aborted&&navigator.onLine!==false,
    store:{read:()=>loadNearbyWalletReceipts(binding),write:(next,previous)=>saveNearbyWalletReceipts(binding,next,previous)},
    lock:async work=>{
      noteOpen();
      if(!navigator.locks)throw Error('BANK_EXECUTION_DEVICE_LOCK_REQUIRED');
      return await navigator.locks.request(`bankeiz-wallet-nearby-receive:${binding.artifactSha256}`,{signal:lifetime.signal},work);
    },
    async confirm(payment){
      const connected=await connectClient(BANK_WALLET_SEND_SCOPES,BANK_WALLET_SEND_CONSENT);
      noteOpen();
      if(clientAccounts.get(connected)?.accountUid!==payment.recipientUserId)throw Error('BANK_WALLET_IDENTITY_CHANGED');
      const conversation=await connected.request('/api/chat/conversations',{method:'POST',body:{
        kind:'dm',participantUserIds:[payment.senderUserId],participantEmails:[],aiAgentIds:[],defaultAiId:null,title:null,
      }}) as {ok?:boolean;conversation?:{id?:string}};
      noteOpen();
      if(conversation.ok!==true||!conversation.conversation?.id)throw Error('BANK_WALLET_NEARBY_CONFIRMATION_PENDING');
      return connected.request('/api/connect/transfers',{method:'POST',body:{
        conversationId:conversation.conversation.id,nearbyPayment:payment,
      }});
    },
    onRecorded:()=>{
      if(lifetime.signal.aborted)return;
      walletRevision++;
      announceConnectedWalletRecord(receivingUid());
    },
  })).catch(error=>{nearbyWalletReceivePromise=undefined;throw error;});
  let hostedCheckoutPromise:Promise<import('./hosted-checkout').HostedCheckoutController>|undefined,checkoutController:import('./hosted-checkout').HostedCheckoutController|undefined;
  const hostedCheckout=()=>hostedCheckoutPromise??=Promise.all([import('./hosted-checkout'),import('./checkout-notes')]).then(([{createHostedCheckout},{createCheckoutNotes}])=>{
    noteOpen();const notes=createCheckoutNotes({identity:{offlineNotes},storeSource:bytes=>saveOfflineNoteBlob(binding,bytes),restoreSource:digest=>loadOfflineNoteBlob(binding,digest),assertCurrent:noteOpen});
    checkoutController=createHostedCheckout({identityDigest:binding.artifactSha256,assertCurrent:noteOpen,checkFixedSale:async sale=>(await import('./counter/transport')).publicCounterRequestStatus(sale),walletSend,notes,readWallet,store:{read:()=>loadHostedCheckoutState(binding),write:(next,previous)=>saveHostedCheckoutState(binding,next,previous)},lock:async work=>{if(!navigator.locks)throw Error('BANK_EXECUTION_DEVICE_LOCK_REQUIRED');return await navigator.locks.request(`receiz-bank-checkout:${binding.artifactSha256}`,{signal:lifetime.signal},work);}});return checkoutController;
  }).catch(error=>{hostedCheckoutPromise=undefined;throw error;});
  let originalPurchasePromise:Promise<import('./original-checkout').OriginalPurchaseClient>|undefined;
  const getOriginalPurchase=()=>originalPurchasePromise??=import('./original-checkout').then(({createOriginalPurchaseClient})=>createOriginalPurchaseClient(async path=>{
    noteOpen();
    const connected=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT),fetch=clientFetches.get(connected);
    noteOpen();if(!fetch)throw Error('ORIGINAL_PURCHASE_ACCOUNT_REQUIRED');
    const response=await fetch(path);
    noteOpen();return response;
  }));
  const paidBookingControllers=new Set<import('./paid-booking').PaidBookingController>();
  const paidBooking=async(value:{username:string;options?:URLSearchParams})=>{
    noteOpen();const [api,checkout,{createPaidBooking}]=await Promise.all([organizer(),hostedCheckout(),import('./paid-booking')]);noteOpen();
    if(!organizerRequest)throw Error('ORGANIZER_TRANSPORT_UNAVAILABLE');const uid=api.accountUid;
    const controller=createPaidBooking({...value,accountUid:uid,checkout,request:organizerRequest,assertCurrent:()=>{noteOpen();if((accountUid??carriedAccountUid??knownWallet?.wallet.userId)!==uid)throw Error('PAID_BOOKING_IDENTITY_CHANGED');}});
    paidBookingControllers.add(controller);return controller;
  };
  let merchantPromise:Promise<import('./merchant-counter').MerchantCounterController>|undefined,merchantController:import('./merchant-counter').MerchantCounterController|undefined;
  const merchantCounter=()=>merchantPromise??=Promise.all([import('./merchant-counter'),import('./merchant-receive'),prepareReceivingUsername()]).then(async([{createMerchantCounter},{createMerchantReceive,readMerchantResponse},username])=>{
    noteOpen();const current=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT),bound=clientAccounts.get(current);if(!bound||bound.applicationId!==BANK_APPLICATION_ID)throw Error('MERCHANT_ACCOUNT_MISMATCH');const uid=bound.accountUid;
    const receive=createMerchantReceive({accountUid:uid,request:async(path,signal)=>{noteOpen();signal.throwIfAborted();const connected=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT);noteOpen();if(clientAccounts.get(connected)?.accountUid!==uid)throw Error('MERCHANT_ACCOUNT_MISMATCH');const send=clientFetches.get(connected);if(!send)throw Error('MERCHANT_RECEIVING_UNAVAILABLE');return readMerchantResponse(await send(path,{method:'GET',signal:AbortSignal.any([signal,lifetime.signal])}));}});
    let counterTransport:Promise<import('./counter/controller').CounterCatalogTransport>|undefined;
    const registerTransport=()=>counterTransport??=(async()=>{const {createCounterCatalogTransport}=await import('./counter/transport');return createCounterCatalogTransport(async(path,init)=>{noteOpen();const connected=await connectClient(BANK_ORGANIZER_SCOPES,'Manage my Counter offerings, stock and checkout requests inside Bankeiz. Changes stay with my open Receiz ID and do not authorize payments.');noteOpen();if(clientAccounts.get(connected)?.accountUid!==uid)throw Error('MERCHANT_ACCOUNT_MISMATCH');return connected.request(path,init as never);},uid);})();
    merchantController=createMerchantCounter({identityDigest:binding.artifactSha256,accountUid:uid,username,lifecycle:{open:async request=>{await(await registerTransport()).open({request,cart:null,expectedRevision:0});},cancel:async request=>{const result=await(await registerTransport()).cancel(request);if(result.status!=='paid'&&result.status!=='cancelled')throw Error('Checkout closure is unconfirmed. Check it before retrying.');return result.status;}},createRegister:async(checkout,recoverRequests)=>{const [{createCounterRegister},{counterRegisterStore},remote]=await Promise.all([import('./counter/controller'),import('./counter/store'),registerTransport()]);noteOpen();return createCounterRegister({identityDigest:binding.artifactSha256,accountUid:uid,username,assertCurrent:noteOpen,remote,media:{read:ref=>loadOfflineNoteBlob(binding,ref),write:bytes=>saveOfflineNoteBlob(binding,bytes)},store:counterRegisterStore(binding),checkout,recoverRequests});},archive:{retain:bytes=>saveOfflineNoteBlob(binding,bytes),restore:ref=>loadOfflineNoteBlob(binding,ref)},assertCurrent:noteOpen,receive,store:{read:()=>loadMerchantCounterState(binding),write:(next,previous)=>saveMerchantCounterState(binding,next,previous)},lock:async work=>{if(!navigator.locks)throw Error('BANK_EXECUTION_DEVICE_LOCK_REQUIRED');return await navigator.locks.request(`receiz-bank-counter:${binding.artifactSha256}`,{signal:lifetime.signal},work);}});return merchantController;
  }).catch(error=>{merchantPromise=undefined;throw error;});
  let portfolioPromise:Promise<MarketPortfolioClient>|undefined,portfolioView:MarketPortfolio|null=null,portfolioSeedUid:string|null=null,portfolioStored:unknown=savedPortfolio;
  const knownMarketPortfolio=()=>{
    const uid=accountUid??carriedAccountUid??knownWallet?.wallet.userId??keyFile.owner.uid;
    if(uid&&portfolioSeedUid!==uid){portfolioSeedUid=uid;portfolioView=readSealedMarketPortfolio(localHistory,uid);try{const retained=parseMarketPortfolio(portfolioStored,uid);if(!portfolioView||Date.parse(retained.observedAt)>=Date.parse(portfolioView.observedAt))portfolioView=retained;}catch{/* Same-owner encrypted retention only. */}}
    // Only the fresh-creation caller can project its verified empty genesis.
    // The continued account is the same new identity; restore never enters here.
    if(uid&&!portfolioView&&freshAccountCreation&&carriedWallet?.source==='account-genesis')portfolioView={schema:'bankeiz.market-portfolio.v1',authority:'market-observation',accountUid:uid,observedAt:carriedWallet.observedAt,source:'sealed-head',positions:[],trades:[]};
    return portfolioView;
  };
  const marketPortfolio=()=>portfolioPromise??=(async()=>{
    noteOpen();let uid:string|undefined=accountUid??carriedAccountUid??knownWallet?.wallet.userId??keyFile.owner.uid;
    if(!accountUid&&!knownWallet?.wallet.userId||!uid||uid.startsWith('receiz_device_')){const current=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT);noteOpen();uid=clientAccounts.get(current)?.accountUid;}
    if(!uid||uid.startsWith('receiz_device_'))throw Error('MARKET_PORTFOLIO_ACCOUNT_REQUIRED');
    const ownerUid=uid,initial=knownMarketPortfolio();
    const api=createMarketPortfolio({accountUid:ownerUid,initial:initial?.accountUid===ownerUid?initial:null,assertOpen:noteOpen,request:async()=>{const current=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT);noteOpen();if(clientAccounts.get(current)?.accountUid!==ownerUid)throw Error('MARKET_PORTFOLIO_ACCOUNT_MISMATCH');return current.request('/api/connect/market/portfolio',{method:'GET'});},save:async next=>{noteOpen();await saveMarketPortfolioState(binding,next,portfolioStored);portfolioStored=next;}});
    portfolioSeedUid=ownerUid;portfolioView=api.known();api.subscribe(()=>{portfolioView=api.known();publishOpenPortfolio(binding.artifactSha256,portfolioView);});return api;
  })().catch(cause=>{portfolioPromise=undefined;throw cause;});
  let certificatesPromise:Promise<import('./share-certificates').ShareCertificates>|undefined;
  const pendingOwnershipShare=async()=>{
    noteOpen();const [{readOwnershipShareCheckpoint},{loadOwnershipShareState}]=await Promise.all([import('./ownership-share-transfer'),import('./identity-vault')]);
    const state=await loadOwnershipShareState(binding);noteOpen();
    return readOwnershipShareCheckpoint(state,binding.artifactSha256)?.current.status==='submitted';
  };
  let ownershipSharesPromise:Promise<import('./ownership-share-transfer').OwnershipShareTransfer>|undefined;
  const ownershipShares=()=>ownershipSharesPromise??=Promise.all([import('./ownership-share-transfer'),import('./identity-vault')]).then(async([{createOwnershipShareTransfer},storage])=>{
    noteOpen();let uid=accountUid??carriedAccountUid??knownWallet?.wallet.userId;
    if(!uid){const current=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT);noteOpen();uid=clientAccounts.get(current)?.accountUid;}
    if(!uid)throw Error('OWNERSHIP_ACCOUNT_REQUIRED');const ownerUid=uid;
    return createOwnershipShareTransfer({identityDigest:binding.artifactSha256,accountUid:ownerUid,keyId:binding.keyId,receizId:binding.artifactOwnerReceizId,assertOpen:noteOpen,
      store:{read:()=>storage.loadOwnershipShareState(binding),write:(next,previous)=>storage.saveOwnershipShareState(binding,next,previous)},
      archive:{retain:exact=>saveOfflineNoteBlob(binding,exact),restore:ref=>loadOfflineNoteBlob(binding,ref)},
      lock:async work=>{if(!navigator.locks)throw Error('BANK_EXECUTION_DEVICE_LOCK_REQUIRED');return navigator.locks.request(`receiz-bank-ownership:${binding.artifactSha256}`,{signal:lifetime.signal},work);},
      sign:async challengeB64Url=>{await prepareTransport();noteOpen();return unsigned.identity.signLoginProof({keyFile:transportKeyFile,passphrase:transportPhrase,challengeB64Url});},
      request:async(action,body)=>{const readOnly=action==='recover'||action==='source',current=await connectClient(readOnly?[...BANK_READ_SCOPES,'receiz:domains.read']:BANK_NATIVE_SCOPES,readOnly?BANK_READ_CONSENT:BANK_NATIVE_CONSENT);noteOpen();if(clientAccounts.get(current)?.accountUid!==ownerUid)throw Error('OWNERSHIP_ACCOUNT_MISMATCH');return current.request(`/api/connect/vault/market-shares/${action}?applicationId=${encodeURIComponent(BANK_APPLICATION_ID)}`,{method:'POST',body});},
      afterAccepted:async(_result,remaining,before)=>{noteOpen();const portfolio=await marketPortfolio();if(!portfolio.adoptTransferred(before,remaining))portfolio.invalidate();},
    });
  }).catch(error=>{ownershipSharesPromise=undefined;throw error;});
  const shareCertificates=()=>certificatesPromise??=Promise.all([import('./share-certificates'),import('./identity-vault')]).then(([{createShareCertificates},storage])=>createShareCertificates({
    identityDigest:binding.artifactSha256,assertOpen:noteOpen,
    guard:async()=>{if(hasLocalWalletHead())throw Error('BANK_WALLET_LOCAL_HEAD_REQUIRED');await assertNoOtherPending();if(await(await offlineNotes()).pending())throw Error('BANK_NOTE_ATTEMPT_PENDING');await assertWalletSendCustody(binding);},
    lock:async operation=>withAccountExecutionLock(async()=>await navigator.locks.request(`receiz-bank-notes:${binding.keyId}`,{signal:lifetime.signal},operation)),
    store:{read:()=>storage.loadShareCertificateState(binding),write:(next,previous)=>storage.saveShareCertificateState(binding,next,previous)},
    archive:{retain:bytes=>saveOfflineNoteBlob(binding,bytes),restore:ref=>loadOfflineNoteBlob(binding,ref)},
    connect:async readOnly=>{const current=await connectClient(readOnly?BANK_MARKET_READ_SCOPES:BANK_MARKET_TRADE_SCOPES,readOnly?BANK_MARKET_READ_CONSENT:BANK_MARKET_CONSENT),account=clientAccounts.get(current),fetch=clientFetches.get(current);noteOpen();if(!account||!fetch)throw Error('CERTIFICATE_ACCOUNT_REQUIRED');return{accountUid:account.accountUid,fetch};},
    afterRecorded:async operation=>{if(lifetime.signal.aborted)return;walletRevision++;const api=await marketPortfolio();api.invalidate();dispatchEvent(new CustomEvent('bankeiz:wallet-send-recorded',{detail:{identityDigest:binding.artifactSha256,accountUid:accountUid}}));dispatchEvent(new CustomEvent('bankeiz:market-shares-changed',{detail:{clientNonce:operation.clientNonce}}));},
  })).catch(error=>{certificatesPromise=undefined;throw error;});
  let marketTradePromise:Promise<import('./market-trade').MarketTrade>|undefined;
  const marketTrade=()=>marketTradePromise??=import('./market-trade').then(({createMarketTrade})=>createMarketTrade({
    ownerReceizId:binding.artifactOwnerReceizId,assertOpen:noteOpen,
    onRecorded:async(_uid,original)=>{if(!lifetime.signal.aborted){walletRevision++;const api=await marketPortfolio();noteOpen();api.adoptRecorded(original);}},
    afterRecorded:async(uid)=>{if(!lifetime.signal.aborted){try{const api=await marketPortfolio();noteOpen();api.invalidate();}finally{if(!lifetime.signal.aborted)dispatchEvent(new CustomEvent('bankeiz:wallet-send-recorded',{detail:{identityDigest:binding.artifactSha256,accountUid:uid}}));}}},
    assertNoOtherPending:async (checkedMarket,snapshot)=>{if(hasLocalWalletHead())throw Error('BANK_WALLET_LOCAL_HEAD_REQUIRED');await assertNoOtherPending(true,undefined,{state:checkedMarket,snapshot});if(await(await offlineNotes()).pending())throw Error('BANK_NOTE_ATTEMPT_PENDING');await assertWalletSendCustody(binding);if(hasLocalWalletHead())throw Error('BANK_WALLET_LOCAL_HEAD_REQUIRED');},
    store:{read:()=>loadMarketTradeState(binding),snapshot:()=>loadExecutionGuardStates(binding),write:(next,previous)=>saveMarketTradeState(binding,next,previous)},
    connect:async readOnly=>{const connected=await connectClient(readOnly?BANK_MARKET_READ_SCOPES:BANK_MARKET_TRADE_SCOPES,readOnly?BANK_MARKET_READ_CONSENT:BANK_MARKET_CONSENT);noteOpen();const account=clientAccounts.get(connected);if(!account)throw Error('BANK_MARKET_IDENTITY_CHANGED');return{client:connected,accountUid:account.accountUid};},
    lock:async operation=>withAccountExecutionLock(async()=>await navigator.locks.request(`receiz-bank-notes:${binding.keyId}`,{signal:lifetime.signal},operation)),
  })).catch(error=>{marketTradePromise=undefined;throw error;});
  let nativePaymentsPromise: Promise<ReturnType<typeof import('./native-payment').createNativePayments>> | undefined;
  const nativePayments = () => nativePaymentsPromise ??= import('./native-payment').then(({createNativePayments})=>createNativePayments({
    ownerReceizId:binding.artifactOwnerReceizId,keyId:binding.keyId,
    assertNoOtherPending,
    assertOpen:()=>{if(lifetime.signal.aborted)throw Error('BANK_EXECUTION_IDENTITY_CLOSED');},
    store:{read:()=>loadNativePaymentState(binding),write:(value,expected)=>saveNativePaymentState(binding,value,expected)},
    sign:async challengeB64Url=>{await prepareTransport();return unsigned.identity.signLoginProof({keyFile:transportKeyFile,passphrase:transportPhrase,challengeB64Url});},
    request:async(path,body,readOnly)=>{const applicationId=readOnly?new URL(path,'https://receiz.com').searchParams.get('applicationId'):BANK_APPLICATION_ID;if(!isBankNativeApplicationId(applicationId))throw Error('BANK_PAYMENT_APPLICATION_MISMATCH');const connected=await connectClient(readOnly?BANK_RECOVERY_SCOPES:BANK_NATIVE_SCOPES,readOnly?BANK_RECOVERY_CONSENT:BANK_NATIVE_CONSENT,applicationId);if(lifetime.signal.aborted)throw Error('BANK_EXECUTION_IDENTITY_CLOSED');return connected.request(path,{method:'POST',body});},
    lock:async operation=>{if(!navigator.locks)throw Error('BANK_EXECUTION_DEVICE_LOCK_REQUIRED');return navigator.locks.request(`receiz-bank-execution:${binding.artifactSha256}`,{signal:lifetime.signal},operation);},
  })).catch(error=>{nativePaymentsPromise=undefined;throw error;});
  const assetRecoveryListeners = new Set<(operationId: string, outcome: import('./bank-execution-recovery').BankRecoveryOutcome) => void>();
  let assetRecoveryPending: Promise<void> | undefined, assetRecoveryRetry: ReturnType<typeof setTimeout> | undefined;
  function resumeHeldAssetExecution() {
    if (lifetime.signal.aborted || navigator.onLine === false || assetRecoveryPending) return;
    const work = (async () => {
      const saved = await loadNativeAssetState(binding);
      noteOpen();
      if ((saved as {current?:{state?:unknown}} | null)?.current?.state !== 'unknown') return;
      const startedAt = BigInt(sdk.receizKaiNow().uPulse);
      const result = await (await nativeAssets()).resumeUnknown();
      noteOpen();
      if (!result) return;
      if (result.outcome.status !== 'unknown') {
        clearTimeout(assetRecoveryRetry);
        assetRecoveryRetry = undefined;
        for (const listener of assetRecoveryListeners) listener(result.operationId, result.outcome);
        return;
      }
      // An unused nonce can be fenced after its signed terms expire. Retry
      // that exact ticket once at expiry, with no network work for other users.
      const expiry = BigInt(result.expiresAtKaiUPulse), now = BigInt(sdk.receizKaiNow().uPulse);
      if (!assetRecoveryRetry && expiry > startedAt) {
        const milliseconds = Number(epochMsFromPulse((expiry + 999_999n) / 1_000_000n) - epochMsFromPulse(now / 1_000_000n));
        assetRecoveryRetry = setTimeout(() => {
          assetRecoveryRetry = undefined;
          resumeHeldAssetExecution();
        }, Math.max(0, milliseconds));
      }
    })().catch(() => {});
    assetRecoveryPending = work;
    void work.finally(() => { if (assetRecoveryPending === work) assetRecoveryPending = undefined; });
  }
  let nativeAssetsPromise: Promise<ReturnType<typeof import('./native-asset').createNativeAssets>> | undefined;
  const nativeAssets = () => nativeAssetsPromise ??= import('./native-asset').then(({createNativeAssets})=>createNativeAssets({
    onCommitted:connected=>{
      if(connected){
        connectedCurrencyReceipts.invalidate();
        globalThis.dispatchEvent?.(new Event('bankeiz:currency-receipts'));
      }
      heldSourceView.invalidate();
      scheduleNativeHoldingsRefresh(true);
    },
    onUnconfirmed:()=>{if(typeof window!=='undefined')queueMicrotask(resumeHeldAssetExecution);},
    ownerReceizId:binding.artifactOwnerReceizId,keyId:binding.keyId,
    assertNoOtherPending,
    assertOpen:()=>{if(lifetime.signal.aborted)throw Error('BANK_EXECUTION_IDENTITY_CLOSED');},
    store:{read:()=>loadNativeAssetState(binding),write:(value,expected)=>saveNativeAssetState(binding,value,expected)},
    sign:async challengeB64Url=>{await prepareTransport();noteOpen();return unsigned.identity.signLoginProof({keyFile:transportKeyFile,passphrase:transportPhrase,challengeB64Url});},
    request:async(path,body,readOnly)=>{const applicationId=readOnly?new URL(path,'https://receiz.com').searchParams.get('applicationId'):BANK_APPLICATION_ID;if(!isBankNativeApplicationId(applicationId))throw Error('BANK_ASSET_APPLICATION_MISMATCH');const connected=await connectClient(readOnly?[...BANK_READ_SCOPES,...BANK_RECOVERY_SCOPES]:BANK_NATIVE_SCOPES,readOnly?BANK_RECOVERY_CONSENT:BANK_NATIVE_CONSENT,applicationId);noteOpen();return connected.request(path,{method:'POST',body});},
    lock:async operation=>{if(!navigator.locks)throw Error('BANK_EXECUTION_DEVICE_LOCK_REQUIRED');return navigator.locks.request(`receiz-bank-execution:${binding.artifactSha256}`,{signal:lifetime.signal},operation);},
  })).catch(error=>{nativeAssetsPromise=undefined;throw error;});
  const connectedCurrencyReceipts=createHeldSourceView({
    assertOpen:noteOpen,
    read:async()=>(await nativeAssets()).readConnectedCurrencyReceipts(),
  });
  let originalPiecesPromise:Promise<import('./original-pieces').OriginalPieces>|undefined;
  const originalPieces=()=>originalPiecesPromise??=Promise.all([import('./original-pieces'),import('./identity-vault')]).then(([module,custody])=>module.createOriginalPieces({
    binding:{...binding,alg:keyFile.alg},assertOpen:noteOpen,proofLibrary,archive:digest=>loadProofArchive(binding,digest),
    readHeldOriginal:async digest=>{const [source]=await loadDepositSources(binding,{originalsOnly:true,digests:[digest]});noteOpen();
      return source?new File([new Uint8Array(source.bytes)],source.filename):null;},
    checkpoint:{read:()=>custody.loadOriginalPieceSend(binding),write:(next,previous)=>custody.saveOriginalPieceSend(binding,next,previous)},
    sign:async challengeB64Url=>{await prepareTransport();noteOpen();return unsigned.identity.signLoginProof({keyFile:transportKeyFile,passphrase:transportPhrase,challengeB64Url});},
    request:async(body,path)=>{
      const connected=await connectClient(['receiz:subjects.read','receiz:subjects.write','receiz:record'],
        'Allow Bankeiz to prepare and deliver only the exact Original ranges I review and approve. My signing key stays on this device.');
      noteOpen();return connected.request(path,{method:'POST',body});
    },
  })).catch(error=>{originalPiecesPromise=undefined;throw error;});
  const selectedRecovery=async()=>{
    noteOpen();
    const [legacy,payments,assets]=await Promise.all([deviceBankExecutionStore(binding).load(),loadNativePaymentState(binding),loadNativeAssetState(binding)]);
    noteOpen();
    // Pending custody must remain reachable even if a different family's old
    // terminal receipt is unavailable or cannot be reopened.
    if(legacy&&['prepared','unknown'].includes(legacy.state))return legacyExecutionRecovery;
    const pending=(value:unknown)=>['prepared','unknown'].includes(String((value as {current?:{state?:unknown}}|null)?.current?.state));
    if(pending(payments))return(await nativePayments()).recovery;
    if(pending(assets))return(await nativeAssets()).recovery;
    if(hasPendingNative(payments,'payments'))return(await nativePayments()).recovery;
    if(hasPendingNative(assets,'assets'))return(await nativeAssets()).recovery;
    if(assets)return(await nativeAssets()).recovery;
    if(payments)return(await nativePayments()).recovery;
    return legacyExecutionRecovery;
  };
  const executionRecovery: ReturnType<typeof createBankExecutionRecovery>={
    status:async()=> (await selectedRecovery()).status(),
    resolve:async (approved,operationId)=>(await selectedRecovery()).resolve(approved,operationId),
    exportRecovery:async()=>(await selectedRecovery()).exportRecovery(),
    subscribe:listener=>{assetRecoveryListeners.add(listener);return()=>{assetRecoveryListeners.delete(listener);};},
  };
  let proofLibraryPromise: Promise<import('./proof-library').ProofLibrary> | undefined;
  const proofLibrary = () => proofLibraryPromise ??= import('./proof-library').then(({ createProofLibrary }) => createProofLibrary({
    binding, sealRecordExport, assertOpen: () => { if (lifetime.signal.aborted) throw Error('PROOF_IDENTITY_CLOSED'); },
    readOwned: async () => (await loadDepositSources(binding, { requireComplete: true, originalsOnly: true })).map(source => ({ kind: 'owned-source' as const, filename: source.filename, bytes: source.bytes })),
    readArchive: () => loadProofArchive(binding), readRecoveries: () => loadExportableRecoveries(binding),
    readNotes: async () => [...await(await import('./note-proof-portability')).readRetainedNoteProofs({ keyId: binding.keyId, read: () => loadOfflineNoteState(binding), restore: digest => loadOfflineNoteBlob(binding, digest) }),
      ...(await localConnectedNotes().savedNotes()).map(note=>({kind:'note-image' as const,filename:`note-${note.noteId}.png`,bytes:note.image})),
      ...(await localReceivedNotes().list()).map(note=>({kind:'note-deposit' as const,filename:`note-${note.status==='received'?'received':'deposit'}-${note.noteId}.receiz.json`,bytes:note.proofBytes}))],
    readAccount: async requireAccountSource => {
      const uid = accountUid ?? carriedAccountUid ?? knownWallet?.wallet.userId;
      const proof = requireAccountSource
        ? await accountProof({ refreshIfSuperseded: true }).catch(cause => {
          throw new Error('PROOF_BACKUP_ACCOUNT_SOURCE_REQUIRED', { cause });
        })
        : localLedger.knownOriginal?.(uid) ?? await localLedger.original(uid);
      noteOpen();
      if (!proof) return [];
      const { heldAccountProofOriginal } = await import('./account-proof');
      const { bytes, filename } = heldAccountProofOriginal(proof);
      return [{ kind: 'account-source' as const, filename, bytes }];
    },
    commit: async sources => {const result=await retainProofBatch(binding,sources);heldSourceView.invalidate();if(sources.some(source=>source.kind==='original-piece'))globalThis.dispatchEvent?.(new Event('bankeiz:original-pieces'));return result;},
    restoreAccounts: async proofs => {
      noteOpen();
      // The authenticated/carried account alias is routing only. An imported
      // archive never supplies its own alias or replaces a local custody head.
      const uid = accountUid ?? knownWallet?.wallet.userId;
      if (!uid || hasLocalWalletHead() || !proofs.length || proofs.some(proof => !['bankeiz.public-account-statement.v2','bankeiz.public-account-statement.v3','bankeiz.public-account-statement.v4'].includes(proof.statement.schema))) return false;
      let candidate = proofs[0];
      if (proofs.length > 1) {
        const { verifyAccountProofContinuation } = await import('./account-proof-public');
        // Validate the whole imported history family before changing a local
        // projection. Multiple individually valid branches remain evidence.
        for (const proof of proofs.slice(1)) {
          try { verifyAccountProofContinuation(candidate, proof); candidate = proof; }
          catch { verifyAccountProofContinuation(proof, candidate); }
        }
      }
      const before = knownWallet, revision = walletRevision;
      const retained = await localLedger.retain(candidate, uid); noteOpen();
      if (walletRevision !== revision || knownWallet !== before || !canAdoptAccountLedgerObservation(before, retained.observation)) return false;
      const observation = mergeAccountLedgerObservation(before, retained.observation);
      if (observation !== before) {
        const headChanged = !before || !sameWalletFinancialState(observation.wallet,before.wallet) || observation.source !== before.source || observation.localHeadDigest !== before.localHeadDigest;
        knownWallet = observation; if (headChanged) walletRevision++;
        void persistWalletObservation(observation).catch(() => {});
        if (typeof dispatchEvent === 'function') dispatchEvent(new Event('bankeiz:account-observation'));
      }
      return true;
    },
  })).catch(cause => { proofLibraryPromise = undefined; throw cause; });
  const nativeSessions = new WeakMap<ReceizClient, Map<string, ReturnType<typeof createBankNativeSession>>>();
  async function connectNativeContext(approved: boolean, rails: readonly ('reserve' | 'settlement')[] = []) {
    if (!approved || lifetime.signal.aborted) throw new Error('BANK_ACCOUNT_PROOF_CONSENT_REQUIRED');
    if (nativeConnectionBusy) throw new Error('BANK_SESSION_IN_PROGRESS');
    nativeConnectionBusy = true;
    let stage: 'account-access' | 'account-proof' = 'account-access';
    try {
      const current = await connectClient(BANK_NATIVE_SCOPES, BANK_NATIVE_CONSENT);
      stage = 'account-proof';
      const saved = await loadDepositSources(binding);
      let source: BankSubjectSource | null = null;
      let legacySeed: { bytes: Uint8Array; filename: string } | undefined;
      let missingCurrentSource = false;
      // A complete held proof is not a durable subject admission. Publish only
      // a source matching the canonical subject API's current accepted state.
      for (const original of saved) {
        if (original.role !== 'account-coordination') continue;
        const opened = await openBankSubjectSource(new File([new Uint8Array(original.bytes)], original.filename), ownerAdmission);
        try {
          const state = await current.subjects.state(opened.subjectId);
          if (state.stateDigest !== opened.stateDigest || state.head !== opened.subjectHead || state.ownerReceizId !== binding.artifactOwnerReceizId) { missingCurrentSource = true; continue; }
          source = opened; break;
        } catch (error) {
          if ((error as { status?: unknown })?.status !== 404) throw error;
          // Preserve this unadmitted document as an original genesis source;
          // its JSON projection cannot become a remote subject by publication.
          legacySeed ??= original;
        }
      }
      if (!source) {
        if (missingCurrentSource) throw new Error('BANK_SUBJECT_CURRENT_SOURCE_REQUIRED');
        const seed = saved.find(original => original.role === 'account-genesis') ?? legacySeed;
        const created = await createBankSubjectSource({ ownerIdentityAdmission: ownerAdmission, sealer: await ownedSealer(), kaiFactory: await browserBankKaiFactory(), client: current, seed, retainSeed: value => saveDepositSource(binding, value.bytes, value.filename, value.digest, 'account-genesis') });
        if (lifetime.signal.aborted) throw new Error('BANK_SESSION_IDENTITY_CLOSED');
        await saveDepositSource(binding, created.bytes, created.filename, created.source.artifactDigest, 'account-coordination');
        source = created.source;
      }
      let sessionsBySource = nativeSessions.get(current);
      if (!sessionsBySource) { sessionsBySource = new Map(); nativeSessions.set(current, sessionsBySource); }
      let sessions = sessionsBySource.get(source.artifactDigest);
      if (!sessions) {
        const sourceDigest = source.artifactDigest;
        sessions = createBankNativeSession({ client: current, identityBytes: transportBytes, signal: lifetime.signal, store: { load: () => loadBankSessionIntent(binding, sourceDigest), save: (value, expected) => saveBankSessionIntent(binding, value, expected) }, signFreshChallenge: async () => {
          const created = sdk.createReceizProofAuthorityChallenge({ applicationId: BANK_APPLICATION_ID, artifactDigest: transportBinding.artifactSha256, scopes: BANK_NATIVE_SCOPES, consentStatementDigest: await sdk.sha256ReceizBytes(new TextEncoder().encode(BANK_NATIVE_CONSENT)), ttlPulses: 30 });
          const proof = await unsigned.identity.signLoginProof({ keyFile: transportKeyFile, passphrase: transportPhrase, challengeB64Url: created.challengeB64Url });
          return { ...created.challenge, proof };
        } });
        sessionsBySource.set(source.artifactDigest, sessions);
      }
      const session = await sessions.connect(source, rails);
      return { client: current, session, source };
    } catch (error) { throw error instanceof BankConnectionError ? error : new BankConnectionError(stage, error); }
    finally { nativeConnectionBusy = false; }
  }
  async function connectNativeAccount(approved: boolean) {
    const { source, session } = await connectNativeContext(approved);
    return { subjectId: source.subjectId, sourceDigest: source.artifactDigest, sessionExpiresKaiUPulse: session.expiresAtKaiUPulse, readyToTransact: false as const };
  }
  let governanceController:Promise<import('./governance-execution').GovernanceExecution>|undefined;
  const governanceExecution=()=>governanceController??=Promise.all([import('./governance-execution'),import('./identity-vault'),import('./bank-kai')]).then(([module,vault,kai])=>{
    const coordinate=async(previous?:import('@receiz/sdk').ReceizKksV1ProofCoordinate)=>kai.nextBankKaiCoordinate(await kai.browserBankKaiFactory(),previous);
    const seal=async(payload:Uint8Array,filename:string)=>{
      noteOpen();const result=await(await ownedSealer()).seal({bytes:payload,filename,mimeType:'application/json'});
      const source=(await sdk.createReceizClient().artifacts.verifyAndOpen(new File([new Uint8Array(result.artifactBytes)],result.filename,{type:result.mimeType}))).sealedArtifact;
      if(source.kind!=='receiz.native-record-seal')throw Error('GOVERNANCE_REGISTER_SEAL_REQUIRED');return source;
    };
    return module.createGovernanceExecution({owner:binding.artifactOwnerReceizId,assertOpen:noteOpen,
      quote:()=>{
        noteOpen();const wallet=knownWallet?.wallet,source=wallet?.currentBalanceSource;
        const digest=source?.sourceSha256??wallet?.balanceSourceSha256;
        if(!source||source.historicalContextOnly||!digest||!/^[a-f0-9]{64}$/.test(digest))throw Error('Open this wallet’s current source-backed display quote before preparing the installment.');
        return {usdPerPhiMicrocents:source.usdPerPhiMicrocents,priceBasis:{sourceSha256:digest,computedPulse:source.computedPulse,usdPerPhiMicrocents:source.usdPerPhiMicrocents}};
      },
      read:key=>vault.loadGovernanceExecution(binding,key),write:(key,value,expected)=>vault.saveGovernanceExecution(binding,key,value,expected),
      hold:async source=>vault.saveOfflineNoteBlob(binding,new Uint8Array(await source.arrayBuffer())),file:digest=>vault.loadOfflineNoteBlob(binding,digest),
      seal,coordinate,signer:async observation=>{
        await prepareTransport();noteOpen();
        return {keyFile:transportKeyFile,passphrase:transportPhrase,identityArtifact:observation??new File([new Uint8Array(transportBytes)],'protected-identity.png',{type:'image/png'}),seal,coordinate};
      },
      recovery:()=>connectClient(BANK_RECOVERY_SCOPES,BANK_RECOVERY_CONSENT),
      context:rails=>connectNativeContext(true,rails),
      plan:async body=>{
        const current=await connectClient([...BANK_READ_SCOPES,'receiz:domains.write'],'Review the exact signed governance evidence and register head for this proposal.');
        return current.request('/api/sdk/v1/governance/plan?applicationId='+encodeURIComponent(BANK_APPLICATION_ID),{method:'POST',body});
      },
      settlement:async body=>{
        const current=await connectClient([...BANK_READ_SCOPES,'receiz:domains.write','receiz:settlement.write'],'Execute the approved single Settlement installment for this certified governance decision.');
        const authority=governanceGrants.get(current);if(!authority)throw Error('GOVERNANCE_SETTLEMENT_AUTHORITY_REQUIRED');
        return current.request('/api/sdk/v1/governance/settlement?applicationId='+encodeURIComponent(BANK_APPLICATION_ID),{method:'POST',body:{...body,authority}});
      },
    });
  }).catch(error=>{governanceController=undefined;throw error;});
  let operationsPromise: Promise<import('./bank-operations').BankOperations> | undefined;
  const restoreCommittedBankSources = createBankCommittedSourceRestoration({
    store: deviceBankExecutionStore(binding), ownerReceizId: binding.artifactOwnerReceizId,
    assertOpen: () => { if (lifetime.signal.aborted) throw Error('BANK_EXECUTION_IDENTITY_CLOSED'); },
    openSubject: file => openBankSubjectSource(file, ownerAdmission),
    saveSource: (exact, filename, digest, role) => saveDepositSource(binding, exact, filename, digest, role),
  });
  const operations = () => operationsPromise ??= import('./bank-operations').then(async ({ createBankOperations }) => createBankOperations({
    payments:await nativePayments(),assets:await nativeAssets(),
    ownerReceizId: binding.artifactOwnerReceizId, store: deviceBankExecutionStore(binding),
    assertOpen: () => { if (lifetime.signal.aborted) throw Error('BANK_EXECUTION_IDENTITY_CLOSED'); },
    context: async rails => {
      await assertNoOtherPending();
      await restoreCommittedBankSources();
      const report = await nativeReadiness();
      if (report.missingScopes.length) throw Error('BANK_OPERATION_ACCESS_REQUIRED');
      if (report.unavailableOperations.length) throw Error('BANK_OPERATION_RUNTIME_UNAVAILABLE');
      return connectNativeContext(true, rails);
    },
    retainCommitted: restoreCommittedBankSources,
    sources: async operation => {
      const digests = 'assetDigest' in operation ? [operation.assetDigest] : operation.kind === 'fund-asset' && operation.definition.linkedProofDigest ? [operation.definition.linkedProofDigest] : [];
      if (!digests.length) return [];
      const saved = await loadDepositSources(binding, { requireComplete: true, originalsOnly: true, digests }), sources: import('@receiz/sdk').ReceizPortableSealedArtifactV124[] = [];
      for (const source of saved) {
        let identitySource = false;
        try { await sdk.readReceizIdentityArtifact(source.bytes); identitySource = true; } catch { /* Only non-identity proof originals may be supplied here. */ }
        if (identitySource) throw Error('BANK_OPERATION_IDENTITY_SOURCE_FORBIDDEN');
        const opened = await unsigned.artifacts.verifyAndOpen(new File([new Uint8Array(source.bytes)], source.filename));
        if (opened.sealedArtifact.kind !== 'receiz.native-record-seal') throw Error('BANK_OPERATION_CURRENT_SOURCE_REQUIRED');
        if (opened.sealedArtifact.continuity.ownerReceizId !== binding.artifactOwnerReceizId || !digests.includes(opened.sealedArtifact.artifactSha256)) throw Error('BANK_OPERATION_SOURCE_MISMATCH');
        sources.push(await sdk.transportReceizSealedArtifactV124(opened.sealedArtifact));
      }
      return sources;
    },
    lock: async operation => {
      if (!navigator.locks) throw Error('BANK_EXECUTION_DEVICE_LOCK_REQUIRED');
      return await navigator.locks.request(`receiz-bank-execution:${binding.artifactSha256}`, { signal: lifetime.signal }, operation);
    },
  })).catch(error => { operationsPromise = undefined; throw error; });
  const assertPublicAccountSource=()=>{if(hasLocalWalletHead())throw Error('ACCOUNT_PROOF_LOCAL_CUSTODY_SOURCE_REQUIRED');};
  async function accountProof({refreshIfSuperseded = false}: Readonly<{refreshIfSuperseded?: boolean}> = {}) {
    assertPublicAccountSource();
    const assertOpen = () => { if (lifetime.signal.aborted) throw Error('ACCOUNT_PROOF_IDENTITY_CLOSED'); };
    const expectedAccount = () => accountUid ?? carriedAccountUid ?? knownWallet?.wallet.userId ?? undefined;
    assertOpen();
    let heldProof = localLedger.knownOriginal?.(expectedAccount()) ?? null;
    if (!heldProof) {
      // Startup may already be opening this exact protected Original.
      await restoringLedger;
      assertOpen();
      assertPublicAccountSource();
      heldProof = localLedger.knownOriginal?.(expectedAccount()) ?? await localLedger.original(expectedAccount());
      assertOpen();
      assertPublicAccountSource();
    }
    const selectedDigest = knownWallet?.wallet.balanceSourceSha256;
    if (heldProof) {
      if (!selectedDigest || selectedDigest === heldProof.sourceDigest) return heldProof;
      if (!refreshIfSuperseded) throw Error('ACCOUNT_PROOF_HELD_SOURCE_SUPERSEDED');
    }
    const module = await import('./account-proof');
    const before=knownWallet,revision=walletRevision;
    const proof=await module.readAccountProof({owner:binding,assertOpen,request:async path=>{
      assertPublicAccountSource();
      const current=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT);assertOpen();
      assertPublicAccountSource();
      return current.request(path,{method:'GET'});
    }});
    assertPublicAccountSource();
    const nativeStatement = ['bankeiz.public-account-statement.v2','bankeiz.public-account-statement.v3','bankeiz.public-account-statement.v4'].includes(proof.statement.schema);
    const assertReviewSuccessor = () => {
      if (!heldProof) return;
      if (proof.sourceDigest === heldProof.sourceDigest) throw Error('ACCOUNT_PROOF_HELD_SOURCE_SUPERSEDED');
      const current = knownWallet?.wallet;
      if (current?.balanceSourceSha256 === proof.sourceDigest) return;
      const selectionChanged = walletRevision !== revision || current?.balanceSourceSha256 !== selectedDigest;
      const precedesWallet = current?.kaiUpulse && BigInt(proof.statement.checkpoint.kaiUPulse) < BigInt(current.kaiUpulse);
      if (selectionChanged || precedesWallet) throw Error('ACCOUNT_PROOF_HELD_SOURCE_SUPERSEDED');
    };
    if (heldProof && (!nativeStatement || !accountUid)) throw Error('ACCOUNT_PROOF_HELD_SOURCE_SUPERSEDED');
    assertReviewSuccessor();
    if(nativeStatement&&accountUid){
      try{
        const retained=await localLedger.retain(proof,accountUid);assertOpen();
        assertPublicAccountSource();
        assertReviewSuccessor();
        if (heldProof && retained.proof.sourceDigest !== proof.sourceDigest) throw Error('ACCOUNT_PROOF_HELD_SOURCE_SUPERSEDED');
        if(retained.proof.sourceDigest===proof.sourceDigest&&walletRevision===revision&&knownWallet===before&&canAdoptAccountLedgerObservation(before,retained.observation)){
          const observation=mergeAccountLedgerObservation(before,retained.observation);
          if(observation!==before){
            // Chart enrichment preserves the wallet and source head. Repaint it
            // without invalidating a pending honest read at that same head.
            const headChanged=!before||!sameWalletFinancialState(observation.wallet,before.wallet)||observation.source!==before.source||observation.localHeadDigest!==before.localHeadDigest;
            knownWallet=observation;if(headChanged)walletRevision++;void persistWalletObservation(observation).catch(()=>{});assertOpen();
            if(typeof dispatchEvent==='function')dispatchEvent(new Event('bankeiz:account-observation'));
          }
        }
      }catch(cause){
        ledgerProofBasis=null;
        if(heldProof||cause instanceof Error&&/ACCOUNT_PROOF_CONTINUITY_MISMATCH|ACCOUNT_LEDGER_ACCOUNT_MISMATCH|ACCOUNT_LEDGER_OWNER_MISMATCH/.test(cause.message))throw cause;
        // Failure to retain an optional copy cannot erase an existing balance
        // or change the independently verified original returned to its reader.
      }
    }
    assertPublicAccountSource();return proof;
  }
  async function retainAccountArtifactSource(file:File) {
    const {retainAccountArtifactSource:retain}=await import('./account-proof-sources');
    return retain({file,assertOpen:()=>{if(lifetime.signal.aborted)throw Error('ACCOUNT_PROOF_IDENTITY_CLOSED');},request:async(path,body)=>{
      const current=await connectClient([...BANK_READ_SCOPES,'receiz:domains.write'],'Allow the original artifact archive I choose to be retained privately for account-proof verification. This does not publish the archive, transfer value, or export my signing key.');
      if(lifetime.signal.aborted)throw Error('ACCOUNT_PROOF_IDENTITY_CLOSED');return current.request(path,{method:'POST',body});
    }});
  }
  async function accountProofSharing() {
    const { createAccountProofSharing } = await import('./account-proof-sharing');
    const make = (applicationId: string, previous?: import('./account-proof-sharing').AccountProofSharing): import('./account-proof-sharing').AccountProofSharing => createAccountProofSharing({ applicationId, previous, keyId: binding.keyId, receizId: binding.artifactOwnerReceizId, assertOpen: () => { if (lifetime.signal.aborted) throw Error('ACCOUNT_PROOF_IDENTITY_CLOSED'); },
      signConsent: async challengeB64Url => { await prepareTransport(); return unsigned.identity.signLoginProof({ keyFile: transportKeyFile, passphrase: transportPhrase, challengeB64Url }); },
      request: async (path, method, body) => {
        if(method==='POST'&&body?.action==='publish')assertPublicAccountSource();
        const current = method === 'GET' ? await connectClient(BANK_READ_SCOPES, BANK_READ_CONSENT, applicationId) : await connectClient([...BANK_READ_SCOPES, 'receiz:domains.write'], 'Allow Bankeiz to apply the public account-proof sharing choice I explicitly review: publish my verified balances and complete transaction statement, optionally keep future proofs publicly updated, or turn off live updates. This does not authorize a payment or export my signing key.', applicationId);
        if(method==='POST'&&body?.action==='publish')assertPublicAccountSource();
        return current.request(path, { method, ...(body ? { body } : {}) });
      } });
    const api=make(BANK_APPLICATION_ID, make(BANK_PREVIOUS_NATIVE_APPLICATION_ID));
    return {...api,async publish(...args:Parameters<typeof api.publish>){assertPublicAccountSource();const result=await api.publish(...args);if(hasLocalWalletHead())throw Error('ACCOUNT_PROOF_LOCAL_CUSTODY_PUBLICATION_UNCONFIRMED');return result;}};
  }
  let preparingView: Promise<import('./wallet-observation').WalletObservation> | undefined;
  async function settleAccountView() {
    noteOpen();
    await refreshLocalValuation(); noteOpen();
    // The admitted carrier or exact retained frame already contains the whole
    // chart. Optional source enrichment must not hold its first paint open.
    if (knownWallet && hasSettledAccountView(knownWallet)) return knownWallet;
    // Older caches contain a balance or login observations, not full history.
    // Finish the retained-source path before deciding a network read is needed.
    await restoringLedger; noteOpen();
    if (knownWallet && hasSettledAccountView(knownWallet)) return knownWallet;
    // Older aggregate wallets and held Note successors are valid sources for
    // their current amounts, but do not imply a complete native cash timeline.
    // Preserve access and genuine observations without inventing that history.
    if (knownWallet) {
      // A balance-only cache must not bypass the full history source on every
      // subsequent opening. Reuse its independently verified retained result
      // before admitting this first frame. Local custody never uses a remote
      // shared checkpoint as a substitute for its successor.
      if (!hasLocalWalletHead()) {
        try { const chart=await prepareCompositeChart();if(chart)return chart; } catch {noteOpen();}
        try { await accountProof(); noteOpen(); } catch { noteOpen(); }
      }
      if (!knownWallet.history?.length) knownWallet = {...knownWallet, history: appendWalletPoint([], knownWallet.wallet, knownWallet.observedAt, knownWallet.wallet.kaiUpulse)};
      return knownWallet;
    }
    const walletResult = await readWallet().then(value=>({status:'fulfilled' as const,value}),reason=>({status:'rejected' as const,reason}));noteOpen();
    if(knownWallet&&hasSettledAccountView(knownWallet))return knownWallet;
    const proofResult = await accountProof().then(value=>({status:'fulfilled' as const,value}),reason=>({status:'rejected' as const,reason}));noteOpen();
    // accountProof already retained and projected its source. Reuse that frame
    // instead of running the same historical valuation pass a second time.
    if (knownWallet && hasSettledAccountView(knownWallet)) return knownWallet;
    if (proofResult.status === 'rejected') { if (knownWallet) return knownWallet; if (walletResult.status === 'rejected') throw new AggregateError([walletResult.reason, proofResult.reason], 'Receiz account sources are temporarily unavailable.'); throw proofResult.reason; }
    const proof = proofResult.value;
    const {accountLedgerObservation} = await import('./account-ledger');
    const observation = await accountLedgerObservation(proof, accountUid!, new Date().toISOString()); noteOpen();
    if (canAdoptAccountLedgerObservation(knownWallet, observation)) {
      knownWallet = mergeAccountLedgerObservation(knownWallet, observation);
      void persistWalletObservation(knownWallet).catch(()=>{});
    }
    if (!knownWallet || !hasSettledAccountView(knownWallet)) throw Error('Your complete account history could not be opened. Your Identity Record is unchanged. Try again when its source is available.');
    return knownWallet;
  }
  const prepareAccountView = (options?:{resume?:boolean}) => {
    // A saved authenticated balance and its held curve remain usable after a
    // newer balance head invalidates their complete-history marker. Reopening
    // that display is not a request to wait for another remote reconciliation.
    // Keep the missing marker explicit; never promote it to financial evidence.
    if(options?.resume&&knownWallet?.history?.length){
      noteOpen();startReceivedNotes();startAssetSignatureSync();return Promise.resolve(knownWallet);
    }
    if (preparingView) return preparingView;
    const attempt = settleAccountView().catch(cause => { if (knownWallet) { if (!knownWallet.history?.length) knownWallet={...knownWallet,history:appendWalletPoint([],knownWallet.wallet,knownWallet.observedAt,knownWallet.wallet.kaiUpulse)}; return knownWallet; } throw new Error('Your account balance source is temporarily unavailable. Your Identity Record is unchanged. Try again when its source is available.', {cause}); }).then(view=>{startReceivedNotes();startAssetSignatureSync();return view;}); preparingView = attempt;
    void attempt.finally(()=>{if(preparingView===attempt)preparingView=undefined;}).catch(()=>{});
    return attempt;
  };
  async function exportIdentityRecord(){
    noteOpen();const uid=accountUid??carriedAccountUid??knownWallet?.wallet.userId??null;
    const [{exportIdentityRecord:exportRecord},{retainedPublicProfile}]=await Promise.all([import('./identity-record-export'),import('./public-profile')]);noteOpen();
    const state=localHistory.verifiedState as {profileView?:{profile?:Record<string,unknown>};profile?:Record<string,unknown>}|null;
    const name=confirmedUsername??presentationUsername;
    const held=[profilePresentation,state?.profileView?.profile,state?.profile,name?retainedPublicProfile(name):null].find(value=>value?.userId===uid&&typeof value.createdAt==='string'&&Number.isFinite(Date.parse(value.createdAt)));
    return exportRecord({source:{bytes:new Uint8Array(bytes),filename,phrase},keyFile,binding,accountUid:uid,username:name,heldProfile:held,
      assertCurrent:()=>{noteOpen();if((accountUid??carriedAccountUid??knownWallet?.wallet.userId??null)!==uid)throw Error('IDENTITY_RECORD_ACCOUNT_MISMATCH');},
      seal:async prepare=>{noteOpen();return(await ownedSealer()).sealPreparedReplay(prepare);}});
  }
  async function persistDeviceCustody(onlyIfEmpty=false) {
    await saveDeviceIdentity(bytes, filename, phrase, consentApproved, protectedTransport,onlyIfEmpty);
    if(consentApproved&&messagingIncludedAtEntry){
      // Reuse the existing encrypted, identity-bound consent record. This
      // performs no chat request, credential exchange or eager inbox read.
      const previous=await loadMessagingConsent(binding).catch(()=>null),exact=exactMessagingConsent();
      if(JSON.stringify(previous)!==JSON.stringify(exact))await saveMessagingConsent(binding,exact,previous).catch(()=>{});
    }
    // Seed display retention through the same revision-checked queue as later
    // reads. A delayed import save cannot overwrite a newer account frame.
    if (knownWallet) void persistWalletObservation(knownWallet).catch(() => {});
  }
  const retainedMessaging=await messagingRetention;
  const knownMessagingDisplay=()=>{const display=retainedMessaging.known(),uid=accountUid??knownWallet?.wallet.userId;return display&&(!uid||display.accountUid===uid)?display:null;};
  function retainTwinHistory(ownerUid:string,value:Partial<import('./twin-history-display').TwinHistoryDisplay>){
    if(lifetime.signal.aborted||!ownerUid||ownerUid!==(accountUid??knownWallet?.wallet.userId??knownMessagingDisplay()?.accountUid))return;
    retainedMessaging.retainTwinHistory(ownerUid,value);
  }
  const retainTwinAccessQuestions=(questions:readonly import('./messaging-retention').TwinAccessQuestion[])=>{
    if(lifetime.signal.aborted)return;
    const uid=accountUid??knownWallet?.wallet.userId;if(!uid)return;
    retainedMessaging.retainTwinAccessQuestions(uid,questions);
  };
  async function meetingArchive():Promise<import('./meeting-capture').MeetingArchive>{
    noteOpen();const storage=await import('./identity-vault');
    return{read:async id=>{noteOpen();return storage.loadMeetingCapture(binding,id);},write:async(id,value,expected)=>{noteOpen();await storage.saveMeetingCapture(binding,id,value,expected);},retain:async bytes=>{noteOpen();return storage.saveOfflineNoteBlob(binding,bytes);},restore:async digest=>{noteOpen();return storage.loadOfflineNoteBlob(binding,digest);},seal:async(bytes,filename)=>{noteOpen();const {sealMeetingRecord}=await import('./sealed-meeting-record');const file=await sealMeetingRecord(await ownedSealer(),bytes,filename);noteOpen();return file;}};
  }
  const readHeldLedgerOriginal=createHeldLedgerOriginalReader({assertOpen:noteOpen,read:async digest=>{
    const [source]=await loadDepositSources(binding,{requireComplete:true,digests:[digest]});noteOpen();
    if(source)return source;
    const [archived]=await loadProofArchive(binding,digest);noteOpen();return archived??null;
  }});
  let transferOriginalReader:ReturnType<typeof import('./held-transfer-original').createHeldTransferOriginalReader>|undefined;
  readHeldLedgerOriginal.transferOriginal=async record=>{
    noteOpen();if(!transferOriginalReader){const [{createHeldTransferOriginalReader},storage]=await Promise.all([import('./held-transfer-original'),import('./identity-vault')]);noteOpen();
      transferOriginalReader??=createHeldTransferOriginalReader({assertOpen:noteOpen,accountUid:()=>accountUid??carriedAccountUid??knownWallet?.wallet.userId??null,
        readSends:()=>storage.loadWalletSendState(binding),readSaved:async id=>{
          const saved=await storage.loadWalletOriginal(binding,id);
          if(saved||!await storage.loadNearbyWalletReceipts(binding))return saved;
          return (await nearbyWalletReceive()).original(id);
        },save:(id,source,previous)=>storage.saveWalletOriginal(binding,id,source,previous),readOriginal:input=>sealRecordExport(input,true),
        readMissing:async id=>{const current=await connectClient(BANK_READ_SCOPES,BANK_READ_CONSENT);noteOpen();const uid=accountUid??carriedAccountUid??knownWallet?.wallet.userId;if(!uid||clientAccounts.get(current)?.accountUid!==uid)throw Error('TRANSFER_ORIGINAL_ACCOUNT_MISMATCH');return current.request('/api/connect/transfers?transferId='+encodeURIComponent(id),{method:'GET'});},
      });
    }return transferOriginalReader(record);
  };
  // Reopen only already-held Wallet Sources in the background. New funding
  // discovery stays with the existing Send and Receive routes.
  const resumeHeldFundedWallet=()=>{void import('./identity-vault').then(async storage=>{
    const held=await storage.loadFundedWalletState(binding);
    const browserArchive=!held&&supportsBrowserWalletArchive()
      &&await (await import('./browser-wallet-archive')).hasBrowserWalletArchive(navigator.storage);
    if(held||browserArchive){noteOpen();await(await fundedWallet()).resume();}
  }).catch(()=>{});};
  if(typeof window!=='undefined'){
    window.addEventListener('online',resumeHeldFundedWallet,{signal:lifetime.signal});
    queueMicrotask(resumeHeldFundedWallet);
    const resumeHeldWalletPayments=()=>{
      if(navigator.onLine===false)return;
      resumeHeldAssetExecution();
      if(receivedNoteDisplay.some(note=>note.status==='received'&&!note.depositError))void synchronizeReceivedNotes().catch(()=>{});
      void loadDeferredWalletSends(binding).then(async held=>{
        if(Array.isArray(held)&&held.some(row=>row?.status==='pending'))await (await deferredWalletSend()).resume();
      }).catch(()=>{});
      void Promise.resolve().then(()=>loadNearbyWalletReceipts(binding)).then(async held=>{
        if(Array.isArray(held)&&held.some(row=>row?.original===undefined))await (await nearbyWalletReceive()).resume();
      }).catch(()=>{});
    };
    window.addEventListener('online',resumeHeldWalletPayments,{signal:lifetime.signal});
    window.addEventListener('pageshow',resumeHeldWalletPayments,{signal:lifetime.signal});
    document.addEventListener('visibilitychange',()=>{
      if(document.visibilityState==='visible')resumeHeldWalletPayments();
    },{signal:lifetime.signal});
    lifetime.signal.addEventListener('abort',()=>clearTimeout(assetRecoveryRetry),{once:true});
    queueMicrotask(resumeHeldWalletPayments);
  }
  let driveDeliveryUid:string|undefined;
  async function drive():Promise<import('../drive/model').Host>{
    const scopes=['receiz:subjects.read','receiz:domains.read','receiz:subjects.write','receiz:domains.write'];
    const connect=()=>connectClient(scopes,'Open my Receiz Drive in Bankeiz to save, edit and share files and folders using this identity.');
    let connected:ReceizClient|undefined,expires=0;
    // A verified device genesis may precede its first Receiz continuation.
    // Keep local rows on that same key's owner across reopen, even if the
    // scoped client has already resolved the delivery account.
    const genesis=!carriedAccountUid && carriedWallet?.source==='account-genesis'
      && localHistory.keyId===keyFile.keyId && carriedWallet.wallet.userId===keyFile.owner.uid;
    const existing=genesis?keyFile.owner.uid:accountUid??carriedAccountUid??knownWallet?.wallet.userId;
    if(!existing){connected=await connect();expires=expiresAtKai;}
    const uid=existing??(connected&&clientAccounts.get(connected)?.accountUid);
    if(!uid)throw Error('DRIVE_ACCOUNT_REQUIRED');
    const owner=()=>{
      noteOpen();
      const current=accountUid??carriedAccountUid??knownWallet?.wallet.userId;
      if(genesis){
        if(keyFile.owner.uid!==uid || (driveDeliveryUid && current!==driveDeliveryUid)
          || (!accountUid && current!==uid))throw Error('DRIVE_ACCOUNT_CHANGED');
      }else if(current!==uid)throw Error('DRIVE_ACCOUNT_CHANGED');
      return binding.artifactOwnerReceizId;
    };
    let signer:ReturnType<typeof assetDocumentSealer>|undefined;
    return {uid,owner,brand:'Bankeiz',
      async identity(){owner();return {bytes:new Uint8Array(bytes),keyFile,unlock:()=>{owner();return phrase;}};},
      async seal(args){owner();const operation=await(signer??=assetDocumentSealer());owner();return operation(args);},
      async request(body){
        owner();
        if(body.uid!==uid)throw Error('DRIVE_ACCOUNT_CHANGED');
        const privateShare=body.op==='notify'||(body.op==='share'&&body.access!=='public');
        if(!privateShare&&(!connected||grantKaiNow()>=expires)){connected=await connect();expires=expiresAtKai;}
        const active=privateShare?await connectClient([...scopes,'receiz:chat.write'],'Send this private Drive link in Messages to the selected recipient using my Bankeiz identity.'):connected;
        if(!active)throw Error('DRIVE_ACCOUNT_REQUIRED');
        owner();const admitted=clientAccounts.get(active),send=clientFetches.get(active);
        if(!send||!admitted?.accountUid||admitted.applicationId!==BANK_APPLICATION_ID||
          admitted.accountUid!==accountUid||(!genesis && admitted.accountUid!==uid))throw Error('DRIVE_ACCOUNT_CHANGED');
        // connectClient already checked this key, artifact, application and scopes.
        driveDeliveryUid??=admitted.accountUid;
        if(driveDeliveryUid!==admitted.accountUid)throw Error('DRIVE_ACCOUNT_CHANGED');
        const response=await send('/api/drive',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,uid:driveDeliveryUid})});
        owner();
        return response;
      }};
  }
  const openedIdentity:OpenIdentity = { drive, ...(freshAccountCreation?{freshAccount:true as const}:{}), pendingOwnershipShare, ownershipShares, retryAssetSignatureOnOpen, governanceExecution, verifyWalletRecoveryOwner, currencyNotes, currencyGovernance, authorizeGovernanceOriginal, publishGovernanceOriginal, matchesAccountEmail, readHeldLedgerOriginal, sealRecordExport, readRecordExport, signDocumentConsent, knownDeposits:heldSourceView.known, readHeldDeposits:heldSourceView.read, refreshHeldCurrencyPositions, watchCurrencyDelivery, connectedCurrencyReceipts, calendarAccountProof, knownCalendarAccountProof:sourceDigest=>{noteOpen();const uid=accountUid??carriedAccountUid??knownWallet?.wallet.userId;return uid?calendarStatements.file(sourceDigest,uid):null;},meetingArchive,profileInsights, originalsQualification, knownOriginalsQualification:()=>qualificationReader?.known()??null, shareCertificates, organizer,knownOrganizerDisplay,knownOrganizer,receizTools,moneyTools,businessSetup,twinWorkspace,knownTwinWorkspace,vaults,noteVaults, hostedCheckout, originalPurchase:{quote:(id:string,username:string)=>getOriginalPurchase().then(api=>api.quote(id,username)),download:(id:string,sha256?:string)=>getOriginalPurchase().then(api=>api.download(id,sha256))}, paidBooking, merchantCounter, profile, knownProfile:()=>profilePresentation, confirmedAccountUsername:()=>!lifetime.signal.aborted&&accountUid?confirmedUsername:null, knownReceivingUsername, messaging, knownMessagingDisplay, knownTwinAccess, retainTwinAccessQuestions, retainTwinHistory, upgradeTwin, recoverTwinCreditPurchase, knownReceivedNotes:()=>receivedNoteDisplay, prepareAccountView, prepareReceivingUsername, cancelUnsentNotes, refreshLocalValuation, walletReceivingAddress:()=>accountUid??carriedAccountUid??knownWallet?.wallet.userId??null, nearbyWalletReceive, deferredWalletSend,walletSend, fundedWallet, witnessedWallet, marketTrade, marketPortfolio, knownMarketPortfolio, operations, accountProof, retainAccountArtifactSource, accountProofSharing, proofLibrary, originalPieces, executionRecovery: () => executionRecovery, offlineNotes, binding, needsPhrase: identityNeedsPhrase(keyFile), knownWallet: () => knownWallet, username: keyFile.owner.username, accountUsername: () => presentationUsername, localHistory, readWallet, readPrivateHistory,readCurrencyHistory, readNoteHistory, beginCardDeposit, checkCardDeposit, cancelCardDeposit:(checkout:CardCheckout)=>checkCardDeposit(checkout,undefined,true), pendingCardDeposit, pendingCardDeposits, startAssetIntake, holdProof, listDeposits, createAsset, publishAssetToMarket, signPublishedOriginal, backedAssetPublication, createComposedAsset:(definition,draft,onProgress)=>createAsset(definition,undefined,false,draft,onProgress), pendingAssetPublication:async()=>{try{return await createAsset(null,undefined,true);}catch(error){if(error instanceof Error&&error.message==='BANK_ASSET_PUBLICATION_NONE')return null;throw error;}},retryAssetPublication:sourceDigest=>createAsset(null,undefined,false,undefined,undefined,sourceDigest),dismissAssetCreation:async digest=>{const {dismissAssetCreation}=await import('./asset-publication');await dismissAssetCreation(assetCreationState(),digest);}, receivedProof, nativeReadiness, connectNativeAccount, persistDeviceCustody, exportIdentityRecord, dispose: () => { fundedWalletSession?.dispose();vaultManager?.dispose();noteVaultManager?.dispose();for(const paid of paidBookingControllers)paid.dispose();checkoutController?.dispose();merchantController?.dispose();if(!lifetime.signal.aborted){callCleanupUntil=Date.now()+90_000;for(const [path,leave] of callMembershipCleanup)void orderCallMembership(path,leave).catch(()=>{});} lifetime.abort(); publishOpenPortfolio(binding.artifactSha256,null); client = null; }, backup: () => ({ bytes: new Uint8Array(bytes), filename, phrase }) };
  return openedIdentity;
}
async function createFreshNativeIdentity(consentApproved: boolean): Promise<OpenIdentity> {
  if (!consentApproved) throw new Error('Approve account read access before creating your ID.');
  const sdk = await loadReceiz();
  const resources = await atIdentityCreationStage('proof-resources',()=>loadBankProofResources(fetch));
  const { createReceizOfflineSealer, createReceizIndexedDbSealStore } = await import('@receiz/sdk/offline');
  const signerStore=certificateTimeSafeStore(createReceizIndexedDbSealStore('receiz-bank-canonical-device-signer'));
  const sealer = createReceizOfflineSealer({ store: signerStore, resources, fetch: certificateTimeSafeFetch(nativeFetch) });
  await atIdentityCreationStage('device-signer',()=>sealer.enroll());
  // The onboarding sealer requires protected bootstrap custody. This secret
  // stays internal; the actual user-held download is sealed with the same key
  // in its supported no-phrase form, then independently admitted again.
  const protectionSecret = sdk.receizBase64UrlEncode(crypto.getRandomValues(new Uint8Array(32)));
  const protectedSeal = await atIdentityCreationStage('identity-seal',()=>sealer.createIdentity({ passphrase: protectionSecret }));
  const verification = await sdk.verifyReceizArtifact(protectedSeal.artifactBytes);
  const admission = await sdk.createReceizArtifactAdmissionEngine()(verification, { profile: 'identity', identityPassphrase: protectionSecret });
  const protectedBinding = await sdk.readReceizIdentityPublicBinding(admission);
  const protectedKey = await sdk.readReceizIdentityArtifact(protectedSeal.artifactBytes);
  const owned = createReceizOfflineSealer({ ownerIdentityAdmission: admission, store: signerStore, resources, fetch: certificateTimeSafeFetch(nativeFetch) });
  // One SDK-owned capture for the account, PNG stamp and enclosing seal.
  // Signed enrollment already supplies this issuer on a completely new device.
  const sealed = await atIdentityCreationStage('portable-identity',()=>owned.sealPreparedReplay(async capture=>{
    const [portableKey,{createNewIdentityImageSource}] = await Promise.all([
      atIdentityCreationStage('account-genesis',async()=>{
        const initializedKey = await initializeFreshBankAccount(protectedKey, protectionSecret, capture);
        return unprotectIdentityKeyFile(initializedKey, protectionSecret);
      }),
      import('./identity-image'),
    ]);
    return createNewIdentityImageSource(portableKey, protectedKey, capture);
  }));
  const identity = await openIdentity(sealed.artifactBytes, '', sealed.filename, true, { bytes: new Uint8Array(protectedSeal.artifactBytes), phrase: protectionSecret }, true, true);
  if (identity.needsPhrase || identity.binding.keyId !== protectedBinding.keyId || identity.binding.artifactOwnerReceizId !== protectedBinding.artifactOwnerReceizId) { identity.dispose(); throw new Error('The self-contained Identity Record did not preserve its original identity.'); }
  const genesis = identity.knownWallet();
  if (!genesis || genesis.source !== 'account-genesis') { identity.dispose(); throw new Error('The signed account genesis could not be opened.'); }
  try{await atIdentityCreationStage('device-custody',()=>identity.persistDeviceCustody(true));}catch(error){identity.dispose();throw error;}
  return identity;
}
async function importNativeIdentityUnlocked(file: File, phrase: string, consentApproved: boolean): Promise<OpenIdentity> {
  if (!consentApproved) throw new Error('Approve account read access before importing your ID.');
  if (file.size > 32 * 1024 * 1024) throw new Error('Identity Record exceeds the supported device capacity.');
  const bytes = await readIdentityFileOnce(file), identity = await openCanonicalIdentity(bytes, phrase, file.name, true, undefined, true);
  await identity.persistDeviceCustody(); return identity;
}
export async function restoreNativeIdentity(): Promise<OpenIdentity | null> { const saved = await loadDeviceIdentity(); return saved && saved.readConsent ? openCanonicalIdentity(saved.bytes, saved.phrase, saved.filename, true, saved.protectedTransport) : null; }
export async function createNativeIdentity(consentApproved:boolean):Promise<OpenIdentity>{
 if(!consentApproved)throw Error('Approve account read access before creating your ID.');
 return withDeviceIdentityEntry(async()=>{const saved=await loadDeviceIdentity();if(saved){if(!saved.readConsent)throw Error('Your saved identity needs to be reopened.');return openCanonicalIdentity(saved.bytes,saved.phrase,saved.filename,true,saved.protectedTransport);}return createFreshNativeIdentity(true);});
}
export function importNativeIdentity(file:File,phrase:string,consentApproved:boolean){return withDeviceIdentityEntry(()=>importNativeIdentityUnlocked(file,phrase,consentApproved));}
export function forgetDeviceIdentity(){return withDeviceIdentityEntry(async()=>{await(await import('./identity-vault')).forgetDeviceIdentity();});}
export {loadWalletObservation, saveWalletObservation, restoreKnownWalletObservation } from './identity-vault';
