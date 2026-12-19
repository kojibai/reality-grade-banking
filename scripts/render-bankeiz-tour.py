# Offline authoring only. Supply a local Kokoro ONNX model and voice bank
# through CREATOR_AUDIO, and install ffmpeg, kokoro-onnx and soundfile.
# Reuse the existing authored films. The player requests one seekable video.
import os,sys,subprocess as sp,json,math,re
from pathlib import Path
tmp=Path(os.environ['CREATOR_AUDIO'])
out=Path('public/bankeiz-tour')
out.mkdir(exist_ok=True)
def run(*args):
 sp.run(['ffmpeg','-loglevel','error','-nostdin','-y',*map(str,args)],check=True)
def seconds(p):
 return float(sp.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(p)]))
def save(p,val):
 p.write_text(json.dumps(val,ensure_ascii=False,indent=1)+'\n')
def encode(inp,video,opts=()):
 run(*inp,*opts,'-map','0:v:0','-map','1:a:0' if '-framerate' in inp else '0:a:0','-vf','fps=20,scale=1024:576:force_original_aspect_ratio=decrease,pad=1024:576:(ow-iw)/2:(oh-ih)/2:color=0x081426,setsar=1,format=yuv420p','-c:v','libx264','-preset','medium','-threads','4','-g','80','-crf','29','-maxrate','390k','-bufsize','780k','-video_track_timescale','20000','-c:a','aac','-ar','48000','-ac','1','-b:a','56k',video)
if sys.argv[1]=='clips':
 for name in [*Path('public/films').glob('*.mp4'),Path('public/participant-media/participant.mp4'),Path('public/creator-circle/intro.mp4')]:
  file=tmp/(name.stem+'.mp4')
  if file.exists() and file.stat().st_mtime>max(name.stat().st_mtime,Path(__file__).stat().st_mtime):continue
  print(name,flush=True)
  encode(['-i',name],file)
 sys.exit()
lines=Path('scripts/bankeiz-tour.txt').read_text().strip().splitlines()
topics=[s.split('|') for s in lines if s[0] not in '#+']
if sys.argv[1] in ('voice','intro'):
 import soundfile as sf
 import numpy as np
 from kokoro_onnx import Kokoro
 import onnxruntime as ort
 opts=ort.SessionOptions()
 opts.intra_op_num_threads=3
 opts.inter_op_num_threads=1
 session=ort.InferenceSession(str(tmp/'model.onnx'),sess_options=opts,providers=['CPUExecutionProvider'])
 k=Kokoro.from_session(session,str(tmp/'voices.bin'))
 if sys.argv[1]=='intro':
  script=Path('scripts/creator-narration.txt').read_text().strip().splitlines()
  assert len(script)==8
  track=np.zeros(32*24000,dtype=np.float32)
  for i,line in enumerate(script):
   clip,sr=k.create(line.replace('Bankeiz','Bank ease'),voice='af_heart',speed=1.025,lang='en-us')
   assert sr==24000
   audible=np.flatnonzero(np.abs(clip)>.001)
   clip=clip[max(0,audible[0]-800):audible[-1]+1200]
   print(i,round(len(clip)/sr,2),line,flush=True)
   assert len(clip)<3.84*sr, 'Shorten the spoken line to leave breathing room'
   offset=i*4*sr+int(min(.34,(4-len(clip)/sr)/2)*sr)
   track[offset:offset+len(clip)]=clip
  sf.write(tmp/'creator-voice.wav',track,24000)
  sys.exit()
 for slug,title,label,art,*lines in topics:
  for n,text in enumerate(lines):
   file=tmp/f'{slug}-{n}.wav'
   if file.exists() and file.with_suffix('.txt').read_text()==text:continue
   spoken=text.replace('Bankeiz','Bank ease').replace('Receiz','Ree seize').replace(' PBI',' P B I').replace(' SDK',' S D K').replace(' MCP',' M C P').replace(' QR',' Q R')
   audio,sr=k.create(spoken,voice='af_heart',speed=1.015,lang='en-us')
   assert sr==24000
   sf.write(file,np.pad(audio,(5100,8000)),sr)
   file.with_suffix('.txt').write_text(text)
  print(slug,flush=True)
 sys.exit()
