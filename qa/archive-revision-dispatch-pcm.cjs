'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const port=Number(process.env.QA_PORT||7488),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium';
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:resolve(__dirname,'..'),env:{...process.env,PORT:String(port)},stdio:'ignore'});let browser;
 try{
  for(let i=0;i<125;i++){if(await fetch(host).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('server unavailable');await new Promise(r=>setTimeout(r,50));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--no-sandbox']}:{})});
  const p=await browser.newPage();await p.goto(host+'/archive-revision-dispatch.html');
  const x=await p.evaluate(async()=>{
   const {createArchiveRevisionTransport}=await import('/src/archive-revision-dispatch-audio.js');
   const {auditionPlan}=await import('/src/english-source-counterclaim-model.js');
   const {getStudy}=await import('/src/archive-revision-dispatch-model.js');
   const C=window.OfflineAudioContext??window.webkitOfflineAudioContext,S=48000,T=.085,F=ms=>Math.round(ms*S/1000);
   const hz=m=>440*2**((m-69)/12);
   const pts=[];
   // Only the live wrapper's sink/clock are substituted. Both the production
   // source scheduler and the buffer-source playback use actual native Web Audio.
   Object.defineProperty(globalThis,'AudioContext',{configurable:true,value:class {
    constructor(){this.native=new C(1,S*2,S);this.now=0;this.state='running';this.destination=this.native.destination;this.queued=[];pts.push(this);}
    get currentTime(){return this.now;}
    addEventListener(){}
    createBufferSource(){
     const n=this.native.createBufferSource(),queue=this.queued;
     return {set buffer(b){n.buffer=b;},connect:t=>n.connect(t),disconnect:()=>n.disconnect(),stop:()=>n.stop(),
      addEventListener:(...args)=>n.addEventListener(...args),
      start:(...args)=>{queue.push({start:args,sourceRate:n.buffer.sampleRate,frames:n.buffer.length});n.start(...args);}};
    }
   }});
   const guide=(end)=>[[65,120,420],[69,480,600],[67,600,720],[69,720,840],[67,840,end],[64,960,1260],[62,1260,1380]];
   const held=(onsets,drop)=>[[69,120,500],...onsets.map((t,i)=>[[76,74,72,74][i],t,onsets[i+1]??1200,i===3?drop:null]),[72,1200,1560]];
   const signed={'guide:A':guide(900),'guide:B':guide(960),'transfer:A':held([600,650,700,750],[760,800]),'transfer:C':held([600,740,880,1020],[1030,1060])};
   const baselines=new Map();
   for(const [k,notes] of Object.entries(signed)){
    const ctx=new C(1,F(k.startsWith('guide')?1440:1800),S);
    for(const [m,a,z,drop] of notes){
     const osc=ctx.createOscillator(),gain=ctx.createGain();
     osc.type='sine';osc.frequency.value=hz(m);osc.connect(gain);gain.connect(ctx.destination);
     const e=gain.gain;e.setValueAtTime(0,a/1000);e.linearRampToValueAtTime(.1,(a+10)/1000);
     if(drop){e.setValueAtTime(.1,drop[0]/1000);e.linearRampToValueAtTime(.04,drop[1]/1000);}
     e.setValueAtTime(drop ? .04 : .1,(z-20)/1000);
     e.linearRampToValueAtTime(0,z/1000);osc.start(a/1000);osc.stop(z/1000);
    }
    baselines.set(k,(await ctx.startRendering()).getChannelData(0));
   }
   const runSpec=[
    ['g-a-cut','guide','A',960,1020],['g-a-copy','guide','A',960,1020],['g-b-cut','guide','B',960,1020],
    ['g-a-edge','guide','A',901,1020],['g-a-full','guide','A',0,1440],['g-b','guide','B',0,1440],
    ['t-a-late','transfer','A',1060,1180],['t-a-copy','transfer','A',1060,1180],['t-c-late','transfer','C',1060,1180],
    ['t-c-copy','transfer','C',1060,1180],['t-c-tail','transfer','C',1060,1179],['t-c-edge','transfer','C',901,1180],
    ['t-a-full','transfer','A',0,1800],['t-c-full','transfer','C',0,1800],['mid-sustain-control','transfer','A',931,1180],
   ];
   const D={},receipts={},offset=F(1000*T);
   let comparisons=0;
   for(const [id,study,clip,a,z] of runSpec){
    if(id!=='mid-sustain-control'){
     const record=getStudy(study).records.find(r=>r.id===id);
     if(!record||record.clip!==clip||record.fromMs!==a||record.toMs!==z)throw Error('source-evidence metadata disagrees: '+id);
    }
    const r=createArchiveRevisionTransport(),h=await r.start(auditionPlan(study,clip),a,z),sink=pts.at(-1);
    if(!h||sink.queued.length!==1)throw Error('no exact schedule for '+id);
    sink.now=T+.007;
    const during=[h.elapsedMs(),h.sourceMs()],duration=h.durationMs;
    D[id]={a,z,w:(await sink.native.startRendering()).getChannelData(0)};
    const {w}=D[id],ref=baselines.get(study+':'+clip),frames=F(z-a);
    let residual=0,pre=0,post=0;
    for(let i=0;i<frames;i++)residual=Math.max(residual,Math.abs(w[offset+i]-ref[F(a)+i]));
    for(let i=0;i<offset;i++)pre=Math.max(pre,Math.abs(w[i]));
    for(let i=offset+frames;i<w.length;i++)post=Math.max(post,Math.abs(w[i]));
    receipts[id]={a,z,frames,residual,pre,post,during,duration,schedule:sink.queued[0]};
    comparisons+=frames;
   }
   const region=(o,a,z)=>o.a<=a&&z<=o.z?o.w.subarray(offset+F(a-o.a),offset+F(z-o.a)):null;
   function peak(o,a,z){const y=region(o,a,z);return y&&y.reduce((v,s)=>Math.max(v,Math.abs(s)),0);}
   function amp(o,m,a,z){
    const y=region(o,a,z);if(!y)return null;
    const ang=2*Math.PI*hz(m)/S;let ss=0,cc=0,cs=0,ys=0,yc=0;
    for(let i=0;i<y.length;i++){
     const s=Math.sin(i*ang),c=Math.cos(i*ang);ss+=s*s;cc+=c*c;cs+=s*c;ys+=y[i]*s;yc+=y[i]*c;
    }
    const d=ss*cc-cs*cs;return Math.hypot((ys*cc-yc*cs)/d,(yc*ss-ys*cs)/d);
   }
   const interrupted=createArchiveRevisionTransport(),pending=interrupted.start(auditionPlan('transfer','C'),900,1180);
   interrupted.stop();const staleNull=(await pending)===null,staleQueued=pts.at(-1).queued.length;
   return {receipts,comparisons,gap:[peak(D['g-a-cut'],900,960),peak(D['g-a-edge'],900,960),peak(D['g-a-full'],900,960),peak(D['g-b'],917,937)],
    next:[peak(D['g-a-cut'],998,1015),peak(D['g-a-copy'],998,1015),peak(D['g-b-cut'],998,1015)],
    early:[amp(D['t-a-full'],74,915,966),amp(D['t-c-full'],72,915,966),amp(D['t-c-full'],74,915,966),amp(D['t-c-edge'],72,900,980)],
    late:['t-a-late','t-a-copy','t-c-late','t-c-copy','t-c-tail'].map(id=>amp(D[id],74,1060,1180)),
    onset:Math.abs(D['mid-sustain-control'].w[offset]),staleNull,staleQueued,S};
  });
  const near=(a,b,t=.0015)=>A.ok(Math.abs(a-b)<t,JSON.stringify({a,b,t}));
  for(const [id,r] of Object.entries(x.receipts)){
   A.equal(r.schedule.sourceRate,48000,id);
   A.equal(r.schedule.frames,(r.z-r.a)*48,id);
   near(r.schedule.start[0],.085,1e-7);A.equal(r.schedule.start.length,1,id);
   near(r.during[0],7,1e-7);near(r.during[1],r.a+7,1e-7);A.equal(r.duration,r.z-r.a);
   A.ok(r.residual<.0005&&r.pre<.00002&&r.post<.00002,JSON.stringify({id,...r}));
  }
  A.deepEqual(x.gap.slice(0,2),[null,null]);A.ok(x.gap[2]<.00002&&x.gap[3]>.099);A.ok(x.next.every(v=>v>.099));
  near(x.early[0],.04);near(x.early[1],.1);A.ok(x.early[2]<.012);A.equal(x.early[3],null);
  x.late.slice(0,4).forEach(v=>near(v,.04));A.equal(x.late[4],null);
  A.ok(x.onset>.02,'mid-sustain crop starts on the original oscillator phase without a new attack');
  A.ok(x.staleNull);A.equal(x.staleQueued,0);
  console.log(JSON.stringify({engine,version:browser.version(),sampleRate:x.S,signedWindows:Object.keys(x.receipts).length,comparedSamples:x.comparisons,peakResidual:Math.max(...Object.values(x.receipts).map(r=>r.residual)),gap:x.gap,early:x.early,late:x.late,midSustain:x.onset,staleActualSourceStarts:x.staleQueued,physicalVerified:false}));
 }finally{await browser?.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
