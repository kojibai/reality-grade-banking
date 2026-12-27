// HTTP representation only. No membership, proof or history decisions here.
// A positive response describes the COMPLETE new order, including removals.
// Numeric entries copy rows from one exact public response. Objects are literals.
// Compression may weaken the HTTP ETag. Only the producer's exact
// validator may name a delta base. Never infer one from a weak tag.
export const membershipValidatorHeader='X-Bankeiz-Membership-ETag';
export function membershipValidator(headers:Headers){
 const tag=headers.get('etag'),exact=headers.get(membershipValidatorHeader);
 return exact&&/^"[a-f0-9]{64}"$/.test(exact)&&tag==='W/'+exact?exact:tag;
}
export const membershipCoding='bankeiz-public-rows-v1';
export const membershipLists=['publicOriginals','publicProfileHeads'] as const;
export const maxPatchBytes=512*1024;
export async function expandMembership(response:Response,base:Record<string,unknown>,etag:string){
 if(response.headers.get('im')!==membershipCoding||response.headers.get('delta-base')!==etag)throw Error('Unknown public response base');
 const expected=response.headers.get('x-bankeiz-content-sha256');
 if(!expected||!/^[a-f0-9]{64}$/.test(expected))throw Error('Missing public response digest');
 const bytes=await response.arrayBuffer();
 if(bytes.byteLength>maxPatchBytes)throw Error('Oversized public changes');
 const input=JSON.parse(new TextDecoder().decode(bytes)),transport=input?.transport;
 if(input?.ok!==true||!Array.isArray(transport?.publicOriginals))throw Error('Malformed public response');
 for(const key of membershipLists){
  const rows=transport[key],source=base[key];
  if(rows===undefined)continue;
  if(!Array.isArray(rows)||rows.length>100000)throw Error('Malformed public rows');
  const copied=new Set<number>();
  for(let i=0;i<rows.length;i++){
   const index=rows[i];
   if(typeof index!=='number')continue;
   if(!Number.isSafeInteger(index)||index<0||!Array.isArray(source)||index>=source.length||copied.has(index))throw Error('Unavailable public row');
   copied.add(index);
   rows[i]=source[index];
  }
 }
 // Check the reconstructed HTTP entity once. No artifact reader or proof
 // verification is involved. Retention always receives ordinary full JSON.
 const full=new TextEncoder().encode(JSON.stringify(input));
 const hash=await crypto.subtle.digest('SHA-256',full);
 if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==expected)throw Error('Public response mismatch');
 return {input,full};
}
