// A missing live reading can only select continuation inside the native
// verifier, after it admits this Note's signed predecessor and owner.
export function noteHandoffKai(sdk:{receizKaiNow():{pulse:number}}):string|null {
 try {return String(sdk.receizKaiNow().pulse);}
 catch(error){
  if(error instanceof Error&&error.message==='KAI_RECONNECT_REQUIRED')return null;
  throw error;
 }
}
