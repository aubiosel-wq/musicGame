'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),P=require('node:path');
const root=P.resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44911),origin='http://127.0.0.1:'+port;
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
 let browser;
 try{
  for(let t=0;;t++){if((await fetch(origin).catch(()=>null))?.ok)break;if(t>=100)throw Error('Local build not available');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage({serviceWorkers:'block'}),errors=[],outbound=[];
  p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{
   const req=r.request();if(new URL(req.url()).origin===origin&&req.method()==='GET')return r.continue();
   outbound.push(req.url());return r.abort();
  });await p.goto(origin+'/');
  const reports=await p.evaluate(async()=>{
   const M=await import('/src/teaching-loop-studio-model.js'),T=await import('/src/teaching-loop-studio-audio.js'),sr=48000,offset=100;
   const f=m=>Math.round((m+offset)*48);
   async function render(plan){
    const offline=new OfflineAudioContext(2,f(plan.durationMs+50),sr);
    const ledger=[];
    class Plugin {
     state='running';currentTime=0;destination=offline.destination;
     addEventListener(){}
     createGain(){return offline.createGain();}
     createStereoPanner(){return offline.createStereoPanner();}
     createOscillator(){const o=offline.createOscillator(),start=o.start.bind(o),stop=o.stop.bind(o),l={};
      o.start=t=>{l.start=Math.round(t*sr);l.hz=o.frequency.value;l.wave=o.type;ledger.push(l);return start(t);};
      o.stop=t=>{l.stop=Math.round(t*sr);return stop(t);};return o;}
    }
    const r=await T.createTeachingLoopTransport({audio:()=>Plugin}).start(plan);
    if(!r)throw Error('Expected native output');
    const pcm=await offline.startRendering();
    return {pcm:[pcm.getChannelData(0).slice(),pcm.getChannelData(1).slice()],sr:pcm.sampleRate,ledger};
   }
   function pack(id,cut,seam='next'){
    let d=M.update(id,M.emptyDraft(id),{type:'cut',startTick:cut[0],endTick:cut[1]});
    d=M.update(id,d,{type:'seam',value:seam});
    for(const st of ['teacher','learner'])for(const track of (st==='teacher'?['pulse','backing','answer','score']:['pulse','backing'])){
     d=M.update(id,d,{type:'route',station:st,track,enabled:true});
    }
    return d;
   }
   function stats(range,fn){const a=f(range[0]),b=f(range[1]);let peak=0;for(let c=0;c<2;c++)for(let i=a;i<b;i++)peak=Math.max(peak,Math.abs(fn(c,i)));return peak;}
   function change(x,y,c,i){return x.pcm[c][i]-y.pcm[c][i];}
   const output=[];
   for(const ex of [{id:'guide',window:[2,18],foil:[0,16],test:[280,440],loop:4000,tail:[3290,3670],end:3750},
    {id:'transfer',window:[2,14],foil:[0,12],test:[30,155],loop:2520,tail:[1940,2220],end:2310}]){
    const d=pack(ex.id,ex.window),tc=M.auditionPlan(ex.id,d,'teacher'),lc=M.auditionPlan(ex.id,d,'learner');
    const wts=M.auditionPlan(ex.id,pack(ex.id,ex.window,'both'),'learner');
    const lz=M.auditionPlan(ex.id,pack(ex.id,ex.foil),'teacher');
    const ta=await render(tc),la=await render(lc),du=await render(wts),ft=await render(lz);
    const opt=M.update(ex.id,d,{type:'route',station:'learner',track:'score',enabled:true});
    const lp=M.auditionPlan(ex.id,opt,'learner');
    const scoreFoil=await render(lp);
    const rr=[ta,la,du,ft,scoreFoil];
    const exact=rr.map((x,i)=>({rate:x.sr,events:[tc,lc,wts,lz,lp][i].events.map((e,n)=>({
     ok:x.ledger[n]?.start===f(e.startMs)&&x.ledger[n]?.stop===f(e.endMs)&&Math.abs(x.ledger[n]?.hz-e.hz)<.002&&x.ledger[n]?.wave===e.wave
    })),sameCount:x.ledger.length===[tc,lc,wts,lz,lp][i].events.length}));
    const isolated=plan=>({...plan,events:plan.events.filter(e=>e.role==='answer')});
    const spoken=await render(isolated(tc));
    const before=stats([-90,-10],(c,i)=>ta.pcm[c][i]),after=stats([ex.end+12,ex.loop-12],(c,i)=>spoken.pcm[c][i]);
    const input=stats(ex.test,(c,i)=>change(ta,la,c,i)),firstTail=stats(ex.tail,(c,i)=>spoken.pcm[c][i]);
    const paperAudioChange=stats([-90,lc.durationMs],(c,i)=>change(la,scoreFoil,c,i));
    const seamDiff=stats([ex.loop+8,ex.loop+25],(c,i)=>change(du,la,c,i));
    const seamOutside=stats([ex.loop+70,ex.loop+125],(c,i)=>change(du,la,c,i));
    output.push({id:ex.id,exact,before,after,input,firstTail,paperAudioChange,seamDiff,seamOutside,
     signedTailEnd:tc.events.filter(e=>e.role==='answer')[4]?.endMs,nativePpt:lp.scoreEvents.length,
     wrongTail:!M.grade(ex.id,pack(ex.id,ex.foil)).tail,actuallyTrimmed:lz.events.filter(e=>e.role==='answer'&&e.trimEnd).length});
   }
   return output;
  });
  for(const e of reports){
   A.ok(e.exact.every(x=>x.rate===48000&&x.sameCount&&x.events.every(n=>n.ok)));
   A.equal(e.before,0);A.equal(e.after,0);A.ok(e.input>.015&&e.firstTail>.015);
   A.equal(e.paperAudioChange,0);A.ok(e.seamDiff>.01);A.equal(e.seamOutside,0);
   A.equal(e.signedTailEnd,e.id==='guide'?3750:2310);A.equal(e.nativePpt,5);A.equal(e.wrongTail,true);A.equal(e.actuallyTrimmed,2);
  }
  A.deepEqual(errors,[]);A.deepEqual(outbound,[]);
  const outcomes=reports.map(({exact,...r})=>({...r,sourceCounts:exact.map(q=>q.events.length)}));
  console.log(JSON.stringify({engine,version:browser.version(),nativeOffline48k:true,outcomes,realDevicesOrLearners:false}));
 }finally{await browser?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
