'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const {measure}=require('./pcm-window-measurement.cjs');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44942),origin='http://127.0.0.1:'+port;
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server unavailable');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage({serviceWorkers:'block'}),errors=[],off=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{const q=r.request();if(new URL(q.url()).origin===origin&&q.method()==='GET')return r.continue();off.push(q.url());return r.abort();});
  await p.goto(origin+'/');
  const result=await p.evaluate(async()=>{
   const M=await import('/src/opera-pit-handoff-model.js'),T=await import('/src/opera-pit-handoff-audio.js');
   const sr=48000,F=m=>Math.round((m+100)*48);
   async function render(plan){
    const d=new OfflineAudioContext(2,F(plan.durationMs+45),sr),ledger=[];
    class AC{
     state='running';currentTime=0;destination=d.destination;
     addEventListener(){}
     createGain(){return d.createGain();}
     createStereoPanner(){return d.createStereoPanner();}
     createOscillator(){const o=d.createOscillator(),start=o.start.bind(o),stop=o.stop.bind(o),data={};
      o.start=t=>{data.at=Math.round(t*sr);data.hz=o.frequency.value;data.type=o.type;ledger.push(data);return start(t);};
      o.stop=t=>{data.end=Math.round(t*sr);return stop(t);};return o;
     }
    }
    if(!await T.createOperaHandoffTransport({audio:()=>AC}).start(plan))throw Error('Native graph failed');
    const pcm=await d.startRendering();
    if(pcm.sampleRate!==sr||!ledger.every((a,i)=>{
     const n=plan.events[i];return n&&a.at===F(n.startMs)&&a.end===F(n.endMs)&&Math.abs(a.hz-n.hz)<.002&&a.type===n.wave;
    })||plan.events.length!==ledger.length)throw Error('Native ledger mismatch');
    const take=(a,b)=>{
     const n=F(b)-F(a);
     return {frames:n,channels:[0,1].map(ch=>{
      const data=new Float32Array(n).fill(NaN);pcm.copyFromChannel(data,ch,F(a));const bytes=new Uint8Array(data.buffer);
      let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);
     })};
    };
    return {ledger,take};
   }
   function authored(id,keys){
    let d=M.emptyDraft(id);
    for(const [i,slot] of ['support1','support2','prep','launch'].entries()){
     const [anchor,offset]=keys[i];d=M.update(id,d,{type:'bind',slot,anchor,offset});
    }
    return d;
   }
   function plan(id,take,scope,d,version='draft'){return M.auditionPlan(id,d,{take,scope,version});}
   const guided=authored('guide',[['line1',0],['line2',1],['ready',1],['ready',4]]);
   const original=await render(plan('guide','b','pit',null,'before')),fix=await render(plan('guide','b','pit',guided));
   const fixed=authored('transfer',[['pit1',0],['pit2',0],['ready',1],['number',0]]);
   const copied=authored('transfer',[['absolute',30],['absolute',55],['ready',1],['absolute',90]]);
   const oldC=await render(plan('transfer','c','all',copied)),newC=await render(plan('transfer','c','all',fixed));
   const stage=await render(plan('transfer','c','stage',fixed)),pit=await render(plan('transfer','c','pit',fixed));
   return {guideEarly:original.take(3110,3270),guideGoodQuiet:fix.take(3110,3270),guideActual:fix.take(3710,3850),
    wrongPickup:oldC.take(8840,8980),readyQuiet:newC.take(8840,8980),rightPickup:newC.take(9240,9380),
    correctedShift:oldC.take(9400,10460),fixedShift:newC.take(9800,10860),
    preservedVoiceAndPitOld:oldC.take(3915,4050),preservedVoiceAndPitNew:newC.take(3915,4050),
    stagePickup:stage.take(9240,9380),pitPickup:pit.take(9240,9380),fixedStage:stage.take(3915,4050),fixedPit:pit.take(3915,4050),
    counts:[newC.ledger.length,stage.ledger.length,pit.ledger.length]};
  });
  for(const k of ['guideEarly','guideActual','wrongPickup','rightPickup','stagePickup','correctedShift','fixedShift','preservedVoiceAndPitOld','preservedVoiceAndPitNew','fixedStage','fixedPit'])A.ok(measure(result[k]).peak>.025,k);
  for(const k of ['guideGoodQuiet','readyQuiet','pitPickup'])A.equal(measure(result[k]).peak,0,k);
  A.equal(measure(result.preservedVoiceAndPitOld,result.preservedVoiceAndPitNew).peak,0);
  A.ok(measure(result.correctedShift,result.fixedShift).peak<1e-6,'number excerpts shifted by 400ms not rewritten');
  A.deepEqual(result.counts,[44,29,15]);A.deepEqual(errors,[]);A.deepEqual(off,[]);
  console.log(JSON.stringify({engine,version:browser.version(),nativeOffline48k:true,wrongPickupBeforeSilentPrep:true,sameNumberShift400:true,
   fixedStageAndPitUnchanged:true,stagePickupIndependent:true,counts:result.counts,physicalArtistVerified:false}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
