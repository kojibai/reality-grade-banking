import type { DeviceWalletArchive } from './device-wallet-recovery';
import { BANK_APPLICATION_ID, BANK_STORAGE_APPLICATION_ID, isBankNativeApplicationId } from './config';
import { readWalletObservation } from './wallet-observation';
import { privatePageForDisplay, validatePrivateLedgerPages } from './private-history';
import { mergePublicRecords } from './public-network';
import { cardOperationApplicationId } from './card-deposit';
import {atNoteStage} from './note-stage';
export interface ProtectedIdentityTransport { bytes: Uint8Array; phrase: string; }
type HeldReceivingName = { accountUid: string; username: string };
type ReceivingNameCipher = { iv: Uint8Array; bytes: ArrayBuffer };
interface SavedIdentity { schema: 'receiz.bank.device-identity.v1'; bytes: ArrayBuffer; artifactIv?: Uint8Array; filename: string; wrappingKey: CryptoKey; iv: Uint8Array; wrappedPhrase: ArrayBuffer; readConsent: boolean; privateHistoryScopeId?: string; walletObservation?:{iv:Uint8Array;bytes:ArrayBuffer;binding:{keyId:string;artifactSha256:string};localHeadDigest?:string}; protectedTransport?: { iv: Uint8Array; bytes: ArrayBuffer }; cardOperation?: { operationId: string; applicationId?: string; iv: Uint8Array; bytes: ArrayBuffer }; cardArchive?: { operationId: string; applicationId?: string; iv: Uint8Array; bytes: ArrayBuffer }[]; bankOperation?: { operationId: string; state: string; key: string; }; bankSession?: { iv: Uint8Array; bytes: ArrayBuffer }; }
interface SavedIdentity { receivingName?: ReceivingNameCipher }
async function identityBytes(saved: SavedIdentity): Promise<Uint8Array> { return saved.artifactIv ? new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(saved.artifactIv), additionalData: new TextEncoder().encode('receiz.bank.private-identity-source.v1') }, saved.wrappingKey, saved.bytes)) : new Uint8Array(saved.bytes); }
async function database(): Promise<IDBDatabase> { return new Promise((resolve, reject) => { const request = indexedDB.open('receiz-bank-private-custody', 3); request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains('identity')) request.result.createObjectStore('identity'); if (!request.result.objectStoreNames.contains('sources')) request.result.createObjectStore('sources'); if (!request.result.objectStoreNames.contains('operations')) request.result.createObjectStore('operations'); }; request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); }); }
async function held(): Promise<SavedIdentity | null> { const db = await database(); try { return await new Promise((resolve, reject) => { const request = db.transaction('identity').objectStore('identity').get('current'); request.onsuccess = () => resolve(request.result ?? null); request.onerror = () => reject(request.error); }); } finally { db.close(); } }
const equalCipher = (a: ArrayBuffer | Uint8Array | undefined, b: ArrayBuffer | Uint8Array | undefined) => !a && !b || !!a && !!b && a.byteLength === b.byteLength && new Uint8Array(a).every((v, index) => v === new Uint8Array(b)[index]);
async function noteRemovalGuard(saved: SavedIdentity) {
  if (saved.bankOperation && ['prepared', 'unknown'].includes(saved.bankOperation.state)) throw new Error('Keep this device until the retained transaction outcome is resolved. An Identity Record backup does not include its private execution recovery.');
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(await identityBytes(saved))))].map(v => v.toString(16).padStart(2, '0')).join('');
  const db = await database();
  const rows: {key:string;row:PrivateBankOperation|undefined}[]=[];
  try {
    for (const family of ['hosted-checkouts','offline-notes','prepared-notes','connected-notes','asset-publication','backed-asset-publication','received-note-deposits','native-payments','native-assets','wallet-sends','wallet-deferred-sends','wallet-nearby-receipts','funded-wallet-witness','market-trades','share-certificates','ownership-share-transfers','received-proof','twin-credit-purchase']) {
      const key=`${family}|${BANK_STORAGE_APPLICATION_ID}|${digest}`;
      const row=await new Promise<PrivateBankOperation|undefined>((resolve,reject)=>{const read=db.transaction('operations').objectStore('operations').get(key);read.onsuccess=()=>resolve(read.result);read.onerror=()=>reject(read.error);});
      rows.push({key,row});
      if(!row)continue;
      const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(row.iv),additionalData:new TextEncoder().encode(key)},saved.wrappingKey,row.bytes);
      const state=JSON.parse(new TextDecoder().decode(clear));
      if(family==='funded-wallet-witness'){
        if(!Array.isArray(state?.lots)||state.lots.length||state.pending||state.funding)
          throw Error('Keep this Identity Record while witnessed Wallet funds or an approval are held. Open Pay offline with a witness to finish the handoff or return the funds.');
        continue;
      }
      if(family==='wallet-deferred-sends'||family==='wallet-nearby-receipts'){
        // Replacing this record discards the key that opens its private Wallet journal.
        const resolved = Array.isArray(state) && state.length <= 1000 && state.every(entry =>
          family==='wallet-deferred-sends' ? entry?.status==='recorded'||entry?.status==='not-sent' : entry?.original!=null);
        if(!resolved)throw Error('Keep this Identity Record while nearby payments are awaiting confirmation. Open Send or Receive to check their status.');
        continue;
      }
      if(family==='ownership-share-transfers'){
        const checkpoint=(await import('./ownership-share-transfer')).readOwnershipShareCheckpoint(state,digest);
        if(checkpoint?.current.status==='submitted')throw Error('Keep this ID until its ownership transfer is confirmed. Reopen Send ownership to recover the exact request.');
        continue;
      }
      if(family==='share-certificates'){
        const checkpoint=(await import('./share-certificates')).readShareCertificateCheckpoint(state,digest);
        if(checkpoint?.current.status==='pending')throw Error('Keep this ID until its certificate operation is confirmed. Reopen Certificates to continue the exact request.');
        continue;
      }
      if(family==='twin-credit-purchase'){
        if((await import('./twin-credit-purchase-intent')).readTwinCreditPurchaseIntent(state,digest))throw Error('Keep this identity until its credit purchase outcome is confirmed. Reopen the same top-up to recover it.');
        continue;
      }
      if(family==='hosted-checkouts'){
        const {readHostedCheckoutState,hasPendingHostedCheckout}=await import('./checkout-state'),checkout=await readHostedCheckoutState(state,digest);
        if(!checkout||hasPendingHostedCheckout(checkout))throw Error('Keep this identity while its checkout is pending. Reopen the original payment to check its result.');
        continue;
      }
      if(family==='connected-notes'){
        if(await(await import('./connected-note-runtime')).hasHeldConnectedNotes(state,{restore:ref=>loadOfflineNoteBlob({artifactSha256:digest},ref),verifySelfDepositCredit:async(source,receipt,expected)=>(await import('./connected-note-application')).verifyConnectedSelfDepositCredit(await(await import('./offline-notes')).loadBankNoteRuntime(),source,receipt,expected)}))throw Error('Keep this ID while connected Notes or their original issue results are held. Transfer or deposit the Notes before removing this device custody.');
        continue;
      }
      if(family==='backed-asset-publication'){const held=(await import('./backed-asset-publication')).readBackedPublicationState(state);if(held&&held.stage!=='published')throw Error('Finish or cancel the retained backed asset before removing this ID. Its original funding and publication recovery remain on this device.');continue;}
      if(family==='asset-publication'){
        if((await import('./asset-publication')).hasPendingAssetPublication(state))throw Error('Finish the retained asset publication before removing this ID. Its exact original and delivery outcome remain on this device.');
        continue;
      }
      if(family==='received-note-deposits'){
        const received=(await import('./note-received-deposits')).readReceivedNoteDepositCheckpoint(state);
        if(!received)throw Error('BANK_NOTE_PRIVATE_SOURCE_INVALID');
        if(Object.values(received.entries).some(row=>row.status!=='confirmed'))throw Error('Keep this ID while received Notes await reconciliation. Connect to confirm their exact deposit before removing or replacing this ID. An Identity Record backup does not include these encrypted originals.');
        continue;
      }
      if(family==='received-proof'){const received=await(await import('./received-proof')).readReceivedProofState(state);if(received?.current.status!=='held')throw Error('Finish receiving your saved original before removing this ID. Its exact claim and recovery remain on this device.');continue;}
      // This retention guard grants no financial authority. A reserved receiving
      // slot may already be addressed by an incoming note outside this tab.
      const native=family==='native-payments'||family==='native-assets';
      const wallet=family==='wallet-sends'||family==='market-trades';
      if(family==='market-trades')await(await import('./market-trade')).validateMarketTradeState(state);
      const held=wallet ? !state||state.schema!==`bank.${family}.v1`||state.authority!==(family==='market-trades'?'market-observation':'wallet-observation')||!Array.isArray(state.history)||state.history.length>1000||!state.current||[...state.history,state.current].some(checkpoint=>!checkpoint||!['recorded','not-sent'].includes(checkpoint.status)) : native ? !state||state.schema!==`bank.${family}.v1`||!Array.isArray(state.history)||state.history.length>1000||!state.current||[...state.history,state.current].some(checkpoint=>!checkpoint||!['committed','zero-write'].includes(checkpoint.state)) : family==='offline-notes'
        ? !state||state.schema!=='receiz.bank.offline-notes-device.v1'||state.create||Object.keys(state.receivers??{}).length||Object.values(state.deposits??{}).some(v=>!(v as {creditRef?:string}).creditRef)||Object.entries(state.notes??{}).some(([id,v])=>!(v as {transferComplete?:boolean}).transferComplete&&!state.deposits?.[id]?.creditRef)
        : !state||state.schema!=='receiz.bank.prepared-notes-device.v1'||state.create||Object.values(state.slots??{}).some(v=>(v as {status:string}).status==='reserved')||Object.values(state.components??{}).some(v=>!(v as {exhausted?:boolean}).exhausted)||Object.values(state.journal?.deposits??{}).some(v=>(v as {phase:string}).phase!=='complete')||Object.entries(state.notes??{}).some(([id,v])=>!(v as {transferComplete?:boolean}).transferComplete&&state.journal?.deposits?.[id]?.phase!=='complete');
      if(held&&(native||wallet))throw new Error('Keep this device until the retained transaction outcome is resolved. An Identity Record backup does not include its private execution recovery.');
      if(held)throw new Error('Keep this device while Offline Notes, prepared value or receiving requests are held or pending. Deposit or transfer your notes before removing this ID. An Identity Record backup does not restore device note custody.');
      if(family==='native-assets'){
        // A status flag cannot turn an unconfirmed intent into disposable
        // custody. Reopen its exact terminal evidence before allowing removal.
        const {verifyNativeAssetSource}=await import('./native-asset');
        const {inspectNativeAssetReview}=await import('./native-asset-protocol');
        for(const checkpoint of [...state.history,state.current]){
          const p=checkpoint.prepared,review=inspectNativeAssetReview({schema:p?.schema,request:p?.request,keyId:p?.keyId,planDigest:p?.planDigest,terms:p?.terms});
          const {packet}=await verifyNativeAssetSource(checkpoint.source,review);
          if(packet.status!==checkpoint.state)throw Error('BANK_ASSET_CHECKPOINT_INVALID');
        }
      }
    }
  } finally {db.close();}
  return rows;
}
async function changeHeldIdentity(previous: SavedIdentity | null, next: SavedIdentity | null, guard?: Awaited<ReturnType<typeof noteRemovalGuard>>, preserveHistoryScope = false) {
  const db = await database(); try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['identity', 'operations'], 'readwrite'), identities = tx.objectStore('identity'), read = identities.get('current');
    const apply = (current?: SavedIdentity) => { if (next) identities.put({ ...next, ...(preserveHistoryScope && current?.privateHistoryScopeId ? { privateHistoryScopeId: current.privateHistoryScopeId } : {}) }, 'current'); else identities.delete('current'); };
    read.onsuccess = () => {
      const current = read.result as SavedIdentity | undefined;
      if (!equalCipher(current?.bytes, previous?.bytes) || !equalCipher(current?.iv, previous?.iv) || JSON.stringify(current?.bankOperation) !== JSON.stringify(previous?.bankOperation)) { tx.abort(); return; }
      if (!guard) { apply(current); return; }
      let remaining=guard.length;
      for(const item of guard){const check=tx.objectStore('operations').get(item.key);check.onsuccess=()=>{const row=check.result as PrivateBankOperation|undefined;if(!equalCipher(row?.bytes,item.row?.bytes)||!equalCipher(row?.iv,item.row?.iv)){tx.abort();return;}if(--remaining===0)apply(current);};}
    };
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(new Error('Device identity or note custody changed. Reopen this action and try again.'));
  }); } finally { db.close(); }
}
export async function saveDeviceIdentity(bytes: Uint8Array, filename: string, phrase: string, readConsent: boolean, protectedTransport?: ProtectedIdentityTransport, onlyIfEmpty=false) {
  const previous = await held();if(onlyIfEmpty&&previous)throw Error('BANK_IDENTITY_ALREADY_PRESENT');
  const same = !!previous && equalCipher(await identityBytes(previous), bytes), guard = previous && !same ? await noteRemovalGuard(previous) : undefined;
  const wrappingKey = same ? previous!.wrappingKey : await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12)); const aad = new TextEncoder().encode('receiz.bank.device-identity.v1');
  const wrappedPhrase = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, wrappingKey, new TextEncoder().encode(phrase));
  const artifactIv = crypto.getRandomValues(new Uint8Array(12)), encryptedSource = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: artifactIv, additionalData: new TextEncoder().encode('receiz.bank.private-identity-source.v1') }, wrappingKey, new Uint8Array(bytes));
  const value: SavedIdentity = { ...(same ? previous : {}), schema: 'receiz.bank.device-identity.v1', bytes: encryptedSource, artifactIv, filename, wrappingKey, iv, wrappedPhrase, readConsent };
  if (protectedTransport) { const transportIv = crypto.getRandomValues(new Uint8Array(12)); value.protectedTransport = { iv: transportIv, bytes: await crypto.subtle.encrypt({ name: 'AES-GCM', iv: transportIv, additionalData: new TextEncoder().encode('receiz.bank.protected-identity-transport.v1') }, wrappingKey, new TextEncoder().encode(JSON.stringify({ bytes: [...protectedTransport.bytes], phrase: protectedTransport.phrase }))) }; }
  await changeHeldIdentity(previous, value, guard, same);
}
export async function loadDeviceIdentity(): Promise<{ bytes: Uint8Array; filename: string; phrase: string; readConsent: boolean; protectedTransport?: ProtectedIdentityTransport } | null> {
  const saved = await held(); if (!saved) return null;
  if (saved.schema !== 'receiz.bank.device-identity.v1' || saved.wrappingKey.extractable || !saved.bytes || saved.bytes.byteLength > 32 * 1024 * 1024 + 16) throw new Error('The saved device identity could not be opened. Import your Identity Record again.');
  const phrase = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(saved.iv), additionalData: new TextEncoder().encode(saved.schema) }, saved.wrappingKey, saved.wrappedPhrase);
  let protectedTransport: ProtectedIdentityTransport | undefined;
  if (saved.protectedTransport) { const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(saved.protectedTransport.iv), additionalData: new TextEncoder().encode('receiz.bank.protected-identity-transport.v1') }, saved.wrappingKey, saved.protectedTransport.bytes); const transport = JSON.parse(new TextDecoder().decode(clear)); protectedTransport = { bytes: new Uint8Array(transport.bytes), phrase: transport.phrase }; }
  return { bytes: await identityBytes(saved), filename: saved.filename, phrase: new TextDecoder().decode(phrase), readConsent: saved.readConsent === true, protectedTransport };
}

