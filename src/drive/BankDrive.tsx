import {memo, useEffect, useReducer, useState} from "react";
import {type OpenIdentity} from "../receiz/native-identity";
import {nativeFetch} from "../receiz/native-transport";
import {type Grant,type Host} from "./model";
import Drive from "./Drive";
import {createDrive} from "./engine";

function deny(): never { throw Error("Open your account first."); }
const guest:Host={
  uid:"",brand:"Bankeiz",owner:deny,
  async seal({fileBytes,filename,mime,options}) {
    if(mime!=="image/png" || filename!=="Drive.png" || options.nativeRecordSeal || !options.requirePng) return deny();
    const [{createReceizOfflineSealer,createReceizIndexedDbSealStore},{certificateTimeSafeFetch,certificateTimeSafeStore},{loadBankProofResources}]=await Promise.all([
      import("@receiz/sdk/offline"), import("../receiz/device-signer-time"), import("../receiz/proof-resource-continuity")
    ]);
    const sealer=createReceizOfflineSealer({
      store:certificateTimeSafeStore(createReceizIndexedDbSealStore("receiz-bank-canonical-device-signer")),
      resources:await loadBankProofResources(fetch),fetch:certificateTimeSafeFetch(nativeFetch)
    });
    await sealer.enroll();
    const result=await sealer.seal({bytes:fileBytes,filename,mimeType:mime});
    return {artifactBytes:result.artifactBytes,kind:result.mimeType==="image/png"?"png":"other"};
  },
  request:body=>nativeFetch("https://receiz.com/api/drive",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)
  })
};

// This identity belongs to the Bank console. Drive never restores or disposes it.
export const BankDrive=memo(function BankDrive({identity,route,onAccount,arrival,consume,onEnter}:{
  arrival?:Grant; consume?:()=>void; onEnter?:(item:Grant,stay?:boolean)=>Promise<void>;
  identity:OpenIdentity;route:string|null;onAccount:()=>void;
}){
  const [binding,setBinding]=useState<{identity:OpenIdentity;host?:Host}>();
  const local=!!(identity.walletReceivingAddress?.()||identity.knownWallet?.()?.wallet.userId);
  const shouldBind=local||route!==null;
  useEffect(()=>{
    if(!shouldBind||!identity.drive)return;
    let live=true;
    queueMicrotask(()=>{
      if(live)void identity.drive!().then(host=>{if(live)setBinding({identity,host});},
        ()=>{if(live)setBinding({identity});});
    });
    return ()=>{live=false;};
  },[identity,shouldBind]);
  const host=binding?.identity===identity?binding.host:undefined;
  if(!host)return route===null?null:<section><h1>Drive</h1>
    {(!identity.drive||binding?.identity===identity)&&<button className="secondary-button" onClick={onAccount}>Back to Bankeiz</button>}
  </section>;
  return <Workspace arrival={arrival} consume={consume} onEnter={onEnter} key={host.uid} host={host} route={route} onAccount={onAccount}/>;
});

function Workspace({host,route,onAccount,arrival,consume,onEnter}:{arrival?:Grant; consume?:()=>void; onEnter?:(item:Grant,stay?:boolean)=>Promise<void>;host:Host;route:string|null;onAccount:()=>void}){
  const [,redraw]=useReducer((revision:number)=>revision+1,0);
  const [personal]=useState(()=>createDrive(host,"",redraw));
  // Public links can open through the same guest transport while a scoped
  // account connection is unavailable. Only the server can admit that read.
  const [reader]=useState<Host>(()=>({
    ...host,
    async request(body){
      if(body.share && ["index","changes","read"].includes(String(body.op))){
        const response = await host.request(body).catch(()=>null);
        if (response && response.status < 500 && response.status !== 401) return response;
        await response?.body?.cancel();
        return guest.request({...body,uid:""});
      }
      return host.request(body);
    }
  }));
  return <>
    <div hidden={route!==""} inert={route!==""}>
      <Drive arrival={arrival} consume={consume} key={host.uid} host={host} personal={personal} share="" active={route===""} onAccount={onAccount}/>
    </div>
    {route&&<Drive onEnter={onEnter} key={host.uid+route} host={reader} personal={personal} share={route} onAccount={onAccount}/>}
  </>;
}

export function GuestDrive({share,onAccount,onEnter}:{share:string;onEnter:(item:Grant,stay?:boolean)=>Promise<void>;onAccount:()=>void}){
  return <Drive onEnter={onEnter} key={share} host={guest} share={share} onAccount={onAccount}/>;
}
