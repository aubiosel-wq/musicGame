'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||7272),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium';
const fixtures=[
 {id:'guide',fund:65.40639132514966,seat:3,first:1200,span:3570,midi:70,window:[720,4290],slotOrder:[4,5,6,7],notes:[60,64,67,70],cents:[0,-14,2,-31]},
 {id:'transfer',fund:110,seat:0,first:650,span:3950,midi:79,window:[650,4600],slotOrder:[7,4,6,5],notes:[79,69,76,73],cents:[-31,0,2,-14]},
];
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(host).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const p=await b.newPage(),errors=[],outside=[];
  p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{if(r.request().url().startsWith(host+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
  await p.goto(host+'/');
  const out=await p.evaluate(async fixtures=>{
   const m=await import('/src/spectral-voicing-studio-model.js'),a=await import('/src/spectral-voicing-studio-audio.js');
   const rate=48000,frame=ms=>Math.round((100+ms)*48),et=(m,c)=>440*2**(((m-69)+c/100)/12);
   async function render(plan){
    const audio=new OfflineAudioContext(2,frame(plan.durationMs+25),rate),native=window.AudioContext,edges=[];
    window.AudioContext=class{
     state='running';currentTime=0;destination=audio.destination;
     addEventListener(){}
     createGain(){return audio.createGain();}
     createStereoPanner(){return audio.createStereoPanner();}
     createOscillator(){
      const o=audio.createOscillator(),start=o.start.bind(o),stop=o.stop.bind(o);let trace;
      o.start=t=>{trace={start:Math.round(t*rate),hz:o.frequency.value};edges.push(trace);start(t);};
      o.stop=t=>{trace.stop=Math.round(t*rate);stop(t);};return o;
     }
    };
    let pre;
    try{pre=(await a.createSpectralVoicingTransport().start(plan)).elapsedMs();}
    finally{window.AudioContext=native;}
    const buffer=await audio.startRendering();return {left:buffer.getChannelData(0),right:buffer.getChannelData(1),pre,edges,rate:buffer.sampleRate};
   }
   function stats(x,lo,hi){
    let peak=0,power=0;const begin=frame(lo),end=frame(hi);
    for(let i=begin;i<end;i++){peak=Math.max(peak,Math.abs(x[i]));power+=x[i]**2;}
    return {rms:Math.sqrt(power/(end-begin)),peak};
   }
   function draft(q,correction,scarce=false){
    let d=m.emptyDraft(q.id);
    for(const [i,identity] of q.slotOrder.entries()){
     if(scarce&&i!==0)continue;
     d=m.update(q.id,d,{type:'partial',index:i,value:identity});
     d=m.update(q.id,d,{type:'midi',index:i,value:q.notes[i]});
     d=m.update(q.id,d,{type:'cents',index:i,value:i===q.seat?correction:q.cents[i]});
    }
    return d;
   }
   const receipt=[];
   for(const q of fixtures){
    const cases=[];
    for(const cents of [-31,0,31]){
     const d=draft(q,cents),tested=await render(m.auditionPlan(q.id,d,'compare',q.seat));
     const aHz=7*q.fund,bHz=et(q.midi,cents),period=1000/Math.abs(aHz-bHz),ratios=[];
     // Sample every result at the equal-temperament beat grid to compare
     // rounded matches against a documented difference. Signed mirror gets
     // its own expected shorter beat grid.
     const usePeriod=cents===31?period:1000/Math.abs(aHz-et(q.midi,0));
     for(let n=1;n<=3;n++){
      const at=q.first+n*usePeriod,off=at+usePeriod/2;
      const top=stats(tested.left,at-4,at+4).rms,low=stats(tested.left,off-4,off+4).rms;
      ratios.push(low/top);
     }
     let stereo=0;for(let i=0;i<tested.left.length;i++)stereo=Math.max(stereo,Math.abs(tested.left[i]-tested.right[i]));
     cases.push({cents,grade:m.grade(q.id,d),ratios,stereo,onset:frame(q.first),stop:frame(q.first+q.span),pre:tested.pre,rate:tested.rate,
      edges:tested.edges,frequencies:[aHz,bHz],quiet:[stats(tested.left,-100,q.first).peak,stats(tested.left,q.first+q.span+2,q.first+q.span+15).peak]});
    }
    const solo=await render(m.auditionPlan(q.id,draft(q,-31,true),'draft'));
    const win=[q.window[0]+120,q.window[0]+260];
    receipt.push({id:q.id,cases,leftSeatRatio:stats(solo.left,...win).rms/stats(solo.right,...win).rms,soloEvents:solo.edges.length});
   }
   return receipt;
  },fixtures);
  for(const result of out){
   A.equal(result.soloEvents,1);A.ok(result.leftSeatRatio>1.35);
   for(const r of result.cases){
    A.equal(r.rate,48000);A.equal(r.pre,-100);A.equal(r.stereo,0);A.deepEqual(r.quiet,[0,0]);
    A.deepEqual(r.edges.map(e=>[e.start,e.stop]),Array(2).fill([r.onset,r.stop]));
    A.ok(r.edges.every((e,i)=>Math.abs(e.hz-r.frequencies[i])<.0001));
    A.equal(r.grade.passed,r.cents===-31);
    if(r.cents===0)A.ok(r.ratios.every(x=>x<.18),JSON.stringify(r));
    if(r.cents===31)A.ok(r.ratios.every(x=>x<.27),JSON.stringify(r));
    if(r.cents===-31)A.ok(r.ratios.every(x=>x>.85&&x<1.17),JSON.stringify(r));
   }
  }
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),nativeOffline48k:true,sameMonoCompare:true,receipt:out,physicalVerified:false}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
