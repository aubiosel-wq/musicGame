'use strict';
// Native M457 acceptance. Literal M441 vectors and file decoders are
// independent of the imported model; only the actual prepared ZIP bytes
// are copied from the app for offline comparison against these oracles.
const A=require('node:assert/strict'), fs=require('node:fs/promises'), P=require('node:path');
const {createHash}=require('node:crypto');
const {createServer}=require('node:http'), PW=require('playwright');
const ENGINE=process.env.QA_BROWSER||'chromium', RATE=48000, PAGE='/s06-production-handoff.html';
const FILES=['01-bed.mid','02-r2-take.wav','manifest.json'];
const ASSETS=['/src/hybrid-receiving-model.js','/src/hybrid-receiving-view.css','/src/hybrid-receiving-view.js'];
const IDS=['A','B','C'], DOMAINS=['midi','audio'], FIELDS=IDS.flatMap(id=>DOMAINS.map(d=>id+'-'+d));
const ORDER={guide:['base','midi','wav'],transfer:['wav','base','midi']};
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
 const q=window.m457qa={actions:[],effects:[],audio:[],urls:[],fallback:[]};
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
const odh=(p,k)=>p.locator('#odh-'+k);
const dGate=p=>odh(p,'dual-clock-open'),dPanel=p=>odh(p,'dual-clock-panel'),dc=(p,k)=>dPanel(p).locator('.odc-'+k);
const gate=p=>p.locator('#odc-hybrid-delivery-open'),panel=p=>p.locator('#odc-hybrid-delivery-panel'),hbd=(p,k)=>panel(p).locator('.hbd-'+k);
const head=p=>odh(p,'open').locator(':scope > summary');
const field=(p,k,f)=>hbd(p,k+'[data-hbd-field="'+f+'"]');
const dcField=(p,k,f)=>dc(p,k+'[data-odc-field="'+f+'"]');
const assets=(r,n=0)=>[...new Set(r.slice(n).filter(x=>x.startsWith('/src/hybrid-receiving-')))].sort();
const urls=p=>p.evaluate(()=>m457qa.urls.length);
async function fire(loc,mode){
 if(mode==='keyboard')return loc.press('Enter');
 const cls=(await loc.getAttribute('class'))??'',id=(await loc.getAttribute('id'))??'';
 if(/\b(?:hbr-|hbd-|odc-)/.test(cls)||['odc-hybrid-delivery-open','hbd-hybrid-receiving-open'].includes(id)){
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
async function childOpen(p,mode){
 const n=await urls(p);
 await fire(gate(p),mode);await hbd(p,'station').first().waitFor({state:'visible'});
 A.equal(await gate(p).getAttribute('aria-expanded'),'true');
 A.equal(await p.evaluate(()=>document.activeElement.id),'hbd-title');
 A.ok(await rGate(p).isHidden());A.ok(await rPanel(p).isHidden());
 A.equal(await urls(p),n,'opening must not create archive URL');
 for(const f of ['midiEnd','audioOrigin'])A.equal(await field(p,'current',f).getAttribute('data-hbd-value'),'');
 A.ok(await hbd(p,'check').isDisabled());A.ok(await hbd(p,'result').isHidden());A.ok(await hbd(p,'download').isHidden());
}
const rGate=p=>p.locator('#hbd-hybrid-receiving-open'),rPanel=p=>p.locator('#hbd-hybrid-receiving-panel');
const hbr=(p,k)=>rPanel(p).locator('.hbr-'+k);
const rField=(p,k,f)=>hbr(p,k+'[data-hbr-field="'+f+'"]');
const sealed=Object.freeze({midiEnd:'session-end',audioOrigin:'session-zero'});

function midi(b,c,ppq,foil){
 const shown=foil?1440-ppq:ppq;
 A.equal(b.length,119);A.equal(b.toString('ascii',0,4),'MThd');A.equal(b.toString('ascii',14,18),'MTrk');
 A.deepEqual([b.readUInt32BE(4),b.readUInt16BE(8),b.readUInt16BE(10),b.readUInt16BE(12),b.readUInt32BE(18)],[6,0,1,shown,97]);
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
  A.ok(tempo!==null,'tempo meta must be first');A.ok(status===0x90||status===0x80);
  const key=next(),velocity=next();A.ok(key<128);
  if(status===0x90){A.equal(velocity,64);A.ok(!open.has(key));open.set(key,tick);}
  else {A.equal(velocity,0);A.ok(open.has(key));const on=open.get(key);A.ok(tick>on);notes.push([key,on,tick]);open.delete(key);}
  events++;
 }
 const scale=ppq/480,byStart=(a,b)=>a[1]-b[1]||a[0]-b[0];
 A.equal(end,c.end[scale-1]);
 A.deepEqual(notes.sort(byStart),c.notes.map((n,i)=>[n,Math.floor(i/2)*240*scale,(Math.floor(i/2)*240+(i<8?192:240))*scale]).sort(byStart));
 const frame=t=>{const n=t*tempo*RATE/(shown*1000000);A.ok(Number.isInteger(n));return n;};
 const endFrame=frame(end);A.equal(endFrame,c.frames*(ppq/shown));
 if(!foil)A.equal(crcHex(b),c.midiCRC[scale-1]);
 return {ppq:shown,tempo,eotFrame:endFrame,notes:notes.map(([m,a,z])=>[m,frame(a),frame(z)]),sha256:sha(b)};
}
function pcm(c){
 const a=new Float32Array(c.frames);
 for(const [on,n,key] of c.take){
  const hz=440*Math.pow(2,(key-69)/12);
  for(let i=0;i<n;i++){
   const t=i/RATE,x=2*Math.PI*hz*t,ramp=Math.min(i/96,(n-i)/240,1);
   a[on+i]+=.14*ramp*(Math.sin(x)+.28*Math.sin(2*x)+.11*Math.sin(3*x));
  }
 }
 return Int16Array.from(a,x=>Math.floor(x*32768+.5));
}
const PCM=Object.fromEntries(Object.entries(LAB).map(([id,c])=>[id,pcm(c)]));
function wav(b,c,independent,foil){
 const start=foil?c.take[0][0]:0,frames=c.frames-start;
 A.equal(b.length,44+2*frames);
 const u16=i=>b.readUInt16LE(i),u32=i=>b.readUInt32LE(i);
 A.deepEqual([b.toString('ascii',0,4),b.toString('ascii',8,16),b.toString('ascii',36,40)],['RIFF','WAVEfmt ','data']);
 A.deepEqual([u32(4),u32(16),u16(20),u16(22),u32(24),u32(28),u16(32),u16(34),u32(40)],[b.length-8,16,1,1,RATE,RATE*2,2,16,frames*2]);
 let peak=0,first=-1,last=-1;
 for(let i=0;i<frames;i++){
  const y=b.readInt16LE(44+2*i),x=independent[start+i];
  if(y!==x)throw Error('PCM16 mismatch at actual frame '+i+' (source '+(start+i)+'): '+y+' != '+x);
  if(y){if(first<0)first=i;last=i;peak=Math.max(peak,Math.abs(y));}
 }
 A.deepEqual([first,last,peak],[c.first-start,c.last-start,5100]);
 if(!foil)A.deepEqual([crcHex(b),sha(b)],[c.waveCRC,c.waveSHA]);
 return {rate:RATE,frames,firstNonzero:first,lastNonzero:last,peak,pcmSHA:sha(b.subarray(44)),sha256:sha(b)};
}
function actualPackets(copies,id,ppq){
 const caseInfo=LAB[id],packets=[];
 A.deepEqual(copies.map(x=>x[0]),IDS);
 for(const [k,encoded] of copies){
  const raw=Buffer.from(encoded,'base64'),map=unzip(raw),kind=ORDER[id][IDS.indexOf(k)];
  const m=map.get(FILES[0]),w=map.get(FILES[1]),manifestBytes=map.get(FILES[2]);
  packets.push({k,kind,m,w,manifestBytes,midi:midi(m,caseInfo,ppq,kind==='midi'),wav:wav(w,caseInfo,PCM[id],kind==='wav'),
   rawSHA:sha(raw),archiveByteLength:raw.length});
 }
 const b=packets.find(x=>x.kind==='base'),m=packets.find(x=>x.kind==='midi'),w=packets.find(x=>x.kind==='wav');
 for(const x of packets)A.ok(b.manifestBytes.equals(x.manifestBytes),'manifest bytes changed');
 A.equal(new Set(packets.map(x=>x.rawSHA)).size,3);
 const altered=Buffer.from(b.m);altered.writeUInt16BE(1440-ppq,12);
 A.ok(altered.equals(m.m),'MIDI foil changed more than the division');
 A.ok(b.w.equals(m.w)&&b.m.equals(w.m),'single-domain foil changed the other domain');
 A.ok(b.w.subarray(44+caseInfo.take[0][0]*2).equals(w.w.subarray(44)),'WAV foil changed the retained samples');
 const manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b.manifestBytes));
 const expected={schema:'overtone.hybrid-delivery.v1',caseId:id,revision:'r2',placement:caseInfo.shift,permission:'handoff',bundle:'both',
  upstreamMethod:'event-reading',tempo:caseInfo.tempo,ppq,rate:RATE,channels:1,bitsPerSample:16,encoding:'pcm-s16le',originFrame:0,frames:caseInfo.frames,
  endFrameExclusive:caseInfo.frames,midiEndTick:caseInfo.end[ppq/480-1],lastNoteTick:ppq*2.5,noteCount:10,firstTakeFrame:caseInfo.take[0][0],takeEndFrame:caseInfo.authoredEnd,
  takeEvents:caseInfo.take.map(([at,length,midi])=>({midi,at,length})),
  files:[{role:'editable-bed-midi',file:FILES[0],byteLength:b.m.length},{role:'approved-r2-pcm',file:FILES[1],byteLength:b.w.length}]};
 for(const [key,value] of Object.entries(expected))A.deepEqual(manifest[key],value,'base manifest '+key);
 return packets.map(({m,w,manifestBytes,...x})=>({...x,manifestByteLength:manifestBytes.length,manifestSHA:sha(manifestBytes)}));
}