export type RetainedDeviceIdentity = NonNullable<Awaited<ReturnType<typeof loadDeviceIdentity>>>;
export type VerifiedEmailAccountSelection = Readonly<{
  saved: RetainedDeviceIdentity | null;
  activateRetained(): Promise<void>;
  retainRecovered(identity: RetainedDeviceIdentity): Promise<void>;
}>;
const verifiedEmailAccountSlot = (uid: string) => {
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(uid)) throw Error('VERIFIED_EMAIL_ACCOUNT_UID_INVALID');
  return `verified-email-account:${uid}`;
};
async function openRetainedDeviceIdentity(saved: SavedIdentity): Promise<RetainedDeviceIdentity> {
  if (saved.schema !== 'receiz.bank.device-identity.v1' || !saved.wrappingKey || saved.wrappingKey.extractable || !saved.bytes || saved.bytes.byteLength > 32 * 1024 * 1024 + 16) throw Error('VERIFIED_EMAIL_ACCOUNT_CUSTODY_INVALID');
  const phrase = await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(saved.iv),additionalData:new TextEncoder().encode(saved.schema)},saved.wrappingKey,saved.wrappedPhrase);
  let protectedTransport: ProtectedIdentityTransport | undefined;
  if (saved.protectedTransport) {
    const clear = await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(saved.protectedTransport.iv),additionalData:new TextEncoder().encode('receiz.bank.protected-identity-transport.v1')},saved.wrappingKey,saved.protectedTransport.bytes);
    const value = JSON.parse(new TextDecoder().decode(clear));
    protectedTransport = {bytes:new Uint8Array(value.bytes),phrase:value.phrase};
  }
  return {bytes:await identityBytes(saved),filename:saved.filename,phrase:new TextDecoder().decode(phrase),readConsent:saved.readConsent===true,protectedTransport};
}
async function prepareRetainedDeviceIdentity(input: RetainedDeviceIdentity): Promise<SavedIdentity> {
  if (!input.readConsent || !input.bytes.length || input.bytes.length > 32 * 1024 * 1024) throw Error('VERIFIED_EMAIL_ACCOUNT_CUSTODY_INVALID');
  const wrappingKey = await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12)),artifactIv = crypto.getRandomValues(new Uint8Array(12));
  const wrappedPhrase = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('receiz.bank.device-identity.v1')},wrappingKey,new TextEncoder().encode(input.phrase));
  const bytes = await crypto.subtle.encrypt({name:'AES-GCM',iv:artifactIv,additionalData:new TextEncoder().encode('receiz.bank.private-identity-source.v1')},wrappingKey,new Uint8Array(input.bytes));
  const saved: SavedIdentity = {schema:'receiz.bank.device-identity.v1',bytes,artifactIv,filename:input.filename,wrappingKey,iv,wrappedPhrase,readConsent:true};
  if (input.protectedTransport) {
    const transportIv = crypto.getRandomValues(new Uint8Array(12));
    saved.protectedTransport = {iv:transportIv,bytes:await crypto.subtle.encrypt({name:'AES-GCM',iv:transportIv,additionalData:new TextEncoder().encode('receiz.bank.protected-identity-transport.v1')},wrappingKey,new TextEncoder().encode(JSON.stringify({bytes:[...input.protectedTransport.bytes],phrase:input.protectedTransport.phrase})))};
  }
  return saved;
}
function sameRetainedIdentity(left: SavedIdentity | null | undefined, right: SavedIdentity | null | undefined) {
  if (!left || !right) return !left && !right;
  return left.schema === right.schema && left.readConsent === right.readConsent && equalCipher(left.bytes,right.bytes)
    && equalCipher(left.iv,right.iv) && equalCipher(left.artifactIv,right.artifactIv) && equalCipher(left.wrappedPhrase,right.wrappedPhrase)
    && equalCipher(left.protectedTransport?.bytes,right.protectedTransport?.bytes) && equalCipher(left.protectedTransport?.iv,right.protectedTransport?.iv)
    && JSON.stringify(left.bankOperation) === JSON.stringify(right.bankOperation);
}
/** Only a custody selection beneath already-admitted account proof. Slot IDs
 * locate opaque saved records; callers must SDK-admit and verify the target UID
 * before activation. No lookup can authenticate an account or create one.
 * The caller holds the existing device-entry lock for preparation and commit. */
export async function prepareVerifiedEmailAccountSelection(previous: {accountUid:string;artifactSha256:string} | null, targetUid: string): Promise<VerifiedEmailAccountSelection> {
  const targetSlot = verifiedEmailAccountSlot(targetUid),previousSlot = previous ? verifiedEmailAccountSlot(previous.accountUid) : null;
  const expected = await held();
  if (Boolean(expected) !== Boolean(previous) || previousSlot === targetSlot) throw Error('VERIFIED_EMAIL_ACCOUNT_CUSTODY_CHANGED');
  if (expected && previous) {
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(await identityBytes(expected))))].map(value=>value.toString(16).padStart(2,'0')).join('');
    if (digest !== previous.artifactSha256) throw Error('VERIFIED_EMAIL_ACCOUNT_CUSTODY_CHANGED');
  }
  const db = await database();let retained: SavedIdentity | null,previousRetained: SavedIdentity | null;
  try {
    const records=db.transaction('identity').objectStore('identity');
    const read=(slot:string)=>new Promise<SavedIdentity | null>((resolve,reject)=>{const value=records.get(slot);value.onsuccess=()=>resolve(value.result??null);value.onerror=()=>reject(value.error);});
    [retained,previousRetained]=await Promise.all([read(targetSlot),previousSlot?read(previousSlot):Promise.resolve(null)]);
  } finally {db.close();}
  // A prior explicit import can leave another full record for the same account.
  // Never overwrite distinct custody just because its account label matches.
  if(previousRetained)throw Error('VERIFIED_EMAIL_ACCOUNT_RETAINED_COLLISION');
  const saved = retained ? await openRetainedDeviceIdentity(retained) : null;
  if (saved && !saved.readConsent) throw Error('VERIFIED_EMAIL_ACCOUNT_SAVED_ACCESS_REQUIRED');
  const guard = expected ? await noteRemovalGuard(expected) : [];
  let committed = false;
  const commit = async (next: SavedIdentity) => {
    if (committed) throw Error('VERIFIED_EMAIL_ACCOUNT_SELECTION_COMPLETED');
    const store = await database();
    try {await new Promise<void>((resolve,reject)=>{
      const tx=store.transaction(['identity','operations'],'readwrite'),records=tx.objectStore('identity');
      const currentRead=records.get('current'),targetRead=records.get(targetSlot),previousRead=previousSlot?records.get(previousSlot):null;
      let ready=0,current:SavedIdentity|undefined,target:SavedIdentity|undefined,oldInactive:SavedIdentity|undefined,failure:unknown;
      const refuse=(error:unknown)=>{failure=error;try{tx.abort();}catch{/* Already aborted. */}};
      const apply=()=>{try{
        // Preserve the actual latest complete row, including private checkpoint
        // metadata. Its wrapping key still decrypts every old private source.
        if (current && previousSlot) records.put(current,previousSlot);
        records.put(next,'current');records.delete(targetSlot);
      }catch(error){refuse(error);}};
      const admitted=()=>{
        if(++ready!==(previousRead?3:2))return;
        if(!sameRetainedIdentity(current,expected)||!sameRetainedIdentity(target,retained)||!sameRetainedIdentity(oldInactive,previousRetained)){refuse(Error('VERIFIED_EMAIL_ACCOUNT_CUSTODY_CHANGED'));return;}
        if(!guard.length){apply();return;}
        let remaining=guard.length;
        for(const item of guard){const read=tx.objectStore('operations').get(item.key);read.onsuccess=()=>{
          const row=read.result as PrivateBankOperation|undefined;
          if(!equalCipher(row?.bytes,item.row?.bytes)||!equalCipher(row?.iv,item.row?.iv)){refuse(Error('VERIFIED_EMAIL_ACCOUNT_CUSTODY_CHANGED'));return;}
          if(--remaining===0)apply();
        };}
      };
      currentRead.onsuccess=()=>{current=currentRead.result;admitted();};targetRead.onsuccess=()=>{target=targetRead.result;admitted();};
      if(previousRead)previousRead.onsuccess=()=>{oldInactive=previousRead.result;admitted();};
      tx.oncomplete=()=>{committed=true;resolve();};tx.onerror=()=>reject(failure??tx.error);tx.onabort=()=>reject(failure??tx.error??Error('VERIFIED_EMAIL_ACCOUNT_CUSTODY_CHANGED'));
    });} finally {store.close();}
  };
  return Object.freeze({saved,activateRetained:async()=>{if(!retained)throw Error('VERIFIED_EMAIL_ACCOUNT_CUSTODY_MISSING');await commit(retained);},retainRecovered:async(input:RetainedDeviceIdentity)=>{if(retained)throw Error('VERIFIED_EMAIL_ACCOUNT_CUSTODY_EXISTS');await commit(await prepareRetainedDeviceIdentity(input));}});
}

/** Retain derived transport under the same original; never install identity
 * custody or overwrite a newer observation, note intent or account selection. */
export async function saveProtectedIdentityTransport(binding: { artifactSha256: string }, transport: ProtectedIdentityTransport): Promise<void> {
  if (!transport.bytes.length || transport.bytes.length > 32 * 1024 * 1024) throw Error('IDENTITY_TRANSPORT_CAPACITY');
  const saved = await held(); if (!saved) throw Error('IDENTITY_TRANSPORT_IDENTITY_UNAVAILABLE');
  await sameSavedIdentity(saved, binding);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('receiz.bank.protected-identity-transport.v1') }, saved.wrappingKey, new TextEncoder().encode(JSON.stringify({ bytes: [...transport.bytes], phrase: transport.phrase })));
  const db = await database(); try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('identity', 'readwrite'), store = tx.objectStore('identity'), read = store.get('current');
    read.onsuccess = () => {
      const current = read.result as SavedIdentity | undefined;
      if (!current || !equalCipher(current.bytes, saved.bytes) || !equalCipher(current.iv, saved.iv)) { tx.abort(); return; }
      store.put({ ...current, protectedTransport: { iv, bytes } }, 'current');
    };
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(Error('IDENTITY_TRANSPORT_IDENTITY_CHANGED'));
  }); } finally { db.close(); }
}
export async function forgetDeviceIdentity() { const saved = await held(); if (!saved) return; const guard = await noteRemovalGuard(saved); await changeHeldIdentity(saved, null, guard); }

interface PrivateSource { key: string; identityDigest: string; filename: string; iv: Uint8Array; bytes: ArrayBuffer; role?: 'account-coordination' | 'account-genesis'; }
export async function saveDepositSource(binding: { artifactSha256: string }, bytes: Uint8Array, filename: string, digest: string, role?: PrivateSource['role']): Promise<void> {
  if (bytes.length > 32 * 1024 * 1024 || !/^[a-f0-9]{64}$/.test(digest)) throw new Error('This proof exceeds supported device custody.');
  const saved = await held(); if (!saved) throw new Error('Open your identity before saving a proof.');
  const hash = async (source: ArrayBuffer) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', source))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  if (await hash(new Uint8Array(await identityBytes(saved)).buffer) !== binding.artifactSha256 || await hash(new Uint8Array(bytes).buffer) !== digest) throw new Error('The held proof or identity changed before saving.');
  const key = `${binding.artifactSha256}|${digest}`, iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(key) }, saved.wrappingKey, new Uint8Array(bytes));
  const value: PrivateSource = { key, identityDigest: binding.artifactSha256, filename, iv, bytes: encrypted, ...(role ? { role } : {}) };
  const db = await database(); try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['identity', 'sources'], 'readwrite'), read = tx.objectStore('identity').get('current'), prior = new Uint8Array(saved.bytes);
    read.onsuccess = () => { const current = read.result as SavedIdentity | undefined;
      if (!current || current.bytes.byteLength !== prior.length || !new Uint8Array(current.bytes).every((byte, index) => byte === prior[index])) { tx.abort(); return; }
      tx.objectStore('sources').put(value, key);
    };
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(new Error('Your identity changed before the proof was saved.'));
  }); } finally { db.close(); }
}
export async function loadDepositSources(binding: { artifactSha256: string }, options: { requireComplete?: boolean; originalsOnly?: boolean; digests?: readonly string[] } = {}): Promise<{ bytes: Uint8Array; filename: string; role?: PrivateSource['role'] }[]> {
  if (options.digests && (options.digests.length > 8 || options.digests.some(digest => !/^[a-f0-9]{64}$/u.test(digest)))) throw Error('PROOF_SOURCE_INVALID');
  const saved = await held(); if (!saved) { if (options.requireComplete) throw Error('PROOF_IDENTITY_CLOSED'); return []; }
  if (options.requireComplete) await sameSavedIdentity(saved, binding);
  const db = await database(); let values: PrivateSource[];
  try {
    const store = db.transaction('sources').objectStore('sources');
    values = options.digests ? (await Promise.all([...new Set(options.digests)].map(digest => new Promise<PrivateSource | undefined>((resolve, reject) => { const req = store.get(`${binding.artifactSha256}|${digest}`); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); })))).filter((value): value is PrivateSource => Boolean(value))
      : await new Promise((resolve, reject) => { const prefix=binding.artifactSha256+'|'; const req = store.getAll(typeof IDBKeyRange==='undefined'?undefined:IDBKeyRange.bound(prefix,prefix+'\uffff')); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
  } finally { db.close(); }
  const sources: { bytes: Uint8Array; filename: string; role?: PrivateSource['role'] }[] = [];
  for (const value of values.filter(value => value.identityDigest === binding.artifactSha256 && (!options.originalsOnly || !value.role))) {
    try { const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(value.iv), additionalData: new TextEncoder().encode(value.key) }, saved.wrappingKey, value.bytes); sources.push({ bytes: new Uint8Array(bytes), filename: value.filename, ...(value.role ? { role: value.role } : {}) }); } catch (cause) { if (options.requireComplete) throw cause; /* Unavailable exact sources cannot project holdings. */ }
  }
  return sources;
}

