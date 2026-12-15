import {useEffect,useMemo,useRef,useState} from "react";
import {NeuronSpark} from "./NeuronPlot";
import {dollars,forecastMicros,useNeuronMarket} from "./neuron-pulse";

export function NeuronPreview({active=true}:{active?:boolean}){
  const host=useRef<HTMLSpanElement>(null);
  const [shown,show]=useState(()=>typeof IntersectionObserver==="undefined");
  useEffect(()=>{
    if(!host.current)return;
    if(typeof IntersectionObserver==="undefined")return;
    const observer=new IntersectionObserver(([entry])=>show(entry.isIntersecting));
    observer.observe(host.current);
    return ()=>observer.disconnect();
  },[]);
  const {series,pulse,unavailable}=useNeuronMarket(active&&shown);
  const last=series.at(-1);
  const samples=useMemo(()=>series.map(p=>({
    index:series.length===1?1:p.pulse-series[0].pulse,value:forecastMicros(p),
  })),[series]);
  return <span ref={host} style={{display:"inline-flex",alignItems:"center",gap:8,minWidth:0,fontVariantNumeric:"tabular-nums"}}>
    <NeuronSpark samples={samples} slots={last?Math.max(2,last.pulse-series[0].pulse+1):2}/>
    <span style={{whiteSpace:"nowrap"}}>{last?(unavailable||last.pulse!==pulse?"Last ":!last.messages?"Est. ":"")+dollars(last.price):"View price"}</span>
  </span>;
}
