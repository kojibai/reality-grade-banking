import {illustration} from './examples.js';
const mounted=new WeakSet();
export function initCircle(root){
if(mounted.has(root))return;
mounted.add(root);
const $=id=>root.querySelector('#'+id);
const format=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
let period='month';
function paint(){
 const n=Number($('count').value);
 const {total,price,base,last,remaining}=illustration($('plan').value,period,n);
 $('num').textContent=n;
 $('math').textContent=n+' × '+format.format(price/100)+' at '+(last===base?base+'%':base+'–'+last+'% by signup');
 $('total').textContent=format.format(total/100);
 $('next').textContent=last===50?'50% rate reached for this month':remaining+' more paid signup'+(remaining===1?'':'s')+' to reach '+(last+5)+'%';
}
$('count').oninput=paint;$('plan').onchange=paint;
const choices=root.querySelectorAll('[data-period]');
for(const button of choices)button.onclick=()=>{
 for(const other of choices)other.setAttribute('aria-pressed',String(other===button));
 period=button.dataset.period;paint();
};
paint();
const tabs=root.querySelectorAll('[data-idea]');
const briefs=root.querySelectorAll('.circle-brief');
function choose(tab){
 for(const other of tabs)other.setAttribute('aria-pressed',String(other===tab));
 for(const brief of briefs){
  brief.hidden=brief.id!==tab.getAttribute('aria-controls');
  const quote=brief.querySelector('blockquote');
  if(brief.hidden)quote.removeAttribute('id');
  else quote.id='caption';
  brief.querySelector('[data-copy-script]').textContent='Copy script';
 }
}
for(const tab of tabs)tab.onclick=()=>choose(tab);
if(tabs.length)choose(tabs[0]);
for(const button of root.querySelectorAll('[data-copy-script]'))button.onclick=async()=>{
 const quote=button.closest('.circle-brief').querySelector('blockquote');
 try{await navigator.clipboard.writeText(quote.textContent);button.textContent='Copied';}
 catch{getSelection().selectAllChildren(quote);button.textContent='Select Copy on your device';}
};
}
export function init(){
 const root=document.querySelector('.film-circle')??(document.body.hasAttribute('data-creator-circle')?document.body:null);
 if(root)initCircle(root);
}
init();
