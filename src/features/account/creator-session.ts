import type {OpenIdentity} from '../../receiz/native-identity';
import {creatorCode,type CreatorReport} from '../../receiz/creator-report';

type CreatorState={report?:CreatorReport;uid?:string;at?:number;pending?:Promise<CreatorReport>};
const reports=new WeakMap<OpenIdentity,CreatorState>();
export function creatorState(owner:OpenIdentity){
 const uid=owner.walletReceivingAddress?.()??undefined;
 const current=reports.get(owner);
 if(current&&(!uid||!current.uid||uid===current.uid))return current;
 const state:CreatorState={uid};
 reports.set(owner,state);
 return state;
}
export function getReport(owner:OpenIdentity,state:CreatorState){
 if(state.pending)return state.pending;
 const request=Promise.resolve().then(async()=>{
  const result=await owner.upgradeTwin?.({action:'creator-report'});
  const uid=owner.walletReceivingAddress?.()??state.uid;
  if(!result?.creator||!creatorCode(result.creator.code)||!result.accountUid||
    uid&&result.accountUid!==uid||reports.get(owner)!==state)throw Error('REPORT_UNAVAILABLE');
  state.uid=result.accountUid;
  state.report=result.creator;
  state.at=performance.now();
  return result.creator;
 }).finally(()=>{state.pending=undefined;});
 state.pending=request;
 return request;
}

// Start the authenticated report alongside the dashboard chunk on actual
// activation. Merely inspecting Identity or a referral never requests a code.
export function prepareCreatorReport(owner:OpenIdentity){
 const state=creatorState(owner);
 if(navigator.onLine===false||document.hidden||state.at!==undefined&&performance.now()-state.at<60000)return;
 return getReport(owner,state);
}