async function openCardRow(saved: SavedIdentity, row: NonNullable<SavedIdentity['cardOperation']>, binding: { artifactSha256: string }) {
  const applicationId = cardOperationApplicationId(row.applicationId);
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(row.iv), additionalData: new TextEncoder().encode('receiz.bank.card|' + applicationId + '|' + binding.artifactSha256) }, saved.wrappingKey, row.bytes);
  const value = JSON.parse(new TextDecoder().decode(clear));
  if (value.applicationId && value.applicationId !== applicationId) throw new Error('The unfinished deposit registration changed.');
  if (value.operationId !== row.operationId) throw new Error('The retained deposit binding changed.');
  return { ...value, applicationId } as unknown;
}
export async function loadCardOperation(binding: { artifactSha256: string }): Promise<unknown> {
  const saved = await held();
  return saved?.cardOperation ? openCardRow(saved, saved.cardOperation, binding) : null;
}
// A retained checkout may be archived with no current operation. Keep that
// distinction without reopening the identity or decrypting the current row twice.
export async function loadCardOperationSet(binding: { artifactSha256: string }) {
  const saved = await held();
  if (!saved) return { current: null, operations: [] };
  await sameSavedIdentity(saved, binding);
  if ((saved.cardArchive?.length ?? 0) > 24) throw new Error('Check your retained card deposits before continuing.');
  const operations: unknown[] = [];
  const current = saved.cardOperation ? await openCardRow(saved, saved.cardOperation, binding) : null;
  if (current) operations.push(current);
  for (const row of (saved.cardArchive ?? []).slice().reverse()) operations.push(await openCardRow(saved, row, binding));
  return { current, operations };
}
export async function loadCardOperations(binding: { artifactSha256: string }): Promise<unknown[]> {
  return (await loadCardOperationSet(binding)).operations;
}
export async function saveCardOperation(binding: { artifactSha256: string }, value: unknown | null, onlyIfEmpty = false, expectedOperationId?: string, archivePrevious = false): Promise<void> {
  const saved = await held(); if (!saved) throw new Error('Open your identity before starting a deposit.');
  if (archivePrevious) { const previous = (saved.cardOperation ? await openCardRow(saved, saved.cardOperation, binding) : null) as { stage?: string; operationId?: string } | null; if (!value || !expectedOperationId || previous?.stage !== 'ready' || previous.operationId !== expectedOperationId) throw new Error('Resolve the previous checkout before starting another.'); }
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(await identityBytes(saved))))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  if (digest !== binding.artifactSha256) throw new Error('Your identity changed before deposit.');
  const applicationId = cardOperationApplicationId((value as { applicationId?: unknown } | null)?.applicationId ?? BANK_APPLICATION_ID);
  const iv = crypto.getRandomValues(new Uint8Array(12)), bytes = value === null ? null : await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(`receiz.bank.card|${applicationId}|${binding.artifactSha256}`) }, saved.wrappingKey, new TextEncoder().encode(JSON.stringify({ ...value as Record<string, unknown>, applicationId })));
  const db = await database(); try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('identity', 'readwrite'), store = tx.objectStore('identity'), read = store.get('current'), prior = new Uint8Array(saved.bytes), priorIv = new Uint8Array(saved.iv);
    read.onsuccess = () => { const current = read.result as SavedIdentity | undefined;
      if (!current || current.bytes.byteLength !== prior.length || !new Uint8Array(current.bytes).every((byte, index) => byte === prior[index]) || !new Uint8Array(current.iv).every((byte, index) => byte === priorIv[index]) || onlyIfEmpty && current.cardOperation && !archivePrevious) { tx.abort(); return; }
      if (expectedOperationId && current.cardOperation?.operationId !== expectedOperationId) {
        if (archivePrevious || bytes) { tx.abort(); return; }
        if (!bytes && current.cardArchive?.some(item => item.operationId === expectedOperationId)) store.put({ ...current, cardArchive: current.cardArchive.filter(item => item.operationId !== expectedOperationId) }, 'current');
        return;
      }
      const next = { ...current };
      if (archivePrevious && current.cardOperation) {
        if (!saved.cardOperation || !new Uint8Array(current.cardOperation.iv).every((byte, i) => byte === saved.cardOperation!.iv[i]) || current.cardOperation.iv.length !== saved.cardOperation.iv.length) { tx.abort(); return; }
        if ((current.cardArchive?.length ?? 0) >= 24) { tx.abort(); return; } next.cardArchive = [...(current.cardArchive ?? []), current.cardOperation]; }
      if (bytes) next.cardOperation = { operationId: (value as { operationId: string }).operationId, applicationId, iv, bytes }; else delete next.cardOperation; store.put(next, 'current');
    };
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(new Error('An unfinished card deposit already exists, or your identity changed. Reopen Deposit to check it.'));
  }); } finally { db.close(); }
}

// Encrypted choreography checkpoints are recovery mechanics, never proof
// admission. Every use must reopen their complete sources with the SDK.
type BankCheckpoint = import('./bank-execution').BankExecutionCheckpoint;
interface PrivateBankOperation { key: string; iv: Uint8Array; bytes: ArrayBuffer; }
function bankOperationKey(binding: { artifactSha256: string }, operationId: string): string {
  if (!/^[a-f0-9]{64}$/.test(binding.artifactSha256) || !/^[A-Za-z0-9_.:-]{1,200}$/.test(operationId)) throw new Error('BANK_EXECUTION_CHECKPOINT_INVALID');
  return `bank-operation|${BANK_STORAGE_APPLICATION_ID}|${binding.artifactSha256}|${operationId}`;
}
async function sameSavedIdentity(saved: SavedIdentity, binding: { artifactSha256: string }) {
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(await identityBytes(saved))))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  if (digest !== binding.artifactSha256) throw new Error('BANK_EXECUTION_IDENTITY_CHANGED');
}
type BankSessionIntent = import('./bank-native-session').BankSessionIntent;
function sessionAad(binding: { artifactSha256: string }): Uint8Array<ArrayBuffer> {
  if (!/^[a-f0-9]{64}$/.test(binding.artifactSha256)) throw new Error('BANK_SESSION_IDENTITY_INVALID');
  return new TextEncoder().encode(`bank-session|${BANK_STORAGE_APPLICATION_ID}|${binding.artifactSha256}`);
}
async function sessionIntent(saved: SavedIdentity, binding: { artifactSha256: string }, cipher = saved.bankSession): Promise<BankSessionIntent | null> {
  if (!cipher) return null;
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(cipher.iv), additionalData: sessionAad(binding) }, saved.wrappingKey, cipher.bytes);
  const value = JSON.parse(new TextDecoder().decode(clear)) as BankSessionIntent;
  if (value.schema !== 'bank.native-session-intent.v1' || !['pending', 'active', 'zero-write'].includes(value.state) || !['open', 'refresh'].includes(value.operation)) throw new Error('BANK_SESSION_INTENT_INVALID');
  return value;
}
function sessionKey(binding: { artifactSha256: string }, sourceDigest: string) {
  if (!/^[a-f0-9]{64}$/.test(sourceDigest)) throw new Error('BANK_SESSION_SOURCE_INVALID');
  return `bank-session|${BANK_STORAGE_APPLICATION_ID}|${binding.artifactSha256}|${sourceDigest}`;
}
export async function loadBankSessionIntent(binding: { artifactSha256: string }, sourceDigest?: string): Promise<BankSessionIntent | null> {
  const saved = await held(); if (!saved) throw new Error('BANK_SESSION_IDENTITY_UNAVAILABLE');
  await sameSavedIdentity(saved, binding);
  const current = await sessionIntent(saved, binding);
  if (!sourceDigest || current?.sourceDigest === sourceDigest) return current;
  const key = sessionKey(binding, sourceDigest), db = await database();
  let row: { key: string; iv: Uint8Array; bytes: ArrayBuffer } | undefined;
  try { row = await new Promise((resolve, reject) => { const request = db.transaction('operations').objectStore('operations').get(key); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); }); } finally { db.close(); }
  if (!row) return null;
  const value = await sessionIntent(saved, binding, row);
  if (row.key !== key || value?.sourceDigest !== sourceDigest) throw new Error('BANK_SESSION_SOURCE_CHANGED');
  return value;
}
export async function saveBankSessionIntent(binding: { artifactSha256: string }, value: BankSessionIntent, expected: BankSessionIntent | null): Promise<void> {
  const saved = await held(); if (!saved) throw new Error('BANK_SESSION_IDENTITY_UNAVAILABLE');
  await sameSavedIdentity(saved, binding);
  const previousCurrent = await sessionIntent(saved, binding);
  if (expected && expected.sourceDigest !== value.sourceDigest || JSON.stringify(await loadBankSessionIntent(binding, value.sourceDigest)) !== JSON.stringify(expected)) throw new Error('BANK_SESSION_INTENT_CHANGED');
  const clear = new TextEncoder().encode(JSON.stringify(value));
  if (value.schema !== 'bank.native-session-intent.v1' || clear.length > 256 * 1024) throw new Error('BANK_SESSION_INTENT_INVALID');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: sessionAad(binding) }, saved.wrappingKey, clear);
  const equalBytes = (a: ArrayBuffer | Uint8Array | undefined, b: ArrayBuffer | Uint8Array | undefined) => !a && !b || !!a && !!b && a.byteLength === b.byteLength && new Uint8Array(a).every((byte, index) => byte === new Uint8Array(b)[index]);
  const db = await database(); try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['identity', 'operations'], 'readwrite'), identities = tx.objectStore('identity'), operations = tx.objectStore('operations'), read = identities.get('current');
    read.onsuccess = () => {
      const current = read.result as SavedIdentity | undefined;
      if (!current || !equalBytes(current.bytes, saved.bytes) || !equalBytes(current.iv, saved.iv) || !equalBytes(current.bankSession?.bytes, saved.bankSession?.bytes) || !equalBytes(current.bankSession?.iv, saved.bankSession?.iv)) { tx.abort(); return; }
      // Different source objects have separate retained session requests.
      // Switching the displayed connection never discards the earlier intent.
      if (previousCurrent && current.bankSession && previousCurrent.sourceDigest !== value.sourceDigest) {
        const previousKey = sessionKey(binding, previousCurrent.sourceDigest);
        operations.put({ ...current.bankSession, key: previousKey }, previousKey);
      }
      const key = sessionKey(binding, value.sourceDigest);
      operations.put({ key, iv, bytes: encrypted }, key);
      identities.put({ ...current, bankSession: { iv, bytes: encrypted } }, 'current');
    };
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(new Error('BANK_SESSION_IDENTITY_OR_INTENT_CHANGED'));
  }); } finally { db.close(); }
}
export async function loadBankOperation(binding: { artifactSha256: string }): Promise<BankCheckpoint | null> {
  const saved = await held(); if (!saved?.bankOperation) return null;
  await sameSavedIdentity(saved, binding);
  const key = bankOperationKey(binding, saved.bankOperation.operationId);
  if (key !== saved.bankOperation.key) throw new Error('BANK_EXECUTION_APPLICATION_OR_SOURCE_CHANGED');
  const db = await database(); let row: PrivateBankOperation | undefined;
  try { row = await new Promise((resolve, reject) => { const request = db.transaction('operations').objectStore('operations').get(key); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); }); } finally { db.close(); }
  if (!row || row.key !== key) throw new Error('BANK_EXECUTION_EXACT_CHECKPOINT_UNAVAILABLE');
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(row.iv), additionalData: new TextEncoder().encode(key) }, saved.wrappingKey, row.bytes);
  const value = JSON.parse(new TextDecoder().decode(clear)) as BankCheckpoint;
  if (value.schema !== 'bank.execution-checkpoint.v1' || value.operationId !== saved.bankOperation.operationId || value.state !== saved.bankOperation.state || !isBankNativeApplicationId(value.plan.applicationId) || value.plan.attemptId !== value.operationId) throw new Error('BANK_EXECUTION_CHECKPOINT_INVALID');
  return value;
}
export async function saveBankOperation(binding: { artifactSha256: string }, value: BankCheckpoint, mode: 'new' | 'replace'): Promise<void> {
  if (value.schema !== 'bank.execution-checkpoint.v1' || !isBankNativeApplicationId(value.plan.applicationId) || value.plan.attemptId !== value.operationId || !['prepared', 'unknown', 'committed', 'zero-write'].includes(value.state)) throw new Error('BANK_EXECUTION_CHECKPOINT_INVALID');
  const previous = mode === 'replace' ? await loadBankOperation(binding) : null;
  if (mode === 'replace') {
    if (!previous || previous.operationId !== value.operationId) throw new Error('BANK_EXECUTION_CHECKPOINT_CHANGED');
    // These are exact retained mechanics, not proof admission. A changed plan
    // or source requires a new human review and cannot overwrite this intent.
    if (JSON.stringify(previous.plan) !== JSON.stringify(value.plan) || JSON.stringify(previous.transitionSet) !== JSON.stringify(value.transitionSet)) throw new Error('BANK_EXECUTION_INTENT_CHANGED');
    if (previous.accountSubjectId !== value.accountSubjectId || previous.sourcesRestored && !value.sourcesRestored) throw new Error('BANK_EXECUTION_ACCOUNT_SOURCE_CHANGED');
    if (['committed', 'zero-write'].includes(previous.state) && (previous.state !== value.state || JSON.stringify(previous.recovery) !== JSON.stringify(value.recovery))) throw new Error('BANK_EXECUTION_TERMINAL');
  }
  const saved = await held(); if (!saved) throw new Error('BANK_EXECUTION_IDENTITY_UNAVAILABLE');
  await sameSavedIdentity(saved, binding);
  const key = bankOperationKey(binding, value.operationId), clear = new TextEncoder().encode(JSON.stringify(value));
  if (clear.length > 32 * 1024 * 1024) throw new Error('BANK_EXECUTION_CHECKPOINT_CAPACITY');
  const iv = crypto.getRandomValues(new Uint8Array(12)), encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(key) }, saved.wrappingKey, clear);
  const row: PrivateBankOperation = { key, iv, bytes: encrypted };
  const db = await database(); try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['identity', 'operations'], 'readwrite'), identities = tx.objectStore('identity'), operations = tx.objectStore('operations'), read = identities.get('current');
    const prior = new Uint8Array(saved.bytes), priorIv = new Uint8Array(saved.iv); let reason = 'BANK_EXECUTION_CHECKPOINT_CHANGED';
    read.onsuccess = () => {
      const current = read.result as SavedIdentity | undefined;
      if (!current || current.bytes.byteLength !== prior.length || !new Uint8Array(current.bytes).every((byte, i) => byte === prior[i]) || !new Uint8Array(current.iv).every((byte, i) => byte === priorIv[i])) { reason = 'BANK_EXECUTION_IDENTITY_CHANGED'; tx.abort(); return; }
      if (mode === 'new' && current.bankOperation && ['prepared', 'unknown'].includes(current.bankOperation.state)) { reason = 'BANK_EXECUTION_PENDING'; tx.abort(); return; }
      if (mode === 'replace' && (current.bankOperation?.operationId !== value.operationId || current.bankOperation.key !== key || current.bankOperation.state !== previous?.state)) { tx.abort(); return; }
      const existing = operations.get(key);
      existing.onsuccess = () => {
        if (mode === 'new' && existing.result) { reason = 'BANK_EXECUTION_ATTEMPT_ALREADY_RETAINED'; tx.abort(); return; }
        // History entries remain held when a later intent becomes current.
        operations.put(row, key); identities.put({ ...current, bankOperation: { operationId: value.operationId, state: value.state, key } }, 'current');
      };
    };
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(new Error(reason));
  }); } finally { db.close(); }
}

