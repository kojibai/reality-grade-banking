import {prepareEntryResources,releaseEntryResources} from '../../receiz/proof-resource-continuity';
import { IdentityRecordIcon } from '../../components/IdentityRecordIcon';
import { useEffect, useRef, useState } from 'react';
import { Fingerprint, ArrowUpRight } from 'lucide-react';
import { inspectIdentityLock } from '../../receiz/identity-lock';
import { branding } from '../../../branding/profile.mjs';
import { BankMark } from '../../components/BankMark';
import { EntranceConformanceStatus } from './EntranceConformanceStatus';
import { AccountOpening, type OpeningStage } from './AccountOpening';
// Loading the public runtime does not instantiate a sealer, enroll a device,
// capture a creation coordinate, touch custody or create an Identity Record.
function prepareCreation(){
 prepareEntryResources(fetch);
 void import('@receiz/sdk/offline').catch(()=>{});
}
function prepareWhenVisible(){
 const connection=(navigator as Navigator&{connection?:{saveData?:boolean;effectiveType?:string}}).connection;
 if(connection?.saveData||/2g$/.test(connection?.effectiveType??'')||typeof requestAnimationFrame!=='function')return;
 let frame:number|undefined,idle:number|undefined;
 const start=()=>{if(document.visibilityState!=='hidden')prepareCreation();};
 const schedule=()=>{
  if(document.visibilityState==='hidden')return;
  frame=requestAnimationFrame(()=>{
   if(typeof requestIdleCallback==='function')idle=requestIdleCallback(start);
   else frame=requestAnimationFrame(start);
  });
 };
 const cancel=()=>{
  if(frame!==undefined)cancelAnimationFrame(frame);
  if(idle!==undefined)cancelIdleCallback(idle);
 };
 const visible=()=>{cancel();schedule();};
 document.addEventListener('visibilitychange',visible);
 schedule();
 return ()=>{cancel();document.removeEventListener('visibilitychange',visible);};
}
export function Entrance({ active=false, publicHome=false, opening, openingStage = 'identity', busy, error, onCreate, onImport, onPbi }: { active?:boolean; publicHome?:boolean; opening: boolean; openingStage?: OpeningStage; busy: boolean; error: string | null; onCreate: (consent: boolean) => Promise<void>; onImport: (file: File, phrase: string, consent: boolean) => Promise<void>; onPbi?: () => Promise<void> }) {
  const [file, setFile] = useState<File | null>(null), [phrase, setPhrase] = useState('');
  const picker = useRef<HTMLInputElement>(null), inspection = useRef(0);
  const [needsPhrase, setNeedsPhrase] = useState(false), [inspecting, setInspecting] = useState(false), [fileError, setFileError] = useState<string | null>(null);
  const canPrepare=active&&!opening&&!busy&&!file&&!error;
  useEffect(()=>{if(canPrepare)return prepareWhenVisible();},[canPrepare]);
  // Becoming busy stops idle work without cancelling the read Enter needs.
  useEffect(()=>{if(active)return releaseEntryResources;},[active]);

  const enter=()=>{
    void onCreate(true);
    if(!active)return;
    prepareCreation();
    // Artwork is creation-only. Overlap its public module load with the
    // approved operation, keeping file recovery free of this dependency.
    void import('../../receiz/identity-image').then(module=>module.loadArtwork()).catch(()=>{});
  };
  const chooseFile = async (next: File | null) => {
    const ticket = ++inspection.current; setFile(next); setPhrase(''); setNeedsPhrase(false); setFileError(null);
    if (!next || busy) return;
    releaseEntryResources();
    setInspecting(true);
    try {
      const lock = await inspectIdentityLock(next);
      if (ticket !== inspection.current) return;
      setNeedsPhrase(lock.needsPhrase);
      if (!lock.needsPhrase) await onImport(next, '', true);
    } catch { if (ticket === inspection.current) setFileError('This file could not be read as a Receiz ID. Choose your original Identity Record.'); }
    finally { if (ticket === inspection.current) setInspecting(false); }
  };
  const [fromExplorer]=useState(()=>publicHome||(typeof document!=='undefined'&&document.getElementById('root')?.dataset.publicHome==='true'));
  const restoring=opening&&!fromExplorer;
  const explicitOpening = busy || inspecting;
  return <><div className="console identity-entrance" hidden={restoring || explicitOpening} inert={opening || explicitOpening}><header className="app-header"><span className="bank-home-mark" role="img" aria-label={branding.applicationName}><BankMark /></span><EntranceConformanceStatus /></header><main className="entrance-content"><button type="button" className="entrance-symbol" aria-label="Continue with PBI" disabled={busy || inspecting} onClick={() => void onPbi?.()}><Fingerprint size={39} strokeWidth={1.4} /></button><h1>Your value.<br />More possibilities.</h1><p className="page-subtitle">One place for all your value. Wherever you go.</p>
    {!restoring && <>
      <button className="primary-button" disabled={busy || inspecting} onClick={enter}>Enter<ArrowUpRight size={20} /></button>
      <button className="secondary-button" disabled={busy || inspecting} onClick={() => picker.current?.click()}><IdentityRecordIcon size={18} />Use existing account</button>
      <input ref={picker} type="file" accept=".png,.pdf,.receiz,.receizkey,.json,application/octet-stream" hidden onChange={event => { const selected = event.target.files?.[0] ?? null; event.target.value = ''; void chooseFile(selected); }} />
      {file && <form className="identity-import" onSubmit={event => { event.preventDefault(); if (needsPhrase && phrase && !busy && !inspecting && !fileError) void onImport(file, phrase, true); }}><span className="small-copy">{file.name}</span>{needsPhrase && <><label>Unlock phrase<input type="password" autoComplete="off" value={phrase} onChange={event => setPhrase(event.target.value)} placeholder="Unlock your Identity Record" /></label><button className="primary-button" disabled={busy || inspecting || Boolean(fileError) || !phrase}>Unlock account</button></>}{fileError && <p className="form-error" role="alert">{fileError}</p>}</form>}
    <p className="entrance-consent">By continuing, you authorize <a href="/learn/account-access/">account access</a>, including balance viewing, your Twin, messages and calls. Your <a href="/learn/signing-key/">signing key</a> stays on this device.</p></>}{error && <p role="alert" className="form-error">{error}</p>}<nav className="entrance-public-links" style={{display:'flex',alignItems:'center',justifyContent:'center',gap:'1rem',flexWrap:'wrap'}} aria-label="Explore Bankeiz"><a className="entrance-learn" href="/learn/">Explore Reality-grade banking</a><a className="entrance-learn" href="/analytics/">Analytics</a></nav></main></div>{explicitOpening ? <AccountOpening stage={openingStage} inspecting={inspecting && !busy}/> : restoring && <AccountOpening stage={openingStage} resuming/>}</>;
}
