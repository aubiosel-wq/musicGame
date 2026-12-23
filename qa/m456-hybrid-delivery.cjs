'use strict';
// Native M456 acceptance. These literal M441 vectors and decoders do not
// import the game's lesson, serializer, grader, or oscillator implementation.
const A=require('node:assert/strict'), fs=require('node:fs/promises'), P=require('node:path');
const {tmpdir}=require('node:os'), {createHash}=require('node:crypto');
const {createServer}=require('node:http'), PW=require('playwright');
const ENGINE=process.env.QA_BROWSER||'chromium', RATE=48000, PAGE='/s06-production-handoff.html';
const FILES=['01-bed.mid','02-r2-take.wav','manifest.json'];
const ASSETS=['/src/hybrid-delivery-model.js','/src/hybrid-delivery-view.css','/src/hybrid-delivery-view.js'];
const LAB={
 guide:{frames:72000,shift:960,tempo:500000,end:[1440,2880],notes:[48,55,53,57,55,59,48,55,48,60],
  take:[[12096,7300,72],[23880,7800,74],[36220,6200,76],[48000,8400,67]],midiCRC:['95fd55e6','64a1ade0'],waveCRC:'02baca03',
  first:12097,last:56399,authoredEnd:56400,waveSHA:'d87ab5e2c4dcf59f71864f816b162e2183ed9f50f713944db3e58e635c9c985b'},
 transfer:{frames:84000,shift:-720,tempo:600000,end:[1400,2800],notes:[52,59,48,55,50,57,52,59,52,64],
  take:[[14280,8560,67],[29040,7120,66],[43116,8280,64],[57720,9600,71]],midiCRC:['6e9dc582','c1614d56'],waveCRC:'b9570d06',
  first:14281,last:67319,authoredEnd:67320,waveSHA:'ae3840ac6f689a5112570e17aac48e02b4017206033dda421fda1967ed3666dd'},
};
A.ok(['chromium','webkit'].includes(ENGINE));
const sha=a=>createHash('sha256').update(a).digest('hex');
function crc32(a){
 let v=-1;
 for(const x of a){v^=x;for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0);}
 return (v^-1)>>>0;
}
const crcHex=x=>crc32(x).toString(16).padStart(8,'0');
function unzip(b){
 A.ok(Buffer.isBuffer(b)&&b.length>22&&b.length<250000,'bounded stored ZIP');
 const u16=i=>b.readUInt16LE(i),u32=i=>b.readUInt32LE(i),end=b.length-22;
 A.deepEqual([u32(end),u16(end+4),u16(end+6),u16(end+8),u16(end+10),u16(end+20)],[0x06054b50,0,0,3,3,0]);
 const cd=u32(end+16);A.equal(cd+u32(end+12),end,'directory extent');
 const files=new Map();let local=0,central=cd;
 for(const name of FILES){
  A.ok(central+46<=end&&local+30<=cd);
  A.equal(u32(central),0x02014b50);A.equal(u32(local),0x04034b50);
  const flag=u16(central+8),method=u16(central+10),crc=u32(central+16),n=u32(central+20),nn=u16(central+28);
  A.ok(flag===0||flag===0x800);
  A.deepEqual([method,u32(central+24),u16(central+30),u16(central+32),u16(central+34),u32(central+42)],[0,n,0,0,0,local]);
  A.deepEqual([u16(local+6),u16(local+8),u32(local+14),u32(local+18),u32(local+22),u16(local+26),u16(local+28)],[flag,0,crc,n,n,nn,0]);
  A.ok(n>0&&central+46+nn<=end&&local+30+nn+n<=cd);
  A.equal(b.toString('utf8',central+46,central+46+nn),name);
  A.equal(b.toString('utf8',local+30,local+30+nn),name);
  const start=local+30+nn,payload=b.subarray(start,start+n);A.equal(crc32(payload),crc,name+' CRC32');
  files.set(name,payload);central+=46+nn;local=start+n;
 }
 A.deepEqual([central,local],[end,cd]);return files;
}
function midi(b,c,ppq){
 A.equal(b.length,119);A.equal(b.toString('ascii',0,4),'MThd');A.equal(b.toString('ascii',14,18),'MTrk');
 A.deepEqual([b.readUInt32BE(4),b.readUInt16BE(8),b.readUInt16BE(10),b.readUInt16BE(12),b.readUInt32BE(18)],[6,0,1,ppq,97]);
 let offset=22,tick=0,tempo=null,events=0,end=null;const open=new Map(),notes=[];
 const next=()=>{A.ok(offset<b.length,'truncated SMF');return b[offset++];};
 function vlq(){
  let v=0;
  for(let i=0;i<4;i++){
   const x=next();A.ok(i!==0||x!==128,'noncanonical zero VLQ prefix');
   v=v*128+(x&127);if(!(x&128))return v;
  }
  throw Error('overlong VLQ');
 }
 while(offset<b.length){
  tick+=vlq();const status=next();
  if(status===0xff){
   const type=next(),len=vlq();
   if(type===0x51){
    A.deepEqual([tempo,events,tick,len],[null,0,0,3]);
    tempo=next()*65536+next()*256+next();A.equal(tempo,c.tempo);continue;
   }
   A.deepEqual([type,len,open.size,events,offset],[0x2f,0,0,20,b.length]);
   end=tick;break;
  }
  A.ok(tempo!==null,'tempo meta must be first');
  A.ok(status===0x90||status===0x80,'explicit channel-zero status only');
  const key=next(), velocity=next();A.ok(key<128);
  if(status===0x90){A.equal(velocity,64);A.ok(!open.has(key),'overlapping equal pitch');open.set(key,tick);}
  else {A.equal(velocity,0);A.ok(open.has(key),'unmatched note off');const on=open.get(key);A.ok(tick>on);notes.push([key,on,tick]);open.delete(key);}
  events++;
 }
 const scale=ppq===480?1:2;
 A.equal(end,c.end[scale-1]);A.equal(notes.length,10);
 const order=(x,y)=>x[1]-y[1]||x[0]-y[0];
 const reference=c.notes.map((n,i)=>[n,Math.floor(i/2)*240*scale,(Math.floor(i/2)*240+(i<8?192:240))*scale]).sort(order);
 A.deepEqual(notes.sort(order),reference);
 const frame=t=>{const n=t*tempo*RATE/(ppq*1000000);A.ok(Number.isInteger(n));return n;};
 const tuple=notes.map(([key,start,off])=>[key,frame(start),frame(off)]);
 const tail=frame(end)-Math.max(...tuple.map(x=>x[2]));
 A.deepEqual([frame(end),tail,crcHex(b)],[c.frames,12000,c.midiCRC[scale-1]]);
 return {ppq,tempo,ticks:end,endFrame:frame(end),notes:tuple,tail,crc32:crcHex(b),sha256:sha(b)};
}
function wav(b,c){
 A.equal(b.length,44+2*c.frames);
 const u16=i=>b.readUInt16LE(i),u32=i=>b.readUInt32LE(i);
 A.deepEqual([b.toString('ascii',0,4),b.toString('ascii',8,16),b.toString('ascii',36,40)],['RIFF','WAVEfmt ','data']);
 A.deepEqual([u32(4),u32(16),u16(20),u16(22),u32(24),u32(28),u16(32),u16(34),u32(40)],[b.length-8,16,1,1,RATE,RATE*2,2,16,c.frames*2]);
 const independent=new Float32Array(c.frames);
 for(const [on,n,key] of c.take){
  const hz=440*Math.pow(2,(key-69)/12);
  for(let i=0;i<n;i++){
   const t=i/RATE, x=2*Math.PI*hz*t, ramp=Math.min(i/96,(n-i)/240,1);
   independent[on+i]+=.14*ramp*(Math.sin(x)+.28*Math.sin(2*x)+.11*Math.sin(3*x));
  }
 }
 let peak=0,first=-1,last=-1;
 for(let i=0;i<c.frames;i++){
  const y=b.readInt16LE(44+2*i),x=Math.floor(independent[i]*32768+.5);
  if(y!==x)throw Error('independent PCM16 mismatch at frame '+i+': '+y+' != '+x);
  if(i<c.take[0][0]||i>=c.authoredEnd)A.equal(y,0,'unaltered leading/trailing sample window');
  if(y){if(first<0)first=i;last=i;peak=Math.max(peak,Math.abs(y));}
 }
 A.deepEqual([first,last,peak,crcHex(b),sha(b)],[c.first,c.last,5100,c.waveCRC,c.waveSHA]);
 return {frames:c.frames,first,last,peakLSB:peak,mismatches:0,crc32:crcHex(b),sha256:sha(b)};
}
function inspectZip(bytes,id,ppq){
 const c=LAB[id],files=unzip(bytes),M=files.get(FILES[0]),W=files.get(FILES[1]);
 const m=midi(M,c,ppq),w=wav(W,c),manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(files.get(FILES[2])));
 const expected={schema:'overtone.hybrid-delivery.v1',caseId:id,revision:'r2',placement:c.shift,permission:'handoff',bundle:'both',
  upstreamMethod:'event-reading',tempo:c.tempo,ppq,rate:RATE,channels:1,bitsPerSample:16,encoding:'pcm-s16le',originFrame:0,frames:c.frames,
  endFrameExclusive:c.frames,midiEndTick:m.ticks,lastNoteTick:ppq===480?1200:2400,noteCount:10,firstTakeFrame:c.take[0][0],takeEndFrame:c.authoredEnd,
  takeEvents:c.take.map(([at,length,midi])=>({midi,at,length})),files:[{role:'editable-bed-midi',file:FILES[0],byteLength:M.length},{role:'approved-r2-pcm',file:FILES[1],byteLength:W.length}]};
 for(const [key,value] of Object.entries(expected))A.deepEqual(manifest[key],value,'manifest '+key);
 return {id,ppq,zip:sha(bytes),midi:m,wav:w,archiveBytes:bytes.length};
}
function rejectsCopiedCorruption(bytes,id,ppq){
 const files=unzip(bytes),c=LAB[id];
 for(const at of [21,27,117]){
  const x=Buffer.from(files.get(FILES[0]));x[at]^=1;
  A.throws(()=>midi(x,c,ppq),'copied length/tempo/EOT mutant accepted');
 }
 const t=Buffer.from(files.get(FILES[0]));t[22]=128;t[23]=0;
 A.throws(()=>midi(t,c,ppq),'noncanonical VLQ accepted');
 for(const at of [24,44]){const x=Buffer.from(files.get(FILES[1]));x[at]^=1;A.throws(()=>wav(x,c),'copied WAV mutant accepted');}
 const x=Buffer.from(bytes);x[30+FILES[0].length+4]^=1;A.throws(()=>unzip(x),'copied archive CRC mutant accepted');
 const y=Buffer.from(bytes);y[30]^=1;A.throws(()=>unzip(y),'copied archive name mutant accepted');
 return 8;
}
async function server(){
 const root=await fs.realpath(process.env.QA_STATIC_DIR||process.env.QA_APP_ROOT||P.resolve(__dirname,'..'));
 const types={'.html':'text/html;charset=utf-8','.js':'application/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
 const s=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(pathname==='/favicon.ico')return res.writeHead(204).end();
   const path=await fs.realpath(P.resolve(root,'.'+pathname));
   if(!path.startsWith(root+P.sep))return res.writeHead(404).end();
   const data=await fs.readFile(path);
   res.writeHead(200,{'Content-Type':types[P.extname(path)]||'application/octet-stream','Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:data);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 const port=Number(process.env.QA_PORT||0);A.ok(Number.isInteger(port)&&port>=0&&port<=65535);
 await new Promise((yes,no)=>s.once('error',no).listen(port,'127.0.0.1',yes));
 return {s,origin:'http://127.0.0.1:'+s.address().port};
}
function instrument(flat){
 const q=window.m456qa={actions:[],effects:[],audio:[],urls:[],fallback:[]};
 if(flat){
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args){
   if(this.id==='hf-canvas')return get.apply(this,args);
   q.fallback.push(this.id||'(unnamed)');return null;
  };
 }
 for(const type of ['touchstart','keydown','click'])document.addEventListener(type,e=>{
  if(!e.isTrusted)return;const t=e.target.closest?.('button,select,summary');
  if(t)q.actions.push([type,t.id||t.className,e.key||'']);
 },{capture:true,passive:true});
 function trace(o,names){
  for(const n of names)if(typeof o?.[n]==='function'){const f=o[n];o[n]=function(...args){q.effects.push(n);return f.apply(this,args);};}
 }
 trace(Storage.prototype,['setItem','removeItem','clear']);
 trace(History.prototype,['pushState','replaceState']);
 trace(window.IDBFactory?.prototype,['open','deleteDatabase']);
 trace(HTMLMediaElement.prototype,['play']);
 trace(window.Navigator?.prototype,['sendBeacon']);
 trace(navigator.mediaDevices,['getUserMedia','getDisplayMedia','enumerateDevices']);
 trace(navigator.permissions,['query']);
 const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
 URL.createObjectURL=blob=>{const id=create(blob);q.urls.push(['create',id,blob.size,blob.type]);return id;};
 URL.revokeObjectURL=id=>{q.urls.push(['revoke',id]);return revoke(id);};
 for(const name of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext','Audio']){
  const f=window[name];if(typeof f==='function')window[name]=new Proxy(f,{construct(t,a,n){q.audio.push(name);return Reflect.construct(t,a,n);}});
 }
}
const until=(p,f,arg)=>p.waitForFunction(f,arg,{timeout:8500,polling:20});
const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const odh=(p,k)=>p.locator('#odh-'+k),sdp=(p,k)=>p.locator('#sdp-'+k);
const dGate=p=>odh(p,'dual-clock-open'),dPanel=p=>odh(p,'dual-clock-panel'),dc=(p,k)=>dPanel(p).locator('.odc-'+k);
const gate=p=>p.locator('#odc-hybrid-delivery-open'),panel=p=>p.locator('#odc-hybrid-delivery-panel'),hbd=(p,k)=>panel(p).locator('.hbd-'+k);
const head=p=>odh(p,'open').locator(':scope > summary');
const field=(p,k,f)=>hbd(p,k+'[data-hbd-field="'+f+'"]');
const dcField=(p,k,f)=>dc(p,k+'[data-odc-field="'+f+'"]');
const assets=(r,n=0)=>[...new Set(r.slice(n).filter(x=>x.startsWith('/src/hybrid-delivery-')))].sort();
const urls=p=>p.evaluate(()=>m456qa.urls.length);
async function fire(loc,mode){
 if(mode==='keyboard')return loc.press('Enter');
 const cls=(await loc.getAttribute('class'))??'',id=(await loc.getAttribute('id'))??'';
 if(/\b(?:hbd-|odc-)/.test(cls)||id==='odc-hybrid-delivery-open'){
  const box=await loc.boundingBox();A.ok(box&&box.width>=43.99&&box.height>=43.99,'touch target below 44px: '+id+' '+cls+' '+JSON.stringify(box));
 }
 return loc.tap();
}
async function pick(loc,v){
 v=String(v);
 const [from,to]=await loc.evaluate((e,v)=>[e.selectedIndex,[...e.options].findIndex(o=>o.value===v)],v);
 A.ok(from>=0&&to>=0,'missing authored native choice '+v);
 for(let i=0;i<Math.abs(from-to);i++)await loc.press(to>from?'ArrowDown':'ArrowUp');
 A.equal(await loc.inputValue(),v);
}
async function navigate(p,host,mode,suffix=''){
 A.equal((await p.goto(host.origin+PAGE+suffix))?.status(),200);
 await until(p,()=>document.querySelector('#hf-B')?.options.length>1);
 A.equal(await odh(p,'open').getAttribute('open'),null);
 A.equal(await panel(p).count(),0);
 await fire(head(p),mode);await odh(p,'case').waitFor({state:'visible'});
 A.ok(await dGate(p).isHidden());A.equal(await gate(p).count(),0);
}
async function approve(p,id,mode,rev='r2'){
 await pick(odh(p,'case'),id);await pick(odh(p,'version'),rev);await pick(odh(p,'offset'),LAB[id].shift);
 await pick(odh(p,'bundle'),'both');await pick(odh(p,'rights'),'handoff');
 if(await odh(p,'read-a').isHidden())await fire(odh(p,'mode-silent'),mode);
 await fire(odh(p,'read-a'),mode);await fire(odh(p,'read-b'),mode);await fire(odh(p,'check'),mode);
 A.equal(await odh(p,'result').getAttribute('data-outcome'),rev==='r2'?'pass':'revise');
 if(rev!=='r2'){A.ok(await dGate(p).isHidden());A.equal(await gate(p).count(),0);return null;}
 A.ok(await dGate(p).isVisible());
 const value=await odh(p,'receipt').inputValue(),r=JSON.parse(value);A.deepEqual([r.caseId,r.method],[id,'event-reading']);
 return value;
}
async function dualOpen(p,mode){
 await fire(dGate(p),mode);await dc(p,'station').first().waitFor({state:'visible'});
 A.ok(await gate(p).isHidden());A.ok(await panel(p).isHidden());
}
async function dcWrite(p,f,v,mode){
 await fire(dcField(p,'station',f),mode);
 await fire(dcField(p,'option',f).and(dc(p,'option[data-odc-value="'+v+'"]')),mode);
 await fire(dcField(p,'write',f),mode);
 A.equal(await dcField(p,'current',f).getAttribute('data-odc-value'),String(v));
}
async function writeClock(p,id,ppq,mode,wrong=false){
 await dcWrite(p,'tempo',wrong?1100000-LAB[id].tempo:LAB[id].tempo,mode);
 await dcWrite(p,'division',ppq===480?'480':'960-scaled',mode);
 await dcWrite(p,'take','preserve',mode);
}
async function passClock(p,mode){
 await fire(dc(p,'check'),mode);
 A.equal(await dc(p,'receipt').getAttribute('data-odc-outcome'),'pass');
 A.ok(await gate(p).isVisible()&&await gate(p).isEnabled());
}
async function childOpen(p,mode,requests){
 const n=await urls(p);
 await fire(gate(p),mode);await hbd(p,'station').first().waitFor({state:'visible'});
 A.equal(await gate(p).getAttribute('aria-expanded'),'true');
 A.equal(await p.evaluate(()=>document.activeElement.id),'hbd-title');
 A.deepEqual(assets(requests),ASSETS);
 A.equal(await urls(p),n,'opening must not create archive URL');
 for(const f of ['midiEnd','audioOrigin'])A.equal(await field(p,'current',f).getAttribute('data-hbd-value'),'');
 A.ok(await hbd(p,'check').isDisabled());A.ok(await hbd(p,'result').isHidden());A.ok(await hbd(p,'download').isHidden());
}
async function geometry(p,mode){
 const g=await panel(p).evaluate(e=>{
  const rects=[...e.querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>{const r=b.getBoundingClientRect();return [r.width,r.height];});
  const perspective=[...e.querySelectorAll('*')].map(n=>parseFloat(getComputedStyle(n).perspective)).filter(v=>v>0);
  return {width:innerWidth,body:document.documentElement.scrollWidth,rects,perspective,
   forced:matchMedia('(forced-colors: active)').matches};
 });
 A.deepEqual([g.width,g.body,g.forced],mode==='touch'?[320,320,false]:[264,264,true]);
 A.ok(g.rects.length>=6);
 A.ok(g.rects.every(([w,h])=>w>=43.99&&h>=43.99),'child viewport target too small '+JSON.stringify(g.rects));
 if(mode==='touch')A.ok(g.perspective.length,'child has no real perspective scene');
 return {width:g.width,forced:g.forced,min:Math.min(...g.rects.flat()),perspective:g.perspective};
}
async function choose(p,f,v,mode){
 const old=await field(p,'current',f).getAttribute('data-hbd-value');
 await fire(field(p,'station',f),mode);
 if(mode==='keyboard')A.ok(await field(p,'option',f).first().evaluate(e=>e===document.activeElement));
 const l=field(p,'option',f).and(hbd(p,'option[data-hbd-value="'+v+'"]'));
 await fire(l,mode);A.equal(await l.getAttribute('aria-pressed'),'true');
 A.equal(await field(p,'current',f).getAttribute('data-hbd-value'),old,'preselect must not write draft');
 A.ok(await hbd(p,'preview').isVisible(),'no separate tentative preview');
}
async function write(p,f,v,mode){
 await choose(p,f,v,mode);await fire(field(p,'write',f),mode);
 A.equal(await field(p,'current',f).getAttribute('data-hbd-value'),v);
 A.ok(await hbd(p,'result').isHidden(),'writing did not invalidate receipt');
 A.ok(await hbd(p,'download').isHidden(),'writing did not hide download');
}
async function metrics(p,id,ppq,end,origin){
 const c=LAB[id],lastTick=ppq===480?1200:2400,validTick=c.end[ppq===480?0:1],o=origin==='trim-leading'?c.take[0][0]:0;
 const midi=hbd(p,'reading').locator('[data-hbd-metric="midiEnd"]'),audio=hbd(p,'reading').locator('[data-hbd-metric="audioOrigin"]');
 A.ok(await midi.isVisible()&&await audio.isVisible());
 A.deepEqual([Number(await midi.getAttribute('data-hbd-tick')),Number(await midi.getAttribute('data-hbd-frame')),
  Number(await audio.getAttribute('data-hbd-origin')),Number(await audio.getAttribute('data-hbd-frames'))],
 [end==='session-end'?validTick:lastTick,end==='session-end'?c.frames:c.frames-12000,o,c.frames-o]);
}
async function grade(p,mode,checks){
 await fire(hbd(p,'check'),mode);
 const r=hbd(p,'result');A.ok(await r.isVisible());
 A.equal(await r.getAttribute('data-hbd-outcome'),checks.every(Boolean)?'pass':'retry');
 A.deepEqual(await Promise.all(['midiEnd','audioOrigin'].map(f=>field(p,'score',f).getAttribute('data-hbd-correct'))),checks.map(String));
 if(mode==='keyboard')A.ok(await r.evaluate(e=>e===document.activeElement),'grade did not focus receipt');
 if(checks.every(Boolean))A.ok(await hbd(p,'download').isVisible()&&await hbd(p,'download').isEnabled());
 else A.ok(await hbd(p,'download').isHidden());
}
async function noOutput(p,n,dls,downloads){
 await settle(p);A.equal(await urls(p),n,'unapproved action created an object URL');A.equal(dls.length,downloads,'unapproved action downloaded');
}
async function forceGate(p,mode,requests,dls){
 const n=await urls(p),d=dls.length,mark=requests.length;
 // Authorize neither opening by forged visible DOM nor a hash/receipt string.
 // Restore display only; successful checks below always use real input.
 const saved=await gate(p).evaluate(e=>{
  const state=[e.hidden,e.disabled];e.hidden=false;e.disabled=false;
  const receipt=e.closest('.odc-receipt');
  return [...state,receipt?.hidden??null];
 });
 if(saved[2]===true)await dc(p,'receipt').evaluate(e=>{e.hidden=false;e.dataset.odcOutcome='pass';});
 await fire(gate(p),mode);
 await settle(p);A.ok(await panel(p).isHidden());A.deepEqual(assets(requests,mark),[]);
 await gate(p).evaluate((e,s)=>{[e.hidden,e.disabled]=s;if(s[2]===true){const r=e.closest('.odc-receipt');r.hidden=true;delete r.dataset.odcOutcome;}},saved);
 await noOutput(p,n,dls,d);
}
async function drillParent(p,mode,requests,dls,ppq){
 await approve(p,'guide',mode,'r1');await approve(p,'guide',mode);await dualOpen(p,mode);
 await writeClock(p,'guide',ppq,mode,true);
 await fire(dc(p,'check'),mode);A.equal(await dc(p,'receipt').getAttribute('data-odc-outcome'),'retry');
 A.ok(await gate(p).isHidden());A.deepEqual(assets(requests),[]);
 await forceGate(p,mode,requests,dls);
 await dcWrite(p,'tempo',LAB.guide.tempo,mode);
 await dc(p,'check').evaluate(e=>e.click());await settle(p);
 A.ok(await gate(p).isHidden(),'synthetic M454 check authorized delivery');
 await forceGate(p,mode,requests,dls);
 await passClock(p,mode);
 A.deepEqual(assets(requests),[],'M454 pass automatically loaded M456');
 await gate(p).evaluate(e=>e.click());await settle(p);
 A.ok(await panel(p).isHidden(),'synthetic M456 opener mounted');
 await noOutput(p,0,dls,0);
}
async function download(p,id,ppq,mode,temp,suffix,dls){
 const n=await urls(p),before=dls.length;
 await hbd(p,'download').evaluate(e=>e.click());await noOutput(p,n,dls,before);
 const [d]=await Promise.all([p.waitForEvent('download',{timeout:10000}),fire(hbd(p,'download'),mode)]);
 const name='overtone-hybrid-delivery-'+id+'-r2-'+ppq+'ppq.zip';A.equal(d.suggestedFilename(),name);
 const save=P.join(temp,mode+'-'+suffix+'-'+name);
 await d.saveAs(save);A.equal(await d.failure(),null);
 const bytes=await fs.readFile(save),x=inspectZip(bytes,id,ppq);
 const entry=await p.evaluate(i=>m456qa.urls[i],n);
 A.deepEqual([entry[0],entry[2],entry[3]],['create',bytes.length,'application/zip']);
 A.ok(entry[1].startsWith('blob:'));A.equal(dls.length,before+1);
 return {x,bytes,url:entry[1],index:n};
}
async function retired(p,entry){
 await until(p,([n,u])=>m456qa.urls.some((v,i)=>i>n&&v[0]==='revoke'&&v[1]===u),[entry.index,entry.url]);
 A.deepEqual(await p.evaluate(i=>m456qa.urls.slice(i,i+2).map(v=>v.slice(0,2)),entry.index),[['create',entry.url],['revoke',entry.url]]);
}
async function checkChild(p,id,ppq,mode,requests,dls,temp,repeat=false){
 const count=await urls(p),dl=dls.length;
 await childOpen(p,mode,requests);
 const before=await geometry(p,mode);
 await write(p,'midiEnd','last-note',mode);
 A.ok(await hbd(p,'check').isDisabled());
 if(mode==='keyboard')A.ok(await field(p,'station','audioOrigin').evaluate(e=>e===document.activeElement));
 await write(p,'audioOrigin','session-zero',mode);
 if(mode==='keyboard')A.ok(await hbd(p,'check').evaluate(e=>e===document.activeElement));
 await metrics(p,id,ppq,'last-note','session-zero');await grade(p,mode,[false,true]);
 // One wrong cell at a time; changing only the label/visibility isn't approval.
 const button=hbd(p,'download');
 await button.evaluate(b=>{b.hidden=false;b.disabled=false;});
 await fire(button,mode);await noOutput(p,count,dls,dl);
 await button.evaluate(b=>{b.hidden=true;b.disabled=true;});
 await write(p,'midiEnd','session-end',mode);
 await write(p,'audioOrigin','trim-leading',mode);
 await metrics(p,id,ppq,'session-end','trim-leading');await grade(p,mode,[true,false]);
 await write(p,'audioOrigin','session-zero',mode);
 await metrics(p,id,ppq,'session-end','session-zero');
 await hbd(p,'check').evaluate(e=>e.click());A.ok(await button.isHidden(),'synthetic child check authorized download');
 await grade(p,mode,[true,true]);const passed=await geometry(p,mode);
 await noOutput(p,count,dls,dl);
 // Selecting a candidate does not rewrite or recheck the live draft.
 await choose(p,'midiEnd','last-note',mode);A.equal(await hbd(p,'result').getAttribute('data-hbd-outcome'),'pass');
 await metrics(p,id,ppq,'session-end','session-zero');
 const first=await download(p,id,ppq,mode,temp,id,dls);
 let again=null,corruptions=0;
 if(repeat){
  await retired(p,first);A.ok(await hbd(p,'download').isEnabled());
  again=await download(p,id,ppq,mode,temp,id+'-repeat',dls);
  A.ok(first.bytes.equals(again.bytes),'unchanged explicit download is nondeterministic');
  corruptions=rejectsCopiedCorruption(again.bytes,id,ppq);
 }
 // The *written* pending choice cancels accepted draft and retires the current URL.
 await fire(field(p,'write','midiEnd'),mode);
 A.ok(await button.isHidden()&&await hbd(p,'result').isHidden());
 await retired(p,again||first);
 const n=await urls(p),d=dls.length;
 await write(p,'midiEnd','session-end',mode);
 A.ok(await button.isHidden(),'undoing write reused stale packaging acceptance');
 await noOutput(p,n,dls,d);
 await grade(p,mode,[true,true]);
 const saved=await button.elementHandle();
 await fire(hbd(p,'close'),mode);
 A.ok(await panel(p).isHidden());A.equal(await hbd(p,'download').count(),0);
 A.ok(await gate(p).evaluate(e=>e===document.activeElement),'closing child lost focus');
 await saved.evaluate(e=>{e.hidden=false;e.disabled=false;e.click();});await saved.dispose();
 await noOutput(p,n,dls,d);
 await childOpen(p,mode,requests); // Same valid parent opens a fresh child draft.
 await fire(hbd(p,'close'),mode);
 return {id,ppq,geometry:[before,passed],singleFieldFoils:2,original:first.x,repeat:again?.x??null,corruptions,
  anchorRetiredOnEdit:true,childReopenedClean:true,detachedDownloadRejected:true};
}
async function visitPeer(p,mode,requests,dls){
 const n=await urls(p),d=dls.length;
 await childOpen(p,mode,requests);
 await fire(odh(p,'send-patch-open'),mode);await sdp(p,'route-post').waitFor({state:'visible'});
 A.equal(await panel(p).count(),0,'M442 launch did not dispose M454/M456');
 await fire(sdp(p,'mode-silent'),mode);await fire(sdp(p,'route-post'),mode);
 await fire(sdp(p,'read-unity'),mode);await fire(sdp(p,'read-half'),mode);await fire(sdp(p,'check'),mode);
 await fire(sdp(p,'mix-exchange-open'),mode);await p.locator('#mxe-close').waitFor({state:'visible'});
 await dualOpen(p,mode);
 A.equal(await p.locator('#mxe-close').count(),0);A.equal(await sdp(p,'route-post').count(),0);
 await writeClock(p,'guide',480,mode);await passClock(p,mode);await childOpen(p,mode,requests);
 // An upstream grade invalidation destroys the full nested cabinet.
 await pick(odh(p,'version'),'r1');await pick(odh(p,'version'),'r2');
 A.equal(await panel(p).count(),0);
 A.ok(await dGate(p).isHidden(),'restored upstream draft resurrected M456');
 await noOutput(p,n,dls,d);
 return {closedByM442:true,closedM443OnReturn:true,upstreamUndoDidNotRestore:true};
}
async function pending(p,host,mode,requests,dls){
 await navigate(p,host,mode);await approve(p,'guide',mode);await dualOpen(p,mode);
 await writeClock(p,'guide',480,mode);await passClock(p,mode);
 A.deepEqual(assets(requests),[]);
 const filter='**/src/hybrid-delivery-view.js';
 let seen,allow,timer;
 const started=new Promise(r=>{seen=r;}),allowed=new Promise(r=>{allow=r;});
 const hold=async r=>{seen();await allowed;return r.fallback();};
 await p.route(filter,hold);
 try{
  await fire(gate(p),mode);
  await Promise.race([started,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('no genuine lazy child import')),6000);})]);
  // Only the parent receipt identity is identical; the new check must revoke
  // the old async mount request independently (epoch), with no edit.
  await passClock(p,mode);
  A.ok(await panel(p).isHidden());A.equal(await hbd(p,'station').count(),0);
  const native=p.waitForResponse(r=>r.url().endsWith('/src/hybrid-delivery-view.js'));
  allow();A.equal((await native).status(),200);
  // Await the actual browser module graph, then its queued DOM updates.
  await p.evaluate(async()=>{await import('/src/hybrid-delivery-view.js');});await settle(p);
  A.ok(await panel(p).isHidden());A.equal(await hbd(p,'station').count(),0,'retired child import remounted');
  A.ok(await gate(p).isVisible()&&await gate(p).isEnabled());
  await noOutput(p,0,dls,0);
  await childOpen(p,mode,requests);await fire(hbd(p,'close'),mode);
  return {sameDraftRecheckRevoked:true,realResponse:200,freshOpenAfterRevocation:true};
 }finally{clearTimeout(timer);allow();await p.unroute(filter,hold);}
}
async function createContext(b,host,mode,issues,{temp,isolated=false}){
 const width=mode==='touch'?320:264,forced=mode==='keyboard';
 const ctx=await b.newContext({viewport:{width,height:760},hasTouch:mode==='touch',forcedColors:forced?'active':'none',
  reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
 const p=await ctx.newPage(),requests=[],dls=[];
 p.setDefaultTimeout(8500);
 p.on('download',d=>dls.push(d.suggestedFilename()));
 p.on('pageerror',e=>issues.errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error'||/ResizeObserver loop/i.test(m.text()))issues.errors.push(m.text());});
 p.on('response',r=>{if(r.status()>=400)issues.http.push([r.status(),r.url()]);});
 try{
  await ctx.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.protocol==='blob:'&&u.origin===host.origin)return r.continue();
   requests.push(u.pathname);
   if(u.origin!==host.origin||!['GET','HEAD'].includes(req.method())){issues.network.push([req.method(),req.url()]);return r.abort();}
   if(req.resourceType()==='media'||/\.(mid|zip|wav|flac|mp3|ogg|mp4|webm)$/i.test(u.pathname))issues.remoteArtifacts.push(u.pathname);
   return r.continue();
  });
  await p.addInitScript(instrument,forced);
  let race=null,peers=null,cases=[];
  if(isolated)race=await pending(p,host,mode,requests,dls);
  else{
   await navigate(p,host,mode,mode==='touch'?'#odc-hybrid-delivery-open':'#odc-hybrid-delivery-panel');
   A.deepEqual(assets(requests),[],'direct hash preloaded optional export');
   const ppq=mode==='touch'?480:960;
   await drillParent(p,mode,requests,dls,ppq);
   const original=await odh(p,'receipt').inputValue();
   cases.push(await checkChild(p,'guide',ppq,mode,requests,dls,temp,mode==='touch'));
   A.equal(await odh(p,'receipt').inputValue(),original,'packaging altered original source receipt');
   if(mode==='touch')peers=await visitPeer(p,mode,requests,dls);
   const transfer=await approve(p,'transfer',mode),p2=mode==='touch'?960:480;
   await dualOpen(p,mode);await writeClock(p,'transfer',p2,mode);await passClock(p,mode);
   cases.push(await checkChild(p,'transfer',p2,mode,requests,dls,temp));
   A.equal(await odh(p,'receipt').inputValue(),transfer);
  }
  const witness=await p.evaluate(()=>{
   const q=m456qa,actions=q.actions.filter(([,n])=>n.includes('hbd-'));
   return {effect:q.effects,audio:q.audio,storage:[localStorage.length,sessionStorage.length,document.cookie],
    urls:q.urls,buttons:actions.length,keyboard:actions.filter(([e,,key])=>e==='keydown'&&key==='Enter').length,
    touches:actions.filter(([e])=>e==='touchstart').length,downloadClicks:actions.filter(([e,n])=>e==='click'&&n.includes('hbd-download')).length,
    forced:matchMedia('(forced-colors: active)').matches,noCanvas:q.fallback.length};
  });
  A.deepEqual([witness.effect,witness.audio,witness.storage],[[],[],[0,0,'']]);
  A.equal(witness.forced,forced);if(forced)A.ok(witness.noCanvas>0,'noCanvas fixture did not block a canvas');
  const desired=isolated?0:mode==='touch'?3:2;
  A.equal(dls.length,desired);A.equal(witness.urls.length,desired*2);
  for(let i=0;i<witness.urls.length;i+=2){
   const [a,r]=witness.urls.slice(i,i+2);
   A.deepEqual([a[0],r[0],r[1],a[3]],['create','revoke',a[1],'application/zip']);
   A.ok(a[2]>=144044&&a[2]<250000);
  }
  if(!isolated){
   if(forced)A.ok(witness.keyboard>=25&&witness.touches===0);
   else A.ok(witness.touches>=25);
   A.ok(witness.downloadClicks>=desired,'real clicks missing');
  }
  const n=requests.length;
  A.equal((await p.reload())?.status(),200);await until(p,()=>document.querySelector('#hf-B')?.options.length>1);
  A.equal(await odh(p,'open').getAttribute('open'),null);A.equal(await panel(p).count(),0);A.deepEqual(assets(requests,n),[]);
  A.equal(await urls(p),0);
  return {mode,viewport:width,forced,cases,race,peers,nativeDownloads:dls.length,
   trustedChildActions:witness.buttons,trustedChildEnter:witness.keyboard,trustedChildTouch:witness.touches,
   balancedURLs:witness.urls.length/2,effectCount:witness.effect.length,audioStarts:witness.audio.length,coldReload:true};
 }finally{await ctx.close();}
}
(async()=>{
 let host,b,temp;
 const checkout=await fs.realpath(P.resolve(__dirname,'..')),scratch=await fs.realpath(tmpdir());
 A.ok(scratch!==checkout&&!scratch.startsWith(checkout+P.sep),'native download temp must be outside checkout');
 try{
  temp=await fs.mkdtemp(P.join(scratch,'overtone-m456-native-'));
  host=await server();
  b=await PW[ENGINE].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   downloadsPath:temp,args:ENGINE==='chromium'?['--disable-dev-shm-usage']:[]});
  const issues={errors:[],http:[],network:[],remoteArtifacts:[]},modes=[];
  for(const mode of ['touch','keyboard']){
   try{modes.push(await createContext(b,host,mode,issues,{temp}));}
   catch(e){e.message=ENGINE+'/'+mode+': '+e.message;throw e;}
  }
  const isolated=await createContext(b,host,'keyboard',issues,{temp,isolated:true});
  const all=modes.flatMap(o=>o.cases);
  const paired=[];
  for(const id of ['guide','transfer']){
   const [a,c]=all.filter(x=>x.id===id).map(x=>x.original);
   A.notEqual(a.ppq,c.ppq);A.notEqual(a.midi.sha256,c.midi.sha256);
   A.deepEqual(a.midi.notes,c.midi.notes);A.equal(a.midi.endFrame,c.midi.endFrame);
   A.equal(a.wav.sha256,c.wav.sha256);
   paired.push({id,midiBytesDistinct:true,exactSameEventFrames:true,wavBytesIdentical:true});
  }
  const files=all.flatMap(x=>[x.original,x.repeat].filter(Boolean));
  A.deepEqual([files.length,files.reduce((a,x)=>a+x.wav.frames,0),all.reduce((a,x)=>a+x.original.wav.frames,0)],[5,384000,312000]);
  A.deepEqual(issues,{errors:[],http:[],network:[],remoteArtifacts:[]});
  console.log(JSON.stringify({engine:ENGINE,version:b.version(),serve:process.env.QA_STATIC_DIR?'static':'source',modes,isolated,paired,issues,
   nativeDownloads:files.length,checkedPcmFrames:384000,uniquePcmFrames:312000,realDawVerified:false,physicalDeviceVerified:false,academicAcceptance:false}));
 }finally{
  try{await b?.close();}finally{
   try{if(host?.s.listening)await new Promise((yes,no)=>host.s.close(e=>e?no(e):yes()));}
   finally{if(temp)await fs.rm(temp,{recursive:true,force:true});}
  }
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
