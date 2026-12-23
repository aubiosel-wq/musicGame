'use strict';
// Independent M443 acceptance. Golden notes and arithmetic live here, not in
// imported app code. Check the native download bytes, not the page's summary.
const A=require('node:assert/strict'), fs=require('node:fs/promises'), path=require('node:path');
const {createHash}=require('node:crypto');
const {tmpdir}=require('node:os'), {createServer}=require('node:http'), PW=require('playwright');
const engine=process.env.QA_BROWSER||'chromium', RATE=48000, DELAY=7200, SEND=.25;
const PAGE='/s06-production-handoff.html';
const FILES=['01-bed.wav','02-half-dry.wav','03-wet-return.wav','04-half-master.wav','manifest.json'];
const ROLES=['bed','half-dry','wet-return','half-master'];
const ASSETS=['/src/mix-exchange-model.js','/src/mix-exchange-view.css','/src/mix-exchange-view.js'];
A.ok(['chromium','webkit'].includes(engine));
const LAB={
  guide:{frames:72000,shift:960,route:'post',dryEnd:56400,wetEnd:63600,
    bed:[[0,9600,48],[0,9600,55],[12000,9600,53],[12000,9600,57],[24000,9600,55],[24000,9600,59],[36000,9600,48],[36000,9600,55],[48000,12000,48],[48000,12000,60]],
    take:[[12096,7300,72],[23880,7800,74],[36220,6200,76],[48000,8400,67]]},
  transfer:{frames:84000,shift:-720,route:'pre',dryEnd:67320,wetEnd:74520,
    bed:[[0,11520,52],[0,11520,59],[14400,11520,48],[14400,11520,55],[28800,11520,50],[28800,11520,57],[43200,11520,52],[43200,11520,59],[57600,14400,52],[57600,14400,64]],
    take:[[14280,8560,67],[29040,7120,66],[43116,8280,64],[57720,9600,71]]},
};
const correct={dry:'half-dry',wet:'wet-return',alignment:'session-zero',gain:'preserve'};
const CRC=Uint32Array.from({length:256},(_,i)=>{
  for(let j=0;j<8;j++)i=(i&1)?(i>>>1)^0xedb88320:i>>>1;
  return i;
});
function crc32(a){
  let crc=0xffffffff;
  for(const v of a)crc=(crc>>>8)^CRC[(crc^v)&255];
  return (crc^0xffffffff)>>>0;
}
function readStoredZip(zip){
  A.ok(Buffer.isBuffer(zip)&&zip.length>=22&&zip.length<1e6,'expected bounded ZIP');
  const end=zip.length-22, u16=i=>zip.readUInt16LE(i), u32=i=>zip.readUInt32LE(i);
  A.equal(u32(end),0x06054b50);A.deepEqual([u16(end+4),u16(end+6),u16(end+8),u16(end+10),u16(end+20)],[0,0,5,5,0]);
  const dir=u32(end+16), len=u32(end+12);
  A.equal(dir+len,end,'central directory bounds');
  const found=new Map(), decoder=new TextDecoder('utf-8',{fatal:true});
  let pos=dir, next=0;
  for(const wanted of FILES){
    A.ok(pos+46<=end);A.equal(u32(pos),0x02014b50);
    const flags=u16(pos+8),method=u16(pos+10), crc=u32(pos+16), n=u32(pos+20),
      names=u16(pos+28), x=u16(pos+30), comment=u16(pos+32), local=u32(pos+42);
    A.equal(method,0,'nonstored ZIP entry');A.ok(flags===0 || flags===0x0800,'unsupported ZIP flags');
    A.equal(u32(pos+24),n); A.equal(u16(pos+34),0);A.equal(comment,0);A.equal(x,0);
    A.ok(pos+46+names<=end);A.ok(n>0&&n<1e6);
    const name=decoder.decode(zip.subarray(pos+46,pos+46+names));
    A.equal(name,wanted,'unexpected entry order, name, or duplicate');
    A.equal(local,next,'local ranges have gap, overlap or nonzero start');
    A.ok(local+30+names+n<=dir,'local file extends into central directory');
    A.equal(u32(local),0x04034b50);
    A.deepEqual([u16(local+6),u16(local+8),u32(local+14),u32(local+18),u32(local+22),u16(local+26),u16(local+28)],[flags,method,crc,n,n,names,0]);
    const begin=local+30+names;
    A.equal(decoder.decode(zip.subarray(local+30,begin)),name,'local/central filename mismatch');
    const bytes=zip.subarray(begin,begin+n);
    A.equal(crc32(bytes),crc,'CRC mismatch in downloaded '+name);
    found.set(name,bytes); next=begin+n; pos+=46+names;
  }
  A.equal(next,dir);A.equal(pos,end);A.equal(found.size,5);
  return found;
}
function readWave(wav,frames){
  const u16=i=>wav.readUInt16LE(i),u32=i=>wav.readUInt32LE(i);
  A.equal(wav.length,44+2*frames);
  A.equal(wav.toString('ascii',0,4),'RIFF');A.equal(u32(4),wav.length-8);
  A.equal(wav.toString('ascii',8,16),'WAVEfmt ');
  A.deepEqual([u32(16),u16(20),u16(22),u32(24),u32(28),u16(32),u16(34)],[16,1,1,RATE,2*RATE,2,16]);
  A.equal(wav.toString('ascii',36,40),'data');A.equal(u32(40),frames*2);
  return i=>wav.readInt16LE(44+i*2);
}
function goldenStem(rows,frames,take){
  const a=new Float32Array(frames);
  for(const [on,count,key] of rows){
    const hz=440*2**((key-69)/12);
    for(let i=0;i<count;i++){
      const x=(i/RATE)*hz*2*Math.PI, envelope=Math.min(1,i/96,(count-i)/240);
      const v=take?.14*(Math.sin(x)+.28*Math.sin(2*x)+.11*Math.sin(3*x)):.10*Math.sin(x);
      a[on+i]+=v*envelope;
    }
  }
  return a;
}
function inspectPCM(found,c){
  const streams=FILES.slice(0,4).map(name=>readWave(found.get(name),c.frames));
  const bed=goldenStem(c.bed,c.frames,false), take=goldenStem(c.take,c.frames,true);
  const w=c.route==='post'?.5*SEND:SEND;
  const state=Array.from({length:4},()=>({first:null,last:null,expectedFirst:null,expectedLast:null,peakLSB:0,errLSB:0}));
  let closure=0;
  for(let i=0;i<c.frames;i++){
    const B=bed[i],T=take[i]*.5,W=i>=DELAY?take[i-DELAY]*w:0;
    const ideal=[B,T,W,Math.fround(B+T+W)];
    const bytes=streams.map(s=>s(i));
    closure=Math.max(closure,Math.abs(bytes[3]-bytes[0]-bytes[1]-bytes[2]));
    for(let n=0;n<4;n++){
      const info=state[n], x=bytes[n], error=Math.abs(ideal[n]*32768-x);
      info.errLSB=Math.max(info.errLSB,error);
      info.peakLSB=Math.max(info.peakLSB,Math.abs(x));
      if(x!==0){info.first??=i;info.last=i;}
      if(Math.round(ideal[n]*32768)!==0){info.expectedFirst??=i;info.expectedLast=i;}
    }
  }
  for(const [n,v] of state.entries()){
    A.ok(v.errLSB<=.500001,`${ROLES[n]} waveform/rounding mismatch: ${v.errLSB} LSB`);
    A.ok(v.first!==null&&v.last>v.first&&v.peakLSB<16384,'silent, empty, clipping, or normalized stem');
  }
  A.ok(closure<=2,'reconstruction residual exceeds 2 PCM16 LSB');
  A.ok(state[1].first>=c.take[0][0]&&state[1].last<c.dryEnd,'dry take shifted/trimmed');
  A.ok(state[2].first>=c.take[0][0]+DELAY&&state[2].last<c.wetEnd,'return shifted/trimmed');
  for(const info of state) A.deepEqual([info.first,info.last],[info.expectedFirst,info.expectedLast],'quantized signal boundaries do not match common timeline');
  return {frames:c.frames,samples:4*c.frames,closureLSB:closure,stems:state};
}
async function server(){
  const root=await fs.realpath(process.env.QA_STATIC_DIR||process.env.QA_APP_ROOT||path.resolve(__dirname,'..'));
  const mimes={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
  const s=createServer(async(req,res)=>{
    try{
      if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
      const uri=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      if(uri==='/favicon.ico')return res.writeHead(204).end();
      const full=await fs.realpath(path.resolve(root,'.'+uri));
      if(!full.startsWith(root+path.sep))return res.writeHead(404).end();
      const data=await fs.readFile(full);
      return res.writeHead(200,{'Content-Type':mimes[path.extname(full)]||'application/octet-stream','Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:data);
    }catch{if(!res.headersSent)res.writeHead(404);res.end();}
  });
  const port=Number(process.env.QA_PORT||0);A.ok(Number.isInteger(port)&&port>=0&&port<=65535);
  await new Promise((yes,no)=>s.once('error',no).listen(port,'127.0.0.1',yes));
  return {s,url:'http://127.0.0.1:'+s.address().port+PAGE};
}
function instrument(noCanvas){
  const Q=window.m443qa={actions:[], effects:[],audio:[],urls:[]};
  if(noCanvas){
    const orig=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){
      return ['odh-canvas','sdp-canvas','mxe-canvas'].includes(this.id)?null:orig.apply(this,args);
    };
  }
  for(const type of ['keydown','touchstart','click','change'])
    document.addEventListener(type,e=>{if(e.isTrusted)Q.actions.push([type,e.target.closest?.('[id]')?.id||'',e.key||'']);},{capture:true,passive:true});
  function track(proto,keys){
    for(const k of keys)if(typeof proto?.[k]==='function'){
      const saved=proto[k];
      proto[k]=function(...args){Q.effects.push(k);return saved.apply(this,args);};
    }
  }
  track(Storage.prototype,['setItem','removeItem','clear']);
  track(History.prototype,['pushState','replaceState']);
  track(window.IDBFactory?.prototype,['open','deleteDatabase']);
  track(HTMLMediaElement.prototype,['play']);
  track(window.Navigator?.prototype,['sendBeacon']);
  track(navigator.mediaDevices,['getUserMedia']);
  for(const key of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext','Audio']){
    const f=window[key];
    if(typeof f==='function')window[key]=new Proxy(f,{construct(t,a,n){Q.audio.push(key);return Reflect.construct(t,a,n);}});
  }
  const create=URL.createObjectURL.bind(URL), revoke=URL.revokeObjectURL.bind(URL);
  URL.createObjectURL=blob=>{const u=create(blob);Q.urls.push(['create',u,blob.size,blob.type]);return u;};
  URL.revokeObjectURL=u=>{Q.urls.push(['revoke',u]);return revoke(u);};
}
const odh=(p,k)=>p.locator('#odh-'+k), sdp=(p,k)=>p.locator('#sdp-'+k), mxe=(p,k)=>p.locator('#mxe-'+k);
const launcher=p=>sdp(p,'mix-exchange-open'), head=p=>odh(p,'open').locator(':scope > summary');
const until=(p,f,args)=>p.waitForFunction(f,args,{timeout:8500,polling:'raf'});
const fire=(l,mode)=>mode==='touch'?l.tap():l.press('Enter');
const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const currentUploads=p=>p.evaluate(()=>m443qa.urls.filter(([type])=>type==='create').length);
const assets=(r,w=0)=>[...new Set(r.slice(w).filter(x=>x.startsWith('/src/mix-exchange-')))].sort();
const receipt=(loc)=>loc.evaluate(e=>e.value);
async function pick(l,want,mode){
  want=String(want);
  if(mode==='touch'&&!(await l.getAttribute('id')).startsWith('mxe-'))await l.selectOption(want);
  else{
    const [old,n]=await l.evaluate((e,v)=>[e.selectedIndex,[...e.options].findIndex(o=>o.value===v)],want);
    A.ok(old>=0&&n>=0,'native option not present: '+want);
    for(let i=0;i<Math.abs(old-n);i++)await l.press(n>old?'ArrowDown':'ArrowUp');
  }
  A.equal(await l.inputValue(),want);
}
async function navigate(p,url,mode){
  A.equal((await p.goto(url))?.status(),200);
  await until(p,()=>document.querySelector('#hf-B')?.options.length>1);
  A.equal(await odh(p,'open').getAttribute('open'),null);
  await fire(head(p),mode);
  await odh(p,'case').waitFor({state:'visible'});
}
async function approveParent(p,id,mode){
  await pick(odh(p,'case'),id,mode);
  await pick(odh(p,'version'),'r2',mode);
  await pick(odh(p,'bundle'),'both',mode);
  await pick(odh(p,'offset'),LAB[id].shift,mode);
  await pick(odh(p,'rights'),'handoff',mode);
  await fire(odh(p,'mode-silent'),mode);
  await fire(odh(p,'read-a'),mode);await fire(odh(p,'read-b'),mode);await fire(odh(p,'check'),mode);
  A.equal(await odh(p,'result').getAttribute('data-outcome'),'pass');
  A.equal(JSON.parse(await receipt(odh(p,'receipt'))).caseId,id);
  await fire(odh(p,'send-patch-open'),mode);
  await sdp(p,'route-pre').waitFor({state:'visible'});
  A.ok(await launcher(p).isHidden(),'M442 must be accepted before M443 is offered');
  await fire(sdp(p,'mode-silent'),mode);
  await fire(sdp(p,'route-'+LAB[id].route),mode);
  await fire(sdp(p,'read-unity'),mode);await fire(sdp(p,'read-half'),mode);
  return receipt(odh(p,'receipt'));
}
async function authorize(p,id,mode){
  await fire(sdp(p,'check'),mode);
  A.equal(await sdp(p,'result').getAttribute('data-outcome'),'pass');
  const r=await receipt(sdp(p,'receipt')), j=JSON.parse(r);
  A.equal(j.caseId,id);A.equal(j.route,LAB[id].route);
  A.ok(await launcher(p).isVisible()&&await launcher(p).isEnabled());
  return r;
}
async function checkForbiddenOpener(p,copy,requests,mode){
  const before=requests.length,n=await currentUploads(p);
  await p.evaluate(json=>{
    const receipt=document.querySelector('#sdp-receipt'), o=document.querySelector('#sdp-mix-exchange-open');
    receipt.value=json;receipt.dispatchEvent(new Event('input',{bubbles:true}));
    o.hidden=false;o.disabled=false;
  },copy);
  await fire(launcher(p),mode);
  await settle(p);
  A.equal(await mxe(p,'download').count(),0,'forged display text authorized exchange');
  A.deepEqual(assets(requests,before),[]);
  A.equal(await currentUploads(p),n);
  await p.evaluate(()=>{
    const receipt=document.querySelector('#sdp-receipt'), o=document.querySelector('#sdp-mix-exchange-open');
    receipt.value='';o.hidden=true;o.disabled=true;
  });
}
async function openExchange(p,requests,mode){
  const n=await currentUploads(p);
  await fire(launcher(p),mode);
  await mxe(p,'download').waitFor({state:'visible'});
  A.equal(await p.evaluate(()=>document.activeElement.id),'mxe-title','focus did not enter exchange');
  A.deepEqual(assets(requests),ASSETS,'unexpected M443 asset inventory');
  A.equal(await currentUploads(p),n,'opening exchange generated an artifact');
  A.ok(await mxe(p,'download').isDisabled(),'unchecked draft can download');
}
async function dimensions(p,mode){
  const widths=mode==='touch'?[320,264]:[264,320], summary=[];
  for(const width of widths){
    await p.setViewportSize({width,height:740});
    if(mode==='touch')await until(p,()=>document.getElementById('mxe-canvas')?.dataset.renderer==='perspective');
    else await mxe(p,'fallback').waitFor({state:'visible'});
    await settle(p);
    const rs=await p.evaluate(()=>{
      const panel=document.getElementById('sdp-mix-exchange-host');
      return {w:innerWidth,scroll:document.documentElement.scrollWidth,
        controls:[...panel.querySelectorAll('button,select')].filter(e=>e.getClientRects().length).map(e=>{
          const {width,height}=e.getBoundingClientRect();return [e.id,width,height];
        })};
    });
    A.equal(rs.w,width);A.equal(rs.scroll,width,'layout overflows '+width);
    A.ok(rs.controls.length>=7,'native exchange controls missing');
    for(const [name,w,h] of rs.controls)A.ok(w>=43.99&&h>=43.99,`${name} undersized: ${w}×${h}`);
    summary.push({width,nativeMin:Math.min(...rs.controls.flatMap(x=>x.slice(1)))});
  }
  if(mode==='touch')await p.setViewportSize({width:320,height:740});
  return summary;
}
async function projected(p,value){
  const can=mxe(p,'canvas');await can.scrollIntoViewIfNeeded();
  const g=await can.evaluate(async el=>{
    const m=await import('/src/mix-exchange-view.js');
    const {width,height}=el.getBoundingClientRect(),g=m.mixExchangeGeometry(width,height);
    return {width,height,targets:g.targets,hit:g.targets.map(t=>m.hitMixExchangeAlignment(g,t.x,t.y))};
  });
  A.equal(g.targets.length,2);
  A.deepEqual(g.hit,g.targets.map(t=>t.value));
  for(const t of g.targets){
    A.ok(t.w>=43.99&&t.h>=43.99&&t.left>=-.01&&t.top>=-.01&&t.left+t.w<=g.width+.01&&t.top+t.h<=g.height+.01,'bad projected position');
  }
  const choice=g.targets.find(x=>x.value===value);A.ok(choice);
  const prior=await p.evaluate(()=>m443qa.actions.filter(([e,k])=>e==='touchstart'&&k==='mxe-canvas').length);
  await can.tap({position:{x:choice.x,y:choice.y}});
  A.equal(await mxe(p,'alignment').inputValue(),value);
  A.equal(await p.evaluate(()=>m443qa.actions.filter(([e,k])=>e==='touchstart'&&k==='mxe-canvas').length),prior+1);
  return Math.min(...g.targets.flatMap(t=>[t.w,t.h]));
}
async function refusesDraft(p,want,mode,field){
  const n=await currentUploads(p);
  await fire(mxe(p,'check'),mode);
  A.equal(await mxe(p,'result').getAttribute('data-outcome'),want);
  A.equal(await p.evaluate(()=>document.activeElement.id),'mxe-result');
  if(field){
    const bad=await mxe(p,'result').locator('[data-field][data-pass="false"]').evaluateAll(rows=>rows.map(e=>e.dataset.field));
    A.deepEqual(bad,[field],'more than one rubric field failed');
  }
  A.ok(await mxe(p,'download').isDisabled());
  await p.evaluate(()=>{document.querySelector('#mxe-download').disabled=false;});
  await fire(mxe(p,'download'),mode);
  await settle(p);
  A.equal(await currentUploads(p),n,'manipulating disabled state generated archive');
  await p.evaluate(()=>{document.querySelector('#mxe-download').disabled=true;});
}
function validManifest(m,id){
  const c=LAB[id], wet=(c.route==='pre'?1:.5)*SEND;
  const truth={schema:'overtone.mix-exchange.v1',caseId:id,revision:'r2',placement:c.shift,permission:'handoff',bundle:'both',
    route:c.route,method:'event-reading',upstreamMethod:'event-reading',rate:RATE,channels:1,bitsPerSample:16,originFrame:0,endFrameExclusive:c.frames,
    frames:c.frames,dryCoefficient:.5,sendLevel:SEND,wetCoefficient:wet,delayFrames:DELAY,reconstructionMaxLsb:2};
  for(const [k,v] of Object.entries(truth))A.equal(m[k],v,'wrong manifest '+k);
  A.equal(m.encoding,'pcm-s16le');
  A.equal(m.files.length,4);
  const spans=[[0,c.bed.at(-1)[0]+c.bed.at(-1)[1]],[c.take[0][0],c.dryEnd],[c.take[0][0]+DELAY,c.wetEnd],[0,c.wetEnd]];
  for(const [i,f] of m.files.entries()){
    A.deepEqual([f.role,f.file,f.byteLength,f.originFrame,f.endFrameExclusive,f.frames],[ROLES[i],FILES[i],44+2*c.frames,0,c.frames,c.frames]);
    A.deepEqual(f.authoredSignalInterval,spans[i],'wrong authored interval in manifest: '+f.file);
  }
}
async function download(p,id,mode,temp,basename='first'){
  const before=await currentUploads(p), dl=p.waitForEvent('download',{timeout:8500});
  const [item]=await Promise.all([dl,fire(mxe(p,'download'),mode)]);
  A.equal(item.suggestedFilename(),`overtone-mix-exchange-${id}-r2.zip`);
  const out=path.join(temp,`${id}-${mode}-${basename}.zip`);
  await item.saveAs(out);
  const zip=await fs.readFile(out);
  A.equal(await currentUploads(p),before+1,'not exactly one browser object per requested file');
  const found=readStoredZip(zip), m=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(found.get('manifest.json')));
  validManifest(m,id);
  const check=inspectPCM(found,LAB[id]);
  await until(p,n=>{
    const created=m443qa.urls.filter(([kind])=>kind==='create')[n];
    return created&&m443qa.urls.some(([kind,u])=>kind==='revoke'&&u===created[1]);
  },before);
  A.equal(p.url().endsWith(PAGE),true,'download replaced lesson location');
  return {check:{...check,archiveBytes:zip.length,sha256:createHash('sha256').update(zip).digest('hex')},zip};
}
async function oneCase(p,id,mode,requests,temp){
  await approveParent(p,id,mode);
  const report=await authorize(p,id,mode);
  const before=requests.length,n=await currentUploads(p);
  if(id==='guide'){
    await fire(sdp(p,'route-pre'),mode); // current guide is post; older report no longer valid
    A.ok(await launcher(p).isHidden());
    await checkForbiddenOpener(p,report,requests,mode);
    await fire(sdp(p,'route-post'),mode);
    await fire(sdp(p,'read-unity'),mode);await fire(sdp(p,'read-half'),mode);await authorize(p,id,mode);
  }
  A.deepEqual(assets(requests,before),[],'approval or forged report fetched exchange assets preemptively');
  await openExchange(p,requests,mode);
  const d=await dimensions(p,mode);
  await refusesDraft(p,'incomplete',mode);
  for(const [k,v] of Object.entries(correct))await pick(mxe(p,k),v,mode);
  const rejected=[], projectedTargets=[];
  const variants=[['dry','half-master'],['wet','half-dry'],['alignment','trim-leading'],['gain','normalize']];
  for(const [k,v] of variants){
    if(k==='alignment'&&mode==='touch')projectedTargets.push(await projected(p,v));
    else await pick(mxe(p,k),v,mode);
    await refusesDraft(p,'revise',mode,k);
    if(k==='alignment'&&mode==='touch')projectedTargets.push(await projected(p,correct[k]));
    else await pick(mxe(p,k),correct[k],mode);
    rejected.push(k);
  }
  const forged=await p.evaluate(()=>{
    const btn=document.querySelector('#mxe-download');btn.disabled=false;btn.click();btn.disabled=true;
    document.querySelector('#mxe-check').click();
    return m443qa.urls.length;
  });
  A.equal(forged,n*2,'synthetic action created an archive object');
  A.notEqual(await mxe(p,'result').getAttribute('data-outcome'),'pass','synthetic check authorized exchange');
  await fire(mxe(p,'check'),mode);
  A.equal(await mxe(p,'result').getAttribute('data-outcome'),'pass');
  A.ok(await mxe(p,'download').isEnabled());
  // Trusted draft change, then undo, still needs a new trusted check.
  await pick(mxe(p,'gain'),'normalize',mode);
  await pick(mxe(p,'gain'),'preserve',mode);
  A.ok(await mxe(p,'download').isDisabled(),'restoring draft revived previous result');
  await fire(mxe(p,'check'),mode);A.ok(await mxe(p,'download').isEnabled());
  const {check,zip}=await download(p,id,mode,temp);
  if(id==='guide'){
    const again=await download(p,id,mode,temp,'repeat');
    A.ok(zip.equals(again.zip),'unchanged draft produced different archive bytes');
  }
  const saved=await mxe(p,'download').elementHandle();
  await fire(sdp(p,'mode-audio'),mode);
  A.ok(await launcher(p).isHidden(),'upstream mode change preserved exchange permission');
  A.equal(await mxe(p,'download').count(),0,'upstream mode change did not dispose exchange');
  const after=await currentUploads(p);
  await saved.evaluate(b=>{b.disabled=false;b.click();b.dispatchEvent(new MouseEvent('click',{bubbles:true}));});
  A.equal(await currentUploads(p),after,'detached stale panel retained export capability');
  await saved.dispose();
  await fire(sdp(p,'mode-silent'),mode);
  await fire(sdp(p,'read-unity'),mode);await fire(sdp(p,'read-half'),mode);await authorize(p,id,mode);
  await openExchange(p,requests,mode);
  await fire(mxe(p,'close'),mode);
  A.equal(await mxe(p,'download').count(),0);
  A.equal(await p.evaluate(()=>document.activeElement.id),'sdp-mix-exchange-open','closing exchange lost focus');
  await fire(sdp(p,'close'),mode);
  A.equal(await launcher(p).count(),0);
  return {id,d,rejected,projectedTargets,actualDownload:check,deterministicRepeat:id==='guide'};
}
async function pending(p,url,mode,requests){
  // A cold page needs to fetch the lazy controller. Revoke the upstream route
  // while that genuine request is held, then release it and require no mount.
  await navigate(p,url,mode);
  await approveParent(p,'guide',mode);await authorize(p,'guide',mode);
  let signal,allow;const seen=new Promise(r=>{signal=r;}), released=new Promise(r=>{allow=r;});
  const route='**/src/mix-exchange-view.js', pause=async r=>{signal();await released;return r.fallback();};
  await p.route(route,pause);
  try{
    await fire(launcher(p),mode);
    let timer;
    try{await Promise.race([seen,new Promise((_,rej)=>{timer=setTimeout(()=>rej(Error('no genuine lazy exchange request')),6000);})]);}
    finally{clearTimeout(timer);}
    await fire(sdp(p,'route-pre'),mode);
    A.ok(await launcher(p).isHidden());
    A.equal(await mxe(p,'download').count(),0);
    const response=p.waitForResponse(r=>r.url().endsWith('/src/mix-exchange-view.js'),{timeout:8000});
    allow();A.equal((await response).status(),200);
    await settle(p);
    A.equal(await mxe(p,'download').count(),0,'revoked lazy import unexpectedly mounted');
    A.equal(await currentUploads(p),0);
    A.deepEqual(assets(requests),ASSETS);
  }finally{allow();await p.unroute(route,pause);}
  return true;
}
async function createContext(b,host,mode,problems,temp,{isolate=false}={}){
  const ctx=await b.newContext({viewport:{width:mode==='touch'?320:264,height:740},hasTouch:mode==='touch',
    reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
  const page=await ctx.newPage(),requests=[],dls=[];
  page.setDefaultTimeout(8500);
  page.on('download',d=>dls.push(d.suggestedFilename()));
  page.on('pageerror',e=>problems.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||/ResizeObserver loop/i.test(m.text()))problems.errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400)problems.http.push([r.status(),r.url()]);});
  await ctx.route('**/*',r=>{
    const req=r.request(), u=new URL(req.url());
    if(u.protocol==='blob:'&&u.origin===new URL(host.url).origin){return r.continue();}
    requests.push(u.pathname);
    if(u.origin!==new URL(host.url).origin||!['GET','HEAD'].includes(req.method())){
      problems.network.push([req.method(),req.url()]);return r.abort();
    }
    if(req.resourceType()==='media'||/\.(wav|zip|flac|mp3|ogg|mp4|webm)$/i.test(u.pathname))problems.remoteArtifacts.push(u.pathname);
    return r.continue();
  });
  await page.addInitScript(instrument,mode!=='touch');
  try{
    if(isolate){
      await pending(page,host.url,mode,requests);
      A.deepEqual(dls,[]);
      return {revokedPendingMount:true,downloads:0};
    }
    await navigate(page,host.url,mode);
    A.deepEqual(assets(requests),[]);
    const cases=[];
    for(const id of ['guide','transfer'])cases.push(await oneCase(page,id,mode,requests,temp));
    const w=await page.evaluate(()=>({
      storage:[localStorage.length,sessionStorage.length,document.cookie],audio:m443qa.audio,
      effects:m443qa.effects, urls:m443qa.urls.map(([k,u,b,m])=>[k,!!u,b??null,m??null]),
      actions:m443qa.actions.filter(([,id])=>id.startsWith('mxe-')),
    }));
    A.deepEqual(w.storage,[0,0,'']);A.deepEqual(w.audio,[]);A.deepEqual(w.effects,[]);
    A.equal(w.urls.length,6);
    A.deepEqual(w.urls.map(x=>x[0]),['create','revoke','create','revoke','create','revoke']);
    A.ok(w.urls.filter(x=>x[0]==='create').every(x=>x[1]&&x[2]>500000&&x[3]==='application/zip'));
    A.deepEqual(dls,['overtone-mix-exchange-guide-r2.zip','overtone-mix-exchange-guide-r2.zip','overtone-mix-exchange-transfer-r2.zip']);
    if(mode==='touch')A.ok(w.actions.filter(([e,k])=>e==='touchstart'&&k==='mxe-canvas').length>=4);
    else A.ok(w.actions.filter(([e,k,v])=>e==='keydown'&&k==='mxe-download'&&v==='Enter').length>=3);
    const before=requests.length;
    A.equal((await page.reload())?.status(),200);await until(page,()=>document.querySelector('#hf-B')?.options.length>1);
    await fire(head(page),mode); await odh(page,'case').waitFor({state:'visible'});
    A.equal(await launcher(page).count(),0);A.deepEqual(assets(requests,before),[]);
    A.equal(await currentUploads(page),0);
    return {mode,cases,nativeDownloads:dls.length,trustedM443Actions:w.actions.length,coldReload:true};
  }finally{await ctx.close();}
}
(async()=>{
  let b,host,temp;
  const checkout=await fs.realpath(path.resolve(__dirname,'..'));
  const scratch=await fs.realpath(tmpdir());
  A.ok(scratch!==checkout&&!scratch.startsWith(checkout+path.sep),'download evidence must be outside checkout');
  try{
    temp=await fs.mkdtemp(path.join(scratch,'overtone-m443-native-'));
    host=await server();
    b=await PW[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
      downloadsPath:temp,args:engine==='chromium'?['--disable-dev-shm-usage']:[]});
    const problems={errors:[],http:[],network:[],remoteArtifacts:[]}, modes=[];
    for(const mode of ['touch','noCanvas']){
      try{modes.push(await createContext(b,host,mode,problems,temp));}
      catch(e){e.message=engine+'/'+mode+': '+e.message;throw e;}
    }
    const isolated=await createContext(b,host,'noCanvas',problems,temp,{isolate:true});
    A.deepEqual(problems,{errors:[],http:[],network:[],remoteArtifacts:[]});
    console.log(JSON.stringify({engine,version:b.version(),serve:process.env.QA_STATIC_DIR?'static':'source',modes,isolated,problems,realDawVerified:false,academicAcceptance:false,learnerOutcomes:false}));
  }finally{
    await b?.close();
    if(host?.s.listening)await new Promise((yes,no)=>host.s.close(e=>e?no(e):yes()));
    if(temp)await fs.rm(temp,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
