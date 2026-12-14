import type {OpenIdentity} from './native-identity';
import {TwinUpgradeError,type TwinUpgradeInput,type TwinUpgradeResult} from './twin-upgrade';

type UpgradeState={result:TwinUpgradeResult|null;pending:boolean;uncertain:boolean;error:string;notice:string};
type UpgradeSession={known():UpgradeState;subscribe(listener:()=>void):()=>void;run(input:TwinUpgradeInput):Promise<void>;confirmCheckout():Promise<void>};
const sessions=new WeakMap<OpenIdentity,UpgradeSession>();
const confirmationDelays=[750,1800,4000] as const;
/** Keep a chosen checkout through view changes, scoped to the open identity.
 * Nothing is fetched, persisted or charged by opening this display state. */
export function twinUpgradeSession(identity:OpenIdentity):UpgradeSession{
 const existing=sessions.get(identity);if(existing)return existing;
 let state:UpgradeState={result:null,pending:false,uncertain:false,error:'',notice:''},inFlight:Promise<void>|null=null;
 const listeners=new Set<()=>void>(),publish=(change:Partial<UpgradeState>)=>{state={...state,...change};listeners.forEach(listener=>listener());};
 let completionSessionId:string|undefined,recheckingSessionId:string|undefined;
 function run(input:TwinUpgradeInput):Promise<void>{
  if(inFlight)return inFlight;
  if(!identity.upgradeTwin||input.action==='checkout'&&(state.uncertain||state.result?.checkout||state.result?.billingPortal))return Promise.resolve();
  const statusSessionId=input.action==='status'?input.sessionId:undefined;
  const canRecheck=(attempt:number)=>!!statusSessionId&&statusSessionId===recheckingSessionId&&attempt<confirmationDelays.length;
  inFlight=Promise.resolve().then(async()=>{
   try{
    for(let attempt=0;;attempt++){
     try{
      const result=await identity.upgradeTwin!(input);
      if(input.action!=='status'||(input.plan ? result.confirmedPlan===input.plan : result.twinAccess)){
       publish({result,uncertain:false});
       return;
      }
      if(!canRecheck(attempt)){
       publish({notice:'Your account is still confirming the upgrade. You can check this payment again here.'});
       return;
      }
     }catch(error){
      const status=error instanceof TwinUpgradeError?error.httpStatus:undefined;
      if(!canRecheck(attempt)||
       status!==undefined&&status!==408&&status!==429&&status<500)throw error;
     }
     await new Promise<void>(resolve=>setTimeout(resolve,confirmationDelays[attempt]));
    }
   }catch(error){
    publish({...(input.action==='checkout'?{uncertain:!(error instanceof TwinUpgradeError&&error.checkoutNotStarted)}:{}),error:'The upgrade outcome is not confirmed. Check your account before starting another payment.'});
   }finally{
    if(statusSessionId===recheckingSessionId)recheckingSessionId=undefined;
    inFlight=null;
    publish({pending:false});
   }
  });
  publish({pending:true,error:'',notice:''});
  return inFlight;
 }
 const session:UpgradeSession={
  known:()=>state,
  subscribe(listener){listeners.add(listener);return()=>{listeners.delete(listener);};},
  run,
  confirmCheckout(){
   const sessionId=state.result?.checkout?.sessionId;
   if(!sessionId||sessionId===completionSessionId)return inFlight??Promise.resolve();
   completionSessionId=recheckingSessionId=sessionId;
   const plan=state.result?.checkout?.plan;
   return run({action:'status',sessionId,...(plan?{plan}:{})});
  },
 };
 sessions.set(identity,session);return session;
}
