'use strict';
// Original classroom score assertions using actual in-memory 48 kHz Web Audio PCM. No media or result files.
// Existing Playwright required. QA_TREE = source/built project; QA_BROWSER = chromium|webkit; BROWSER_EXECUTABLE optional.
const PW=require('playwright'), fs=require('node:fs/promises'), path=require('node:path'), {createServer}=require('node:http');
const {once}=require('node:events'), {createHash}=require('node:crypto'), assert=require('node:assert/strict');
const engine=process.env.QA_BROWSER||'chromium', root=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
const src=path.basename(root)==='src'?root:path.join(root,'src'), modules=['timpani-change-deck-model.js','timpani-change-deck-audio.js'];
// Copied by role from the signed original composer fixture, independent of model/runtime calculations.
const specs={
 guide:{meter:'4/4',bpm:60,tick:.5,barTicks:8,
  notes:[[0,3,38],[4,7,43],[8,14,48,'roll'],[16,18,53],[28,30,46],[28,30,49],[34,37,53],[44,46,46]],
  A:{bowls:['32','29','26','23','32','29','23','32'],tunes:[['32',4,14,46],['29',17,27,49]]},
  B:{bowls:['32','29','26','23','29','26','23','29'],tunes:[['29',7,17,46],['26',17,27,49]]},
  negatives:[
   {name:'ringing-roll',from:'B',change:[1,{start:13,end:23}],errors:['protected-retune','retune-concurrency'],blocked:'p2',affected:'26',wrong:[5,48],protected:2},
   {name:'one-tick-station-overlap',from:'B',change:[1,{start:16}],errors:['retune-concurrency'],blocked:'p2',affected:'26',wrong:[5,48],protected:2},
   {name:'out-of-range',from:'A',change:[0,{midi:47}],errors:['retune-range'],blocked:'p1',affected:'32',wrong:[4,38],alsoWrong:[7,38]},
   {name:'late-same-pitch',from:'A',change:[1,{end:29}],errors:['attack-unready','protected-retune'],blocked:'p2',affected:'29',wrong:[5,43]},
   {name:'one-bowl-dyad',from:'A',assignment:[5,'32'],errors:['simultaneous-bowl','score-range'],affected:'29',omit:5,retained:4},
  ]},
 transfer:{meter:'3/4',bpm:75,tick:.4,barTicks:6,
  notes:[[0,2,40],[4,7,45],[10,14,50,'roll'],[18,22,55],[40,43,48],[40,43,51],[44,47,40]],
  A:{bowls:['32','29','26','23','29','26','32'],tunes:[['29',7,20,48],['26',20,33,51]]},
  B:{bowls:['32','29','26','23','26','23','32'],tunes:[['26',14,27,48],['23',27,40,51]]},
  negatives:[
   {name:'one-tick-before-hard-damp',from:'B',change:[0,{start:13}],errors:['protected-retune'],blocked:'p1',affected:'26',wrong:[4,50],protected:2},
   {name:'12-ticks-is-only-4.8s',from:'B',change:[1,{start:28}],errors:['retune-too-short'],blocked:'p2',affected:'23',wrong:[5,55]},
   {name:'one-tick-after-attack',from:'B',change:[1,{end:41}],errors:['attack-unready','protected-retune'],blocked:'p2',affected:'23',wrong:[5,55]},
   {name:'same-pitch-class-wrong-octave',from:'A',change:[1,{midi:39}],errors:['retune-range','meeting-pitch'],blocked:'p2',affected:'26',wrong:[5,50]},
   {name:'one-tick-station-overlap',from:'A',change:[1,{start:19}],errors:['retune-concurrency'],blocked:'p2',affected:'26',wrong:[5,50]},
  ]},
};
(async()=>{
 assert(['chromium','webkit'].includes(engine),'Use QA_BROWSER=chromium or webkit.');
 const bytes=new Map(await Promise.all(modules.map(async file=>[file,await fs.readFile(path.join(src,file))])));
 const server=createServer((q,r)=>{
  const file=q.url.slice(1);
  if(q.method!=='GET')return r.writeHead(405).end();
  if(!file)return r.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Local timpani PCM fixture</title>');
  if(!bytes.has(file))return r.writeHead(404).end();
  return r.writeHead(200,{'content-type':'text/javascript'}).end(bytes.get(file));
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');const host='http://127.0.0.1:'+server.address().port;let b;
 try{
  const executablePath=process.env.BROWSER_EXECUTABLE||undefined;
  b=await PW[engine].launch(engine==='chromium'?{executablePath,args:['--disable-dev-shm-usage']}:{executablePath});
  const p=await b.newPage(), offsite=[], requests=[];
  p.on('request',r=>requests.push(r.url()));
  await p.route(/^https?:\/\//,r=>{if(r.request().url().startsWith(host+'/'))return r.continue();offsite.push(r.request().url());return r.abort();});
  await p.goto(host+'/');
  const report=await p.evaluate(async spec=>{
   const {publicMeta,auditionPlan,grade,emptyDraft}=await import('/timpani-change-deck-model.js');
   const {renderTimpani}=await import('/timpani-change-deck-audio.js');
   const sr=48000, origin=.032, tail=.071, bowls=['32','29','26','23'], pans=[-.32,-.10,.10,.32];
   const limit=1.7e-7, zero=0, h=m=>440*2**((m-69)/12), at=x=>Math.round((origin+x)*sr);
   const ok=(test,label,details)=>{if(!test)throw Error(label+(details===undefined?'':': '+JSON.stringify(details)));};
   const eq=(a,b,label)=>ok(JSON.stringify(a)===JSON.stringify(b),label,[a,b]);
   const near=(a,b,t,label)=>ok(Math.abs(a-b)<=t,label,[a,b,t]);
   async function pcm(plan){
    const ctx=new OfflineAudioContext(2,Math.ceil(sr*(origin+plan.seconds+tail)),sr);
    const rendered=renderTimpani(ctx,plan,origin), buffer=await ctx.startRendering();rendered.release();
    eq(buffer.sampleRate,sr,'actual render sample rate');eq(buffer.numberOfChannels,2,'stereo output');
    return [buffer.getChannelData(0),buffer.getChannelData(1)];
   }
   function peak(pair,from=0,to=pair[0].length){
    let peak=0;
    for(let k=0;k<2;k++)for(let i=Math.max(0,from);i<Math.min(to,pair[k].length);i++)peak=Math.max(peak,Math.abs(pair[k][i]));
    return peak;
   }
   function residual(a,others,from=0,to=a[0].length){
    let max=0;
    for(let k=0;k<2;k++)for(let i=from;i<to;i++){let x=a[k][i];for(const b of others)x-=b[k][i];max=Math.max(max,Math.abs(x));}
    return max;
   }
   function centeredResidual(ref,stems){
    let max=0;
    const scale=pans.map(p=>Math.SQRT1_2/Math.cos((1+p)*Math.PI/4));
    for(let i=0;i<ref[0].length;i++){
     let x=ref[0][i];for(let k=0;k<stems.length;k++)x-=stems[k][0][i]*scale[k];
     max=Math.max(max,Math.abs(x));
    }
    return max;
   }
   function stereo(pair,pan){
    const coeff=Math.tan((1+pan)*Math.PI/4);let max=0;
    for(let i=0;i<pair[0].length;i++) max=Math.max(max,Math.abs(pair[1][i]-coeff*pair[0][i]));
    return max;
   }
   function measure(pair,a,b,midi){
    const win=.76*Math.min(b-a,1.6), start=a+((b-a)-win)*.5, p=at(start), q=at(start+win);
    const x=pair[0], stride=4, n=Math.ceil((q-p)/stride);
    const scores=[];
    for(let m=midi-3;m<=midi+3;m++){
     let re=0, im=0, weight=0;
     for(let j=0,i=p;i<q;i+=stride,j++){
      const w=.5-.5*Math.cos(2*Math.PI*j/n), f=2*Math.PI*h(m)*(i-p)/sr;
      re+=w*x[i]*Math.cos(f);im+=w*x[i]*Math.sin(f);weight+=w;
     }
     scores.push({midi:m,hz:h(m),amplitude:2*Math.hypot(re,im)/weight});
    }
    scores.sort((i,j)=>j.amplitude-i.amplitude);
    const {midi:found,hz,amplitude}=scores[0];
    ok(found===midi&&amplitude>.012&&amplitude>scores[1].amplitude*1.18,'native fundamental does not match fixed score', {a,b,midi,scores});
    return {midi:found,hz,amplitude,runnerUpRatio:amplitude/scores[1].amplitude};
   }
   function notePairInMix(pair,a,b,midi){
    // Both expected fundamentals must actually be nontrivial in the combined channel.
    // Windowed targeted projection; individual pitch correctness is separately checked on isolated stems.
    const p=at(a+.10),q=at(b-.10),step=4,n=Math.ceil((q-p)/step),x=pair[0];
    return midi.map(m=>{
     let re=0,im=0,w0=0;
     for(let i=p,j=0;i<q;i+=step,j++){
      const w=.5-.5*Math.cos(2*Math.PI*j/n), f=2*Math.PI*h(m)*(i-p)/sr;
      re+=w*x[i]*Math.cos(f);im+=w*x[i]*Math.sin(f);w0+=w;
     }
     const amp=2*Math.hypot(re,im)/w0;ok(amp>.015,'a simultaneous fundamental is missing from mixed PCM',[a,b,m,amp]);
     return {midi:m,hz:h(m),amplitude:amp};
    });
   }
   function silenceAndAttacks(pair,events,seconds,label){
    const union=[];
    for(const {start,end} of events){
     if(union.length&&union.at(-1)[1]>=start)union.at(-1)[1]=Math.max(end,union.at(-1)[1]);
     else union.push([start,end]);
    }
    let cursor=0, maximum=0;
    for(const [a,b] of union){
     // 2 samples permit AudioContext scheduling roundoff at exact integer-frame boundaries, not a musical pre-roll.
     maximum=Math.max(maximum,peak(pair,cursor,at(a)-2));
     ok(peak(pair,at(a),at(a+.010))>.002,'active sampled attack not present '+label,{a,b});
     ok(peak(pair,at(a+.012),at(b-.002))>.015,'empty non-rest musical window '+label,{a,b});
     cursor=at(b)+2;
    }
    maximum=Math.max(maximum,peak(pair,cursor));
    near(maximum,0,zero,'nonzero PCM in scored rest, pre-roll or release tail '+label);
    return {maximum,sectionCount:union.length+1,transportSample:at(seconds)};
   }
   function tuple(e){return [e.id,e.startTick,e.endTick,e.midi,e.kind,e.drum];}
   const out=[];
   for(const [id,design] of Object.entries(spec)){
    const tick=design.tick, seconds=48*Math.round(1000*tick)/1000, prefix=id[0], notes=design.notes.map(([a,b,m,k='strike'],i)=>[prefix+(i+1),a,b,m,k]);
    const c=publicMeta(id);eq([c.meter,c.bpm,c.tickMillis,c.barTicks,c.ticks,c.seconds],[design.meter,design.bpm,tick*1000,design.barTicks,48,seconds],'independent absolute clock');
    c.bars.forEach((bar,i)=>eq([bar.start,bar.end,bar.meter],[i*design.barTicks,(i+1)*design.barTicks,design.meter],'written measure boundary'));
    eq(c.score.map(e=>[e.id,e.start,e.end,e.midi,e.kind]),notes,'immutable master score before auditions');
    function draft(key){
     const x=design[key];
     return {assignments:Object.fromEntries(notes.map(([n],i)=>[n,x.bowls[i]])),changes:x.tunes.map(([drum,start,end,midi],i)=>({id:'p'+(i+1),drum,start,end,midi}))};
    }
    function choose(d,options){return auditionPlan(id,d,options);}
    function validateClock(p){
     eq(p.seconds,seconds,'constant transport duration');
     for(const e of p.events){
      near(e.start,e.startTick*tick,1e-10,'absolute audio start');near(e.end,e.endTick*tick,1e-10,'absolute audio hard damp');
      near(e.hz,h(e.midi),1e-9,'exact authored MIDI-to-frequency mapping');
     }
    }
    const ref=choose(emptyDraft(),{mode:'reference'});
    validateClock(ref);eq(ref.events.map(tuple),notes.map(n=>[...n,null]),'reference has no guessed bowl');
    const reference=await pcm(ref), refGuard=silenceAndAttacks(reference,ref.events,seconds,id+'/reference');
    near(stereo(reference,0),0,limit,'reference is centered in actual stereo PCM');
    const scorePeak=peak(reference);ok(scorePeak>.08&&scorePeak<.48,'healthy reference level and headroom',scorePeak);
    const refRoll=ref.events.find(e=>e.kind==='roll');
    const refPitch=measure(reference,ref.events[0].start,ref.events[0].end,notes[0][3]);
    const dyadStart=ref.events[4].start, mixRef=ref.events.filter(e=>e.start===dyadStart);
    eq(mixRef.length,2,'original reference retains both scored simultaneous voices');
    const compounds=notePairInMix(reference,mixRef[0].start,mixRef[0].end,mixRef.map(e=>e.midi));
    const checkpoint={id,meter:c.meter,bpm:c.bpm,seconds,boundaries:c.bars.map(x=>[x.start*tick,x.end*tick]),centerRefPanResidual:stereo(reference,0),refGuard,scorePeak,refPitch,compounds,valid:[],negative:[]};
    let previous;
    for(const key of ['A','B']){
     const d=draft(key), g=grade(id,d);ok(g.pass,'both actually distinct resource decisions grade valid',{id,key,g});
     for(let i=0;i<d.changes.length;i++)eq(g.changes[i].status,'applied','valid schedule was not projected into audio');
     const p=choose(d);validateClock(p);
     eq(p.events.map(tuple),notes.map((n,i)=>[...n,design[key].bowls[i]]),'alternate bowls preserve original master score notes and sound windows');
     const usingDraft=await pcm(choose(d,{mode:'reference'}));
     near(residual(reference,[usingDraft]),0,limit,'reference audio cannot disclose user bowl assignment');
     const mix=await pcm(p), stems=[];
     const guard=silenceAndAttacks(mix,p.events,seconds,id+'/'+key);
     for(const [i,drum] of bowls.entries()){
      const solo=choose(d,{drum});validateClock(solo);
      eq(solo.events.map(tuple),p.events.filter(e=>e.drum===drum).map(tuple),'exact per-bowl plan');
      const sound=await pcm(solo);stems.push(sound);
      near(stereo(sound,pans[i]),0,limit,'actual bowl stereo position '+drum);
      silenceAndAttacks(sound,solo.events,seconds,id+'/'+key+'/'+drum);
     }
     const full= residual(mix,stems), centered=centeredResidual(reference,stems);
     near(full,0,limit,'native full mix = signed sum of isolated unchanged bowls');
     near(centered,0,limit,'re-centering actual alternate stems yields source master sample by sample');
     const root=measure(stems[0],p.events[0].start,p.events[0].end,notes[0][3]);
     const heard=p.events.map(e=>measure(stems[bowls.indexOf(e.drum)],e.start,e.end,e.midi));
     eq(heard.map(x=>x.midi),notes.map(n=>n[3]),'all individually sampled durations/pitches from fixed score');
     const mixNow=p.events.filter(e=>e.start===mixRef[0].start);
     const dyad=notePairInMix(mix,mixNow[0].start,mixNow[0].end,mixNow.map(e=>e.midi));
     ok(mixNow.length===2&&mixNow[0].drum!==mixNow[1].drum,'two truly distinct bowls sustain simultaneously');
     const rollStem=stems[2];
     const rollEarly=measure(rollStem,refRoll.start,refRoll.start+1,refRoll.midi),rollLate=measure(rollStem,refRoll.end-1,refRoll.end,refRoll.midi);
     near(peak(rollStem,at(refRoll.end)+2,at(refRoll.end+.15)),0,0,'exact damping after held roll');
     const alternateDelta=previous?residual(previous,[mix]):null; if(previous)ok(alternateDelta>.015,'different bowl assignments should produce a genuine stereo comparison',alternateDelta);
     if(key==='A')previous=mix;
     checkpoint.valid.push({key,bowls:design[key].bowls,root,heard:heard.map(x=>x.midi),roll:{window:[refRoll.start,refRoll.end],early:rollEarly,late:rollLate},dyad,guard,full,centered,alternateDelta,peak:peak(mix)});
     for(const n of design.negatives.filter(n=>n.from===key)){
      const changed=draft(key);
      if(n.change)Object.assign(changed.changes[n.change[0]],n.change[1]);
      if(n.assignment)changed.assignments[notes[n.assignment[0]][0]]=n.assignment[1];
      const check=grade(id,changed), alt=choose(changed);validateClock(alt);
      ok(!check.pass&&n.errors.every(code=>check.issues.some(x=>x.code===code)),'specific authored false route was not rejected',{id,n,check});
      if(n.blocked)ok(check.changes.some(x=>x.id===n.blocked&&x.status==='blocked'),'invalid retune leaked into physical preview',{id,n,check});
      let unchangedMax=0;
      for(const [i,drum] of bowls.entries())if(drum!==n.affected){
       const solo=choose(changed,{drum}), baseline=p.events.filter(e=>e.drum===drum);
       eq(solo.events.map(tuple),baseline.map(tuple),'wrong resource on one bowl must preserve all other oscillator windows');
       if(n.assignment&&drum===n.assignment[1])ok(!solo.events.some(e=>e.id===notes[n.omit][0]),'busy bowl must not emit an impossible second note');
       unchangedMax=Math.max(unchangedMax,residual(await pcm(solo),[stems[i]]));
      }
      near(unchangedMax,0,limit,'wrong event must leave unrelated bowl PCM unchanged '+n.name);
      const affected=bowls.indexOf(n.affected), t=await pcm(choose(changed,{drum:n.affected}));
      const previousPitch=[];
      for(const [i,m] of [n.wrong,n.alsoWrong].filter(Boolean)){
       const [note,a,b]=notes[i], e=alt.events.find(e=>e.id===note);
       eq(e?.midi,m,'blocked retune retains previously established pitch, not wanted score pitch');
       previousPitch.push(measure(t,a*tick,b*tick,m));
      }
      let protectedResidual=null;
      if(n.protected!==undefined){
       const [note,a,b,orig]=notes[n.protected], guard=alt.events.find(e=>e.id===note);
       eq([guard?.startTick,guard?.endTick,guard?.midi,guard?.kind],[a,b,orig,'roll'],'blocked just-before-damp change cannot truncate/sweep sustaining roll');
       protectedResidual=residual(t,[stems[affected]],at(a*tick),at(b*tick));
       near(protectedResidual,0,limit,'entire protected roll is sample-equivalent under wrong tune');
      }
      if(n.omit!==undefined){
       const [note,a,b]=notes[n.omit], held=notes[n.retained][0];
       ok(alt.omissions.some(o=>o.id===note&&o.code==='busy-drum'&&o.other===held),'collision omission must remain truthful');
       near(peak(t,at(a*tick)+2,at(b*tick)-2),0,zero,'busy bowl loses only the impossible additional written note');
      }
      silenceAndAttacks(t,alt.events.filter(e=>e.drum===n.affected),seconds,id+'/'+n.name);
      checkpoint.negative.push({name:n.name,witnesses:n.errors,unchangedMax,protectedResidual,previousPitch});
     }
    }
    eq(publicMeta(id).score.map(e=>[e.id,e.start,e.end,e.midi,e.kind]),notes,'wrong edits never mutate master');
    let rejected=false;try{choose(emptyDraft(),{mode:'reference',drum:'32'});}catch(e){rejected=e instanceof TypeError;}
    ok(rejected,'reference cannot masquerade as an assigned bowl preview');
    out.push(checkpoint);
   }
   return {sampleRate:sr,scope:'native offline original synthetic audio only',cases:out};
  },specs);
  assert.deepEqual(offsite,[]);
  assert(requests.length>=3&&requests.every(x=>x.startsWith(host+'/')),'Only allowlisted local module requests.');
  console.log(JSON.stringify({engine,version:b.version(),sha:Object.fromEntries([...bytes].map(([f,x])=>[f,createHash('sha256').update(x).digest('hex')])),...report,offsite:0},null,2));
 }finally{if(b)await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