async function writePackaging(p,f,v,mode){
 await fire(field(p,'station',f),mode);
 await fire(field(p,'option',f).and(hbd(p,'option[data-hbd-value="'+v+'"]')),mode);
 await fire(field(p,'write',f),mode);
 A.equal(await field(p,'current',f).getAttribute('data-hbd-value'),v);
 A.ok(await rGate(p).isHidden());A.ok(await rPanel(p).isHidden());
}
async function passPackaging(p,mode){
 await fire(hbd(p,'check'),mode);
 A.equal(await hbd(p,'result').getAttribute('data-hbd-outcome'),'pass');
 A.ok(await hbd(p,'download').isEnabled(),'normal explicit M456 download not offered');
 A.ok(await rGate(p).isEnabled()&&await rGate(p).isVisible());
}
async function noOutput(p,dls){
 await settle(p);
 const q=await p.evaluate(()=>m457qa.urls);
 A.deepEqual(q,[],'an in-memory exercise created an external file URL');
 A.deepEqual(dls,[],'a receiving action initiated a download');
}
async function prepareParent(p,host,id,ppq,mode,requests,dls,{cold=false,drill=false}={}){
 if(cold){
  await navigate(p,host,mode,mode==='touch'?'#hbd-hybrid-receiving-open':'#hbd-hybrid-receiving-panel');
  A.deepEqual(assets(requests),[],'direct hash preloaded receiving modules');
  A.equal(await rPanel(p).count(),0);
 }
 if(drill)await approve(p,id,mode,'r1');
 const proof=await approve(p,id,mode);
 await dualOpen(p,mode);await writeClock(p,id,ppq,mode,drill);
 if(drill){
  await fire(dc(p,'check'),mode);A.equal(await dc(p,'receipt').getAttribute('data-odc-outcome'),'retry');
  A.ok(await gate(p).isHidden());A.equal(await rPanel(p).count(),0);
  await dcWrite(p,'tempo',LAB[id].tempo,mode);
 }
 await passClock(p,mode);await childOpen(p,mode);
 await writePackaging(p,'midiEnd',drill?'last-note':sealed.midiEnd,mode);
 await writePackaging(p,'audioOrigin',sealed.audioOrigin,mode);
 if(drill){
  await fire(hbd(p,'check'),mode);A.equal(await hbd(p,'result').getAttribute('data-hbd-outcome'),'retry');
  A.ok(await rGate(p).isHidden()&&await rGate(p).isDisabled());
  // A forged visible element and label still lacks the private approval.
  const mark=requests.length;
  await rGate(p).evaluate(e=>{e.hidden=false;e.disabled=false;e.closest('.hbd-result').dataset.hbdOutcome='pass';});
  await fire(rGate(p),mode);await settle(p);
  A.ok(await rPanel(p).isHidden());A.deepEqual(assets(requests,mark),[]);
  await writePackaging(p,'midiEnd',sealed.midiEnd,mode);
  await hbd(p,'check').evaluate(e=>e.click());await settle(p);
  A.ok(await rGate(p).isHidden(),'synthetic packaging grade authorized receiving');
 }
 await passPackaging(p,mode);
 if(drill){
  A.deepEqual(assets(requests),[],'packaging pass preloaded receiving modules');
  await rGate(p).evaluate(e=>e.click());await settle(p);
  A.ok(await rPanel(p).isHidden(),'synthetic receiving opener mounted');
  A.deepEqual(assets(requests),[]);
 }
 await noOutput(p,dls);
 return proof;
}
async function openReceiving(p,mode,requests){
 await fire(rGate(p),mode);await hbr(p,'station').first().waitFor({state:'visible'});
 A.equal(await rGate(p).getAttribute('aria-expanded'),'true');
 A.equal(await rPanel(p).getAttribute('aria-busy'),null);
 A.equal(await p.evaluate(()=>document.activeElement.id),'hbr-title');
 A.deepEqual(assets(requests),ASSETS);
 A.deepEqual(await hbr(p,'station').evaluateAll(ns=>ns.map(n=>n.dataset.hbrField).sort()),[...FIELDS].sort());
 A.deepEqual(await hbr(p,'tray').evaluateAll(ns=>ns.map(n=>n.dataset.hbrPacket)),IDS);
 for(const f of FIELDS)A.equal(await rField(p,'current',f).getAttribute('data-hbr-value'),'');
 A.ok(await hbr(p,'check').isDisabled()&&await hbr(p,'result').isHidden());
 A.equal(await rPanel(p).locator('input[type=file],audio,video,a[download]').count(),0);
}
async function geometry(p,mode){
 const g=await rPanel(p).evaluate(e=>{
  const rects=[...e.querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>{const r=b.getBoundingClientRect();return [r.width,r.height];});
  const perspective=[...e.querySelectorAll('*')].map(n=>parseFloat(getComputedStyle(n).perspective)).filter(v=>v>0);
  return {width:innerWidth,body:document.documentElement.scrollWidth,rects,perspective,forced:matchMedia('(forced-colors: active)').matches};
 });
 A.deepEqual([g.width,g.body,g.forced],mode==='touch'?[320,320,false]:[264,264,true]);
 A.ok(g.rects.length>=10);
 A.ok(g.rects.every(([w,h])=>w>=43.99&&h>=43.99),'child target width/height below 44: '+JSON.stringify(g.rects));
 if(mode==='touch')A.ok(g.perspective.length,'no genuine perspective scene');
 else A.deepEqual(g.perspective,[],'forced/noCanvas path retained projected depth');
 return {width:g.width,forced:g.forced,min:Math.min(...g.rects.flat()),perspective:g.perspective};
}
async function selectEvidence(p,f,mode){
 await fire(rField(p,'station',f),mode);
 if(mode==='keyboard')A.ok(await rField(p,'option',f).first().evaluate(e=>e===document.activeElement));
}
async function compareEvidence(p,packet,guideFrame,mode){
 const k=packet.k;await selectEvidence(p,k+'-midi',mode);
 const box=hbr(p,'evidence');
 A.ok(await box.isVisible());A.equal(await box.getAttribute('data-hbr-packet'),k);
 for(const [key,value] of [['ppq',packet.midi.ppq],['eot-frame',packet.midi.eotFrame],['wav-frames',packet.wav.frames],
  ['first-nonzero',packet.wav.firstNonzero],['last-nonzero',packet.wav.lastNonzero],['manifest-bytes',packet.manifestByteLength],['archive-bytes',packet.archiveByteLength]]){
  A.equal(await box.getAttribute('data-hbr-'+key),String(value),'rendered evidence '+k+' '+key);
 }
 const details=hbr(p,'events');
 if(await details.getAttribute('open')===null)await fire(details.locator(':scope > summary'),mode);
 A.equal(await details.getAttribute('open'),'');A.ok(await hbr(p,'note').first().isVisible());
 A.deepEqual(await hbr(p,'note').evaluateAll(ns=>ns.map(n=>[n.dataset.hbrMidi,n.dataset.hbrStartFrame,n.dataset.hbrEndFrame].map(Number))),packet.midi.notes);
 const timeline=hbr(p,'timeline');
 A.equal(await timeline.getAttribute('data-hbr-session-end'),String(guideFrame));
 A.ok(Number(await timeline.getAttribute('data-hbr-axis-end'))>=Math.max(guideFrame,packet.midi.eotFrame,packet.wav.frames),'overhanging packet timeline was clipped');
}
async function writeReceiving(p,f,v,mode,{prior=null}={}){
 const old=await rField(p,'current',f).getAttribute('data-hbr-value');
 await selectEvidence(p,f,mode);
 const option=rField(p,'option',f).and(hbr(p,'option[data-hbr-value="'+v+'"]'));
 await fire(option,mode);A.equal(await option.getAttribute('aria-pressed'),'true');
 A.equal(await rField(p,'current',f).getAttribute('data-hbr-value'),old,'preview modified gradeable state');
 if(prior!==null)A.equal(await hbr(p,'result').getAttribute('data-hbr-outcome'),prior,'preview changed prior graded receipt');
 await fire(rField(p,'write',f),mode);
 A.equal(await rField(p,'current',f).getAttribute('data-hbr-value'),v);
 A.ok(await hbr(p,'result').isHidden(),'write failed to invalidate prior grade');
 if(mode==='keyboard'){
  const next=await hbr(p,'current').evaluateAll(nodes=>nodes.find(n=>!n.dataset.hbrValue)?.dataset.hbrField??null);
  A.ok(await (next?rField(p,'station',next):hbr(p,'check')).evaluate(e=>e===document.activeElement),'write lost keyboard focus');
 }
}
async function grade(p,mode,values){
 await fire(hbr(p,'check'),mode);
 const r=hbr(p,'result');
 A.ok(await r.isVisible());A.equal(await r.getAttribute('data-hbr-outcome'),values.every(Boolean)?'pass':'retry');
 const checks=await Promise.all(FIELDS.map(f=>rField(p,'score',f).getAttribute('data-hbr-correct')));
 A.deepEqual(checks,values.map(String),'independent six field grade');
 if(!values.every(Boolean))A.ok(await hbr(p,'disposition').isHidden(),'prior acceptance language survived a wrong check');
 if(mode==='keyboard')A.ok(await r.evaluate(e=>e===document.activeElement),'grade lost focus');
}
async function closeReceiving(p,mode){
 await fire(hbr(p,'close'),mode);
 A.ok(await rPanel(p).isHidden());
 A.equal(await hbr(p,'station').count(),0);
 A.equal(await rGate(p).getAttribute('aria-expanded'),'false');
 A.ok(await rGate(p).evaluate(e=>e===document.activeElement),'closure failed to return opener focus');
 A.ok(await hbd(p,'download').isEnabled(),'receiving changed M456 download availability');
}
async function witnesses(p,proof,id,ppq){
 // This creates a separate same-proof witness through the served module,
 // after a successful genuine entry. It does not disclose UI authorization.
 const copies=await p.evaluate(async({proof,clock,delivery})=>{
  const m=await import('/src/hybrid-receiving-model.js');
  const prepared=await m.prepareHybridReceiving(JSON.parse(proof),clock,delivery);
  if(!prepared)throw Error('model witness could not prepare accepted package');
  return ['A','B','C'].map(k=>{
   const bytes=m.copyHybridReceivingPacket(prepared,k);
   if(!(bytes instanceof Uint8Array))throw Error('expected detached Uint8Array '+k);
   let s='';
   for(let i=0;i<bytes.length;i+=0x2000)s+=String.fromCharCode(...bytes.subarray(i,i+0x2000));
   return [k,btoa(s)];
  });
 },{proof,clock:{tempo:LAB[id].tempo,division:ppq===480?'480':'960-scaled',take:'preserve'},delivery:sealed});
 return actualPackets(copies,id,ppq);
}
async function exercise(p,id,ppq,mode,requests,dls,proof,{
 earlyReject=false,checkUpstream=false
}={}){
 await openReceiving(p,mode,requests);
 const geom=await geometry(p,mode), packets=await witnesses(p,proof,id,ppq);
 for(const x of packets)await compareEvidence(p,x,LAB[id].frames,mode);
 const expected=FIELDS.map(f=>{
  const x=packets.find(k=>k.k===f[0]);
  return (x.kind==='midi'&&f.endsWith('-midi'))||(x.kind==='wav'&&f.endsWith('-audio'))?'mismatch':'match';
 });
 A.ok(await hbr(p,'check').isDisabled());
 if(earlyReject){
  await hbr(p,'check').evaluate(e=>{e.disabled=false;});await fire(hbr(p,'check'),mode);
  A.ok(await hbr(p,'result').isHidden(),'forged check on incomplete draft granted grade');
  await hbr(p,'check').evaluate(e=>{e.disabled=true;});
 }
 for(let i=0;i<FIELDS.length;i++)await writeReceiving(p,FIELDS[i],expected[i]==='match'?'mismatch':'match',mode);
 await hbr(p,'check').evaluate(e=>e.click());await settle(p);A.ok(await hbr(p,'result').isHidden(),'synthetic check accepted');
 await grade(p,mode,FIELDS.map(()=>false));
 for(let i=0;i<FIELDS.length;i++){
  await writeReceiving(p,FIELDS[i],expected[i],mode,{prior:'retry'});
  await grade(p,mode,FIELDS.map((_,j)=>j<=i));
 }
 const passPacket=IDS[ORDER[id].indexOf('base')],held=IDS.filter(x=>x!==passPacket).join('、');
 A.ok(await hbr(p,'disposition').isVisible());
 const decision=await hbr(p,'disposition').textContent();
 A.ok(decision.includes('接收：'+passPacket+'。')&&decision.includes('暂缓：'+held+'。'),decision);
 await noOutput(p,dls);A.equal(await odh(p,'receipt').inputValue(),proof);
 const oldOk=await hbd(p,'result').getAttribute('data-hbd-outcome');A.equal(oldOk,'pass');
 await closeReceiving(p,mode);
 if(checkUpstream){
  await openReceiving(p,mode,requests);
  // Actual edit, then undo, cannot restore a stale passed packaging lease.
  await writePackaging(p,'midiEnd','last-note',mode);
  await writePackaging(p,'midiEnd',sealed.midiEnd,mode);
  A.ok(await rPanel(p).isHidden()&&await rGate(p).isHidden());
  await passPackaging(p,mode);await openReceiving(p,mode,requests);await closeReceiving(p,mode);
 }
 await noOutput(p,dls);
 return {id,ppq,geom,packets,sixIndependent:true,upstreamEditRevoked:checkUpstream,freshMount:checkUpstream};
}

