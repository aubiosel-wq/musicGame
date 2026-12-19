'use strict';
const A=require('node:assert/strict'),pw=require('playwright');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||7101),origin='http://127.0.0.1:'+port;
const witnesses=[
 {id:'guide',m:[60,70,65,69,62,71,66,64,68,61,67,63],step:360,gate:250},
 {id:'transfer',m:[55,58,53,48,56,51,49,54,59,50,57,52],foil:[49,58,51,56,48,53,55,50,57,54,59,52],step:285,gate:195}
];
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const p=await b.newPage(),errors=[],outside=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();outside.push(r.request().url());return r.abort();});
  await p.goto(origin+'/');
  const receipt=await p.evaluate(async witnesses=>{
   const a=await import('/src/row-mirror-gallery-audio.js'),m=await import('/src/row-mirror-gallery-model.js');
   const sr=48000,frames=ms=>Math.round(ms*48),hz=n=>440*2**((n-69)/12),list=[];
   async function render(plan){
    const c=new OfflineAudioContext(2,frames(plan.durationMs+145),sr),native=window.AudioContext,scheduled=[];
    window.AudioContext=class{
     state='running';currentTime=0;destination=c.destination;
     addEventListener(){}
     createGain(){return c.createGain();}
     createOscillator(){
      const n=c.createOscillator(),start=n.start.bind(n),stop=n.stop.bind(n);let ev;
      n.start=t=>{ev={start:Math.round(t*sr),hz:n.frequency.value};scheduled.push(ev);start(t);};
      n.stop=t=>{ev.end=Math.round(t*sr);stop(t);};return n;
     }
    };
    let pre;
    try{pre=(await a.createRowMirrorTransport().start(plan)).elapsedMs();}
    finally{window.AudioContext=native;}
    const buffer=await c.startRendering();
    return {ch:[buffer.getChannelData(0),buffer.getChannelData(1)],scheduled,rate:buffer.sampleRate,pre,length:buffer.length};
   }
   function tone(ch,start,n){
    let I=0,Q=0;const amount=frames(130),d=2*Math.PI*hz(n)/sr;
    for(let k=0;k<amount;k++){const v=ch[start+k]*(.5-.5*Math.cos(2*Math.PI*k/amount));I+=v*Math.cos(k*d);Q+=v*Math.sin(k*d);}
    return Math.hypot(I,Q)/amount;
   }
   for(const w of witnesses){
    const opts=[{mode:'full-home',midis:w.m},{mode:'full-octave',midis:w.m,plus:12},
     {mode:'sparse',midis:w.m.map((n,i)=>[0,3,11].includes(i)?n:null)},...(w.foil?[{mode:'anchored-R-foil',midis:w.foil}]:[])];
    for(const o of opts){
     const draft=o.midis.reduce((d,n,i)=>n===null?d:m.update(w.id,d,{index:i,value:n%12}),m.emptyDraft(w.id));
     const plan=m.auditionPlan(w.id,draft,'draft',o.plus?'octave-up':'home');
     const pcm=await render(plan),off=frames(95),start=i=>off+frames(w.step*i),events=[];
     let quiet=0,ratio=Infinity,channelError=0;
     for(let k=0;k<pcm.length;k++){
      const t=k-off,i=Math.floor(t/frames(w.step)),inGate=o.midis[i]!=null&&t-i*frames(w.step)<frames(w.gate);
      channelError=Math.max(channelError,Math.abs(pcm.ch[0][k]-pcm.ch[1][k]));
      if(!inGate)quiet=Math.max(quiet,Math.abs(pcm.ch[0][k]),Math.abs(pcm.ch[1][k]));
     }
     for(const [i,n] of o.midis.entries()){
      if(n===null)continue;
      const expected=n+(o.plus||0),at=start(i),sample=at+frames(30),center=tone(pcm.ch[0],sample,expected);
      ratio=Math.min(ratio,center/Math.max(tone(pcm.ch[0],sample,expected-1),tone(pcm.ch[0],sample,expected+1)));
      events.push({start:at,end:at+frames(w.gate),hz:hz(expected),center});
     }
     list.push({id:w.id,mode:o.mode,rate:pcm.rate,pre:pcm.pre,quiet,channelError,ratio,events,scheduled:pcm.scheduled,
      verdict:m.grade(w.id,draft)});
    }
   }
   return list;
  },witnesses);
  for(const r of receipt){
   A.equal(r.rate,48000);A.equal(r.pre,-95);A.equal(r.quiet,0,JSON.stringify(r));A.equal(r.channelError,0);
   A.ok(r.ratio>1.25,JSON.stringify(r));A.equal(r.events.length,r.scheduled.length);
   for(const [i,e] of r.events.entries()){
    const s=r.scheduled[i];A.equal(s.start,e.start);A.equal(s.end,e.end);
    A.ok(e.center>.005);A.ok(Math.abs(e.hz-s.hz)<.001);
   }
   A.equal(r.verdict.passed,r.mode.startsWith('full'));
   if(r.mode==='anchored-R-foil')A.deepEqual([r.verdict.aggregate,r.verdict.form,r.verdict.anchor],[true,false,true]);
  }
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),nativeOffline48k:true,physicalVerified:false,receipt}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
