import {PDFDocument} from 'pdf-lib';
import {acquirePdf} from './pdf-reader';
import {readComposerCapacity,type ComposerAssetDraft} from '../../native/receiz/app/lib/profile/composerPreparation';
import {PDF_READING_COPY} from './public-document';

/** Render visible pages only. The protected file, embedded proof, attachments,
 * forms and metadata never enter the public download or attachment list. */
export async function preparePdfReadingCopy(input:File,assertCurrent:()=>void,needsCover:boolean):Promise<ComposerAssetDraft['files']>{
 const url=URL.createObjectURL(input);
 try{
  const held=acquirePdf(url);
  try{
   const source=await held.promise;
   assertCurrent();
   const copy=await PDFDocument.create(),canvas=document.createElement('canvas');
   const context=canvas.getContext('2d',{alpha:false});
   if(!context||!source.numPages)throw Error('Unable to render the PDF for reading.');
   const limit=readComposerCapacity().maxAttachmentBytes;
   const files:ComposerAssetDraft['files'][number][]=[];
   let size=0;
   for(let number=1;number<=source.numPages;number++){
    assertCurrent();
    const page=await source.getPage(number);
    try{
     assertCurrent();
     const base=page.getViewport({scale:1});
     const viewport=page.getViewport({scale:Math.min(2.5,1800/Math.max(base.width,base.height))});
     canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
     await page.render({canvas,canvasContext:context,viewport}).promise;
     assertCurrent();
     const image=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Unable to prepare a PDF page.')),'image/jpeg',.88));
     size+=image.size;
     if(size>limit)throw Error('The reading copy exceeds the public attachment limit. Reduce the PDF size or require purchase to open.');
     if(number===1&&needsCover){
      // Reuse the already rendered first page, never reopen the PDF for artwork.
      const thumb=document.createElement('canvas'),ratio=Math.min(1,768/Math.max(canvas.width,canvas.height));
      thumb.width=Math.max(1,Math.round(canvas.width*ratio));thumb.height=Math.max(1,Math.round(canvas.height*ratio));
      const draw=thumb.getContext('2d');if(!draw)throw Error('Unable to prepare a PDF cover.');
      draw.drawImage(canvas,0,0,thumb.width,thumb.height);
      const cover=await new Promise<Blob>((resolve,reject)=>thumb.toBlob(blob=>blob?resolve(blob):reject(Error('Unable to prepare a PDF cover.')),'image/jpeg',.86));
      files.push({id:'collection-reading-cover',role:'cover',file:new File([cover],'First page.jpg',{type:cover.type})});
     }
     const jpeg=await copy.embedJpg(await image.arrayBuffer());
     copy.addPage([base.width,base.height]).drawImage(jpeg,{width:base.width,height:base.height});
     await jpeg.embed();
    }finally{page.cleanup();}
   }
   canvas.width=canvas.height=0;
   const bytes=await copy.save();assertCurrent();
   if(bytes.length>limit)throw Error('The reading copy exceeds the public attachment limit. Reduce the PDF size or require purchase to open.');
   files.push({id:PDF_READING_COPY,role:'attachment',attachmentRole:'appendix',file:new File([new Uint8Array(bytes)],'Reading copy.pdf',{type:'application/pdf'})});
   return files;
  }finally{held.release();}
 }finally{URL.revokeObjectURL(url);}
}
