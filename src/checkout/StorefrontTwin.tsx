import {useEffect,useRef,useState} from 'react';

const receizOrigin='https://receiz.com';

export function StorefrontTwin({username,seller}:{username:string;seller:string}){
 const frame=useRef<HTMLIFrameElement|null>(null);
 const [stage,setStage]=useState({available:false,open:false});

 useEffect(()=>{
  function message(event:MessageEvent){
   if(event.origin!==receizOrigin||event.source!==frame.current?.contentWindow)return;
   const data=event.data;
   if(data?.type!=='receiz:twin-stage'||data.username!==username)return;
   setStage(current=>{
    const available=typeof data.available==='boolean'?data.available:current.available;
    const open=data.open===true;
    return available===current.available&&open===current.open?current:{available,open};
   });
  }
  window.addEventListener('message',message);
  return()=>window.removeEventListener('message',message);
 },[username]);

 return <iframe ref={frame} title={`${seller}’s Receiz Twin`} aria-hidden={!stage.available} tabIndex={stage.available?undefined:-1}
  data-ready={stage.available} data-open={stage.open} className="shop-twin"
  src={`${receizOrigin}/world/embed/${encodeURIComponent(username)}`} loading="lazy"
  referrerPolicy="strict-origin-when-cross-origin" allow="microphone"/>;
}
