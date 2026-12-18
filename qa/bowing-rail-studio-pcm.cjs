'use strict';
// Actual browser 48 kHz synthetic score/contact proof. JSON to stdout; no user input, recordings or file writes.
// Use existing Playwright. QA_TREE=source/built project, QA_BROWSER=chromium|webkit, BROWSER_EXECUTABLE optional.
const PW=require('playwright'),fs=require('node:fs/promises'),path=require('node:path'),{createServer}=require('node:http');
const {createHash}=require('node:crypto'),{once}=require('node:events'),assert=require('node:assert/strict');
const engine=process.env.QA_BROWSER||'chromium',root=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
const src=path.basename(root)==='src'?root:path.join(root,'src'), filenames=['bowing-rail-studio-model.js','bowing-rail-studio-audio.js'];
// Test-side score and geometry from signed original worksheet SHA-256 849e1520a5665305e7796068be8aa6f0ef2df73af79b10522584ece536d983b8.
// No expected paths, pitches, or sounding shapes are derived from production.
const design={"guide":{"key":"D major","meter":"4/4","bpm":100,"tickMillis":300,"barTicks":8,"initial":2,"rest":[10,14],"score":[[0,2,62],[2,4,66],[4,6,64],[6,8,69],[8,10,67],[10,14,null],[14,16,66],[16,18,64],[18,20,62],[20,22,64],[22,24,62]],"bowGroups":[[0,4,"D"],[4,6,null],[6,10,"D"],[14,18,"D"],[18,22,null],[22,24,"D"]],"support":[[0,4,50],[4,8,57],[8,12,55],[12,16,57],[16,20,50],[20,24,50]],"positive":{"A":{"strokes":[[0,4,2,8,"D"],[4,6,8,5,"U"],[6,10,5,11,"D"],[14,18,3,9,"D"],[18,22,9,4,"U"],[22,24,4,6,"D"]],"retake":[10,12,11,3]},"B":{"strokes":[[0,4,2,6,"D"],[4,6,6,4,"U"],[6,10,4,8,"D"],[14,18,1,5,"D"],[18,22,5,2,"U"],[22,24,2,4,"D"]],"retake":[12,14,8,1]}},"foils":{"early-split":{"base":"B","replaceStrokes":{"0":[0,2,2,6,"D"],"1":[2,6,6,4,"U"]},"errors":["protected-slur","new-bow-boundary"],"firstDifferentBowEnvelope":{"tick":2,"midi":66,"time":0.6}},"direction-only":{"base":"B","replaceStrokes":{"0":[0,4,2,0,"U"],"1":[4,6,0,3,"D"],"2":[6,10,3,0,"U"],"3":[14,18,8,4,"U"],"4":[18,22,4,8,"D"],"5":[22,24,8,6,"U"]},"replaceRetake":[12,14,0,8],"errors":["printed-direction"],"sameSoundingPlan":true},"no-reset-despite-room":{"base":"B","replaceStrokes":{"3":[14,18,8,12,"D"],"4":[18,22,12,9,"U"],"5":[22,24,9,11,"D"]},"replaceRetake":null,"errors":["retake-required"],"sameSoundingPlan":true},"too-short":{"base":"B","replaceRetake":[13,14,8,1],"errors":["retake-duration"]},"enters-before-rest":{"base":"A","replaceRetake":[9,11,11,3],"errors":["retake-rest"]}}},"transfer":{"key":"F major","meter":"3/4","bpm":75,"tickMillis":400,"barTicks":6,"initial":10,"rest":[9,12],"score":[[0,1,67],[1,3,69],[3,4,70],[4,6,69],[6,9,67],[9,12,null],[12,14,65],[14,15,69],[15,17,67],[17,18,65],[18,20,64],[20,24,65]],"bowGroups":[[0,3,"U"],[3,6,null],[6,9,"U"],[12,17,"U"],[17,20,null],[20,24,"U"]],"support":[[0,6,53],[6,12,48],[12,18,53],[18,24,48]],"positive":{"A":{"strokes":[[0,3,10,4,"U"],[3,6,4,8,"D"],[6,9,8,2,"U"],[12,17,10,4,"U"],[17,20,4,9,"D"],[20,24,9,4,"U"]],"retake":[9,11,2,10]},"B":{"strokes":[[0,3,10,6,"U"],[3,6,6,9,"D"],[6,9,9,5,"U"],[12,17,11,6,"U"],[17,20,6,8,"D"],[20,24,8,5,"U"]],"retake":[10,12,5,11]}},"foils":{"early-split":{"base":"A","replaceStrokes":{"3":[12,15,10,4,"U"],"4":[15,20,4,9,"D"]},"errors":["protected-slur","new-bow-boundary"],"firstDifferentBowEnvelope":{"tick":15,"midi":67,"time":6}},"wrong-lift-direction":{"base":"B","replaceStrokes":{"3":[12,17,3,0,"U"],"4":[17,20,0,3,"D"],"5":[20,24,3,0,"U"]},"replaceRetake":[10,12,5,3],"errors":["retake-direction"],"sameSoundingPlan":true},"enters-before-rest":{"base":"A","replaceRetake":[8,10,2,10],"errors":["retake-rest"]},"crosses-reentry":{"base":"B","replaceRetake":[11,13,5,11],"errors":["retake-rest"]},"too-short":{"base":"B","replaceRetake":[11,12,5,11],"errors":["retake-duration"]}}}};
(async()=>{
 assert(['chromium','webkit'].includes(engine),'Select QA_BROWSER=chromium or webkit.');
 const files=new Map(await Promise.all(filenames.map(async n=>[n,await fs.readFile(path.join(src,n))])));
 const s=createServer((q,r)=>{
  if(q.method!=='GET')return r.writeHead(405).end();
  if(q.url==='/')return r.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Native original bow contact PCM fixture</title>');
  const b=files.get(q.url.slice(1));if(!b)return r.writeHead(404).end();
  return r.writeHead(200,{'content-type':'text/javascript'}).end(b);
 });
 s.listen(0,'127.0.0.1');await once(s,'listening');const origin='http://127.0.0.1:'+s.address().port;let browser;
 try{
  const executablePath=process.env.BROWSER_EXECUTABLE||undefined;
  browser=await PW[engine].launch(engine==='chromium'?{executablePath,args:['--disable-dev-shm-usage']}:{executablePath});
  const p=await browser.newPage(),offsite=[],requests=[];
  p.on('request',r=>requests.push(r.url()));
  await p.route(/^https?:\/\//,r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();offsite.push(r.request().url());return r.abort();});
  await p.goto(origin+'/');
  const results=await p.evaluate(async design=>{
   const m=await import('/bowing-rail-studio-model.js'),{renderBowing}=await import('/bowing-rail-studio-audio.js');
   const sr=48000,offset=.031,tail=.070,eps=1.7e-7, f0=midi=>440*2**((midi-69)/12), at=t=>Math.round((offset+t)*sr);
   const ok=(x,l,d)=>{if(!x)throw Error(l+(d===undefined?'':': '+JSON.stringify(d)));};
   const eq=(a,b,l)=>ok(JSON.stringify(a)===JSON.stringify(b),l,[a,b]);
   const near=(a,b,t,l)=>ok(Math.abs(a-b)<=t,l,[a,b,t]);
   const fields=([start,end,from,to])=>({start,end,from,to});
   function apply(id,source){
    let d=m.emptyDraft();
    source.strokes.forEach((row,i)=>{
     const x=m.appendStroke(id,d,{id:'s'+i,...fields(row),dir:row[4]});ok(x.ok,'validly shaped signed fixture was not accepted as an edit',row);d=x.draft;
    });
    const retake=m.setRetake(id,d,source.retake?fields(source.retake):null);
    ok(retake.ok,'signed retake draft could not be authored');return retake.draft;
   }
   function substituted(s,n){
    const base=s.positive[n.base];
    return {strokes:base.strokes.map((x,i)=>n.replaceStrokes?.[i]??x),retake:Object.hasOwn(n,'replaceRetake')?n.replaceRetake:base.retake};
   }
   const notes=p=>p.segments.flatMap(x=>x.pitches), tuple=n=>[n.startTick,n.endTick,n.midi];
   function validate(sec,source,p,bounds,part){
    eq(p.seconds,sec(24),'unchanging 24-slot original score duration');
    const sounding=source.score.filter(x=>x[2]!==null);
    eq(notes(p).map(tuple),part==='support'?[]:sounding,'fixed note identities/ticks/durations; no hidden added articulation note');
    eq(p.omissions,[],'these fixtures assign every real note');
    eq(p.support.map(tuple),part==='bow'?[]:source.support,'fixed unalterable accompaniment');
    eq(p.segments.map(x=>[x.startTick,x.endTick]),part==='support'?[]:bounds,'absolute authored contact boundaries only');
    for(const e of [...notes(p),...p.support]){
     near(e.start,sec(e.startTick),1e-9,'absolute note start');near(e.end,sec(e.endTick),1e-9,'absolute note end');near(e.hz,f0(e.midi),1e-9,'immutable equal-tempered written pitch');
    }
    for(const x of p.segments){
     near(x.start,sec(x.startTick),1e-9,'absolute contact start');near(x.end,sec(x.endTick),1e-9,'absolute contact end');
     const [f,t]=source.rest;ok(x.endTick<=f||x.startTick>=t,'silent lift never becomes a pitched segment',x);
    }
   }
   async function render(p){
    const ctx=new OfflineAudioContext(2,Math.ceil(sr*(offset+p.seconds+tail)),sr), nodes=[], gains=[];
    const nativeOsc=ctx.createOscillator.bind(ctx),nativeGain=ctx.createGain.bind(ctx);
    ctx.createOscillator=()=>{
     const o=nativeOsc(),trace={freq:[],start:null,end:null},start=o.start.bind(o),end=o.stop.bind(o),frequency=o.frequency.setValueAtTime.bind(o.frequency);
     o.start=(t)=>{trace.start=t;return start(t);};o.stop=(t)=>{trace.end=t;return end(t);};
     o.frequency.setValueAtTime=(f,t)=>{trace.freq.push([f,t]);return frequency(f,t);};
     nodes.push(trace);return o;
    };
    ctx.createGain=()=>{
     const o=nativeGain(),g=o.gain,trace=[],set=g.setValueAtTime.bind(g),ramp=g.linearRampToValueAtTime.bind(g);
     g.setValueAtTime=(v,t)=>{trace.push(['set',v,t]);return set(v,t);};
     g.linearRampToValueAtTime=(v,t)=>{trace.push(['linear',v,t]);return ramp(v,t);};
     gains.push(trace);return o;
    };
    const graph=renderBowing(ctx,p,offset),b=await ctx.startRendering();graph.release();
    eq([b.sampleRate,b.numberOfChannels],[sr,2],'actual native render sample rate and stereo');
    const activeGains=gains.filter(x=>x.length);
    const expected=[...p.segments.map(s=>[s.pitches,4]),...p.support.map(x=>[[x],3])];
    eq(activeGains.length,expected.length,'exactly one actual native gain envelope per uninterrupted contact or support note');
    eq(nodes.length,expected.reduce((a,x)=>a+x[1],0),'only one native oscillator per harmonic per uninterrupted contact');
    let index=0;
    for(const [j,[pitches,harmonics]] of expected.entries()){
     const begin=offset+pitches[0].start,end=offset+pitches.at(-1).end;
     const envelope=activeGains[j];
     eq(envelope.map(([type])=>type),['set','linear','set','linear'],'one attack, one held level, and one release; no additional interior excitation');
     eq([envelope[0][1],envelope[3][1]],[0,0],'contact envelope starts and ends at zero');
     near(envelope[0][2],begin,1e-9,'native gain event start');near(envelope[3][2],end,1e-9,'native gain release');
     for(let k=1;k<=harmonics;k++){
      const n=nodes[index++];near(n.start,begin,1e-9,'native oscillator actually starts at contact start');
      near(n.end,end,1e-9,'same oscillator lasts across every touching pitch');
      eq(n.freq.length,pitches.length,'only immutable note pitches automate continuing oscillator');
      n.freq.forEach(([f,t],i)=>{near(f,pitches[i].hz*k,1e-9,'actual harmonic pitch value');near(t,offset+pitches[i].start,1e-9,'actual scheduled native pitch at exact fixed-note onset');});
     }
    }
    return {buffer:[b.getChannelData(0),b.getChannelData(1)],nodes,activeGains};
   }
   function err(a,rest,from=0,to=a[0].length){
    let max=0;
    for(let channel=0;channel<2;channel++)for(let i=from;i<to;i++){
     let z=a[channel][i];for(const it of rest)z-=it[channel][i];max=Math.max(max,Math.abs(z));
    }
    return max;
   }
   function peak(a,from=0,to=a[0].length){
    let max=0;
    for(let c=0;c<2;c++)for(let i=Math.max(0,from);i<Math.min(to,a[c].length);i++)max=Math.max(max,Math.abs(a[c][i]));
    return max;
   }
   function rms(a,b,c){
    let sum=0;const from=at(b),to=at(c);
    for(let i=from;i<to;i++)sum+=a[0][i]**2;
    return Math.sqrt(sum/(to-from));
   }
   function pan(a,k){
    let max=0;const r=Math.tan((1+k)*Math.PI/4);
    for(let i=0;i<a[0].length;i++)max=Math.max(max,Math.abs(a[1][i]-a[0][i]*r));
    return max;
   }
   function heard(a,start,end,midi){
    const from=at(start),to=at(end),N=Math.ceil((to-from)/4), x=a[0], ranks=[];
    for(let m=midi-3;m<=midi+3;m++){
     let re=0,im=0,weights=0;const f=2*Math.PI*f0(m)/sr;
     for(let i=from,j=0;i<to;i+=4,j++){const w=.5-.5*Math.cos(2*Math.PI*j/N);re+=w*x[i]*Math.cos(f*(i-from));im+=w*x[i]*Math.sin(f*(i-from));weights+=w;}
     ranks.push([m,2*Math.hypot(re,im)/weights]);
    }
    ranks.sort((a,b)=>b[1]-a[1]);
    ok(ranks[0][0]===midi&&ranks[0][1]>.025&&ranks[0][1]/ranks[1][1]>1.12,'actual recorded waveform fundamentals at same fixed witness note',{start,end,ranks,midi});
    return {midi,expectedHz:f0(midi),amplitude:ranks[0][1],runnerUpRatio:ranks[0][1]/ranks[1][1]};
   }
   const out=[];
   for(const [id,s] of Object.entries(design)){
    const meta=m.publicMeta(id),sec=t=>t*s.tickMillis/1000, sign='bow',low='support';
    eq([meta.meter,meta.bpm,meta.tickMillis,meta.barTicks,meta.key,meta.seconds],[s.meter,s.bpm,s.tickMillis,s.barTicks,s.key,sec(24)],'independent score & meter identity');
    eq(meta.score.map(n=>[n.start,n.end,n.midi]),s.score,'explicit score rest and immutable original notes');
    eq(meta.groups.map(g=>[g.start,g.end,g.printedDirection]),s.bowGroups,'exact written direction and slur anchors');
    const [a,b]=s.rest.map(sec), guard=[at(a)+2,at(b)-2], stable=new Map();
    for(const key of ['A','B']){
     const form=s.positive[key],d=apply(id,form),g=m.grade(id,d);
     ok(g.pass,'distinct authored physical placement and legal lifted retake must grade true',{id,key,g});
     const bound=form.strokes.map(x=>x.slice(0,2));
     const options=part=>({mode:'draft',part}), both=m.auditionPlan(id,d,options('both')), top=m.auditionPlan(id,d,options(sign)), bottom=m.auditionPlan(id,d,options(low));
     validate(sec,s,both,bound,'both');validate(sec,s,top,bound,sign);validate(sec,s,bottom,bound,low);
     const [mix,bow,support]=await Promise.all([render(both),render(top),render(bottom)]);
     const original={d,both,top,bottom,bow,support,mix};stable.set(key,original);
     near(err(mix.buffer,[bow.buffer,support.buffer]),0,eps,'live native signed sum of score and static support');
     near(pan(bow.buffer,-.19),0,eps,'actual bow left pan');near(pan(support.buffer,.19),0,eps,'actual support right pan');
     eq(peak(bow.buffer,...guard),0,'off-string rest and entire lifted retake are actual zero');
     near(err(mix.buffer,[support.buffer],...guard),0,eps,'support is the only sound in rest');
     const later=peak(support.buffer,...guard),lift=s.positive[key].retake.map((t,i)=>i<2?sec(t):t);ok(later>.03,'fixed support genuinely plays into rest');
     const zones=s.support.filter(([x,y])=>x<s.rest[1]&&y>s.rest[0]).map(([x,y])=>[Math.max(a,sec(x)),Math.min(b,sec(y))]);
     ok(zones.every(([x,y])=>rms(support.buffer,x+.06,y-.06)>.02),'support has actual energy across each overlapping authored segment');
     const peakFull=peak(mix.buffer);ok(peakFull>.12&&peakFull<.34,'sensible original mix headroom',peakFull);
     for(const buffer of [mix.buffer,bow.buffer,support.buffer]){eq(peak(buffer,0,at(0)-2),0,'digital silence before first onset');eq(peak(buffer,at(sec(24))+2),0,'digital silence after final release');}
     original.report={key,retake:lift,contactCount:top.segments.length,notes:notes(top).length,oscillators:bow.nodes.length,elapsed:both.seconds,
      rest:[a,b],supportRestPeak:later,peakFull,panErrors:[pan(bow.buffer,-.19),pan(support.buffer,.19)],mixResidual:err(mix.buffer,[bow.buffer,support.buffer])};
    }
    const A=stable.get('A'),B=stable.get('B');
    ok(JSON.stringify(A.d)!==JSON.stringify(B.d),'positive placements and times must actually be different');
    const compatible=err(A.mix.buffer,[B.mix.buffer]);near(compatible,0,eps,'different physically correct travel/endpoints or silent retake positions have identical PCM');
    const plain=m.auditionPlan(id,m.emptyDraft(),{mode:'plain',part:sign});
    validate(sec,s,plain,[[0,s.rest[0]],[s.rest[1],24]],sign);
    eq(plain,m.auditionPlan(id,B.d,{mode:'plain',part:sign}),'original plain reading cannot supply the approved bow route');
    const plainSound=await render(plain);
    eq([plainSound.activeGains.length,plainSound.nodes.length],[2,8],'plain reading uses only its two sounding islands');
    eq(peak(plainSound.buffer,...guard),0,'even the neutral reading never fills printed rest');
    const invalid=[];
    for(const [name,f] of Object.entries(s.foils)){
     const pure=substituted(s,f),d=apply(id,pure),g=m.grade(id,d),base=stable.get(f.base);
     ok(!g.pass&&f.errors.every(x=>g.issues.some(y=>y.code===x)),'specific notation/geometry failure not surfaced',{id,name,g,expected:f.errors});
     const bound=pure.strokes.map(x=>x.slice(0,2)),top=m.auditionPlan(id,d,{part:sign}),bottom=m.auditionPlan(id,d,{part:low});
     validate(sec,s,top,bound,sign);validate(sec,s,bottom,bound,low);
     const [W,K]=await Promise.all([render(top),render(bottom)]),supportResid=err(K.buffer,[base.support.buffer]);
     near(supportResid,0,eps,'wrong split, arrow, or retake cannot affect original support');
     eq(peak(W.buffer,...guard),0,'invalid/crossing retake still cannot emit audio in printed rest');
     const bowDelta=err(W.buffer,[base.bow.buffer]), report={name,errors:f.errors,supportResid,bowDelta,restPeak:0};
     if(f.firstDifferentBowEnvelope){
      const w=f.firstDifferentBowEnvelope,t=w.time,ref=base.bow,bad=W;
      near(t,sec(w.tick),1e-12,'signed absolute witness');
      const note=notes(top).find(n=>n.startTick===w.tick);eq(note?.midi,w.midi,'both variants preserve original declared note at exact witness');
      eq(bad.activeGains.length,ref.activeGains.length,'same total count of excitation groups, but local onset has moved');
      const atW=x=>x.nodes.filter(n=>Math.abs(n.start-(offset+t))<1e-9);
      eq(atW(ref).length,0,'legato pitch change does not create/set a second sounding oscillator');
      eq(atW(bad).length,4,'wrong local cut really starts four harmonic oscillators as one new excitation at same score time');
      eq(ref.activeGains.filter(g=>Math.abs(g[0][2]-(offset+t))<1e-8).length,0,'no continuous bow reset at the protected note');
      eq(bad.activeGains.filter(g=>Math.abs(g[0][2]-(offset+t))<1e-8).length,1,'exactly one additional local true attack envelope');
      const prefix=err(ref.buffer,[bad.buffer],0,at(t-.055)-2);
      // A different upcoming envelope boundary changes Chromium native float ramp partitioning by sub-micro amplitude.
      // Only this edge-adjacent unchanged prefix uses 5e-7 (~−126 dBFS); exact rest zero and all parity/pan tolerances remain strict.
      near(prefix,0,5e-7,'unchanged prefix is sample-equivalent before the shifted envelope release');
      const next=s.bowGroups.find(x=>x[0]>w.tick&&bound.some(q=>q[0]===x[0]))[0];
      const rejoined=err(ref.buffer,[bad.buffer],at(sec(next))+2);
      near(rejoined,0,eps,'outside changed contact groups sound re-joins exact original score');
      const continuousPre=rms(ref.buffer,t-.012,t), cutPre=rms(bad.buffer,t-.012,t);
      const continuousPost=rms(ref.buffer,t,t+.012),cutPost=rms(bad.buffer,t,t+.012);
      ok(continuousPre>.05&&continuousPost>.05&&cutPre<continuousPre*.32&&cutPost<continuousPost*.32,'real decay/re-attack contrast measured on actual PCM at unchanged written onset',{continuousPre,cutPre,continuousPost,cutPost,t});
      mustDifference(bowDelta);
      report.attack={seconds:t,tick:w.tick,midi:w.midi,continuousPre,cutPre,continuousPost,cutPost,prefix,rejoined,rejoinedAfter:sec(next),
       protectedPitch:heard(ref.buffer,t+.09,t+.29,w.midi),cutPitch:heard(bad.buffer,t+.09,t+.29,w.midi)};
     }else{
      eq(top,base.top,'changing direction/quiet retake fields must not modify sounding inputs');
      near(bowDelta,0,eps,'direction, missing lift, or bad lift is a notation/geometry failure with unchanged native sound');
     }
     invalid.push(report);
    }
    out.push({id,meter:s.meter,bpm:s.bpm,seconds:sec(24),referenceContactIslands:2,compatible,valid:[A.report,B.report],invalid});
   }
   function mustDifference(x){ok(x>.10,'re-excitation foil must differ materially in the actual waveform',x);}
   return {sampleRate:sr,scope:'native synthetic transport/geometry separation only',out};
  },design);
  assert.deepEqual(offsite,[]);
  assert.deepEqual(requests.map(x=>x.slice(origin.length)).sort(),['/',...filenames.map(x=>'/'+x)].sort(),'No requests beyond the two signed local modules. No assets.');
  console.log(JSON.stringify({engine,version:browser.version(),sha:Object.fromEntries([...files].map(([n,b])=>[n,createHash('sha256').update(b).digest('hex')])),requests:requests.length,offsite:0,...results},null,2));
 }finally{if(browser)await browser.close();s.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
