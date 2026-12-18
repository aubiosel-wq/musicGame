'use strict';
// Independent signed route/score matrix and actual in-memory 48 kHz browser stereo. No recordings or output files.
// Requires existing Playwright; QA_TREE=source/built root, QA_BROWSER=chromium|webkit, BROWSER_EXECUTABLE optional.
const PW=require('playwright'),fs=require('node:fs/promises'),path=require('node:path'),{createServer}=require('node:http');
const {once}=require('node:events'),{createHash}=require('node:crypto'),assert=require('node:assert/strict');
const engine=process.env.QA_BROWSER||'chromium',root=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
const src=path.basename(root)==='src'?root:path.join(root,'src'), names=['score-roadmap-promenade-model.js','score-roadmap-promenade-audio.js'];
// Extracted only from the signed original composer worksheet (SHA-256 3238935cb1d4d48228359118e9d1756dba22c0325315518168af7ea509f3e6bb).
// Routes and phase witnesses are private test expectations, not a model-derived solution. Score rows [bar,upper,lower].
const signed={"guide":{"meter":"2/4","bpm":75,"tickMs":400,"barTicks":4,"score":[[1,[[0,2,60],[2,2,64]],[[0,4,48]]],[2,[[0,1,67],[1,1,69],[2,2,67]],[[0,4,48]]],[3,[[0,2,64],[2,2,62]],[[0,2,43],[2,2,50]]],[4,[[0,1,59],[1,1,62],[2,2,67]],[[0,4,43]]],[5,[[0,1,60],[1,1,64],[2,2,72]],[[0,4,48]]],[6,[[0,1,64],[1,1,65],[2,2,67]],[[0,4,45]]],[7,[[0,2,62],[2,1,64],[3,1,null]],[[0,4,43]]],[8,[[0,1,62],[1,1,59],[2,2,67]],[[0,2,43],[2,2,47]]],[9,[[0,1,64],[1,1,62],[2,2,60]],[[0,4,48]]]],"good":[1,2,3,4,2,3,5,6,7,8,6,7,9,"end"],"rests":[{"bar":7,"occurrence":1,"voice":"upper","startTick":35,"endTick":36,"otherVoiceMidi":43},{"bar":7,"occurrence":2,"voice":"upper","startTick":47,"endTick":48,"otherVoiceMidi":43}],"phases":[[12,3,4,"first-ending","outbound"],[16,4,2,"backward-repeat","outbound"],[24,3,5,"second-ending","outbound"],[36,7,8,"skip-to-coda-outbound","outbound"],[40,8,6,"dal-segno","outbound"],[48,7,9,"take-coda-after-ds","ds-return"],[52,9,"end","printed-end","coda"]],"foils":[{"id":"same-bag-swapped-endings","visits":[1,2,3,5,2,3,4,6,7,8,6,7,9,"end"],"bag":true,"firstMismatch":{"expected":4,"actual":5,"tick":12,"upperExpected":59,"upperActual":60,"lowerExpected":43,"lowerActual":48}}]},"transfer":{"meter":"3/4","bpm":100,"tickMs":300,"barTicks":6,"score":[[21,[[0,2,65],[2,2,69],[4,2,72]],[[0,6,53]]],[22,[[0,3,67],[3,1,65],[4,2,64]],[[0,6,48]]],[23,[[0,2,65],[2,1,69],[3,1,67],[4,2,65]],[[0,4,53],[4,2,48]]],[24,[[0,2,62],[2,2,65],[4,2,70]],[[0,3,46],[3,3,53]]],[25,[[0,2,67],[2,2,70],[4,2,64]],[[0,6,48]]],[26,[[0,2,69],[2,2,65],[4,2,72]],[[0,6,53]]],[27,[[0,2,67],[2,3,64],[5,1,null]],[[0,6,48]]],[28,[[0,2,64],[2,2,67],[4,2,72]],[[0,6,48]]],[29,[[0,2,69],[2,2,67],[4,2,65]],[[0,6,53]]],[30,[[0,6,65]],[[0,6,53]]]],"good":[21,22,23,24,25,23,24,26,27,28,22,23,24,26,27,29,30,"end"],"rests":[{"bar":27,"occurrence":1,"voice":"upper","startTick":53,"endTick":54,"otherVoiceMidi":48},{"bar":27,"occurrence":2,"voice":"upper","startTick":89,"endTick":90,"otherVoiceMidi":48}],"phases":[[24,24,25,"first-ending","outbound"],[30,25,23,"backward-repeat","outbound"],[42,24,26,"second-ending","outbound"],[54,27,28,"skip-to-coda-outbound","outbound"],[60,28,22,"dal-segno","outbound"],[78,24,26,"printed-return-use-second","ds-return"],[90,27,29,"take-coda-after-ds","ds-return"],[102,30,"end","printed-end","coda"]],"foils":[{"id":"same-bag-swapped-endings","visits":[21,22,23,24,26,23,24,25,27,28,22,23,24,26,27,29,30,"end"],"bag":true,"firstMismatch":{"expected":25,"actual":26,"tick":24,"upperExpected":67,"upperActual":69,"lowerExpected":48,"lowerActual":53}},{"id":"right-length-return-wrong-ending","visits":[21,22,23,24,25,23,24,26,27,28,22,23,24,25,27,29,30,"end"],"bag":false,"firstMismatch":{"expected":26,"actual":25,"tick":78,"upperExpected":69,"upperActual":67,"lowerExpected":53,"lowerActual":48}}]}};
(async()=>{
 assert(['chromium','webkit'].includes(engine),'Select QA_BROWSER=chromium or webkit.');
 const modules=new Map(await Promise.all(names.map(async n=>[n,await fs.readFile(path.join(src,n))])));
 const s=createServer((q,r)=>{
  if(q.method!=='GET')return r.writeHead(405).end();
  if(q.url==='/')return r.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Local original score PCM verification</title>');
  const b=modules.get(q.url.slice(1));if(!b)return r.writeHead(404).end();
  return r.writeHead(200,{'content-type':'text/javascript'}).end(b);
 });
 s.listen(0,'127.0.0.1');await once(s,'listening');const url='http://127.0.0.1:'+s.address().port;let browser;
 try{
  const executablePath=process.env.BROWSER_EXECUTABLE||undefined;
  browser=await PW[engine].launch(engine==='chromium'?{executablePath,args:['--disable-dev-shm-usage']}:{executablePath});
  const p=await browser.newPage(), offsite=[],requests=[];
  p.on('request',r=>requests.push(r.url()));
  await p.route(/^https?:\/\//,r=>{if(r.request().url().startsWith(url+'/'))return r.continue();offsite.push(r.request().url());return r.abort();});
  await p.goto(url+'/');
  const report=await p.evaluate(async signed=>{
   const m=await import('/score-roadmap-promenade-model.js'),{renderRoadmap}=await import('/score-roadmap-promenade-audio.js');
   const sr=48000, pre=.031, tail=.069, eps=1.7e-7, parts=['upper','lower','click'], pans={upper:.22,lower:-.22,click:0};
   const must=(x,m,d)=>{if(!x)throw Error(m+(d===undefined?'':': '+JSON.stringify(d)));};
   const eq=(a,b,m)=>must(JSON.stringify(a)===JSON.stringify(b),m,[a,b]);
   const near=(a,b,t,m)=>must(Math.abs(a-b)<=t,m,[a,b,t]);
   const Hz=m=>440*2**((m-69)/12), frame=t=>Math.round((pre+t)*sr);
   const rows=p=>p.events.filter(e=>e.kind==='tone');
   const choose=(id,draft,voices='both',click=false)=>m.auditionPlan(id,draft,{voices,click});
   const clickOnly=p=>({...p,events:p.events.filter(e=>e.kind==='click')});
   const clickComparable=e=>[e.startTick,e.endTick,e.start,e.end,e.hz,e.accent];
   const tuple=e=>[e.part,e.bar,e.visit,e.startTick,e.endTick,e.midi];
   function build(id,trace){
    let d=m.emptyDraft(id);eq(d.visits,[trace[0]],'authored route begins from actual entrance');
    for(const to of trace.slice(1)){const take=m.addVisit(id,d,to);must(take.ok,'physically accessible test route unexpectedly vetoed',{id,from:d.visits.at(-1),to});d=take.draft;}
    eq(d.visits,trace.filter(Number.isInteger),'physically traversed bar history is preserved');
    eq(d.ended,trace.at(-1)==='end','terminal gate is navigational only');
    return d;
   }
   function expected(s,trace){
    return trace.filter(Number.isInteger).flatMap((bar,i)=>{
     const [_,upper,lower]=s.score.find(x=>x[0]===bar), base=i*s.barTicks, r=[];
     for(const [j,ns] of [upper,lower].entries())for(const [at,n,k] of ns)if(k!==null)r.push([parts[j],bar,i,base+at,base+at+n,k]);
     return r;
    }).sort((a,b)=>a[3]-b[3]||parts.indexOf(a[0])-parts.indexOf(b[0]));
   }
   function validate(s,p,trace,only){
    const list=trace.filter(Number.isInteger), n=list.length*s.barTicks, sec=t=>t*s.tickMs/1000;
    eq([p.ticks,p.seconds],[n,sec(n)],'transport and clock do not reset at any repeat or jump');
    eq(p.visits.map(v=>[v.index,v.bar,v.startTick,v.endTick]),list.map((b,i)=>[i,b,i*s.barTicks,(i+1)*s.barTicks]),'every played visit is at its spelled absolute slot');
    eq(rows(p).map(tuple),expected(s,trace).filter(x=>!only||x[0]===only),'exact independent source, pitches and onsets; no notes from unchosen bars');
    for(const e of p.events){
     near(e.start,sec(e.startTick),1e-9,'time-base conversion at attack');
     near(e.end,sec(e.endTick),1e-9,'time-base conversion at note release');
     if(e.kind==='tone')near(e.hz,Hz(e.midi),1e-9,'equal temperament synthetic frequency');
    }
    const taps=clickOnly(p).events;
    if(taps.length){
     eq(taps.length,n/2,'exact fixed quarter click per traversed beat');
     for(const [i,e] of taps.entries()){
      const accents=(i*2)%s.barTicks===0;
      eq([e.startTick,e.hz,e.accent,e.part,e.midi],[i*2,accents?660:440,accents,'click',null],'unbiased metrical click, no route-dependent accent or pitch');
      near(e.end-e.start,sec(accents?.12:.10),1e-9,'fixed short click duration');
     }
    }
    return sec;
   }
   async function pcm(p){
    const ctx=new OfflineAudioContext(2,Math.ceil(sr*(p.seconds+pre+tail)),sr),r=renderRoadmap(ctx,p,pre);
    const b=await ctx.startRendering();r.release();
    eq([b.sampleRate,b.numberOfChannels],[sr,2],'actual browser sample rate and channels');
    return [b.getChannelData(0),b.getChannelData(1)];
   }
   function peak(x,from=0,end=x[0].length){
    let mx=0;
    for(let j=0;j<2;j++)for(let i=Math.max(0,from);i<Math.min(end,x[j].length);i++)mx=Math.max(mx,Math.abs(x[j][i]));
    return mx;
   }
   function err(x,others,from=0,end=x[0].length){
    let mx=0;
    for(let j=0;j<2;j++)for(let i=from;i<end;i++){let v=x[j][i];for(const y of others)v-=y[j][i];mx=Math.max(mx,Math.abs(v));}
    return mx;
   }
   function panError(x,p){
    const f=Math.tan((1+p)*Math.PI/4);let mx=0;
    for(let i=0;i<x[0].length;i++)mx=Math.max(mx,Math.abs(x[1][i]-f*x[0][i]));
    return mx;
   }
   function coverage(x,plan,name){
    let silence=0, end=0, isolatedWindows=0, previousEnd=0;
    for(const e of plan.events){
     const a=frame(e.start),b=frame(e.end);
     if(a>previousEnd){
      silence=Math.max(silence,peak(x,previousEnd+2,a-2));isolatedWindows++;
     }
     previousEnd=Math.max(previousEnd,b);
     must(peak(x,a+Math.round((b-a)*.18),b-Math.round((b-a)*.18))>.012,'authored intersection or note is not actually sounding',{name,e});
     end=Math.max(end,b);
    }
    silence=Math.max(silence,peak(x,end+2),peak(x,0,frame(0)-2));
    eq(silence,0,'actual silent guards and interior gap; allow 2 fractional-edge samples at the fences');
    return {silence,isolatedWindows,observedPeak:peak(x)};
   }
   function pitch(x,start,end,want){
    const span=end-start,a=frame(start+.12*span),b=frame(end-.12*span),N=Math.ceil((b-a)/4),channel=x[0], rank=[];
    for(let midi=want-3;midi<=want+3;midi++){
     let re=0,im=0,weights=0;const f=2*Math.PI*Hz(midi)/sr;
     for(let i=a,n=0;i<b;i+=4,n++){
      const w=.5-.5*Math.cos(2*Math.PI*n/N);re+=w*channel[i]*Math.cos(f*(i-a));im+=w*channel[i]*Math.sin(f*(i-a));weights+=w;
     }
     rank.push({midi,expectedFrequency:Hz(midi),amplitude:2*Math.hypot(re,im)/weights});
    }
    rank.sort((q,p)=>p.amplitude-q.amplitude);
    const top=rank[0], ratio=top.amplitude/rank[1].amplitude;
    must(top.midi===want&&top.amplitude>.018&&ratio>1.08,'actual pitch at the signed first divergence (or bass under printed rest) disagrees',{start,end,want,rank});
    return {...top,runnerUpRatio:ratio};
   }
   const out=[];
   for(const [id,s] of Object.entries(signed)){
    const cfg=m.publicMeta(id), reference=build(id,s.good), actualRegistry=[cfg.meter,cfg.bpm,cfg.tickMillis,cfg.barTicks];
    eq(actualRegistry,[s.meter,s.bpm,s.tickMs,s.barTicks],'signed visible meter and absolute timing');
    must(m.grade(id,reference).pass,'each genuinely authored full route must pass the notation grade');
    const plus=choose(id,reference,'both',true), without=choose(id,reference), pc=clickOnly(plus);
    const up=choose(id,reference,'upper'), lo=choose(id,reference,'lower'), sec=validate(s,plus,s.good);
    validate(s,without,s.good);validate(s,up,s.good,'upper');validate(s,lo,s.good,'lower');
    eq([plus.seconds,rows(plus).length,pc.events.length],id==='guide'?[20.8,50,26]:[30.6,73,51],'complete 2-part authored piece and independent count');
    eq(without.events.length,rows(plus).length,'no forced click model events');
    for(const [tick,from,to] of s.phases){
     const i=tick/s.barTicks;eq([s.good[i-1],s.good[i]],[from,to],'independent printed phase chronology');
     const actual=plus.visits[i];if(to==='end'){eq(plus.ticks,tick,'final double bar adds no extra audible measure');must(!actual,'path end is not a visited bar');}
     else eq([actual.bar,actual.startTick],[to,tick],'exact marked incoming bar starts on absolute transport');
    }
    const [U,L,C,M,N]=await Promise.all([pcm(up),pcm(lo),pcm(pc),pcm(plus),pcm(without)]);
    const mixResidual=err(M,[U,L,C]), dryResidual=err(N,[U,L]), clickResidual=err(M,[N,C]);
    near(mixResidual,0,eps,'actual signed three-lane stereo superposition');near(dryResidual,0,eps,'actual two-part unclicked stereo superposition');
    near(clickResidual,0,eps,'optional click must add one exact separate PCM lane');
    const pano=Object.fromEntries([U,L,C].map((x,i)=>[parts[i],panError(x,pans[parts[i]])]));
    for(const [v,p] of Object.entries(pano))near(p,0,eps,'fixed signed stereo panning '+v);
    const guards=[coverage(U,up,id+' upper'),coverage(L,lo,id+' lower'),coverage(C,pc,id+' click'),coverage(N,without,id+' no click'),coverage(M,plus,id+' marked click')];
    must(peak(M)<.44&&peak(M)>.12,'normalized output with enough headroom',peak(M));
    const rests=[];
    for(const e of s.rests){
     const a=sec(e.startTick),b=sec(e.endTick), visits=plus.visits.filter(x=>x.bar===e.bar), v=visits[e.occurrence-1];
     must(v&&v.startTick<e.startTick&&v.endTick===e.endTick,'literal printed ending-rest location in each traversal');
     const printed=s.score.find(x=>x[0]===e.bar)[1].at(-1);
     eq([v.startTick+printed[0],v.startTick+printed[0]+printed[1],printed[2]],[e.startTick,e.endTick,null],'quarter/eighth read from printed source, not empty sample alone');
     const held=lo.events.filter(x=>x.visit===v.index&&x.startTick<e.startTick&&x.endTick===e.endTick&&x.midi===e.otherVoiceMidi);
     eq(held.length,1,'single actual bass event already sounding beneath entire upper rest');
     const silence=peak(U,frame(a)+2,frame(b)-2), audible=pitch(L,a,b,e.otherVoiceMidi);
     eq(silence,0,'printed upper voice rest yields digital zero');
     eq(peak(C,frame(a)+2,frame(b)-2),0,'meter taps do not secretly fill ending rest');
     near(err(M,[L],frame(a)+2,frame(b)-2),0,eps,'bass, and only bass, sustains directly under upper rest');
     rests.push({bar:e.bar,occurrence:e.occurrence,span:[a,b],silence,audible});
    }
    const foils=[];
    for(const wrong of s.foils){
     const draft=build(id,wrong.visits),r=m.grade(id,draft),w=wrong.firstMismatch;
     const boundary=s.phases.find(x=>x[0]===w.tick);
     must(!r.pass&&r.checks.physical&&r.checks.finish,'fully walkable and finished wrong answer is not the correct notation',{id,wrong,r});
     eq([r.issue.atTick,r.issue.actual,r.issue.code,r.issue.phase],[w.tick,w.actual,boundary[3],boundary[4]],'first wrong printed rule exactly traced, including return-only phase');
     if(wrong.bag)eq(draft.visits.slice().sort((a,b)=>a-b),reference.visits.slice().sort((a,b)=>a-b),'same bag of actually rendered bars on the wrong route');
     const p=choose(id,draft,'both',true),pu=choose(id,draft,'upper'),pl=choose(id,draft,'lower'),pc2=clickOnly(p);
     validate(s,p,wrong.visits);validate(s,pu,wrong.visits,'upper');validate(s,pl,wrong.visits,'lower');
     eq([p.seconds,rows(p).length],[plus.seconds,rows(plus).length],'same duration and actual score event count do not imply same sequence');
     eq(pc2.events.map(clickComparable),pc.events.map(clickComparable),'click schedule cannot leak rejection or rule');
     const [u,l,c]=await Promise.all([pcm(pu),pcm(pl),pcm(pc2)]);
     const cutoff=sec(w.tick), f=frame(cutoff), clickDelta=err(C,[c]), prefix={upper:err(U,[u],0,f),lower:err(L,[l],0,f)};
     near(prefix.upper,0,eps,'all actual upper samples match until first divergence');near(prefix.lower,0,eps,'all actual lower samples match until first divergence');
     near(clickDelta,0,eps,'identical actual clicks across route order and grade');
     const attacked=[];
     for(const [part,a,b,wanted,bad] of [['upper',U,u,w.upperExpected,w.upperActual],['lower',L,l,w.lowerExpected,w.lowerActual]]){
      const before=plus.events.find(e=>e.part===part&&e.startTick===w.tick), after=p.events.find(e=>e.part===part&&e.startTick===w.tick);
      eq([before.bar,after.bar,before.midi,after.midi],[w.expected,w.actual,wanted,bad],'both physical voice attacks change to literal played bar');
      const end=Math.min(before.end,after.end), diff=err(a,[b],f,frame(end));
      must(diff>.08,'first changed attack is actually different in native PCM',{part,cutoff,end,diff});
      attacked.push({part,valid:pitch(a,cutoff,end,wanted),wrong:pitch(b,cutoff,end,bad),end,deltaPeak:diff});
     }
     // Return-only foil differs in exactly one bar; equal replay resumes after that bar on the same clock.
     // Swapped endings differ only in their two changed visits, so later rejoining sound also stays identical.
     const lastDifference=reference.visits.reduce((q,v,i)=>draft.visits[i]!==v?i:q,-1), resume=frame(sec((lastDifference+1)*s.barTicks));
     const suffix={upper:err(U,[u],resume),lower:err(L,[l],resume)};
     near(suffix.upper,0,eps,'upper PCM after returning to common route remains unaltered');near(suffix.lower,0,eps,'lower PCM after returning to common route remains unaltered');
     const stableGaps=[coverage(u,pu,id+' wrong upper'),coverage(l,pl,id+' wrong lower')];
     foils.push({id:wrong.id,bag:wrong.bag,sameEventCount:rows(p).length,transport:p.seconds,phase:r.issue.phase,code:r.issue.code,time:cutoff,prefix,clickDelta,suffix,commonAfter:sec((lastDifference+1)*s.barTicks),attacked,stableGaps});
    }
    out.push({id,meter:s.meter,bpm:s.bpm,seconds:plus.seconds,visits:plus.visits.length,notes:rows(plus).length,clicks:pc.events.length,
     phaseTimes:s.phases.map(([t,a,b,code])=>[sec(t),a,b,code]),mixResidual,dryResidual,clickResidual,pano,guards,rests,foils});
   }
   return {sampleRate:sr,scope:'synthetic native offline only',cases:out};
  },signed);
  assert.deepEqual(offsite,[]);
  assert.deepEqual(requests.map(x=>x.slice(url.length)).sort(),['/',...names.map(x=>'/'+x)].sort(),'No borrowed audio, media or unknown requests.');
  console.log(JSON.stringify({engine,version:browser.version(),sha:Object.fromEntries([...modules].map(([n,b])=>[n,createHash('sha256').update(b).digest('hex')])),originRequests:requests.length,offsite:0,...report},null,2));
 }finally{if(browser)await browser.close();s.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