async function pending(p,host,mode,requests,dls){
 await prepareParent(p,host,'guide',480,mode,requests,dls,{cold:true});
 A.deepEqual(assets(requests),[]);
 const filter='**/src/hybrid-receiving-view.js';let seen,allow,timer;
 const started=new Promise(r=>{seen=r;}),allowed=new Promise(r=>{allow=r;});
 const hold=async r=>{seen();await allowed;return r.fallback();};
 await p.route(filter,hold);
 try{
  await fire(rGate(p),mode);
  await Promise.race([started,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('no genuine receiving module request')),6000);})]);
  A.equal(await rPanel(p).getAttribute('aria-busy'),'true');
  // Numerically identical parent draft; a new accepted grade still revokes the old epoch.
  await passPackaging(p,mode);
  A.ok(await rPanel(p).isHidden()&&await rGate(p).isVisible());
  const response=p.waitForResponse(r=>r.url().endsWith('/src/hybrid-receiving-view.js'));
  allow();A.equal((await response).status(),200);
  await p.evaluate(async()=>{await import('/src/hybrid-receiving-view.js');});
  await settle(p);
  A.ok(await rPanel(p).isHidden());A.equal(await hbr(p,'station').count(),0,'retired receiving module mounted');
  await noOutput(p,dls);
  await openReceiving(p,mode,requests);await closeReceiving(p,mode);
 }finally{clearTimeout(timer);allow();await p.unroute(filter,hold);}
 // Isolate the already-loaded model's byte-preparation race as well. The
 // app still creates and reads the real Blob; only its completion is held.
 await p.evaluate(()=>{
  const original=Blob.prototype.arrayBuffer;
  const state=window.m457delay={armed:true,started:0,finished:0};
  const paused=new Promise(r=>{state.release=r;});
  Blob.prototype.arrayBuffer=async function(...args){
   if(!state.armed||this.type!=='application/zip')return original.apply(this,args);
   state.armed=false;state.started++;
   const buf=await original.apply(this,args);
   await paused;state.finished++;return buf;
  };
  state.restore=()=>{Blob.prototype.arrayBuffer=original;};
 });
 try{
  await fire(rGate(p),mode);await until(p,()=>m457delay.started===1);
  A.equal(await rPanel(p).getAttribute('aria-busy'),'true');
  await writePackaging(p,'midiEnd','last-note',mode);
  await writePackaging(p,'midiEnd',sealed.midiEnd,mode);
  A.ok(await rPanel(p).isHidden()&&await rGate(p).isHidden());
  await p.evaluate(()=>m457delay.release());await until(p,()=>m457delay.finished===1);await settle(p);
  A.ok(await rPanel(p).isHidden());A.equal(await hbr(p,'station').count(),0,'retired byte preparation mounted');
  await passPackaging(p,mode);
  await openReceiving(p,mode,requests);await closeReceiving(p,mode);
 }finally{await p.evaluate(()=>{m457delay.release();m457delay.restore();});}
 await noOutput(p,dls);
 return {sameDraftRecheckRevoked:true,realResponse:200,bytePreparationRevoked:true,freshOpenAfterBothRevocations:true};
}

