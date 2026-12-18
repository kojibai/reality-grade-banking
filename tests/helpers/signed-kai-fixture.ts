import {projectKaiReading} from '../../node_modules/@receiz/sdk/dist/offlineSealImplementation.js';
import {restoreOfflineKai,receizKaiNow} from '../../node_modules/@receiz/sdk/dist/v124Kai.js';

// Only suites exercising an already prepared device opt in. This public
// challenge/receipt has no private keys. The installed SDK must verify both
// signatures and can advance only from the signed counterless predecessor.
const receipt={"nonce":"cNi2-0OhdfTqWk1-ezXnmBAx-qOQEeO21wtj7vWQ0xs","requestTick":"0","tick":"0","response":{"ledgerId":"32ad57ccd79108b739f882b2cc846133842325680f8d1e443ddb2b6e2f56fe4e","sourceHead":"dcedf54f105ef42f6e12861c7d1c866522154bde734a0a9015724f65cda4a3e4","kaiUpulse":"15710863337826","kid":"receiz.v4.prod.2026-03-02","sig":"wES08NR8fdDkJzhXR6AKop_MekiqfkR3K1VdCu1FkSzmUH0Bhe6Whk4JTrzT_u7Q6yOJw1S1ozL4mOdmDcr8Cg"},"receipt":"UoSYKXI4u9cQGmN9lIJAMzI-Ldp4ccnj5BQ_RMrLjrD6JP5HAaPXL3-UGWHryXk9KZXyMtobJxHgCEHFyVK_Dw"};
export const receiptEpoch=projectKaiReading(BigInt(receipt.response.kaiUpulse)).epochMs;
export async function restoreTestKai(){
 const original=Object.getOwnPropertyDescriptor(globalThis,'window');
 const storage=typeof window==='undefined'?new Map<string,string>():undefined;
 if(storage)Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage:{getItem:(key:string)=>storage.get(key)??null}}});
 const key='receiz.kai.resumption.v1',held=window.localStorage.getItem(key);
 try{
  if(storage)storage.set(key,JSON.stringify(receipt));
  else window.localStorage.setItem(key,JSON.stringify(receipt));
  await restoreOfflineKai();
  if(BigInt(receizKaiNow().uPulse)<BigInt(receipt.response.kaiUpulse))throw Error('Signed test predecessor unavailable');
 }finally{
  if(storage){
   if(original)Object.defineProperty(globalThis,'window',original);
   else Reflect.deleteProperty(globalThis,'window');
  }else if(held===null)window.localStorage.removeItem(key);
  else window.localStorage.setItem(key,held);
 }
}