// A private, source-bound observation supplies first paint, never movement authority.
export async function loadWalletObservation(binding: { keyId: string; artifactSha256: string }): Promise<import('./wallet-observation').WalletObservation | null> {
  try {
    const saved = await held() as SavedIdentity & { walletObservation?: { iv: Uint8Array; bytes: ArrayBuffer } };
    if (!saved?.walletObservation) return null;
    const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(saved.walletObservation.iv), additionalData: new TextEncoder().encode(`receiz.bank.wallet|${binding.keyId}|${binding.artifactSha256}`) }, saved.wrappingKey, saved.walletObservation.bytes);
    return readWalletObservation(JSON.parse(new TextDecoder().decode(clear)), binding);
  } catch { return null; }
}
type ReceivingNameBinding = {keyId:string;artifactSha256:string};
const receivingNameContext=(binding:ReceivingNameBinding)=>new TextEncoder().encode(`bankeiz.receiving-name.v1|${binding.keyId}|${binding.artifactSha256}`);
async function openReceivingName(saved:SavedIdentity,binding:ReceivingNameBinding):Promise<HeldReceivingName|null>{
  const entry=saved.receivingName;
  if(!entry)return null;
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(entry.iv),additionalData:receivingNameContext(binding)},saved.wrappingKey,entry.bytes);
  const value=JSON.parse(new TextDecoder().decode(clear));
  return typeof value?.accountUid==='string'&&typeof value.username==='string'&&/^[a-z0-9_]{3,24}$/.test(value.username)?value:null;
}
/** Same-device presentation of a checked account name. It conveys no login,
 * proof, or payment authority. Use the already admitted identity binding. */
export async function loadHeldReceivingName(binding:ReceivingNameBinding):Promise<HeldReceivingName|null>{
  try{const saved=await held();return saved?await openReceivingName(saved,binding):null;}catch{return null;}
}
export async function retainHeldReceivingName(binding:ReceivingNameBinding,name:HeldReceivingName,expected:HeldReceivingName|null):Promise<boolean>{
  const saved=await held();if(!saved)return false;
  await sameSavedIdentity(saved,binding);
  const previous=await openReceivingName(saved,binding);
  if(previous?.accountUid!==expected?.accountUid||previous?.username!==expected?.username)return false;
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:receivingNameContext(binding)},saved.wrappingKey,new TextEncoder().encode(JSON.stringify(name)));
  const db=await database();let retained=false;
  try{await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('identity','readwrite'),store=tx.objectStore('identity'),read=store.get('current');
    read.onsuccess=()=>{
      const current=read.result as SavedIdentity|undefined;
      if(!current||!equalCipher(current.bytes,saved.bytes)||!equalCipher(current.iv,saved.iv)
        ||!equalCipher(current.receivingName?.bytes,saved.receivingName?.bytes)||!equalCipher(current.receivingName?.iv,saved.receivingName?.iv))return;
      store.put({...current,receivingName:{iv,bytes}},'current');retained=true;
    };
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });return retained;}finally{db.close();}
}
// Execution must not use the tolerant first-paint cache reader: an unreadable
// observation can still carry a durable local Note successor in another tab.
export async function assertWalletSendCustody(binding:{keyId:string;artifactSha256:string}):Promise<void>{
  const saved=await held();if(!saved)throw Error('BANK_WALLET_PRIVATE_CUSTODY_UNAVAILABLE');
  await sameSavedIdentity(saved,binding);
  const row=saved.walletObservation;if(!row)return;
  if(row.localHeadDigest!==undefined)throw Error('BANK_WALLET_LOCAL_HEAD_REQUIRED');
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(row.iv),additionalData:new TextEncoder().encode(`receiz.bank.wallet|${binding.keyId}|${binding.artifactSha256}`)},saved.wrappingKey,row.bytes);
  const observation=readWalletObservation(JSON.parse(new TextDecoder().decode(clear)),binding);
  if(!observation)throw Error('BANK_WALLET_PRIVATE_CUSTODY_UNAVAILABLE');
  if(observation.source==='local-note-head'||observation.localHeadDigest)throw Error('BANK_WALLET_LOCAL_HEAD_REQUIRED');
}
export async function restoreKnownWalletObservation(): Promise<import('./wallet-observation').WalletObservation | null> {
  try {
    const saved = await held() as SavedIdentity & { walletObservation?: { iv: Uint8Array; bytes: ArrayBuffer; binding?: { keyId: string; artifactSha256: string } } };
    const binding = saved?.walletObservation?.binding; if (!saved?.readConsent || !binding) return null;
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(await identityBytes(saved))))].map(byte => byte.toString(16).padStart(2, '0')).join('');
    if (digest !== binding.artifactSha256) return null;
    return await loadWalletObservation(binding);
  } catch { return null; }
}
export async function saveWalletObservation(binding: { keyId: string; artifactSha256: string }, wallet: import('./shared-wallet').SharedWallet, observedAt: string, history?: import('./wallet-series').WalletPoint[], source?: import('./wallet-observation').WalletObservation['source'], localHeadDigest?: string, historyBasis?: import('./wallet-observation').WalletObservation['historyBasis'], walletScope?: import('./wallet-observation').WalletObservation['walletScope'], quoteHold?: import('./wallet-observation').WalletQuoteHold, chartSource?: import('./composite-wallet-history').CompositeWalletSource): Promise<void> {
  try {
    const saved = await held(); if (!saved) return;
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(await identityBytes(saved))))].map(byte => byte.toString(16).padStart(2, '0')).join('');
    if (digest !== binding.artifactSha256) return;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const value = { schema: 'receiz.bank.private-wallet-observation.v1', authority: 'read-only-observation', applicationId: BANK_APPLICATION_ID, keyId: binding.keyId, artifactSha256: binding.artifactSha256, wallet, observedAt, history, ...(chartSource ? {chartSource} : {}), ...(quoteHold ? {quoteHold} : {}), ...(walletScope ? {walletScope} : {}), ...(historyBasis ? {historyBasis} : {}), ...(source ? { source } : {}), ...(localHeadDigest ? {localHeadDigest} : {}) };
    const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(`receiz.bank.wallet|${binding.keyId}|${binding.artifactSha256}`) }, saved.wrappingKey, new TextEncoder().encode(JSON.stringify(value)));
    const db = await database(); try { await new Promise<void>((resolve, reject) => {
      const priorBytes = new Uint8Array(saved.bytes);
      const tx = db.transaction('identity', 'readwrite'), store = tx.objectStore('identity'), read = store.get('current');
      read.onsuccess = () => { const current = read.result as SavedIdentity | undefined;
        // Compare exact held bytes in the write transaction; a replaced/removed ID cannot be revived.
        if (current && current.bytes.byteLength === saved.bytes.byteLength && new Uint8Array(current.bytes).every((byte, index) => byte === priorBytes[index]) && (!current.walletObservation?.localHeadDigest || current.walletObservation.localHeadDigest === localHeadDigest)) store.put({ ...current, walletObservation: { iv, bytes, binding: { keyId: binding.keyId, artifactSha256: binding.artifactSha256 }, ...(localHeadDigest ? {localHeadDigest} : {}) } }, 'current'); };
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
    }); } finally { db.close(); }
  } catch { /* Retention failure changes no account source or identity. */ }
}

