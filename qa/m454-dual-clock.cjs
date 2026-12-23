'use strict';
// M454 native acceptance. Authored M441 note/clock constants and an oscillator
// oracle live here; nothing is imported from the room's grader/renderer.
const A=require('node:assert/strict'), fs=require('node:fs/promises'), P=require('node:path');
const {createServer}=require('node:http'), PW=require('playwright');
const engine=process.env.QA_BROWSER||'chromium', RATE=48000, URL_PATH='/s06-production-handoff.html';
A.ok(['chromium','webkit'].includes(engine));
const LAB={
  guide:{frames:72000,shift:960,tempo:500000,bed:[48,55,53,57,55,59,48,55,48,60],
    take:[[12096,7300,72],[23880,7800,74],[36220,6200,76],[48000,8400,67]],diff:[62158,48235,21733]},
  transfer:{frames:84000,shift:-720,tempo:600000,bed:[52,59,48,55,50,57,52,59,52,64],
    take:[[14280,8560,67],[29040,7120,66],[43116,8280,64],[57720,9600,71]],diff:[62158,57835,34120]},
};
const FIELDS=['tempo','division','take'];
const ASSETS=['/src/dual-clock-model.js','/src/dual-clock-view.css','/src/dual-clock-view.js'];
const choices=c=>[
  ['baseline',c.tempo,'480','preserve',[true,true,true]],
  ['tempo',1100000-c.tempo,'480','preserve',[false,true,true]],
  ['division',c.tempo,'960-header-only','preserve',[true,false,true]],
  ['take',c.tempo,'480','snap',[true,true,false]],
  ['refined',c.tempo,'960-scaled','preserve',[true,true,true]],
];
function positions(c,v) {
  const [,us,division,take]=v, ppq=division==='480'?480:960, scale=division==='960-scaled'?2:1;
  const quarter=us*48/1000, eighth=quarter/2;
  const bed=c.bed.map((midi,i)=>{
    const tick=Math.floor(i/2)*240*scale, tickLength=(i<8?192:240)*scale;
    return {midi,tick,tickLength,at:tick*quarter/ppq,length:tickLength*quarter/ppq};
  });
  return {bed,take:c.take.map(([at,length,midi])=>({midi,length,at:take==='snap'?Math.floor(at/eighth+.5)*eighth:at}))};
}
function wave(rows,frames) {
  const out=new Float32Array(frames);
  for(const name of ['bed','take'])for(const {midi,length,at} of rows[name]){
    const hz=440*2**((midi-69)/12);
    for(let i=0;i<length;i++){
      const x=(i/48000)*hz*(2*Math.PI), env=Math.min(i/96,1,(length-i)/240);
      out[at+i]+=env*(name==='bed'?.10*Math.sin(x):.14*(Math.sin(x)+.28*Math.sin(2*x)+.11*Math.sin(3*x)));
    }
  }
  return out;
}
function compare(a,b) {
  if(a.length!==b.length)throw Error('wrong native PCM extent');
  let max=0,diff=0,nonzero=0,first=-1,last=-1;
  for(let i=0;i<a.length;i++){
    if(!Number.isFinite(a[i]))throw Error('nonfinite PCM');
    const error=Math.abs(a[i]-b[i]);
    max=Math.max(max,error);if(error>1e-7)diff++;
    if(a[i]!==0){nonzero++;if(first===-1)first=i;last=i;}
  }
  return {max,diff,nonzero,first,last,samples:a.length};
}
async function listen(){
  const root=await fs.realpath(process.env.QA_STATIC_DIR||process.env.QA_APP_ROOT||P.resolve(__dirname,'..'));
  const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
  const s=createServer(async(req,res)=>{
    try{
      if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
      const uri=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      if(uri==='/favicon.ico')return res.writeHead(204).end();
      const file=await fs.realpath(P.resolve(root,'.'+uri));
      if(!file.startsWith(root+P.sep))return res.writeHead(404).end();
      const data=await fs.readFile(file);
      return res.writeHead(200,{'Content-Type':types[P.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:data);
    }catch{if(!res.headersSent)res.writeHead(404);res.end();}
  });
  const port=Number(process.env.QA_PORT||0);
  A.ok(Number.isInteger(port)&&port>=0&&port<=65535);
  await new Promise((yes,no)=>s.once('error',no).listen(port,'127.0.0.1',yes));
  return {s,origin:'http://127.0.0.1:'+s.address().port};
}
function instrument(noCanvas){
  const Q=window.m454qa={actions:[],effects:[],audio:[],starts:[],nodes:[],ends:[],order:[],held:0,hold:false};
  if(noCanvas){
    const f=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='hf-canvas'?f.apply(this,args):null;};
  }
  for(const type of ['touchstart','keydown','click','change'])document.addEventListener(type,e=>{
    if(!e.isTrusted)return;
    const t=e.target.closest?.('button,select,summary');
    if(t)Q.actions.push([type,t.id||t.className,e.key||'']);
  },{capture:true,passive:true});
  function trace(obj,keys) {
    for(const k of keys)if(typeof obj?.[k]==='function'){
      const f=obj[k];obj[k]=function(...a){Q.effects.push(k);return f.apply(this,a);};
    }
  }
  trace(Storage.prototype,['setItem','removeItem','clear']);
  trace(History.prototype,['pushState','replaceState']);
  trace(window.IDBFactory?.prototype,['open','deleteDatabase']);
  trace(HTMLMediaElement.prototype,['play']);
  trace(window.Navigator?.prototype,['sendBeacon']);
  trace(URL,['createObjectURL']);
  trace(navigator.mediaDevices,['getUserMedia','getDisplayMedia','enumerateDevices']);
  trace(navigator.permissions,['query']);
  trace(window.BaseAudioContext?.prototype,['createOscillator']);
  const seen=new Set();
  for(const key of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext','Audio']){
    const f=window[key];if(typeof f!=='function')continue;
    if(!seen.has(f.prototype)&&typeof f.prototype.resume==='function'){
      seen.add(f.prototype);
      const resume=f.prototype.resume;
      f.prototype.resume=function(...args){
        const out=resume.apply(this,args);
        if(!Q.hold)return out;
        Q.hold=false;Q.held++;
        return out.then(()=>new Promise(resolve=>{Q.release=resolve;}));
      };
    }
    window[key]=new Proxy(f,{construct(t,a,n){
      Q.audio.push(key);
      const ctx=Reflect.construct(t,a,n);
      // For the deliberately delayed request only, project a suspended
      // readiness read so the branch is exercised on already-running engines.
      // The subsequent resume, playback and native events are not fabricated.
      if(Q.hold&&typeof ctx.resume==='function'){
        let proto=Object.getPrototypeOf(ctx), state;
        while(proto&&!state){state=Object.getOwnPropertyDescriptor(proto,'state')?.get;proto=Object.getPrototypeOf(proto);}
        if(state)Object.defineProperty(ctx,'state',{configurable:true,get:()=>Q.hold?'suspended':state.call(ctx)});
      }
      return ctx;
    }});
  }
  const original=BaseAudioContext.prototype.createBufferSource;
  BaseAudioContext.prototype.createBufferSource=function(...args){
    const node=original.apply(this,args),start=node.start.bind(node),stop=node.stop.bind(node),disconnect=node.disconnect.bind(node);
    let id;
    node.start=function(...rest){
      const ret=start(...rest),b=node.buffer;
      id=Q.starts.length;
      Q.starts.push({args:rest,rate:b?.sampleRate,channels:b?.numberOfChannels,pcm:b&&Float32Array.from(b.getChannelData(0))});
      Q.order.push(['start',id]);Q.nodes[id]=node;
      node.addEventListener('ended',e=>{if(e.isTrusted)Q.ends.push([id,node.context.currentTime]);});
      return ret;
    };
    node.stop=function(...rest){Q.order.push(['stop',id]);return stop(...rest);};
    node.disconnect=function(...rest){Q.order.push(['disconnect',id]);return disconnect(...rest);};
    return node;
  };
}
const odh=(p,k)=>p.locator('#odh-'+k), sdp=(p,k)=>p.locator('#sdp-'+k);
const gate=p=>odh(p,'dual-clock-open'), panel=p=>odh(p,'dual-clock-panel');
const dc=(p,k)=>panel(p).locator('.odc-'+k), summary=p=>odh(p,'open').locator(':scope > summary');
const withField=(p,k,f)=>dc(p,k+'[data-odc-field="'+f+'"]');
async function fire(l,mode){
  if(mode!=='touch')return l.press('Enter');
  if((await l.getAttribute('class'))?.includes('odc-')){
    const box=await l.boundingBox();
    A.ok(box&&box.width>=43.99&&box.height>=43.99,'touch target below 44px: '+JSON.stringify(box));
  }
  return l.tap();
}
const until=(p,f,v)=>p.waitForFunction(f,v,{timeout:8500,polling:20});
const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const mark=p=>p.evaluate(()=>m454qa.starts.length);
const requested=(r,k=0)=>[...new Set(r.slice(k).filter(x=>x.startsWith('/src/dual-clock-')))].sort();
const display=loc=>loc.evaluate(e=>e.value);
async function effects(p,silent){
  const x=await p.evaluate(()=>({side:m454qa.effects,audio:m454qa.audio,starts:m454qa.starts.length,
    store:[localStorage.length,sessionStorage.length,document.cookie],
    inputs:document.querySelectorAll('audio,video,input[type=file]').length}));
  A.deepEqual([x.side,x.store,x.inputs],[[],[0,0,''],0]);
  if(silent)A.deepEqual([x.audio,x.starts],[[],0],'event reading constructed or started audio');
}
async function pick(loc,v){
  v=String(v);
  const [at,want]=await loc.evaluate((e,v)=>[e.selectedIndex,[...e.options].findIndex(o=>o.value===v)],v);
  A.ok(at>=0&&want>=0,'expected authored choice '+v);
  for(let i=0;i<Math.abs(at-want);i++)await loc.press(want>at?'ArrowDown':'ArrowUp');
  A.equal(await loc.inputValue(),v);
}
async function enter(p,host,mode,reload=false){
  A.equal((await (reload?p.reload():p.goto(host.origin+URL_PATH)))?.status(),200);
  await until(p,()=>document.querySelector('#hf-B')?.options.length>1);
  A.equal(await odh(p,'open').getAttribute('open'),null);
  await fire(summary(p),mode);
  await odh(p,'case').waitFor({state:'visible'});
  A.ok(await gate(p).isHidden());
}
async function approve(p,id,mode,revision='r2'){
  await pick(odh(p,'case'),id);
  await pick(odh(p,'version'),revision);
  await pick(odh(p,'offset'),LAB[id].shift);
  await pick(odh(p,'bundle'),'both');
  await pick(odh(p,'rights'),'handoff');
  await fire(odh(p,'mode-silent'),mode);
  await fire(odh(p,'read-a'),mode);await fire(odh(p,'read-b'),mode);await fire(odh(p,'check'),mode);
  A.equal(await odh(p,'result').getAttribute('data-outcome'),revision==='r2'?'pass':'revise');
  const value=await display(odh(p,'receipt'));
  if(revision!=='r2'){A.equal(value,'');A.ok(await gate(p).isHidden());}
  else A.deepEqual([JSON.parse(value).caseId,JSON.parse(value).method],[id,'event-reading']);
  return value;
}
async function open(p,id,mode,requests) {
  A.ok(await gate(p).isVisible());
  const n=await mark(p);
  await fire(gate(p),mode);
  await dc(p,'station').first().waitFor({state:'visible'});
  A.equal(await panel(p).getAttribute('data-odc-case'),id);
  A.equal(await gate(p).getAttribute('aria-expanded'),'true');
  A.ok(await dc(p,'receipt').isHidden());
  A.deepEqual(requested(requests),ASSETS);
  A.equal(await mark(p),n,'merely opening the scene emitted audio');
  for(const f of FIELDS)A.equal(await withField(p,'current',f).getAttribute('data-odc-value'),'');
}
async function write(p,f,value,mode,wasGraded=false){
  const cur=withField(p,'current',f),station=withField(p,'station',f);
  const old=await cur.getAttribute('data-odc-value');
  A.notEqual(old,String(value),'must exercise a genuinely changed field');
  await fire(station,mode);
  A.equal(await station.getAttribute('aria-pressed'),'true');
  if(mode!=='touch'){
    const first=withField(p,'option',f).first();
    A.equal(await first.evaluate(e=>e===document.activeElement),true,'station did not focus first candidate');
  }
  const choice=withField(p,'option',f).and(dc(p,'option[data-odc-value="'+value+'"]'));
  await fire(choice,mode);
  A.equal(await choice.getAttribute('aria-pressed'),'true');
  A.equal(await cur.getAttribute('data-odc-value'),old,'preview choice prematurely wrote field');
  if(wasGraded)A.ok(await dc(p,'receipt').isVisible(),'preselect prematurely invalidated receipt');
  await fire(withField(p,'write',f),mode);
  A.equal(await cur.getAttribute('data-odc-value'),String(value));
  A.ok(await dc(p,'receipt').isHidden(),'written edit left stale scored result');
  A.equal(await dc(p,'receipt').getAttribute('data-odc-outcome'),null,'hidden prior outcome still present');
  if(mode!=='touch'){
    const next=FIELDS[FIELDS.indexOf(f)+1];
    const expected=next?withField(p,'station',next):dc(p,'check');
    A.equal(await expected.evaluate(e=>e===document.activeElement),true,'explicit write misplaced focus');
  }
}
async function apply(p,v,mode,previous=null,wasGraded=false){
  for(let i=0;i<3;i++)if(!previous||v[i+1]!==previous[i+1]){
    await write(p,FIELDS[i],v[i+1],mode,wasGraded);
    wasGraded=false;
  }
}
async function score(p,v,mode){
  await fire(dc(p,'check'),mode);
  const want=v[4].every(Boolean)?'pass':'retry';
  A.equal(await dc(p,'receipt').getAttribute('data-odc-outcome'),want);
  A.ok(await dc(p,'receipt').isVisible());
  for(let i=0;i<FIELDS.length;i++)
    A.equal(await withField(p,'score',FIELDS[i]).getAttribute('data-odc-correct'),String(v[4][i]),v[0]+' wrong cell');
}
async function reading(p,c,v){
  A.ok(await dc(p,'reading').isVisible());
  const actual=await dc(p,'reading').locator('[data-odc-track]').evaluateAll(rows=>rows.map(e=>{
    if(!e.getClientRects().length||e.querySelector('th')?.scope!=='row'||e.cells.length!==3)throw Error('unavailable event row');
    const d=e.dataset;
    return [d.odcTrack,Number(d.odcAt),Number(d.odcLength),Number(d.odcMidi),
      d.odcTick===undefined?null:Number(d.odcTick),d.odcTickLength===undefined?null:Number(d.odcTickLength)];
  }));
  const want=positions(c,v);
  const expected=[...want.bed.map(e=>['bed',e.at,e.length,e.midi,e.tick,e.tickLength]),
    ...want.take.map(e=>['take',e.at,e.length,e.midi,null,null])];
  A.deepEqual(actual,expected,v[0]+' tick/sample event evidence');
}
async function dimensions(p,mode){
  const x=await panel(p).evaluate(e=>{
    const controls=[...e.querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>{
      const r=b.getBoundingClientRect();return [b.className,r.width,r.height];
    });
    const spatial=[...e.querySelectorAll('*')].map(n=>parseFloat(getComputedStyle(n).perspective)).filter(v=>v>0);
    return {controls,spatial,width:innerWidth,scroll:document.documentElement.scrollWidth,layout:e.dataset.odcLayout,
      mode:e.dataset.odcMode,forced:matchMedia('(forced-colors: active)').matches};
  });
  A.equal(x.width,mode==='touch'?320:264);A.equal(x.width,x.scroll,'viewport overflows');
  A.equal(x.forced,mode==='forced');
  A.equal(x.layout,mode==='touch'?'spatial':'flat');
  A.equal(x.mode,mode==='touch'?'audio':'event-reading');
  A.ok(x.controls.length>=7);
  for(const [k,w,h] of x.controls)A.ok(w>=43.99&&h>=43.99,k+' is below 44px: '+w+'×'+h);
  if(mode==='touch')A.ok(x.spatial.length>0,'spatial room did not apply finite CSS perspective');
  return {min:Math.min(...x.controls.flatMap(a=>a.slice(1))),perspective:x.spatial,forced:x.forced};
}
async function begin(p,control=dc(p,'audition')) {
  const ix=await mark(p);
  await fire(control,'touch');
  await until(p,n=>m454qa.starts.length===n,ix+1);
  return ix;
}
const stopped=async(p,ix)=>{
  await until(p,i=>m454qa.order.some(([k,v])=>k==='stop'&&v===i),ix);
  const linked=await p.evaluate(i=>m454qa.order.filter(([,n])=>n===i).map(([k])=>k),ix);
  A.deepEqual(linked,['start','stop','disconnect'],'stopped source still connected or double-stopped');
};
async function witnessPCM(p,ix,c,v,baseline) {
  const r=await p.evaluate(({ix,c,row,baseline,source})=>{
    const [positions,wave,compare]=source.map(s=>(new Function('return ('+s+')'))());
    const a=m454qa.starts[ix],gold=wave(positions(c,row),c.frames);
    return {rate:a.rate,channels:a.channels,args:a.args,truth:compare(a.pcm,gold),
      base:baseline===null?null:compare(a.pcm,m454qa.starts[baseline].pcm)};
  },{ix,c,row:v,baseline,source:[positions,wave,compare].map(f=>f.toString())});
  A.equal(r.rate,RATE);A.equal(r.channels,1);
  A.ok(r.args.length<=1 && (!r.args.length||(Number.isFinite(r.args[0])&&r.args[0]>=0)),JSON.stringify(r.args));
  A.ok(r.truth.max<9e-8&&r.truth.nonzero>10000&&r.truth.last>r.truth.first&&r.truth.samples===c.frames,JSON.stringify(r.truth));
  if(v[0]==='refined')A.equal(r.base.max,0,'fine resolution was not sample-identical');
  if(v[0]!=='baseline'&&v[0]!=='refined')A.equal(r.base.diff,c.diff[['tempo','division','take'].indexOf(v[0])],v[0]+' actual wrong draft was not rendered');
  return r;
}
async function caseRun(p,id,mode,requests){
  const c=LAB[id],proof=await approve(p,id,mode),n=await mark(p);
  await open(p,id,mode,requests);
  const geometry=await dimensions(p,mode);
  if(await dc(p,'check').isEnabled()) {
    await fire(dc(p,'check'),mode);
    A.notEqual(await dc(p,'receipt').getAttribute('data-odc-outcome'),'pass');
  }
  let prior=null,baseline=null;
  const samples=[];
  for(const v of choices(c)){
    await apply(p,v,mode,prior,prior!==null);
    await reading(p,c,v);
    await score(p,v,mode);
    if(mode==='touch'){
      const ix=await begin(p);
      const pc=await witnessPCM(p,ix,c,v,baseline);
      if(baseline===null)baseline=ix;
      if(v[0]==='baseline'){
        const end=await until(p,i=>m454qa.ends.find(([id])=>id===i),ix);
        A.ok((await end.jsonValue())[1]-(pc.args[0]??0)>=c.frames/RATE-.007,'natural end was shorter than buffer');
        A.equal(await dc(p,'audio-status').getAttribute('data-odc-playback'),'ended');
      } else {
        await fire(dc(p,'stop'),mode);await stopped(p,ix);
      }
      samples.push({name:v[0],...pc.truth,baseDiff:pc.base?.diff??null});
    }
    prior=v;
  }
  if(mode!=='touch')A.equal(await mark(p),n);
  A.equal(await display(odh(p,'receipt')),proof,'dual clock edited the original approved M441 receipt');
  await fire(dc(p,'close'),mode);
  A.ok(await panel(p).isHidden());
  A.equal(await gate(p).evaluate(e=>e===document.activeElement),true,'internal close did not return to opener');
  A.equal(await dc(p,'receipt').count(),0);
  return {id,geometry,samples};
}
async function syntheticProof(p,json,requests){
  const n=requests.length;
  await p.evaluate(value=>{
    document.querySelector('#odh-receipt').value=value;
    const b=document.querySelector('#odh-dual-clock-open');b.hidden=false;b.disabled=false;
  },json);
  await gate(p).press('Enter');
  await settle(p);
  A.ok(await panel(p).isHidden());
  A.deepEqual(requested(requests,n),[]);
  await p.evaluate(()=>{
    document.querySelector('#odh-receipt').value='';
    const b=document.querySelector('#odh-dual-clock-open');b.hidden=true;b.disabled=true;
  });
}
async function pendingImport(p,requests){
  let signal,release,timer;
  const seen=new Promise(r=>{signal=r;}), allowed=new Promise(r=>{release=r;});
  const filter='**/src/dual-clock-view.js';
  const hold=async r=>{signal();await allowed;return r.fallback();};
  await p.route(filter,hold);
  try{
    await fire(gate(p),'touch');
    await Promise.race([seen,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('lazy view was not requested')),5000);})]);
    await pick(odh(p,'version'),'r1');
    A.equal(await panel(p).getAttribute('aria-busy'),null);
    const response=p.waitForResponse(r=>r.url().endsWith('/src/dual-clock-view.js'));
    release();
    A.equal((await response).status(),200);
    await settle(p);
    A.ok(await panel(p).isHidden());
    A.ok(await gate(p).isHidden());
    A.equal(await dc(p,'station').count(),0);
    A.ok(requested(requests).includes('/src/dual-clock-view.js'));
  }finally{clearTimeout(timer);release();await p.unroute(filter,hold);}
}
async function lifecycle(p,requests){
  const id='guide', mode='touch',c=LAB[id],v=choices(c)[0];
  const approved=await approve(p,id,mode);
  await open(p,id,mode,requests);await apply(p,v,mode);await score(p,v,mode);
  const edit=await begin(p);
  await write(p,'take','snap',mode,true);
  await stopped(p,edit);

  // A real resume is started inside trusted input but its returned Promise is
  // held by the fixture. Closing before releasing proves the request epoch.
  const before=await mark(p);
  await p.evaluate(()=>{m454qa.hold=true;});
  await fire(dc(p,'audition'),mode);await until(p,()=>m454qa.held===1&&!!m454qa.release);
  await fire(dc(p,'close'),mode);
  await p.evaluate(()=>{m454qa.release();delete m454qa.release;});
  await settle(p);A.equal(await mark(p),before);
  A.ok(await panel(p).isHidden());

  await open(p,id,mode,requests);await apply(p,v,mode);await score(p,v,mode);
  const revise=await begin(p);
  await pick(odh(p,'version'),'r1');await stopped(p,revise);
  A.ok(await panel(p).isHidden());A.ok(await gate(p).isHidden());
  await pick(odh(p,'version'),'r2');
  A.ok(await gate(p).isHidden(),'return to identical visible inputs resurrected proof');
  await syntheticProof(p,approved,requests);
  await approve(p,id,mode);
  await open(p,id,mode,requests);await apply(p,v,mode);
  const hidden=await begin(p);
  // Controlled hidden-state stimulus, not a claim of native tab suspension.
  await p.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  });
  await stopped(p,hidden);
  A.ok(await panel(p).isHidden());A.ok(await gate(p).isHidden());

  // M442 and M443 are sibling paths. Open through their own real receipt
  // gates, not by calling any game internals or starting a ZIP download.
  await approve(p,id,mode);
  await open(p,id,mode,requests);await apply(p,v,mode);
  const toPatch=await begin(p);
  await fire(odh(p,'send-patch-open'),mode);await stopped(p,toPatch);
  await sdp(p,'route-pre').waitFor({state:'visible'});
  A.ok(await panel(p).isHidden());
  await fire(sdp(p,'route-post'),mode);await fire(sdp(p,'mode-audio'),mode);
  const patch=await begin(p,sdp(p,'play-unity'));
  await open(p,id,mode,requests);await stopped(p,patch);
  A.equal(await sdp(p,'route-pre').count(),0);
  await fire(odh(p,'send-patch-open'),mode);await sdp(p,'route-pre').waitFor({state:'visible'});
  await fire(sdp(p,'mode-silent'),mode);
  await fire(sdp(p,'route-post'),mode);
  await fire(sdp(p,'read-unity'),mode);await fire(sdp(p,'read-half'),mode);await fire(sdp(p,'check'),mode);
  await fire(sdp(p,'mix-exchange-open'),mode);await p.locator('#mxe-close').waitFor({state:'visible'});
  await open(p,id,mode,requests);
  A.equal(await p.locator('#mxe-close').count(),0);
  A.equal(await sdp(p,'route-pre').count(),0);
  await apply(p,v,mode);
  const parent=await begin(p);
  await fire(summary(p),mode);await stopped(p,parent);
  A.ok(await panel(p).isHidden());A.ok(await gate(p).isHidden());
  await fire(summary(p),mode);
  A.ok(await gate(p).isHidden(),'reopening M441 summary revived prior lease');
  return {edit,revise,hidden,closePendingResume:true,toPatch,patch,parent,closedExchange:true};
}
async function runMode(browser,host,mode,problem){
  const ctx=await browser.newContext({viewport:{width:mode==='touch'?320:264,height:760},
    hasTouch:mode==='touch',forcedColors:mode==='forced'?'active':'none',reducedMotion:'reduce',
    serviceWorkers:'block',acceptDownloads:false});
  const p=await ctx.newPage(),requests=[];
  p.setDefaultTimeout(8500);
  p.on('pageerror',e=>problem.errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error'||/ResizeObserver loop/i.test(m.text()))problem.errors.push(m.text());});
  p.on('response',r=>{if(r.status()>=400)problem.http.push([r.status(),r.url()]);});
  p.on('download',d=>problem.downloads.push(d.suggestedFilename()));
  try{
    await ctx.route('**/*',r=>{
      const req=r.request(),u=new URL(req.url());requests.push(u.pathname);
      if(u.origin!==host.origin||!['GET','HEAD'].includes(req.method())){problem.requests.push([req.method(),req.url()]);return r.abort();}
      if(req.resourceType()==='media'||/\.(?:wav|flac|mp3|m4a|mp4|ogg|webm|opus|mid|zip)$/i.test(u.pathname))problem.media.push(u.pathname);
      return r.continue();
    });
    await p.addInitScript(instrument,mode==='noCanvas');
    await enter(p,host,mode);await effects(p,true);
    await approve(p,'guide',mode,'r1');
    const approved=await approve(p,'guide',mode);
    A.deepEqual(requested(requests),[],'upstream receipt fetched unrequested scene');
    await gate(p).evaluate(e=>e.click());await settle(p);
    A.ok(await panel(p).isHidden());A.deepEqual(requested(requests),[]);
    await pick(odh(p,'version'),'r1');await syntheticProof(p,approved,requests);
    await approve(p,'guide',mode);
    if(mode==='touch')await pendingImport(p,requests);
    const guide=await caseRun(p,'guide',mode,requests),transfer=await caseRun(p,'transfer',mode,requests);
    const invalidation=mode==='touch'?await lifecycle(p,requests):null;
    await effects(p,mode!=='touch');
    const witness=await p.evaluate(()=>{
      const q=m454qa,actions=q.actions.filter(([,k])=>k.includes('odc-'));
      return {starts:q.starts.length,stops:q.order.filter(([k])=>k==='stop').length,
        natural:q.ends.filter(([i])=>!q.order.some(([k,j])=>k==='stop'&&i===j)).length,
        touch:actions.filter(([type])=>type==='touchstart').length,
        keys:actions.filter(([type,,key])=>type==='keydown'&&key==='Enter').length};
    });
    if(mode==='touch'){
      A.deepEqual([witness.starts,witness.stops,witness.natural],[16,14,2]);
      A.ok(witness.touch>=30);
    } else {
      A.deepEqual([witness.starts,witness.stops,witness.natural,witness.touch],[0,0,0,0]);
      A.ok(witness.keys>=30);
    }
    const last=requests.length;
    await enter(p,host,mode,true);
    A.deepEqual(requested(requests,last),[]);await effects(p,true);
    return {mode,guide,transfer,invalidation,witness,coldReload:true};
  }finally{await ctx.close();}
}
(async()=>{
  let host,browser;
  try{
    host=await listen();
    browser=await PW[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
      args:engine==='chromium'?['--disable-dev-shm-usage']:[]});
    const modes=[],problem={errors:[],http:[],requests:[],media:[],downloads:[]};
    for(const mode of ['touch','noCanvas','forced']){
      try{modes.push(await runMode(browser,host,mode,problem));}
      catch(e){e.message=engine+'/'+mode+': '+e.message;throw e;}
    }
    A.deepEqual(problem,{errors:[],http:[],requests:[],media:[],downloads:[]});
    const pcm=modes[0].guide.samples.concat(modes[0].transfer.samples);
    console.log(JSON.stringify({engine,version:browser.version(),serve:process.env.QA_STATIC_DIR?'static':'source',
      modes,problem,auditionBuffers:pcm.length,comparedSamples:pcm.reduce((sum,r)=>sum+r.samples,0),
      maxError:Math.max(...pcm.map(x=>x.max)),physicalHardwareVerified:false,academicAcceptance:false}));
  }finally{
    await browser?.close();
    if(host?.s.listening)await new Promise((yes,no)=>host.s.close(e=>e?no(e):yes()));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