async function createContext(b,host,mode,issues,{isolated=false}={}){
 const width=mode==='touch'?320:264,forced=mode==='keyboard';
 const ctx=await b.newContext({viewport:{width,height:760},hasTouch:mode==='touch',forcedColors:forced?'active':'none',
  reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:false});
 const p=await ctx.newPage(),requests=[],dls=[];
 p.setDefaultTimeout(8500);
 p.on('download',d=>dls.push(d.suggestedFilename()));
 p.on('pageerror',e=>issues.errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error'||/ResizeObserver loop/i.test(m.text()))issues.errors.push(m.text());});
 p.on('response',r=>{if(r.status()>=400)issues.http.push([r.status(),r.url()]);});
 try{
  await ctx.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());requests.push(u.pathname);
   if(u.origin!==host.origin||!['GET','HEAD'].includes(req.method())){issues.network.push([req.method(),req.url()]);return r.abort();}
   if(u.protocol==='blob:'||req.resourceType()==='media'||/\.(mid|zip|wav|flac|mp3|ogg|mp4|webm)$/i.test(u.pathname))issues.remoteArtifacts.push(req.url());
   return r.continue();
  });
  await p.addInitScript(instrument,forced);
  let race=null,cases=[];
  if(isolated)race=await pending(p,host,mode,requests,dls);
  else{
   const ppq=mode==='touch'?480:960;
   const g=await prepareParent(p,host,'guide',ppq,mode,requests,dls,{cold:true,drill:true});
   cases.push(await exercise(p,'guide',ppq,mode,requests,dls,g,{earlyReject:true}));
   const p2=1440-ppq,t=await prepareParent(p,host,'transfer',p2,mode,requests,dls);
   cases.push(await exercise(p,'transfer',p2,mode,requests,dls,t,{checkUpstream:true}));
  }
  const witness=await p.evaluate(()=>{
   const q=m457qa,actions=q.actions.filter(([,n])=>n.includes('hbr-')||n==='hbd-hybrid-receiving-open');
   return {effects:q.effects,audio:q.audio,storage:[localStorage.length,sessionStorage.length,document.cookie],urls:q.urls,
    actions:actions.length,keyboard:actions.filter(([e,,key])=>e==='keydown'&&key==='Enter').length,
    touches:actions.filter(([e])=>e==='touchstart').length,forced:matchMedia('(forced-colors: active)').matches,noCanvas:q.fallback.length};
  });
  A.deepEqual([witness.effects,witness.audio,witness.storage,witness.urls,dls],[[],[],[0,0,''],[],[]]);
  A.equal(witness.forced,forced);if(forced)A.ok(witness.noCanvas>0,'noCanvas fixture did not block lesson canvas');
  if(!isolated){
   if(forced)A.ok(witness.keyboard>=60&&witness.touches===0);
   else A.ok(witness.touches>=60);
  }
  const n=requests.length;
  A.equal((await p.reload())?.status(),200);await until(p,()=>document.querySelector('#hf-B')?.options.length>1);
  A.equal(await odh(p,'open').getAttribute('open'),null);
  A.equal(await rPanel(p).count(),0);A.deepEqual(assets(requests,n),[]);await noOutput(p,dls);
  return {mode,viewport:width,forced,cases,race,trustedActions:witness.actions,trustedEnter:witness.keyboard,trustedTouch:witness.touches,
   audioStarts:witness.audio.length,objectURLs:witness.urls.length,downloads:dls.length,effectCount:witness.effects.length,coldReload:true};
 }finally{await ctx.close();}
}
(async()=>{
 let host,b;
 try{
  host=await server();b=await PW[ENGINE].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   args:ENGINE==='chromium'?['--disable-dev-shm-usage']:[]});
  const issues={errors:[],http:[],network:[],remoteArtifacts:[]},modes=[];
  for(const mode of ['touch','keyboard']){
   try{modes.push(await createContext(b,host,mode,issues));}
   catch(e){e.message=ENGINE+'/'+mode+': '+e.message;throw e;}
  }
  const isolated=await createContext(b,host,'keyboard',issues,{isolated:true});
  const scenarios=modes.flatMap(x=>x.cases),packets=scenarios.flatMap(x=>x.packets);
  const pcmFrames=packets.reduce((n,x)=>n+x.wav.frames,0);
  A.deepEqual([scenarios.length,packets.length,pcmFrames],[4,12,883248]);
  for(const id of ['guide','transfer']){
   const byKind=k=>scenarios.filter(x=>x.id===id).map(x=>x.packets.find(y=>y.kind===k));
   for(const kind of ['base','wav']){
    const [a,z]=byKind(kind);A.equal(a.wav.sha256,z.wav.sha256);
   }
  }
  A.deepEqual(issues,{errors:[],http:[],network:[],remoteArtifacts:[]});
  console.log(JSON.stringify({engine:ENGINE,version:b.version(),serve:process.env.QA_STATIC_DIR?'static':'source',modes,isolated,
   verifiedPackets:packets.length,checkedPcmFrames:pcmFrames,allCrcValid:true,unchangedManifestAcrossEachTriplet:true,
   syntheticOnly:true,actualBrowser:true,realDawVerified:false,physicalDeviceVerified:false,academicAcceptance:false,issues}));
 }finally{
  try{await b?.close();}
  finally{if(host?.s.listening)await new Promise((yes,no)=>host.s.close(e=>e?no(e):yes()));}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
