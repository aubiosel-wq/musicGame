'use strict';
const A=require('node:assert/strict'),pw=require('playwright');
const {measure}=require('./pcm-window-measurement.cjs');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||7080);
const origin='http://127.0.0.1:'+port;
const cases=[
 {id:'guide',down:3,lift:11,early:0,late:14,lateLift:16,short:8,low:[1800,1920],later:[1308,1380],
  silence:[2040,2250],begin:[50,820],preLater:[1080,1175],captured:['low-1'],right:['low-1','upper-1','upper-2']},
 {id:'transfer',down:4,lift:14,early:3,late:7,lateLift:14,short:12,low:[2755,2820],later:[1895,1995],
  silence:[2930,3230],begin:[50,750],preLater:[1640,1735],captured:['low-1','low-2'],right:['low-1','low-2','upper-2','upper-3','upper-4']},
];
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<130;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;
   if(i===129)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage(),outside=[],errors=[];
  await p.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();outside.push(r.request().url());return r.abort();});
  p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/');
  const verified=await p.evaluate(async cases=>{
   const m=await import('/src/sostenuto-select-studio-model.js'),a=await import('/src/sostenuto-select-studio-audio.js');
   const sr=48000,offset=105,frame=ms=>Math.round((ms+offset)*48);
   async function render(plan){
    const c=new OfflineAudioContext(2,frame(plan.durationMs+100),sr);
    const saved=Object.getOwnPropertyDescriptor(window,'AudioContext'),ledger=[];
    class LocalContext {
     state='running';currentTime=0;destination=c.destination;
     addEventListener(){}
     createGain(){return c.createGain();}
     createStereoPanner(){return c.createStereoPanner();}
     createOscillator(){
      const o=c.createOscillator(),start=o.start.bind(o),stop=o.stop.bind(o);let row;
      if(o.context!==c)throw Error('Foreign oscillator context');
      o.start=t=>{row={start:Math.round(t*sr),hz:o.frequency.value,type:o.type};ledger.push(row);start(t);};
      o.stop=t=>{if(row)row.end=Math.round(t*sr);stop(t);};return o;
     }
    }
    let prepared;
    // The facade declares itself running, so real transport schedules the graph
    // during this call. Restore the descriptor before the first await.
    try{window.AudioContext=LocalContext;prepared=a.createSostenutoTransport().start(plan);}
    finally{if(saved)Object.defineProperty(window,'AudioContext',saved);else delete window.AudioContext;}
    if(ledger.length!==plan.events.length*2||!await prepared)throw Error('No product audio scheduled into this offline context');
    const out=await c.startRendering();
    return {buffer:out,rate:out.sampleRate,ledger};
   }
   function draft(id,pedal,down,lift){
    let d=m.emptyDraft(id);
    for(const [type,value] of Object.entries({pedal,down,lift}))d=m.update(id,d,{type,value});
    return d;
   }
   const littleEndian=new Uint8Array(Float32Array.of(1).buffer)[3]===63;
   function pack(samples){
    let data=new Uint8Array(samples.buffer,samples.byteOffset,samples.byteLength);
    if(!littleEndian){
     data=new Uint8Array(samples.byteLength);const view=new DataView(data.buffer);
     for(let i=0;i<samples.length;i++)view.setFloat32(i*4,samples[i],true);
    }
    let chunks=[];for(let i=0;i<data.length;i+=8192)chunks.push(String.fromCharCode(...data.subarray(i,i+8192)));
    return btoa(chunks.join(''));
   }
   function windowOf(render,[lo,hi],independent=false){
    const x=frame(lo),y=frame(hi),size=y-x;
    if(size<1||y>render.buffer.length)throw Error('PCM window outside original render');
    return {frames:size,channels:[0,1].map(ch=>{
     if(independent)return pack(render.buffer.getChannelData(ch).slice(x,y));
     const destination=new Float32Array(size).fill(NaN);
     render.buffer.copyFromChannel(destination,ch,x);
     return pack(destination);
    })};
   }
   const output=[];
   for(const c of cases){
    const chosen=draft(c.id,'center',c.down,c.lift),wrong=draft(c.id,'right',c.down,c.lift);
    const early=draft(c.id,'center',c.early,c.lift),late=draft(c.id,'center',c.late,c.lateLift),short=draft(c.id,'center',c.down,c.short);
    const center=m.auditionPlan(c.id,chosen,'draft'),right=m.auditionPlan(c.id,wrong,'draft'),dry=m.auditionPlan(c.id,null,'dry');
    const pEarly=m.auditionPlan(c.id,early,'draft'),pLate=m.auditionPlan(c.id,late,'draft'),pShort=m.auditionPlan(c.id,short,'draft');
    const focus={...center,events:center.events.filter(e=>e.role==='low')};
    const outcomes=[];
    for(const plan of [center,right,dry,pEarly,pLate,pShort,focus])outcomes.push(await render(plan));
    const [C,R,D,E,L,S,F]=outcomes;
    const silence=windowOf(C,c.silence),silenceView=windowOf(C,c.silence,true);
    const diff=(left,right,span)=>[windowOf(left,span),windowOf(right,span)];
    const measurements={
     afterLift:[silence],held:[windowOf(F,c.low)],first:diff(C,D,c.begin),
     later:diff(R,C,c.later),beforeLater:diff(R,C,c.preLater),
     wrongEarly:diff(C,E,c.id==='guide'?[980,1030]:[880,950]),
     wrongLate:diff(C,L,c.id==='guide'?[980,1030]:[1810,1870]),earlyRelease:diff(C,S,c.low),
    };
    const grades=[chosen,wrong,early,late,short].map(d=>m.grade(c.id,d));
    output.push({id:c.id,measurements,silenceView,grades,
     rightExtended:right.events.filter(e=>e.pedalExtended).map(e=>e.id),captured:center.capturedIds,
     center:center.events,right:right.events,dry:dry.events,rendered:[C.rate,C.ledger,R.ledger,D.ledger,E.ledger,L.ledger,S.ledger]});
   }
   return output;
  },cases);
  const fields=['midi','atMs','keyOffMs','startTick','keyOffTick'];
  for(const [index,out] of verified.entries()){
   const c=cases[index],src=(es)=>es.map(e=>fields.map(k=>e[k]));
   const {measurements,silenceView}=out;
   A.deepEqual(measurements.afterLift[0],silenceView,c.id+': independently extracted native silence windows differ');
   for(const [id,pair] of Object.entries(measurements))out[id]=measure(...pair);
   delete out.measurements;
   delete out.silenceView;
   A.equal(out.rendered[0],48000);
   A.deepEqual(src(out.center),src(out.dry));A.deepEqual(src(out.center),src(out.right));
   A.deepEqual(out.rightExtended,c.right);
   A.deepEqual(out.captured,c.captured);
   A.deepEqual(out.grades.map(g=>g.passed),[true,false,false,false,false]);
   A.equal(out.afterLift.peak,0,c.id+': the held note must really stop after the selected lift');
   A.ok(out.held.peak>.012,'extended low sounds too weak in intended late witness');
   A.ok(out.first.peak<1e-7,'unrelated pre-release waveform changed');
   A.ok(out.beforeLater.peak<1e-7,'right-only tail leaked before subsequent key release');
   for(const key of ['later','wrongEarly','wrongLate','earlyRelease'])A.ok(out[key].peak>.01,JSON.stringify({key,id:out.id,result:out[key]}));
   for(const [j,events] of [out.center,out.right,out.dry].entries()){
    const traces=out.rendered[j+1];A.equal(traces.length,2*events.length);
    for(const [i,ev] of events.entries()){
     const base=440*2**((ev.midi-69)/12);
     A.deepEqual(traces.slice(2*i,2*i+2).map(t=>t.start),Array(2).fill(Math.round((ev.atMs+105)*48)));
     A.deepEqual(traces.slice(2*i,2*i+2).map(t=>t.end),Array(2).fill(Math.round((ev.endMs+105)*48)));
     A.ok(Math.abs(traces[2*i].hz-base)<.001&&Math.abs(traces[2*i+1].hz-3*base)<.001);
    }
   }
  }
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),nativeOffline48k:true,verified,hardwareVerified:false}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
