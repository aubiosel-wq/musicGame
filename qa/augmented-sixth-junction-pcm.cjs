'use strict';
// Independent voice-leading and native stereo PCM fixture; no media, dependency install or files written.
// QA_STATIC_DIR selects a production build. QA_TREE keeps the older project/src override.
// QA_BROWSER and BROWSER_EXECUTABLE can select the installed engine and its executable.
const PW=require('playwright'),fs=require('node:fs/promises'),path=require('node:path'),{createServer}=require('node:http'),{once}=require('node:events'),{createHash}=require('node:crypto'),assert=require('node:assert/strict');
const E=process.env.QA_BROWSER||'chromium',built=process.env.QA_STATIC_DIR||null,tree=process.env.QA_TREE||null;
const moduleRoot=value=>{const root=path.resolve(value);return path.basename(root)==='src'?root:path.join(root,'src');};
const files=new Set(['augmented-sixth-junction-audio.js','augmented-sixth-junction-model.js']);
const originals={
 guide:{
  ger:[['A♭2','E♭3','C4','F♯4'],['G2','E♭3','C4','G4'],['G2','D3','B3','G4']],
  gerOther:[['A♭2','C4','E♭4','F♯4'],['G2','C4','E♭4','G4'],['G2','B3','D4','G4']],
  it:[['A♭2','C3','C4','F♯4'],null,['G2','D3','B3','G4']],
  fr:[['A♭2','D3','C4','F♯4'],null,['G2','D3','B3','G4']],
  frOther:[['A♭2','C4','D4','F♯4'],null,['G2','B3','D4','G4']],
 },
 transfer:{
  ger:[['D♭3','F4','A♭4','B4'],['C3','F4','A♭4','C5'],['C3','E4','G4','C5']],
  gerOther:[['D♭3','A♭3','F4','B4'],['C3','A♭3','F4','C5'],['C3','G3','E4','C5']],
  it:[['D♭3','F3','F4','B4'],null,['C3','G3','E4','C5']],
  fr:[['D♭3','G3','F4','B4'],null,['C3','G3','E4','C5']],
  frOther:[['D♭3','F4','G4','B4'],null,['C3','E4','G4','C5']],
 },
};

