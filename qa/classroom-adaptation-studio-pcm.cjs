// Original synthesis only; exact role timing from the actual game scheduler at 48 kHz.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5754),origin='http://127.0.0.1:'+port;
const tree=process.env.QA_TREE||path.resolve(__dirname,'..');
const spec={
 guide:{tickMs:150,ticks:16,tail:2560,ref:[0,3,6,10,12],pass:[6,9,13],foil:[6,10,13],hz:[480,600,720],source:'son',wrong:'racenica'},
 transfer:{tickMs:220,ticks:7,tail:1700,ref:[0,2,4],pass:[0,2,4],foil:[0,3,5],hz:[400,520,640],source:'racenica',wrong:'son'},
};
(async()=>{
 const child=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(([code])=>{throw Error('Server stopped '+code);})]);
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const p=await b.newPage(),outside=[],errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'
   ?r.continue():(outside.push(r.request().url()),r.abort()));
  A.equal((await p.goto(origin+'/classroom-adaptation-studio.html')).status(),200);
  const data=await p.evaluate(async spec=>{
   const M=await import('/src/classroom-adaptation-studio-model.js');
   const {scheduleClassroomAdaptation}=await import('/src/classroom-adaptation-studio-audio.js');
   const rate=48000,originMs=100,slots=['first','second','third'];
   const assert=(ok,message,meta)=>{if(!ok)throw Error(message+' '+JSON.stringify(meta));};
   const same=(l,r,what)=>assert(JSON.stringify(l)===JSON.stringify(r),what,{actual:l,expected:r});
   const mk=(id,values,source,scope)=>{
    let d=M.emptyDraft(id);values.forEach((v,i)=>{if(v!=null)d=M.update(id,d,{type:'place',slot:slots[i],value:v});});
    d=M.update(id,d,{type:'source',value:source});return M.update(id,d,{type:'scope',value:scope});
   };
   const at=(ms)=>Math.round((originMs+ms)*rate/1000);
   const render=async plan=>{
    const ac=new OfflineAudioContext(1,at(plan.durationMs+80),rate);
    const h=scheduleClassroomAdaptation(ac,plan,{start:originMs/1000});
    assert(h&&Math.abs(h.end-h.start-plan.durationMs/1000)<1e-9,'handle on common signed clock',h);
    const out=await ac.startRendering();
    same([out.numberOfChannels,out.sampleRate],[1,rate],'native render format');
    return out.getChannelData(0);
   };
   const peak=(f,lo,hi)=>{
    let m=0;for(let i=at(lo);i<at(hi);i++)m=Math.max(m,Math.abs(f[i]));return m;
   };
   const amplitude=(f,lo,hi,hz)=>{
    // Fit sine and cosine basis jointly to avoid unknown oscillator phase and noninteger windows.
    let ss=0,cc=0,sc=0,ys=0,yc=0;
    for(let i=at(lo);i<at(hi);i++){
     const x=2*Math.PI*hz*i/rate,s=Math.sin(x),c=Math.cos(x);
     ss+=s*s;cc+=c*c;sc+=s*c;ys+=f[i]*s;yc+=f[i]*c;
    }
    const det=ss*cc-sc*sc;
    return Math.hypot((cc*ys-sc*yc)/det,(ss*yc-sc*ys)/det);
   };
   const checkTicks=(f,s,times,hz,gain)=>{
    let active=0,silent=0,maxError=0;
    for(let t=0;t<s.ticks;t++){
     const tickStart=80+t*s.tickMs,i=times.indexOf(t);
     if(i<0){const p=peak(f,tickStart+10,tickStart+41);assert(p<2e-7,'no added/rescheduled sound',{t,p});++silent;}
     else{
      const aa=amplitude(f,tickStart+10,tickStart+40,hz[i]);
      const err=Math.abs(aa-gain);
      assert(err<0.0008,'signed native carrier and matched gain',{t,got:aa,hz:hz[i],expected:gain});
      maxError=Math.max(maxError,err);++active;
     }
    }
    for(const [l,h] of [[-20,76],[s.tail-10,s.tail+30]])assert(peak(f,l,h)<2e-7,'no premature/late support',{l,h});
    return {active,silent,maxError};
   };
   const almostSame=(x,y,z=null)=>{
    let worst=0;for(let i=0;i<x.length;i++)worst=Math.max(worst,Math.abs(x[i]-y[i]-(z?.[i]??0)));
    assert(worst<1e-5,'full real sample subtraction',worst);return worst;
   };
   const events=(s,times,role)=>{
    const isRef=role==='reference',f=isRef?times.map(()=>300):s.hz;
    return times.map((tick,i)=>{
     const start=80+tick*s.tickMs;
     return [role,tick,start,start+(isRef?60:92),f[i],isRef ? .075 : .105,8,18,'sine'];
    });
   };
   const sig=plan=>plan.events.map(e=>[e.role,e.tick,e.atMs,e.endMs,e.hz,e.gain,e.attackMs,e.releaseMs,e.wave]);
   const result={};
   for(const [id,s] of Object.entries(spec)){
    const truth=mk(id,s.pass,s.source,'original'),foil=mk(id,s.foil,s.source,'original'),
     falseLabel=mk(id,s.pass,s.wrong,'authentic'),partial=mk(id,[s.pass[0],null,null],s.source,'original');
    const plan=(d,v)=>M.auditionPlan(id,d,v);
    same(plan(null,'classroom'),null,'no classroom tones from empty inputs');
    same(plan(null,'mix').events,plan(truth,'reference').events,'empty mix only reference');
    same(sig(plan(partial,'classroom')),events(s,s.pass,'classroom').slice(0,1),'partial draft no invented tone');
    same(plan(truth,'mix'),plan(falseLabel,'mix'),'disclosures do not enter audible scheduler');
    same(plan(truth,'reference'),plan(foil,'reference'),'reference cannot inherit wrong alignment');
    const rr=plan(truth,'reference'),cc=plan(truth,'classroom'),ff=plan(foil,'classroom'),
     mm=plan(truth,'mix'),mf=plan(foil,'mix');
    for(const v of [rr,cc,ff,mm,mf])same(v.durationMs,s.tail,'unchanged master clock');
    same(sig(rr),events(s,s.ref,'reference'),'signed reference events');
    same(sig(cc),events(s,s.pass,'classroom'),'signed accepted classroom events');
    same(sig(ff),events(s,s.foil,'classroom'),'signed foil classroom events with same counts and voices');
    const [reference,classroom,wrong,mix,mixWrong,labelWrong]=await Promise.all(
     [rr,cc,ff,mm,mf,plan(falseLabel,'mix')].map(render));
    const r=checkTicks(reference,s,s.ref,s.ref.map(()=>300),.075),
     c=checkTicks(classroom,s,s.pass,s.hz,.105),f=checkTicks(wrong,s,s.foil,s.hz,.105);
    const residual=[almostSame(mix,reference,classroom),almostSame(mixWrong,reference,wrong),almostSame(mix,labelWrong)];
    result[id]={ticks:s.ticks,ref:s.ref,pass:s.pass,foil:s.foil,events:[r,c,f],residual};
   }
   return result;
  },spec);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),nativeSampleRate:48000,originalSynthesizedOnly:true,data}));
 }finally{await b?.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
