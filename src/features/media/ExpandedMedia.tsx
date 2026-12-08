import {useId,useLayoutEffect,useRef,type ReactNode} from 'react';
import {X} from 'lucide-react';
import {lockDocumentScroll} from '../../core/scroll-lock';
import {restorePanelFocus} from '../../core/return-focus';
export function ExpandedMedia({title,label='Original media',opener,children,onClose,className='',nativeDialogId}:{title:string;label?:string;opener?:HTMLElement|null;children:ReactNode;onClose?:()=>void;className?:string;nativeDialogId?:string}){
 const ref=useRef<HTMLDialogElement>(null),id=useId();
 useLayoutEffect(()=>{if(nativeDialogId)return;const dialog=ref.current!,returnTo=opener??document.activeElement as HTMLElement|null,pointer=!returnTo?.matches(':focus-visible');dialog.showModal();const unlock=lockDocumentScroll();return()=>{dialog.close();unlock();queueMicrotask(()=>{if(returnTo?.isConnected)restorePanelFocus(returnTo,pointer);});};},[]);
 return <dialog ref={ref} id={nativeDialogId} className={className?'proof-media-dialog '+className:'proof-media-dialog'} aria-labelledby={id} onCancel={nativeDialogId?undefined:event=>{event.preventDefault();event.stopPropagation();onClose?.();}}>
  <header><div><span>{label}</span><h2 id={id}>{title}</h2></div>{nativeDialogId
   ? <form method="dialog"><button type="submit" aria-label="Close media"><X size={21}/></button></form>
   : <button autoFocus aria-label="Close media" onClick={onClose}><X size={21}/></button>}</header>{children}
 </dialog>;
}
