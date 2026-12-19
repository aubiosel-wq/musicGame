'use strict';
// Independent native 48 kHz stereo oracle. Original authored source coordinates
// below are not read from product metadata, graded answer, or a reference plan.
const fsp=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {createServer}=require('node:http'),{once}=require('node:events'),{createHash}=require('node:crypto');
const pw=require('playwright'),tree=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
const engine=process.env.QA_BROWSER||'chromium',exe=process.env.BROWSER_EXECUTABLE||undefined;
const filenames=['fugue-answer-atelier-model.js','fugue-answer-atelier-audio.js'];
const signed={
 guide:{ms:250,ticks:24,entry:8,carryEntry:18,kind:'tonal',witness:0,foil:74,interval:12,foilInterval:14,
  s:[[0,2,67],[2,3,64],[3,4,65],[4,6,62],[6,10,60]],
  b:[[8,10,72],[10,11,71],[11,12,72],[12,14,69],[14,16,67]],
  r:[[16,18,79],[18,19,76],[19,20,77],[20,22,74],[22,24,72]],
  q:[[10,11,55],[11,13,57],[13,14,60],[14,16,59]],q2:[64,57,62,64],
  cq:[[18,19,60],[19,21,62],[21,22,65],[22,24,64]]},
 transfer:{ms:300,ticks:18,entry:6,carryEntry:13,kind:'real',witness:'none',foil:72,interval:7,foilInterval:5,
  s:[[0,1,67],[1,2,71],[2,3,69],[3,4,66],[4,7,67]],
  b:[[6,7,74],[7,8,78],[8,9,76],[9,10,73],[10,12,74]],
  r:[[12,13,79],[13,14,83],[14,15,81],[15,16,78],[16,18,79]],
  q:[[7,8,62],[8,9,61],[9,11,66],[11,12,67]],q2:[66,61,66,59],
  cq:[[13,14,67],[14,15,66],[15,17,71],[17,18,72]]}
};
(async()=>{
 assert.ok(['chromium','webkit'].includes(engine));
 const files=await Promise.all(filenames.map(async n=>[n,await fsp.readFile(path.join(tree,'src',n))])),bytes=new Map(files);
 const server=createServer((req,res)=>{
  if(req.method!=='GET')return res.writeHead(405).end();
  if(req.url==='/')return res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>M208 signed native fugue audio fixture</title>');
  const b=bytes.get(req.url.slice(1));return b?res.writeHead(200,{'content-type':'text/javascript'}).end(b):res.writeHead(404).end();
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');const url='http://127.0.0.1:'+server.address().port+'/';
 let browser;
 try{
  browser=await pw[engine].launch({...(exe?{executablePath:exe}:{}),...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
  const p=await browser.newPage(),errors=[],requests=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>requests.push([r.method(),r.url()]));
  await p.route('**/*',r=>r.request().url().startsWith(url)?r.continue():(errors.push('outside '+r.request().url()),r.abort()));
  await p.goto(url);
  const result=await p.evaluate(async signed=>{
   const M=await import('/fugue-answer-atelier-model.js'),{renderFugueAnswer}=await import('/fugue-answer-atelier-audio.js');
   const SR=48000,MP=48,bus=.75,eps=1.5e-7;
   const voices={a:{w:[.79,.16,.05],pan:-.27},b:{w:[.67,.25,.08],pan:.02},c:{w:[.71,.12,.17],pan:.27}};
   const gains={subject:.094,answer:.091,counter:.077,carry:.077,return:.088};
   function ok(v,t,d){if(!v)throw Error(t+' '+JSON.stringify(d));}
   function near(v,e,t,d){ok(Number.isFinite(v)&&Math.abs(v-e)<=t,d,[v,e,t]);}
   function same(a,b,s){ok(JSON.stringify(a)===JSON.stringify(b),s,[a,b]);}
   const hz=m=>440*2**((m-69)/12), fr=ms=>Math.round(MP*ms);
   function draft(id,f,{foil=false,entryMove=0,carryMove=0,shift=5,alternate=false}={}){
    let d=M.newDraft(id);
    d=M.put(id,d,{kind:'answer-kind',answerKind:f.kind});
    d=M.put(id,d,{kind:'witness',witness:f.witness});
    d=M.put(id,d,{kind:'entry',lane:'answer',at:f.entry+entryMove});
    d=M.put(id,d,{kind:'entry',lane:'carry',at:f.carryEntry+carryMove});
    d=M.put(id,d,{kind:'carry-shift',semitones:shift});
    for(const [i,row] of f.b.entries())d=M.put(id,d,{kind:'pitch',lane:'answer',slot:i,midi:foil&&i===0?f.foil:row[2]});
    for(const [i,row] of f.q.entries())d=M.put(id,d,{kind:'pitch',lane:'counter',slot:i,midi:alternate?f.q2[i]:row[2]});
    return d;
   }
   function rows(f,part,opt={}){
    const all=[];
    for(const [prefix,source,line,role,table] of [
     ['s','s','a','subject',f.s],['b','s','b','answer',f.b],['q','q','a','counter',f.q],
     ['cq','q','b','carry',f.cq],['r','s','c','return',f.r]
    ])for(const [[start,finish,original],i] of table.map((r,i)=>[r,i])){
     if(opt.fixedOnly&&['answer','counter','carry'].includes(role))continue;
     if(part!=='all'&&part!==line&&part!==role)continue;
     const t=role==='answer'?(opt.entryMove||0):role==='carry'?(opt.carryMove||0):0;
     const midi=role==='answer'&&opt.foil&&i===0?f.foil:
      role==='counter'&&opt.alternate?f.q2[i]:
      role==='carry'?(opt.alternate?f.q2[i]+(opt.shift??5):original+(opt.shift??5)-5):original;
     all.push({id:prefix+i,sourceId:source+i,line,role,at:start+t,end:finish+t,midi});
    }
    return all.filter(x=>x.end<=f.ticks).sort((a,b)=>a.at-b.at||a.line.localeCompare(b.line,'en')||a.id.localeCompare(b.id,'en'));
   }
   function peak(x,subtract=[],start=0,end=x[0].length){
    let v=0;for(let ch=0;ch<x.length;ch++)for(let i=start;i<end;i++){
     let y=x[ch][i];for(const a of subtract)y-=a[ch][i];v=Math.max(v,Math.abs(y));
    }return v;
   }
   function dft(s,a,b,f){
    let re=0,im=0,z=0;for(let i=a;i<b;i++){const n=i-a,w=.5-.5*Math.cos(2*Math.PI*n/(b-a-1)),x=2*Math.PI*f*n/SR;
     re+=w*s[i]*Math.cos(x);im+=w*s[i]*Math.sin(x);z+=w;}
    return 2*Math.hypot(re,im)/z;
   }
   function rms(s,a,b){let sum=0;for(let i=a;i<b;i++)sum+=s[i]**2;return Math.sqrt(sum/(b-a));}
   function spectrum(x,row,f,window=[row.at*f.ms+36,row.end*f.ms-42]){
    const color=voices[row.line],expected=color.w.map(v=>bus*gains[row.role]*v*Math.cos((1+color.pan)*Math.PI/4));
    const data=expected.map((_,h)=>dft(x[0],fr(window[0]),fr(window[1]),hz(row.midi)*(h+1)));
    for(const [i,v] of data.entries())near(v,expected[i],.0004,'actual signed line/role pitch and harmonic gain');
    return data;
   }
   async function render(id,f,d,part='all',opt={}){
    const desired=rows(f,part,opt),plan=M.auditionPlan(id,d,{part});
    same([plan.caseId,plan.part,plan.stepMs,plan.durationMs,plan.seconds],
     [id,part,f.ms,f.ms*f.ticks,f.ms*f.ticks/1000],id+' exact common score transport');
    same(plan.events.map(e=>[e.id,e.sourceId,e.line,e.role,e.midi,e.at,e.endTick,e.length,e.startMs,e.endMs,e.start,e.end,e.gain]),
     desired.map(r=>[r.id,r.sourceId,r.line,r.role,r.midi,r.at,r.end,r.end-r.at,r.at*f.ms,r.end*f.ms,r.at*f.ms/1000,r.end*f.ms/1000,gains[r.role]]),
     id+' exact authored pitch and score clock, original IDs carried into new line only where intended');
    const expectedFrames=fr(f.ms*f.ticks);
    const ctx=new OfflineAudioContext(2,expectedFrames+96,SR),obs=[],pan=[];
    const osc=ctx.createOscillator.bind(ctx),panner=ctx.createStereoPanner.bind(ctx);
    ctx.createStereoPanner=()=>{const x=panner();pan.push(x);return x;};
    ctx.createOscillator=()=>{
     const x=osc(),f=x.frequency.setValueAtTime.bind(x.frequency),start=x.start.bind(x),stop=x.stop.bind(x),e={};
     obs.push(e);
     x.frequency.setValueAtTime=(v,t)=>{e.freq=v;e.t=t;return f(v,t);};
     x.start=t=>{e.on=t;return start(t);};x.stop=t=>{e.off=t;return stop(t);};
     return x;
    };
    const graph=renderFugueAnswer(ctx,plan,0),wav=await ctx.startRendering();graph.release();
    const x=[wav.getChannelData(0),wav.getChannelData(1)];
    same([wav.length,wav.sampleRate,wav.numberOfChannels,obs.length,pan.length],[expectedFrames+96,48000,2,3*desired.length,3],'native render shape, oscillator and panner counts');
    for(const [i,line] of ['a','b','c'].entries())near(pan[i].pan.value,voices[line].pan,1e-7,'signed stable pan '+line);
    for(const [i,n] of desired.entries())for(let h=1;h<=3;h++){
     const s=obs[i*3+h-1],start=n.at*f.ms/1000,end=n.end*f.ms/1000;
     near(s.freq,h*hz(n.midi),1e-8,'native physical partial MIDI');
     near(s.on,start,1e-9,'actual native oscillator starts at score coordinate');
     near(s.t,start,1e-9,'native timed pitch follows corrected score');
     near(s.off,end+.001,1e-9,'native guard ends after envelope, not another note');
    }
    near(peak(x,[],expectedFrames),0,0,'no tail outside common score');
    // Interval union removes adjacency/overlap as a silence requirement while
    // enforcing exact PCM silence in genuine gaps and on the quiet leading span.
    let end=0;
    for(const y of desired){
     const s=fr(y.at*f.ms),z=fr(y.end*f.ms);
     if(s>end)near(peak(x,[],end,s),0,0,'silence in real open score window');
     end=Math.max(end,z);
    }
    near(peak(x,[],end),0,0,'exact silence after final expected envelope');
    if(desired.length&&new Set(desired.map(q=>q.line)).size===1){
     const v=voices[desired[0].line].pan,c=Math.tan((1+v)*Math.PI/4);let residual=0;
     for(let i=0;i<x[0].length;i++)residual=Math.max(residual,Math.abs(x[1][i]-x[0][i]*c));
     near(residual,0,eps,'isolated line signed native pan ratio');
    }
    return {x,plan,desired,obs};
   }
   const facts=[];
   for(const [id,f] of Object.entries(signed)){
    const clean=draft(id,f),alternate=draft(id,f,{alternate:true}),bad=draft(id,f,{foil:true}),
     answerLate=draft(id,f,{entryMove:1}),carryEarly=draft(id,f,{carryMove:-1}),carryWrong=draft(id,f,{shift:7});
    const g=M.grade(id,clean),g2=M.grade(id,alternate),gb=M.grade(id,bad),ga=M.grade(id,answerLate),gc=M.grade(id,carryEarly),gr=M.grade(id,carryWrong);
    ok(g.pass&&g2.pass&&!g.hearingVerified&&!g.performanceMeasured,'two valid counter drafts, no human claim',[g.checks,g2.checks]);
    ok(!gb.pass&&!gb.checks.answerPitches&&!gb.checks.tonicHandoff,'wrong answer same note count but wrong musical overlap',gb.checks);
    ok(!ga.pass&&!ga.checks.answerEntry&&!gc.pass&&!gc.checks.carryTiming&&!gr.pass&&!gr.checks.carryRegister,'independent timeline and shift error planes',[ga.checks,gc.checks,gr.checks]);
    same([g.answer.onsetInterval,gb.answer.onsetInterval],[f.interval,f.foilInterval],'tonic-in-context answer discrimination');
    same([g.answer.actualAlteredSlots,g.answer.witness],[id==='guide'?[0]:[],f.witness],'signed classification witness');
    const mix=await render(id,f,clean),A=await render(id,f,clean,'a'),B=await render(id,f,clean,'b'),C=await render(id,f,clean,'c'),
     ans=await render(id,f,clean,'answer'),q=await render(id,f,clean,'counter'),carry=await render(id,f,clean,'carry');
    const sums={all:peak(mix.x,[A.x,B.x,C.x]),splitB:peak(B.x,[ans.x,carry.x])};
    near(sums.all,0,eps,'actual three-line mix equals physically audible stems');near(sums.splitB,0,eps,'same B line contains answer plus carries, not another voice');
    const hold=A.desired.find(n=>n.id==='s4'),edge=f.entry*f.ms,around=[edge-71,edge+71],
     keep=spectrum(A.x,hold,f,around),sustain=rms(A.x[0],fr(edge-8),fr(edge+8));
    ok(hold.at<f.entry&&f.entry<hold.end,'native fixed tonic spans actual answer entry',hold);
    same(A.obs.filter(v=>Math.abs(v.on-edge/1000)<1e-10).length,0,'no reattack at answer handoff, even with current Q present');
    ok(sustain>.022,'native held tonic continues through another line entrance',sustain);
    const staticA=await render(id,f,M.newDraft(id),'a',{fixedOnly:true});
    near(peak(A.x,[staticA.x,q.x]),0,eps,'A contains original held subject plus independent authored Q');
    const badAns=await render(id,f,bad,'answer',{foil:true}),fixedA=await render(id,f,bad,'a',{foil:true}),fixedC=await render(id,f,bad,'c',{foil:true});
    same(badAns.desired.length,ans.desired.length,'same number of actual answer attacks');
    const boundary=fr(f.b[0][1]*f.ms),first=fr(f.entry*f.ms);
    const answerDelta=peak(badAns.x,[ans.x],first,boundary);
    ok(answerDelta>.025,'wrong indicated real/tonal first event changes actual audible pitch',answerDelta);
    near(peak(badAns.x,[ans.x],boundary),0,eps,'sole first note error leaves every later gate and waveform unchanged');
    near(peak(A.x,[fixedA.x]),0,eps,'bad B answer cannot rewrite A tonic/subject/Q');
    near(peak(C.x,[fixedC.x]),0,eps,'bad B answer cannot rewrite C subject');
    const a0=ans.desired[0],b0=badAns.desired[0];
    const pitchBefore=spectrum(ans.x,a0,f),pitchFoil=spectrum(badAns.x,b0,f);
    const late=await render(id,f,answerLate,'answer',{entryMove:1}),early=await render(id,f,carryEarly,'carry',{carryMove:-1}),
     wrong=await render(id,f,carryWrong,'carry',{shift:7});
    same(late.desired.map((x,i)=>[x.at-ans.desired[i].at,x.end-ans.desired[i].end,x.midi]),ans.desired.map(x=>[1,1,x.midi]),'same B score is physically one written cell late');
    same(early.desired.map((x,i)=>[x.at-carry.desired[i].at,x.end-carry.desired[i].end,x.midi]),carry.desired.map(x=>[-1,-1,x.midi]),'all four Q transfer notes are physically one cell early');
    const c0=fr(f.carryEntry*f.ms),e0=fr((f.carryEntry-1)*f.ms),cend=fr((f.ticks-1)*f.ms);
    near(peak(late.x,[],first,first+fr(f.ms)),0,0,'late answer really has no audio in its intended first cell');
    ok(peak(ans.x,[],first,first+fr(f.ms))>.025,'proper onset has sound in that same cell');
    near(peak(carry.x,[],e0,c0),0,0,'correct carry silent before intended entry');
    ok(peak(early.x,[],e0,c0)>.025,'early carry leaves its own first actual note in the incorrect window');
    near(peak(early.x,[],cend),0,0,'one-cell early carry also genuinely ends one cell early');
    ok(peak(carry.x,[],cend)>.025,'correct carry retains final sound in last cell');
    const earlyC=await render(id,f,carryEarly,'c',{carryMove:-1});
    near(peak(C.x,[earlyC.x]),0,eps,'carry launch edits do not move C');
    const earlyA=await render(id,f,carryEarly,'a',{carryMove:-1});
    near(peak(A.x,[earlyA.x]),0,eps,'carry launch edits do not move A');
    const wrongDelta=peak(wrong.x,[carry.x],c0);
    ok(wrongDelta>.025,'wrong transfer register is an audible change',wrongDelta);
    const wrongC=await render(id,f,carryWrong,'c',{shift:7});
    near(peak(C.x,[wrongC.x]),0,eps,'wrong transfer register cannot change C');
    const recovered=[];for(const [i,z] of q.desired.entries()){
     const y=carry.desired[i],w=wrong.desired[i];
     same([y.sourceId,y.line,y.midi-z.midi,y.end-y.at,w.midi-z.midi],
      [z.id,'b',5,z.end-z.at,7],'same Q identity and relative duration, actual moved register and rail');
     recovered.push({sourceId:z.id,oldMidi:z.midi,newMidi:y.midi,originalTiming:[z.at,z.end],carriedTiming:[y.at,y.end],
      originalAmplitudes:spectrum(q.x,z,f),carryAmplitudes:spectrum(carry.x,y,f),wrongAmplitudes:spectrum(wrong.x,w,f)});
    }
    const altQ=await render(id,f,alternate,'counter',{alternate:true}),altCarry=await render(id,f,alternate,'carry',{alternate:true});
    ok(peak(altQ.x,[q.x])>.025&&peak(altCarry.x,[carry.x])>.025,'alternate valid composition makes original and downstream carry audibly different');
    facts.push({id,frames:fr(f.ticks*f.ms),counts:{all:mix.desired.length,A:A.desired.length,B:B.desired.length,C:C.desired.length},
     hold:{midi:hold.midi,atMs:hold.at*f.ms,endMs:hold.end*f.ms,acrossMs:edge,rms:sustain,harmonics:keep,noSecondNativeAttack:true},
     interface:{validInterval:f.interval,wrongInterval:f.foilInterval,midi:[a0.midi,b0.midi],spectra:[pitchBefore,pitchFoil],answerDelta},
     sums,wrongDelta,identities:{earlyC:peak(C.x,[earlyC.x]),earlyA:peak(A.x,[earlyA.x]),badAnswerA:peak(A.x,[fixedA.x]),badAnswerC:peak(C.x,[fixedC.x])},
     carried:recovered,oneCellMs:f.ms,lateAnswerSilence:true,earlyCarryRealAudioAndEndsEarly:true});
   }
   return facts;
  },signed);
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests.map(([m,u])=>[m,u.slice(url.length)]).sort(),['',...filenames].map(n=>['GET',n]).sort());
  console.log(JSON.stringify({engine,version:browser.version(),hashes:Object.fromEntries(files.map(([name,buf])=>[name,createHash('sha256').update(buf).digest('hex')])),
   scope:'Independent synthetic three-line score/PCM evidence; no human hearing, physical or historical generalization claim.',result},null,2));
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
