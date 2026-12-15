import {expect,it} from 'vitest';
import {automaticTwinOwnerContext,composeTwinOwnerContext} from '../src/receiz/twin-owner-context';
it('preserves all twelve explicit owner-selected records in order',()=>{const selected=Array.from({length:12},(_,index)=>({id:String(index),title:'Chosen',text:'Exact record '+index}));expect(composeTwinOwnerContext(selected,[{id:'receipt',title:'Result',text:'Optional'}])).toEqual(selected);});
it('uses only remaining count and actual text budget for whole optional receipts',()=>{const selected=Array.from({length:6},(_,index)=>({id:String(index),title:'Chosen',text:'x'.repeat(2400)})),receipt={id:'receipt',title:'Result',text:'r'.repeat(2000)};expect(composeTwinOwnerContext(selected,[receipt])).toEqual(selected);expect(composeTwinOwnerContext(selected,[{...receipt,text:'Confirmed'}])).toEqual([...selected,{...receipt,text:'Confirmed'}]);});

it('automatically ranks by the question and preserves bounded native results',async()=>{const {automaticTwinOwnerContext}=await import('../src/receiz/twin-owner-context');const records=[{id:'unrelated',title:'Website',text:'Domain setup'},{id:'fuel',title:'Payment to Mira',text:'Fuel invoice for Mira'}];expect(automaticTwinOwnerContext('Explain the fuel invoice',records,[])).toEqual([records[1]]);expect(automaticTwinOwnerContext('Hello',records,[])).toEqual([]);});

it('skips irrelevant scans and retains the same ordering and budget for a long history',()=>{
 const results=Array.from({length:12},(_,i)=>({id:'r'+i,title:'Receipt',text:'record'}));
 const untouched={id:'skip',get title():string{throw Error('unexpected scan');},text:''};
 expect(automaticTwinOwnerContext('what is this',[untouched],[])).toEqual([]);
 expect(automaticTwinOwnerContext('cost',[untouched],results)).toEqual(results);
 const rows=Array.from({length:5000},(_,i)=>({id:String(i),title:i%3?'Cost':'Price',text:i%5?'price':'cost'}));
 const expected=rows.map(row=>({row,score:(row.title==='Cost'?3:row.text==='cost'?1:0)+(row.title==='Price'?3:row.text==='price'?1:0)}))
  .sort((a,b)=>b.score-a.score).map(({row})=>row);
 const recent=results.slice(0,2);
 expect(automaticTwinOwnerContext('cost price',rows,recent)).toEqual(composeTwinOwnerContext([],[...recent,...expected]));
});
