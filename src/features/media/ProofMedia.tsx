import {InlineOpening} from '../../components/InlineOpening';
import {retainedAssetPublicationArtwork} from '../../receiz/asset-publication-adoption';
import {usePublicObjectArtwork} from './usePublicObjectArtwork';
import {lazy,Suspense,useCallback,useEffect,useId,useLayoutEffect,useMemo,useRef,useState,useSyncExternalStore,type PointerEvent,type ReactNode} from 'react';
import {ArrowUpRight,BookOpen,Check,ChevronLeft,ChevronRight,Download,File,FileText,Image,Maximize2,Music2,Play,ShieldCheck,Video} from 'lucide-react';
import {openProofMedia,retainedPublicMedia,type MediaFile,type OpenedProofMedia,type ProofMediaSource} from '../../receiz/proof-media';
import {readPublicProofReading,retainedPublicReading,type ProofReading} from '../../receiz/proof-reading';
import {publicCarriedText,type PublicCarriedText} from '../../receiz/public-carried-text';
import {safeImportedSourceUrl} from '../../receiz/imported-source-url';
import {ProofImageCanvas} from './ProofImageCanvas';
import {ProofAudioPlayer,useProofAudio} from './ProofAudioPlayer';
import {hasVideoHandoff} from './video-handoff';
import {ProofStreamingVideo} from './ProofStreamingVideo';
import {usePassiveMediaPreload} from './usePassiveMediaPreload';
import {publicDocumentReaderUrl} from '../../receiz/public-document';
import {publicMediaPlayback,type PublicPlayback} from '../../receiz/public-asset-embed';
import type {PublicBookSource} from '../../receiz/public-book';
import {PublicBookMedia} from './PublicBookMedia';
import {ExpandedMedia} from './ExpandedMedia';
import {ImageObjectDialog} from './ImageObjectDialog';
import type {PublicMarketItem} from '../../receiz/public-market';
import './proof-media.css';
const onlineMedia=()=>globalThis.navigator?.onLine!==false;
function subscribeMediaConnection(update:()=>void){
 addEventListener('online',update);addEventListener('offline',update);
 return()=>{removeEventListener('online',update);removeEventListener('offline',update);};
}
const ProofPdfReader=lazy(()=>import('./ProofPdfReader'));
const ProofBookReader=lazy(()=>import('./ProofBookReader'));
const kinds={image:{label:'Image',icon:Image},audio:{label:'Audio',icon:Music2},video:{label:'Video',icon:Video},pdf:{label:'Document',icon:FileText},text:{label:'Reading',icon:FileText},book:{label:'Book',icon:BookOpen},file:{label:'Original file',icon:File}};
const size=(bytes:number)=>bytes<1024*1024?`${Math.ceil(bytes/1024)} KB`:`${(bytes/1024/1024).toFixed(1)} MB`;
function ReadFullText({title,text,onRead,dialogId}:{title:string;text:string;onRead?:(opener:HTMLButtonElement)=>void;dialogId?:string}){
 const command=dialogId?{type:'button' as const,command:'show-modal',commandfor:dialogId,'aria-haspopup':'dialog' as const}:{};
 return <button className="proof-carried-reading" {...command} onClick={event=>{
  const button=event.currentTarget;
  if(onRead){onRead(button);return;}
  if(!dialogId||'commandForElement' in HTMLButtonElement.prototype)return;
  const dialog=button.ownerDocument.getElementById(dialogId);
  if(dialog instanceof HTMLDialogElement&&!dialog.open)dialog.showModal();
 }} aria-label="Read full text"><BookOpen size={16} strokeWidth={1.4}/><span><strong>{title}</strong><span>{text.slice(0,240)}{text.length>240?'…':''}</span></span><ArrowUpRight size={14}/></button>;
}
export function PublicCarriedTextReader({title,carriedText}:{title:string;carriedText:PublicCarriedText}){
 const reading=publicCarriedText(carriedText),dialogId=useId();
 const [font,setFont]=useState(18);
 if(!reading)return null;
 const label=reading.title??title;
 return <><ReadFullText title={label} text={reading.text} dialogId={dialogId}/>
  <style>{'html:has(.proof-carried-dialog[open]){overflow:hidden}'}</style>
  <ExpandedMedia title={label} label="Carried text" nativeDialogId={dialogId} className="proof-carried-dialog">
   <div className="proof-media-expanded-body"><div className="proof-reading-view"><div className="proof-reading-toolbar"><span>Complete text</span><div><button aria-label="Smaller text" disabled={font<=14} onClick={()=>setFont(font-2)}>A</button><button aria-label="Larger text" disabled={font>=24} onClick={()=>setFont(font+2)}>A</button></div></div><article className="proof-reading-paper" style={{fontSize:font}} tabIndex={0} aria-label={label}><div className="proof-reading-text">{reading.text}</div></article></div></div><footer><span>Public carried text</span></footer>
  </ExpandedMedia>
 </>;
}
function MediaCanvas({file,url,expanded,position,onPosition,chapter,setChapter,font,setFont,onExpand,artworkUrl,allowDownload=true}:{file:MediaFile;url:string;expanded:boolean;position:React.MutableRefObject<Record<string,number>>;onPosition:(key:string,time:number)=>void;chapter:number;setChapter:(n:number)=>void;font:number;setFont:(n:number)=>void;onExpand:()=>void;artworkUrl?:string|null;allowDownload?:boolean}){
 const [error,setError]=useState(false),mediaKey=file.memberPath??file.filename,paper=useRef<HTMLElement>(null),readingKey='reading:'+file.payloadDigest;
 const preload=usePassiveMediaPreload();
 useEffect(()=>{setError(false);},[file]);
 useLayoutEffect(()=>{if(paper.current)paper.current.scrollTop=position.current[readingKey]??0;},[readingKey,expanded]);
 const paragraphs=file.kind==='book'?file.chapters?.[chapter]?.text:file.text;
 if(error)return <div className="proof-media-fallback"><FileText size={36} strokeWidth={1}/><p>This device cannot display this file.</p>{allowDownload&&<a href={url} download={file.filename}>Save media to open it<Download size={15}/></a>}</div>;
 if(file.kind==='image')return <ProofImageCanvas url={url} label={file.filename} expanded={expanded} onExpand={onExpand}/>;
 if(file.kind==='video'){
  const props={src:url,controls:true,preload,onError:()=>setError(true),onTimeUpdate:(event:React.SyntheticEvent<HTMLMediaElement>)=>onPosition(mediaKey,event.currentTarget.currentTime),onLoadedMetadata:(event:React.SyntheticEvent<HTMLMediaElement>)=>{const time=position.current[mediaKey];if(time&&Number.isFinite(event.currentTarget.duration)&&time<event.currentTarget.duration)event.currentTarget.currentTime=time;}};
  return <div className="proof-video-view"><video {...props} poster={artworkUrl??undefined} playsInline aria-label={file.filename}/></div>;
 }
 if(file.kind==='pdf')return <Suspense fallback={<div className="proof-book-preparing"><InlineOpening label="Preparing document"/></div>}><ProofPdfReader url={url} title={file.filename}/></Suspense>;
 if(file.kind==='text'||file.kind==='book')return <div className={`proof-reading-view ${!expanded?'is-preview':''}`}>{file.chapters&&<nav className="proof-book-navigation" aria-label="Book chapters"><button aria-label="Previous chapter" disabled={chapter===0} onClick={()=>setChapter(chapter-1)}><ChevronLeft size={16}/></button><label><span className="sr-only">Choose chapter</span><select aria-label="Choose chapter" value={chapter} onChange={event=>setChapter(Number(event.target.value))}>{file.chapters.map((item,index)=><option key={index} value={index}>{index+1}. {item.title}</option>)}</select></label><button aria-label="Next chapter" disabled={chapter>=file.chapters.length-1} onClick={()=>setChapter(chapter+1)}><ChevronRight size={16}/></button></nav>}<div className="proof-reading-toolbar"><span>{file.chapters?`${chapter+1} / ${file.chapters.length}`:expanded?'Complete text':'Reading preview'}</span>{expanded&&<div><button aria-label="Smaller text" disabled={font<=14} onClick={()=>setFont(font-2)}>A</button><button aria-label="Larger text" disabled={font>=24} onClick={()=>setFont(font+2)}>A</button></div>}</div><article ref={paper} onScroll={event=>{position.current[readingKey]=event.currentTarget.scrollTop;}} className={`proof-reading-paper ${file.mimeType==='application/json'?'is-code':''}`} style={{fontSize:font}} key={chapter} tabIndex={expanded?0:undefined} aria-label={file.chapters?.[chapter]?.title??file.filename}>{file.chapters&&<h3>{file.chapters[chapter].title}</h3>}<div className="proof-reading-text">{paragraphs}</div></article></div>;
 return <div className="proof-media-fallback"><File size={42} strokeWidth={1}/><h3>{file.filename}</h3><p>Keep the exact file. Open it in its native app.</p>{allowDownload&&<a href={url} download={file.filename}>Save media<Download size={15}/></a>}</div>;
}
/** Public playback roles remain separate from canonical Original verification. */
type ProofMediaProps={imageProof?:PublicMarketItem;renderImageProof?:()=>ReactNode;title:string;source:ProofMediaSource;active?:boolean;carriedText?:PublicCarriedText|null;autoOpen?:boolean;holdImageCover?:boolean;artworkUrl?:string|null;publicImageUrl?:string|null;publicAudio?:(PublicPlayback&{assetId:string})|null;publicVideo?:(PublicPlayback&{assetId:string;itemId?:string})|null;publicDocument?:{url:string;assetId:string}|null;publicBook?:PublicBookSource|null;allowMediaDownload?:boolean;playVideoOnOpen?:boolean};
export function ProofMedia(props:ProofMediaProps){const source=props.source,key=source.kind==='held'?`held:${source.digest}:${source.filename}`:`public:${source.digest}:${source.url}:${source.postUrl??''}:${source.hasLongForm===true}`;return source.kind==='public'&&props.publicBook?<PublicBookMedia key={props.publicBook.url+':'+props.publicBook.payloadDigest} source={props.publicBook} title={props.title} autoOpen={props.autoOpen}/>:<OriginalProofMedia key={key} {...props}/>;}
function OriginalProofMedia({imageProof,renderImageProof,title,source,active=true,carriedText,autoOpen=false,holdImageCover=false,artworkUrl,publicImageUrl,publicAudio,publicVideo,publicDocument,allowMediaDownload:canSave=true,playVideoOnOpen=false}:ProofMediaProps){
 const [opened,setOpened]=useState<OpenedProofMedia|null>(()=>retainedPublicMedia(source)),[busy,setBusy]=useState(false),[error,setError]=useState(''),[index,setIndex]=useState(0),[expanded,setExpanded]=useState(false),[urlState,setUrl]=useState<{file:MediaFile;url:string}|null>(null),[chapter,setChapter]=useState(0),[font,setFont]=useState(17);
 const [reading,setReading]=useState<ProofReading|null>(()=>source.kind==='public'&&source.postUrl?retainedPublicReading(source.postUrl,source.digest):null),[readingOpen,setReadingOpen]=useState(false),[readingBusy,setReadingBusy]=useState(false),[readingUrl,setReadingUrl]=useState('');
 const displayReading=useMemo(()=>{if(reading)return reading;const carried=source.kind==='public'?publicCarriedText(carriedText):null;return carried?{title:carried.title??title,text:carried.text,sha256:carried.sha256Hex,artifactDigest:source.digest}:null;},[reading,carriedText,source.kind,source.digest,title]);
 const localArtwork=source.kind==='public'?retainedAssetPublicationArtwork(source.digest):null;
 const realizedArtwork=usePublicObjectArtwork(artworkUrl,source.kind==='public'?{originalDigest:source.digest}:undefined),realizedImage=usePublicObjectArtwork(publicImageUrl===artworkUrl?null:publicImageUrl,source.kind==='public'?{originalDigest:source.digest}:undefined),realizedPreview=publicImageUrl&&publicImageUrl===artworkUrl?realizedArtwork:realizedImage;
 const [failedArtwork,setFailedArtwork]=useState<string|null>(null),safeArtwork=localArtwork??realizedArtwork,artwork=safeArtwork!==failedArtwork?safeArtwork:null;
 const publicPreviewUrl=source.kind==='public'&&publicImageUrl?(localArtwork??realizedPreview):null,publicImage=!opened?publicPreviewUrl:null;
 const standaloneImageCover=holdImageCover&&!publicImageUrl,carriedCover=standaloneImageCover&&!!artwork;
 const resolvingImage=source.kind==='public'&&(publicImageUrl?realizedPreview===undefined:standaloneImageCover&&!!artworkUrl&&realizedArtwork===undefined);
 const expandedImage=publicImage??(!opened&&carriedCover?artwork:null);
 const imageObject=imageProof?{item:imageProof}:renderImageProof?{renderBack:renderImageProof}:null;
 const attachArtwork=useCallback((image:HTMLImageElement|null)=>{
  if(holdImageCover&&image?.complete&&!image.naturalWidth)setFailedArtwork(safeArtwork??null);
 },[holdImageCover,safeArtwork]);
 const online=useSyncExternalStore(subscribeMediaConnection,onlineMedia,()=>true);
 const carriedVideo=useMemo(()=>!!publicVideo&&hasVideoHandoff(publicVideo.itemId,source.digest,publicVideo.url),[publicVideo?.itemId,source.digest,publicVideo?.url]);
 const videoStream=(online||carriedVideo)&&source.kind==='public'&&publicVideo?publicMediaPlayback({receizId:publicVideo.assetId,profileOriginal:{mediaKind:'video',playback:publicVideo,media:{gateAudioPlayback:false,originalDownloadMime:publicVideo.mimeType,originalDownloadSha256Hex:source.digest,material:{sealedArtifactSha256Hex:source.digest}}}},source.url):null;
 const audioStream=online&&source.kind==='public'&&publicAudio?publicMediaPlayback({receizId:publicAudio.assetId,profileOriginal:{mediaKind:'audio',playback:publicAudio,media:{gateAudioPlayback:false,originalDownloadMime:publicAudio.mimeType,originalDownloadSha256Hex:source.digest,material:{sealedArtifactSha256Hex:source.digest}}}},source.url):null;
 const [failedDocument,setFailedDocument]=useState<string|null>(null);
 const documentCandidate=online&&source.kind==='public'&&publicDocument?publicDocumentReaderUrl(publicDocument.url,publicDocument.assetId):null,documentStream=documentCandidate!==failedDocument?documentCandidate:null;
 const [mediaRequested,setMediaRequested]=useState(false),showVideo=!!videoStream&&(autoOpen||mediaRequested||carriedVideo),showAudio=!!audioStream&&!opened&&(autoOpen||mediaRequested),showDocument=!!documentStream&&(autoOpen||mediaRequested);
 const pending=useRef<AbortController|null>(null),epoch=useRef(0),positions=useRef<Record<string,number>>({}),readingOpener=useRef<HTMLElement|null>(null),key=source.digest+':'+(source.kind==='held'?source.filename:source.url+':'+(source.postUrl??''));
 const readingRequest=useRef<{controller:AbortController;promise:Promise<ProofReading|undefined>}|null>(null),readingEpoch=useRef(0);
 const root=useRef<HTMLElement>(null);
 useEffect(()=>{if(!active){setExpanded(false);setReadingOpen(false);root.current?.querySelectorAll<HTMLMediaElement>('audio,video').forEach(media=>media.pause());}},[active]);
 const files=useMemo(()=>opened?.files.map(file=>file.kind==='book'&&/^(?:unknown|untitled|original)$/i.test(file.book?.title??'')?{...file,filename:title.replace(/[\x00-\x1f\x7f/\\]/g,'-').slice(0,220)+'.epub',book:{...file.book!,title}}:file),[opened,title]),file=files?.[index],url=urlState?.file===file?urlState?.url??'':'';
 const allowMediaDownload=canSave&&!file?.viewOnly;
 const retainedCover=source.kind==='held'&&file?.kind==='audio'?retainedAssetPublicationArtwork(source.digest):null;
 const readArtwork=source.kind==='held'&&file?.kind==='audio'&&!retainedCover?opened?.readArtwork:undefined;
 const [heldCover,setHeldCover]=useState<{read:NonNullable<OpenedProofMedia['readArtwork']>;url:string}|null>(null);
 useEffect(()=>{
  if(!readArtwork)return;
  let active=true,url:string|undefined;
  void readArtwork().then(cover=>{
   if(active){url=URL.createObjectURL(cover);setHeldCover({read:readArtwork,url});}
  }).catch(()=>{/* A missing cover does not interrupt the Original's audio. */});
  return()=>{active=false;if(url)URL.revokeObjectURL(url);};
 },[readArtwork]);
 const audioArtwork=retainedCover??(heldCover?.read===readArtwork?heldCover?.url:undefined)??safeArtwork;
 const publicAudioFile={filename:title};
 const audio=useProofAudio({file:showAudio?publicAudioFile:file?.kind==='audio'?file:undefined,url:showAudio?audioStream!.url:file?.kind==='audio'?url:'',positions});
 const readingFile=useMemo<MediaFile|null>(()=>readingOpen&&displayReading?{kind:'text',filename:displayReading.title.replace(/[\x00-\x1f\x7f/\\]/g,'-').slice(0,160)+'.txt',mimeType:'text/plain',bytes:new TextEncoder().encode(displayReading.text),payloadDigest:displayReading.sha256,text:displayReading.text}:null,[displayReading,readingOpen]);
 useEffect(()=>{epoch.current++;pending.current?.abort();setOpened(retainedPublicMedia(source));setBusy(false);setError('');setIndex(0);setExpanded(false);setReading(source.kind==='public'&&source.postUrl?retainedPublicReading(source.postUrl,source.digest):null);setReadingOpen(false);setReadingBusy(false);setChapter(0);positions.current={};return()=>{epoch.current++;pending.current?.abort();readingEpoch.current++;readingRequest.current?.controller.abort();readingRequest.current=null;};},[key]);
 useEffect(()=>{if(!file){setUrl(null);return;}const value=URL.createObjectURL(new Blob([new Uint8Array(file.bytes)],{type:file.kind==='file'?'application/octet-stream':file.kind==='text'?'text/plain':file.mimeType}));setUrl({file,url:value});return()=>URL.revokeObjectURL(value);},[file]);
 useEffect(()=>{if(!readingFile){setReadingUrl('');return;}const value=URL.createObjectURL(new Blob([new Uint8Array(readingFile.bytes)],{type:'text/plain'}));setReadingUrl(value);return()=>URL.revokeObjectURL(value);},[readingFile]);
 async function open(){if(busy)return;const controller=new AbortController(),revision=++epoch.current;pending.current=controller;setBusy(true);setError('');try{const result=await openProofMedia(source,controller.signal);if(revision===epoch.current&&!controller.signal.aborted){setOpened(result);return result;}}catch(cause){if(revision===epoch.current&&!controller.signal.aborted)setError(cause instanceof Error?cause.message:'The original could not be opened.');}finally{if(revision===epoch.current){setBusy(false);pending.current=null;}}}
 useEffect(()=>{setMediaRequested(false);setFailedDocument(null);},[key]);
 useEffect(()=>{if(active&&autoOpen&&!opened&&!carriedCover&&!publicPreviewUrl&&!resolvingImage&&!audioStream&&!videoStream&&!documentStream)void open();},[key,active,autoOpen,carriedCover,publicPreviewUrl,resolvingImage,audioStream?.url,videoStream?.url,documentStream]);
 function prepareReading():Promise<ProofReading|undefined>{
  if(displayReading)return Promise.resolve(displayReading);if(readingRequest.current)return readingRequest.current.promise;
  const controller=new AbortController(),revision=readingEpoch.current;
  const promise=(async()=>{const readText=opened?.readText??(online&&source.kind==='public'&&source.postUrl&&!safeImportedSourceUrl(source.url,'artifact')&&(autoOpen||publicPreviewUrl||audioStream)?((signal?:AbortSignal)=>readPublicProofReading(source.postUrl!,source.digest,signal)):(await open())?.readText);if(!readText)return;const result=await readText(controller.signal);if(revision===readingEpoch.current&&!controller.signal.aborted)setReading(result);return controller.signal.aborted?undefined:result;})().finally(()=>{if(readingRequest.current?.controller===controller)readingRequest.current=null;});
  readingRequest.current={controller,promise};return promise;
 }
 // A carried cover can stay visible while independent text prepares. Imported
 // text that needs the enclosing artifact opens through the visitor's action.
 useEffect(()=>{if(autoOpen&&!documentStream&&source.kind==='public'&&source.hasLongForm&&source.postUrl&&(!standaloneImageCover||!safeImportedSourceUrl(source.url,'artifact')))void prepareReading().catch(()=>{});},[key,autoOpen,standaloneImageCover,documentStream]);
 async function read(opener?:HTMLElement){if(readingBusy)return;if(opener)readingOpener.current=opener;if(displayReading){setExpanded(false);setReadingOpen(true);return;}const revision=readingEpoch.current;setReadingBusy(true);setError('');try{const result=await prepareReading();if(revision===readingEpoch.current&&result){setExpanded(false);setReadingOpen(true);}}catch(cause){if(revision===readingEpoch.current)setError(cause instanceof Error?cause.message:'The carried text could not be opened.');}finally{if(revision===readingEpoch.current)setReadingBusy(false);}}
 const tilt=(event:PointerEvent<HTMLDivElement>)=>{if(event.pointerType!=='mouse'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const rect=event.currentTarget.getBoundingClientRect(),x=(event.clientX-rect.left)/rect.width,y=(event.clientY-rect.top)/rect.height;event.currentTarget.style.setProperty('--object-x',`${(x-.5)*4}deg`);event.currentTarget.style.setProperty('--object-y',`${(.5-y)*4}deg`);};
 const reset=(element:HTMLElement)=>{element.style.setProperty('--object-x','0deg');element.style.setProperty('--object-y','0deg');};
 const canvas=(full:boolean)=>file&&url?file.kind==='audio'?<ProofAudioPlayer title={title} file={file} url={url} artworkUrl={audioArtwork===failedArtwork?null:audioArtwork??artworkUrl??null} prioritizeArtwork={autoOpen} onArtworkError={()=>setFailedArtwork(audioArtwork??artworkUrl??null)} playback={audio}/>:file.kind==='book'?<Suspense fallback={<div className="proof-book-preparing" role="status"><InlineOpening label="Preparing book"/></div>}><ProofBookReader file={file} title={file.book?.title} expanded={full} onExpand={()=>setExpanded(true)}/></Suspense>:<MediaCanvas file={file} url={url} expanded={full} position={positions} onPosition={(key,time)=>{positions.current[key]=time;}} chapter={chapter} setChapter={setChapter} font={font} setFont={setFont} onExpand={()=>setExpanded(true)} artworkUrl={artwork} allowDownload={allowMediaDownload}/>:null;
 const streamedAudio=showAudio?<ProofAudioPlayer title={title} file={publicAudioFile} url={audioStream!.url} artworkUrl={artwork===undefined?artworkUrl??null:artwork} prioritizeArtwork={autoOpen} onArtworkError={()=>setFailedArtwork(safeArtwork??null)} playback={audio} label="Public audio"/>:null;
 const tabs=files&&files.length>1?<nav className="proof-media-files" aria-label="Carried media">{files.map((item,i)=>{const Icon=kinds[item.kind].icon;return <button key={i} aria-pressed={index===i} onClick={()=>{setIndex(i);setChapter(0);}} title={item.filename}><Icon size={14}/><span>{item.filename}</span></button>;})}</nav>:null;
 return <section ref={root} className="proof-media" aria-label="Object media">{audio.element}<div className="proof-media-topline"><span>{showDocument?'Document':showVideo?'Video':showAudio?'Audio':file?kinds[file.kind].label:publicImage?'Image':'Original media'}</span><div className="proof-media-status">{!showVideo&&!showAudio&&!showDocument&&opened?<span className="proof-media-verified"><ShieldCheck size={13}/>Original verified</span>:<span>{showDocument?'Public document':showVideo||showAudio?'Public playback':publicImage?'Public image':'Carried by the proof'}</span>}{(!!displayReading||!!opened?.readText||source.kind==='public'&&source.hasLongForm&&source.postUrl)&&<button className="proof-reading-launch" aria-label="Read full text" title="Read full text" disabled={readingBusy} onClick={event=>void read(event.currentTarget)}>{readingBusy?<InlineOpening compact label="Preparing original"/>:<BookOpen size={14} strokeWidth={1.5}/>}</button>}</div></div>
  <div className={`proof-object-stage ${!showAudio&&(!file||file.kind==='image')?'has-depth':''}`} onPointerMove={tilt} onPointerLeave={event=>reset(event.currentTarget)}><div className="proof-object-face">{showDocument&&!expanded?<Suspense fallback={<div className="proof-book-preparing"><InlineOpening label="Preparing document"/></div>}><ProofPdfReader url={documentStream!} title={title} onExpand={()=>setExpanded(true)} onUnavailable={()=>setFailedDocument(documentCandidate)}/></Suspense>:showDocument?<div className="proof-book-preparing">Document open</div>:showVideo?<ProofStreamingVideo key={videoStream!.url} itemId={publicVideo?.itemId} digest={source.digest} url={videoStream!.url} title={title} poster={artwork} playOnOpen={playVideoOnOpen||mediaRequested}/>:showAudio&&!expanded?streamedAudio:showAudio?<div className="proof-book-preparing">Audio open</div>:publicImage?<ProofImageCanvas url={publicImage} label={title} resolved expanded={false} prioritize={autoOpen} onExpand={()=>setExpanded(true)}/>:file&&url&&!expanded?canvas(false):<button className={`proof-object-cover ${artwork?'has-artwork':''}`} data-asset-swipe="" aria-label={carriedCover?'Open full image':undefined} onClick={()=>carriedCover?setExpanded(true):audioStream||videoStream||documentStream?setMediaRequested(true):opened?setExpanded(true):void open()} disabled={busy}>{artwork?<span className="proof-object-artwork"><img ref={holdImageCover?attachArtwork:undefined} src={artwork} alt={`${title} artwork`} loading="eager" fetchPriority={autoOpen?'high':'auto'} decoding="async" referrerPolicy="no-referrer" crossOrigin={artwork.includes('/api/proof-material/packages/')?'anonymous':undefined} draggable={false} onError={()=>setFailedArtwork(safeArtwork??null)}/></span>:<span className="proof-object-emboss" aria-hidden="true"><FileText size={42} strokeWidth={.8}/></span>}<strong>{title}</strong><span className="proof-object-coordinate">{source.digest.slice(0,12)} · {source.digest.slice(-8)}</span><span className="proof-object-open">{busy?<InlineOpening compact label="Preparing original"/>:carriedCover?<Maximize2 size={14}/>:<Play size={14}/>} {carriedCover?'View full size':opened?'Open media':'Experience the original'}<ArrowUpRight size={14}/></span></button>}</div></div>
  {showAudio&&<div className="proof-media-controls"><span>{title}<small>Public audio</small></span><div><button aria-label="Open full media view" title="Open full view" onClick={()=>setExpanded(true)}><Maximize2 size={16}/></button></div></div>}
  {file&&url&&<><div className="proof-media-controls"><span title={file.filename}>{file.filename}<small>{size(file.bytes.length)} · {kinds[file.kind].label}</small></span><div>{allowMediaDownload&&<a href={url} download={file.filename} aria-label="Save media" title="Save media"><Download size={16}/></a>}<button aria-label={file.kind==='book'?'Read book':file.kind==='text'?'Read full text':'Open full media view'} title={file.kind==='book'?'Read book':file.kind==='text'?'Read full text':'Open full view'} onClick={()=>setExpanded(true)}>{file.kind==='text'||file.kind==='book'?<BookOpen size={16}/>:<Maximize2 size={16}/>}</button></div></div>{!expanded&&tabs}<details className="proof-media-binding"><summary><Check size={12}/>Media &amp; proof</summary><dl><div><dt>Original artifact</dt><dd>{opened!.artifactDigest}</dd></div>{opened!.linkedArtifactDigest&&<div><dt>Linked original</dt><dd>{opened!.linkedArtifactDigest}</dd></div>}<div><dt>Payload SHA-256</dt><dd>{file.payloadDigest}</dd></div>{file.memberPath&&<div><dt>Book member</dt><dd>{file.memberPath}</dd></div>}<div><dt>Media type</dt><dd>{file.mimeType}</dd></div></dl><p>The media was opened from its verified original. Ownership and financial rights follow their separate proofs.</p></details></>}
  {file?.details&&Object.keys(file.details).length>0&&<details className="proof-media-binding"><summary>Moment details</summary><dl>{Object.entries(file.details).filter(([,value])=>value!=='').map(([key,value])=><div key={key}><dt>{['isbn','isrc'].includes(key)?key.toUpperCase():key.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,letter=>letter.toUpperCase())}</dt><dd>{typeof value==='boolean'?value?'Yes':'No':value}</dd></div>)}</dl></details>}
  {error&&<div className="proof-media-error" role="status"><p>{error}</p><button onClick={()=>void((opened||publicPreviewUrl||audioStream)&&source.kind==='public'&&source.hasLongForm?read():open())}>Try again<ArrowUpRight size={13}/></button></div>}
  {displayReading&&<ReadFullText title={displayReading.title} text={displayReading.text} onRead={opener=>void read(opener)}/>}
  {expanded&&showAudio&&<ExpandedMedia title={title} label="Public playback" onClose={()=>setExpanded(false)}><div className="proof-media-expanded-body">{streamedAudio}</div><footer><span>Public audio</span></footer></ExpandedMedia>}
  {expanded&&showDocument&&<ExpandedMedia title={title} label="Document" onClose={()=>setExpanded(false)}><div className="proof-media-expanded-body"><Suspense fallback={<div className="proof-book-preparing"><InlineOpening label="Preparing document"/></div>}><ProofPdfReader url={documentStream!} title={title}/></Suspense></div><footer><span>Public document</span></footer></ExpandedMedia>}
  {expanded&&expandedImage&&(imageObject?<ImageObjectDialog key={imageProof?.id??source.digest} {...imageObject} title={title} url={expandedImage} label={carriedCover?'Public artwork':'Public image'} resolved onClose={()=>setExpanded(false)}/>:<ExpandedMedia title={title} label={carriedCover?'Public artwork':'Public image'} onClose={()=>setExpanded(false)}><div className="proof-media-expanded-body"><ProofImageCanvas url={expandedImage} label={title} resolved expanded onExpand={()=>{}}/></div><footer><span>{carriedCover?'Public artwork':'Public image'}</span></footer></ExpandedMedia>)}
  {expanded&&file?.kind==='image'&&url&&imageObject&&<ImageObjectDialog key={(imageProof?.id??source.digest)+':'+url} {...imageObject} title={title} url={url} resolved onClose={()=>setExpanded(false)}>{tabs}<footer><span><ShieldCheck size={13}/>Original media</span>{allowMediaDownload&&<a href={url} download={file.filename}>Save media<Download size={14}/></a>}</footer></ImageObjectDialog>}
  {expanded&&file&&!(file.kind==='image'&&url&&imageObject)&&<ExpandedMedia title={title} label={file.kind==='book'?'EPUB reader':'Original media'} onClose={()=>setExpanded(false)}><div className="proof-media-expanded-body">{canvas(true)}</div>{tabs}<footer><span><ShieldCheck size={13}/>Original media · {kinds[file.kind].label}</span>{allowMediaDownload&&<a href={url} download={file.filename}>Save media<Download size={14}/></a>}</footer></ExpandedMedia>}
  {readingOpen&&displayReading&&readingFile&&<ExpandedMedia title={displayReading.title} label="Carried text" opener={readingOpener.current} onClose={()=>setReadingOpen(false)}><div className="proof-media-expanded-body"><MediaCanvas file={readingFile} url={readingUrl} expanded position={positions} onPosition={()=>{}} chapter={0} setChapter={()=>{}} font={font} setFont={setFont} onExpand={()=>{}}/></div><footer><span>{reading&&<ShieldCheck size={13}/ >}{reading?'Verified carried text':'Public carried text'}</span>{readingUrl&&<a href={readingUrl} download={readingFile.filename}>Save text<Download size={14}/></a>}</footer></ExpandedMedia>}
 </section>;
}

/** Public image presentation reuses the media viewer; no original verification is implied. */
export function PublicImageDialog({title,url,item,onClose}:{title:string;url:string;item?:PublicMarketItem;onClose():void}){
 return item?<ImageObjectDialog key={item.id} item={item} title={title} url={url} label="Public image" onClose={onClose}/>:<ExpandedMedia title={title} label="Public image" onClose={onClose}><div className="proof-media-expanded-body"><ProofImageCanvas url={url} label={title} expanded onExpand={()=>{}}/></div></ExpandedMedia>;
}
