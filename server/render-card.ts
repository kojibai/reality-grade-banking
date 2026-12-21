import {resolve} from 'node:path';
import sharp from 'sharp';
async function cover(bytes:Buffer){
 const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
 const task=getDocument({data:new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.length),enableXfa:false,useSystemFonts:false,maxImageSize:32_000_000,
  cMapUrl:resolve('public/pdf-runtime/cmaps')+'/',cMapPacked:true,standardFontDataUrl:resolve('public/pdf-runtime/standard_fonts')+'/',wasmUrl:resolve('public/pdf-runtime/wasm')+'/'});
 try{
  const pdf=await task.promise,page=await pdf.getPage(1),base=page.getViewport({scale:1});
  const viewport=page.getViewport({scale:Math.min(768/base.width,1024/base.height)});
  // pdf.js types the Node factory as object. The Node canvas adds toBuffer.
  const factory=pdf.canvasFactory as {create(width:number,height:number):{canvas:HTMLCanvasElement&{toBuffer(type:'image/png'):Buffer};context:CanvasRenderingContext2D}};
  const {canvas,context}=factory.create(Math.ceil(viewport.width),Math.ceil(viewport.height));
  await page.render({canvas,canvasContext:context,viewport}).promise;
  return canvas.toBuffer('image/png');
 }finally{await task.destroy();}
}

export async function renderCard(bytes:Buffer,pdf:boolean){
 const image=sharp(pdf?await cover(bytes):bytes,{limitInputPixels:32_000_000});
 if(!pdf){
  const info=await image.metadata();
  if((info.pages??1)>1||!['jpeg','png','webp','heif'].includes(info.format))return null;
 }
 const result=await image.rotate().resize(768,1024,{fit:'inside',withoutEnlargement:true}).webp({quality:86}).toBuffer();
 return !pdf&&result.length>=bytes.length?null:result;
}
