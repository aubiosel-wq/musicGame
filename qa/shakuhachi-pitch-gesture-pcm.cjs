'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49122),base='http://127.0.0.1:'+port;
const signed={
 guide:{tick:220,base:293.6647679174,expected:-90,wrong:-74.435,gate:[1,10],seam:5,knots:[2,4,6,8],late:[2,5,6,8],
  blocks:[[265,370],[950,1020],[2040,2120]],ref:[[0,1],[4,5],[6,7],[10,11]],refMidi:50},
 transfer:{tick:270,base:440,expected:70,wrong:53.549,gate:[2,11],seam:7,knots:[3,6,8,10],late:[3,6,7,10],
  blocks:[[580,720],[2044,2116],[2765,2870]],ref:[[0,1],[6,7],[8,9],[11,12]],refMidi:57},
};
(async()=>{
 const s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage();await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());await p.goto(base);
  const receipt=await p.evaluate(async signed=>{
   const {emptyDraft,update,auditionPlan,grade}=await import('/src/shakuhachi-pitch-gesture-model.js');
   const {renderShakuhachiPitchGesture}=await import('/src/shakuhachi-pitch-gesture-audio.js');
   const rate=48000,origin=.100,keys=['depart','reach','leave','home'];
   const frame=ms=>Math.round(ms*48+origin*rate);
   function draft(id,knots,gesture,breath){
    let d=update(id,emptyDraft(id),{type:'gesture',value:gesture});
    d=update(id,d,{type:'breath',value:breath});
    for(const [i,key] of keys.entries())d=update(id,d,{type:'knot',key,value:knots[i]});
    return d;
   }
   async function render(id,d,scope){
    const plan=auditionPlan(id,d,scope),ctx=new OfflineAudioContext(1,frame(plan.durationMs+120),rate);
    const actual=[],make=ctx.createOscillator.bind(ctx);
    ctx.createOscillator=()=>{
     const osc=make(),on=osc.start.bind(osc),off=osc.stop.bind(osc),start=osc.frequency.setValueAtTime.bind(osc.frequency),
       ramp=osc.frequency.exponentialRampToValueAtTime.bind(osc.frequency),record={shape:null,start:null,end:null,pitch:[]};
     osc.frequency.setValueAtTime=(hz,time)=>{record.pitch.push(['set',hz,Math.round(time*rate)]);return start(hz,time);};
     osc.frequency.exponentialRampToValueAtTime=(hz,time)=>{record.pitch.push(['ramp',hz,Math.round(time*rate)]);return ramp(hz,time);};
     osc.start=t=>{on(t);record.shape=osc.type;record.start=Math.round(t*rate);};
     osc.stop=t=>{off(t);record.end=Math.round(t*rate);};
     actual.push(record);return osc;
    };
    renderShakuhachiPitchGesture(ctx,plan,origin);
    const out=await ctx.startRendering(),x=new Float32Array(out.length);out.copyFromChannel(x,0);
    return {x,actual,rate:out.sampleRate};
   }
   function getHz(x,[start,end]){
    const points=[];
    for(let i=frame(start);i<frame(end)-1;i++){
     if(x[i]<=0&&x[i+1]>0)points.push(i-x[i]/(x[i+1]-x[i]));
    }
    if(points.length<5)throw Error('Missing clean crossings at '+start+'-'+end);
    return (points.length-1)*rate/(points.at(-1)-points[0]);
   }
   function rms(x,start,end){
    let total=0; for(let i=frame(start);i<frame(end);i++)total+=x[i]**2;
    return Math.sqrt(total/(frame(end)-frame(start)));
   }
   function peak(x,first,last){
    let max=0;for(let i=first;i<last;i++)max=Math.max(max,Math.abs(x[i]));return max;
   }
   function phase(x,mid,hz,lo,hi){
    let c=0,s=0;
    const f=frame(mid),a=frame(mid+lo),b=frame(mid+hi);
    for(let j=a;j<b;j++){
     const win=(1-Math.cos(2*Math.PI*(j-a)/(b-a-1)))*.5;
     const theta=2*Math.PI*hz*(j-f)/rate;
     c+=x[j]*Math.cos(theta)*win;s+=x[j]*Math.sin(theta)*win;
    }
    return Math.atan2(c,s);
   }
   const wrap=x=>Math.abs(Math.atan2(Math.sin(x),Math.cos(x)));
   const res=(x,y)=>x.reduce((m,v,j)=>Math.max(m,Math.abs(v-y[j])),0);
   const result={};
   for(const [id,z] of Object.entries(signed)){
    const gesture=id==='guide'?'meri':'kari';
    const d=draft(id,z.knots,gesture,'continuous'),split=draft(id,z.knots,gesture,'reattack'),foil=draft(id,z.late,gesture,'continuous');
    const inverse=draft(id,z.knots,id==='guide'?'kari':'meri','continuous');
    const correct=await render(id,d,'tube'),cut=await render(id,split,'tube'),late=await render(id,foil,'tube');
    const opposite=await render(id,inverse,'tube');
    const ref=await render(id,d,'reference'),refAfter=await render(id,split,'reference'),flat=await render(id,foil,'neutral'),empty=await render(id,emptyDraft(id),'tube');
    const hz=z.base*2**(z.expected/1200), seam=z.seam*z.tick;
    const toCents=x=>z.blocks.map(block=>1200*Math.log2(getHz(x,block)/z.base));
    const angle=x=>wrap(phase(x,seam,hz,20,55)-phase(x,seam,hz,-55,-20));
    const atSeam=x=>[rms(x,seam-5,seam-1),rms(x,seam+1,seam+5)];
    result[id]={rate:correct.rate,grade:[grade(id,d).passed,grade(id,split).passed,grade(id,foil).passed],
     planChecks:[grade(id,split).timing,grade(id,split).breath,grade(id,foil).direction,grade(id,foil).timing,grade(id,inverse).direction,grade(id,inverse).timing],
     cents:toCents(correct.x),late:toCents(late.x),opposite:toCents(opposite.x),phase:[angle(correct.x),angle(cut.x)],seamRms:[atSeam(correct.x),atSeam(cut.x)],
     held:correct.actual,split:cut.actual,reference:ref.actual,flat:flat.actual,
     sameReference:res(ref.x,refAfter.x),silence:[peak(empty.x,0,empty.x.length),
      peak(correct.x,0,frame(z.gate[0]*z.tick)),peak(correct.x,frame(z.gate[1]*z.tick),correct.x.length)]};
   }
   return result;
  },signed);
  const frame=ms=>Math.round(ms*48+4800);
  for(const [id,z] of Object.entries(signed)){
   const r=receipt[id],h0=frame(z.gate[0]*z.tick),h1=frame(z.gate[1]*z.tick),cut=frame(z.seam*z.tick);
   a.equal(r.rate,48000);a.deepEqual(r.grade,[true,false,false]);a.deepEqual(r.planChecks,[true,false,true,false,false,true]);a.deepEqual(r.silence,[0,0,0]);
   for(const row of [r.cents,r.late,r.opposite])a.ok(Math.abs(row[0])<1.5&&Math.abs(row[2])<1.5,JSON.stringify(row));
   a.ok(Math.abs(r.cents[1]-z.expected)<1.5&&Math.abs(r.late[1]-z.wrong)<1.8&&Math.abs(r.cents[1]-r.late[1])>9,JSON.stringify(r));
   a.ok(Math.abs(r.opposite[1]-(id==='guide'?70:-90))<1.5,JSON.stringify(r.opposite));
   a.ok(r.phase[0]<.15&&r.phase[1]>.55,JSON.stringify(r.phase));
   a.ok(Math.min(...r.seamRms[0])>.035&&Math.max(...r.seamRms[1])<.022,JSON.stringify(r.seamRms));
   a.deepEqual(r.held.map(n=>[n.shape,n.start,n.end]),[['triangle',h0,h1]]);
   a.deepEqual(r.split.map(n=>[n.shape,n.start,n.end]),[['triangle',h0,cut],['triangle',cut,h1]]);
   a.ok(Math.abs(r.split[0].pitch.at(-1)[1]-r.split[1].pitch[0][1])<1e-9);
   a.deepEqual(r.reference.map(n=>[n.shape,n.start,n.end]),z.ref.map(([on,off])=>['sine',frame(on*z.tick),frame(off*z.tick)]));
   a.ok(r.reference.every(n=>n.pitch.every(([,f])=>Math.abs(f-440*2**((z.refMidi-69)/12))<1e-7)));
   a.ok(r.sameReference<2**-21);
   const flatTube=r.flat.filter(n=>n.shape==='triangle');a.equal(flatTube.length,1);
   a.deepEqual([flatTube[0].start,flatTube[0].end],[h0,h1]);
   a.deepEqual(r.flat.filter(n=>n.shape==='sine'),r.reference);
   a.ok(flatTube[0].pitch.every(([,hz])=>Math.abs(hz-z.base)<1e-7));
  }
  console.log(JSON.stringify({engine,rate:48000,physical:false,sameEndpointsWrongWindow:true,...receipt}));
 }finally{if(b)await b.close();s.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
