import {gzipSync} from 'node:zlib';
import {IDBFactory,IDBObjectStore} from 'fake-indexeddb';
import {afterEach,beforeAll,expect,it,vi} from 'vitest';
import {canonicalizeReceizV122,digestReceizCanonicalV122} from '../node_modules/@receiz/sdk/dist/v122Canonical.js';
import {PUBLIC_LEDGER_DOMAIN,PUBLIC_LEDGER_MAX_BYTES,inspectPublicLedgerStatement,publicLedgerContinuation,verifyPublicLedgerStatement} from '../src/receiz/public-ledger-statement';
import {heldPublicLedgerFile,inspectPublicLedgerFile} from '../src/receiz/public-ledger-proof';
import {readHeldPublicLedger} from '../src/receiz/public-ledger-continuity';
import {retainPublicLedgerReview} from '../src/receiz/public-ledger-retention';
import {conformanceOfflineFixture} from './helpers/conformance-offline-sealer';

// Use only the fixture's ephemeral issuer. Both the enclosing Original and
// the statement pass the real readers, including their independent budgets.
let fixture:Awaited<ReturnType<typeof conformanceOfflineFixture>>;
const roots=()=>new Map(fixture.roots.map(root=>[root.kid,{...root,alg:'Ed25519' as const,status:'active' as const}]));
vi.mock('../native/receiz/packages/receiz-sdk/src/verifier/roots',()=>({receizCurrentPinnedSignatureV4Roots:()=>roots()}));
beforeAll(async()=>{fixture=await conformanceOfflineFixture();},90000);
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

// Receiz packages/receiz-sdk/test/publicLedgerStatement.test.ts vectors.
const hex=(i:number)=>i.toString(16).padStart(64,'0');
async function signed(count:number,kaiUpulse='1000000'){
 const scope='public-action-history',sourceHistory=Array.from({length:count},(_,i)=>hex(i));
 const records=sourceHistory.map((id,i)=>({id,sequence:i+1,entryHash:hex(i+1),previousHash:id,kind:'test.event',kaiUpulse:'1000000',amountUsdCents:null}));
 const payload={schema:'receiz.public-action-ledger.v1',domain:PUBLIC_LEDGER_DOMAIN,issuerRootKid:fixture.roots[0].kid,
  ledgerId:await digestReceizCanonicalV122({scope,sourceBaseline:hex(0)}),scope,baseline:'native',financialAdmission:false,
  sourceBaseline:hex(0),sourceHead:sourceHistory.at(-1),sourceHistory,kaiUpulse,
  recordsRoot:await digestReceizCanonicalV122(records),records};
 const {kid,alg,sig}=await fixture.signFinancial(new TextEncoder().encode(canonicalizeReceizV122(payload)));
 return {...payload,rootSignature:{kid,alg,sig}};
}
it.each([99_999,100_000,100_001])('verifies both complete signed vectors at %i entries',async count=>{
 const input=await signed(count);
 const pending=verifyPublicLedgerStatement(input,roots());
 input.records[count-1].kind='changed';
 const held=await pending;
 if(!held)throw Error('Expected a signed Ledger');
 expect(held.records).toHaveLength(count);
 expect(held.sourceHistory).toHaveLength(count);
 expect(held.records.at(-1)?.kind).toBe('test.event');
 expect(Object.isFrozen(held.records.at(-1))).toBe(true);
 if(count!==100_001)return;
 expect(await verifyPublicLedgerStatement(input,roots())).toBeNull();
 expect(()=>publicLedgerContinuation(held,inspectPublicLedgerStatement(input))).toThrow('HISTORY_CONFLICT');
 input.records[count-1].kind='test.event';
 input.sourceHistory[1]=hex(count+1);
 expect(await verifyPublicLedgerStatement(input,roots())).toBeNull();
 expect(()=>publicLedgerContinuation(held,inspectPublicLedgerStatement(input))).toThrow('HISTORY_CONFLICT');
 input.sourceHistory[1]=hex(1);
 input.rootSignature.sig=(await signed(1)).rootSignature.sig;
 expect(await verifyPublicLedgerStatement(input,roots())).toBeNull();
 input.records[count-1].id=input.records[0].id;
 expect(()=>inspectPublicLedgerStatement(input)).toThrow('STATEMENT_INVALID');
 input.sourceHistory[count-2]=hex(1);
 expect(()=>inspectPublicLedgerStatement({...input,records:[]})).toThrow('STATEMENT_INVALID');
},180000);