// Independent signed original numeric pitches, in absolute bass/tenor/alto/soprano order.
const corpus={
 guide:{times:[0,.86,1.59,2.70], varieties:{
  ger:[[44,51,60,66],[43,51,60,67],[43,50,59,67]],
  gerOther:[[44,60,63,66],[43,60,63,67],[43,59,62,67]],
  it:[[44,48,60,66],[43,50,59,67],[43,50,59,67]],
  fr:[[44,50,60,66],[43,50,59,67],[43,50,59,67]],
  frOther:[[44,60,62,66],[43,59,62,67],[43,59,62,67]],
 },pair:'tenor',other:'alto'},
 transfer:{times:[0,.74,1.62,2.84], varieties:{
  ger:[[49,65,68,71],[48,65,68,72],[48,64,67,72]],
  gerOther:[[49,56,65,71],[48,56,65,72],[48,55,64,72]],
  it:[[49,53,65,71],[48,55,64,72],[48,55,64,72]],
  fr:[[49,55,65,71],[48,55,64,72],[48,55,64,72]],
  frOther:[[49,65,67,71],[48,64,67,72],[48,64,67,72]],
 },pair:'alto',other:'tenor'},
};
(async()=>{
 assert.ok(['chromium','webkit','firefox'].includes(E),'Unsupported QA_BROWSER');
 const src=await fs.realpath(moduleRoot(built||tree||path.join(__dirname,'..')));
 if(built&&tree)assert.equal(await fs.realpath(moduleRoot(tree)),src,'QA_STATIC_DIR and QA_TREE disagree');
 // Hash the same frozen module bytes actually delivered to the two imports.
 const modules=new Map(await Promise.all([...files].map(async file=>[file,await fs.readFile(path.join(src,file))])));
 const sha=Object.fromEntries([...modules].map(([file,bytes])=>[file,createHash('sha256').update(bytes).digest('hex')]));
 const server=createServer((q,r)=>{
  const name=new URL(q.url,'http://127.0.0.1').pathname.slice(1);
  if(q.method!=='GET')return r.writeHead(405).end();
  if(!name)return r.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Local augmented-sixth native sample test</title>');
  const bytes=modules.get(name);
  if(!bytes)return r.writeHead(404).end();
  r.writeHead(200,{'content-type':'text/javascript','content-length':bytes.length,'cache-control':'no-store'}).end(bytes);
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');const host='http://127.0.0.1:'+server.address().port;let b;
 try{
  b=await PW[E].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(E==='chromium'?{args:['--disable-dev-shm-usage']}:{}),
  });
  const p=await b.newPage(),offsite=[],requests=[];
  p.on('request',r=>requests.push(r.url()));
  await p.route(/^https?:\/\//,r=>{if(r.request().url().startsWith(host+'/'))return r.continue();offsite.push(r.request().url());return r.abort();});
  await p.goto(host+'/');
  const {results,native}=await p.evaluate(async({bank,originals})=>{
   const {renderAugmented}=await import('/augmented-sixth-junction-audio.js');
   const {CASES,VOICES,draft,grade,auditionPlan,pitchOptions}=await import('/augmented-sixth-junction-model.js');
const restrict=(b,m)=>{if(!b)throw Error(m);};
function factory(id,key){
 const c=CASES[id], rows=originals[id][key], d=draft(), ger=key.startsWith('ger');
 d.family=ger?'german':key==='it'?'italian':'french';d.route=ger?'cad64':'direct';
 for(const [i,k] of ['aug','bridge','dominant'].entries())if(rows[i])d[k]=Object.fromEntries(VOICES.map((v,j)=>[v,rows[i][j]]));
 const report=grade(c,d);restrict(report.pass,'declared legal score did not pass: '+JSON.stringify({id,key,report}));
 if(ger){
  const which=(id==='guide')===(key==='ger')?'tenor':'alto', foil={...d,route:'direct',bridge:draft().bridge},probe=grade(c,foil);
  const match=report.analysis.directFifths.find(f=>f.pair.join(',')==='bass,'+which);
  restrict(!report.analysis.fifths.length&&match&&match.motion.join(',')==='-1,-1'&&match.intervalBefore===match.intervalAfter&&match.intervalBefore%12===7,'direct vs strict local rule mismatch '+id+':'+key);
  restrict(!probe.pass&&probe.issues.some(x=>x.code==='parallel-fifths'&&x.pair.join(',')==='bass,'+which)&&probe.issues.some(x=>x.code==='classroom-route'),'truthful direct comparison must not certify as accepted German path');
 }
 const alias=id==='guide'?'G♭4':'C♭5',other={...d,aug:{...d.aug,soprano:alias}},bad=grade(c,other);
 restrict(!bad.pass&&bad.issues.some(x=>x.code==='enharmonic-spelling'&&x.voice==='soprano'),'actual enharmonic equivalence is not spelling credit');
 restrict(pitchOptions(c,'soprano').some(x=>x.note===alias)&&pitchOptions(c,'soprano').some(x=>x.note===d.aug.soprano),'shelf must offer both competing spellings');
 const missing={...d,dominant:{...d.dominant,alto:null}},missingPlan=auditionPlan(c,missing,{voices:['alto']});
 restrict(!missingPlan.events.some(x=>x.start>=c.times[2]||x.end>c.times[2]),'draft audio cannot silently fill a missing ending alto');
 return {plan(mode,voices){return auditionPlan(c,d,{mode:mode==='direct'?'direct-compare':'written',voices});},
   alias:auditionPlan(c,other,{voices:['soprano']}),aliasAll:auditionPlan(c,other),missingPlan,aliasText:alias,referenceText:d.aug.soprano};
}

   const sr=48000,origin=.043,tail=.072, voices=['bass','tenor','alto','soprano'],pan=[-.30,-.10,.10,.30];
   const native={buffers:0,stereoSampleWords:0};
   const ok=(on,label,data)=>{if(!on)throw Error(label+(data===undefined?'':': '+JSON.stringify(data)));};
   const eq=(x,y,label)=>ok(JSON.stringify(x)===JSON.stringify(y),label,[x,y]);
   const near=(x,y,t,l)=>ok(Math.abs(x-y)<=t,l,[x,y,t]);
   const h=m=>440*2**((m-69)/12), at=t=>Math.round(sr*(origin+t));
   // Synthetic numeric check uses the contract fixtures if production model isn't present.
   function hand(times,chords,list){
    const events=[];
    for(const [i,voice] of voices.entries())if(list.includes(voice)){
     let last;
     for(let j=0;j<chords.length;j++){
      const midi=chords[j][i];
      if(last?.midi===midi){last.end=times[j+1];continue;}
      last={voice,start:times[j],end:times[j+1],midi,hz:h(midi),kind:'tone'};events.push(last);
     }
    }
    return {seconds:times.at(-1),events:events.sort((a,b)=>a.start-b.start||voices.indexOf(a.voice)-voices.indexOf(b.voice))};
   }
   function project(plan,list=voices){return {seconds:plan.seconds,events:plan.events.filter(e=>list.includes(e.voice))};}
   async function render(plan){
    const frames=Math.ceil(sr*(origin+plan.seconds+tail));
    const ctx=new OfflineAudioContext(2,frames,sr),g=renderAugmented(ctx,plan,origin);
    const b=await ctx.startRendering();g.release();
    eq([b.sampleRate,b.numberOfChannels,b.length],[sr,2,frames],'actual native offline output format');
    native.buffers++;native.stereoSampleWords+=b.numberOfChannels*b.length;
    return [b.getChannelData(0),b.getChannelData(1)];
   }
   function delta(a,rest){
    let s=0,max=0;
    for(let k=0;k<2;k++)for(let i=0;i<a[k].length;i++){
     let x=a[k][i];for(const b of rest)x-=b[k][i];s+=x*x;max=Math.max(max,Math.abs(x));
    }
    return [max,Math.sqrt(s/(a.length*a[0].length))];
   }
   function peak(a,from=0,to=a[0].length){
    let x=0;for(let ch=0;ch<2;ch++)for(let i=from;i<Math.min(to,a[ch].length);i++)x=Math.max(x,Math.abs(a[ch][i]));return x;
   }
   function stereo(a,k){
    let max=0;const factor=Math.tan((k+1)*Math.PI/4);
    for(let i=0;i<a[0].length;i++)max=Math.max(max,Math.abs(a[1][i]-factor*a[0][i]));
    return max;
   }
   function spectrum(a,t0,t1,midi){
    const x=a[0],p=at(t0+.06),q=at(t1-.09),step=4, count=(q-p)/step;
    const scores=[];
    for(let m=midi-2;m<=midi+2;m++){
     let re=0,im=0,weights=0,f=h(m), k=.5,t=0;
     for(let i=p;i<q;i+=step,t++){
      const w=.5-.5*Math.cos(Math.PI*2*t/count),r=2*Math.PI*f*(i-p)/sr;
      re+=w*x[i]*Math.cos(r);im+=w*x[i]*Math.sin(r);weights+=w;
     }
     scores.push([m,Math.hypot(re,im)*2/weights]);
    }
    scores.sort((a,b)=>b[1]-a[1]);
    ok(scores[0][0]===midi&&scores[0][1]>.032&&scores[0][1]/scores[1][1]>2.3,'independent spectral peak heard at exact expected equal-tempered fundamental',{midi,t0,t1,scores});
    return scores[0][0];
   }
   function planParity(plan,want){
    near(plan.seconds,want.seconds,1e-9,'same total duration');
    const tuple=e=>[e.voice,e.start,e.end,e.midi,e.hz??h(e.midi)];
    const sort=(a,b)=>voices.indexOf(a[0])-voices.indexOf(b[0])||a[1]-b[1];
    const x=plan.events.map(tuple).sort(sort),y=want.events.map(tuple).sort(sort);
    eq(x.length,y.length,'exact note windows including common sustain (no phantom repeated notes)');
    x.forEach((q,i)=>{
     eq([q[0],q[3]],[y[i][0],y[i][3]],'voice and original MIDI');
     for(const j of [1,2,4])near(q[j],y[i][j],1e-8,'source/target onset, duration or frequency');
    });
   }
   const analyze=[];
   for(const [id,caseData] of Object.entries(bank)){
    const t=caseData.times,rows=caseData.varieties;
    for(const [variant,chords] of Object.entries(rows)){
     const fifth=variant==='ger'?caseData.pair:variant==='gerOther'?caseData.other:null;
     const full=hand(t,chords,voices),wrapped=factory(id,variant);
     const prod=(mode,list)=>wrapped.plan(mode,list);
     const ref=prod('written',voices);
     planParity(ref,full);
     const direct=prod('direct',voices);
     planParity(direct,hand(t,[chords[0],chords[2],chords[2]],voices));
     const outer=['bass','soprano'],o=prod('written',outer),opp=prod('direct',outer);
     planParity(o,project(ref,outer));planParity(opp,project(direct,outer));planParity(o,opp);
     const fullBuf=await render(ref),directBuf=await render(direct),stems={},foilStems={};
     for(const voice of voices){
      const solo=prod('written',[voice]),dsolo=prod('direct',[voice]);planParity(solo,project(ref,[voice]));planParity(dsolo,project(direct,[voice]));
      stems[voice]=await render(solo);foilStems[voice]=await render(dsolo);
     }
     const n0=voices.map((v,i)=>spectrum(stems[v],t[0],t[1],chords[0][i])),
      n1=voices.map((v,i)=>spectrum(stems[v],t[1],t[2],chords[1][i])),n2=voices.map((v,i)=>spectrum(stems[v],t[2],t[3],chords[2][i])),
      d0=voices.map((v,i)=>spectrum(foilStems[v],t[0],t[1],chords[0][i])),
      d1=voices.map((v,i)=>spectrum(foilStems[v],t[1],t[2],chords[2][i])),d2=voices.map((v,i)=>spectrum(foilStems[v],t[2],t[3],chords[2][i]));
     eq([n0,n1,n2],chords,'detected actual MIDI per role/segment');eq([d0,d1,d2],[chords[0],chords[2],chords[2]],'foil actual MIDI per role');
     const outerMoves=[n1[0]-n0[0],n1[3]-n0[3]],outerSpans=[n0[3]-n0[0],n1[3]-n1[0]];
     eq(outerMoves,[-1,1],'actual contrary semitones');eq(outerSpans,[22,24],'actual compound augmented sixth resolves to octave class');
     const fullError=delta(fullBuf,voices.map(v=>stems[v])),compareError=delta(directBuf,voices.map(v=>foilStems[v]));
     near(fullError[0],0,1.5e-7,'whole chord native mix equals its four isolated voices');
     near(compareError[0],0,1.5e-7,'comparison native mix equals its four isolated voices');
     const op=await render(o),ob=await render(opp),outerError=delta(op,[ob]);
     near(outerError[0],0,6e-8,'same real stereo two outer voices in both choices');
     let aliasEvidence=null;
     if(wrapped){
      const spelled=prod('written',['soprano']);planParity(wrapped.alias,spelled);
      const b=await render(wrapped.alias),s=await render(spelled),err=delta(b,[s]);
      near(err[0],0,8e-8,'audible equal-tempered alias does not certify harmonic spelling');
      planParity(wrapped.aliasAll,ref);
      const wholeAlias=delta(await render(wrapped.aliasAll),[fullBuf]);near(wholeAlias[0],0,8e-8,'same enharmonic whole audio is not same function');
      const missing=await render(wrapped.missingPlan);
      near(peak(missing,at(t[2])+2),0,0,'actual missing written voice stays completely silent across final interval');
      aliasEvidence={written:wrapped.referenceText,enharmonic:wrapped.aliasText,stereoDifference:err,wholeAlias,missingVoiceFinalSilent:true};
     }
     const ps=[];for(const [i,v] of voices.entries())ps.push(stereo(stems[v],pan[i]));
     ok(Math.max(...ps)<1e-7,'stereo placement consistent for independent voice roles',ps);
     near(peak(fullBuf,0,at(0)-2),0,0,'pre-roll silence');
     near(peak(fullBuf,at(t.at(-1))+2),0,0,'post-roll silence');
     const amplitude=peak(fullBuf);ok(amplitude>.06&&amplitude<.8,'audible and preserves headroom',amplitude);
     let realFifth=null;
     if(fifth){
      const i=voices.indexOf(fifth),src=chords[0],dst=chords[2],mid=chords[1],slots=['bass',fifth],
       distance=xs=>xs[i]-xs[0],srcF=distance(d0),directF=distance(d1),falseMotion=[d1[0]-d0[0],d1[i]-d0[i]],inBetween=distance(n1);
      ok(srcF%12===7&&directF===srcF&&falseMotion[0]===-1&&falseMotion[1]===-1,'direct sounding pair truly has consecutive perfect fifths in same voices',[srcF,directF,falseMotion]);
      ok(inBetween%12!==7&&distance(n2)%12===7,'genuine intervening cadential voicing breaks the fifth succession',[srcF,inBetween,distance(n2)]);
      eq(n0,d0,'source chord preserved');eq(n2,d2,'final V preserved');
      const sp=prod('written',slots),sd=prod('direct',slots);planParity(sp,project(ref,slots));planParity(sd,project(direct,slots));
      const nativePair=await render(sp),nativeDirect=await render(sd),difference=delta(nativePair,[nativeDirect]);
      ok(difference[0]>.05&&difference[1]>.01,'affected audible pair really changes at the same clock',difference);
      const pairAgainstStems=delta(nativePair,slots.map(k=>stems[k]));
      near(pairAgainstStems[0],0,1e-7,'actual strict pair is two same-pitch/time roles isolated, not re-synthesised a second route');
      realFifth={voice:fifth,soundingDirect:[srcF,directF],motion:falseMotion,soundingWithIntermediate:[srcF,inBetween,distance(dst)],
       difference,pairAgainstStems,when:[t[0],t[1],t[2]],sameSourceAndTarget:true};
     }
     analyze.push({id,variant,seconds:ref.seconds,events:[ref.events.length,direct.events.length],actualMidi:[n0,n1,n2],actualComparisonMidi:[d0,d1,d2],outerMoves,outerSpans,outerError,fullError,compareError,amplitude,ps,aliasEvidence,realFifth});
    }
   }
   return {results:analyze,native};
  },{bank:corpus,originals});
  assert.deepEqual(offsite,[]);assert.ok(requests.every(u=>u.startsWith(host+'/')&&!/\.(wav|mp3|flac|ogg)(?:[?#]|$)/.test(u)));
  assert.ok([...files].every(file=>requests.includes(host+'/'+file)),'both hashed modules must be used');
  const aliases=results.flatMap(x=>x.aliasEvidence?[x.aliasEvidence]:[]);
  assert.equal(aliases.length,results.length,'each accepted draft must have a rejected spelling foil');
  const summary={...native,cases:results.length,spellingFoils:aliases.length,
   parallelFifthFoils:results.filter(x=>x.realFifth).length,
   maxMixResidual:Math.max(...results.flatMap(x=>[x.fullError[0],x.compareError[0]])),
   maxSpellingResidual:Math.max(...aliases.flatMap(x=>[x.stereoDifference[0],x.wholeAlias[0]])),
  };
  assert.ok(Object.values(summary).every(Number.isFinite),'non-finite PCM receipt');
  console.log(JSON.stringify({engine:E,version:b.version(),built:Boolean(built),sha,sampleRate:48000,summary,results},null,2));
 }finally{if(b)await b.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);})
