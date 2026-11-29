/** Use a selected file or the image the current view has already loaded. */
export async function prepareProfileImage(source:File|HTMLImageElement,kind:'avatar'|'banner'|'logo',maximumSourceBytes=14*1024*1024):Promise<File>{
 let localUrl:string|undefined;
 let image:HTMLImageElement;
 if('naturalWidth' in source){
  image=source;
  if(!image.getAttribute('src'))throw Error('This image is unavailable.');
 }else{
  if(!Number.isSafeInteger(maximumSourceBytes)||maximumSourceBytes<1||maximumSourceBytes>16*1024*1024)throw Error('IMAGE_SOURCE_CAPACITY_INVALID');
  if(!source.type.startsWith('image/')||source.size<=0||source.size>maximumSourceBytes)throw Error(`Choose an image smaller than ${maximumSourceBytes/(1024*1024)} MB.`);
  localUrl=URL.createObjectURL(source);
  image=new Image();image.decoding='async';image.src=localUrl;
 }
 try{
  await image.decode();if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>80_000_000)throw Error('Choose a smaller image.');
  const max=kind==='logo'?96:kind==='avatar'?1024:2048,scale=Math.min(1,max/image.naturalWidth,max/image.naturalHeight),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));const context=canvas.getContext('2d');if(!context)throw Error('This image could not be prepared.');context.drawImage(image,0,0,canvas.width,canvas.height);
  for(const quality of [.9,.8,.68]){const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',quality));if(blob&&blob.size<=(kind==='logo'?48_000:3_500_000))return new File([blob],'profile.'+(blob.type==='image/webp'?'webp':'png'),{type:blob.type});}
  throw Error('Choose a smaller image.');
 }finally{if(localUrl){URL.revokeObjectURL(localUrl);image.src='';}}
}
