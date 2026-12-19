'use strict';
const A=require('node:assert/strict'),pw=require('playwright');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||7111),origin='http://127.0.0.1:'+port;
const witnesses=[
 {id:'guide',t:[120,390,870,1210],pitch:[53,52],pairs:[[[1,3],[2,3]],[[6,4],[7,4]],[[6,4],[2,3]],[[1,3],[7,4]]]},
 {id:'transfer',t:[160,510,1130,1570],pitch:[53,51],pairs:[[[1,3],[3,3]],[[6,4],[3,3]]]},
];
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const p=await b.newPage(),outside=[],errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();outside.push(r.request().url());return r.abort();});
  await p.goto(origin+'/');
  const receipt=await p.evaluate(async witnesses=>{
   const a=await import('/src/trombone-slide-studio-audio.js'),m=await import('/src/trombone-slide-studio-model.js');
   const sr=48000,at=ms=>Math.round((ms+95)*48),hz=n=>440*2**((n-69)/12);
   async function render(plan){
    const c=new OfflineAudioContext(2,at(plan.durationMs+80),sr),old=window.AudioContext,edges=[];
    window.AudioContext=class{
     state='running';currentTime=0;destination=c.destination;
     addEventListener(){}
     createGain(){return c.createGain();}
     createOscillator(){
      const n=c.createOscillator(),start=n.start.bind(n),stop=n.stop.bind(n);
      const ev={};n.start=t=>{ev.start=Math.round(t*sr);edges.push(ev);start(t);};
      n.stop=t=>{ev.end=Math.round(t*sr);stop(t);};return n;
     }
    };
    let elapsed;
    try{elapsed=(await a.createTromboneSlideTransport().start(plan)).elapsedMs();}
    finally{window.AudioContext=old;}
    const out=await c.startRendering();
    return {left:out.getChannelData(0),right:out.getChannelData(1),rate:out.sampleRate,edges,elapsed};
   }
   function max(pcm,begin,end){
    let peak=0;for(let k=at(begin);k<at(end);k++)peak=Math.max(peak,Math.abs(pcm[k]));return peak;
   }
   // Native waveform F0 from interpolated same-direction zero crossings in a 90ms window.
   // Endpoint and ramp estimates come from actual channel samples rather than AudioParam calls.
   function f0(pcm,center){
    const crossings=[];
    for(let k=at(center-45);k<at(center+45);k++){
     if(pcm[k]<=0&&pcm[k+1]>0)crossings.push(k-pcm[k]/(pcm[k+1]-pcm[k]));
    }
    return crossings.length>5?sr*(crossings.length-1)/(crossings.at(-1)-crossings[0]):null;
   }
   function chosen(id,pairs){
    let d=m.emptyDraft(id);
    for(let i=0;i<2;i++){
     const [position,partial]=pairs[i];
     d=m.update(id,d,{type:'position',index:i,value:position});
     d=m.update(id,d,{type:'partial',index:i,value:partial});
    }
    return m.update(id,d,{type:'claim',value:pairs[0][1]===pairs[1][1]?pairs[0][1]:'partial-change'});
   }
   const out=[];
   for(const w of witnesses){
    const [start,leave,arrive,end]=w.t;
    const scenarios=[...w.pairs.map(pairs=>({pairs,d:chosen(w.id,pairs),scope:'draft'})),{pairs:null,d:m.emptyDraft(w.id),scope:'reference'}];
    for(const o of scenarios){
     const plan=m.auditionPlan(w.id,o.d,o.scope),native=await render(plan),pcm=native.left,span=arrive-leave;
     const probes=[.25,.5,.75].map(r=>({ms:leave+r*span,expected:hz(w.pitch[0]+r*(w.pitch[1]-w.pitch[0]))}));
     let diff=0;for(let i=0;i<pcm.length;i++)diff=Math.max(diff,Math.abs(pcm[i]-native.right[i]));
     out.push({id:w.id,scope:o.scope,pairs:o.pairs,grade:m.grade(w.id,o.d),rate:native.rate,pre:native.elapsed,diff,
      expectedEdges:(o.pairs&&o.pairs[0][1]===o.pairs[1][1]?[[start,end]]:[[start,leave],[arrive,end]]).map(e=>e.map(at)),
      edges:native.edges.map(e=>[e.start,e.end]),
      quietBefore:max(pcm,-95,start),quietAfter:max(pcm,end,plan.durationMs),
      inside:max(pcm,leave+22,arrive-22),pitch:[f0(pcm,(start+leave)/2),f0(pcm,(arrive+end)/2)],
      endpointHz:w.pitch.map(hz),
      probes:probes.map(t=>({...t,measured:f0(pcm,t.ms),peak:max(pcm,t.ms-40,t.ms+40)}))});
    }
   }
   return out;
  },witnesses);
  for(const r of receipt){
   A.equal(r.rate,48000);A.equal(r.pre,-95);A.equal(r.diff,0);
   A.equal(r.quietBefore,0);A.equal(r.quietAfter,0);A.deepEqual(r.edges,r.expectedEdges);
   const glide=r.pairs&&r.pairs[0][1]===r.pairs[1][1];
   A.ok(r.pitch.every((n,i)=>Number.isFinite(n)&&Math.abs(n-r.endpointHz[i])<.25),JSON.stringify(r));
   if(glide){
    A.equal(r.grade.passed,true);A.ok(r.inside>.015);
    A.ok(r.probes.every(x=>Number.isFinite(x.measured)&&Math.abs(x.measured-x.expected)<.28&&x.peak>.015),JSON.stringify(r));
   }else{
    A.equal(r.grade.passed,false);A.equal(r.inside,0);
    A.ok(r.probes.every(x=>x.measured===null&&x.peak===0));
    if(r.scope==='draft')A.deepEqual([r.grade.endpoints,r.grade.samePartial,r.grade.evidence],[true,false,true]);
   }
  }
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),nativeOffline48k:true,physicalVerified:false,receipt}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
