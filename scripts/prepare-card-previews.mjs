// Explicit publication preparation. The normal build and the browser never
// fetch sources to generate this set. Only current public display roles qualify.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
import {renderCard} from '../server/render-card.ts';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const output='public/card-previews',index='src/features/media/card-previews.generated.json';
async function download(url,pdf){
 const response=await fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(30000)});
 const mime=response.headers.get('content-type')?.split(';')[0];
 if(response.status!==200||!(pdf?mime==='application/pdf':/^image\/(png|jpeg|avif|webp)$/.test(mime)))throw Error('Public preview unavailable');
 const chunks=[];let size=0;
 for await(const chunk of response.body){
  size+=chunk.length;if(size>32*1024*1024)throw Error('Public preview too large');
  chunks.push(chunk);
 }
 return Buffer.concat(chunks);
}

export async function prepareCardPreviews(read=download){
 const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]}});
 try{
  const {parsePublicMarket,safeReceizArtworkUrl,publicAssetImagePreviewUrl}=await server.ssrLoadModule('/src/receiz/public-market.ts');
  const {publicDocumentReaderUrl}=await server.ssrLoadModule('/src/receiz/public-document.ts');
  const {displayAsset}=await server.ssrLoadModule('/src/receiz/market-categories.ts');
  const {orderDiscoveryItems}=await server.ssrLoadModule('/src/public-discover/discovery-index.ts');
  const input=JSON.parse(await readFile('public/receiz-public-market.json','utf8'));
  const items=parsePublicMarket(input,input.snapshot).items,entries={};
  const first=new Set(orderDiscoveryItems(items).slice(0,12).map(item=>item.id));
  await mkdir(output,{recursive:true});
  let total=0,original=0;
  for(const item of items){
   const document=item.mediaKind==='pdf',digest=item.originalDigest;
   if(!digest||!displayAsset(item)||!document&&(!first.has(item.id)||!['audio','epub','image'].includes(item.mediaKind)))continue;
   // A document can carry separate artwork. Keep that choice for Market
   // while readers that show page one use the public document role.
   for(const pdf of document?[true,false]:[false]){
    const key=document&&!pdf?digest+'-art':digest;
    const source=pdf?item.documentUrl:item.mediaKind==='image'?publicAssetImagePreviewUrl(item):safeReceizArtworkUrl(item.artworkUrl);
    if(!source||!pdf&&new URL(source).pathname==='/api/receiz/download')continue;
    const route=pdf?publicDocumentReaderUrl(source,item.assetId):null;
    if(pdf&&!route)continue;
    const bytes=await read(pdf?'https://bankeiz.com'+route:source,pdf,key);
    if(!bytes)throw Error('Missing public preview bytes');
    const length=bytes.length,result=await renderCard(bytes,pdf);
    if(!result)continue;
    const file=hash(result);
    entries[key]={id:item.id,asset:item.assetId,kind:item.mediaKind,source,file};
    await writeFile(output+'/'+file+'.webp',result);total+=result.length;original+=length;
    console.log(item.mediaKind,length,result.length);
   }
  }
  await writeFile(index,JSON.stringify(entries,null,2)+'\n');
  console.log({entries:Object.keys(entries).length,total,original});
 }finally{await server.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await prepareCardPreviews();
