'use strict';
// Real browser AudioContext.suspend()/resume(), not an OS/device interruption.
const A = require('node:assert/strict');
const pw = require('playwright');
const { spawn } = require('node:child_process');
const http = require('node:http');
const { once } = require('node:events');
const { resolve } = require('node:path');
const root = resolve(process.env.QA_APP_ROOT || resolve(__dirname, '..'));
const port = Number(process.env.QA_PORT || 6994), origin = 'http://127.0.0.1:' + port;
const engine = process.env.QA_BROWSER || 'chromium', old = process.env.QA_EXPECT_OLD === '1';
const tapPath = '/__qa_hall_interrupt_capture.js';
const worklet = `class HallTrace extends AudioWorkletProcessor {
 constructor(){super();this.batch=[];}
 process(input, output) {
  const a = input[0], reference = input[1]?.[0], n = output[0][0].length; let squares=0, peak=0;
  for(const ch of a ?? []) for (const x of ch) { squares += x*x; peak=Math.max(peak,Math.abs(x)); }
  this.batch.push({from:currentFrame,n,squares,peak,marker:reference?.[0]??null});
  if(this.batch.length===16){this.port.postMessage(this.batch);this.batch=[];}
  return true;
 }
} registerProcessor('hall-trace', HallTrace);`;
(async () => {
 const srv = spawn(process.execPath, ['server.mjs'], { cwd: root, env: { ...process.env, PORT: String(port + 1) }, stdio: 'ignore' });
 const upstream = 'http://127.0.0.1:' + (port + 1);
 const proxy = http.createServer((req,res)=>{
  if (new URL(req.url, origin).pathname===tapPath) { res.setHeader('content-type','text/javascript'); res.end(worklet); return; }
  const out=http.request(upstream+req.url,{method:req.method,headers:req.headers},reply=>{
   res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);
  });out.on('error',()=>res.writeHead(502).end());req.pipe(out);
 });
 let browser;
 try {
  await new Promise((ok,fail)=>{proxy.once('error',fail);proxy.listen(port,'127.0.0.1',ok);});
  for(let i=0;i<120;i++){
   if(await fetch(origin+'/').then(r=>r.ok).catch(()=>false))break;
   if(i===119)throw Error('server not ready');
   await new Promise(r=>setTimeout(r,50));
  }
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--no-sandbox']}:{})});
  const page=await browser.newPage({viewport:{width:320,height:568},reducedMotion:'reduce'}), errors=[], external=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin){external.push(u.href);return r.abort();}
   return r.continue();
  });
  await page.addInitScript(path=>{
   const q=window.trace={starts:[],stops:[],masters:[],blocks:[],states:[],disconnected:[],disconnectStates:[],contexts:0,error:null};
   const C=window.AudioContext||window.webkitAudioContext;
   const con=AudioNode.prototype.connect,dis=AudioNode.prototype.disconnect;
   const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
   const ids=new WeakMap();
   class Observed extends C {
    constructor(...args){
     super(...args);q.ctx=this;q.contexts++;q.recorder=null;const blocks=q.blocks=[];
     this.addEventListener('statechange',()=>q.states.push(this.state));
     this.audioWorklet.addModule(path).then(()=>{
      const recorder=q.recorder=new AudioWorkletNode(this,'hall-trace',{numberOfInputs:2,numberOfOutputs:1,
       outputChannelCount:[2],channelCount:2,channelCountMode:'explicit'});
      recorder.port.onmessage=e=>blocks.push(...e.data);
      // Capture product signal on input 0 and an independent marker on 1.
      // The worklet's output is zero; the marker is never audible.
      const keep=this.createConstantSource();keep.offset.value=.125;
      con.call(keep,recorder,0,1);keep.start();con.call(recorder,this.destination);
      for(const master of q.masters)if(master.context===this&&!q.disconnected.includes(q.masters.indexOf(master)))con.call(master,recorder);
     }).catch(e=>q.error=e.message);
    }
   }
   if(window.AudioContext)window.AudioContext=Observed;else window.webkitAudioContext=Observed;
   AudioNode.prototype.connect=function(dst,...args){
    const r=con.call(this,dst,...args);
    if(q.ctx&&dst===q.ctx.destination&&this instanceof GainNode){
     q.masters.push(this);if(q.recorder)con.call(this,q.recorder);
    }
    return r;
   };
   AudioNode.prototype.disconnect=function(...args){
    const r=dis.apply(this,args),i=q.masters.indexOf(this);
    if(i>=0&&!args.length){q.disconnected.push(i);q.disconnectStates.push(q.ctx.state);}
    return r;
   };
   OscillatorNode.prototype.start=function(at=0,...args){
    const r=start.call(this,at,...args);
    ids.set(this,q.starts.length);q.starts.push({at,hz:this.frequency.value});return r;
   };
   OscillatorNode.prototype.stop=function(...args){
    q.stops.push({id:ids.get(this),argc:args.length,at:args[0]??null});return stop.apply(this,args);
   };
  },tapPath);
  const reports=[];
  for(const [mode,id,n,step,shiftFocus] of [['guided','start',30,.36,false],['poly-guided','poly-start',64,.31,true],['poly-guided','poly-start',64,.31,false],['listen','listen',60,.31,false]]){
   await page.goto(origin+'/concert-hall.html');
   await page.locator('[data-mode="'+mode+'"]').press('Enter');
   const start=page.locator('#hall-'+id), result=page.locator('#hall-feedback');
   await start.press('Enter');
   await page.waitForFunction(n=>trace.error || (trace.starts.length===n&&trace.recorder&&trace.ctx.state==='running'),n);
   A.equal(await page.evaluate(()=>trace.error),null);
   if(shiftFocus)await page.locator('#hall-mute').focus();
   if(mode==='listen')await page.locator('#hall-voice-b').focus();
   const choice=mode==='listen'?'#hall-audition-scope':mode==='guided'?'#hall-tap':'[data-pad="a"]';
   if(!shiftFocus)A.equal(await page.locator(choice).evaluate(e=>e===document.activeElement||e.contains(document.activeElement)),true);
   const first=await page.evaluate(()=>Math.min(...trace.starts.map(s=>s.at)));
   const cutAt = shiftFocus ? 12.5 : mode==='guided' ? 7.5 : 4;
   await page.waitForFunction(t=>trace.ctx.currentTime>=t, first+step*cutAt+.085);
   const suspension=await page.evaluate(async()=>{await trace.ctx.suspend();return trace.ctx.currentTime;});
   await page.waitForFunction(()=>trace.states.includes('suspended'));
   const active=old && mode!=='listen';
   if(!active)await start.evaluate(e=>new Promise((ok,fail)=>{
    if(!e.textContent.includes('停止'))return ok();
    const watch=new MutationObserver(()=>{if(!e.textContent.includes('停止')){watch.disconnect();ok();}});
    watch.observe(e,{childList:true,subtree:true,characterData:true});
    setTimeout(()=>{watch.disconnect();fail(new Error('did not cancel audio stop button'));},3000);
   }));
   else A.match(await start.textContent(),/停止/);
   const observed=await page.evaluate(()=>({
    disconnected:trace.disconnected.slice(), immediate:trace.stops.filter(s=>s.argc===0).map(s=>s.id),
    focus:document.activeElement.id, hidden:document.hidden, sourceCount:trace.starts.length,
    disconnectStates:trace.disconnectStates.slice(), contexts:trace.contexts,
   }));
   A.equal(observed.hidden,false);A.equal(observed.sourceCount,n);
   A.deepEqual(observed.disconnected,active?[]:[0]);
   A.deepEqual(observed.disconnectStates,active?[]:['suspended']);A.equal(observed.contexts,1);
   A.deepEqual([...new Set(observed.immediate)].sort((a,b)=>a-b),active?[]:Array.from({length:n},(_,i)=>i));
   if(!old||shiftFocus)A.equal(observed.focus,shiftFocus?'hall-mute':'hall-'+id);
   const onsets=await page.evaluate(t=>[...new Set(trace.starts.map(s=>s.at))]
    .filter(at=>at>=t+.07).sort((a,b)=>a-b).slice(0,2),suspension);
   A.equal(onsets.length,2,'missing two distinct future onsets');
   const end=onsets.at(-1)+.072;
   await page.evaluate(()=>trace.ctx.resume());
   await page.waitForFunction(t=>trace.ctx.state==='running'&&trace.blocks.at(-1)?.from/trace.ctx.sampleRate>=t,end+.05);
   const pcm=await page.evaluate(({before,until,first,step,active,onsets})=>{
    const r=trace.ctx.sampleRate;
    function meter(a,b,strict=true){
     const lo=Math.ceil(a*r/128)*128, hi=Math.floor(b*r/128)*128;
     const blocks=trace.blocks.filter(x=>x.from>=lo&&x.from<hi).sort((a,b)=>a.from-b.from);
     if(strict && (blocks.length!==(hi-lo)/128||blocks.some((x,i)=>x.n!==128||x.marker!==.125||x.from!==lo+128*i)))throw Error('PCM coverage missing '+JSON.stringify({lo,hi,n:blocks.length,bad:blocks.find((x,i)=>x.n!==128||x.marker!==.125||x.from!==lo+128*i),range:[blocks.at(0)?.from,blocks.at(-1)?.from]}));
     const valid=blocks.filter(x=>x.marker===.125 && x.n===128);
     return {blocks:valid.length,peak:valid.length?Math.max(...valid.map(x=>x.peak)):0,
      rms:valid.length?Math.sqrt(valid.reduce((s,x)=>s+x.squares,0)/(2*128*valid.length)):0};
    }
    // The phases are not tuned from measured signal. The predeclared
    // witnesses are the first two distinct authored onsets inside the
    // post-resume deadline; full coverage is required at both onsets.
    const witnessed=onsets.map(t=>({relative:Math.round((t-first)*1000000),...meter(t+.012,t+.057,!active)}));
    return {positive:meter(first+2*step,first+4*step,false),
     ambient:meter(before+.10,until,false), witnessed,rate:r};
   },{before:suspension,until:end,first,step,active,onsets});
   A.ok(pcm.positive.peak>.02,JSON.stringify(pcm));
   if(active)A.ok(pcm.ambient.peak>.02&&pcm.witnessed.some(w=>w.peak>.02),JSON.stringify(pcm));
   else {A.equal(pcm.ambient.peak,0,JSON.stringify(pcm));
    A.ok(pcm.witnessed.every(w=>w.blocks>=12&&w.peak===0),JSON.stringify(pcm));}
   A.ok(await result.isHidden());A.equal(await page.locator('[data-mode="transfer"]').isDisabled(),true);
   A.equal(await page.locator('[data-mode="poly-transfer"]').isDisabled(),true);
   A.equal(await page.evaluate(()=>trace.starts.length),n);
   if(active)await start.press('Enter');
   await start.press('Enter');
   await page.waitForFunction(n=>trace.starts.length===n&&trace.masters.length===2,n*2);
   A.match(await start.textContent(),/停止/);
   const schedule=await page.evaluate(n=>[trace.starts.slice(0,n),trace.starts.slice(n)].map(a=>{
    const t0=Math.min(...a.map(e=>e.at));return a.map(e=>[Math.round((e.at-t0)*1e6),e.hz]);}),n);
   A.deepEqual(schedule[0],schedule[1]);
   const restart=await page.evaluate(n=>Math.min(...trace.starts.slice(n).map(s=>s.at)),n);
   await page.waitForFunction(t=>trace.blocks.at(-1)?.from/trace.ctx.sampleRate>=t,restart+.20);
   const restartPcm=await page.evaluate(at=>{
    const r=trace.ctx.sampleRate;
    const b=trace.blocks.filter(x=>x.from>=r*(at+.02) && x.from+x.n<=r*(at+.14) && x.marker===.125);
    return {blocks:b.length,peak:Math.max(...b.map(x=>x.peak))};
   },restart);
   A.ok(restartPcm.blocks>=30 && restartPcm.peak>.02,JSON.stringify(restartPcm));
   A.ok(await result.isHidden());
   A.equal(await page.evaluate(()=>trace.contexts),1);
   reports.push({mode,n,suspension,shiftFocus,observed,pcm,restartPcm});
  }
  let closed=null;
  if(!old){
   await page.goto(origin+'/concert-hall.html');
   await page.locator('[data-mode="guided"]').press('Enter');
   const start=page.locator('#hall-start');
   await start.press('Enter');
   await page.waitForFunction(()=>trace.error||(trace.starts.length===30&&trace.ctx.state==='running'&&trace.recorder));
   A.equal(await page.evaluate(()=>trace.error),null);
   await page.evaluate(async()=>{trace.closed=trace.ctx;await trace.closed.close();});
   await page.waitForFunction(()=>trace.states.includes('closed') && document.getElementById('hall-start').textContent==='开始指挥');
   A.deepEqual(await page.evaluate(()=>[trace.contexts,trace.starts.length,trace.disconnectStates]),[1,30,['closed']]);
   A.ok(await page.locator('#hall-feedback').isHidden());
   await start.press('Enter');
   await page.waitForFunction(()=>trace.ctx!==trace.closed&&trace.ctx.state==='running'&&trace.starts.length===60);
   A.match(await start.textContent(),/停止/);
   closed=await page.evaluate(()=>({oldState:trace.closed.state,newState:trace.ctx.state,contexts:trace.contexts}));
   A.deepEqual(closed,{oldState:'closed',newState:'running',contexts:2});
   const first=await page.evaluate(()=>trace.starts[30].at);
   await page.waitForFunction(t=>trace.error||trace.blocks.at(-1)?.from/trace.ctx.sampleRate>=t,first+.28);
   A.equal(await page.evaluate(()=>trace.error),null);
   closed.freshPeak=await page.evaluate(first=>Math.max(0,...trace.blocks.filter(x=>x.marker===.125&&
    x.from/trace.ctx.sampleRate>=first+.014&&x.from/trace.ctx.sampleRate<=first+.16).map(x=>x.peak)),first);
   A.ok(closed.freshPeak>.02,JSON.stringify(closed));
  }
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
  console.log(JSON.stringify({engine,version:browser.version(),old,reports,closed,hardwareVerified:false}));
 } finally {
  await browser?.close();
  if(proxy.listening)await new Promise(r=>{proxy.close(r);proxy.closeAllConnections?.();});
  if(srv.exitCode===null){srv.kill();await once(srv,'exit');}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
