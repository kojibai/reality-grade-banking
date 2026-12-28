import {expect,it} from 'vitest';
import {encodeNavigationEnvelope,decodeNavigationEnvelope,sharedExampleMarkup} from '../scripts/navigation-envelope.mjs';
const literal='Original <source> "terms" & exact Unicode café 🌊; unknown fields stay held.';
function fixture(){return {pages:Object.fromEntries(Array.from({length:60},(_,i)=>['/held-'+i+'/',{title:'Held '+i,head:[0,1,2,3,0,1,2,3,0,1,2,3,'<title>'+i+'</title>'],content:[3,2,1,0,3,2,1,0,3,2,1,0]}])),bank:{head:[0,1],content:[2,3],styles:['/bank.css'],css:{'/bank.css':[0,1,2,3]}},styles:[literal,'<style>.held{color:navy}</style>','<main>Held account</main>','<script type="application/json">{"text":"exact carried source"}</script>'],unknown:{retained:['never replace',literal]}};}
it('roundtrips every exact held field and shared example without mutating its input',()=>{const navigation=fixture(),before=structuredClone(navigation),examples=[{html:[0,1,2,3,0,1,2,3],copy:literal},literal],shared=sharedExampleMarkup(examples),encoded=encodeNavigationEnvelope(navigation,shared),opened=decodeNavigationEnvelope(encoded);expect(opened.navigation).toEqual(before);expect(opened.shared).toBe(shared);expect(navigation).toEqual(before);expect(JSON.stringify(encoded)).not.toContain('<script');});
it('opens legacy raw navigation without fetching or inventing a shared template',()=>{const navigation=fixture();expect(decodeNavigationEnvelope(navigation)).toEqual({navigation,shared:''});});
it('refuses corrupted, truncated and length-substituted compressed input',()=>{const encoded=encodeNavigationEnvelope(fixture(),'');expect(()=>decodeNavigationEnvelope({...encoded,decodedBytes:1})).toThrow();expect(()=>decodeNavigationEnvelope({...encoded,data:encoded.data.slice(0,-10)})).toThrow();expect(()=>decodeNavigationEnvelope({...encoded,data:'!bad'})).toThrow();});

it('rejects forward, cyclic, out-of-range and expanding references within the decode budget',async()=>{
 const {gzipSync,gunzipSync}=await import('node:zlib');const value=fixture();value.bank.head=Array(200).fill('exact repeated presentation <fragment>');const encoded=encodeNavigationEnvelope(value,'');expect(decodeNavigationEnvelope(encoded).navigation).toEqual(value);
 const packet=JSON.parse(gunzipSync(Buffer.from(encoded.data,'base64url')).toString());
 expect(packet.dictionary.length).toBeGreaterThan(0);
 for(const mutate of [(p:any)=>{p.dictionary[0]=[-1,0];},(p:any)=>{p.dictionary[0]=[-99999,0];},(p:any)=>{p.navigation.bank.head=[-99999];},(p:any)=>{p.flatTokens=1;}]){
  const invalid=structuredClone(packet);mutate(invalid);const bytes=Buffer.from(JSON.stringify(invalid));expect(()=>decodeNavigationEnvelope({...encoded,decodedBytes:bytes.length,data:gzipSync(bytes).toString('base64url')})).toThrow();
 }
});

it('uses the smaller static encoding without changing the held document or runtime reader',()=>{
 const navigation=fixture(),shared=sharedExampleMarkup([{html:[0,1,2,3],copy:literal}]);
 const baseline=encodeNavigationEnvelope(navigation,shared);
 const compressed=encodeNavigationEnvelope(navigation,shared,{preferSmaller:true});
 expect(compressed.data.length).toBeLessThanOrEqual(baseline.data.length);
 expect(compressed.format).toBe(baseline.format);
 expect(decodeNavigationEnvelope(compressed)).toEqual(decodeNavigationEnvelope(baseline));
});

