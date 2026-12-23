'use strict';
// M442 browser-focused independent acceptance: literal source notes and a
// separately derived PCM equation, captured native samples and UI actions.
const A=require('node:assert/strict'), fs=require('node:fs/promises'), P=require('node:path');
const {createServer}=require('node:http'), PW=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
A.ok(['chromium','webkit'].includes(engine));
const R=48000,D=7200,S=.25, pad=4096;
const pagePath='/s06-production-handoff.html';
const LAB={
  guide:{frames:72000,shift:960,route:'post',dryEnd:56400,wetEnd:63600,
    bed:[[0,9600,48],[0,9600,55],[12000,9600,53],[12000,9600,57],[24000,9600,55],[24000,9600,59],[36000,9600,48],[36000,9600,55],[48000,12000,48],[48000,12000,60]],
    take:[[12096,7300,72],[23880,7800,74],[36220,6200,76],[48000,8400,67]]},
  transfer:{frames:84000,shift:-720,route:'pre',dryEnd:67320,wetEnd:74520,
    bed:[[0,11520,52],[0,11520,59],[14400,11520,48],[14400,11520,55],[28800,11520,50],[28800,11520,57],[43200,11520,52],[43200,11520,59],[57600,14400,52],[57600,14400,64]],
    take:[[14280,8560,67],[29040,7120,66],[43116,8280,64],[57720,9600,71]]},
};
const assets=['/src/send-patch-model.js','/src/send-patch-view.css','/src/send-patch-view.js'];
// Serializes into each browser. No product renderer, table, or DSP calls.
function expectedPCM(c,route,gain,bus) {
  function stem(rows,take) {
    const out=new Float32Array(c.frames);
    for(const [on,len,key] of rows) {
      const hz=440*2**((key-69)/12);
      for(let i=0;i<len;i++) {
        const x=(i/48000)*hz*2*Math.PI;
        const attack=i/96, release=(len-i)/240;
        const coeff=Math.min(attack,release,1)*(take?.14:.10);
        out[on+i]+=coeff*(take?Math.sin(x)+.28*Math.sin(2*x)+.11*Math.sin(3*x):Math.sin(x));
      }
    }
    return out;
  }
  const bed=stem(c.bed,false),take=stem(c.take,true);
  const out=new Float32Array(c.frames),wetScale=(route==='pre'?1:gain)*.25;
  for(let i=0;i<out.length;i++){
    const dry=take[i]*gain, wet=i<7200?0:take[i-7200]*wetScale;
    out[i]=bus==='return'?wet:bed[i]+dry+wet;
  }
  return out;
}
function compare(actual,want,pad) {
  let max=0,padding=0,nonzero=0,tail=0,first=-1,last=-1;
  if(actual.length!==want.length+2*pad)throw Error('wrong native buffer frame length');
  for(let i=0;i<actual.length;i++) {
    const v=actual[i],j=i-pad;
    if(!Number.isFinite(v))throw Error('nonfinite PCM');
    if(j<0||j>=want.length)padding=Math.max(padding,Math.abs(v));
    else {
      if(v!==0){nonzero++; if(first<0)first=j;last=j;}
      max=Math.max(max,Math.abs(v-want[j]));
    }
  }
  // Isolate inaudible coefficients from authored output without claiming an ear test.
  for(let i=7200;i<want.length;i++)if(actual[i+pad]!==0)tail++;
  return {max,padding,nonzero,tail,first,last,samples:actual.length};
}
function checked(x,c,p=0){
  A.ok(x.max<9e-8&&x.nonzero>10000,'independent PCM sample comparison failed: '+JSON.stringify(x));
  A.equal(x.padding,0);
  A.equal(x.samples,c.frames+2*p);
}
async function server(){
  const root=await fs.realpath(process.env.QA_STATIC_DIR||process.env.QA_APP_ROOT||P.resolve(__dirname,'..'));
  const mimes={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
  const s=createServer(async(req,res)=>{
    try{
      if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
      const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      if(path==='/favicon.ico')return res.writeHead(204).end();
      const f=await fs.realpath(P.resolve(root,'.'+path));
      if(!f.startsWith(root+P.sep))return res.writeHead(404).end();
      const data=await fs.readFile(f);
      return res.writeHead(200,{'Content-Type':mimes[P.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:data);
    }catch{if(!res.headersSent)res.writeHead(404);res.end();}
  });
  const port=Number(process.env.QA_PORT||0);
  A.ok(Number.isInteger(port)&&port>=0&&port<=65535);
  await new Promise((yes,no)=>s.once('error',no).listen(port,'127.0.0.1',yes));
  return {s,origin:'http://127.0.0.1:'+s.address().port};
}
function instrument(noCanvas) {
  const Q=window.m442qa={starts:[],ends:[],stops:[],nodes:[],synthetic:[],audio:[],actions:[],effects:[],sourceOrder:[]};
  if(noCanvas){
    const f=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){return ['sdp-canvas','odh-canvas'].includes(this.id)?null:f.apply(this,args);};
  }
  for(const type of ['keydown','touchstart','click','change']){
    document.addEventListener(type,e=>{if(e.isTrusted)Q.actions.push([type,e.target.closest?.('[id]')?.id||'',e.key||'']);},{capture:true,passive:true});
  }
  for(const key of ['AudioContext','webkitAudioContext','Audio']){
    const f=window[key];if(typeof f!=='function')continue;
    window[key]=new Proxy(f,{construct(target,args,newTarget){Q.audio.push(key);return Reflect.construct(target,args,newTarget);}});
  }
  function report(proto,keys){
    for(const key of keys){const f=proto?.[key];if(typeof f!=='function')continue;
      proto[key]=function(...args){Q.effects.push(key);return f.apply(this,args);};
    }
  }
  report(Storage.prototype,['setItem','removeItem','clear']);
  report(History.prototype,['pushState','replaceState']);
  report(window.IDBFactory?.prototype,['open','deleteDatabase']);
  report(HTMLMediaElement.prototype,['play']);
  report(window.Navigator?.prototype,['sendBeacon']);
  report(window.BaseAudioContext?.prototype,['createOscillator']);
  if(navigator.mediaDevices&&typeof navigator.mediaDevices.getUserMedia==='function'){
    navigator.mediaDevices.getUserMedia=()=>{Q.effects.push('getUserMedia');return Promise.reject(Error('real media forbidden in this test'));};
  }
  const original=BaseAudioContext.prototype.createBufferSource, Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  BaseAudioContext.prototype.createBufferSource=function(...args){
    const node=original.apply(this,args);if(Offline&&this instanceof Offline)return node;
    const start=node.start.bind(node),stop=node.stop.bind(node);
    let id;
    node.start=function(...args){
      const ret=start(...args);
      id=Q.starts.length;
      Q.starts.push({args,rate:node.buffer?.sampleRate,channels:node.buffer?.numberOfChannels,pcm:node.buffer?Float32Array.from(node.buffer.getChannelData(0)):null});
      Q.nodes[id]=node; Q.sourceOrder.push(['start',id]);
      const ended=e=>{
        if(!e.isTrusted){Q.synthetic.push(id);return;}
        Q.ends.push({id,time:node.context.currentTime});node.removeEventListener('ended',ended);
      };
      node.addEventListener('ended',ended);
      return ret;
    };
    node.stop=function(...args){Q.stops.push(id);Q.sourceOrder.push(['stop',id]);return stop(...args);};
    return node;
  };
}
const odh=(p,k)=>p.locator('#odh-'+k), sdp=(p,k)=>p.locator('#sdp-'+k);
const opener=p=>odh(p,'send-patch-open'), parentSummary=p=>odh(p,'open').locator(':scope > summary');
const wait=(p,f,v)=>p.waitForFunction(f,v,{timeout:8500,polling:'raf'});
const fire=(l,mode)=>mode==='touch'?l.tap():l.press('Enter');
const card=async p=>await sdp(p,'receipt').count()?sdp(p,'receipt').evaluate(e=>e.value):'';
const outcome=p=>sdp(p,'result').getAttribute('data-outcome');
const done=(p,g)=>sdp(p,'evidence-'+g).getAttribute('data-complete');
const newRequests=(r,from=0)=>[...new Set(r.slice(from).filter(x=>x.startsWith('/src/send-patch')))].sort();
const marker=p=>p.evaluate(()=>m442qa.starts.length);
async function effects(p,silent){
  const x=await p.evaluate(()=>({effects:m442qa.effects, audio:m442qa.audio, starts:m442qa.starts.length,
    local:localStorage.length,session:sessionStorage.length,cookie:document.cookie,
    tag:document.querySelectorAll('input[type=file],audio,video').length}));
  A.deepEqual([x.effects,x.local,x.session,x.cookie,x.tag],[[],0,0,'',0]);
  if(silent)A.deepEqual([x.audio,x.starts],[[],0],'silent action must not create audio graph');
}
async function pick(l,v,mode){
  v=String(v);
  if(mode==='touch')await l.selectOption(v);
  else{
    const [at,want]=await l.evaluate((e,key)=>[e.selectedIndex,[...e.options].findIndex(x=>x.value===key)],v);
    A.ok(at>=0&&want>=0);
    for(let i=0;i<Math.abs(at-want);i++)await l.press(want>at?'ArrowDown':'ArrowUp');
  }
  A.equal(await l.inputValue(),v);
}
async function prepare(p,id,mode,revision='r2'){
  const c=LAB[id];
  await pick(odh(p,'case'),id,mode);
  await pick(odh(p,'version'),revision,mode);
  await pick(odh(p,'bundle'),'both',mode);
  await pick(odh(p,'offset'),c.shift,mode);
  await pick(odh(p,'rights'),'handoff',mode);
  await fire(odh(p,'mode-silent'),mode);
  await fire(odh(p,'read-a'),mode);
  await fire(odh(p,'read-b'),mode);
  await fire(odh(p,'check'),mode);
  const value=await odh(p,'receipt').evaluate(e=>e.value);
  A.equal(await odh(p,'result').getAttribute('data-outcome'),revision==='r2'?'pass':'revise');
  return value;
}
async function root(p,mode){
  await wait(p,()=>document.querySelector('#hf-B')?.options.length>1);
  A.equal(await odh(p,'open').getAttribute('open'),null);
  await fire(parentSummary(p),mode);
  await odh(p,'case').waitFor({state:'visible'});
  A.ok(await opener(p).isHidden());
}
async function open(p,mode,requests){
  A.ok(await opener(p).isVisible(),'real proof did not reveal continuation opener');
  const n=await marker(p);
  await fire(opener(p),mode);
  await sdp(p,'route-pre').waitFor({state:'visible'});
  await wait(p,()=>!!document.querySelector('link[href$="/send-patch-view.css"]')?.sheet
    ||performance.getEntriesByType('resource').some(x=>x.name.endsWith('/send-patch-view.css')));
  A.deepEqual(newRequests(requests),assets,'unexpected lazy asset inventory');
  A.equal(await marker(p),n,'opening automatically starts playback');
  A.equal(await card(p),'');
  A.ok(await sdp(p,'route-post').getAttribute('aria-pressed')==='false');
  return n;
}
async function blocked(p,json,requests) {
  const before=await odh(p,'result').getAttribute('data-outcome'), mark=requests.length;
  await p.evaluate(text=>{
    // UI display can be edited from DevTools, but is not a live receipt.
    const old=document.querySelector('#odh-receipt'), button=document.querySelector('#odh-send-patch-open');
    old.value=text; old.dispatchEvent(new Event('input')); old.dispatchEvent(new Event('change'));
    button.hidden=false;button.disabled=false;
  },json);
  // A trusted interaction still must not authorize from forged visible state.
  if(await opener(p).isVisible()&&await opener(p).isEnabled())await opener(p).press('Enter');
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  A.equal(await sdp(p,'route-pre').count(),0);
  A.deepEqual(newRequests(requests,mark),[]);
  A.equal(await odh(p,'result').getAttribute('data-outcome'),before);
  // Restore only test-authored DOM edits; product state is left untouched.
  await p.evaluate(()=>{
    document.querySelector('#odh-receipt').value='';
    const b=document.querySelector('#odh-send-patch-open');b.hidden=true;b.disabled=true;
  });
}
async function dimensions(p,noCanvas){
  if(noCanvas)await sdp(p,'fallback').waitFor({state:'visible'});
  else await wait(p,()=>document.querySelector('#sdp-canvas')?.dataset.renderer==='perspective');
  const out=await p.evaluate(()=>{
    const panel=document.getElementById('odh-send-patch-host');
    const sizes=[...panel.querySelectorAll('button')].filter(e=>e.getClientRects().length).map(e=>{
      const {width,height}=e.getBoundingClientRect();return [e.id,width,height];
    });
    const canvas=document.getElementById('sdp-canvas');
    return {sizes,width:innerWidth,doc:document.documentElement.scrollWidth,
      renderer:canvas?.getAttribute('data-renderer'),fallback:!!document.getElementById('sdp-fallback')?.getClientRects().length};
  });
  A.equal(out.width,320); A.equal(out.doc,320,'320px viewport overflows');
  A.ok(out.sizes.length>=7,'native fallback controls missing');
  for(const [id,w,h] of out.sizes)A.ok(w>=43.99&&h>=43.99,id+' is undersized: '+w+'×'+h);
  if(noCanvas)A.equal(out.fallback,true);
  else A.equal(out.renderer,'perspective');
  return {nativeMin:Math.min(...out.sizes.flatMap(x=>x.slice(1))),fallback:out.fallback};
}
async function shape(p){
  return sdp(p,'canvas').evaluate(async el=>{
    const {sendPatchGeometry,hitSendPatchRoute}=await import('/src/send-patch-view.js');
    const {width,height}=el.getBoundingClientRect(), g=sendPatchGeometry(width,height);
    return {width,height,targets:g.targets, hits:g.targets.map(t=>hitSendPatchRoute(g,t.x,t.y))};
  });
}
async function canvasChoice(p,route){
  const can=sdp(p,'canvas');await can.scrollIntoViewIfNeeded();
  const g=await shape(p);
  A.equal(g.targets.length,2,'expected exactly two patch sockets');
  for(const t of g.targets){
    A.ok(t.w>=43.99&&t.h>=43.99,'undersized projected socket');
    A.ok(t.left>=-.01&&t.top>=-.01&&t.left+t.w<=g.width+.01&&t.top+t.h<=g.height+.01,'projected socket outside canvas');
  }
  const names=g.targets.map(t=>t.route??t.id??t.value);
  A.deepEqual(g.hits,names);
  const target=g.targets[names.indexOf(route)];A.ok(target,'target socket missing '+route);
  const readRaster=()=>can.evaluate(el=>{
    const p=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
    let n=0,hash=2166136261;
    for(let i=0;i<p.length;i++){hash=Math.imul(hash^p[i],16777619);if((i&3)===3&&p[i]>0)n++;}
    return {coverage:n/(p.length/4),hash:hash>>>0};
  });
  // No movement or rendering counts as an audio action.
  const n=await marker(p), before=await readRaster();
  const cnt=await p.evaluate(()=>m442qa.actions.filter(([kind,id])=>kind==='touchstart'&&id==='sdp-canvas').length);
  await can.tap({position:{x:target.x,y:target.y}});
  A.equal(await p.evaluate(()=>m442qa.actions.filter(([kind,id])=>kind==='touchstart'&&id==='sdp-canvas').length),cnt+1);
  A.equal(await sdp(p,'route-'+route).getAttribute('aria-pressed'),'true');
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const after=await readRaster();
  A.ok(after.coverage>.55,'projected scene draws too little');
  A.notEqual(before.hash,after.hash,'picked socket did not rerender the patch cable');
  A.equal(await marker(p),n,'patch action automatically played sound');
  return Math.min(...g.targets.flatMap(t=>[t.w,t.h]));
}
async function checkNotPassed(p,mode){
  if(await sdp(p,'check').isEnabled())await fire(sdp(p,'check'),mode);
  A.notEqual(await outcome(p),'pass');
  A.equal(await card(p),'');
}
async function audition(p,id,route,label){
  const ix=await marker(p),c=LAB[id],gain=label==='unity'?1:.5;
  await fire(sdp(p,'play-'+label),'touch');
  await wait(p,n=>m442qa.starts.length===n,ix+1);
  const x=await p.evaluate(({ix,c,route,gain,w,diff})=>{
    const x=m442qa.starts[ix],want=(new Function('return ('+w+')'))()(c,route,gain,'master');
    return {rate:x.rate,channels:x.channels,args:x.args,pcm:(new Function('return ('+diff+')'))()(x.pcm,want,0)};
  },{ix,c,route,gain,w:expectedPCM.toString(),diff:compare.toString()});
  checked(x.pcm,c);A.equal(x.rate,R);A.equal(x.channels,1);
  A.equal(x.args.length,1,'clock start must not separately specify duration or offset');
  A.ok(Number.isFinite(x.args[0])&&x.args[0]>=0);
  return {ix,when:x.args[0],...x.pcm};
}
async function complete(p,id,label,run){
  const end=await wait(p,x=>m442qa.ends.find(e=>e.id===x),run.ix);
  A.ok((await end.jsonValue()).time-run.when>=LAB[id].frames/R-.005,'native audio ended before the full master extent');
  await wait(p,k=>document.querySelector('#sdp-evidence-'+k)?.dataset.complete==='true',label);
  A.equal(await p.evaluate(ix=>m442qa.stops.includes(ix),run.ix),false);
}
async function stop(p,label,run,mode){
  await fire(sdp(p,'stop'),mode);
  await wait(p,i=>m442qa.stops.includes(i),run.ix);
  A.equal(await done(p,label),'false');
}
async function checkCard(p,id,mode){
  A.equal(await outcome(p),'pass');
  const proof=JSON.parse(await card(p)),c=LAB[id];
  A.equal(await sdp(p,'receipt').evaluate(e=>e.readOnly),true,'receipt is an immutable display copy');
  for(const [k,v] of Object.entries({caseId:id,revision:'r2',placement:c.shift,route:c.route,rate:R,delayFrames:D,sendLevel:S})){
    A.equal(proof[k],v,'receipt lost '+k);
  }
  A.equal(proof.modality,mode);
  A.equal(proof.upstreamMethod,'event-reading');
  A.deepEqual([proof.bundle,proof.permission,proof.frames],['both','handoff',c.frames]);
  A.deepEqual([proof.unity.dryCoefficient,proof.unity.wetCoefficient,proof.half.dryCoefficient,proof.half.wetCoefficient],
    [1,S,.5,c.route==='pre'?S:S*.5]);
  for(const row of [proof.unity,proof.half])A.deepEqual([row.takeEndFrame,row.returnEndFrame],[c.dryEnd,c.wetEnd]);
  return proof;
}
async function numericEvidence(p,route,label){
  const gain=label==='unity'?1:.5, e=sdp(p,'evidence-'+label);
  A.equal(await e.getAttribute('data-complete'),'true');
  const [dry,wet]=await e.evaluate(x=>[Number(x.dataset.dry),Number(x.dataset.wet)]);
  A.equal(dry,gain);A.equal(wet,(route==='pre'?1:gain)*S);
}
async function sessionCase(p,id,mode,requests){
  const c=LAB[id], wrong=c.route==='pre'?'post':'pre';
  await prepare(p,id,mode);
  await open(p,mode,requests);
  const d=await dimensions(p,mode!=='touch');
  await checkNotPassed(p,mode);
  let evidence;
  if(mode==='touch'){
    const hit=await canvasChoice(p,c.route);
    const interrupted=await audition(p,id,c.route,'half');
    const synthetic=await p.evaluate(i=>{
      m442qa.nodes[i].dispatchEvent(new Event('ended'));
      return {seen:m442qa.synthetic.at(-1),credit:document.querySelector('#sdp-evidence-half').dataset.complete};
    },interrupted.ix);
    A.deepEqual(synthetic,{seen:interrupted.ix,credit:'false'},'forged completion was credited');
    await stop(p,'half',interrupted,mode);
    await checkNotPassed(p,mode);
    const unity=await audition(p,id,c.route,'unity');await complete(p,id,'unity',unity);
    await checkNotPassed(p,mode);
    A.equal(await sdp(p,'comparison').getAttribute('data-return-ratio'),null);
    const half=await audition(p,id,c.route,'half');await complete(p,id,'half',half);
    await fire(sdp(p,'check'),mode);
    evidence={hit,native:[interrupted,unity,half],card:await checkCard(p,id,'native-audio')};
  }else{
    await fire(sdp(p,'mode-silent'),mode);
    await fire(sdp(p,'route-'+wrong),mode);
    await fire(sdp(p,'read-unity'),mode);await numericEvidence(p,wrong,'unity');
    await checkNotPassed(p,mode);
    await fire(sdp(p,'read-half'),mode);await numericEvidence(p,wrong,'half');
    A.equal(await sdp(p,'comparison').getAttribute('data-return-ratio'),wrong==='pre'?'1':'0.5');
    await fire(sdp(p,'check'),mode);
    A.equal(await outcome(p),'revise');A.equal(await card(p),'','wrong send point generated a receipt');
    await fire(sdp(p,'route-'+c.route),mode);
    A.equal(await done(p,'unity'),'false');A.equal(await done(p,'half'),'false');
    await checkNotPassed(p,mode);
    await fire(sdp(p,'read-unity'),mode);await numericEvidence(p,c.route,'unity');
    await fire(sdp(p,'read-half'),mode);await numericEvidence(p,c.route,'half');
    await fire(sdp(p,'check'),mode);
    evidence={wrong,correct:c.route,card:await checkCard(p,id,'event-reading')};
    await fire(sdp(p,'mode-audio'),mode);
    A.equal(await done(p,'unity'),'false');A.equal(await done(p,'half'),'false');
    await checkNotPassed(p,mode);
  }
  await fire(sdp(p,'close'),mode);
  A.equal(await sdp(p,'route-pre').count(),0,'close did not tear down annex');
  A.equal(await p.evaluate(()=>document.activeElement.id),'odh-send-patch-open','internal close lost focus');
  return {id,d,evidence};
}
async function independentOffline(p){
  const rows=Object.entries(LAB).flatMap(([id,c])=>['pre','post'].flatMap(route=>[1,.5].flatMap(gain=>['master','return'].map(bus=>({id,c,route,gain,bus})))));
  const result=await p.evaluate(async ({rows,k,expected,check})=>{
    const H=await import('/src/overdub-handoff-model.js'), M=await import('/src/send-patch-model.js');
    const C=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    const wave=(new Function('return ('+expected+')'))(), cmp=(new Function('return ('+check+')'))();
    const rendered={};const traces=[];
    for(const {id,c,route,gain,bus} of rows){
      const proof=H.overdubReceipt(id,{revision:'r2',bundle:'both',placement:c.shift,permission:'handoff'});
      const plan=M.sendPatchPlan(proof,route,gain,bus), ctx=new C(1,c.frames+2*k,48000);
      if(!plan||plan.frames!==c.frames)throw Error('invalid offline session plan');
      M.playSendPatch(ctx,plan,{at:k/48000});
      const b=await ctx.startRendering(), x=b.getChannelData(0);
      rendered[[id,route,gain,bus]]=x;
      traces.push({id,route,gain,bus,rate:b.sampleRate,...cmp(x,wave(c,route,gain,bus),k)});
    }
    const equality=[];
    for(const id of ['guide','transfer']){
      const c=rows.find(r=>r.id===id).c,get=(r,g,b)=>rendered[[id,r,g,b]];
      const P=get('pre',1,'master'),Q=get('post',1,'master'),ph=get('pre',.5,'master'),qh=get('post',.5,'master'),
            wr=get('pre',.5,'return'),qr=get('post',.5,'return');
      const Pwet=get('pre',1,'return'),Qwet=get('post',1,'return');
      let equal=0,wetEqual=0,ratio=0,dryEqual=0,fullPre=0,nonzero=0,late=0,peak=0;
      for(let i=0;i<P.length;i++){
        equal=Math.max(equal,Math.abs(P[i]-Q[i]));
        wetEqual=Math.max(wetEqual,Math.abs(Pwet[i]-Qwet[i]));
        ratio=Math.max(ratio,Math.abs(wr[i]-2*qr[i]));
        fullPre=Math.max(fullPre,Math.abs(wr[i]-Pwet[i]));
        dryEqual=Math.max(dryEqual,Math.abs((ph[i]-wr[i])-(qh[i]-qr[i])));
        const d=Math.abs(ph[i]-qh[i]);peak=Math.max(peak,d);
        if(d>1e-7)nonzero++;
        if(d>1e-7&&i>=k+c.dryEnd&&i<k+c.wetEnd)late++;
      }
      equality.push({id,equal,wetEqual,ratio,dryEqual,fullPre,nonzero,late,peak});
    }
    return {traces,equality};
  },{rows,k:pad,expected:expectedPCM.toString(),check:compare.toString()});
  for(const x of result.traces){
    const c=LAB[x.id];checked(x,c,pad);A.equal(x.rate,R);
    if(x.bus==='return'){A.equal(x.first,c.take[0][0]+D+1,'return first sample at wrong delay');A.equal(x.last,c.wetEnd-1,'echo tail ended at wrong exclusive frame');}
  }
  for(const e of result.equality){
    A.deepEqual([e.equal,e.wetEqual,e.ratio,e.fullPre],[0,0,0,0],'unity identical and half-wet ratio requirements');
    A.ok(e.dryEqual<9e-8);
    A.ok(e.nonzero>29000&&e.late>7150&&e.peak>.015&&e.peak<.025,JSON.stringify(e));
  }
  return {plans:result.traces.length,samples:result.traces.reduce((a,x)=>a+x.samples,0),max:Math.max(...result.traces.map(x=>x.max)),relations:result.equality};
}
async function revocation(p,mode,requests) {
  // Tear down an in-flight M442 native buffer when a new M441 edit revokes the
  // lease; no later native callback can create a record for that old case.
  const id='guide';
  const correct=await prepare(p,id,mode);
  await open(p,mode,requests);
  let stopId=null;
  if(mode==='touch'){
    await canvasChoice(p,'post');
    const flight=await audition(p,id,'post','half');
    stopId=flight.ix;
  }else{
    await fire(sdp(p,'mode-silent'),mode);
    await fire(sdp(p,'route-post'),mode);
    await fire(sdp(p,'read-half'),mode);
  }
  await pick(odh(p,'version'),'r1',mode);
  if(stopId!==null)await wait(p,id=>m442qa.stops.includes(id),stopId);
  A.equal(await sdp(p,'route-post').count(),0);
  A.ok(await opener(p).isHidden());
  A.equal(await card(p),'');
  await blocked(p,correct,requests);
  // Restore identical visible fields without performing the new M441 read
  // and check. Returning to the old values cannot resurrect earlier proof.
  await pick(odh(p,'version'),'r2',mode);
  A.ok(await opener(p).isHidden());
  A.equal(await sdp(p,'route-post').count(),0);
  await prepare(p,id,mode);
  await open(p,mode,requests);
  await fire(odh(p,'reset'),mode);
  A.ok(await opener(p).isHidden());A.equal(await sdp(p,'route-post').count(),0);
  await prepare(p,id,mode);
  await open(p,mode,requests);
  await fire(parentSummary(p),mode);
  A.ok(await opener(p).isHidden());A.equal(await sdp(p,'route-post').count(),0);
  await fire(parentSummary(p),mode);
  A.ok(await opener(p).isHidden());
  A.equal(await sdp(p,'route-post').count(),0);
  return {liveStop:stopId,forgedReceiptRejected:true,resetRevokes:true,closeRevokes:true};
}
async function pendingMount(p,mode,requests){
  let seen, allow;
  const pending=new Promise(resolve=>{seen=resolve;});
  const released=new Promise(resolve=>{allow=resolve;});
  const path='**/src/send-patch-view.js';
  const hold=async r=>{seen();await released;return r.fallback();};
  await p.route(path,hold);
  try {
    await fire(opener(p),mode);
    // Playwright's own timeout doesn't cover a Promise controlled by a route.
    let timer;
    try{await Promise.race([pending,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('optional module was not requested')),5000);})]);}
    finally{clearTimeout(timer);}
    await pick(odh(p,'version'),'r1',mode);
    A.equal(await odh(p,'send-patch-host').getAttribute('aria-busy'),null);
    const response=p.waitForResponse(r=>r.url().endsWith('/src/send-patch-view.js'));
    allow();
    A.equal((await response).status(),200);
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    A.equal(await sdp(p,'route-pre').count(),0,'revoked async import revived the previous panel');
    A.ok(await opener(p).isHidden());
  }finally{allow();await p.unroute(path,hold);}
}
async function newParentPlay(p,requests){
  const id='guide',mode='touch';
  await prepare(p,id,mode);
  await fire(odh(p,'mode-audio'),mode);
  A.ok(await opener(p).isHidden());
  for(const side of ['a','b']){
    const n=await marker(p);
    await fire(odh(p,'play-'+side),mode);
    await wait(p,i=>m442qa.starts.length===i+1,n);
    await wait(p,s=>document.querySelector('#odh-open').getAttribute('data-heard-'+s)==='true',side);
  }
  await fire(odh(p,'check'),mode);
  await open(p,mode,requests);
  await canvasChoice(p,'post');
  const older=await audition(p,id,'post','half');
  const n=await marker(p);
  await fire(odh(p,'play-b'),mode);
  await wait(p,i=>m442qa.starts.length===i+1,n);
  const events=await p.evaluate(([old,replay])=>m442qa.sourceOrder.filter(([kind,i])=>
    (kind==='stop'&&i===old)||(kind==='start'&&i===replay)),[older.ix,n]);
  A.deepEqual(events,[['stop',older.ix],['start',n]],'M441 and M442 both scheduled audio');
  A.ok(await opener(p).isHidden());
  A.equal(await sdp(p,'route-post').count(),0);
  await fire(odh(p,'stop'),mode);
  await wait(p,i=>m442qa.stops.includes(i),n);
  A.ok(await opener(p).isHidden(),'cancelling the new playback revived earlier proof');
  return {oldStop:older.ix,parentNew:n,stateCleared:true};
}
async function runMode(b,host,mode,problem){
  const ctx=await b.newContext({viewport:{width:320,height:740},hasTouch:mode==='touch',
    forcedColors:mode==='forced'?'active':'none',reducedMotion:'reduce',serviceWorkers:'block'});
  const p=await ctx.newPage(),requests=[];
  p.setDefaultTimeout(8500);
  p.on('pageerror',e=>problem.errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error'||/ResizeObserver loop/i.test(m.text()))problem.errors.push(m.text());});
  p.on('response',r=>{if(r.status()>=400)problem.http.push([r.status(),r.url()]);});
  try{
    await ctx.route('**/*',r=>{
      const req=r.request(), url=new URL(req.url());
      requests.push(url.pathname);
      if(url.origin!==host.origin||!['GET','HEAD'].includes(req.method())){problem.requests.push([req.method(),req.url()]);return r.abort();}
      if(req.resourceType()==='media'||/\.(?:flac|wav|mp3|ogg|m4a|mp4|webm|opus)$/i.test(url.pathname))problem.media.push(url.pathname);
      return r.continue();
    });
    await p.addInitScript(instrument,mode==='noCanvas');
    A.equal((await p.goto(host.origin+pagePath))?.status(),200);
    await root(p,mode);
    await effects(p,true);
    A.equal(await sdp(p,'route-pre').count(),0);
    A.deepEqual(newRequests(requests),[]);
    A.equal(await prepare(p,'guide',mode,'r1'),'');
    A.ok(await opener(p).isHidden(),'R1 result exposed continuation');
    const proof=await prepare(p,'guide',mode);
    A.ok(proof.includes('"revision": "r2"'));
    A.deepEqual(newRequests(requests),[],'good receipt alone fetched continuation assets');
    A.equal(await sdp(p,'route-pre').count(),0,'receipt alone mounted continuation');
    await pick(odh(p,'version'),'r1',mode);
    // Do not call product internals to acquire a lease; spoof only presentation.
    await blocked(p,proof,requests);
    await effects(p,true);
    await prepare(p,'guide',mode);
    await pendingMount(p,mode,requests);
    const guide=await sessionCase(p,'guide',mode,requests);
    const transfer=await sessionCase(p,'transfer',mode,requests);
    const revoke=await revocation(p,mode,requests);
    const competingPlay=mode==='touch'?await newParentPlay(p,requests):null;
    await effects(p,mode!=='touch');
    const witness=await p.evaluate(()=>{
      const t=m442qa;
      return {touches:t.actions.filter(([type,id])=>type==='touchstart'&&id==='sdp-canvas').length,
        keys:t.actions.filter(([type,id,key])=>type==='keydown'&&id.startsWith('sdp-')&&key==='Enter').length,
        starts:t.starts.length,stops:t.stops.length,natural:t.ends.filter(({id})=>!t.stops.includes(id)).length,
        forged:t.synthetic.length};
    });
    if(mode==='touch')A.deepEqual(witness,{touches:4,keys:0,starts:11,stops:5,natural:6,forged:2});
    else { A.ok(witness.keys>=15); A.deepEqual([witness.touches,witness.starts,witness.stops,witness.natural,witness.forged],[0,0,0,0,0]); }
    const pcm=mode==='touch'?await independentOffline(p):null;
    const last=requests.length;
    A.equal((await p.reload())?.status(),200);
    await root(p,mode);
    A.deepEqual(newRequests(requests,last),[]);
    await effects(p,true);
    return {mode,guide,transfer,revoke,competingPlay,witness,pcm,coldReload:true,pendingMountRevoked:true};
  }finally{await ctx.close();}
}
(async()=>{
  let host,browser;
  try{
    host=await server();
    browser=await PW[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
      args:engine==='chromium'?['--disable-dev-shm-usage']:[]});
    const modes=[],problem={errors:[],http:[],requests:[],media:[]};
    for(const mode of ['touch','noCanvas','forced']){
      try{modes.push(await runMode(browser,host,mode,problem));}
      catch(e){e.message=engine+'/'+mode+': '+e.message;throw e;}
    }
    A.deepEqual(problem,{errors:[],http:[],requests:[],media:[]});
    console.log(JSON.stringify({engine,version:browser.version(),serve:process.env.QA_STATIC_DIR?'static':'source',
      modes,problem,physicalHardwareVerified:false,academicAcceptance:false,learnerOutcomes:false}));
  }finally{
    await browser?.close();
    if(host?.s.listening)await new Promise((yes,no)=>host.s.close(e=>e?no(e):yes()));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
