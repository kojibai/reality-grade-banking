import {useCurrencyPortfolio,useCurrencySummary} from './useCurrencyPortfolio';
import type {OpenIdentity} from '../../receiz/native-identity';
import type {PublicMarketItem} from '../../receiz/public-market';
import {warmNeurons} from "./TwinNeurons";
import {useEffect,useMemo,useRef,useState} from "react";
import {ChevronRight} from 'lucide-react';
import {feedback} from '../../core/interaction-feedback';
import {formatMoney} from '../../core/money';
import {NeuronGlyph,touchNeuron} from './NeuronGlyph';
import {NeuronSpark} from "./NeuronPlot";
import {dollars,forecastMicros} from "./neuron-pulse";

export function NeuronPreview({active=true,identity,items,onOpen,onCurrencies}:{
 active?:boolean;identity:OpenIdentity;items:readonly PublicMarketItem[];onOpen():void;onCurrencies():void;
}){
  const host=useRef<HTMLButtonElement>(null);
  const [shown,show]=useState(()=>typeof IntersectionObserver==="undefined");
  useEffect(()=>{
    if(!host.current||typeof IntersectionObserver==="undefined")return;
    const observer=new IntersectionObserver(([entry])=>show(entry.isIntersecting));
    observer.observe(host.current);
    return ()=>observer.disconnect();
  },[]);
  const watching=active&&shown;
  const portfolio=useCurrencyPortfolio(identity,items,active,watching);
  const {series,live,pulse,unavailable,timeline:prices,held,value,count}=portfolio;
  const {detail,total,combined}=useCurrencySummary(portfolio);
  useEffect(()=>{if(watching)warmNeurons();},[watching]);
  const last=series.at(-1);
  const status=held&&value?.prefix?value.prefix==='Last '?'Last confirmed':'Estimated':'';
  const samples=useMemo(()=>prices.length>1?prices.map(([pulse,value])=>({index:pulse-prices[0][0],value})):series.map(p=>({
    index:series.length===1?1:p.pulse-series[0].pulse,value:forecastMicros(p),
  })),[series,prices]);
  return <>
    <section className="section-heading">
      <button ref={host} type="button" className="subtle-link" style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:6,width:"100%",paddingInline:0}}
        onPointerDown={event=>{touchNeuron(event);warmNeurons();}} onPointerEnter={warmNeurons} onFocus={warmNeurons}
        onClick={()=>{feedback('open');onOpen();}} aria-label="Neurons · View price and add">
        <span style={{display:"inline-flex",alignItems:"center",fontSize:13,fontWeight:600,whiteSpace:"nowrap"}}><NeuronGlyph/>Neurons</span>
        <span style={{display:"inline-flex",alignItems:"center",gap:8,minWidth:0,fontVariantNumeric:"tabular-nums"}}>
          <NeuronSpark samples={samples} slots={Math.max(2,(samples.at(-1)?.index??0)+1)}/>
          <span style={{whiteSpace:"nowrap"}}>{last?(last.samplePulse&&last!==live.at(-1)?"Est. ":!live.length||unavailable||last.pulse!==pulse?"Last ":!last.messages?"Est. ":"")+dollars(last.price):"View price"}</span>
        </span><ChevronRight size={15} style={{flexShrink:0}}/>
      </button>
    </section>
    {count>0&&<button type="button" className="growth-panel account-investment-total account-currencies" onClick={()=>{feedback('open');onCurrencies();}}>
      <span className="account-investment-total-copy"><span className="muted">Currencies</span>
        <strong>{total===null?'—':formatMoney(String(total))}</strong>
        <small className="muted">{detail}{status&&<><span className="currency-divider"> · </span>{status}</>}</small>
      </span>
      {combined&&<span className={'settlement-day-change '+combined.color}
        title={'comparable' in combined?
          `Price effect on current holdings · ${combined.comparable} of ${count} with price history. Single quotes held constant.`:
          combined.complete?'Unrealized return on current currency holdings':'Unrealized return only on units with a recorded purchase cost'}>
        <strong>{combined.label}</strong>
        <small>{combined.amount}{'complete' in combined&&<><span className="currency-divider"> · </span>{combined.complete?'Total return':'On purchases'}</>}</small>
      </span>}
      <ChevronRight size={20}/>
    </button>}
  </>;
}
