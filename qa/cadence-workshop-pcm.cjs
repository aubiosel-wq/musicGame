'use strict';
// Signed original musical facts, independent of the model schedule and rubric.
// Render both complete source pairs and cue-aligned excerpts in native browsers.
const F=require('node:fs/promises'),P=require('node:path'),A=require('node:assert/strict');
const {createServer}=require('node:http'),{once}=require('node:events'),{createHash}=require('node:crypto'),PW=require('playwright');
const tree=P.resolve(process.env.QA_TREE||P.join(__dirname,'..')),browserName=process.env.QA_BROWSER||'chromium';
const filenames=['cadence-workshop-model.js','cadence-workshop-audio.js'];
const raw={
 guide:{ms:240,ticks:32,expected:16,holdProbe:28,actual:{a:16,b:24},
  bass:[[0,4,48],[4,8,52],[8,12,53],[12,16,55],[16,20,57],[20,22,53],[22,24,55],[24,32,48]],
  sop:[[0,2,67],[2,4,69],[4,6,67],[6,8,64],[8,10,69],[10,12,72],[12,14,74],[14,16,71]],
  tails:{a:[[16,19,72],[20,21,69],[21,22,72],[22,23,74],[23,24,71],[24,28,72],[29,30,67],[30,32,72]],
         b:[[16,17,76],[17,18,72],[18,20,69],[20,22,72],[22,23,74],[23,24,71],[24,29,72],[30,32,72]]},
  inner:[[55,64],[55,60],[57,60],[62,65],[60,64],[57,60],[62,65],[55,64]]},
 transfer:{ms:310,ticks:24,expected:12,holdProbe:22,actual:{a:18,b:12},
  bass:[[0,3,51],[3,6,55],[6,9,56],[9,12,58],[12,15,51],[15,16,44],[16,18,46],[18,24,51]],
  sop:[[0,2,70],[2,3,72],[3,5,70],[5,6,67],[6,8,72],[8,9,75],[9,10,77],[10,12,74]],
  tails:{a:[[12,13,82],[13,14,79],[14,15,75],[15,16,72],[16,17,77],[17,18,74],[18,21,75],[22,24,75]],
         b:[[12,14,75],[15,16,72],[16,17,77],[17,18,74],[18,21,75],[21,22,70],[22,23,67],[23,24,75]]},
  inner:[[58,67],[58,63],[60,63],[62,65],[55,63],[48,63],[53,62],[55,58]]}
};
(async()=>{
 A.ok(['chromium','webkit'].includes(browserName),browserName);
 const data=new Map(await Promise.all(filenames.map(async f=>[f,await F.readFile(P.join(tree,'src',f))])));
 const server=createServer((q,r)=>{
  if(q.method!=='GET')return r.writeHead(405).end();
  if(q.url==='/')return r.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Signed independent cadence software audio</title>');
  const f=data.get(q.url.slice(1));
  return f?r.writeHead(200,{'content-type':'text/javascript'}).end(f):r.writeHead(404).end();
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');const url='http://127.0.0.1:'+server.address().port+'/';
 let browser;
 try{
  const e=process.env.BROWSER_EXECUTABLE;
  browser=await PW[browserName].launch({...(e?{executablePath:e}:{}),...(browserName==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
  const p=await browser.newPage(),bad=[],requests=[];
  p.on('request',r=>requests.push([r.method(),r.url()]));p.on('pageerror',e=>bad.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith(url)?r.continue():(bad.push('Cross-origin '+r.request().url()),r.abort()));
  await p.goto(url);
  const result=await p.evaluate(async raw=>{
   const M=await import('/cadence-workshop-model.js'),{renderCadence,cadenceAudio}=await import('/cadence-workshop-audio.js');
   const sr=48000,F=48,eps=1.55e-7,bus=.82;
   const roles={bass:{gain:.092,pan:-.18,h:[.84,.12,.04]},soprano:{gain:.105,pan:.18,h:[.78,.16,.06]},inner:{gain:.040,pan:0,h:[.80,.16,.04]}};
   const order=['bass','soprano','inner'],hz=m=>440*2**((m-69)/12),frame=ms=>Math.round(ms*F);
   function ok(v,t,d){if(!v)throw Error(t+' '+JSON.stringify(d));}
   function near(x,y,d,t){ok(Number.isFinite(x)&&Math.abs(x-y)<=d,t,[x,y,d]);}
   function same(a,b,t){ok(JSON.stringify(a)===JSON.stringify(b),t,[a,b]);}
   const shapes=(a,take)=>a.map(r=>[...r]);
   function signed(id,f,take,part,startTick,clipEnd){
    const b=shapes(f.bass,take),n=shapes(f.inner,take);
    if(id==='transfer'&&take==='b'){b[4][2]=48;n[4][0]=56;}
    const s=[...f.sop,...f.tails[take]],all=[];
    for(const [role,prefix,score] of [['bass','b',b],['soprano','s',s],['inner','i',b.flatMap(([x,y],i)=>n[i].map(m=>[x,y,m]))]]){
     for(const [i,[at,endTick,midi]] of score.entries()){
      if(part!=='all'&&part!==role)continue;
      const a=Math.max(at,startTick),z=Math.min(endTick,clipEnd);if(a>=z)continue;
      const startMs=(a-startTick)*f.ms,endMs=(z-startTick)*f.ms;
      all.push({id:prefix+i,i,role,midi,at,endTick,scoreStartMs:at*f.ms,scoreEndMs:endTick*f.ms,startMs,endMs,
       start:startMs/1000,end:endMs/1000,gain:roles[role].gain});
     }
    }
    return all.sort((a,b)=>a.startMs-b.startMs||order.indexOf(a.role)-order.indexOf(b.role)||a.at-b.at||a.i-b.i);
   }
   function peak(x,minus=[],a=0,b=x[0].length){
    let n=0;for(let ch=0;ch<x.length;ch++)for(let i=a;i<b;i++){
     let y=x[ch][i];for(const o of minus)y-=o[ch][i];n=Math.max(n,Math.abs(y));
    }return n;
   }
   function dft(s,a,b,f){
    let re=0,im=0,z=0;for(let i=a;i<b;i++){const n=i-a,w=.5-.5*Math.cos(2*Math.PI*n/(b-a-1)),x=2*Math.PI*f*n/sr;
     re+=w*s[i]*Math.cos(x);im+=w*s[i]*Math.sin(x);z+=w;}
    return 2*Math.hypot(re,im)/z;
   }
   function rms(s,a,b){let n=0;for(let i=a;i<b;i++)n+=s[i]**2;return Math.sqrt(n/(b-a));}
   function spectrum(x,row,win=[row.startMs+36,row.endMs-43]){
    const r=roles[row.role],a=frame(win[0]),b=frame(win[1]), measured=r.h.map((_,i)=>dft(x[0],a,b,hz(row.midi)*(i+1)));
    for(const [i,amp] of measured.entries())near(amp,r.h[i]*r.gain*bus*Math.cos((1+r.pan)*Math.PI/4),.00045,'measured actual partial gain/timbre '+row.id);
    return measured;
   }
   async function render(id,f,take,part,startTick=0,clipEnd=f.ticks){
    const plan=M.auditionPlan(id,{take,part,startTick,endTick:clipEnd}),dur=(clipEnd-startTick)*f.ms;
    const want=signed(id,f,take,part,startTick,clipEnd),tag=[id,take,part,startTick,clipEnd].join('/');
    same([plan.caseId,plan.take,plan.part,plan.startTick,plan.endTick,plan.originMs,plan.durationMs,plan.seconds],
     [id,take,part,startTick,clipEnd,startTick*f.ms,dur,dur/1000],tag+' signed original and local clock metadata');
    const event=e=>[e.id,e.role,e.midi,e.at,e.endTick,e.scoreStartMs,e.scoreEndMs,e.startMs,e.endMs,e.start,e.end,e.gain];
    same(plan.events.map(event),want.map(event),tag+' all independently signed note provenance/gates, no quantization');
    const frames=frame(dur),ctx=new OfflineAudioContext(2,frames+96,sr),native=[],pans=[];
    const oscillator=ctx.createOscillator.bind(ctx),panner=ctx.createStereoPanner.bind(ctx);
    ctx.createStereoPanner=()=>{const x=panner();pans.push(x);return x;};
    ctx.createOscillator=()=>{
     const x=oscillator(),set=x.frequency.setValueAtTime.bind(x.frequency),start=x.start.bind(x),stop=x.stop.bind(x),o={};
     native.push(o);
     x.frequency.setValueAtTime=(v,t)=>{o.freq=v;o.freqAt=t;return set(v,t);};
     x.start=t=>{o.on=t;return start(t);};x.stop=t=>{o.off=t;return stop(t);};return x;
    };
    const graph=renderCadence(ctx,plan,0),audio=await ctx.startRendering();graph.release();
    same([audio.sampleRate,audio.numberOfChannels,audio.length,native.length],[sr,2,frames+96,want.length*3],tag+' native requested format/oscillators');
    const selected=[...new Set(want.map(x=>x.role))];
    same(pans.length,selected.length,tag+' physical selected panners');
    for(const [i,r] of selected.entries())near(pans[i].pan.value,roles[r].pan,1e-7,tag+' panning follows role not inference');
    for(const [i,x] of want.entries()){
     near(plan.events[i].hz,hz(x.midi),1e-9,tag+' signed MIDI frequency');
     for(let h=1;h<=3;h++){
      const o=native[i*3+h-1];
      near(o.freq,h*hz(x.midi),1e-8,tag+' actual native partial pitch');
      near(o.freqAt,x.start,1e-9,tag+' actual native pitch time');
      near(o.on,x.start,1e-9,tag+' actual native pitch gate begins');
      near(o.off,x.end+.001,1e-9,tag+' native guard not a new note');
     }
    }
    const x=[audio.getChannelData(0),audio.getChannelData(1)];let cursor=0;
    for(const e of want){
     const on=frame(e.startMs),end=frame(e.endMs);
     if(on>cursor)near(peak(x,[],cursor,on),0,0,tag+' exact natural score gaps');
     cursor=Math.max(cursor,end);
    }
    near(peak(x,[],cursor),0,0,tag+' exact trailing zero and no graph guard tail');
    if(part!=='all'){
     const ratio=Math.tan((1+roles[part].pan)*Math.PI/4);let skew=0;
     for(let j=0;j<x[0].length;j++)skew=Math.max(skew,Math.abs(x[1][j]-ratio*x[0][j]));
     near(skew,0,eps,tag+' native PCM stereo gain ratio');
    }
    return {x,want,native,plan,frames};
   }
   const assessment=[];
   for(const [id,f] of Object.entries(raw)){
    const startClip=id==='guide'?27:21,endClip=id==='guide'?30:23;
    const takes={};
    for(const take of ['a','b']){
     const all=await render(id,f,take,'all'),b=await render(id,f,take,'bass'),s=await render(id,f,take,'soprano');
     const hold=b.want.find(e=>e.id==='b7'),h=f.holdProbe*f.ms;
     same([hold.at,hold.endTick],[id==='guide'?24:18,f.ticks],'signed bass sustain unchanged across soprano activity and interior metric boundary');
     ok(hold.at<f.holdProbe&&f.holdProbe<hold.endTick,'probe is strictly inside one signed hold',hold);
     const probe=spectrum(b.x,hold,[h-88,h+88]),sustain=rms(b.x[0],frame(h-9),frame(h+9));
     ok(sustain>.024,'native held bass actually remains audible across interior beat',sustain);
     same(b.native.filter(n=>Math.abs(n.on-h/1000)<1e-9).length,0,'no second native bass attack at interior beat');
     const b4=b.want.find(e=>e.id==='b4'),s8=s.want.find(e=>e.id==='s8');
     same([b4.at,s8.at,b4.startMs,s8.startMs],[f.expected,f.expected,f.expected*f.ms,f.expected*f.ms],'independent simultaneous written outer voices at candidate cadence');
     const boundaryPitch={bass:b4.midi,soprano:s8.midi,bassAmplitudes:spectrum(b.x,b4),sopranoAmplitudes:spectrum(s.x,s8)};
     const clips=[];
     for(const kind of ['expected','actual']){
      const x=kind==='expected'?f.expected:f.actual[take],lo=x-1,hi=x+2;
      const clip=await render(id,f,take,'all',lo,hi);
      const overlaps=clip.want.filter(e=>e.at<lo);
      ok(overlaps.length>=2,'a real mid-note excerpt does not move original identites',{kind,lo,overlaps});
      for(const e of overlaps){same(e.startMs,0,'crossing note starts at new clip origin only');ok(e.scoreStartMs<clip.plan.originMs,'absolute score provenance remains first attack',e);}
      const m=clip.want.find(e=>e.role==='bass'&&e.at===x),sop=clip.want.find(e=>e.role==='soprano'&&e.at===x);
      if(m&&sop)same([m.startMs,sop.startMs],[f.ms,f.ms],'same simultaneous authored scene timestamp across rebased fragment');
      clips.push({kind,originMs:clip.plan.originMs,durationMs:clip.plan.durationMs,notes:clip.want.length,crossingIds:overlaps.map(e=>e.id)});
     }
     const hc=await render(id,f,take,'bass',startClip,endClip),only=hc.want.find(e=>e.id==='b7');
     same([hc.want.length,only.at,only.endTick,only.startMs,only.endMs],[1,hold.at,hold.endTick,0,(endClip-startClip)*f.ms],'isolated mid-hold clip retains original full note identity and bounded local gate');
     const clipAmp=spectrum(hc.x,only);
     near(Math.max(...clipAmp.map((v,i)=>Math.abs(v-probe[i]))),0,.00045,'clip and full held note retain spectrum; no phase equality promised');
     if(id==='guide'&&take==='b'){
      const repeated=s.want.filter(r=>r.midi===72&&r.at>=24);
      same(repeated.map(n=>[n.at,n.endTick]),[[24,29],[30,32]],'same named soprano notes with authored rest are separate attacks');
      same(s.native.filter(n=>Math.abs(n.on-30*f.ms/1000)<1e-9).length,3,'same pitch truly attacks after written rest');
      near(peak(s.x,[],frame(29*f.ms),frame(30*f.ms)),0,0,'same pitch rest is actually silent');
     }
     takes[take]={all,b,s,hold:sustain,probe,boundaryPitch,clips,holdClip:{startClip,endClip,pitch:only.midi,amplitudes:clipAmp}};
    }
    let stableBass=null,independentTop=null,expectedBassDifference=null;
    if(id==='guide'){
     stableBass=peak(takes.a.b.x,[takes.b.b.x]);near(stableBass,0,eps,'C-major alternatives have the identical measured bass');
     const [a,b]=['a','b'].map(k=>takes[k]);let n=0;
     for(let ch=0;ch<2;ch++)for(let j=0;j<a.all.x[ch].length;j++)
      n=Math.max(n,Math.abs((a.all.x[ch][j]-b.all.x[ch][j])-(a.s.x[ch][j]-b.s.x[ch][j])));
     near(n,0,eps,'guide variants change only real soprano, not hidden inner or bass chord bracket');
     independentTop=peak(a.s.x,[b.s.x],frame(f.expected*f.ms));ok(independentTop>.045,'same lower source but actual phrase comparison differs',independentTop);
    }else{
     const x=frame(f.expected*f.ms),end=frame(15*f.ms);
     expectedBassDifference=peak(takes.a.b.x,[takes.b.b.x],x,end);
     ok(expectedBassDifference>.04,'E-flat transfer alternatives change actual bass at same expected onset',expectedBassDifference);
     near(Math.max(peak(takes.a.b.x,[takes.b.b.x],0,x),peak(takes.a.b.x,[takes.b.b.x],end)),0,eps,'independent other bass gates unmodified');
    }
    assessment.push({id,expected:f.expected,actual:f.actual,stableBass,independentTop,expectedBassDifference,
     takes:Object.fromEntries(Object.entries(takes).map(([k,v])=>[k,{totalNotes:v.all.want.length,frames:v.all.frames,heldBassRms:v.hold,
      heldBassHarmonics:v.probe,boundaryPitch:v.boundaryPitch,clips:v.clips,holdClip:v.holdClip}]))});
   }
   // Synthetic AudioContext clock test separate from actual native PCM runs and
   // from controller browser gates. Fire the real runtime's timer manually so
   // the completed callback is forced to prove that native currentTime reached
   // origin+plan.seconds, rather than assuming a wall-clock timeout suffices.
   async function clockProof(){
    const origSet=window.setTimeout,origClear=window.clearTimeout,pending=new Map();
    let id=0;
    window.setTimeout=(fn,d)=>{const k=++id;pending.set(k,{fn,d});return k;};
    window.clearTimeout=n=>pending.delete(n);
    const ctx={currentTime:1,state:'running',destination:{},listeners:{},starts:[],cancels:0,
     addEventListener(k,h){this.listeners[k]=h;},createGain(){const gain={value:0,setValueAtTime(){},linearRampToValueAtTime(){}};
      return{gain,connect(x){return x;},disconnect(){}};},
     createStereoPanner(){const pan={value:0};return {pan,connect(x){return x;},disconnect(){}};},
     createOscillator(){return{frequency:{setValueAtTime(){}},connect(x){return x;},disconnect(){},
       addEventListener(){},start:t=>this.starts.push(t),stop:(...t)=>{if(!t.length)this.cancels++;}};}
    };
    const plan={seconds:.250,events:[{id:'b',role:'bass',midi:48,hz:hz(48),start:0,end:.22,gain:.092}]};
    const runtime=cadenceAudio(()=>ctx),seen=[];
    const drain=()=>{const [k,v]=pending.entries().next().value||[];ok(v,'expected runtime timer');pending.delete(k);v.fn();return v.fn;};
    try{
     ok(await runtime.play(plan,v=>seen.push(['first',v.completed])),'clock playback starts');
     const end=ctx.starts[0]+plan.seconds;
     ctx.currentTime=end-0.00001;const old=drain();same(seen,[],'clock 10 microseconds early does not certify full playback');
     ok(pending.size===1,'early check re-arms exactly one timer',pending.size);
     ctx.currentTime=end;drain();same(seen,[['first',true]],'exact source transport end completes once');old();
     same(seen,[['first',true]],'stale timer cannot duplicate completion');
     ok(await runtime.play(plan,v=>seen.push(['suspend',v.completed])),'suspend probe starts another clock');
     ctx.state='suspended';ctx.listeners.statechange();same(seen,[['first',true],['suspend',false]],'mid-transport suspend remains unqualified');
     same(pending.size,0,'suspension clears timer');
     ctx.state='running';ok(await runtime.play(plan,v=>seen.push(['stopped',v.completed])),'stop probe starts');
     const stale=[...pending.values()][0].fn;
     runtime.stop();stale();same(seen,[['first',true],['suspend',false]],'explicit stop and stale callback never award completion');
     ok(ctx.cancels>=6,'suspend and stop terms physically request node cancellation',ctx.cancels);
     let deferred;
     ctx.state='suspended';ctx.resume=()=>new Promise(r=>{deferred=r;});
     const blocked=runtime.play(plan,v=>seen.push(['late',v.completed]));runtime.stop();ctx.state='running';deferred();
     same(await blocked,false,'late async resume after stop cannot create sources or award');
     same(ctx.starts.length,9,'superseded asynchronous resume did not schedule another note');
     same(seen,[['first',true],['suspend',false]],'late asynchronous resume callback absent');
     return {requiresAudioClockAtExactEnd:true,interruptedNeverTrue:true,staleCallbacksIgnored:true,physicalCancellationCalls:ctx.cancels};
    }finally{window.setTimeout=origSet;window.clearTimeout=origClear;}
   }
   return {sampleRate:sr,assessment,clock:await clockProof()};
  },raw);
  A.deepEqual(bad,[]);A.deepEqual(requests.map(([m,u])=>[m,u.slice(url.length)]).sort(),['',...filenames].map(f=>['GET',f]).sort());
  console.log(JSON.stringify({engine:browserName,version:browser.version(),sources:Object.fromEntries([...data].map(([n,b])=>[n,createHash('sha256').update(b).digest('hex')])),
   scope:'Independent native 48k stereo/score checks, synthetic audio clock path separately marked; no human hearing or physical playback claims.',result},null,2));
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
