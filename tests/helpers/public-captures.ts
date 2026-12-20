import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {brotliDecompressSync} from 'node:zlib';

const directory=resolve(import.meta.dirname,'../fixtures/public-captures');
const inputs:Record<string,{file:string;bytes:number;sha256:string}>=JSON.parse(readFileSync(resolve(directory,'manifest.json'),'utf8'));
export const ledgerTarget=process.env.BANK_LEDGER_TARGET_ID||'imported-b69c12eaabfb7e5e2a3875c936a728f2670c007d7ad191471388da23c78e73d4';

// Qualification overrides identify a different capture. An absent or damaged
// input must fail the check, never select a live response or a smaller sample.
export function captureBytes(name:string){
 if(!Object.hasOwn(inputs,name))throw Error('Unknown public capture '+name);
 const override=process.env[name];
 if(override)return readFileSync(override);
 const {file,bytes,sha256}=inputs[name];
 const raw=brotliDecompressSync(readFileSync(resolve(directory,file)),{maxOutputLength:bytes});
 if(raw.length!==bytes||createHash('sha256').update(raw).digest('hex')!==sha256)throw Error('Public capture mismatch '+name);
 return raw;
}
export function captureText(name:string){return captureBytes(name).toString('utf8')}
export function captureJson(name:string){return JSON.parse(captureText(name))}
