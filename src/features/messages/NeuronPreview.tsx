import {usePriceTimeline} from "./NeuronTimeline";
import type {OpenIdentity} from '../../receiz/native-identity';
import {prepareNeuronBalance} from '../../receiz/twin-credits-session';
import {warmNeurons} from "./TwinNeurons";
import {useEffect,useMemo,useRef,useState} from "react";
import {NeuronSpark} from "./NeuronPlot";
import {readDays,utcDay} from "./neuron-days";
import {dollars,forecastMicros,useNeuronMarket,useDisplayedPulses} from "./neuron-pulse";

export function NeuronPreview({active=true,identity}:{active?:boolean;identity?:OpenIdentity}){
  const host=useRef<HTMLSpanElement>(null);
  const [shown,show]=useState(()=>typeof IntersectionObserver==="undefined");
  useEffect(()=>{
    if(!host.current)return;
    if(typeof IntersectionObserver==="undefined")return;
    const observer=new IntersectionObserver(([entry])=>show(entry.isIntersecting));
    observer.observe(host.current);
    return ()=>observer.disconnect();
  },[]);
  const {series:live,pulse,unavailable,offline}=useNeuronMarket(active&&shown);
  const series=useDisplayedPulses(live,active&&shown,pulse);
  useEffect(()=>{
    if(active&&shown&&identity&&!document.hidden)prepareNeuronBalance(identity,offline);
  },[active,shown,identity,offline]);
  const today=utcDay();
  useEffect(()=>{
    if(!active||!shown)return;
    warmNeurons();
    if(offline)return;
    void readDays(today,true,true).catch(()=>{ /* The panel offers a retry. */ });
  },[active,shown,today,offline]);
  const last=series.at(-1);
  const prices=usePriceTimeline(series);
  const samples=useMemo(()=>prices.length>1?prices.map(([pulse,value])=>({index:pulse-prices[0][0],value})):series.map(p=>({
    index:series.length===1?1:p.pulse-series[0].pulse,value:forecastMicros(p),
  })),[series,prices]);
  return <span ref={host} style={{display:"inline-flex",alignItems:"center",gap:8,minWidth:0,fontVariantNumeric:"tabular-nums"}}>
    <NeuronSpark samples={samples} slots={Math.max(2,(samples.at(-1)?.index??0)+1)}/>
    <span style={{whiteSpace:"nowrap"}}>{last?(last.samplePulse&&last!==live.at(-1)?"Est. ":!live.length||unavailable||last.pulse!==pulse?"Last ":!last.messages?"Est. ":"")+dollars(last.price):"View price"}</span>
  </span>;
}
