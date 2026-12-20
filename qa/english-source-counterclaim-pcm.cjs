'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const port=Number(process.env.QA_PORT||7485),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium';
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:resolve(__dirname,'..'),env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(host).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('server unavailable');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const p=await b.newPage();await p.goto(host+'/english-source-counterclaim.html');
  const out=await p.evaluate(async()=>{
   const {auditionPlan}=await import('/src/english-source-counterclaim-model.js'),{scheduleEnglishSourceExample}=await import('/src/english-source-counterclaim-audio.js');
   const C=window.OfflineAudioContext??window.webkitOfflineAudioContext,S=48000,O=.1;
   const wave=(m)=>440*2**((m-69)/12);
   async function make(id,clip,cut=false){
    const plan=auditionPlan(id,clip);
    if(!plan)throw Error('no signed plan: '+id+'/'+clip);
    const ctx=new C(1,Math.round((O+.08+plan.durationMs/1000)*S),S);
    const h=scheduleEnglishSourceExample(ctx,plan,{origin:O});
    if(ctx.sampleRate!==S||h?.origin!==O)throw Error('invalid offline origin/rate');
    if(cut)h.stop();
    return {plan,buffer:(await ctx.startRendering()).getChannelData(0)};
   }
   const idx=ms=>Math.round((O+ms/1000)*S);
   const peak=(w,a,z)=>w.buffer.slice(idx(a),idx(z)).reduce((v,x)=>Math.max(v,Math.abs(x)),0);
   const diff=(x,y,a,z)=>x.buffer.slice(idx(a),idx(z)).reduce((v,s,i)=>Math.max(v,Math.abs(s-y.buffer[idx(a)+i])),0);
   function amp(w,m,a,z){
    // Fit cosine/sine at literal equal-tempered pitch without a bin alignment
    // or note-on phase assumption; check a nearby contrasting pitch too.
    let ss=0,cc=0,cs=0,ys=0,yc=0;
    for(let i=idx(a);i<idx(z);i++){
     const f=2*Math.PI*wave(m)*i/S,s=Math.sin(f),c=Math.cos(f),y=w.buffer[i];
     ss+=s*s;cc+=c*c;cs+=c*s;ys+=y*s;yc+=y*c;
    }
    const det=ss*cc-cs*cs;
    return Math.hypot((ys*cc-yc*cs)/det,(yc*ss-ys*cs)/det);
   }
   const probe=(w,a,z)=>[amp(w,74,a,z),amp(w,72,a,z)];
   const a=await make('guide','A'),bb=await make('guide','B');
   const x=await make('transfer','A'),y=await make('transfer','B'),z=await make('transfer','C');
   const cut=await make('transfer','A',true);
   const tuples=w=>w.plan.events.map(e=>[e.midi,e.atMs,e.endMs,e.gain,e.gainDrop]);
   return {
    guide:[tuples(a),tuples(bb)],held:[tuples(x),tuples(y),tuples(z)],
    cut:peak(cut,0,1800),silence:[peak(a,435,465),peak(bb,435,465),peak(a,917,945),peak(bb,-75,80),peak(bb,1390,1430)],
    guideSignal:[amp(bb,67,917,937),amp(a,64,992,1015),amp(bb,64,992,1015)],
    guideShared:[diff(a,bb,725,780),diff(a,bb,992,1015)],
    heldMain:[x,y,z].map(w=>probe(w,915,966)),
    heldEarly:[x,y].map(w=>probe(w,775,792)),
    heldLate:[x,y,z].map(w=>probe(w,1090,1155)),
   };
  });
  const event=(m,a,z,d=null)=>[m,a,z,.1,d],change=(fromMs,toMs,gain)=>({fromMs,toMs,gain});
  const gen=end=>[event(65,120,420),event(69,480,600),event(67,600,720),event(69,720,840),event(67,840,end),event(64,960,1260),event(62,1260,1380)];
  const held=(times,g)=>[event(69,120,500),...times.map((t,i)=>event([76,74,72,74][i],t,times[i+1]??1200,i===3?g:null)),event(72,1200,1560)];
  A.deepEqual(out.guide,[gen(900),gen(960)]);
  A.deepEqual(out.held,[held([600,650,700,750],change(760,800,.04)),held([600,650,700,750],null),held([600,740,880,1020],change(1030,1060,.04))]);
  const near=(n,v,t=.0015)=>A.ok(Math.abs(n-v)<t,JSON.stringify({n,v,t,out}));
  A.ok([out.cut,...out.silence,...out.guideShared].every(v=>v<2e-5),JSON.stringify(out));
  out.guideSignal.forEach(v=>near(v,.1));
  near(out.heldMain[0][0],.04);near(out.heldMain[1][0],.1);near(out.heldMain[2][1],.1);
  A.ok(out.heldMain[0][1]<.012&&out.heldMain[1][1]<.012&&out.heldMain[2][0]<.012,JSON.stringify(out));
  A.ok(out.heldEarly[0][0]>.055&&out.heldEarly[0][0]<out.heldEarly[1][0]-.006,JSON.stringify(out));
  [0,1,2].forEach(i=>near(out.heldLate[i][0],i===1?.1:.04));
  console.log(JSON.stringify({engine,version:b.version(),sampleRate:48000,guideGap:[900,960],guideSignal:out.guideSignal,heldMain:out.heldMain,heldLate:out.heldLate,cut:out.cut,physicalVerified:false}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
