'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49287),base='http://127.0.0.1:'+port;
const G=[[0,2,55],[2,4,60],[4,7,64],[7,8,67],[8,10,62],[10,12,56]],L=[[0,2,48],[2,4,52],[5,7,55],[7,8,57],[8,10,60],[10,12,53]];
const U=[[0,2,57],[2,3,62],[3,5,65],[5,6,69],[7,9,61]],V=[[0,2,50],[2,3,55],[3,5,62],[5,6,57],[6,9,53]];
const set=(a,i,j,v)=>a.map((row,k)=>k===i?row.map((x,n)=>n===j?v:x):row);
const corpus={
 guide:{tick:170,dur:2180,music:{
  a:[G,L],b:[set(G,5,2,53),set(L,5,2,56)],c:[G,set(L,2,0,4)],d:[set(G,2,0,5),set(L,2,0,4)],
 },witnesses:[
  {card:'a',from:810,to:900,pitch:[64,null]},
  {card:'c',from:810,to:900,pitch:[64,55]},
  {card:'d',from:810,to:900,pitch:[null,55]},
  ...['a','b','c','d'].map(card=>({card,from:1045,to:1200,pitch:[64,55]})),
 ]},
 transfer:{tick:220,dur:2100,music:{
  a:[set(U,4,2,53),set(V,4,2,61)],b:[U,V],c:[set(U,4,0,8),V],
  d:[[[1,3,60],[3,5,64],[5,6,68],[6,8,66],[8,9,57]],[[0,3,52],[3,5,55],[5,6,59],[6,8,60],[8,9,50]]],
 },witnesses:[
  {card:'b',from:1700,to:1800,pitch:[61,53]},{card:'a',from:1700,to:1800,pitch:[53,61]},
  {card:'c',from:1700,to:1800,pitch:[null,53]},{card:'c',from:1890,to:2010,pitch:[61,53]},
  {card:'d',from:150,to:265,pitch:[null,52]},{card:'d',from:420,to:650,pitch:[60,52]},
 ]},
};
const midiHz=m=>440*2**((m-69)/12),F=t=>4800+48*t;
const about=(got,want,eps,which)=>a.ok(Math.abs(got-want)<=eps,JSON.stringify({which,got,want,eps}));
const order=(a,b)=>a.first-b.first||a.hz-b.hz||a.last-b.last;
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=145)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});

  const p=await b.newPage();
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  a.equal((await p.goto(base+'/choral-repertoire-hall.html')).status(),200);
  const data=await p.evaluate(async corpus=>{
   const {auditionPlan}=await import('/src/choral-repertoire-model.js');
   const {scheduleChoralRepertoire}=await import('/src/choral-repertoire-hall-audio.js');
   const A=window.OfflineAudioContext||window.webkitOfflineAudioContext,rate=48000,origin=.1;
   const F=t=>4800+48*t,midiHz=m=>440*2**((m-69)/12),frame=t=>Math.round(t*rate);
   const cutSeconds=.512,cutFrame=24576;
   async function render(plan,{cut=false}={}){
    if(!plan)throw Error('Missing model plan');
    const ctx=new A(1,F(plan.durationMs+130),rate),osc=[],constant=[],reasons=[];
    const native=ctx.createOscillator.bind(ctx),makeConstant=ctx.createConstantSource.bind(ctx);
    ctx.createOscillator=()=>{
     const o=native(),on=o.start.bind(o),off=o.stop.bind(o),f=o.frequency.setValueAtTime.bind(o.frequency),r={stops:[],frequencies:[]};osc.push(r);
     o.start=t=>{r.first=frame(t);r.hz=o.frequency.value;r.wave=o.type;return on(t);};
     o.stop=t=>{r.stops.push(frame(t??ctx.currentTime));return off(t);};
     o.frequency.setValueAtTime=(value,t)=>{r.frequencies.push([value,frame(t)]);return f(value,t);};
     return o;
    };
    ctx.createConstantSource=()=>{
     const o=makeConstant(),on=o.start.bind(o),off=o.stop.bind(o),r={stops:[]};constant.push(r);
     o.start=t=>{r.first=frame(t);r.offset=o.offset.value;return on(t);};
     o.stop=t=>{r.stops.push(frame(t??ctx.currentTime));return off(t);};return o;
    };
    const handle=scheduleChoralRepertoire(ctx,plan,{start:origin,onEnd:reason=>reasons.push(reason)});
    if(!handle||typeof handle.stop!=='function')throw Error('No native handle');
    let buffer=null,nativeCut=null;
    if(cut){
     if(typeof ctx.suspend!=='function')throw Error('Native OfflineAudioContext.suspend unavailable');
     const wait=ctx.suspend(cutSeconds),rendering=ctx.startRendering();
     await wait;nativeCut=frame(ctx.currentTime);handle.stop();await ctx.resume();buffer=await rendering;
    }else buffer=await ctx.startRendering();
    const x=buffer.getChannelData(0);
    let peak=0,offSupport=0,beforeCut=0,afterCut=0;
    for(let i=0;i<x.length;i++){
     const magnitude=Math.abs(x[i]);peak=Math.max(peak,magnitude);
     if(!osc.some(e=>e.first-2<=i&&i<e.stops[0]+2))offSupport=Math.max(offSupport,magnitude);
     if(cut&&i>=F(190)&&i<=F(350))beforeCut=Math.max(beforeCut,magnitude);
     if(cut&&i>=cutFrame+256)afterCut=Math.max(afterCut,magnitude);
    }
    return {x,report:{rate:buffer.sampleRate,osc,constant,reasons,start:handle.start,end:handle.end,peak,offSupport,beforeCut,afterCut,nativeCut}};
   }
   function sample(x,pitch,from,to){
    const left=F(from),right=F(to);let cc=0,cs=0,ss=0,cy=0,sy=0,max=0;
    const omega=pitch===null?0:2*Math.PI*midiHz(pitch)/rate;
    for(let i=left;i<right;i++){
     const y=x[i];max=Math.max(max,Math.abs(y));
     if(pitch===null)continue;
     const c=Math.cos(omega*(i-left)),s=Math.sin(omega*(i-left));
     cc+=c*c;cs+=c*s;ss+=s*s;cy+=c*y;sy+=s*y;
    }
    if(pitch===null)return {max};
    const det=cc*ss-cs*cs,v=(cy*ss-sy*cs)/det,w=(sy*cc-cy*cs)/det;
    return {max,amp:Math.hypot(v,w)};
   }
   const out={};
   for(const [id,s] of Object.entries(corpus)){
    const r={cards:{},probes:[]};
    for(const card of Object.keys(s.music)){
     const scopes=['mix','upper','lower'],waves=[];
     for(const scope of scopes) waves.push(await render(auditionPlan(id,card,scope)));
     const [m,u,l]=waves.map(v=>v.x);let maxNull=0;
     for(let i=0;i<m.length;i++)maxNull=Math.max(maxNull,Math.abs(m[i]-u[i]-l[i]));
     r.cards[card]={maxNull,tracks:Object.fromEntries(scopes.map((k,i)=>[k,waves[i].report]))};
     for(const w of s.witnesses.filter(w=>w.card===card)){
      const per=w.pitch.map((m,i)=>sample([u,l][i],m,w.from,w.to));
      r.probes.push({...w,per});
     }
    }
    r.cut=(await render(auditionPlan(id,id==='guide'?'a':'b','mix'),{cut:true})).report;
    out[id]=r;
   }
   return out;
  },corpus);
  for(const [id,s] of Object.entries(corpus)){
   const r=data[id];
   for(const [c,parts] of Object.entries(s.music)){
    const rec=r.cards[c];
    a.ok(rec.maxNull<2e-6,JSON.stringify({id,c,null:rec.maxNull}));
    for(const [scope,sig] of Object.entries({upper:parts[0],lower:parts[1],mix:parts.flat()})){
     const result=rec.tracks[scope],obs=result.osc.map(e=>({...e,last:e.stops[0]})).sort(order);
     const expected=sig.map(([t0,t1,m])=>({first:F(80+t0*s.tick),last:F(80+t1*s.tick),hz:midiHz(m)})).sort(order);
     a.equal(result.rate,48000);a.equal(obs.length,expected.length);a.ok(result.offSupport<1e-7&&result.peak<.191);
     about(result.start,.1,1e-10,'origin');about(result.end,.1+s.dur/1000,1e-10,'completion');
     a.deepEqual(result.constant,[{first:4800,offset:0,stops:[F(s.dur)]}]);
     for(const [i,note] of expected.entries()){
      const e=obs[i];
      a.deepEqual([e.wave,e.first,e.last],['sine',note.first,note.last]);
      about(e.hz,note.hz,4e-5,id+' '+c+' '+scope);
      a.equal(e.stops.length,1);
      if(e.frequencies.length){
       a.equal(e.frequencies.length,1);about(e.frequencies[0][0],note.hz,1e-8,'calculated MIDI frequency');
       a.equal(e.frequencies[0][1],note.first);
      }
     }
    }
   }
   for(const w of r.probes) for(const [i,x] of w.per.entries()){
    const label=JSON.stringify({id,c:w.card,from:w.from,to:w.to,i,midi:w.pitch[i]});
    if(w.pitch[i]===null)a.ok(x.max<1e-7,label);
    else about(x.amp,i===0?.11:.08,.001,label);
   }
   const cut=r.cut;
   a.ok(Math.abs(cut.nativeCut-24576)<=128&&cut.beforeCut>.07&&cut.afterCut<1e-6,JSON.stringify(cut));
   a.deepEqual(cut.reasons,['stop']);
  }
  console.log(JSON.stringify({engine,version:b.version(),rate:48000,originalCards:8,nativeSoloMixPlans:24,
   independentlySignedPitchesAndClocks:true,isolatedAnalyticWindows:13,exactAdditivity:true,
   timingFoilsAndValidAlternatives:true,nativeSilenceAfterStop:true,realVoicesOrRepertoireSuitability:false,physical:false,data}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});