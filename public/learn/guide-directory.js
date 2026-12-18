// Local reading search only. The complete directory remains in the document.
const mounted=new WeakSet();
const normalize=value=>value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ');
const filler=new Set('how what do does can could is are i my a an the to by with please for from in on your our want need where show find'.split(' '));
export function init(){
 const root=document.querySelector('[data-guide-directory]');if(!root||mounted.has(root))return;mounted.add(root);
 const form=root.querySelector('[data-guide-search]'),search=form.elements.q;
 const items=[...root.querySelectorAll('[data-guide-card]')].map(link=>({link,text:normalize(link.dataset.search),href:link.getAttribute('href')}));
 const groups=[...root.querySelectorAll('[data-guide-group]')],subjects=[...root.querySelectorAll('[data-guide-subject]')];
 const countLabel=root.querySelector('[data-guide-count]'),empty=root.querySelector('[data-guide-empty]');
 const visibility=(node,hidden)=>{if(node.hidden!==hidden)node.hidden=hidden;};
 let previous;
 const update=()=>{
  const terms=normalize(search.value).split(' ').filter(term=>term&&!filler.has(term));
  const query=terms.join(' ');
  if(previous===query)return;
  previous=query;
  const email=terms.includes('email');
  let count=0;
  for(const {link,text,href} of items){
   const hidden=terms.some(term=>!text.includes(term));
   visibility(link,hidden);
   if(!hidden)count++;
   if(link.dataset.guideTarget){
    const target=email?link.dataset.guideTarget:href;
    if(link.getAttribute('href')!==target)link.setAttribute('href',target);
   }
  }
  for(const group of groups)visibility(group,!group.querySelector('[data-guide-card]:not([hidden])'));
  for(const link of subjects)visibility(link,groups.find(group=>group.id===link.dataset.guideSubject)?.hidden??false);
  const label=`${count} ${count===1?'guide':'guides'}`;
  if(countLabel.textContent!==label)countLabel.textContent=label;
  visibility(empty,count!==0);
 };
 form.addEventListener('submit',event=>event.preventDefault());form.addEventListener('input',update);
 form.addEventListener('reset',event=>{event.preventDefault();search.value='';update();search.focus();});
 update();search.disabled=false;form.querySelector('button[type="reset"]').disabled=false;
}
