// Render locally with the checked-in Bankeiz films, Inter and ffmpeg.
// The score is synthesized. This generator is never loaded by the site.
import {Resvg} from '@resvg/resvg-js';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {readFile,writeFile,mkdtemp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const folder=join(process.env.CREATOR_AUDIO,'creator-circle/');
await mkdir(folder,{recursive:true});
const work=await mkdtemp(join(tmpdir(),'creator-film-'));
const fps=24,span=4,rate=44100;
const scenes=[
 ['earn-from-originals',1,'The work','starts here.','A photo. A song. A design.','Start with something you made.'],
 ['create-an-original',5,'Seal the','Original.','A qualifying work starts accruing','value from its sealed origin.'],
 ['sign-and-inspect-an-original',8,'Sign that','exact work.','Public proof, current ownership and','its own PBI signature unlock use.'],
 ['payment-record',5,'Follow the','money.','Check available funds in Wallet.','Open a payment to see its proof.'],
 ['public-profile',2,'Share your','profile.','Sell your work. Take bookings.','Invite someone to use Bankeiz.'],
 ['get-paid',1,'An intro','earns, too.','They use your invite and pay for','an eligible Receiz plan.'],
 [null,0,'$37.25','pending.','One $149 Business plan at 25%.','Example only. Receiz holds 45 days.'],
 [null,0,'Creator','Circle.','Join free. Get your link.','bankeiz.com/creator-circle/']
];
const duration=scenes.length*span;
const voice=join(process.env.CREATOR_AUDIO,'creator-voice.wav');
const narration=(await readFile('scripts/creator-narration.txt','utf8')).trim().split('\n');
if(narration.length!==scenes.length)throw Error('Creator film needs one narrated line per scene.');
const font={fontFiles:['scripts/social/fonts/Inter-Regular.ttf','scripts/social/fonts/Inter-SemiBold.ttf'],loadSystemFonts:false};
const pulse=2*Math.PI,pcm=Buffer.alloc(duration*rate*2);
let seed=23;
function tone(t,frequency,sec,amp,kind=0){
 for(let i=0;i<Math.floor(sec*rate);i++){
  const k=Math.round(rate*t)+i;if(k>=duration*rate)break;
  const s=i/rate,fraction=s/sec;
  const wave=kind===2?(seed=seed*16807%2147483647)/1073741824-1:
    Math.sin(pulse*frequency*s+(kind===1?5*(1-Math.exp(-60*s)):.28*Math.sin(pulse*frequency*2*s)));
  const level=amp*wave*Math.min(1,s/(kind?.002:.024))*Math.exp(-4*fraction)*(1-fraction)*Math.min(1,(duration-k/rate)*2);
  pcm.writeInt16LE(Math.max(-32767,Math.min(32767,Math.round(pcm.readInt16LE(k*2)+level*31000))),k*2);
 }
}
for(let bar=0;bar<duration/2;bar++){
 const chord=[[146.83,220,293.66,349.23,440],[116.54,174.61,233.08,293.66,440],[130.81,196,261.63,329.63,392],[110,164.81,220,261.63,392]][bar%4];
 const at=bar*2;
 for(const hz of chord)tone(at,hz,2.9,.102);
 for(let n=0;n<8;n++){
  if(n%2===0||n===5)tone(at+n/4,chord[[3,4,2,1,4,3,2,1][n]]*2,.78,.085);
  if(bar&&bar!==12)tone(at+n/4+.009,0,.079,n%2?.067:.025,2);
 }
 for(const offset of [0,.75,1.5])tone(at+offset,chord[0]/2,.66,.23);
 if(bar>0&&bar!==12)for(const offset of [0,1,1.75])tone(at+offset,54,.29,.32,1);
 for(const offset of [.5,1.5])tone(at+offset,0,.154,.096,2);
}
await writeFile(join(work,'audio'),pcm);
const sources=[],filters=[];
for(const [i,[name,at]] of scenes.entries()){
 if(name){
  sources.push('-ss',String(at),'-t','4','-i','public/films/bankeiz-'+name+'.mp4');
  const full=i===0||i===5;
  filters.push('['+(i+1)+':v]fps=24,'+(full?'scale=1280:720,crop=720:720:210:0,pad=720:1280:0:340:0x09132c':'scale=720:406,pad=720:1280:0:482:0x09132c')+',setsar=1,format=yuv420p,setpts=PTS-STARTPTS[v'+i+']');
 }else filters.push('color=0x09132c:720x1280:r=24:d=4[v'+i+']');
}
filters.push(scenes.map((_,i)=>'[v'+i+']').join('')+'concat=n='+scenes.length+':v=1:a=0[cut]','[cut][0:v]overlay=shortest=1:format=auto,format=yuv420p[v]');
const score=7;
filters.push('['+score+':a]volume=0.29[music]','['+(score+1)+':a]aresample=44100,highpass=f=65,volume=1.32[voice]','[music][voice]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.92:level=false:latency=1[sound]');
const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba','-s','720x1280','-r',String(fps),'-i','pipe:0',...sources,'-f','s16le','-ar',String(rate),'-ac','1','-i',join(work,'audio'),'-i',voice,'-filter_complex',filters.join(';'),'-map','[v]','-map','[sound]','-c:v','libx264','-threads','4','-preset','fast','-r','24','-level:v','3.1','-crf','19','-c:a','aac','-b:a','128k','-movflags','+faststart',folder+'intro.mp4'],{stdio:['pipe','inherit','inherit']});
const done=once(ff,'exit');
const time=t=>'00:00:'+String(t).padStart(2,'0')+'.000';
let cues='WEBVTT\n';
for(let index=0;index<scenes.length;index++){
 const [file,,a,b,c,d]=scenes[index],large=index===0||index===5;
 cues+='\n'+time(index*span)+' --> '+time((index+1)*span)+'\n'+narration[index]+'\n';
 const accent=index===6?'#d6ff62':'#acbcff';
 for(let frame=0;frame<span*fps;frame++){
  const t=frame/fps,start=Math.pow(1-Math.min(t/.42,1),4),next=Math.pow(1-Math.min(Math.max(0,t-.085)/.46,1),4);
  const text=(x,y,size,str,color='#fff',weight=600)=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" font-family="Inter" font-size="'+size+'" font-weight="'+weight+'" letter-spacing="'+(-size*(size>70?.065:.02))+'">'+str+'</text>';
  const art=Array.from({length:34},(_,i)=>'<ellipse rx="'+(99+i*3)+'" ry="'+(210+i*1.1)+'" stroke="'+accent+'" opacity=".88" stroke-width="2" fill="none" transform="rotate('+(i*3+frame*.63)+')"/>').join('');
  const svg='<svg width="720" height="1280" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="#09132c"/><stop offset="30%" stop-color="#09132c"/><stop offset="50%" stop-color="#09132c" stop-opacity=".02"/><stop offset="63%" stop-color="#09132c" stop-opacity="0"/><stop offset="86%" stop-color="#09132c"/></linearGradient></defs>'+
  (large?'<rect width="720" height="1280" fill="url(#bg)"/>':'')+
  (!file?'<g transform="translate(360 655)">'+art+'</g>':'')+
  text(54,117,28,'Bankeiz  /  Creator Circle')+text(564,117,23,'0'+(index+1)+' — 08',accent)+
  '<g opacity="'+(1-start)+'">'+text(49,279+start*62,99,a)+'</g><g opacity="'+(1-next)+'">'+text(49,372+next*62,97,b,accent)+'</g>'+
  (file&&!large?text(52,935,22,'Product demonstration',accent,400):'')+
  text(52,1042,32,c,'#fff',400)+text(52,1088,32,d,'#fff',400)+
  '<path stroke="#47516c" d="M52 1148H666"/><path stroke="'+accent+'" stroke-width="4" d="M52 1148h'+614*(index+t/span)/scenes.length+'"/></svg>';
  const pixels=new Resvg(svg,{font}).render().pixels;
  if(!ff.stdin.write(pixels))await once(ff.stdin,'drain');
 }
}
ff.stdin.end();
if((await done)[0]!==0)throw Error('Creator film encoding failed');
await writeFile(folder+'intro.en.vtt',cues);
// Lightweight mobile playback. Preserve the exact signed edition for Save.
execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',folder+'intro.mp4','-map','0:v:0','-map','0:a:0','-vf','scale=540:960:flags=lanczos','-c:v','libx264','-preset','slow','-threads','2','-crf','22','-profile:v','main','-pix_fmt','yuv420p','-level:v','3.1','-g','48','-maxrate','1200k','-bufsize','1800k','-c:a','copy','-movflags','+faststart',folder+'watch.mp4']);
execFileSync('ffmpeg',['-v','error','-y','-ss','2','-i',folder+'intro.mp4','-frames:v','1','-quality','90',folder+'poster.webp']);
await rm(work,{recursive:true,force:true});