/** Private display history. It never replaces sealed history or supplies execution authority. */
export interface PrivateHistoryCache { schema: 'bank.private-history-cache.v1'; accountUid: string; observedAt: string; records: import('./public-network').PublicRecord[]; nextCursor: string | null; pages?: {cursor:string|null;json?:string}[]; }
function privateHistoryKey(binding: { artifactSha256: string }, accountUid: string) {
  if (!/^[a-f0-9]{64}$/.test(binding.artifactSha256) || !/^[A-Za-z0-9_.:-]{1,128}$/.test(accountUid)) throw new Error('PRIVATE_HISTORY_BINDING_INVALID');
  return `private-history|${BANK_STORAGE_APPLICATION_ID}|${binding.artifactSha256}|${accountUid}`;
}
function validatePrivateHistoryCache(value: PrivateHistoryCache, accountUid: string) {
  if (value.schema !== 'bank.private-history-cache.v1' || value.accountUid !== accountUid || !Array.isArray(value.records) || value.records.length > 100000 || !Number.isFinite(Date.parse(value.observedAt)) || value.nextCursor !== null && !/^[A-Za-z0-9_-]{1,2048}$/.test(value.nextCursor)) throw Error('PRIVATE_HISTORY_CACHE_INVALID');
  if (value.pages) {
    // Reuse the source-page validation already required on restore. This also
    // upgrades older retained display rows without another read or parse.
    const flows=new Map<string,import('./public-network').PublicRecord['accountFlow']>();
    const flowConflicts=new Set<string>();
    const purposes=new Map<string,{kind:string;ledgerEntryKind?:string;reserveCreditKind?:string}>();
    validatePrivateLedgerPages(value.pages, accountUid,page=>{for(const record of page.records){
      const purpose=purposes.get(record.id)??{kind:record.kind};
      for(const key of ['ledgerEntryKind','reserveCreditKind'] as const)if(typeof record.details?.[key]==='string')purpose[key]=record.details[key];
      purposes.set(record.id,purpose);
      if(record.accountFlowConflict){flowConflicts.add(record.id);flows.set(record.id,undefined);}
      if(!record.accountFlow)continue;
      if(!flows.has(record.id))flows.set(record.id,record.accountFlow);
      else if(flows.get(record.id)!==record.accountFlow){flows.set(record.id,undefined);flowConflicts.add(record.id);}
    }});
    value.records=value.records.map(record=>{
      const purpose=purposes.get(record.id),details=purpose?.kind===record.kind?{...(purpose.ledgerEntryKind?{ledgerEntryKind:purpose.ledgerEntryKind}:{}),...(purpose.reserveCreditKind?{reserveCreditKind:purpose.reserveCreditKind}:{})}:{};
      if((!flows.has(record.id)||flows.get(record.id)===record.accountFlow)&&
        (!flowConflicts.has(record.id)||record.accountFlowConflict)&&
        (!details.ledgerEntryKind||record.details?.ledgerEntryKind===details.ledgerEntryKind)&&
        (!details.reserveCreditKind||record.details?.reserveCreditKind===details.reserveCreditKind))return record;
      return {...record,...(flows.has(record.id)?{accountFlow:flows.get(record.id)}:{}),...(flowConflicts.has(record.id)?{accountFlowConflict:true as const}:{}),...(Object.keys(details).length?{details:{...record.details,...details}}:{})};
    });
  }
}
async function readPrivateHistoryRow(db: IDBDatabase, key: string): Promise<PrivateBankOperation | undefined> {
  return await new Promise((resolve, reject) => { const request = db.transaction('operations').objectStore('operations').get(key); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
}
// Scope display history to this generation of the private encryption key. A
// reimport after removal has a new key, even for the exact same Identity Seal.
// Financial checkpoints deliberately retain their existing keys and guards.
async function privateHistoryScope(db: IDBDatabase, saved: SavedIdentity): Promise<string> {
  const valid = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value);
  if (saved.privateHistoryScopeId !== undefined) {
    if (!valid(saved.privateHistoryScopeId)) throw Error('PRIVATE_HISTORY_CACHE_INVALID');
    return saved.privateHistoryScopeId;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction('identity', 'readwrite'), store = tx.objectStore('identity'), read = store.get('current');
    let scope = '';
    read.onsuccess = () => {
      const current = read.result as SavedIdentity | undefined;
      if (!current || !equalCipher(current.bytes, saved.bytes) || !equalCipher(current.iv, saved.iv)) { tx.abort(); return; }
      if (current.privateHistoryScopeId !== undefined && !valid(current.privateHistoryScopeId)) { tx.abort(); return; }
      scope = current.privateHistoryScopeId ?? crypto.randomUUID();
      if (!current.privateHistoryScopeId) store.put({ ...current, privateHistoryScopeId: scope }, 'current');
    };
    tx.oncomplete = () => resolve(scope);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(Error('PRIVATE_HISTORY_IDENTITY_CHANGED'));
  });
}
async function privateHistoryClear(row: PrivateBankOperation, saved: SavedIdentity, key: string): Promise<Uint8Array<ArrayBuffer>> {
  if (row.bytes.byteLength > 8 * 1024 * 1024 + 16) throw Error('PRIVATE_HISTORY_CAPACITY_EXCEEDED');
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(row.iv), additionalData: new TextEncoder().encode(key) }, saved.wrappingKey, row.bytes));
}
const historyDigest = async (bytes: Uint8Array<ArrayBuffer>) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(byte => byte.toString(16).padStart(2, '0')).join('');
async function encodePrivateHistoryRow(saved: SavedIdentity, key: string, clear: Uint8Array<ArrayBuffer>): Promise<PrivateBankOperation> {
  if (clear.length > 8 * 1024 * 1024) throw Error('PRIVATE_HISTORY_CAPACITY_EXCEEDED');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { key, iv, bytes: await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(key) }, saved.wrappingKey, clear) };
}
type HistoryRecords=PrivateHistoryCache['records'];
// A weak hint locates a candidate range without keeping any rows alive.
// Only bytes matching this read's authenticated index can replace a vault read.
type ChunkHint={digest:string;count:number};
const historyChunkHints=new WeakMap<HistoryRecords[number],ChunkHint>();
type MatchedChunks=Map<HistoryRecords[number],{digest:string;rows:HistoryRecords}>;
type HistoryPage=NonNullable<PrivateHistoryCache['pages']>[number];
// Only a successful digest check or completed transaction binds a page.
// No global history list. Losing the held page releases its binding too.
type HistoryMode='full'|'display';
const heldHistoryPages=new WeakMap<HistoryPage,{key:string;json?:string;digest:string}>();
function bindHistoryPage(page:HistoryPage,key:string,digest:string,accountUid:string,mode:HistoryMode){
  const held:HistoryPage=mode==='display'?privatePageForDisplay(page,accountUid):page;
  heldHistoryPages.set(held,{key,json:held.json,digest});
  return held;
}
function heldPageDigest(page:HistoryPage,key:string){
  const bound=heldHistoryPages.get(page);
  return bound?.key===key&&bound.json===page.json?bound.digest:undefined;
}
async function decodePrivateHistoryRow(db: IDBDatabase, row: PrivateBankOperation, saved: SavedIdentity, key: string, accountUid: string, offered?:PrivateHistoryCache,mode:HistoryMode='full'): Promise<{value:PrivateHistoryCache;index:PrivateHistoryIndex|null;matched?:MatchedChunks}> {
  const value = JSON.parse(new TextDecoder().decode(await privateHistoryClear(row, saved, key)));
  if (value?.schema === 'bank.private-history-index.v2') {
    if (value.accountUid !== accountUid || !Array.isArray(value.recordChunks) || value.recordChunks.length > 100000 || !Array.isArray(value.pages) || value.pages.length > 100000) throw Error('PRIVATE_HISTORY_CACHE_INVALID');
    const read = async (kind: string, digest: unknown) => {
      if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest)) throw Error('PRIVATE_HISTORY_CACHE_INVALID');
      const objectKey = `${key}|${kind}|${digest}`, object = await readPrivateHistoryRow(db, objectKey);
      if (!object) throw Error('PRIVATE_HISTORY_OBJECT_MISSING');
      const clear = await privateHistoryClear(object, saved, objectKey);
      if (await historyDigest(clear) !== digest) throw Error('PRIVATE_HISTORY_CACHE_INVALID');
      return new TextDecoder().decode(clear);
    };
    const records: PrivateHistoryCache['records'] = [], pages: NonNullable<PrivateHistoryCache['pages']> = [];
    const candidates=new Map<string,number>(), matched:MatchedChunks=new Map();
    offered?.records.forEach((record,i)=>{
      const hint=historyChunkHints.get(record);
      if(hint)candidates.set(hint.digest,i);
    });
    for (const digest of value.recordChunks) {
      const start=candidates.get(digest);
      let chunk:HistoryRecords|undefined;
      if(start!==undefined&&offered){
        const hint=historyChunkHints.get(offered.records[start]);
        if(hint&&start+hint.count<=offered.records.length){
          const rows=offered.records.slice(start,start+hint.count);
          if(await historyDigest(new TextEncoder().encode(JSON.stringify(rows)))===digest){
            chunk=rows;
            matched.set(rows[0],{digest,rows});
          }
        }
      }
      if(!chunk)chunk=JSON.parse(await read('records', digest));
      if (!Array.isArray(chunk) || chunk.length > 256 || records.length + chunk.length > 100000) throw Error('PRIVATE_HISTORY_CACHE_INVALID');
      if(chunk.length)historyChunkHints.set(chunk[0],{digest,count:chunk.length});
      records.push(...chunk);
    }
    // Reconcile against the current authenticated index, including any other
    // tab's appends. A cold read always goes through the original opener.
    const heldPages=new Map<string,HistoryPage>();
    for(const page of offered?.pages??[]){
      const digest=heldPageDigest(page,key);
      if(digest)heldPages.set(digest,page);
    }
    for (const page of value.pages) {
      if (!page || page.cursor !== null && (typeof page.cursor !== 'string' || !/^[A-Za-z0-9_-]{1,2048}$/.test(page.cursor))) throw Error('PRIVATE_HISTORY_CACHE_INVALID');
      const existing=heldPages.get(page.sha256);
      if(existing&&existing.cursor===page.cursor&&(mode==='display'||existing.json!==undefined)){
        pages.push(mode==='display'&&existing.json!==undefined?bindHistoryPage(existing,key,page.sha256,accountUid,mode):existing);
        continue;
      }
      const opened={cursor:page.cursor,json:await read('page',page.sha256)};
      // On Account, authenticate and project one page at a time. Its full body
      // remains in the original encrypted row, never a second session archive.
      pages.push(bindHistoryPage(opened,key,page.sha256,accountUid,mode));
    }
    const restored: PrivateHistoryCache = { schema: 'bank.private-history-cache.v1', accountUid, observedAt: value.observedAt, nextCursor: value.nextCursor, records, pages };
    validatePrivateHistoryCache(restored, accountUid);
    return {value:restored,index:value,matched};
  }
  validatePrivateHistoryCache(value, accountUid);
  return {value,index:null};
}
type PrivateHistoryIndex=Awaited<ReturnType<typeof preparePrivateHistoryRows>>['index'];
async function preparePrivateHistoryRows(saved: SavedIdentity, key: string, value: PrivateHistoryCache, previousChunks:readonly string[], matched?:MatchedChunks) {
  const objects: PrivateBankOperation[] = [];
  const knownChunks=new Set(previousChunks),knownPages=new Set<string>();
  const retain = async (kind: string, text: string) => {
    const clear = new TextEncoder().encode(text), digest = await historyDigest(clear);
    if(kind==='records'?!knownChunks.has(digest):!knownPages.has(digest))objects.push(await encodePrivateHistoryRow(saved, `${key}|${kind}|${digest}`, clear));
    return digest;
  };
  const recordChunks: string[] = [], pages: {cursor:string|null;sha256:string}[] = [];
  let chunk: string[] = [], chunkBytes = 2;
  let first:HistoryRecords[number]|undefined;
  const flush = async () => {
    if(!first)return;
    const digest=await retain('records','['+chunk.join(',')+']');
    recordChunks.push(digest);
    historyChunkHints.set(first,{digest,count:chunk.length});
    chunk=[];chunkBytes=2;first=undefined;
  };
  for (let i=0;i<value.records.length;i++) {
    const record=value.records[i], retained=matched?.get(record);
    // Keep full ranges in place when a new event sorts to the front.
    // Repack partial neighbours so tiny appends cannot create one row per chunk.
    if(retained&&(retained.rows.length>=128||(!chunk.length&&i+retained.rows.length===value.records.length))&&
       retained.rows.every((row,j)=>row===value.records[i+j])){
      await flush();
      recordChunks.push(retained.digest);
      i+=retained.rows.length-1;
      continue;
    }
    const json = JSON.stringify(record), bytes = new TextEncoder().encode(json).length;
    if (chunk.length && (chunk.length === 256 || chunkBytes + bytes + 1 > 1024 * 1024)) await flush();
    first??=record;chunk.push(json); chunkBytes += bytes + 1;
  }
  await flush();
  const additions:{page:HistoryPage;json:string;digest:string;position:number}[]=[];
  const unique:HistoryPage[]=[];
  for (const page of value.pages ?? []) {
    const {cursor,json}=page, held=heldPageDigest(page,key);
    if(held===undefined&&json===undefined)throw Error('PRIVATE_HISTORY_CACHE_INVALID');
    const digest=held??await retain('page',json!);
    if(knownPages.has(digest))continue;
    knownPages.add(digest);
    if(!held)additions.push({page,json:json!,digest,position:unique.length});
    unique.push(page);
    pages.push({cursor,sha256:digest});
  }
  if(value.pages)value.pages=unique;
  const index = { schema: 'bank.private-history-index.v2', accountUid: value.accountUid, observedAt: value.observedAt, nextCursor: value.nextCursor, recordChunks, pages };
  return { index, objects, additions };
}
async function readPrivateHistorySnapshot(db: IDBDatabase, saved: SavedIdentity, key: string, accountUid: string, offered?:PrivateHistoryCache,mode:HistoryMode='full') {
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await readPrivateHistoryRow(db, key);
    if (!row) return { row, value: null, index:null, matched:undefined };
    try { return { row, ...await decodePrivateHistoryRow(db, row, saved, key, accountUid, offered,mode) }; }
    catch (cause) {
      if (!(cause instanceof Error) || cause.message !== 'PRIVATE_HISTORY_OBJECT_MISSING') throw cause;
      const current = await readPrivateHistoryRow(db, key);
      // A writer can reclaim an old display chunk while this reader is
      // suspended. Retry only a changed root; missing current objects fail.
      if (equalCipher(current?.bytes, row.bytes) && equalCipher(current?.iv, row.iv)) throw cause;
    }
  }
  throw Error('PRIVATE_HISTORY_CACHE_CHANGED');
}
async function legacyPrivateHistory(db: IDBDatabase, saved: SavedIdentity, key: string, accountUid: string) {
  const row = await readPrivateHistoryRow(db, key);
  if (!row) return null;
  try { return (await decodePrivateHistoryRow(db, row, saved, key, accountUid)).value; }
  catch (cause) {
    // An old wrapping key was erased on removal. Keep its opaque record intact;
    // it cannot block fresh authenticated activity under the current key.
    if (cause instanceof DOMException && cause.name === 'OperationError') return null;
    throw cause;
  }
}
export async function loadPrivateHistoryCache(binding: { artifactSha256: string }, accountUid: string,mode:HistoryMode='full'): Promise<PrivateHistoryCache | null> {
  const saved = await held(); if (!saved) return null; await sameSavedIdentity(saved, binding);
  const legacyKey = privateHistoryKey(binding, accountUid), db = await database();
  try { const key = `${legacyKey}|${await privateHistoryScope(db, saved)}`, snapshot = await readPrivateHistorySnapshot(db, saved, key, accountUid,undefined,mode); return snapshot.row ? snapshot.value : await legacyPrivateHistory(db, saved, legacyKey, accountUid); }
  finally { db.close(); }
}
export async function savePrivateHistoryCache(binding: { artifactSha256: string }, value: PrivateHistoryCache,mode:HistoryMode='full'): Promise<PrivateHistoryCache> {
  const saved = await held(); if (!saved) throw Error('PRIVATE_HISTORY_IDENTITY_UNAVAILABLE'); await sameSavedIdentity(saved, binding);
  validatePrivateHistoryCache(value, value.accountUid);
  const legacyKey = privateHistoryKey(binding, value.accountUid), db = await database();
  try {
    const key = `${legacyKey}|${await privateHistoryScope(db, saved)}`;
    for (let attempt = 0; attempt < 3; attempt++) {
      const snapshot = await readPrivateHistorySnapshot(db, saved, key, value.accountUid, value,mode), prior = snapshot.row;
      const previous = prior ? snapshot.value : await legacyPrivateHistory(db, saved, legacyKey, value.accountUid);
      const pages = [...previous?.pages ?? []], originals = new Set(pages.map(page => page.json));
      const retainedDigests=new Set(snapshot.index?.pages.map(p=>p.sha256));
      for (const page of value.pages ?? []) {
        if(page.json===undefined){
          // A display pointer may only refer to this exact current index.
          const digest=heldPageDigest(page,key);
          if(!digest||!retainedDigests.has(digest))throw Error('PRIVATE_HISTORY_CACHE_INVALID');
          continue;
        }
        if(!originals.has(page.json)){originals.add(page.json);pages.push(page);}
      }
      const latest = previous && Date.parse(previous.observedAt) > Date.parse(value.observedAt) ? previous : value;
      const merged: PrivateHistoryCache = { ...latest, records: mergePublicRecords(previous?.records ?? [], value.records), ...(pages.length ? { pages } : {}) };
      validatePrivateHistoryCache(merged, value.accountUid);
      const priorIndex=snapshot.index, previousChunks=priorIndex?.recordChunks??[];
      const {index,objects,additions}=await preparePrivateHistoryRows(saved,key,merged,previousChunks,snapshot.matched);
      // An identical observation has no new source, cursor or display chunk.
      if(priorIndex?.schema===index.schema&&index.observedAt===priorIndex.observedAt&&index.nextCursor===priorIndex.nextCursor&&
        index.pages.length===priorIndex.pages.length&&index.pages.every((page,i)=>page.sha256===priorIndex.pages[i].sha256&&page.cursor===priorIndex.pages[i].cursor)&&
        index.recordChunks.length===previousChunks.length&&index.recordChunks.every((digest,i)=>digest===previousChunks[i]))return merged;
      const root=await encodePrivateHistoryRow(saved,key,new TextEncoder().encode(JSON.stringify(index)));
      const retainedChunks=new Set(index.recordChunks);
      const obsoleteRows=previousChunks.filter(digest=>!retainedChunks.has(digest)).map(digest=>`${key}|records|${digest}`);
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(['identity', 'operations'], 'readwrite'), identities = tx.objectStore('identity'), operations = tx.objectStore('operations'), request = identities.get('current');
          let conflict = 'PRIVATE_HISTORY_IDENTITY_CHANGED';
          request.onsuccess = () => {
            const current = request.result as SavedIdentity | undefined;
            if (!current || !equalCipher(current.bytes, saved.bytes) || !equalCipher(current.iv, saved.iv)) { tx.abort(); return; }
            const read = operations.get(key);
            read.onsuccess = () => {
              const currentRow = read.result as PrivateBankOperation | undefined;
              if (!equalCipher(currentRow?.bytes, prior?.bytes) || !equalCipher(currentRow?.iv, prior?.iv)) { conflict = 'PRIVATE_HISTORY_CACHE_CHANGED'; tx.abort(); return; }
              // Only obsolete display chunks are reclaimed. Complete source
              // pages and all financial checkpoints stay retained.
              for (const objectKey of obsoleteRows) operations.delete(objectKey);
              for (const object of objects) operations.put(object, object.key);
              operations.put(root, key);
            };
          };
          tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(Error(conflict));
        });
        for(const {page,json,digest,position} of additions){
          // Bind the exact committed bytes even if the caller changed its input during the write.
          const cursor=index.pages[position].cursor;
          const captured=page.json===json&&page.cursor===cursor?page:{cursor,json};
          merged.pages![position]=bindHistoryPage(captured,key,digest,value.accountUid,mode);
        }
        return merged;
      } catch (cause) {
        if (!(cause instanceof Error) || cause.message !== 'PRIVATE_HISTORY_CACHE_CHANGED') throw cause;
      }
    }
    throw Error('PRIVATE_HISTORY_CACHE_CHANGED');
  } finally { db.close(); }
}

