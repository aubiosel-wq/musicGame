'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const {measure}=require('./pcm-window-measurement.cjs');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44933),origin='http://127.0.0.1:'+port;
const hz=m=>440*2**((m-69)/12);
function tone(w,frequency){
 const bytes=Buffer.from(w.channels[0],'base64');let real=0,imag=0,weights=0;
 for(let i=0;i<w.frames;i++){
  const k=i/w.frames,weight=.5-.5*Math.cos(2*Math.PI*k),v=bytes.readFloatLE(i*4),p=2*Math.PI*frequency*i/48000;
  A.ok(Number.isFinite(v));real+=v*Math.cos(p)*weight;imag+=v*Math.sin(p)*weight;weights+=weight;
 }
 return 2*Math.hypot(real,imag)/weights;
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let n=0;;n++){if((await fetch(origin).catch(()=>null))?.ok)break;if(n>=100)throw Error('Local server unavailable');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const page=await browser.newPage({serviceWorkers:'block'}),errors=[],off=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{const q=r.request();if(new URL(q.url()).origin===origin&&q.method()==='GET')return r.continue();off.push(q.url());return r.abort();});
  await page.goto(origin+'/');
  const rows=await page.evaluate(async()=>{
   const M=await import('/src/clarinet-register-bridge-model.js'),T=await import('/src/clarinet-register-bridge-audio.js');
   const sr=48000,F=m=>Math.round((m+100)*48);
   async function render(plan){
    const c=new OfflineAudioContext(2,F(plan.durationMs+45),sr),ledger=[];
    class AC {
     state='running';currentTime=0;destination=c.destination;
     addEventListener(){}
     createGain(){return c.createGain();}
     createStereoPanner(){return c.createStereoPanner();}
     createOscillator(){
      const o=c.createOscillator(),start=o.start.bind(o),stop=o.stop.bind(o),param=o.frequency,set=param.setValueAtTime.bind(param),note={f:[]};
      param.setValueAtTime=(hz,at)=>{note.f.push([Math.round(at*sr),hz]);return set(hz,at);};
      o.start=t=>{note.on=Math.round(t*sr);note.shape=o.type;ledger.push(note);return start(t);};
      o.stop=t=>{note.off=Math.round(t*sr);return stop(t);};
      return o;
     }
    }
    if(!await T.createClarinetBridgeTransport({audio:()=>AC}).start(plan))throw Error('Expected real native scheduled graph');
    const out=await c.startRendering();
    if(out.sampleRate!==sr||ledger.length!==plan.events.length||!ledger.every((d,i)=>{
     const e=plan.events[i],steps=e.steps.length?e.steps:[{atMs:e.startMs,hz:e.hz}];
     return d.on===F(e.startMs)&&d.off===F(e.endMs)&&d.f.length===steps.length&&
      d.f.every(([at,p],i)=>at===F(steps[i].atMs)&&Math.abs(p-steps[i].hz)<.0001);
    }))throw Error('Native oscillator signature does not match literal plan');
    function pcm([a,b]){
     const n=F(b)-F(a);
     return {frames:n,channels:[0,1].map(ch=>{
      const k=new Float32Array(n);k.fill(NaN);out.copyFromChannel(k,ch,F(a));
      let s='';const raw=new Uint8Array(k.buffer);for(let i=0;i<raw.length;i+=8192)s+=String.fromCharCode(...raw.subarray(i,i+8192));
      return btoa(s);
     })};
    }
    return {ledger,pcm};
   }
   const plan=(id,d,scope='clarinet',version='draft')=>M.auditionPlan(id,d,{scope,version});
   const rows=[];
   for(const ex of [
    {id:'guide',gap:[951,989],before:[790,900],after:[1050,1190],cue:[2290,2690],written:[52,71]},
    {id:'transfer',gap:[588,619],before:[370,525],after:[665,790],cue:[1510,1850],written:[70,72]},
   ]){
    const id=ex.id,base=M.startingDraft(id);
    const correct=id==='guide'?M.update(id,base,{type:'register',atTick:4,active:true}):
      M.update(id,M.update(id,base,{type:'register',atTick:null,active:null}),{type:'body',atTick:3,body:'f-b'});
    const split=M.update(id,correct,{type:'articulation',value:'split'});
    const good=await render(plan(id,correct)),bad=await render(plan(id,base)),cut=await render(plan(id,split));
    const all=await render(plan(id,correct,'all')),band=await render(plan(id,base,'band'));
    const alternate=id==='guide'?M.update(id,correct,{type:'body',atTick:4,body:'e-b'}):null;
    const same=alternate?await render(plan(id,alternate)):null;
    rows.push({id,goodLedger:good.ledger,badLedger:bad.ledger,splitLedger:cut.ledger,cueLedger:band.ledger.at(-1),
     before:good.pcm(ex.before),after:good.pcm(ex.after),badAfter:bad.pcm(ex.after),splitGap:cut.pcm(ex.gap),continuousGap:good.pcm(ex.gap),
     fullCue:all.pcm(ex.cue),bandCue:band.pcm(ex.cue),silentCue:good.pcm(ex.cue),
     automationFoil:same?{ledger:same.ledger,zero:good.pcm(ex.after),same:same.pcm(ex.after),mechanism:M.grade(id,alternate).mechanism}:null});
   }
   return rows;
  });
  const readable=[];
  for(const row of rows){
   const guide=row.id==='guide',low=guide?50:68,high=guide?69:70;
   A.equal(row.goodLedger.length,1);A.equal(row.goodLedger[0].f.length,2);A.equal(row.splitLedger.length,2);
   A.deepEqual([row.goodLedger[0].on,row.goodLedger[0].f[1][0],row.goodLedger[0].off],guide?[4800,52800,100800]:[14880,35040,65280]);
   A.deepEqual([row.splitLedger[0].off,row.splitLedger[1].on],guide?[49800,52800]:[32520,35040]);
   A.deepEqual([row.cueLedger.on,row.cueLedger.off],guide?[112800,136800]:[75360,95520]);
   const lowBefore=tone(row.before,hz(low)),highAfter=tone(row.after,hz(high)),wrongLow=tone(row.badAfter,hz(low));
   A.ok(lowBefore>.02&&highAfter>.02&&wrongLow>.02);
   A.ok(lowBefore>4*tone(row.before,hz(high))&&highAfter>4*tone(row.after,hz(low)));
   A.ok(wrongLow>4*tone(row.badAfter,hz(high)));
   A.equal(measure(row.splitGap).peak,0);A.ok(measure(row.continuousGap).peak>.06);
   A.equal(measure(row.silentCue).peak,0);A.ok(measure(row.bandCue).peak>.04);
   A.ok(measure(row.fullCue,row.bandCue).peak<1e-7);
   if(row.automationFoil){
    A.deepEqual(row.automationFoil.ledger,row.goodLedger);
    A.equal(measure(row.automationFoil.zero,row.automationFoil.same).peak,0);
    A.equal(row.automationFoil.mechanism,false);
   }
   readable.push({id:row.id,lowBefore,highAfter,wrongLow,signedGraph:row.goodLedger,splitSilence:true,independentFixedCue:true});
  }
  A.deepEqual(errors,[]);A.deepEqual(off,[]);
  console.log(JSON.stringify({engine,version:browser.version(),nativeOffline48k:true,readable,physicalTechniqueVerified:false}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
