const mounted=new WeakSet();
const normalize=value=>value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ');
const filler=new Set('how what do does can could is are i my a an the to by with please for from in on your our want need where show find'.split(' '));
export function init(){
 const root=document.querySelector('[data-guide-directory]');if(!root||mounted.has(root))return;mounted.add(root);
 const form=root.querySelector('[data-guide-search]'),search=form.elements.q;
 const items=[...root.querySelectorAll('[data-guide-card]')].map(link=>({link,text:normalize(link.dataset.search),href:link.getAttribute('href')}));
 const groups=[...root.querySelectorAll('[data-guide-group]')],subjects=[...root.querySelectorAll('[data-guide-subject]')];
 const counter=root.querySelector('[data-guide-count]'),empty=root.querySelector('[data-guide-empty]');
 let previous;
 const update=()=>{
  const terms=normalize(search.value).split(' ').filter(term=>term&&!filler.has(term));
  const query=terms.join(' ');
  if(query===previous)return;
  previous=query;
  const email=terms.includes('email');
  let count=0;
  for(const {link,text,href} of items){
   const hidden=terms.some(term=>!text.includes(term));
   link.toggleAttribute('hidden',hidden);
   if(!hidden)count++;
   if(link.dataset.guideTarget){
    const target=email?link.dataset.guideTarget:href;
    if(link.getAttribute('href')!==target)link.href=target;
   }
  }
  for(const group of groups)group.toggleAttribute('hidden',!group.querySelector('[data-guide-card]:not([hidden])'));
  for(const link of subjects)link.toggleAttribute('hidden',groups.find(group=>group.id===link.dataset.guideSubject)?.hidden??false);
  const label=`${count} ${count===1?'guide':'guides'}`;
  if(counter.textContent!==label)counter.textContent=label;
  empty.toggleAttribute('hidden',count!==0);
 };
 form.addEventListener('submit',event=>event.preventDefault());form.addEventListener('input',update);
 form.addEventListener('reset',event=>{event.preventDefault();search.value='';update();search.focus();});
 update();search.disabled=false;form.querySelector('[type=reset]').disabled=false;
}