/** Encrypted note choreography; all financial sources are reopened by v129. */
async function loadNoteState(binding: { artifactSha256: string }, family: string): Promise<unknown> {
  return (await loadNoteStates(binding,[family]))[0];
}

// Each spend guard runs under its existing locks. Take a fresh
// snapshot on review and again on approval, using the same identity read.
export async function loadExecutionGuardStates(binding:{artifactSha256:string}) {
  const [credits,certificates,checkout,payments,assets,sends,market]=await loadNoteStates(binding,[
    'twin-credit-purchase','share-certificates','hosted-checkouts','native-payments','native-assets',walletSendFamily(),'market-trades',
  ]);
  return {credits,certificates,checkout,payments,assets,sends,market};
}
async function loadNoteStates(binding:{artifactSha256:string},families:readonly string[]):Promise<unknown[]> {
  const keys=families.map(family=>`${family}|${BANK_STORAGE_APPLICATION_ID}|${binding.artifactSha256}`), db = await database();
  let saved:SavedIdentity|undefined;
  const rows:(PrivateBankOperation|undefined)[]=[];
  try { await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(['identity','operations']),identity=tx.objectStore('identity').get('current');
    identity.onsuccess=()=>{saved=identity.result;};
    const operations=tx.objectStore('operations');
    keys.forEach((key,i)=>{const checkpoint=operations.get(key);checkpoint.onsuccess=()=>{rows[i]=checkpoint.result;};});
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??Error('BANK_NOTE_STORAGE_UNAVAILABLE'));
  }); } finally { db.close(); }
  if(!saved)throw Error('BANK_NOTE_IDENTITY_UNAVAILABLE');
  const identity=saved;
  await atNoteStage('saved-note-identity',()=>sameSavedIdentity(identity,binding));
  return Promise.all(keys.map(async(key,i)=>{
    const family=families[i],row=rows[i];
    if (!row) return null;
    const checkpoint=row,open=async()=>{
      if(checkpoint.key!==key||new Uint8Array(checkpoint.iv).byteLength!==12||checkpoint.bytes.byteLength<16||checkpoint.bytes.byteLength>32*1024*1024+16)throw Error('BANK_NOTE_PRIVATE_SOURCE_INVALID');
      const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(checkpoint.iv),additionalData:new TextEncoder().encode(key)},identity.wrappingKey,checkpoint.bytes);
      return JSON.parse(new TextDecoder().decode(bytes));
    };
    return family==='offline-notes'?atNoteStage('offline-note-checkpoint',open):family==='prepared-notes'?atNoteStage('prepared-note-checkpoint',open):family==='received-note-deposits'?atNoteStage('received-note-checkpoint',open):open();
  }));
}
async function saveNoteState(binding: { artifactSha256: string; keyId?: string }, family: string, value: unknown, expected: unknown, observation?: import('./wallet-observation').WalletObservation): Promise<void> {
  const saved = await held(); if (!saved) throw new Error('BANK_NOTE_IDENTITY_UNAVAILABLE'); await sameSavedIdentity(saved, binding);
  const key = `${family}|${BANK_STORAGE_APPLICATION_ID}|${binding.artifactSha256}`, clear = new TextEncoder().encode(JSON.stringify(value));
  if (clear.length > 32 * 1024 * 1024) throw new Error('BANK_NOTE_DEVICE_CAPACITY');
  const db = await database();
  const equal = (a: ArrayBuffer | Uint8Array | undefined, b: ArrayBuffer | Uint8Array | undefined) => !a && !b || !!a && !!b && a.byteLength === b.byteLength && new Uint8Array(a).every((v, index) => v === new Uint8Array(b)[index]);
  try {
    const prior = await new Promise<PrivateBankOperation | undefined>((resolve, reject) => { const r = db.transaction('operations').objectStore('operations').get(key); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const previous = prior ? JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(prior.iv), additionalData: new TextEncoder().encode(key) }, saved.wrappingKey, prior.bytes))) : null;
    if (JSON.stringify(previous) !== JSON.stringify(expected)) throw new Error('BANK_NOTE_INTENT_CHANGED');
    const iv = crypto.getRandomValues(new Uint8Array(12)), bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(key) }, saved.wrappingKey, clear);
    let walletObservation: {iv:Uint8Array;bytes:ArrayBuffer;binding:{keyId:string;artifactSha256:string};localHeadDigest:string} | undefined;
    if (observation) {
      if (!binding.keyId || observation.source !== 'local-note-head' || !observation.localHeadDigest) throw Error('BANK_NOTE_ACCOUNT_SUCCESSOR_INVALID');
      const record = {schema:'receiz.bank.private-wallet-observation.v1',authority:'read-only-observation',applicationId:BANK_APPLICATION_ID,keyId:binding.keyId,artifactSha256:binding.artifactSha256,...observation};
      if (!readWalletObservation(record,{keyId:binding.keyId,artifactSha256:binding.artifactSha256})) throw Error('BANK_NOTE_ACCOUNT_SUCCESSOR_INVALID');
      const walletIv=crypto.getRandomValues(new Uint8Array(12));
      const walletBytes=await crypto.subtle.encrypt({name:'AES-GCM',iv:walletIv,additionalData:new TextEncoder().encode(`receiz.bank.wallet|${binding.keyId}|${binding.artifactSha256}`)},saved.wrappingKey,new TextEncoder().encode(JSON.stringify(record)));
      walletObservation={iv:walletIv,bytes:walletBytes,localHeadDigest:observation.localHeadDigest,binding:{keyId:binding.keyId,artifactSha256:binding.artifactSha256}};
    }
    const wallet = family === 'funded-wallet' || family.startsWith('funded-wallet-') || family.startsWith('wallet-assertion:');
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['identity', 'operations'], 'readwrite', (wallet || family === 'original-piece-send' || family === 'ownership-share-transfers') ? { durability: 'strict' } : undefined), identities = tx.objectStore('identity'), operations = tx.objectStore('operations'), read = identities.get('current');
      read.onsuccess = () => {
        const current = read.result as SavedIdentity | undefined;
        if (!current || !equal(current.bytes, saved.bytes) || !equal(current.iv, saved.iv)) { tx.abort(); return; }
        const operation = operations.get(key);
        operation.onsuccess = () => {
          const held = operation.result as PrivateBankOperation | undefined;
          if (!equal(held?.bytes, prior?.bytes) || !equal(held?.iv, prior?.iv)) { tx.abort(); return; }
          operations.put({ key, iv, bytes }, key);
          if (walletObservation) identities.put({...current,walletObservation},'current');
        };
      };
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(new Error('BANK_NOTE_IDENTITY_OR_INTENT_CHANGED'));
    });
  } finally { db.close(); }
}

export const loadAccountLedgerState = (binding:{artifactSha256:string}) => loadNoteState(binding,'account-ledger');
export const saveAccountLedgerState = (binding:{artifactSha256:string},value:unknown,expected:unknown) => saveNoteState(binding,'account-ledger',value,expected);
export const loadTwinCreditPurchaseState=(binding:{artifactSha256:string})=>loadNoteState(binding,'twin-credit-purchase');
export const saveTwinCreditPurchaseState=(binding:{artifactSha256:string},value:import('./twin-credit-purchase-intent').TwinCreditPurchaseIntent|null,expected:unknown)=>saveNoteState(binding,'twin-credit-purchase',value,expected);

export const loadOfflineNoteState = (binding:{artifactSha256:string}) => loadNoteState(binding,'offline-notes');
export const saveOfflineNoteState = (binding:{artifactSha256:string},value:unknown,expected:unknown) => saveNoteState(binding,'offline-notes',value,expected);
export const loadPreparedNoteState = (binding:{artifactSha256:string}) => loadNoteState(binding,'prepared-notes');
export const savePreparedNoteState = (binding:{artifactSha256:string;keyId:string},value:unknown,expected:unknown,observation?:import('./wallet-observation').WalletObservation) => saveNoteState(binding,'prepared-notes',value,expected,observation);
export const loadReceivedNoteDepositState = (binding:{artifactSha256:string}) => loadNoteState(binding,'received-note-deposits');
export const saveReceivedNoteDepositState = (binding:{artifactSha256:string},value:unknown,expected:unknown) => saveNoteState(binding,'received-note-deposits',value,expected);
export const loadConnectedNoteState = (binding:{artifactSha256:string}) => loadNoteState(binding,'connected-notes');
export const saveConnectedNoteState = (binding:{artifactSha256:string},value:unknown,expected:unknown) => saveNoteState(binding,'connected-notes',value,expected);
export const loadAssetPublicationState = (binding:{artifactSha256:string}) => loadNoteState(binding,'asset-publication');
export const saveAssetPublicationState = (binding:{artifactSha256:string},value:unknown,expected:unknown) => saveNoteState(binding,'asset-publication',value,expected);

/** Immutable encrypted byte custody; digest references never replace SDK admission. */
type PrivateByteFamily = 'chat-import-batch' | 'offline-note-source' | 'composer-original-source' | 'wallet-financial-original';
async function savePrivateByteBlob(family: PrivateByteFamily, binding: { artifactSha256: string }, input: Uint8Array, expectedDigest?:string): Promise<string> {
  const bytes = new Uint8Array(input); if (!bytes.length || bytes.length > 32 * 1024 * 1024) throw new Error('BANK_NOTE_DEVICE_CAPACITY');
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(v => v.toString(16).padStart(2, '0')).join('');
  const saved = await held(); if (!saved) throw new Error('BANK_NOTE_IDENTITY_UNAVAILABLE'); await sameSavedIdentity(saved, binding);
  if(expectedDigest!==undefined&&digest!==expectedDigest)throw Error('BANK_NOTE_SOURCE_REFERENCE_INVALID');
  const key = `${family}|${BANK_STORAGE_APPLICATION_ID}|${binding.artifactSha256}|${digest}`, iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(key) }, saved.wrappingKey, bytes), db = await database();
  try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['identity', 'operations'], 'readwrite', family === 'wallet-financial-original' ? { durability: 'strict' } : undefined), read = tx.objectStore('identity').get('current'), sources = tx.objectStore('operations');
    read.onsuccess = () => { const current = read.result as SavedIdentity | undefined; if (!current || current.bytes.byteLength !== saved.bytes.byteLength || !new Uint8Array(current.bytes).every((v, i) => v === new Uint8Array(saved.bytes)[i]) || !new Uint8Array(current.iv).every((v, i) => v === new Uint8Array(saved.iv)[i])) { tx.abort(); return; } const existing = sources.get(key); existing.onsuccess = () => { if (!existing.result) sources.put({ key, iv, bytes: encrypted }, key); }; };
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(new Error('BANK_NOTE_IDENTITY_CHANGED'));
  }); } finally { db.close(); } return digest;
}
async function loadPrivateByteBlob(family: PrivateByteFamily, binding: { artifactSha256: string }, digest: string): Promise<Uint8Array> {
  if (!/^[a-f0-9]{64}$/.test(digest)) throw new Error('BANK_NOTE_SOURCE_REFERENCE_INVALID');
  const saved = await held(); if (!saved) throw new Error('BANK_NOTE_IDENTITY_UNAVAILABLE'); await sameSavedIdentity(saved, binding);
  const key = `${family}|${BANK_STORAGE_APPLICATION_ID}|${binding.artifactSha256}|${digest}`, db = await database();
  let row: PrivateBankOperation | undefined;
  try { row = await new Promise((resolve, reject) => { const r = db.transaction('operations').objectStore('operations').get(key); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); } finally { db.close(); }
  if (!row) throw new Error('BANK_NOTE_EXACT_SOURCE_UNAVAILABLE');
  const bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(row.iv), additionalData: new TextEncoder().encode(key) }, saved.wrappingKey, row.bytes));
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(v => v.toString(16).padStart(2, '0')).join('');
  if (hash !== digest) throw new Error('BANK_NOTE_EXACT_SOURCE_MISMATCH'); return bytes;
}
export async function saveOfflineNoteBlob(binding: { artifactSha256: string }, input: Uint8Array): Promise<string> {
  return savePrivateByteBlob('offline-note-source', binding, input);
}
export async function loadOfflineNoteBlob(binding: { artifactSha256: string }, digest: string): Promise<Uint8Array> {
  return loadPrivateByteBlob('offline-note-source', binding, digest);
}
export const saveWalletFinancialOriginal=(binding:{artifactSha256:string},bytes:Uint8Array)=>savePrivateByteBlob('wallet-financial-original',binding,bytes);
export const loadWalletFinancialOriginal=(binding:{artifactSha256:string},digest:string)=>loadPrivateByteBlob('wallet-financial-original',binding,digest);
export const loadFundedWalletState=(binding:{artifactSha256:string})=>loadNoteState(binding,'funded-wallet');
export async function openDeviceWalletArchive(
  binding:{artifactSha256:string},archive:DeviceWalletArchive,assertOpen:()=>void,
):Promise<DeviceWalletArchive> {
  const saved=await held();
  if(!saved)throw Error('BANK_NOTE_IDENTITY_UNAVAILABLE');
  await sameSavedIdentity(saved,binding);
  const {sealDeviceWalletArchive}=await import('./device-wallet-recovery');
  assertOpen();
  // The same device can reopen its archive after the current ID is removed
  // and reimported. This key encrypts proof files and cannot open an ID.
  const slot=`wallet-archive-key|${BANK_STORAGE_APPLICATION_ID}|${binding.artifactSha256}`;
  let encrypted:typeof archive|undefined;
  async function open(create:boolean) {
    assertOpen();
    if(encrypted)return encrypted;
    const active=await held();
    if(!active)throw Error('BANK_WALLET_ARCHIVE_KEY_UNAVAILABLE');
    await sameSavedIdentity(active,binding);
    const proposed=create?await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']):null;
    const db=await database();
    let key:CryptoKey|null=null;
    try{
      await new Promise<void>((resolve,reject)=>{
        const tx=db.transaction('identity',create?'readwrite':'readonly',create?{durability:'strict'}:undefined);
        const records=tx.objectStore('identity'), current=records.get('current'), stored=records.get(slot);
        stored.onsuccess=()=>{
          const selected=current.result as SavedIdentity|undefined;
          if(!selected||!equalCipher(selected.bytes,active.bytes)||!equalCipher(selected.iv,active.iv)){tx.abort();return;}
          const retained=stored.result as CryptoKey|undefined;
          if(retained&&(retained.extractable||retained.type!=='secret'||retained.algorithm?.name!=='AES-GCM')){tx.abort();return;}
          key=retained??proposed;
          if(!retained&&proposed)records.put(proposed,slot);
        };
        tx.oncomplete=()=>resolve();
        tx.onabort=()=>reject(Error('BANK_WALLET_ARCHIVE_KEY_UNAVAILABLE'));
        tx.onerror=()=>reject(tx.error);
      });
    }finally{db.close();}
    assertOpen();
    if(key)encrypted??=sealDeviceWalletArchive(archive,key,assertOpen);
    return encrypted;
  }
  return {
    async read(ref){
      const port=await open(false);
      if(port)return port.read(ref);
      if(!await archive.read(ref))return null;
      const concurrent=await open(false);
      if(!concurrent)throw Error('BANK_WALLET_ARCHIVE_KEY_UNAVAILABLE');
      return concurrent.read(ref);
    },
    async write(ref,previous,next){
      const port=await open(false);
      if(port)return port.write(ref,previous,next);
      const held=await archive.read(ref);
      const ready=await open(!held);
      if(!ready)throw Error('BANK_WALLET_ARCHIVE_KEY_UNAVAILABLE');
      return ready.write(ref,previous,next);
    },
  };
}
export const loadFundedWalletAssertion=async(binding:{artifactSha256:string},digest:string)=>
  await loadNoteState(binding,'wallet-assertion:'+digest) as import('./local-financial-runtime').FinancialWalletCustodyAssertion|null;