it('stores the home navigation in fewer HTML-safe characters with the same exact decoded content',()=>{
 const navigation=fixture(),shared=sharedExampleMarkup([{html:[0,1,2,3],copy:literal}]);
 const legacy=encodeNavigationEnvelope(navigation,shared,{preferSmaller:true});
 const home=encodeNavigationEnvelope(navigation,shared,{preferSmaller:true,compactText:true});
 expect(home.data.length).toBeLessThan(legacy.data.length);
 expect(home.data).not.toMatch(/[<>&"'\\]/);
 expect(decodeNavigationEnvelope(home)).toEqual({navigation,shared});
 expect(decodeNavigationEnvelope(legacy)).toEqual({navigation,shared});
 expect(()=>decodeNavigationEnvelope({...home,data:'>'+home.data.slice(1)})).toThrow('NAVIGATION_ENVELOPE_INVALID');
 expect(()=>decodeNavigationEnvelope({...home,data:home.data.slice(0,-1)})).toThrow('NAVIGATION_ENVELOPE_INVALID');
 expect(()=>decodeNavigationEnvelope({...home,data:'#####'+home.data.slice(5)})).toThrow('NAVIGATION_ENVELOPE_INVALID');
 expect(()=>decodeNavigationEnvelope({...home,compressedBytes:0})).toThrow('NAVIGATION_ENVELOPE_INVALID');
});

it('preserves all twelve repeated guide sections and their distinct links in the compact home packet',()=>{
 const original=fixture();
 const head=Array.from({length:12},(_,i)=>['<section>','<a href="/#account/messages/twin">Open your Twin</a>',i+'<a href="/#account/messages/business" data-business-checkout>Get Business</a></section>']).flat();
 const nav={...original,bank:{...original.bank,head}};
 const before=structuredClone(nav);
 const compact=encodeNavigationEnvelope(nav,'',{preferSmaller:true,compactText:true});
 expect(decodeNavigationEnvelope(compact)).toEqual({navigation:before,shared:''});
 expect(nav).toEqual(before);
});

it('restores the same exact navigation on browsers without native base64 decoding',()=>{
 const nav=fixture(),encoded=encodeNavigationEnvelope(nav,'');
 const native=Object.getOwnPropertyDescriptor(Uint8Array,'fromBase64');
 try{
  Object.defineProperty(Uint8Array,'fromBase64',{configurable:true,value:undefined});
  expect(decodeNavigationEnvelope(encoded).navigation).toEqual(nav);
 }finally{
  if(native)Object.defineProperty(Uint8Array,'fromBase64',native);
  else Reflect.deleteProperty(Uint8Array,'fromBase64');
 }
});

it('keeps each long Ledger receipt link byte-exact in Discovery without changing legacy links or markup',async()=>{
 const {gunzipSync}=await import('node:zlib');
 const receipt=(n:number)=>Buffer.from(JSON.stringify({id:n,title:literal,url:'https://bankeiz.com/'+literal.repeat(15)})).toString('base64url');
 const content=Array.from({length:60},(_,n)=>'<a href="/receipt/#r='+receipt(n)+'">Receipt '+n+'</a>');
 const nav={pages:{'/ledger/':{head:'',content:[...content,0,'<a href="/receipt/#p=held">Held</a>']}}};
 const before=structuredClone(nav);
 const standard=encodeNavigationEnvelope(nav);
 const packed=encodeNavigationEnvelope(nav,'',{packReceipts:true,preferSmaller:true});
 expect(JSON.parse(gunzipSync(Buffer.from(packed.data,'base64url')).toString()).ledgerLinks).toBe(true);
 expect(decodeNavigationEnvelope(packed)).toEqual({navigation:before,shared:''});
 expect(decodeNavigationEnvelope(standard)).toEqual({navigation:before,shared:''});
 expect(nav).toEqual(before);
 nav.pages['/ledger/'].content.push('unchanged\0literal');
 expect(decodeNavigationEnvelope(encodeNavigationEnvelope(nav,'',{packReceipts:true})).navigation).toEqual(nav);
});

it('compresses the complete home packet once at build time and opens it with the unchanged compact reader',async()=>{
 const {homeNavigationScript}=await import('../scripts/navigation-envelope.mjs');
 const navigation=fixture(),before=structuredClone(navigation);
 const shared=sharedExampleMarkup([{html:[0,1,2,3],copy:literal}]);
 const original=encodeNavigationEnvelope(navigation,shared,{preferSmaller:true,compactText:true});
 const script=await homeNavigationScript(navigation,shared);
 const match=script.match(/^<script id="receiz-navigation" type="application\/json">([^<]+)<\/script>$/);
 expect(match).toBeTruthy();
 const packet=JSON.parse(match![1]);
 expect(packet.format).toBe(original.format);
 expect(packet.data.length).toBeLessThan(original.data.length);
 expect(decodeNavigationEnvelope(packet)).toEqual({navigation:before,shared});
 expect(navigation).toEqual(before);
});
