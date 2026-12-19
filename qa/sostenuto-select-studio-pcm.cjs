'use strict';
const A=require('node:assert/strict'),pw=require('playwright');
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
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const p=await b.newPage(),outside=[],errors=[];
  await p.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();outside.push(r.request().url());return r.abort();});
  p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/');
  const verified=await p.evaluate(async cases=>{
   const m=await import('/src/sostenuto-select-studio-model.js'),a=await import('/src/sostenuto-select-studio-audio.js');
   const sr=48000,offset=105,frame=ms=>Math.round((ms+offset)*48);
   async function render(plan){
    const c=new OfflineAudioContext(2,frame(plan.durationMs+100),sr);
    const Voice=window.AudioContext,ledger=[];
    window.AudioContext=class{
     state='running';currentTime=0;destination=c.destination;
     addEventListener(){}
     createGain(){return c.createGain();}
     createStereoPanner(){return c.createStereoPanner();}
     createOscillator(){
      const o=c.createOscillator(),start=o.start.bind(o),stop=o.stop.bind(o);let row;
      o.start=t=>{row={start:Math.round(t*sr),hz:o.frequency.value,type:o.type};ledger.push(row);start(t);};
      o.stop=t=>{if(row)row.end=Math.round(t*sr);stop(t);};return o;
     }
    };
    try{if(!await a.createSostenutoTransport().start(plan))throw Error('No product audio');}
    finally{window.AudioContext=Voice;}
    const out=await c.startRendering();
    return {left:out.getChannelData(0),right:out.getChannelData(1),rate:out.sampleRate,ledger};
   }
   function draft(id,pedal,down,lift){
    let d=m.emptyDraft(id);
    for(const [type,value] of Object.entries({pedal,down,lift}))d=m.update(id,d,{type,value});
    return d;
   }
   function area(range,signal){
    let rms=0,peak=0;const x=frame(range[0]),y=frame(range[1]);
    for(let i=x;i<y;i++){
     const v=signal(i);peak=Math.max(peak,...v.map(Math.abs));rms+=v[0]**2+v[1]**2;
    }
    return {peak,rms:Math.sqrt(rms/(2*(y-x)))};
   }
   function change(a,b,i){return [a.left[i]-b.left[i],a.right[i]-b.right[i]];}
   const output=[];
   for(const c of cases){
    const chosen=draft(c.id,'center',c.down,c.lift),wrong=draft(c.id,'right',c.down,c.lift);
    const early=draft(c.id,'center',c.early,c.lift),late=draft(c.id,'center',c.late,c.lateLift),short=draft(c.id,'center',c.down,c.short);
    const center=m.auditionPlan(c.id,chosen,'draft'),right=m.auditionPlan(c.id,wrong,'draft'),dry=m.auditionPlan(c.id,null,'dry');
    const pEarly=m.auditionPlan(c.id,early,'draft'),pLate=m.auditionPlan(c.id,late,'draft'),pShort=m.auditionPlan(c.id,short,'draft');
    const focus={...center,events:center.events.filter(e=>e.role==='low')};
    const [C,R,D,E,L,S,F]=await Promise.all([center,right,dry,pEarly,pLate,pShort,focus].map(render));
    const afterLift=area(c.silence,i=>[C.left[i],C.right[i]]);
    const held=area(c.low,i=>[F.left[i],F.right[i]]);
    const first=area(c.begin,i=>change(C,D,i));
    const later=area(c.later,i=>change(R,C,i)),beforeLater=area(c.preLater,i=>change(R,C,i));
    const wrongEarly=area(c.id==='guide'?[980,1030]:[880,950],i=>change(C,E,i));
    const wrongLate=area(c.id==='guide'?[980,1030]:[1810,1870],i=>change(C,L,i));
    const earlyRelease=area(c.low,i=>change(C,S,i));
    const grades=[chosen,wrong,early,late,short].map(d=>m.grade(c.id,d));
    output.push({id:c.id,afterLift,held,first,later,beforeLater,wrongEarly,wrongLate,earlyRelease,grades,
     rightExtended:right.events.filter(e=>e.pedalExtended).map(e=>e.id),captured:center.capturedIds,
     center:center.events,right:right.events,dry:dry.events,rendered:[C.rate,C.ledger,R.ledger,D.ledger,E.ledger,L.ledger,S.ledger]});
   }
   return output;
  },cases);
  const fields=['midi','atMs','keyOffMs','startTick','keyOffTick'];
  for(const [index,out] of verified.entries()){
   const c=cases[index],src=(es)=>es.map(e=>fields.map(k=>e[k]));
   A.equal(out.rendered[0],48000);
   A.deepEqual(src(out.center),src(out.dry));A.deepEqual(src(out.center),src(out.right));
   A.deepEqual(out.rightExtended,c.right);
   A.deepEqual(out.captured,c.captured);
   A.deepEqual(out.grades.map(g=>g.passed),[true,false,false,false,false]);
   A.equal(out.afterLift.peak,0,'the held note must really stop after the selected lift');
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
