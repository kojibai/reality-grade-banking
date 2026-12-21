import {previewModule} from './preview-module';
import {useCallback,useEffect,useRef,useState} from 'react';
const useReader=previewModule(()=>import('./ProofPdfReader'));
const covers=new Map<string,string>();
/** Load the PDF engine only near an actual document card, outside initial
 * profile rendering. Its public document is shared with the opened reader. */
type PreviewProps={url:string;title:string;cacheKey?:string;prepared?:string|null;eager?:boolean};
export function ProofPdfPreview({prepared,eager=true,...props}:PreviewProps){
 const [failed,setFailed]=useState<string>();
 // A static img can fail before React has attached its error handler.
 const check=useCallback((node:HTMLImageElement|null)=>{
  if(prepared&&node?.complete&&!node.naturalWidth)setFailed(prepared);
 },[prepared]);
 if(prepared&&prepared!==failed)return <span className="proof-pdf-preview"><img ref={check} src={prepared} alt={props.title+' · first page'} draggable={false} loading={eager?'eager':'lazy'} decoding="async" onError={()=>setFailed(prepared)}/></span>;
 return <ReaderCover key={props.cacheKey??props.url} {...props}/>;
}
function ReaderCover({url,title,cacheKey=url}:PreviewProps){
 const frame=useRef<HTMLSpanElement>(null),[near,setNear]=useState(false),[image,setImage]=useState(()=>covers.get(cacheKey)??null),retain=useCallback((value:string)=>{covers.delete(cacheKey);covers.set(cacheKey,value);while(covers.size>32)covers.delete(covers.keys().next().value!);setImage(value);},[cacheKey]);
 const Reader=useReader(near&&!image);
 useEffect(()=>{
  if(image)return;
  const node=frame.current;if(!node)return;
  if(typeof IntersectionObserver==='undefined'){setNear(true);return;}
  // Pending readers leave with their card; completed covers remain held.
  const observer=new IntersectionObserver(entries=>{
   for(let index=entries.length-1;index>=0;index--)if(entries[index].target===node){setNear(entries[index].isIntersecting);break;}
  },{rootMargin:'500px'});
  observer.observe(node);return()=>observer.disconnect();
 },[image]);
 return <span className="proof-pdf-preview" ref={frame}>{image?<img src={image} alt={title+' · first page'} draggable={false}/>:near&&(Reader?<Reader url={url} title={title} cover onCover={retain}/>:<span className="proof-pdf-cover-label">PDF</span>)}</span>;
}
