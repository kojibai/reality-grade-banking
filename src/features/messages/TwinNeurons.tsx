import {lazy} from 'react';

type Panel=typeof import('./TwinCreditsPanel').TwinCreditsPanel;
let ready:Panel|undefined;
let pending:Promise<{default:Panel}>|undefined;

// Pointer, keyboard and both entry points share code only. Opening the
// actual panel still owns all account reads.
function load(){
  return pending??=import('./TwinCreditsPanel').then(({TwinCreditsPanel})=>{
    ready=TwinCreditsPanel;
    return {default:TwinCreditsPanel};
  }).catch(error=>{pending=undefined;throw error;});
}
const Lazy=lazy(load);
export function warmNeurons(){
  if(!pending)void load().catch(()=>{});
}
export function TwinNeurons(props:Parameters<Panel>[0]){
  const Component=ready??Lazy;
  return <Component {...props}/>;
}
