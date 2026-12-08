import {createElement} from 'react';
import {hydrateRoot,type Root} from 'react-dom/client';
import {ClientWorkDemo,type ClientWorkDemoProps} from '../presentation/ClientWorkDemo';

const roots=new Map<HTMLElement,{root:Root;visibility?:IntersectionObserver}>();

function observeBusinessExample(element:HTMLElement){
 const example=element.closest('.business-client-work .client-work-example');
 if(!example||typeof IntersectionObserver!=='function')return;
 const observer=new IntersectionObserver(([entry])=>{
  example.toggleAttribute('data-example-visible',entry.isIntersecting);
 });
 observer.observe(example);
 return observer;
}
export function init(){
 for(const [element,{root,visibility}] of roots)if(!element.isConnected){
  visibility?.disconnect();
  root.unmount();
  roots.delete(element);
 }
 for(const element of document.querySelectorAll<HTMLElement>('[data-client-work-root]')){
  if(roots.has(element))continue;
  const props=JSON.parse(element.dataset.clientWorkProps??'null') as ClientWorkDemoProps|null;
  if(!props?.idPrefix)continue;
  const root=hydrateRoot(element,createElement(ClientWorkDemo,props),{identifierPrefix:props.idPrefix+'-'});
  roots.set(element,{root,visibility:observeBusinessExample(element)});
 }
}
addEventListener('receiz-learn:page',init);
init();
