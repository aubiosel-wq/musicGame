// Native analyser and automation observation; not a continuous PCM or physical-device capture.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),
 {once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5946),
 origin='http://127.0.0.1:'+port,root=process.env.QA_TREE||resolve(__dirname,'..');
const q=p=>name=>p.locator('#mx-'+name);
async function observe(b){
 const p=await b.newPage({viewport:{width:1440,height:930},reducedMotion:'reduce'});
 p.setDefaultTimeout(9000);
 const errors=[],outside=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
  await p.addInitScript(()=>{
   const q=window.__meterProbe={read:[],ramps:[],starts:[],edges:[],audio:null};
   const meter=()=>{const m=document.getElementById('mx-meter');if(!m)return null;
    const d=m.dataset;return {value:m.value,state:d.meterState,chain:d.meterChain,epoch:d.meterEpoch,readyAt:Number(d.meterReadyAt),observed:Number(d.meterReadAt)};};
   const capture=e=>{
    const n=e.target.closest?.('[data-chain],#mx-gain,#mx-cutoff,#mx-pan,#mx-play');
    if(n)q.edges.push({action:n.dataset.chain??n.id,meter:meter(),at:q.audio?.currentTime,trusted:e.isTrusted});
   };
   document.addEventListener('click',capture);document.addEventListener('input',capture);
   const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
   class Probe extends C{
    constructor(...a){super(...a);q.audio=this;}
    createBufferSource(){
     const ctx=this,node=super.createBufferSource(),start=node.start.bind(node);
     node.start=(time,...a)=>{q.starts.push({time,sr:ctx.sampleRate,len:node.buffer.length});return start(time,...a);};
     return node;
    }
    createAnalyser(){
     const ctx=this,node=super.createAnalyser(),read=node.getFloatTimeDomainData.bind(node);
     node.getFloatTimeDomainData=a=>{
      const pre=ctx.currentTime;read(a);
      let peak=0;for(let i=0;i<a.length;i++)peak=Math.max(peak,Math.abs(a[i]));
      q.read.push({at:pre,sr:ctx.sampleRate,size:a.length,peak,meter:meter(),state:ctx.state});
     };
     return node;
    }
   }
   if(window.AudioContext)window.AudioContext=Probe;else window.webkitAudioContext=Probe;
   const raw=AudioParam.prototype.setTargetAtTime;
   AudioParam.prototype.setTargetAtTime=function(target,at,tau){q.ramps.push({target,at,tau});return raw.call(this,target,at,tau);};
  });
  await p.goto(origin+'/mix-control-room.html');
  const r=q(p),ui=()=>r('meter').evaluate(m=>({
   value:m.value,state:m.dataset.meterState,chain:m.dataset.meterChain,epoch:m.dataset.meterEpoch,
   readyAt:Number(m.dataset.meterReadyAt),observed:Number(m.dataset.meterReadAt)
  }));
  A.equal((await ui()).value,0);
  const action=chain=>p.locator('[data-chain="'+chain+'"]').press('Enter');
  const edge=(action)=>p.evaluate(k=>window.__meterProbe.edges.findLast(x=>x.action===k),action);
  const expectSettling=async (name,chain,requireTrusted=false)=>{
   const s=await edge(name);A.ok(s,'no delivered event '+name);if(requireTrusted)A.equal(s.trusted,true);
   A.equal(s.meter.state,'settling');A.equal(s.meter.chain,chain);A.equal(s.meter.value,0);
   A.ok(Number.isFinite(s.meter.readyAt)&&s.meter.readyAt>s.at);
   return s.meter.epoch;
  };
  const ready=async (chain,epoch,minimum=.012)=>{
   await p.waitForFunction(({chain,epoch,minimum})=>{
    const m=document.getElementById('mx-meter'),d=m.dataset;
    return d.meterState==='ready'&&d.meterChain===chain&&(epoch===null||d.meterEpoch===epoch)&&m.value>minimum;
   },{chain,epoch,minimum},{timeout:9000});
   const val=await ui();A.ok(Number.isFinite(val.observed)&&val.observed+1e-7>=val.readyAt,JSON.stringify(val));
   return val;
  };
  const sample=async (chain,first,minimum)=>{
   await p.waitForFunction(({chain,e})=>{
    const q=window.__meterProbe,m=document.getElementById('mx-meter'),first=q.read.find(x=>x.meter?.epoch===e);
    return Boolean(first&&m.dataset.meterChain===chain&&m.dataset.meterEpoch===e&&q.audio.currentTime>=first.at+3.03);
   },{chain,e:first.epoch},{timeout:11000});
   const v=await p.evaluate(({epoch})=>{
    const q=window.__meterProbe,a=q.read.filter(x=>x.meter?.epoch===epoch);
    const sorted=[...new Set(a.map(x=>x.at))].sort((x,y)=>x-y);
    return {reads:a.length,start:sorted[0],last:sorted.at(-1),audioNow:q.audio.currentTime,
     sr:q.audio.sampleRate,size:a[0]?.size,peak:Math.max(0,...a.map(x=>x.peak)),onlyRunning:a.every(x=>x.state==='running'),
     maxGap:Math.max(0,...sorted.slice(1).map((x,i)=>x-sorted[i]))};
   },{epoch:first.epoch});
   A.ok(v.reads>15&&v.onlyRunning&&v.size===2048&&v.peak>minimum,JSON.stringify(v));
   A.ok(v.start+1e-6>=first.readyAt,'native analyser must not sample unqualified history');
   A.ok(v.last-v.start>2.85-256/v.sr,JSON.stringify(v));return v;
  };
  for(const [name,value] of Object.entries({sx:2,sz:3,mx:3,mz:3,gain:15,cutoff:113,pan:.4}))await r(name).fill(String(value));
  await r('play').press('Enter');
  const B0=await ready('B',null,.69),firstStart=await p.evaluate(()=>window.__meterProbe.starts[0]);
  A.ok(firstStart&&Math.abs(firstStart.len/firstStart.sr-2.85)<1/firstStart.sr);
  A.ok(B0.readyAt-firstStart.time>=.2+2048/firstStart.sr-1e-6,JSON.stringify({B0,firstStart}));
  const B=await sample('B',B0,.69);
  await action('A');const a1=await expectSettling('A','A',true);
  await action('B');const b2=await expectSettling('B','B',true);A.notEqual(a1,b2);
  await action('A');const a2=await expectSettling('A','A',true);A.notEqual(a2,b2);
  const A0=await ready('A',a2);
  const ranges=await p.evaluate(()=>window.__meterProbe.ramps.slice(-8));
  A.ok(ranges.length>=7);A.ok(ranges.every(x=>x.tau===.025));A.equal(new Set(ranges.map(x=>x.at)).size,1);
  A.ok(A0.readyAt-ranges.at(-1).at>=.2+2048/B.sr-1e-6);
  const rawA=await sample('A',A0,.025);
  A.ok(rawA.peak<=.1751&&B.peak>rawA.peak*1.7,JSON.stringify({rawA,B}));A.ok((await ui()).value<=.1751);
  await action('B');const newB=await expectSettling('B','B',true);
  await r('gain').fill('13');const changed=await expectSettling('mx-gain','B');A.notEqual(changed,newB);
  await r('pan').press('ArrowLeft');const changedPan=await expectSettling('mx-pan','B',true);A.notEqual(changedPan,changed);
  await r('cutoff').fill('125');const changedCutoff=await expectSettling('mx-cutoff','B');A.notEqual(changedCutoff,changedPan);
  await ready('B',changedCutoff);A.equal(await p.evaluate(()=>window.__meterProbe.starts.length),1);
  await p.evaluate(()=>window.__meterProbe.audio.suspend());
  await p.waitForFunction(()=>{
   const m=document.getElementById('mx-meter');
   return window.__meterProbe.audio.state==='suspended'&&m.dataset.meterState!=='ready'&&m.value===0;
  });
  const suspended=await ui(),frozenReads=await p.evaluate(()=>window.__meterProbe.read.length);
  await p.waitForTimeout(650);
  A.equal((await ui()).value,0);A.equal(await p.evaluate(()=>window.__meterProbe.read.length),frozenReads);
  await p.evaluate(()=>window.__meterProbe.audio.resume());await ready('B',null);
  await r('play').press('Enter');A.equal((await ui()).value,0);A.notEqual((await ui()).state,'ready');
  await p.waitForTimeout(210);A.equal((await ui()).value,0);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  return {B,rawA,sampleCoverage:'native analyser subsets across >2.85s, not continuous PCM',
   guardedNativeAudioAndSynchronousClearing:true,rapidSwitchesAndEdits:true,suspensionStaysCleared:true,
   suspendedState:suspended.state,stoppedStaysQuiet:true,physicalDeviceAcceptance:false};
 }finally{await p.close();}
}
(async()=>{
 const s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(s.stdout,'data'),once(s,'exit').then(()=>{throw Error('Local QA server exited');})]);
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  console.log(JSON.stringify({engine,version:b.version(),result:await observe(b)}));
 }finally{await b?.close();s.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
