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
for(const button of root.querySelectorAll('[data-copy-script]'))button.onclick=async()=>{
 const quote=button.closest('details').querySelector('blockquote');
 try{await navigator.clipboard.writeText(quote.textContent);button.textContent='Copied';}
 catch{getSelection().selectAllChildren(quote);button.textContent='Select Copy on your device';}
};
const disclosure='Ad · I earn a commission on qualifying plan upgrades through this link.\n\n';
const ideas=[
 [$('hook').textContent,$('brief').textContent,$('caption').textContent.slice(disclosure.length)],
 ['“Want to see where this started?”','Start with a close-up. Show the finished piece, then the record that travels with it. End with your invite sticker.','See the finished work and the file behind it. Follow my invite to explore the same process.'],
 ['“How I keep a project together.”','Take one client question. Walk through your answer, show a public example and end with one link.','A client asks which version we agreed on. This is how I keep the work, its history and the payment connected. Take a look at my profile.']
];
const tabs=root.querySelectorAll('[data-idea]');
for(const tab of tabs)tab.onclick=()=>{
 for(const other of tabs)other.setAttribute('aria-pressed',String(other===tab));
 const [hook,brief,copy]=ideas[tab.dataset.idea];
 $('hook').textContent=hook;$('brief').textContent=brief;$('caption').textContent=disclosure+copy;$('copied').textContent='';
};
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText($('caption').textContent);$('copied').textContent='Copied';}
 catch{getSelection().selectAllChildren($('caption'));$('copied').textContent='Select Copy on your device';}
};
}
export function init(){
 const root=document.querySelector('.film-circle')??(document.body.hasAttribute('data-creator-circle')?document.body:null);
 if(root)initCircle(root);
}
init();
