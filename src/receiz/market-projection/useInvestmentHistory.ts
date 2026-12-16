import {useEffect,useMemo,useRef,useState} from 'react';
import type {MarketPortfolio} from '../market-portfolio';
import type {PublicMarketItem} from '../public-market';
import type {MarketCapSource} from './source';
import {investmentHistoryRows,retainInvestmentHistoryTiming,type InvestmentHistory} from './investment-history';
export function useInvestmentHistory(portfolio:MarketPortfolio|null,items:PublicMarketItem[],source:MarketCapSource|null,pulse:number,active:boolean,visible:boolean){
 // Pricing seeds and position records are stable between live display ticks.
 const timing=useRef<MarketPortfolio|null>(null),historyPortfolio=useMemo(()=>portfolio?retainInvestmentHistoryTiming(timing.current,portfolio):null,[portfolio]);
 useEffect(()=>{timing.current=historyPortfolio;},[historyPortfolio]);
 const rows=useMemo(()=>investmentHistoryRows(historyPortfolio,items,source,pulse),[historyPortfolio,items,source]);
 // Equivalent account/catalog refreshes must not replace a completed curve with
 // the current-value fallback. Bind the worker and view to their exact inputs.
 const basis=useMemo(()=>JSON.stringify([portfolio?.accountUid??null,rows]),[portfolio?.accountUid,rows]);
 const [view,setView]=useState<{basis:string;history:InvestmentHistory}|null>(null),job=useRef(0),send=useRef<(pulse:number)=>void>(()=>{}),latest=useRef(pulse);latest.current=pulse;
 // Prepare the initial curve even on Account. Once it is held, release the
 // hidden worker and resume from its exact curve on the next Assets pulse.
 const curve=view?.basis===basis?view.history:null;
 const running=active&&(visible||!curve);
 useEffect(()=>{if(!running||!rows||typeof Worker==='undefined')return;let instance:Worker;try{instance=new Worker(new URL('./worker.ts',import.meta.url),{type:'module'});}catch{return;}let busy=false,queued:number|null=latest.current,alive=true,started=false,lastSent=curve?.pulse??-1;
  const dispatch=(next?:number)=>{if(next!==undefined)queued=next;if(busy||queued===null||!alive)return;busy=true;const at=queued;queued=null;if(at===lastSent){busy=false;return;}lastSent=at;instance.postMessage({id:++job.current,...(started?{investmentTick:true}:{investmentRows:rows,...(curve?{investmentHistory:curve}:{})}),pulse:at});started=true;};send.current=dispatch;
  instance.onmessage=event=>{if(!alive||event.data.id!==job.current)return;busy=false;if(event.data.investments)setView({basis,history:event.data.investments});dispatch();};instance.onerror=()=>{instance.terminate();alive=false;send.current=()=>{};};dispatch();
  return()=>{alive=false;instance.terminate();send.current=()=>{};++job.current;};
 },[basis,running]);
 useEffect(()=>{if(active&&visible)send.current(pulse);},[active,visible,pulse,basis]);
 return curve;
}
