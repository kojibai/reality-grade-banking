type RecordExcerpt={id:string;title:string;text:string};
/** Explicit owner selection comes first and is never shortened or silently
 * dropped. Optional native-result excerpts use only the remaining bounds. */
export function composeTwinOwnerContext(selected:readonly RecordExcerpt[],additional:readonly RecordExcerpt[]):RecordExcerpt[]{
 const result=[...selected],ids=new Set(selected.map(row=>row.id));let size=selected.reduce((sum,row)=>sum+row.id.length+row.title.length+row.text.length,0);
 for(const row of additional){const next=row.id.length+row.title.length+row.text.length;if(result.length>=12)break;if(ids.has(row.id)||row.id.length>160||row.title.length>160||row.text.length>2400||size+next>16000)continue;result.push(row);ids.add(row.id);size+=next;}
 return result;
}

const stop=new Set('a an and are as at be been but by can could did do does explain for from had has have help how i in is it me my of on or our please show tell that the their them there these they this to was were what when where which who why will with would you your'.split(' '));

/** Working excerpts from already held account records. The agent's existing
 * history tools retrieve exact sources or older records when needed. */
export function automaticTwinOwnerContext(question:string,records:readonly RecordExcerpt[],results:readonly RecordExcerpt[]):RecordExcerpt[]{
 const terms=[...new Set((question.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]).filter(word=>word.length>1&&!stop.has(word)))];
 const current=composeTwinOwnerContext([],results);
 if(!terms.length||current.length===12||!records.length)return current;
 // Keep ties in held order. Only allocate buckets for scores that occur.
 const matches=new Map<number,RecordExcerpt[]>();
 for(const row of records){
  const title=row.title.toLowerCase();
  let body:string|undefined,score=0;
  for(const term of terms){
   if(title.includes(term))score+=3;
   else if((body??=row.text.toLowerCase()).includes(term))score++;
  }
  if(!score)continue;
  const group=matches.get(score);
  if(group)group.push(row);else matches.set(score,[row]);
 }
 // Current-thread execution results remain ahead of excerpts so a follow-up
 // never drops what just happened. No record becomes proof or permission here.
 let selected=current;
 for(const score of [...matches.keys()].sort((a,b)=>b-a)){
  selected=composeTwinOwnerContext(selected,matches.get(score)!);
  if(selected.length===12)break;
 }
 return selected;
}