export const saveFundedWalletAssertion=(binding:{artifactSha256:string},digest:string,assertion:import('./local-financial-runtime').FinancialWalletCustodyAssertion)=>
  saveNoteState(binding,'wallet-assertion:'+digest,assertion,null);
export const saveFundedWalletState=(binding:{artifactSha256:string},state:unknown,prior:unknown)=>saveNoteState(binding,'funded-wallet',state,prior);
export const loadFundedWalletCounterJournal=async(binding:{artifactSha256:string},credentialId:string)=>
  await loadNoteState(binding,'funded-wallet-counter:'+credentialId) as import('./wallet-device-journal').WalletDeviceJournalState|null;
export const saveFundedWalletCounterJournal=(binding:{artifactSha256:string},credentialId:string,state:unknown,prior:unknown)=>
  saveNoteState(binding,'funded-wallet-counter:'+credentialId,state,prior);
export const loadWalletReceiveOffer=(binding:{artifactSha256:string},digest:string)=>loadNoteState(binding,'funded-wallet-offer:'+digest);
export const saveWalletReceiveOffer=(binding:{artifactSha256:string},digest:string,state:unknown)=>
  saveNoteState(binding,'funded-wallet-offer:'+digest,state,null);
export const loadWalletPairingState=(binding:{artifactSha256:string},role:'receiving'|'funding'|'witness')=>loadNoteState(binding,`funded-wallet-${role}`);
export const saveWalletPairingState=(binding:{artifactSha256:string},role:'receiving'|'funding'|'witness',state:unknown,prior:unknown)=>saveNoteState(binding,`funded-wallet-${role}`,state,prior);

/** Exact composer blocks use the same owner-encrypted byte servant. This
 * separate role grants no proof admission, Note custody or financial input. */
export async function saveComposerOriginalBlob(binding: { artifactSha256: string }, input: Uint8Array): Promise<string> {
  return savePrivateByteBlob('composer-original-source', binding, input);
}
export async function loadComposerOriginalBlob(binding: { artifactSha256: string }, digest: string): Promise<Uint8Array> {
  return loadPrivateByteBlob('composer-original-source', binding, digest);
}

/** Portable proof evidence is retained separately from live execution/note
 * checkpoints. These bytes never establish balances or device custody. */
type PortableProof = import('./proof-library').ProofSource;
const proofArchivePrefix = (binding: { artifactSha256: string }) => `proof-archive|${BANK_STORAGE_APPLICATION_ID}|${binding.artifactSha256}|`;
async function retainedOperationRows(prefix: string, digest?:string): Promise<PrivateBankOperation[]> {
  const db = await database();
  try { return await new Promise((resolve, reject) => {
    const read = db.transaction('operations').objectStore('operations').getAll(digest===undefined?IDBKeyRange.bound(prefix, prefix + '\uffff'):prefix+digest);
    read.onsuccess = () => resolve(read.result); read.onerror = () => reject(read.error);
  }); } finally { db.close(); }
}
function proofFrame(source: PortableProof): Uint8Array {
  const meta = new TextEncoder().encode(JSON.stringify({ kind: source.kind, filename: source.filename }));
  const bytes = new Uint8Array(4 + meta.length + source.bytes.length);
  new DataView(bytes.buffer).setUint32(0, meta.length); bytes.set(meta, 4); bytes.set(source.bytes, 4 + meta.length); return bytes;
}
function openProofFrame(bytes: Uint8Array): PortableProof {
  if (bytes.length < 5) throw Error('PROOF_ARCHIVE_INVALID');
  const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
  if (size > 1024 || size + 4 >= bytes.length) throw Error('PROOF_ARCHIVE_INVALID');
  const meta = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.slice(4, 4 + size)));
  if (!meta || Object.keys(meta).sort().join('|') !== 'filename|kind' || !['received-original','account-source','execution-recovery', 'note-image', 'note-deposit','payment-receipt','asset-receipt','original-piece'].includes(meta.kind)
    || typeof meta.filename !== 'string' || !meta.filename || meta.filename.length > 240 || /[\x00-\x1f\x7f/\\]/u.test(meta.filename)) throw Error('PROOF_ARCHIVE_INVALID');
  return { kind: meta.kind, filename: meta.filename, bytes: bytes.slice(4 + size) };
}
export async function loadProofArchive(binding: { artifactSha256: string }, digest?:string): Promise<PortableProof[]> {
  if(digest!==undefined&&!/^[a-f0-9]{64}$/.test(digest))throw Error('PROOF_SOURCE_INVALID');
  const saved = await held(); if (!saved) throw Error('PROOF_IDENTITY_CLOSED'); await sameSavedIdentity(saved, binding);
  const prefix = proofArchivePrefix(binding), rows = await retainedOperationRows(prefix,digest), result: PortableProof[] = [];
  if (rows.length > 1000) throw Error('PROOF_BACKUP_CAPACITY');
  for (const row of rows) {
    const clear = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(row.iv), additionalData: new TextEncoder().encode(row.key) }, saved.wrappingKey, row.bytes));
    const source = openProofFrame(clear), digest = await import('./proof-library').then(m => m.proofDigest(source.bytes));
    if (row.key !== prefix + digest) throw Error('PROOF_SOURCE_DIGEST_MISMATCH'); result.push(source);
  }
  return result;
}
export async function loadExportableRecoveries(binding: { artifactSha256: string }): Promise<PortableProof[]> {
  const saved = await held(); if (!saved) throw Error('PROOF_IDENTITY_CLOSED'); await sameSavedIdentity(saved, binding);
  const rows = await retainedOperationRows(`bank-operation|${BANK_STORAGE_APPLICATION_ID}|${binding.artifactSha256}|`), result: PortableProof[] = [];
  for (const row of rows) {
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(row.iv), additionalData: new TextEncoder().encode(row.key) }, saved.wrappingKey, row.bytes))) as BankCheckpoint;
    if (value.state !== 'committed') continue;
    if (value.schema !== 'bank.execution-checkpoint.v1' || !value.recovery || !isBankNativeApplicationId(value.plan.applicationId) || value.operationId !== value.plan.attemptId) throw Error('BANK_EXECUTION_CHECKPOINT_INVALID');
    result.push({ kind: 'execution-recovery', filename: `bank-execution-${value.plan.exactPlanDigest}.receiz-recovery.json`, bytes: new TextEncoder().encode(JSON.stringify(value.recovery)) });
  }
  const payments=await loadNativePaymentState(binding) as import('./native-payment').NativePaymentState|null;
  if(payments){if(payments.schema!=='bank.native-payments.v1'||!Array.isArray(payments.history)||payments.history.length>1000)throw Error('BANK_PAYMENT_CHECKPOINT_INVALID');for(const c of [...payments.history,payments.current]){if(c.state==='unknown')continue;if(!c.source)throw Error('BANK_PAYMENT_CHECKPOINT_INVALID');result.push({kind:'payment-receipt',filename:`payment-${c.prepared.planDigest}.receiz-payment.json`,bytes:new TextEncoder().encode(JSON.stringify(c.source))});}}
  const assets=await loadNativeAssetState(binding) as import('./native-asset').NativeAssetState|null;
  if(assets){
    if(assets.schema!=='bank.native-assets.v1'||!Array.isArray(assets.history)||assets.history.length>1000||!assets.current)throw Error('BANK_ASSET_CHECKPOINT_INVALID');
    const {readRetainedAssetReceipt}=await import('./native-asset'),{inspectNativeAssetReview}=await import('./native-asset-protocol');
    for(const checkpoint of [...assets.history,assets.current]){
      if(!checkpoint||!['unknown','committed','zero-write'].includes(checkpoint.state))throw Error('BANK_ASSET_CHECKPOINT_INVALID');
      if(checkpoint.state==='unknown')continue;
      const p=checkpoint.prepared,review=inspectNativeAssetReview({schema:p?.schema,request:p?.request,keyId:p?.keyId,planDigest:p?.planDigest,terms:p?.terms});
      const packet=checkpoint.source;
      await readRetainedAssetReceipt(packet,review);
      if(packet?.status!==checkpoint.state)throw Error('BANK_ASSET_CHECKPOINT_INVALID');
      result.push({kind:'asset-receipt',filename:`asset-${review.planDigest}.receiz-asset.json`,bytes:new TextEncoder().encode(JSON.stringify(packet))});
    }
  }
  return result;
}
type ProofStoredRow = PrivateSource | PrivateBankOperation;
type ProofSnapshot = { sources: Map<string, PrivateSource>; archive: Map<string, PrivateBankOperation> };
// Read only this identity's bounded proof collections.
// Crypto runs outside the write transaction; the complete snapshot is compared
// again in that transaction so another tab cannot bypass capacity or dedupe.
async function proofSnapshot(db: IDBDatabase, sourcePrefix: string, prefix: string): Promise<ProofSnapshot> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['sources', 'operations']);
    let sources: PrivateSource[] = [], archive: PrivateBankOperation[] = [];
    const read = tx.objectStore('operations').getAll(IDBKeyRange.bound(prefix, prefix + '\uffff'), 1001);
    read.onsuccess = () => { archive = read.result; };
    const owned = tx.objectStore('sources').getAll(IDBKeyRange.bound(sourcePrefix, sourcePrefix + '\uffff'), 1003);
    owned.onsuccess = () => { sources = owned.result; };
    tx.oncomplete = () => resolve({ sources: new Map(sources.map(row => [row.key, row])), archive: new Map(archive.map(row => [row.key, row])) });
    tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error ?? Error('PROOF_STORAGE_UNAVAILABLE'));
  });
}
function sameProofRow(a: ProofStoredRow | undefined, b: ProofStoredRow | undefined): boolean {
  return !a && !b || !!a && !!b && a.key === b.key && equalCipher(a.bytes, b.bytes) && equalCipher(a.iv, b.iv)
    && (a as PrivateSource).filename === (b as PrivateSource).filename && (a as PrivateSource).role === (b as PrivateSource).role
    && (a as PrivateSource).identityDigest === (b as PrivateSource).identityDigest;
}
export async function retainProofBatch(binding: { artifactSha256: string }, originals: PortableProof[]): Promise<import('./proof-library').ProofRetention> {
  if (originals.length > 1000) throw Error('PROOF_BACKUP_CAPACITY');
  const saved = await held(); if (!saved) throw Error('PROOF_IDENTITY_CLOSED'); await sameSavedIdentity(saved, binding);
  const { proofDigest } = await import('./proof-library'), sources = originals.map(value => ({ ...value, bytes: new Uint8Array(value.bytes) }));
  const prepared: { store: 'sources' | 'operations'; key: string; source: PortableProof; value: ProofStoredRow }[] = [];
  const seen = new Map<string, string>(); let total = 0;
  for (const source of sources) {
    total += source.bytes.length;
    if (!source.bytes.length || source.bytes.length > 32 * 1024 * 1024 || total > 64 * 1024 * 1024
      || !['owned-source','received-original','account-source', 'execution-recovery', 'note-image', 'note-deposit','payment-receipt','asset-receipt','original-piece'].includes(source.kind)
      || !source.filename || source.filename.length > 240 || /[\x00-\x1f\x7f/\\]/u.test(source.filename)) throw Error('PROOF_SOURCE_INVALID');
    const digest = await proofDigest(source.bytes), prior = seen.get(digest);
    if (prior && prior !== source.kind) throw Error('PROOF_SOURCE_KIND_CONFLICT');
    if (prior) continue; seen.set(digest, source.kind);
    const owned = source.kind === 'owned-source', key = owned ? `${binding.artifactSha256}|${digest}` : proofArchivePrefix(binding) + digest;
    const iv = crypto.getRandomValues(new Uint8Array(12)), clear = owned ? source.bytes : proofFrame(source);
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(key) }, saved.wrappingKey, new Uint8Array(clear));
    prepared.push({ store: owned ? 'sources' : 'operations', key, source, value: owned ? { key, identityDigest: binding.artifactSha256, filename: source.filename, iv, bytes: encrypted } : { key, iv, bytes: encrypted } });
  }
  const db = await database(), prefix = proofArchivePrefix(binding), sourcePrefix = `${binding.artifactSha256}|`;
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const snapshot = await proofSnapshot(db, sourcePrefix, prefix), writes = new Set<string>(), sizes = new Map<string, number>();
      if (snapshot.archive.size > 1000 || snapshot.sources.size >= 1003) throw Error('PROOF_BACKUP_CAPACITY');
      const decrypt = (row: ProofStoredRow) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(row.iv), additionalData: new TextEncoder().encode(row.key) }, saved.wrappingKey, row.bytes);
      const imported = new Set(prepared.map(v => v.key));
      for (const [key, row] of [...snapshot.archive, ...snapshot.sources] as [string, ProofStoredRow][]) {
        if (imported.has(key) || (row as PrivateSource).role) continue;
        // Old-key ciphertext remains untouched unless its verified exact
        // original is supplied. Its encrypted length is a safe capacity bound.
        let clear: ArrayBuffer | undefined; try { clear = await decrypt(row); } catch { /* Lost key or damaged ciphertext. */ }
        sizes.set(key, clear ? snapshot.sources.has(key) ? clear.byteLength : openProofFrame(new Uint8Array(clear)).bytes.length : row.bytes.byteLength);
      }
      let alreadyHeld = 0;
      for (const item of prepared) {
        const prior = item.store === 'sources' ? snapshot.sources.get(item.key) : snapshot.archive.get(item.key);
        let clear: ArrayBuffer | undefined;
        if (prior) { try { clear = await decrypt(prior); } catch { /* Restore verified bytes under the current wrapping key. */ } }
        if (clear) {
          const heldSource = item.store === 'sources' ? new Uint8Array(clear) : openProofFrame(new Uint8Array(clear));
          const heldBytes = heldSource instanceof Uint8Array ? heldSource : heldSource.bytes;
          if (!(heldSource instanceof Uint8Array) && heldSource.kind !== item.source.kind) throw Error('PROOF_SOURCE_KIND_CONFLICT');
          if (!equalCipher(heldBytes, item.source.bytes)) throw Error('PROOF_SOURCE_DIGEST_MISMATCH');
          alreadyHeld++;
        } else {
          if ((prior as PrivateSource | undefined)?.role) throw Error('PROOF_INTERNAL_SOURCE_UNAVAILABLE');
          writes.add(item.key);
        }
        if (!(prior as PrivateSource | undefined)?.role) sizes.set(item.key, item.source.bytes.length);
      }
      if (sizes.size > 1000 || [...sizes.values()].reduce((sum, size) => sum + size, 0) > 64 * 1024 * 1024) throw Error('PROOF_BACKUP_CAPACITY');
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(['identity', 'sources', 'operations'], 'readwrite');
          let current: SavedIdentity | undefined, archive: PrivateBankOperation[] = [], currentSources: PrivateSource[] = [], completed = 0, failure = 'PROOF_IMPORT_NOT_COMMITTED';
          const complete = () => {
            if (++completed !== 3) return;
            if (!current || !equalCipher(current.bytes, saved.bytes) || !equalCipher(current.iv, saved.iv)) { failure = 'PROOF_IDENTITY_CHANGED'; tx.abort(); return; }
            if (archive.length !== snapshot.archive.size || archive.some(row => !sameProofRow(row, snapshot.archive.get(row.key)))
              || currentSources.length !== snapshot.sources.size || currentSources.some(row => !sameProofRow(row, snapshot.sources.get(row.key)))) { failure = 'PROOF_IMPORT_RETRY'; tx.abort(); return; }
            for (const item of prepared) if (writes.has(item.key)) tx.objectStore(item.store).put(item.value, item.key);
          };
          const identityRead = tx.objectStore('identity').get('current'); identityRead.onsuccess = () => { current = identityRead.result; complete(); };
          const archiveRead = tx.objectStore('operations').getAll(IDBKeyRange.bound(prefix, prefix + '\uffff'), 1001); archiveRead.onsuccess = () => { archive = archiveRead.result; complete(); };
          const ownedRead = tx.objectStore('sources').getAll(IDBKeyRange.bound(sourcePrefix, sourcePrefix + '\uffff'), 1003); ownedRead.onsuccess = () => { currentSources = ownedRead.result; complete(); };
          tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(Error(failure));
        });
        return { added: writes.size, alreadyHeld };
      } catch (cause) { if (!(cause instanceof Error) || cause.message !== 'PROOF_IMPORT_RETRY' || attempt === 2) throw cause; }
    }
    throw Error('PROOF_IMPORT_NOT_COMMITTED');
  } finally { db.close(); }
}

