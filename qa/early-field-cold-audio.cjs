const assert=require('node:assert/strict'),{chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs'),{createHash}=require('node:crypto');
const root=resolve(process.env.QA_SOURCE_ROOT||resolve(__dirname,'..')),port=+(process.env.QA_PORT||4814),origin='http://127.0.0.1:'+port;
if(process.env.QA_COLD_CAPTURE_DIR)fs.mkdirSync(resolve(process.env.QA_COLD_CAPTURE_DIR),{recursive:true});
const output=process.env.QA_COLD_CAPTURE_DIR?resolve(process.env.QA_COLD_CAPTURE_DIR):null,p=(xs,q)=>xs.length?+xs.toSorted((a,b)=>a-b)[Math.ceil(q*xs.length)-1].toFixed(3):null;
const span=(a,b)=>typeof a==='number'&&typeof b==='number'?+(b-a).toFixed(3):null;
const keys=(arr,kind)=>arr.filter(e=>e.kind===kind);
const dist=a=>({n:a.length,p50:p(a,.5),p95:p(a,.95),p99:p(a,.99),max:p(a,1)});
const cpu=()=>{
 const context={destination:{},createGain(){return {gain:{value:0},connect(){},disconnect(){}};},
  createBuffer(n,length,sampleRate){return {data:new Float32Array(length),copyToChannel(w){this.data.set(w);},sampleRate};},
  createBufferSource(){return {buffer:null,connect(){},disconnect(){},start(){},stop(){}};},
  createStereoPanner(){return {pan:{value:0},connect(){},disconnect(){}};},
 };
 return context;
};
const mockPlan={events:Array.from({length:15},(_,i)=>({at:i/15,gain:.07,pan:.1}))};
(async()=>{
 const code=await import(pathToFileURL(resolve(root,'src/early-field-audio.js')).href);
 assert.equal(code.excitation().length,1488);
 const sample={};
 for(const [k,f] of [['excitation',()=>code.excitation()],['scheduleMockBrowserless',()=>code.scheduleField(cpu(),mockPlan,1)]]){
  const take=()=>{const begin=performance.now();f();return performance.now()-begin;};
  const first=take(),later=Array.from({length:250},take);
  sample[k]={first:+first.toFixed(3),later:dist(later)};
 }
 const service=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 try{
  assert.ok(await Promise.race([once(service.stdout,'data').then(([x])=>String(x).includes(origin)),once(service,'exit').then(()=>false)]));
  async function probe(id,site,mode,trace){
   const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage','--disable-background-networking','--disable-sync']});
   try{
    const page=await browser.newPage({viewport:{width:390,height:650},deviceScaleFactor:2,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
    const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>{
     const url=new URL(r.request().url());
     if(url.origin!==origin){external.push(url.origin);return r.abort();}
     if(url.pathname==='/cold-native-fixture'){
      return r.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><meta name=viewport content="width=device-width, initial-scale=1">
       <button data-play="${mode}" aria-pressed="false">Start AudioContext</button><p id=ef-audio>Ready</p>
       <script>(()=>{let native; const b=document.querySelector('button'),status=document.querySelector('p');
       b.onclick=async()=>{native ??= new AudioContext(); if(native.state!=='running') await native.resume();
        if(native.state==='running'){status.textContent='正在播放：context is running (no graph)';b.setAttribute('aria-pressed','true');}
       };})();</script>`});
     }return r.continue();
    });
    await page.addInitScript(trace=>{
     const s=window.coldAudit={active:false,events:[],clicks:[],long:[],frames:[],status:[],lastTrusted:false};
     function mr(row){if(s.active)s.events.push(row);}
     function wrap(owner,name,kind=name){
      const fn=owner?.[name];if(!fn)return;
      owner[name]=function(...args){
       if(!s.active)return fn.apply(this,args);
       const begin=performance.now(),value=fn.apply(this,args),end=performance.now();
       mr({kind,begin,end,state:name==='resume'?this.state:null});
       if(name==='resume')Promise.resolve(value).then(()=>mr({kind:'resume-resolved',begin,end:performance.now(),state:this.state}));
       return value;
      };
     }
     if(trace){
      const Original=AudioContext;
      window.AudioContext=new Proxy(Original,{construct(target,args){
       if(!s.active)return Reflect.construct(target,args,target);
       const begin=performance.now(),ctx=Reflect.construct(target,args,target);
       mr({kind:'constructor',begin,end:performance.now(),state:ctx.state,rate:ctx.sampleRate});return ctx;
      }});
      wrap(Original.prototype,'resume');
      for(const name of ['createGain','createBuffer','createBufferSource','createStereoPanner'])wrap(BaseAudioContext.prototype,name);
      wrap(AudioNode.prototype,'connect');wrap(AudioBuffer.prototype,'copyToChannel');wrap(AudioBufferSourceNode.prototype,'start');
      const current=Object.getOwnPropertyDescriptor(BaseAudioContext.prototype,'currentTime');
      Object.defineProperty(BaseAudioContext.prototype,'currentTime',{...current,get(){
       if(s.active)mr({kind:'readClock',begin:performance.now(),end:performance.now()});
       return current.get.call(this);
      }});
     }
     function frame(t){if(s.active)s.frames.push(t);requestAnimationFrame(frame);}
     try{new PerformanceObserver(l=>{if(s.active)for(const e of l.getEntries())s.long.push({t:e.startTime,dt:e.duration});}).observe({type:'longtask'});}catch{}
     document.addEventListener('click',e=>{
      if(!s.active||!e.target.closest('[data-play]'))return;
      s.lastTrusted=e.isTrusted&&navigator.userActivation.isActive;
      s.clicks.push({t:performance.now(),trusted:e.isTrusted,gesture:navigator.userActivation.isActive});
     },true);
     document.addEventListener('DOMContentLoaded',()=>{
      const status=document.querySelector('#ef-audio');
      new MutationObserver(()=>{if(s.active)s.status.push({t:performance.now(),text:status.textContent});}).observe(status,{subtree:true,childList:true,characterData:true});
      if(trace)requestAnimationFrame(frame);
     });
    },trace);
    await page.goto(origin+(site==='app'?'/early-field.html':'/cold-native-fixture'));
    const button=page.locator('[data-play='+mode+']');await button.waitFor();
    await button.scrollIntoViewIfNeeded();await page.waitForTimeout(250);
    async function trial(temp){
     await page.evaluate(()=>{const a=coldAudit;a.active=true;for(const key of ['events','clicks','long','frames','status'])a[key].length=0;});
     await button.tap();
     try{await page.waitForFunction(()=>document.querySelector('#ef-audio').textContent.startsWith('正在播放'),null,{timeout:4500});}
     catch(e){throw new Error(JSON.stringify({id,temp,errors,seen:await page.locator('#ef-audio').textContent(),audit:await page.evaluate(()=>window.coldAudit),reason:e.message}));}
     await page.waitForTimeout(185);
     const raw=await page.evaluate(()=>{coldAudit.active=false;return coldAudit;});
     assert.ok(raw.lastTrusted&&raw.clicks.length===1);
     const started=raw.status.find(x=>x.text.startsWith('正在播放')).t,click=raw.clicks[0].t;
     const nodes=keys(raw.events,'start'),clock=keys(raw.events,'readClock')[0];
     const ctor=keys(raw.events,'constructor')[0],resume=keys(raw.events,'resume')[0],resumed=keys(raw.events,'resume-resolved')[0];
     const syncOps=raw.events.filter(e=>['createGain','createBuffer','copyToChannel','createBufferSource','createStereoPanner','connect','start'].includes(e.kind));
     const frames=raw.frames.slice(1).map((t,i)=>t-raw.frames[i]);
     const neighborhoods=raw.long.filter(l=>l.t<=started+50&&l.t+l.dt>=click);
     if(trace){
      assert.equal(Boolean(ctor),temp==='fresh');
      if(site==='app'){
       assert.equal(nodes.length,mode==='direct'?3:15);
       assert.ok(clock&&syncOps.length);
      }else assert.equal(nodes.length,0);
     }
     return {temp,clickToStarted:span(click,started),construct:span(ctor?.begin,ctor?.end),createdState:ctor?.state??null,
      resumeSync:span(resume?.begin,resume?.end),resumeWall:span(resumed?.begin,resumed?.end),beforeGraph:span(click,clock?.begin),
      graphSpan:span(syncOps[0]?.begin,nodes.at(-1)?.end),graphNativeSum:syncOps.length?+syncOps.reduce((n,e)=>n+e.end-e.begin,0).toFixed(3):null,
      oscillatorsOrBuffers:trace?nodes.length:null,long:neighborhoods.map(x=>x.dt),rAF:dist(frames),raw};
    }
    const fresh=await trial('fresh');
    if(site==='app')await page.waitForFunction(()=>document.querySelector('#ef-audio').textContent.startsWith('完成。'));
    const warm=await trial('warm');
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    return {id,site,mode,trace,browser:browser.version(),fresh,warm};
   }finally{await browser.close();}
  }
  const results=[];
  for(const a of [
   ['d1','app','direct',true],['r1','app','reference',true],['native1','native','direct',true],
   ['control1','app','reference',false],['d2','app','direct',true],['r2','app','reference',true],
   ['native2','native','direct',true],['control2','app','reference',false],
  ]){
   if(process.env.ONLY&&!process.env.ONLY.split(',').includes(a[0]))continue;
   const tally=await probe(...a);results.push(tally);
   if(output)fs.writeFileSync(resolve(output,a[0]+'.json'),JSON.stringify(tally,null,2),{flag:'wx'});
   console.log(JSON.stringify({id:tally.id,cold:Object.fromEntries(Object.entries(tally.fresh).filter(([k])=>k!=='raw')),
    warm:Object.fromEntries(Object.entries(tally.warm).filter(([k])=>k!=='raw'))}));
  }
  const given=process.env.QA_SOURCE_COMMIT;
  if(given)assert.match(given,/^[a-f0-9]{40}$/);
  const full={operatorDeclaredCommit:given||null,host:{platform:process.platform,arch:process.arch,node:process.version},method:'fresh browser process per paired trial, trusted touch, no autoplay override, real app/native browser APIs, simulated pulse graph only in separate node benchmark; software-only, never a hardware or acoustic latency metric',sample,results};
  if(output)fs.writeFileSync(resolve(output,'cold-cause.json'),JSON.stringify(full,null,2),{flag:'wx'});
  console.log(JSON.stringify({artifact:output?resolve(output,'cold-cause.json'):null,cpu:sample,sha:createHash('sha256').update(JSON.stringify(full,null,2)).digest('hex')}));
 }finally{service.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
