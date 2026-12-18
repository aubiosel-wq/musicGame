'use strict';
// Full native AudioContext M/S acceptance; passive in-graph numeric samples to stdout receipt only.
// Requires installed Playwright. Optional QA_TREE/QA_BROWSER/BROWSER_EXECUTABLE; QA_MODE=full (default) or quick.
// No microphone, user browser state, audio file, OS/device downmix, or external requests.
// The older composed OfflineAudioContext WebKit modes failed and are separate, not reclassified by this live gate.
const PW=require('playwright'),fs=require('node:fs/promises'),path=require('node:path'),{createServer}=require('node:http'),{once}=require('node:events'),{createHash}=require('node:crypto'),assert=require('node:assert/strict');
const engine=process.env.QA_BROWSER||'webkit',R=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
const base=['mid-side-capture-bay-model.js','mid-side-capture-bay-audio.js'];
const worklet="class NumericTap extends AudioWorkletProcessor {\n constructor(){\n  super();this.cfg=null;this.samples=null;this.n=0;this.gaps=0;this.first=null;this.last=null;this.missing=0;\n  this.port.onmessage=({data})=>{this.cfg=data;this.samples=[new Float32Array(data.length),new Float32Array(data.length)];};\n  this.port.postMessage({ready:true});\n }\n process(inputs,outputs) {\n  const out=outputs[0];for(const ch of out)ch.fill(0);\n  if(!this.cfg||this.sent)return true;\n  const {from,length}=this.cfg,q=out[0].length,base=currentFrame,last=from+length;\n  const a=Math.max(from,base),b=Math.min(last,base+q);\n  if(b>a){\n   if(this.first===null)this.first=a;\n   if(this.last!==null&&a!==this.last)this.gaps+=a-this.last;\n   this.last=b;this.n+=b-a;\n   const input=inputs[0];\n   for(let c=0;c<2;c++){\n    const x=input[c];if(!x){this.missing+=b-a;continue;}\n    for(let j=a;j<b;j++)this.samples[c][j-from]=x[j-base];\n   }\n  }\n  if(base+q>=last){\n   this.sent=true;this.port.postMessage({samples:this.samples,n:this.n,gaps:this.gaps,missing:this.missing,first:this.first,last:this.last},this.samples.map(x=>x.buffer));\n  }\n  return true;\n }\n}\nregisterProcessor('numeric-tap',NumericTap);\n",worker="let slices=0,iterations=0,elapsed=0;\nonmessage=({data})=>{\n if(data==='start')run();\n else if(data==='stop'){clearTimeout(t);postMessage({slices,iterations,elapsed});}\n};\nlet t;\nfunction run(){\n const s=performance.now(),end=s+12;let p=0;\n while(performance.now()<end){for(let i=0;i<1000;i++)p+=Math.sqrt(i+(p%13));iterations+=1000;}\n slices++;elapsed+=performance.now()-s;t=setTimeout(run,10);\n}";
// Authored independent source/placement fixture, not a product export.
// Source SHA 883481a539929afdc5bd131e87fec89f5b6b56d15df3a0dd94fc1da54df4001e.
const bank={"guide":{"anchor":[0,0],"frontYaw":0,"durationMillis":5000,"sources":{"C":{"distance":2.4,"relativeYaw":0},"L":{"distance":2,"relativeYaw":-55},"R":{"distance":2.8,"relativeYaw":35}},"events":{"C":[[180,940,0.32,[[500,1],[1000,0.34]]],[2980,3220,0.16,[[261.625565,1]]],[3240,3480,0.16,[[329.627557,1]]],[3540,4090,0.16,[[391.995436,1]]]],"L":[[1150,1720,0.25,[[330,1]]],[3060,3400,0.18,[[196,1]]],[3470,3870,0.15,[[220,1]]]],"R":[[1950,2520,0.24,[[440,1]]],[3150,3590,0.18,[[523.251131,1]]],[3670,4210,0.12,[[293.664768,1]]]]},"witness":{"centerMs":[320,800],"leftMs":[1280,1600],"rightMs":[2070,2400],"centerFundamental":500,"passHarmonic":1000,"badDelaySamples":48},"positive":{"A":{"mid":{"slot":"coincident","yaw":0,"pattern":"cardioid"},"side":{"slot":"coincident","yaw":-90,"pattern":"figure8"},"L":[1,1,0,0],"R":[1,-1,0,0],"widths":[0.32,0.72]},"B":{"mid":{"slot":"coincident","yaw":0,"pattern":"cardioid"},"side":{"slot":"coincident","yaw":90,"pattern":"figure8"},"L":[1,-1,0,0],"R":[1,1,0,0],"widths":[0.4,0.75]}},"foils":[{"id":"side-orientation-only-swaps-image","base":"A","side":{"yaw":90},"rawFoldEqualsReference":true,"expect":"left/right witnesses reversed"},{"id":"common-side-offset-is-not-a-mono-failure","base":"A","side":{"slot":"leftSleeve"},"rawFoldEqualsReference":true,"expect":"coincidence and Side central null fail, but symmetric matrix sums to unchanged M"},{"id":"common-side-delay-is-not-a-mono-failure","base":"A","L":[1,1,0,48],"R":[1,-1,0,48],"rawFoldEqualsReference":true,"expect":"brief branch timing fails despite invariant algebra"},{"id":"whole-right-invert","base":"A","R":[-1,1,0,0],"rawFoldEqualsReference":false,"expect":"F=kS, center fundamental and harmonic both absent; nonzero stereo raw power"},{"id":"delayed-mid-on-right-only","base":"A","R":[1,-1,48,0],"rawFoldEqualsReference":false,"expect":"F=(M+D48M)/2, 500 notch, 1000 intact; side still cancels"},{"id":"same-side-sign","base":"A","R":[1,1,0,0],"rawFoldEqualsReference":false,"expect":"identical L/R; F=M+kS"},{"id":"no-side","base":"A","widths":[0,0],"rawFoldEqualsReference":true,"expect":"clean mono with no width despite common RMS match"}]},"transfer":{"anchor":[1.25,-0.5],"frontYaw":30,"durationMillis":5500,"sources":{"C":{"distance":2.75,"relativeYaw":0},"L":{"distance":2.2,"relativeYaw":-42},"R":{"distance":2.4,"relativeYaw":63}},"events":{"C":[[220,1000,0.3,[[750,1],[1500,0.34]]],[3030,3260,0.18,[[349.228231,1]]],[3350,3710,0.16,[[440,1]]],[3740,4320,0.16,[[523.251131,1]]]],"R":[[1180,1710,0.23,[[390,1]]],[3100,3550,0.2,[[329.627557,1]]],[3740,4170,0.18,[[293.664768,1]]]],"L":[[1920,2430,0.24,[[285,1]]],[3200,3570,0.14,[[174.614116,1]]],[3690,4250,0.17,[[261.625565,1]]]]},"witness":{"centerMs":[360,840],"leftMs":[2040,2320],"rightMs":[1300,1580],"centerFundamental":750,"passHarmonic":1500,"badDelaySamples":32},"positive":{"A":{"mid":{"slot":"coincident","yaw":30,"pattern":"cardioid"},"side":{"slot":"coincident","yaw":-60,"pattern":"figure8"},"L":[1,1,0,0],"R":[1,-1,0,0],"widths":[0.32,0.72]},"B":{"mid":{"slot":"coincident","yaw":30,"pattern":"cardioid"},"side":{"slot":"coincident","yaw":120,"pattern":"figure8"},"L":[1,-1,0,0],"R":[1,1,0,0],"widths":[0.4,0.75]}},"foils":[{"id":"copied-world-angles","base":"A","mid":{"yaw":0},"side":{"yaw":-90},"rawFoldEqualsReference":false,"expect":"sums to own M, not healthy authored mid reference"},{"id":"fold-equality-not-enough-wrong-pattern","base":"A","side":{"pattern":"unsigned8"},"rawFoldEqualsReference":true,"expect":"wrong polarity on one lobe; right witness rendered left; model foil, not offered hardware"},{"id":"delayed-mid-on-right-only","base":"A","R":[1,-1,32,0],"rawFoldEqualsReference":false,"expect":"F=(M+D32M)/2, 750 notch, 1500 intact; side still cancels"},{"id":"different-delay-in-side-branches","base":"A","R":[1,-1,0,32],"rawFoldEqualsReference":false,"expect":"F=M+(k/2)(S-D32S); central witness remains, lateral leaks"},{"id":"same-width-despite-common-rms","base":"A","widths":[0.4,0.4],"rawFoldEqualsReference":true,"expect":"no width difference, common level adjustment cannot pass"},{"id":"whole-right-invert","base":"A","R":[-1,1,0,0],"rawFoldEqualsReference":false,"expect":"F=kS, both center tones lost although left/right energy remains"}]},"positions":{"coincident":[0,0],"leftSleeve":[0.36,-90],"rightSleeve":[0.36,90],"backSleeve":[0.32,180]}};

