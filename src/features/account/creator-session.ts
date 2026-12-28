import type {OpenIdentity} from '../../receiz/native-identity';
import {readCreatorDisplay,type CreatorReport} from '../../receiz/creator-report';
import {loadCreatorDisplay,saveCreatorDisplay} from '../../receiz/identity-vault';
import {paymentQr,paymentQrPath} from '../../receiz/payment-qr';

type CreatorState={
 uid?:string;digest?:string;report?:CreatorReport;pending?:Promise<CreatorReport>;
 restore?:Promise<void>;saved?:unknown;writing?:Promise<void>;
 subscribe(listener:()=>void):()=>void;
 publish(report:CreatorReport):void;
 symbol?:{link:string;edge:number;path:string};
};
const reports=new WeakMap<OpenIdentity,CreatorState>();
export function creatorState(owner:OpenIdentity){
 const uid=owner.walletReceivingAddress?.()??undefined,digest=owner.binding?.artifactSha256;
 const current=reports.get(owner);
 if(current&&current.digest===digest&&(!uid||!current.uid||uid===current.uid)){
  current.uid??=uid;
  return current;
 }
 const listeners=new Set<()=>void>();
 const state:CreatorState={
  uid,digest,
  subscribe(listener){listeners.add(listener);return()=>{listeners.delete(listener)}},
  publish(report){state.report=report;listeners.forEach(listener=>listener())}
 };
 reports.set(owner,state);
 return state;
}

export function inviteSymbol(state:CreatorState,link:string){
 if(state.symbol?.link===link)return state.symbol;
 const matrix=paymentQr(link);
 return state.symbol={link,edge:matrix.length+8,path:paymentQrPath(matrix)};
}

// Identity may warm its own encrypted display. Only entering Creator Circle
// requests a first code. Reopening a held report never initiates a request.
export function restoreCreatorDisplay(owner:OpenIdentity){
 const state=creatorState(owner);
 if(!state.uid||!state.digest)return;
 return state.restore??=loadCreatorDisplay(owner.binding).then(value=>{
  if(creatorState(owner)!==state)return;
  state.saved=value;
  const saved=value as {uid?:string;report?:unknown}|null;
  if(!state.report&&saved&&saved.uid===state.uid)state.publish(readCreatorDisplay(saved.report));
 }).catch(()=>{ /* A first authenticated read remains available. */ });
}

function retain(owner:OpenIdentity,state:CreatorState){
 if(!state.digest||!state.uid)return;
 const restored=restoreCreatorDisplay(owner);
 state.writing=Promise.all([restored,state.writing]).then(async()=>{
  if(creatorState(owner)!==state||!state.report)return;
  const next={uid:state.uid,report:state.report};
  if(JSON.stringify(state.saved)===JSON.stringify(next))return;
  await saveCreatorDisplay(owner.binding,next,state.saved??null);
  state.saved=next;
 }).catch(()=>{ /* Keep the current report on a conflicting or unavailable vault. */ });
}

export function getReport(owner:OpenIdentity,state:CreatorState){
 if(state.pending)return state.pending;
 const request=Promise.resolve().then(async()=>{
  const result=await owner.upgradeTwin?.({action:'creator-report'});
  const uid=owner.walletReceivingAddress?.()??state.uid;
  if(!result?.accountUid||uid&&result.accountUid!==uid||creatorState(owner)!==state)throw Error('REPORT_UNAVAILABLE');
  state.uid=result.accountUid;
  const report=readCreatorDisplay(result.creator);
  state.publish(report);
  retain(owner,state);
  return report;
 }).finally(()=>{state.pending=undefined;});
 state.pending=request;
 return request;
}

export function prepareCreatorReport(owner:OpenIdentity){
 const state=creatorState(owner);
 if(state.pending)return state.pending;
 if(state.report||navigator.onLine===false||document.hidden)return;
 return getReport(owner,state);
}
