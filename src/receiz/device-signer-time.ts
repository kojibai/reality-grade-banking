import type {ReceizOfflineSealStore} from '@receiz/sdk/offline';

// Bound a legacy issuer mismatch to the SDK head request budget. This is
// a ceiling, never a minimum duration. A signed enrollment never enters it.
export const SIGNER_CERTIFICATE_MAX_WAIT_MS=10_000;

// The SDK keeps verified seal history in a WeakMap keyed by this exact
// store. Preserve it across enrollment, sealing and cold reopening.
export function certificateTimeSafeStore(store:ReceizOfflineSealStore):ReceizOfflineSealStore{
 return store;
}

// Only older issuers omit the signed enrollment coordinate. Observe the
// same verified head and projection the SDK uses in checkEnrollment. The
// certificate is a validity constraint, never an input to the Kai issuer.
async function prepareCertificateOnly(issuedAtMs:number){
 const [{readKaiExecutionBound,prepareReceizKai,readRecoveredExecutionKai},{prepareSealKai,recoverKaiAfter},{projectKaiReading}]=await Promise.all([
  import('../../node_modules/@receiz/sdk/dist/v124Kai.js'),
  import('../../node_modules/@receiz/sdk/dist/kaiRecovery.js'),
  import('../../node_modules/@receiz/sdk/dist/offlineSealImplementation.js'),
 ]);
 if(readRecoveredExecutionKai()===undefined)await prepareSealKai(prepareReceizKai);
 const held=readRecoveredExecutionKai();
 const remaining=()=>issuedAtMs-projectKaiReading(readKaiExecutionBound('head')).epochMs;
 // A previously recovered receipt can predate this enrollment by an
 // unobserved interval. Refresh only from that verified predecessor.
 if(remaining()>SIGNER_CERTIFICATE_MAX_WAIT_MS&&held!==undefined){
  await prepareSealKai(()=>recoverKaiAfter(held));
 }
 const started=performance.now();
 let ahead=remaining();
 while(ahead>0&&ahead<=SIGNER_CERTIFICATE_MAX_WAIT_MS){
  const budget=SIGNER_CERTIFICATE_MAX_WAIT_MS-(performance.now()-started);
  if(budget<=0)return;
  await new Promise<void>(resolve=>setTimeout(resolve,Math.min(ahead,budget)));
  const next=remaining();
  if(next>=ahead)return; // Stalled issuer. Let the SDK refuse, never spin.
  ahead=next;
 }
}

export function certificateTimeSafeFetch(network:typeof fetch):typeof fetch{
 return async(input,init)=>{
  const response=await network(input,init);
  const method=init?.method??(input instanceof Request?input.method:'GET');
  const url=new URL(input instanceof Request?input.url:String(input),'https://receiz.com');
  if(!response.ok||method.toUpperCase()!=='POST'||url.origin!=='https://receiz.com'||url.pathname!=='/api/signer/v4/receiz/enroll')return response;
  const value=await response.clone().json().catch(()=>null);
  // Signed enrollment is self-contained. Pass it through immediately, with
  // the original response, key binding and pinned-root checks intact.
  if(value?.enrollmentKai!=null||!value?.cert)return response;
  const {coerceReceizSignatureV4DeviceCert}=await import('../../node_modules/@receiz/sdk/dist/offlineSealImplementation.js');
  const cert=coerceReceizSignatureV4DeviceCert(value.cert);
  if(cert)await prepareCertificateOnly(cert.issuedAtMs);
  return response;
 };
}
