import {useEffect,useRef,useState} from 'react';

const receizOrigin='https://receiz.com';

export function StorefrontTwin({username,seller,onDismiss,onStage,startCall}:{username:string;startCall?:boolean;seller:string;onDismiss?:()=>void;onStage?:(stage:"ready"|"call")=>void}){
 const frame=useRef<HTMLIFrameElement|null>(null);
 const [stage,setStage]=useState({available:false,open:false,call:false});
 const conversation=!!onDismiss;

 useEffect(()=>{
  let opened=false,requested=false;
  function message(event:MessageEvent){
   if(event.origin!==receizOrigin||event.source!==frame.current?.contentWindow)return;
   const data=event.data;
   if(data?.type!=='receiz:twin-stage'||data.username!==username)return;
   if(opened&&data.open===false&&onDismiss){onDismiss();return;}
   if(data.open===true)opened=true;
   if(startCall&&!requested&&data.open===true&&data.canCall===true&&frame.current?.closest('dialog[open]')){
    requested=true;
    frame.current.contentWindow?.postMessage({type:'receiz:twin-call',username},receizOrigin);
   }
   if(opened&&data.call)onStage?.("call");
   else if(opened&&!data.canCall)onStage?.("ready");
   setStage(current=>{
    const available=typeof data.available==='boolean'?data.available:current.available;
    const open=data.open===true;
    const call=open&&data.call===true;
    return available===current.available&&open===current.open&&call===current.call?current:{available,open,call};
   });
  }
  window.addEventListener('message',message);
  return()=>window.removeEventListener('message',message);
 },[username,onDismiss,onStage,startCall]);

 return <iframe ref={frame} title={`${seller}’s Receiz Twin`} aria-hidden={!conversation&&!stage.available} tabIndex={conversation||stage.available?undefined:-1}
  data-ready={stage.available} data-open={stage.open} data-call={stage.call} className={conversation?"bank-enterprise-stage":"shop-twin"}
  src={`${receizOrigin}/world/embed/${encodeURIComponent(username)}${startCall?"?world-intent=conversation#twin-call":conversation?"?world-intent=conversation":""}`} loading={conversation?"eager":"lazy"}
  referrerPolicy="strict-origin-when-cross-origin" allow={conversation?"microphone; autoplay":"microphone"}/>;
}
