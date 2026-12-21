'use strict';

// 320px trusted touch and native keyboard (Canvas disabled) through the scored
// room and transport. The browser sample witness checks the exact buffer wired
// to each button; the separate offline fixture checks rendered PCM output.
const A = require('node:assert/strict');
const { realpath, readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { resolve, extname, sep } = require('node:path');
const playwright = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
A.ok(['chromium','webkit'].includes(engine),'Unsupported browser');
const port = Number(process.env.QA_PORT || 0);
A.ok(Number.isInteger(port)&&port>=0&&port<=65535);
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2'};
const id = (p,name) => p.locator('#iob-'+name);
const delay = (p,tap,n) => p.locator('[data-iob-tap="'+tap+'"][data-delay="'+n+'"]');
const prediction = (p,n) => p.locator('[data-iob-prediction="'+n+'"]');
const press = (p,name) => id(p,name).press('Enter');
const grade = p => id(p,'result').getAttribute('data-state');
const audioState = p => id(p,'audio').getAttribute('data-state');
const literal = {
  guide:{ duration:660, early:120, late:300, earlyWrong:90, lateWrong:240, collision:200, prediction:1, wrongPrediction:0,
    parts:[.5,.5], dry:[[80,1],[200,.5]], room:[[80,1],[200,.5],[380,.25]],
    combined:[[80,1],[200,1],[320,.25],[380,.25],[500,.125]],
    foil:[[80,1],[170,.5],[200,.5],[290,.25],[320,.25],[440,.125]] },
  transfer:{duration:700, early:160, late:270, earlyWrong:130, lateWrong:220, collision:250,prediction:0,wrongPrediction:1,
    parts:[.5,-.5], dry:[[90,1],[250,-.5]], room:[[90,1],[250,.5],[360,-.25]],
    combined:[[90,1],[250,0],[360,-.25],[410,-.25],[520,.125]],
    foil:[[90,1],[220,.5],[250,-.5],[310,-.25],[380,-.25],[470,.125]] },
};
async function host() {
  const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
  const server=createServer(async (req,res)=>{
    if(req.method!=='GET') return res.writeHead(405).end();
    try {
      const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      if(path==='/favicon.ico') return res.writeHead(204).end();
      const file=await realpath(resolve(root,'.'+path));
      if(!file.startsWith(root+sep)) return res.writeHead(404).end();
      const data=await readFile(file);
      res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok,fail)=>server.once('error',fail).listen(port,'127.0.0.1',ok));
  return {server,origin:'http://127.0.0.1:'+server.address().port};
}
function installProbe(disableCanvas){
  if(disableCanvas) HTMLCanvasElement.prototype.getContext=()=>null;
  const q=window.impulseLocalQA={starts:[],stops:[],ends:[],touches:[],keys:[],contexts:0,buffers:new Map(),clock:()=>0};
  for(const name of ['AudioContext','webkitAudioContext']){
    const Native=window[name];
    if(Native) window[name]=class extends Native{constructor(...args){super(...args);q.contexts++;}};
  }
  document.addEventListener('pointerdown',e=>{
    if(e.isTrusted&&e.pointerType==='touch') q.touches.push(e.target.id);
  },true);
  document.addEventListener('keydown',e=>{
    if(e.isTrusted) q.keys.push([e.key,e.target.id||e.target.getAttribute('data-iob-tap')||e.target.getAttribute('data-iob-prediction')]);
  },true);
  const proto=window.AudioBufferSourceNode?.prototype;
  if(!proto) return;
  const start=proto.start,stop=proto.stop, nodeIds=new WeakMap();
  proto.start=function(...args){
    const source=q.starts.length+1;
    const result=start.apply(this,args);
    nodeIds.set(this,source); q.buffers.set(source,this.buffer);
    q.clock=()=>this.context.currentTime;
    this.addEventListener('ended',()=>q.ends.push({id:source,at:this.context.currentTime}),{once:true});
    q.starts.push({id:source,duration:this.buffer?.duration,rate:this.buffer?.sampleRate,
      when:args[0]??0,clock:this.context.currentTime});
    return result;
  };
  proto.stop=function(...args){
    const result=stop.apply(this,args);
    q.stops.push({id:nodeIds.get(this)??null,at:this.context.currentTime});
    return result;
  };
}
async function buildPage(browser,origin,touch,issues){
  const context=await browser.newContext({viewport:{width:320,height:735},reducedMotion:'reduce',hasTouch:touch,serviceWorkers:'block'});
  const p=await context.newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror',error=>issues.push(error.message));
  p.on('response',r=>{if(r.status()>=400) issues.push(r.status()+' '+r.url());});
  await context.route('**/*',route=>{
    const req=route.request();
    if(req.method()==='GET'&&new URL(req.url()).origin===origin) return route.continue();
    issues.push('unexpected '+req.method()+' '+req.url());return route.abort();
  });
  await p.addInitScript(installProbe,!touch);
  A.equal((await p.goto(origin+'/impulse-overlap-bench.html')).status(),200);
  await delay(p,'r1',120).first().waitFor({state:'attached'});
  await p.waitForFunction(()=>document.getElementById('iob-main')?.dataset.case==='guide');
  return {p,context};
}
async function layout(p){
  const [w,d]=await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
  A.equal(w,320); A.ok(d<=321,'320px viewport overflow: '+d);
}
async function editingState(p){
  return p.locator('[data-iob-tap][data-delay],[data-iob-prediction]').evaluateAll(nodes=>
    nodes.map(n=>[n.getAttribute('data-iob-tap'),n.getAttribute('data-delay'),n.getAttribute('data-iob-prediction'),n.getAttribute('aria-pressed')])
      .filter(x=>x[3]==='true').map(x=>x.slice(0,3)));
}
async function touchTap(p,tap){
  const canvas=id(p,'canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box=await canvas.boundingBox();
  A.ok(box?.width>=220&&box.height>=145,JSON.stringify(box));
  const tiles=await canvas.evaluate(async el=>{
    const s=await import('/src/impulse-overlap-bench-scene.js');
    return s.echoTapTargets(el.clientWidth,el.clientHeight);
  });
  A.deepEqual(tiles.map(t=>t.id).sort(),['r1','r2']);
  A.ok(tiles.every(t=>t.width>=44&&t.height>=44&&
    t.x-t.width/2>=0&&t.y-t.height/2>=0&&
    t.x+t.width/2<=box.width&&t.y+t.height/2<=box.height),'clipped / undersize touch target');
  const [a,b]=tiles;
  A.ok(Math.abs(a.x-b.x)>=(a.width+b.width)/2||Math.abs(a.y-b.y)>=(a.height+b.height)/2,'touch targets overlap');
  const before=await editingState(p);
  const oldGrade=await grade(p);
  const target=tiles.find(t=>t.id===tap);
  const count=await p.evaluate(()=>impulseLocalQA.touches.filter(t=>t==='iob-canvas').length);
  await canvas.tap({position:{x:target.x,y:target.y}});
  A.equal(await p.evaluate(()=>impulseLocalQA.touches.filter(t=>t==='iob-canvas').length),count+1,'missing trusted native Canvas tap');
  A.equal(await id(p,'main').getAttribute('data-tap'),tap,'tap must select the expected spatial route');
  A.deepEqual(await editingState(p),before,'Canvas preselect must not mutate delay or prediction');
  A.equal(await grade(p),oldGrade,'Canvas tap must not submit');
}
async function selectDelay(p,tap,n,touch){
  if(touch) await touchTap(p,tap);
  const target=delay(p,tap,n);
  if(touch) await target.tap(); else await target.press('Enter');
  A.equal(await target.getAttribute('aria-pressed'),'true',tap+' '+n+' not stored');
}
async function choosePrediction(p,value){
  await prediction(p,value).press('Enter');
  A.equal(await prediction(p,value).getAttribute('aria-pressed'),'true','coefficient not stored');
}
async function assertQuiet(p){
  A.deepEqual(await p.evaluate(()=>[impulseLocalQA.contexts,impulseLocalQA.starts.length]),[0,0],
    'passive residence, preselect, draft, tab or scoring initialized audio');
}
async function solve(p,name,touch){
  const row=literal[name];
  const landmarks=id(p,'room-landmarks');
  A.ok(await landmarks.isVisible(),'text equivalent of first-source measurements is missing');
  const measured=[...(await landmarks.textContent()).matchAll(/(\d+) ms（([+−]?[\d.]+)）/g)]
    .map(([,time,level])=>[Number(time),Number(level.replace('−','-'))]);
  A.deepEqual(measured,row.room,'accessible A-only measurement must preserve time and signed coefficient');
  await press(p,'reset');
  A.deepEqual(await editingState(p),[]);
  A.ok(await id(p,'preview').isDisabled());
  A.ok(await id(p,'witness').isHidden(),'numeric answer leaked before first submit');
  await press(p,'check');
  A.equal(await grade(p),'incomplete');
  await selectDelay(p,'r1',row.earlyWrong,touch);
  await selectDelay(p,'r2',row.lateWrong,touch);
  await choosePrediction(p,row.prediction);
  await press(p,'check');
  A.equal(await grade(p),'retry','same-count earlier reflections not accepted');
  await press(p,'reset');
  await selectDelay(p,'r1',row.early,touch);
  await selectDelay(p,'r2',row.late,touch);
  A.ok(await id(p,'preview').isEnabled(),'valid route can be heard before guessing a coefficient');
  A.ok(await id(p,'witness').isHidden(),'draft routes leaked numerical answer');
  await press(p,'check');
  A.equal(await grade(p),'incomplete','correct echoes without prediction are incomplete');
  await choosePrediction(p,row.wrongPrediction);
  await press(p,'check');
  A.equal(await grade(p),'retry','wrong sign or magnitude not accepted');
  await choosePrediction(p,row.prediction);
  await press(p,'check');
  A.equal(await grade(p),'match',await id(p,'result').textContent());
  await id(p,'witness').waitFor({state:'visible'});
  const contributions=await Promise.all(['arrival-first','arrival-second'].map(x=>id(p,x).getAttribute('data-gain')));
  A.deepEqual(contributions,row.parts.map(String),'positive and polarity-inverted arrivals not preserved individually');
  A.equal(await id(p,'witness').getAttribute('data-count'),'2');
  A.equal(await id(p,'witness').getAttribute('data-gain'),String(row.prediction));
  const empty=id(p,'empty');
  A.ok(await empty.isVisible(),'real empty comparison window missing');
  A.equal(await empty.getAttribute('data-at'),'38');
  A.equal(await empty.getAttribute('data-count'),'0');
  if (name==='transfer') A.match(await id(p,'witness').textContent(),/抵消.*38 ms.*没有路径/,
    'cancellation feedback did not distinguish silent path sum from no arrival');
  await layout(p);
  return {case:name,delays:[row.early,row.late],collisionMs:row.collision,contributions:row.parts,sum:row.prediction};
}
async function waitAudio(p,state,kind) {
  await p.waitForFunction(({state,kind})=>{
    const a=document.getElementById('iob-audio');
    return a?.dataset.state===state&&(!kind||a.dataset.kind===kind);
  },{state,kind});
}
async function wiredPcm(p,source,duration,arrivals){
  const evidence=await p.evaluate(({source,duration,arrivals})=>{
    const b=impulseLocalQA.buffers.get(source);
    if(!b) return null;
    const r=b.sampleRate,n=b.length;
    const ideal=new Float32Array(Math.round(duration*r/1000));
    const tick=Math.round(32*r/1000),kIn=Math.round(.0015*r),kOut=Math.round(.007*r);
    for(const [ms,v] of arrivals){
      const first=Math.round(ms*r/1000);
      for(let j=0;j<tick;j++){
        const x=j/r;
        ideal[first+j]+=.3*v*(.78*Math.sin(1440*Math.PI*x)+.22*Math.sin(3060*Math.PI*x))*
          Math.min(1,j/kIn,(tick-1-j)/kOut)*Math.exp(-105*x);
      }
    }
    const pcm=b.getChannelData(0);
    let maxError=0;
    for(let i=0;i<n;i++) maxError=Math.max(maxError,Math.abs(pcm[i]-ideal[i]));
    return {n,lengthExpected:ideal.length,r,channels:b.numberOfChannels,maxError};
  },{source,duration,arrivals});
  A.ok(evidence&&evidence.channels===1&&evidence.n===evidence.lengthExpected&&evidence.r>=8000&&evidence.maxError<1e-7,
    'button scheduled wrong audio PCM: '+JSON.stringify(evidence));
  return evidence;
}
async function playback(p,button,kind,row,arrivals,interrupt=null){
  const n=await p.evaluate(()=>impulseLocalQA.starts.length);
  const oldGrade=await grade(p);
  await press(p,button);
  await p.waitForFunction(n=>impulseLocalQA.starts.length===n+1,n);
  const source=await p.evaluate(()=>impulseLocalQA.starts.at(-1));
  A.ok(Math.abs(source.duration-row.duration/1000)<.002,JSON.stringify(source));
  const evidence=await wiredPcm(p,source.id,row.duration,arrivals);
  if(interrupt){
    await waitAudio(p,'playing',kind);
    await p.waitForFunction(t=>impulseLocalQA.clock()>=t+.02,Math.max(source.when,source.clock));
    if(typeof interrupt==='function') await interrupt(); else await press(p,interrupt);
    await p.waitForFunction(i=>impulseLocalQA.stops.some(v=>v.id===i),source.id);
    const at=await p.evaluate(i=>impulseLocalQA.stops.find(v=>v.id===i).at,source.id);
    await p.waitForFunction(t=>impulseLocalQA.clock()>=t+.065,at);
    A.ok(['idle','stopped'].includes(await audioState(p)),'interruption produced false completion');
    if(interrupt==='stop') A.equal(await grade(p),oldGrade);
    else A.equal(await grade(p),'unsubmitted');
  } else {
    await waitAudio(p,'complete',kind);
    await p.waitForFunction(i=>impulseLocalQA.ends.some(v=>v.id===i),source.id);
    A.equal(await grade(p),oldGrade,'playing a reference must not alter score');
  }
  return {kind,sampleRate:evidence.r,checkedFrames:evidence.n,maxError:evidence.maxError,
    ...(interrupt?{interruptedBy:typeof interrupt==='function'?'delay edit':interrupt}:{})};
}
(async()=>{
  const {server,origin}=await host();
  let browser;
  try {
    browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
    const issues=[],results=[];
    for(const touch of [true,false]){
      const {p,context}=await buildPage(browser,origin,touch,issues);
      try{
        await layout(p);
        if(touch) A.ok(await id(p,'canvas').isVisible(),'Canvas input absent');
        else{
          await id(p,'fallback').waitFor({state:'visible'});
          A.ok(!await id(p,'canvas').isVisible(),'unavailable canvas still appears actionable');
        }
        const guide=await solve(p,'guide',touch);
        await press(p,'transfer');
        A.deepEqual(await editingState(p),[],'guide state leaked into transfer');
        A.ok(await id(p,'witness').isHidden(),'guide result leaked into transfer');
        const transfer=await solve(p,'transfer',touch);
        await press(p,'guide');
        A.equal(await delay(p,'r1',120).getAttribute('aria-pressed'),'true','guide draft lost in roundtrip');
        A.equal(await delay(p,'r2',300).getAttribute('aria-pressed'),'true');
        A.equal(await prediction(p,1).getAttribute('aria-pressed'),'true');
        await press(p,'transfer');
        A.equal(await delay(p,'r1',160).getAttribute('aria-pressed'),'true','transfer draft lost in roundtrip');
        A.equal(await delay(p,'r2',270).getAttribute('aria-pressed'),'true');
        A.equal(await prediction(p,0).getAttribute('aria-pressed'),'true');
        await assertQuiet(p);
        const row=literal.transfer,heard=[];
        if(touch){
          await press(p,'guide');
          heard.push(await playback(p,'target-audio','witness',literal.guide,literal.guide.combined));
          await press(p,'transfer');
        }
        heard.push(await playback(p,'target-audio','witness',row,row.combined));
        if(touch){
          heard.push(await playback(p,'foil','foil',row,row.foil));
          heard.push(await playback(p,'preview','draft',row,row.combined,'stop'));
          heard.push(await playback(p,'preview','draft',row,row.combined,()=>selectDelay(p,'r1',row.earlyWrong,false)));
          await selectDelay(p,'r1',row.early,false);
          heard.push(await playback(p,'preview','draft',row,row.combined,'reset'));
          A.deepEqual(await editingState(p),[],'reset retained current draft');
          A.ok(await id(p,'witness').isHidden(),'reset retained stale witness');
        } else {
          heard.push(await playback(p,'dry','dry',row,row.dry));
          heard.push(await playback(p,'room','room',row,row.room));
        }
        const events=await p.evaluate(()=>({canvasTouches:impulseLocalQA.touches.filter(t=>t==='iob-canvas').length,
          keyboardEvents:impulseLocalQA.keys.length,starts:impulseLocalQA.starts.length,stops:impulseLocalQA.stops.filter(v=>v.id!==null).length}));
        A.ok(events.keyboardEvents>=18,'trusted keyboard evidence missing');
        A.equal(events.starts,heard.length,'unexpected audio transport call');
        A.equal(events.canvasTouches,touch?8:0);
        A.equal(events.stops,touch?3:0);
        results.push({mode:touch?'canvas-touch':'native-keyboard',width:320,cases:[guide,transfer],heard,events});
      } finally{await context.close();}
    }
    A.deepEqual(issues,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,results}));
  } finally {
    await browser?.close();
    await new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
