import {Fragment} from 'react';

export function ProductDescription({value}:{value:string}){
 const links=value.matchAll(/(?:^|[\s([{"“‘])((?:https?:\/\/|www\.)[^\s<>"“”]+)/gi);
 const parts=[];
 let end=0;
 for(const match of links){
  const token=match[1],start=match.index+match[0].length-token.length;
  let label=token.replace(/[.,;:!?]+$/,'');
  for(const [open,close] of [['(',')'],['[',']'],['{','}']]){
   const balance=()=>[...label].reduce((count,char)=>count+(char===open?1:char===close?-1:0),0);
   let excess=balance();
   while(excess<0&&label.endsWith(close)){label=label.slice(0,-1);excess++;}
  }
  let href:string;
  try{
   const url=new URL(/^www\./i.test(label)?'https://'+label:label);
   if(!['https:','http:'].includes(url.protocol)||url.username||url.password)continue;
   href=url.href;
  }catch{continue;}
  parts.push(<Fragment key={start}>{value.slice(end,start)}<a href={href} target="_blank" rel="noopener noreferrer">{label}</a></Fragment>);
  end=start+label.length;
 }
 return <p className="checkout-product-description">{parts}{value.slice(end)}</p>;
}
