import {prepareCoherentModel,generateCoherentReply} from './coherent.js';

const send=(type,value)=>self.postMessage({type,value});
const failed=error=>send('error',error?.message);
prepareCoherentModel(()=>send('progress')).then(()=>send('ready'),failed);
let turn;
self.onmessage=({data})=>{
 if(!data){turn?.abort();return;}
 turn=new AbortController();
 generateCoherentReply({messages:data,signal:turn.signal,onText:text=>send('text',text)})
  .then(text=>send('done',text),failed);
};
