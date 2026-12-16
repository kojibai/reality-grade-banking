import {useState} from 'react';
import {CopyFeedbackIcon,useCopyFeedback} from '../../components/CopyFeedback';

// Both issuer screens have already verified the signed instrument.
export function NeuronTerms({assetId}:{assetId:string}){
 const copy=useCopyFeedback(assetId);
 const [manual,setManual]=useState(false);
 async function copyId(){
  try{await navigator.clipboard.writeText(assetId);setManual(false);copy.confirm();}
  catch{copy.clear();setManual(true);}
 }
 return <section aria-label="Neuron issuance">
  <p className="body-copy">Each purchase uses the higher of the live usage price and backing per NEU. The pool keeps the 0.5% purchase spread.</p>
  <details className="transaction-proof-details">
   <summary>NEU asset ID</summary>
   <code style={{display:'block',overflowWrap:'anywhere',userSelect:'all'}}>{assetId}</code>
   <button className="text-button" type="button" onClick={()=>void copyId()}>
    <CopyFeedbackIcon copied={copy.copied}/> {copy.copied?'Copied':'Copy asset ID'}
   </button>
   {manual&&<p role="status">Select the asset ID above to copy it.</p>}
  </details>
 </section>;
}
