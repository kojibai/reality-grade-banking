// Regenerate the downloadable shoot guide from the same rendered brief as /creators/.
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import {creatorPage} from './film-routes.mjs';

const {content}=await creatorPage();
const body=content.slice(content.indexOf('<section class="shell studio"'),content.indexOf('<section class="shell faq"'));
const font=async weight=>'data:font/ttf;base64,'+(await readFile('scripts/social/fonts/Inter-'+weight+'.ttf')).toString('base64');
const browser=await chromium.launch({executablePath:process.env.BANK_BROWSER_EXECUTABLE});
try{
 const page=await browser.newPage();
 await page.route('**/*',route=>{
  const path=new URL(route.request().url()).pathname;
  if(/^\/films\/bankeiz-[a-z-]+\.webp$/.test(path)||path==='/icon.svg')return route.fulfill({path:'public'+path});
  return route.abort();
 });
 await page.setContent(`<!doctype html><html lang="en"><head><base href="https://bankeiz.com/"><title>Bankeiz Creator Circle · Creator kit</title>
 <style>
 @page{size:8.5in 11in;margin:0}
 @font-face{font-family:Inter;src:url(${await font('Regular')})}
 @font-face{font-family:Inter;font-weight:600;src:url(${await font('SemiBold')})}
 *{box-sizing:border-box;-webkit-print-color-adjust:exact}
 body{margin:0;font:18px/1.48 Inter;color:#172b45}
 section{position:relative;width:816px;height:1056px;padding:46px 62px 78px;background:#fcfbf8;break-after:page}
 section:last-child{break-after:auto}
 header,footer,.studio-film{display:flex;align-items:center;gap:14px}
 header,footer{font-size:14px;font-weight:600;letter-spacing:-.02em}
 header{margin-bottom:42px;border-bottom:1px solid #a9bacc;padding-bottom:18px}
 header span,footer span{margin-left:auto;font-variant-numeric:tabular-nums}
 footer{position:absolute;left:62px;right:62px;bottom:32px;padding-top:14px;border-top:1px solid #a9bacc}
 a{color:#244dcb;text-decoration:none}
 .label{font-size:14px;letter-spacing:.11em;color:#244dcb;font-weight:600;text-transform:uppercase}
 h1,h2,h3{font-weight:600;letter-spacing:-.05em;line-height:1.06;margin:16px 0 26px;font-size:46px}
 h1{font-size:73px;margin:26px 0}
 h2{font-size:50px}
 p{margin:16px 0}
 .cover{background:#102039;color:white}
 .cover header{margin-bottom:24px}
 .cover em{font-family:Georgia,serif;font-weight:400;color:#b4c5ff}
 .cover main>img{width:100%;height:288px;object-fit:cover;display:block;border-radius:22px}
 .cover p{color:#e4ebfa;font-size:20px;letter-spacing:-.015em}
 .cover a{color:#c4d2ff}
 .cover .label{display:none}
 .deck{color:#526079;font-size:17px;margin-top:10px}
 .notes h3{font-size:28px;margin:28px 0 14px}
 .notes p{font-size:17px;margin:13px 0}
 .notes .tip{background:#e9effb;padding:22px 26px;border-radius:16px;margin:22px 0 26px}
 .notes .tip h3{margin:0}
 .notes .tip p{margin-bottom:0}
 strong{font-weight:600}
 ol{padding:0;margin:26px 0 28px;list-style:none;counter-reset:shot}
 li{border-top:1px solid #d0dae6;padding:13px 0;display:flex;gap:20px;align-items:baseline;counter-increment:shot}
 li:before{content:counter(shot,decimal-leading-zero);font-size:14px;color:#244dcb;font-weight:600}
 .post{background:#e9effb;border-radius:20px;padding:24px 30px}
 blockquote{margin:12px 0 0;white-space:pre-line;font-size:18px}
 .minor{font-size:16px;color:#465e78;border-top:1px solid #b8c8e6;padding-top:14px;margin:18px 0 0}
 .studio-film{font-size:15px;color:#526079;margin:28px 0 0}
 .studio-film img{border-radius:8px}
 .studio-film strong{display:block;color:#244dcb;font-size:17px}
 </style></head><body>${body}</body></html>`);
 await page.evaluate(async()=>{
  const node=selector=>document.querySelector(selector);
  const notes=Array.from(document.querySelectorAll('.studio-guide details'),detail=>'<h3>'+detail.querySelector('summary').innerHTML+'</h3>'+Array.from(detail.querySelectorAll('p'),p=>p.outerHTML).join(''));
  const cover=node('.studio-intro');cover.querySelector('.studio-links').remove();
  const assignment=node('.studio-invite');
  const intro=cover.firstElementChild.innerHTML.replace(/h2>/g,'h1>');
  const art=assignment.querySelector('img');art.removeAttribute('loading');
  const pages=[
   ['cover','Creator kit',art.outerHTML+intro],
   ['notes','Creative brief','<div class="label">Start here</div><h2>Your first assignment</h2><div class="tip">'+assignment.querySelector('h3').outerHTML+assignment.querySelector('p').outerHTML+'</div>'+notes[0]+'<p><a href="/#account/profile/creators">Open Creator Circle and create an asset ↗</a></p>'],
   ...Array.from(document.querySelectorAll('.circle-brief'),brief=>{
    const film=brief.querySelector('.studio-film');film.querySelector('img').removeAttribute('loading');
    film.remove();brief.querySelector('.post-actions').remove();
    return ['campaign',brief.getAttribute('aria-label'),brief.innerHTML+film.outerHTML];
   }),
   ['notes','Posting guide','<div class="label">Publishing</div><h2>Make the invitation clear.</h2>'+notes[1]+notes[3]],
   ['notes','Launch plan','<div class="label">Your next seven days</div><h2>Bring your audience in.</h2>'+notes[2]+'<div class="tip"><strong>Ready for the next one?</strong><p><a href="/creators/#studio">Explore the six scripts ↗</a> &nbsp; &nbsp; <a href="/#account/profile/creators">Refresh activity ↗</a></p></div>']
  ];
  document.body.innerHTML=pages.map(([style,title,body],i)=>`<section class="${style}"><header><img alt="" width="32" height="32" src="/icon.svg">Bankeiz Creator Circle<span>${title}</span></header><main>${body}</main><footer><a href="/creators/#studio">bankeiz.com/creators</a><span>${String(i+1).padStart(2,'0')} / ${pages.length}</span></footer></section>`).join('');
  await Promise.all([...document.images].map(image=>image.decode()));
  await document.fonts.ready;
  for(const section of document.querySelectorAll('section')){
   const gap=section.querySelector('footer').getBoundingClientRect().top-section.querySelector('main').getBoundingClientRect().bottom;
   if(gap<12)throw Error('Check layout at '+section.querySelector('header span').textContent+' ('+gap+'px)');
  }
 });
 await page.pdf({path:'public/creator-circle/creator-kit.pdf',preferCSSPageSize:true,printBackground:true,tagged:true});
}finally{await browser.close()}