if sys.argv[1]=='slides':
 from PIL import Image,ImageDraw,ImageFont,ImageOps
 import wave
 def font(size,weight='SemiBold'):
  return ImageFont.truetype('scripts/social/fonts/Inter-'+weight+'.ttf',size)
 def wrap(text,f,width):
  result=['']
  for word in text.split():
   phrase=(result[-1]+' '+word).strip()
   if f.getlength(phrase)>width:result.append(word)
   else:result[-1]=phrase
  return result
 def panel(slug,title,art,step,copy):
  scale=2;img=Image.new('RGB',(2048,1152),'#0a162c')
  paint=ImageDraw.Draw(img)
  blue='#b4c6ff';white='#f9fbff'
  paint.text((112,88),'Bankeiz',font=font(44),fill=white)
  paint.text((308,98),' /   FIELD GUIDE',font=font(26),fill=blue)
  y=223
  size=90
  while len(wrap(title,font(size),1010))>3:size-=4
  for ln in wrap(title,font(size),1010):
   paint.text((106,y),ln,font=font(size),fill=white)
   y+=size+5
  y=620
  for j in range(3):
   paint.rounded_rectangle((110+j*96,y,190+j*96,y+7),radius=3,fill='#befe88' if j==step else '#384966')
  size=43
  while len(wrap(copy,font(size,'Regular'),993))*size*1.35>343:size-=1
  for ln in wrap(copy,font(size,'Regular'),993):
   paint.text((110,y+50),ln,font=font(size,'Regular'),fill='#dee7ff')
   y+=int(size*1.35)
  paint.text((110,1040),'bankeiz.com  /  learn',font=font(28),fill=blue)
  screen=tmp/f'screen-{art}.png'
  if screen.exists():
   front=Image.open(screen).convert('RGBA')
   front.thumbnail((739,1054),Image.Resampling.LANCZOS)
   img.paste(front,(1560-front.width//2,(1152-front.height)//2),front)
  else:
   pic=Path('public/art')/(('' if art=='proof-market' else 'guide-')+art+'-640.webp')
   front=Image.open(pic).convert('RGBA')
   front=ImageOps.contain(front,(842,906),Image.Resampling.LANCZOS)
   img.paste(front,(1552-front.width//2,(1152-front.height)//2),front)
  img=img.resize((1024,576),Image.Resampling.LANCZOS)
  img.save(tmp/f'{slug}-{step}.png')
 for slug,title,label,art,*paragraphs in topics:
  if len(paragraphs)!=3:raise ValueError(slug)
  video=tmp/f'lesson-{slug}.mp4'
  if video.exists() and all(video.stat().st_mtime>(tmp/f'{slug}-{i}.wav').stat().st_mtime for i in range(3)):continue
  pictures=art.split(',')
  manifest='';samples=b'';offsets=[0]
  for i,copy in enumerate(paragraphs):
   while not (tmp/f'{slug}-{i}.txt').exists():
    import time
    time.sleep(2)
   panel(slug,title,pictures[i%len(pictures)],i,copy)
   with wave.open(str(tmp/f'{slug}-{i}.wav'),'rb') as w:
    audio=w.readframes(w.getnframes())
   audio+=b'\0'*(-len(audio)%2400)
   samples+=audio
   manifest+=f"file '{slug}-{i}.png'\nduration {len(audio)/48000:.3f}\n"
   offsets.append(len(samples)/48000)
  save(tmp/f'{slug}-times.json',offsets)
  (tmp/'panels').write_text(manifest+f"file '{slug}-2.png'\n")
  (tmp/'words').write_bytes(samples)
  run('-f','concat','-safe','0','-i',tmp/'panels','-f','s16le','-ar','24000','-ac','1','-i',tmp/'words','-t',str(offsets[-1]),'-vf','fps=20,format=yuv420p','-c:v','libx264','-crf','23','-maxrate','380k','-bufsize','760k','-threads','3','-g','160','-video_track_timescale','20000','-c:a','aac','-ar','48000','-ac','1','-b:a','56k',video)
  print(slug,video.stat().st_size,flush=True)
 sys.exit()
if sys.argv[1]!='join':raise SystemExit('Choose clips, voice, slides or join.')
import textwrap
library={x['file']:x for x in json.loads((tmp/'films.json').read_text())}
# Routes outside the operating manual.
routes=dict(profiles='/learn/your-account/',discovery='/explore/',restart='/learn/banking-outage/',email='/email/',proposal='/proposals/',agreement='/sign-agreements/',invoice='/business/invoices/',handover='/learn/resources/project-handover/',store='/accept-payments/',physical='/learn/physical-assets/',currency='/docs/assets/',vote='/learn/governance/',community='/coops/',analytics='/analytics/')
routes['creator-circle']='/creator-circle/'
actions={
 'learn':('Find a task','/guide/'),'get-paid':('Request payment','/learn/get-paid/'),
 'intro':('Get a free creator link','/creator-circle/'),
 'public-profile':('Explore public profiles','/explore/'),
 'sign-and-inspect-an-original':('Try the signing guide','/learn/earn-from-originals/'),
 'open-the-proof':('Inspect a real file','/learn/earn-from-originals/#inspect-an-original'),
 'inspect-a-public-original':('Follow ownership','/learn/ownership/'),
 'spot-a-changed-copy':('Test a changed copy','/learn/earn-from-originals/#inspect-an-original'),
 'how-value-works':('See the calculation','/learn/how-value-works/'),
 'replay-a-calculation':('Try the calculator','/learn/how-value-works/#phi-to-usd'),
 'create-an-original':('Create your first Original','/learn/creating-an-asset/'),
 'earn-from-originals':('Explore what earns','/learn/earn-from-originals/'),
 'participant':('Build on Bankeiz','/build/'),
 'offline-banking':('See how Notes travel','/learn/notes/'),
 'check-held-note':('Check a Note','/docs/notes/'),
 'identity-in-hand':('Keep your ID safe','/learn/receiz-id/'),
 'payment-record':('Read a receipt','/learn/receipts/'),
 'let-the-work-open-doors':('Explore Business','/business/'),
 'business-studio':('Set up your business','/docs/business-setup/'),
 'set-up-your-twin':('Customize your Twin','/docs/twin-workspace/'),
 'share-a-checkout-link':('Share checkout','/learn/payment-requests/'),
 'set-booking-hours':('Set booking hours','/docs/calendar-booking/'),
 'keep-meeting-record':('Review meeting tools','/docs/meetings/')}
def millis(t):
 return int(round(t*1000))
def stamp(t):
 m=millis(t)
 return f'{m//3600000:02}:{m//60000%60:02}:{m//1000%60:02}.{m%1000:03}'
def sec(s):
 h,m,t=s.split(':')
 return int(h)*3600+int(m)*60+float(t)
# Assemble a continuous 48 kHz master before AAC encoding. Concatenating
# separately primed AAC tracks repeats the encoder delay at each cut.
import wave
from array import array
def mix_segment(track,source,frames,slug):
 if source:
  samples=sp.check_output(['ffmpeg','-v','error','-i',str(source),'-vn','-ar','48000','-ac','1','-f','s16le','-'])
 else:
  samples=b''
  for i in range(3):
   with wave.open(str(tmp/f'{slug}-{i}.wav'),'rb') as reader:
    raw=reader.readframes(reader.getnframes())
   samples+=raw.ljust((len(raw)+2399)//2400*2400,b'\0')
  samples=sp.check_output(['ffmpeg','-v','error','-f','s16le','-ar','24000','-ac','1','-i','-','-ar','48000','-f','s16le','-'],input=samples)
 # Match chapter levels with a fixed gain per chapter, keeping pauses
 # and dynamics intact. Limit only peaks in the final master.
 assert abs(len(samples)//2-frames)<48000,slug
 pcm=array('h',samples[:frames*2])
 measured=pcm[::16]
 rms=math.sqrt(sum(x*x for x in measured)/len(measured))
 assert rms>200,slug
 gain=min(2,32768*10**(-20/20)/rms)
 mixed=sp.check_output(['ffmpeg','-v','error','-f','s16le','-ar','48000','-ac','1','-i','-','-af',f'volume={gain},alimiter=limit=0.92:level=false:latency=1','-f','s16le','-'],input=pcm.tobytes())
 track.write(mixed[:frames*2].ljust(frames*2,b'\0'))
master=tmp/'tour.s16'
track=master.open('wb')
index=[];subs=[];concat=[];meta=[';FFMETADATA1','title=Your day with Bankeiz'];t=0
for line in lines:
 if not line:continue
 if line.startswith('#'):
  group=line[1:];continue
 if line.startswith('+'):
  clip=line[1:]
  name=clip if clip in ['participant','intro'] else 'bankeiz-'+clip
  slug='watch-'+clip
  title='Creator Circle in 32 seconds' if name=='intro' else library.pop(name)['title']
  video=tmp/(name+'.mp4')
  label,link=actions.get(clip,(parentLabel,parentLink))
  vtt=Path('public/creator-circle/intro.en.vtt' if name=='intro' else 'public/participant-media/participant.en.vtt' if name=='participant' else 'public/films/'+name+'.en.vtt')
  cues=[(sec(a),sec(b),text.strip()) for a,b,text in re.findall(r'([\d:.]+) --> ([\d:.]+)\n(.+?)(?:\n\n|$)',vtt.read_text().strip(),re.S)]
  assert cues,name
 else:
  slug,title,label,art,*texts=line.split('|')
  video=tmp/f'lesson-{slug}.mp4'
  times=json.loads((tmp/(slug+'-times.json')).read_text())
  cues=[]
  for i,text in enumerate(texts):
   rows=textwrap.wrap(text,42,break_long_words=False)
   groups=['\n'.join(rows[n:n+2]) for n in range(0,len(rows),2)]
   length=sum(len(part) for part in groups)
   start=times[i]
   for part in groups:
    end=start+(times[i+1]-times[i])*len(part)/length
    cues.append((start,end,part));start=end
  parentLink=link=routes.get(slug,'/docs/'+slug+'/')
  parentLabel=label
 duration=seconds(video)
 assert duration>0
 source=Path(str(vtt).replace('.en.vtt','.mp4')) if line.startswith('+') else None
 mix_segment(track,source,round((t+duration)*48000)-round(t*48000),slug)
 index.append(dict(id=slug,group=group,title=title,start=round(t,3),action=label,href=link))
 for a,b,text in cues:
  if a<duration:subs.append(stamp(t+a)+' --> '+stamp(t+min(duration,b))+'\n'+text)
 concat.append("file '"+video.name+"'")
 meta.extend(['[CHAPTER]','TIMEBASE=1/1000','START='+str(millis(t)),'END='+str(millis(t+duration)),'title='+title])
 t+=duration
track.close()
assert not library,library
(tmp/'order').write_text('\n'.join(concat)+'\n')
(tmp/'chapters').write_text('\n'.join(meta)+'\n')
run('-f','concat','-safe','0','-i',tmp/'order','-i',tmp/'chapters','-f','s16le','-ar','48000','-ac','1','-i',master,'-map_metadata','1','-map_chapters','1','-map','0:v:0','-map','2:a:0','-c:v','copy','-c:a','aac','-b:a','80k','-movflags','+faststart',out/'day.mp4')
assert abs(seconds(out/'day.mp4')-t)<.25
assert (out/'day.mp4').stat().st_size<64*1024*1024-65536
(out/'day.en.vtt').write_text('WEBVTT\n\n'+'\n\n'.join(subs)+'\n')
save(out/'chapters.json',dict(duration=round(t,3),chapters=index))
print(len(index),'chapters',len(subs),'cues',t,'seconds')