it('reads the sealed gzip Original past 100,000, reuses it ten times and reopens offline',async()=>{
 const {runtime,store,identity,resources}=fixture;
 const ownerIdentityAdmission=await runtime.createReceizArtifactAdmissionEngine()(await runtime.verifyReceizArtifact(identity.bytes),{profile:'identity',identityPassphrase:identity.phrase});
 const fetch=vi.fn(async()=>{throw Error('offline');});
 vi.stubGlobal('fetch',fetch);
 vi.stubGlobal('indexedDB',new IDBFactory());
 const put=vi.spyOn(IDBObjectStore.prototype,'put');
 const sealer:ReturnType<typeof import('@receiz/sdk/offline').createReceizOfflineSealer>=runtime.offline.createReceizOfflineSealer({store,resources,ownerIdentityAdmission,fetch});
 const seal=vi.fn(sealer.sealPreparedReplay);
 const verify=vi.spyOn(await import('../src/receiz/public-ledger-statement'),'verifyPublicLedgerStatement');
 const original=vi.spyOn(await import('../src/receiz/public-ledger-native.mjs'),'readPublicOriginal');
 const previousFile=await seal(async({kai})=>({
  bytes:new Uint8Array(gzipSync(JSON.stringify(await signed(2,String(kai.uPulse))))),
  filename:'ledger.json.gz',mimeType:'application/gzip',
 }));
 const previous=await retainPublicLedgerReview(await inspectPublicLedgerFile({bytes:previousFile.artifactBytes,filename:previousFile.filename}));
 const file=await seal(async({kai})=>{
  const raw=new TextEncoder().encode(JSON.stringify(await signed(100_001,String(kai.uPulse))));
  expect(raw.length).toBeGreaterThan(PUBLIC_LEDGER_MAX_BYTES);
  await expect(inspectPublicLedgerFile({bytes:raw,filename:'large.json'})).rejects.toThrow('FILE_CAPACITY');
  return {bytes:new Uint8Array(gzipSync(raw)),filename:'ledger.json.gz',mimeType:'application/gzip'};
 });
 const input={bytes:file.artifactBytes,filename:file.filename};
 expect(input.bytes.length).toBeLessThan(PUBLIC_LEDGER_MAX_BYTES);
 const held=await retainPublicLedgerReview(await inspectPublicLedgerFile(input));
 expect(held.snapshot?.records).toHaveLength(100_001);
 expect(await retainPublicLedgerReview(previous)).toBe(held);
 const counts=()=>[fetch,put,seal,original,verify].map(operation=>operation.mock.calls.length);
 expect(counts()).toEqual([0,4,2,2,2]);
 for(let i=0;i<10;i++)expect(await readHeldPublicLedger()).toBe(held);
 expect(counts()).toEqual([0,4,2,2,2]);
 const damaged=input.bytes.slice();damaged[50]^=1;
 await expect(inspectPublicLedgerFile({...input,bytes:damaged})).rejects.toThrow();
 expect(await readHeldPublicLedger()).toBe(held);
 vi.resetModules();
 const cold=await import('../src/receiz/public-ledger-continuity');
 const [first,second]=await Promise.all([cold.readHeldPublicLedger(),cold.readHeldPublicLedger()]);
 expect(first).toBe(second);
 expect(first?.snapshot?.sourceHistory).toHaveLength(100_001);
 expect(first?.snapshot?.records).toHaveLength(100_001);
 const proof=await import('../src/receiz/public-ledger-proof');
 expect(Buffer.from(proof.heldPublicLedgerFile(first!).bytes).equals(input.bytes)).toBe(true);
 expect(Buffer.from(heldPublicLedgerFile(held).bytes).equals(input.bytes)).toBe(true);
 expect(fetch).not.toHaveBeenCalled();
 expect(put).toHaveBeenCalledTimes(4);
 expect(seal).toHaveBeenCalledTimes(2);
 if(process.env.BANK_LEDGER_WEBKIT==='1'){
  vi.unstubAllGlobals();
  const {readLedgerInWebKit}=await import('./helpers/ledger-scale-webkit');
  await readLedgerInWebKit(input,fixture.roots);
 }
},240000);