(async()=>{
 const map=new Map(await Promise.all(base.map(async f=>['/'+f,await fs.readFile(path.join(R,'src',f))])));const shas=Object.fromEntries([...map].map(([f,b])=>[f,createHash('sha256').update(b).digest('hex')]));
 map.set('/q-worklet.js',worklet);map.set('/q-pressure.js',worker);
 const server=createServer((q,r)=>{
  const f=map.get(q.url);
  if(q.method!=='GET')return r.writeHead(405).end();
  if(q.url==='/')return r.writeHead(200,{'content-type':'text/html','cache-control':'no-store'}).end('<!doctype html><button id="trigger">Start authorized software test</button>');
  if(!f)return r.writeHead(404).end();
  return r.writeHead(200,{'content-type':'text/javascript','cache-control':'no-store'}).end(f);
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');const host='http://127.0.0.1:'+server.address().port;let b;
 try{
  const exe=process.env.BROWSER_EXECUTABLE||undefined;
  b=await PW[engine].launch(engine==='chromium'?{executablePath:exe,args:['--disable-dev-shm-usage']}:{executablePath:exe});
  const rows=[],cases=[];
  const stress=new Set(['guide/A/narrow/stereo','guide/A/wide/fold','guide/A/wide/side','transfer/whole-right-invert/wide/fold','transfer/A/wide/mid','transfer/A/wide/right']);
  const quickWanted=new Set(['guide/A/narrow/stereo','transfer/A/wide/right']);
  const scope=process.env.QA_MODE||'full';assert(['full','quick'].includes(scope),'QA_MODE=full or quick.');
  const add=(room,name,take,mode,draft,good)=>{
   const label=room+'/'+name+'/'+take+'/'+mode, caseData={room,name,take,mode,draft,good,nameKey:label};
   if(scope==='full'||quickWanted.has(label))cases.push({...caseData,stress:false,cut:false});
   if(stress.has(label)&&(scope==='full'||quickWanted.has(label)))cases.push({...caseData,stress:true,cut:false});
  };
  for(const room of ['guide','transfer']){
   const c=bank[room];
   for(const [name,draft] of Object.entries(c.positive)){
    for(const take of ['narrow','wide'])for(const mode of ['stereo','fold'])add(room,name,take,mode,draft,true);
    if(name==='A')for(const mode of ['mid','side','left','right'])add(room,name,'wide',mode,draft,true);
   }
   for(const foil of c.foils){
    const base=c.positive[foil.base],d={mid:{...base.mid,...foil.mid},side:{...base.side,...foil.side},
     L:foil.L??base.L,R:foil.R??base.R,widths:foil.widths??base.widths};
    add(room,foil.id,'wide','fold',d,false);
   }
  }
  cases.push({room:'guide',name:'A-live-cut',take:'wide',mode:'fold',draft:bank.guide.positive.A,good:true,
   nameKey:'guide/A-live-cut/wide/fold',stress:true,cut:true});
  assert.equal(cases.length,scope==='full'?44:5);
  for(const test of cases){
   const {room,take,mode,stress:contended,cut}=test;
   const ctx=await b.newContext(),p=await ctx.newPage(),requests=[],offsite=[],errors=[];
   p.on('pageerror',e=>errors.push(e.message));p.on('request',q=>requests.push(q.url()));
   await p.route(/^https?:\/\//,r=>r.request().url().startsWith(host+'/')?r.continue():(offsite.push(r.request().url()),r.abort()));
   try{
    await p.goto(host);
    await p.evaluate(async cfg=>{
     const m=await import('/mid-side-capture-bay-model.js'),a=await import('/mid-side-capture-bay-audio.js');
     const status=m.render(cfg.room,cfg.draft,{take:cfg.take}),plan=m.previewPlan(status,cfg.mode),N=plan.frames,sr=48000;
     if(plan.channels.length!==2||plan.channels[0]===plan.channels[1])throw Error('expected two independently owned explicit monitor streams');
     if(N!==Math.round(cfg.original.durationMillis*48)||status.seconds!==N/sr)throw Error('wrong signed transport length');
     let done;window.m195Live=new Promise(r=>{done=r;});
     document.querySelector('#trigger').addEventListener('click',async ev=>{
      if(!ev.isTrusted){done({blocked:'untrusted activation'});return;}
      let ac=null, tap=null, graph=null,workers=[];
      try{
       ac=new AudioContext({sampleRate:sr,latencyHint:'interactive'});
       // Resume native output in the actual authorized click; later worklet preparation is diagnostic.
       await ac.resume();
       if(ac.sampleRate!==sr)throw Error('real AudioContext did not honor 48000 Hz: '+ac.sampleRate);
       if(!ac.audioWorklet)throw Error('this real native context exposes no AudioWorklet');
       await ac.audioWorklet.addModule('/q-worklet.js');
       tap=new AudioWorkletNode(ac,'numeric-tap',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',channelInterpretation:'discrete'});
       tap.connect(ac.destination); // worklet output is identically zero; no physical playback or microphone.
       let ready,received;const prepared=new Promise(r=>ready=r), recorded=new Promise(r=>received=r);
       tap.port.onmessage=({data})=>{if(data.ready)ready();else if(data.samples)received(data);};
       await prepared;
       const callTime=ac.currentTime, start=Math.round((callTime+.055)*sr),before=256,after=2560,begin=start-before,length=before+N+after;
       tap.port.postMessage({from:begin,length});
       graph=a.renderMidSide(ac,plan,start/sr,tap);
       if(cfg.stress)for(let i=0;i<2;i++){const w=new Worker('/q-pressure.js');w.postMessage('start');workers.push(w);}
       const reportLoad=()=>Promise.all(workers.map(w=>new Promise(r=>{w.onmessage=({data})=>r(data);w.postMessage('stop');})));
       let cutAt=null,timer;
       if(cfg.cut){
        const t=(start+Math.round(1.39*sr))/sr;
        const cancel=()=>{
         if(ac.currentTime<t){timer=setTimeout(cancel,11);return;}
         cutAt=Math.round(ac.currentTime*sr);graph.release(true);
        };timer=setTimeout(cancel,Math.max(0,(t-ac.currentTime)*1000-5));
       }
       const out=await recorded;
       clearTimeout(timer);
       const workerReport=await reportLoad();workers.forEach(w=>w.terminate());workers=[];
       graph.release();tap.disconnect();
       const transcript={sampleRate:ac.sampleRate,trusted:ev.isTrusted,state:ac.state,leadMs:(start/sr-callTime)*1000,scheduledStart:start,
        implementation:'production BufferSource via passive tap',view:cfg.mode,originalFrames:N,nativeFrames:out.n,gaps:out.gaps,missingInputSamples:out.missing,
        scan:[out.first,out.last],cutAt,workerReport};
       // After audio is safely closed, compile an independent 48k oracle from the signed original scene.
       // Keeping this analysis off the live interval also makes the ordinary transport test behavior transparent.
       await ac.close();
       const bound=1.5e-7,scene=cfg.original,design=cfg.draft,draw={};
       const rad=t=>Math.PI*t/180, vec=t=>[Math.sin(rad(t)),Math.cos(rad(t))];
       function amplitude(x,i0=0,i1=x.length){let m=0;for(let i=i0;i<i1;i++)m=Math.max(m,Math.abs(x[i]));return m;}
       function pow(x){let d=0;for(const n of x)d+=n*n;return d/x.length;}
       function residue(x,y){if(x.length!==y.length)return Infinity;let d=0;for(let i=0;i<x.length;i++)d=Math.max(d,Math.abs(x[i]-y[i]));return d;}
       const signedAdd=(L,R)=>Float32Array.from(L,(v,i)=>(v+R[i])*.5);
       const scaled=(x,k)=>Float32Array.from(x,v=>k*v);
       for(const [lane,events] of Object.entries(scene.events)){
        const x=new Float64Array(N);
        for(const [a,b,level,partials] of events){
         const i0=Math.round(a*48),len=Math.round(b*48)-i0;
         for(let i=0;i<len;i++){
          const w=.5-.5*Math.cos(Math.PI*Math.min(i,len-i,960)/960);
          let wave=0;for(const [f,v] of partials)wave+=v*Math.sin(2*Math.PI*f*i/sr);
          x[i0+i]+=level*w*wave;
         }
        }
        draw[lane]=x;
       }
       function capture(p){
        const [range,shift]=cfg.positions[p.slot],look=vec(p.yaw),offset=vec(scene.frontYaw+shift),result=new Float64Array(N),arrivals=[];
        for(const [voice,m] of Object.entries(scene.sources)){
         const h=vec(scene.frontYaw+m.relativeYaw),x=h[0]*m.distance-offset[0]*range,y=h[1]*m.distance-offset[1]*range;
         const d=Math.hypot(x,y),s=(x*look[0]+y*look[1])/d,travel=Math.round(sr*d/343);
         const g={cardioid:(s+1)/2,figure8:s,unsigned8:Math.abs(s),omni:1}[p.pattern]/d;
         arrivals.push({voice,travel,g});
         for(let j=travel;j<N;j++)result[j]+=g*draw[voice][j-travel];
        }
        return {result,arrivals};
       }
       const M=capture(design.mid),S=capture(design.side);
       const intended=capture({slot:'coincident',yaw:scene.frontYaw,pattern:'cardioid'});
       const width=design.widths[cfg.take==='narrow'?0:1];
       const defer=(x,j)=>j>=0?x[j]:0;
       const route=([ms,ss,md,sd])=>Float32Array.from(M.result,(_,i)=>ms*defer(M.result,i-md)+ss*width*defer(S.result,i-sd));
       const L=route(design.L),R=route(design.R),foldRaw=signedAdd(L,R),rawP=(pow(L)+pow(R))*.5;
       const pmax=Math.max(amplitude(L),amplitude(R));
       const gain=rawP>1e-12?Math.min(2,.25/pmax,Math.sqrt(pow(intended.result)/rawP)):0;
       const left=scaled(L,gain),right=scaled(R,gain),mono=signedAdd(left,right);
       const choices={fold:mono,left,right,mid:M.result,side:S.result};
       const supplied=cfg.mode==='stereo'?[left,right]:[choices[cfg.mode],choices[cfg.mode]];
       // The solo preview guards overload with a common scalar; in-range named modes never change level.
       const rawSolop=Math.max(amplitude(supplied[0]),amplitude(supplied[1]));
       const expected=rawSolop>.25?supplied.map(x=>scaled(x,.25/rawSolop)):supplied;
       const oracle={left:residue(expected[0],plan.channels[0]),right:residue(expected[1],plan.channels[1]),
        gain:Math.abs(gain-status.monitor.gain),rawL:residue(L,status.raw.L),rawR:residue(R,status.raw.R),
        rawFold:residue(foldRaw,status.raw.fold),rawMid:residue(M.result,status.raw.M),rawSide:residue(S.result,status.raw.S),
        intendedFold:residue(foldRaw,intended.result),selectedFold:residue(foldRaw,M.result)};
       const exactOracle=['left','right','gain','rawL','rawR','rawFold','rawMid','rawSide'].every(k=>oracle[k]<=bound);
       const actualGrade=m.grade(cfg.room,cfg.draft).pass;
       const [x0,x1]=out.samples;
       const cutAtIndex=cutAt===null?null:cutAt-start;
       const allowedCuts=cutAtIndex===null?[]:[cutAtIndex,cutAtIndex+128];
       const intact=i=>plan.channels.every((x,j)=>out.samples[j][before+i]===x[i]);
       let observedCut=null;
       if(cfg.cut&&cutAtIndex!==null){
        const first=[...Array(Math.min(N,cutAtIndex+256)-Math.max(0,cutAtIndex-128)).keys()].map(j=>Math.max(0,cutAtIndex-128)+j).find(i=>!intact(i));
        if(Number.isInteger(first))observedCut=allowedCuts.find(j=>first>=j&&first-j<3)??null;
       }
       let comparable=0,mismatch=0,maxNativeOracle=0,peak=0,prePeak=0,postPeak=0,guardPeak=0;const pairs=[];
       for(const [k,x] of [x0,x1].entries()){
        const q=plan.channels[k],oracleGoal=expected[k];let worst=0,at=-1,first=null,count=0,early=0,post=0;
        for(let i=0;i<before;i++)early=Math.max(early,Math.abs(x[i]));
        for(let i=before+N;i<x.length;i++)post=Math.max(post,Math.abs(x[i]));
        for(let i=0;i<N;i++){
         const live=x[i+before],hasCut=observedCut!==null&&i>=observedCut,target=hasCut?0:q[i],theory=hasCut?0:oracleGoal[i];
         comparable++;peak=Math.max(peak,Math.abs(live));const err=Math.abs(live-target);maxNativeOracle=Math.max(maxNativeOracle,Math.abs(live-theory));
         if(hasCut)guardPeak=Math.max(guardPeak,Math.abs(live));
         if(err!==0){count++;if(first===null)first=i;if(err>worst){worst=err;at=i;}}
        }
        let shift=null;
        if(at>=64&&at+64<N&&observedCut===null){const candidates=[];
         for(let j=-768;j<=768;j++){if(at-32+j<0||at+32+j>=q.length)continue;let e=0;for(let i=at-32;i<at+32;i++)e+=(x[i+before]-q[i+j])**2;candidates.push([j,e]);}
         candidates.sort((a,b)=>a[1]-b[1]);shift=candidates[0];
        }
        pairs.push({worst,at,first,count,shift,early,post});
        mismatch+=count;prePeak=Math.max(prePeak,early);postPeak=Math.max(postPeak,post);
       }
       const complete=out.n===length&&out.gaps===0&&out.first===begin&&out.last===begin+length;
       const stressProven=!cfg.stress||(workerReport.length===2&&workerReport.every(w=>w.slices>=120&&w.elapsed>=1400));
       const pass=complete&&comparable===2*N&&mismatch===0&&maxNativeOracle<=bound&&exactOracle&&actualGrade===cfg.good&&
        prePeak===0&&postPeak===0&&guardPeak===0&&peak>.025&&stressProven&&(!cfg.cut||observedCut!==null);
       done({...transcript,sourceArrivals:{mid:M.arrivals,side:S.arrivals},complete,stressProven,actualGrade,oracle,
        comparable,peak,prePeak,postPeak,guardPeak,cutLatency:observedCut===null?null:observedCut-cutAtIndex,
        exactCutFrame:observedCut,pairs,mismatch,maxNativeOracle,pass,closed:ac.state});
      }catch(e){for(const w of workers)w.terminate();graph?.release(true);tap?.disconnect();if(ac&&ac.state!=='closed')await ac.close().catch(()=>{});done({blocked:String(e),engineRate:ac?.sampleRate??null});}
     },{once:true});
    },{...test,original:bank[room],positions:bank.positions});
    await p.locator('#trigger').click();
    const result=await p.evaluate(()=>Promise.race([window.m195Live,new Promise(r=>setTimeout(()=>r({blocked:'native graph/data timeout'}),16000))]));
    assert.deepEqual(offsite,[]);assert.deepEqual(errors,[]);assert(requests.every(u=>u.startsWith(host+'/')));
    rows.push({room,name:test.name,take,mode,stress:contended,cut,...result});
    if(process.env.QA_PROGRESS==='1')console.error(JSON.stringify({room,name:test.name,take,mode,stress:contended,cut,pass:result.pass??null,blocked:result.blocked??null,mismatch:result.mismatch??null}));
   } finally {await ctx.close();}
  }
  console.log(JSON.stringify({engine,version:b.version(),shas,scope,attempted:rows.length,passed:rows.filter(x=>x.pass).length,failures:rows.filter(x=>!x.pass).length,rows},null,2));
  if(rows.some(x=>!x.pass))process.exitCode=1;
 }finally{if(b)await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