export const loadNativePaymentState=(binding:{artifactSha256:string})=>loadNoteState(binding,'native-payments');
export const saveNativePaymentState=(binding:{artifactSha256:string},value:import('./native-payment').NativePaymentState,expected:unknown)=>saveNoteState(binding,'native-payments',value,expected);
export const loadCurrencyNoteDraft=(binding:{artifactSha256:string},commitment:string)=>loadNoteState(binding,`currency-note:${commitment}`);
export const saveCurrencyNoteDraft=(binding:{artifactSha256:string},commitment:string,value:unknown)=>saveNoteState(binding,`currency-note:${commitment}`,value,null);
export const loadNativeAssetState=(binding:{artifactSha256:string})=>loadNoteState(binding,'native-assets');
export const saveNativeAssetState=(binding:{artifactSha256:string},value:import('./native-asset').NativeAssetState,expected:unknown)=>saveNoteState(binding,'native-assets',value,expected);

const walletSendFamily=(nonce?:string)=>{
  if(nonce===undefined)return 'wallet-sends';
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(nonce))throw Error('BANK_WALLET_NONCE_INVALID');
  return 'wallet-deferred-send:'+nonce;
};
export const loadWalletSendState=(binding:{artifactSha256:string},nonce?:string)=>loadNoteState(binding,walletSendFamily(nonce));
export const loadDeferredWalletSends=(binding:{artifactSha256:string})=>loadNoteState(binding,'wallet-deferred-sends');
export const saveDeferredWalletSends=(binding:{artifactSha256:string},next:readonly import('./wallet-send-deferred').DeferredWalletSendEntry[],previous:unknown)=>
  saveNoteState(binding,'wallet-deferred-sends',next,previous);
export const loadNearbyWalletReceipts=(binding:{artifactSha256:string})=>loadNoteState(binding,'wallet-nearby-receipts');
export const saveNearbyWalletReceipts=(binding:{artifactSha256:string},next:unknown,previous:unknown)=>
  saveNoteState(binding,'wallet-nearby-receipts',next,previous);
const walletOriginalFamily=(id:string)=>{if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id))throw Error('TRANSFER_ORIGINAL_ID_INVALID');return 'wallet-original:'+id;};
export const loadWalletOriginal=(binding:{artifactSha256:string},id:string)=>loadNoteState(binding,walletOriginalFamily(id));
export const saveWalletOriginal=(binding:{artifactSha256:string},id:string,source:unknown,expected:unknown)=>saveNoteState(binding,walletOriginalFamily(id),source,expected);

export const loadHostedCheckoutState=(binding:{artifactSha256:string})=>loadNoteState(binding,'hosted-checkouts');
export const loadMerchantCounterState=(binding:{artifactSha256:string})=>loadNoteState(binding,'merchant-counter');
export const saveMerchantCounterState=(binding:{artifactSha256:string},next:import('./merchant-counter-state').MerchantCounterState,expected:unknown)=>saveNoteState(binding,'merchant-counter',next,expected);
export async function saveHostedCheckoutState(binding:{artifactSha256:string},next:import('./checkout-state').HostedCheckoutState,expected:unknown){
 await(await import('./checkout-state')).readHostedCheckoutState(next,binding.artifactSha256);await saveNoteState(binding,'hosted-checkouts',next,expected);
}
export const saveWalletSendState=(binding:{artifactSha256:string},value:import('./wallet-send').WalletSendState,expected:unknown,nonce?:string)=>
  saveNoteState(binding,walletSendFamily(nonce),value,expected);

export const loadMarketTradeState=(binding:{artifactSha256:string})=>loadNoteState(binding,'market-trades');
export const loadMarketPortfolioState=(binding:{artifactSha256:string})=>loadNoteState(binding,'market-portfolio');
export const saveMarketPortfolioState=(binding:{artifactSha256:string},value:import('./market-portfolio').MarketPortfolio,expected:unknown)=>saveNoteState(binding,'market-portfolio',value,expected);
export const saveMarketTradeState=(binding:{artifactSha256:string},value:import('./market-trade').MarketTradeState,expected:unknown)=>saveNoteState(binding,'market-trades',value,expected);

export const loadReceivedProofState=(binding:{artifactSha256:string})=>loadNoteState(binding,'received-proof');
export const saveReceivedProofState=(binding:{artifactSha256:string},value:import('./received-proof').ReceivedProofState,expected:unknown)=>saveNoteState(binding,'received-proof',value,expected);

// A retained exact permission choice, encrypted under this identity's existing
// device vault. No bearer, message contents or Note custody is stored here.
export const loadMessagingConsent=(binding:{artifactSha256:string})=>loadNoteState(binding,'messaging-consent-v1');
export const saveMessagingConsent=(binding:{artifactSha256:string},value:unknown,expected:unknown)=>saveNoteState(binding,'messaging-consent-v1',value,expected);

// Display-only inbox retention shares the existing encrypted, identity-bound
// vault and revision checks. It never reads or replaces financial checkpoints.
export const loadMessagingDisplay=(binding:{artifactSha256:string})=>loadNoteState(binding,'messaging-display-v1');
export const saveMessagingDisplay=(binding:{artifactSha256:string},value:import('./messaging-retention').MessagingDisplay,expected:unknown)=>saveNoteState(binding,'messaging-display-v1',value,expected);

// Personal export data stays in the device's owner-bound encrypted vault.
// This import never appends messages to a native Twin conversation.
type ChatBinding={artifactSha256:string};
export const loadChatImport=(binding:ChatBinding)=>loadNoteState(binding,'chat-import-v1');
export const saveChatImport=(binding:ChatBinding,value:unknown,previous:unknown)=>saveNoteState(binding,'chat-import-v1',value,previous);
export const retainChatBatch=(binding:ChatBinding,data:Uint8Array,expected?:string)=>savePrivateByteBlob('chat-import-batch',binding,data,expected);
export const readChatBatch=(binding:ChatBinding,key:string)=>loadPrivateByteBlob('chat-import-batch',binding,key);

// Optional, bounded display only. Never contains credentials or authorization tickets.
export const loadCreatorDisplay=(binding:{artifactSha256:string})=>loadNoteState(binding,'creator-display-v1');
export const saveCreatorDisplay=(binding:{artifactSha256:string},value:unknown,expected:unknown)=>saveNoteState(binding,'creator-display-v1',value,expected);
export const loadConnectionDisplay=(binding:{artifactSha256:string})=>loadNoteState(binding,'connections-display-v1');
export const saveConnectionDisplay=(binding:{artifactSha256:string},value:unknown,expected:unknown)=>saveNoteState(binding,'connections-display-v1',value,expected);
export const loadOrganizerDisplay=(binding:{artifactSha256:string})=>loadNoteState(binding,'organizer-display-v1');
export const saveOrganizerDisplay=(binding:{artifactSha256:string},value:import('./organizer-types').OrganizerDisplay,expected:unknown)=>saveNoteState(binding,'organizer-display-v1',value,expected);

export const loadBackedAssetPublicationState=(binding:{artifactSha256:string})=>loadNoteState(binding,'backed-asset-publication');
export const saveBackedAssetPublicationState=(binding:{artifactSha256:string},value:unknown,expected:unknown)=>saveNoteState(binding,'backed-asset-publication',value,expected);

// Private owner-reported planning records, never account or settlement proof.
export const loadMoneyWorkspaceState=(binding:{artifactSha256:string})=>loadNoteState(binding,'money-workspace');
export const saveMoneyWorkspaceState=(binding:{artifactSha256:string},value:import('./money-workspace').MoneyState,expected:unknown)=>saveNoteState(binding,'money-workspace',value,expected);
export const loadMoneyConversationState=(binding:{artifactSha256:string})=>loadNoteState(binding,'money-conversation');
export const saveMoneyConversationState=(binding:{artifactSha256:string},value:import('./money-conversation-retention').MoneyConversationState,expected:unknown)=>saveNoteState(binding,'money-conversation',value,expected);

export const loadOwnershipShareState=(binding:{artifactSha256:string})=>loadNoteState(binding,'ownership-share-transfers');
export const saveOwnershipShareState=(binding:{artifactSha256:string},value:import('./ownership-share-transfer').OwnershipShareCheckpoint,expected:unknown)=>saveNoteState(binding,'ownership-share-transfers',value,expected);

export const loadShareCertificateState=(binding:{artifactSha256:string})=>loadNoteState(binding,'share-certificates');
export const saveShareCertificateState=(binding:{artifactSha256:string},value:import('./share-certificates').ShareCertificateCheckpoint,expected:unknown)=>saveNoteState(binding,'share-certificates',value,expected);

// Meeting capture uses the same encrypted private-file and revision mechanics;
// it never reads or writes a financial Note checkpoint.
const meetingFamily=(id:string)=>{if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('MEETING_COORDINATE_INVALID');return 'meeting-capture:'+id;};
export const loadMeetingCapture=(binding:{artifactSha256:string},id:string)=>loadNoteState(binding,meetingFamily(id));
export const saveMeetingCapture=(binding:{artifactSha256:string},id:string,value:unknown,expected:unknown)=>saveNoteState(binding,meetingFamily(id),value,expected);

// Local export references only; immutable bytes use existing encrypted blob custody.
const governanceExecutionFamily=(key:string)=>{
 if(key!=='selected'&&!/^(?:register|custodian-register-genesis|decision|accepted|signed|settlement):[a-f0-9]{64}$/.test(key))throw Error('GOVERNANCE_EXECUTION_SLOT_INVALID');
 return 'governance-execution:'+key;
};
export const loadGovernanceExecution=(binding:{artifactSha256:string},key:string)=>loadNoteState(binding,governanceExecutionFamily(key));
export const saveGovernanceExecution=(binding:{artifactSha256:string},key:string,next:unknown,prior:unknown)=>saveNoteState(binding,governanceExecutionFamily(key),next,prior);
export const loadGovernanceOutbox=(binding:{artifactSha256:string})=>loadNoteState(binding,'governance-outbox');
export const saveGovernanceOutbox=(binding:{artifactSha256:string},next:unknown,prior:unknown)=>saveNoteState(binding,'governance-outbox',next,prior);

const recordExportFamily=(key:string)=>{if(!/^[a-f0-9]{64}$/.test(key))throw Error('RECORD_PROOF_REFERENCE_INVALID');return 'record-proof-export:'+key;};
export const loadRecordProofExport=(binding:{artifactSha256:string},key:string)=>loadNoteState(binding,recordExportFamily(key));
export const saveRecordProofExport=(binding:{artifactSha256:string},key:string,value:import('./record-proof-export').RecordProofExportCheckpoint,expected:unknown)=>saveNoteState(binding,recordExportFamily(key),value,expected);

// Register work points to an immutable encrypted catalog. Cart edits do not
// serialize or re-encrypt the full catalog or any payment-original history.
export const loadCounterRegisterWork=(binding:{artifactSha256:string})=>loadNoteState(binding,'counter-register');
export const saveCounterRegisterWork=(binding:{artifactSha256:string},value:unknown,expected:unknown)=>saveNoteState(binding,'counter-register',value,expected);

// Private receiving invitations are preparation, never payment or custody state.
export const loadReceivingWork=(binding:{artifactSha256:string})=>loadNoteState(binding,'receiving-work-v1');
export const saveReceivingWork=(binding:{artifactSha256:string},value:import('../adoption/workspace').ReceivingWorkState,expected:unknown)=>saveNoteState(binding,'receiving-work-v1',value,expected);

export const loadOriginalPieceSend=(binding:{artifactSha256:string})=>loadNoteState(binding,'original-piece-send');
export const saveOriginalPieceSend=(binding:{artifactSha256:string},next:unknown,previous:unknown)=>saveNoteState(binding,'original-piece-send',next,previous);
