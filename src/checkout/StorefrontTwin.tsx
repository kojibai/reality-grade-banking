import {useEffect,useRef,useState} from 'react';

const receizOrigin='https://receiz.com';

export function StorefrontTwin({username,seller,onDismiss,onStage}:{username:string;seller:string;onDismiss?:()=>void;onStage?:(stage:"ready"|"call")=>void}){
 const frame=useRef<HTMLIFrameElement|null>(null);
 const [stage,setStage]=useState({available:false,open:false,call:false});
 const conversation=!!onDismiss;

 useEffect(()=>{
  let opened=false;
  function message(event:MessageEvent){
   if(event.origin!==receizOrigin||event.source!==frame.current?.contentWindow)return;
   const data=event.data;
   if(data?.type!=='receiz:twin-stage'||data.username!==username)return;
   if(opened&&data.open===false&&onDismiss){onDismiss();return;}
   if(data.open===true)opened=true;
   if(opened||data.available)onStage?.(opened&&data.call?"call":"ready");
   setStage(current=>{
    const available=typeof data.available==='boolean'?data.available:current.available;
    const open=data.open===true;
    const call=open&&data.call===true;
    return available===current.available&&open===current.open&&call===current.call?current:{available,open,call};
   });
  }
  window.addEventListener('message',message);
  return()=>window.removeEventListener('message',message);
 },[username,onDismiss,onStage]);

 return <iframe ref={frame} title={`${seller}’s Receiz Twin`} aria-hidden={!conversation&&!stage.available} tabIndex={conversation||stage.available?undefined:-1}
  data-ready={stage.available} data-open={stage.open} data-call={stage.call} className={conversation?"bank-enterprise-stage":"shop-twin"}
  src={`${receizOrigin}/world/embed/${encodeURIComponent(username)}${conversation?"?world-intent=conversation":""}`} loading={conversation?"eager":"lazy"}
  referrerPolicy="strict-origin-when-cross-origin" allow={conversation?"microphone; autoplay":"microphone"}/>;
}
