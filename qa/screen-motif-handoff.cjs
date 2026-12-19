'use strict';
const A = require('node:assert/strict');
const pw = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createHash } = require('node:crypto');
const { resolve } = require('node:path');
const { parseHandoffMidi, nearHalfTick } = require('./screen-motif-handoff-parse.cjs');
const root=resolve(__dirname,'..');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||7033),origin='http://127.0.0.1:'+port;
const guide = {
  a: { notes:[55,58,60,57], start:2, instrument:'wood', starts:[360,720,1080,1800], duration:[180,180,180,360], program:12 },
  b: { notes:[66,69,71,68], start:4, instrument:'bow', starts:[4340,4860,5380,6420], duration:[260,260,260,520], program:40 },
};
const transfer = {
  a: { notes:[55,53,56,52], start:5, instrument:'felt', starts:[1100,1540,2420,2860], duration:[220,220,220,440], program:0 },
  b: { notes:[69,67,70,66], start:2, instrument:'glass', starts:[4690,5000,5620,5930], duration:[155,155,155,310], program:8 },
};
const hex=b=>createHash('sha256').update(b).digest('hex');
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});
 let browser;
 try {
  for(let i=0;i<120;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;
   if(i===119)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const errors=[], outsiders=[];
  async function setup(denied){
   const p=await browser.newPage({acceptDownloads:true,viewport:{width:320,height:650},hasTouch:true,reducedMotion:'reduce',
    ...(denied?{forcedColors:'active'}:{})});
   const q={downloads:0,page:p};p.on('download',()=>q.downloads++);
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();outsiders.push(r.request().url());return r.abort();});
   await p.addInitScript(denied=>{
    window.outputTrace={starts:0};
    const start=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(...a){outputTrace.starts++;return start.apply(this,a);};
    if(denied){HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=window.webkitAudioContext=undefined;}
   },denied);
   await p.goto(origin+'/screen-motif-atelier.html');
   await p.waitForFunction(()=>document.getElementById('sma-mode-note').textContent.includes('引导'));
   return q;
  }
  const f=(p,k)=>p.locator('#sma-'+k);
  async function edit(p,shot,field,val){
   if(await f(p,'shot').inputValue()!==shot)await f(p,'shot').selectOption(shot);
   if(await f(p,'field').inputValue()!==field)await f(p,'field').selectOption(field);
   await f(p,'value').selectOption(String(val));
   await f(p,'commit').press('Enter');
  }
  async function fill(p,d){
   for(const [shot,part] of Object.entries(d)){
    await edit(p,shot,'start',part.start);await edit(p,shot,'instrument',part.instrument);
    for(const [i,n] of part.notes.entries())await edit(p,shot,'n'+i,n);
   }
  }
  async function download(q,kind,name,touch=false){
   const {page:p}=q,x=f(p,'export-'+kind),n=q.downloads;
   const startCount=await p.evaluate(()=>outputTrace.starts);
   const event=p.waitForEvent('download');
   if(touch)await x.tap();else await x.press('Enter');
   const file=await event;
   A.equal(q.downloads,n+1);A.equal(file.suggestedFilename(),name);
   const stream=await file.createReadStream(),buffers=[];let size=0;
   for await(const b of stream){size+=b.length;A.ok(size<65000);buffers.push(b);}
   A.equal(await file.failure(),null);
   A.match(await f(p,'handoff-status').textContent(),/已请求下载/);
   A.equal(await p.evaluate(()=>outputTrace.starts),startCount);
   return Buffer.concat(buffers);
  }
  async function take(q,id,touch=false){
   const stem='screen-motif-'+id;
   return { midi:await download(q,'midi',stem+'.mid',touch),cues:await download(q,'cues',stem+'-cues.json',touch) };
  }
  function inspect(files,id,reference){
   const [conduct,...parts]=parseHandoffMidi(files.midi);
   const tempo=conduct.filter(e=>e.meta===81);
   A.equal(tempo.length,1);A.equal(tempo[0].tick,0);A.deepEqual(Array.from(tempo[0].payload),[7,161,32]);
   A.ok(conduct.every(e=>e.kind==='meta'));
   const marks=conduct.filter(e=>e.meta===6);
   A.equal(marks.length,16);
   const expectedMarks=id==='guide'
    ? [0,1210,1728,1728,2074,2074,2592,2765,3168,5664,6163,6163,6662,6662,7411,7661]
    : [0,2323,2746,2746,3168,3168,3590,3802,4205,5395,5693,5693,5990,5990,6437,6586];
   A.deepEqual(marks.map(e=>e.tick),expectedMarks);
   A.equal(marks.filter(e=>e.payload.toString('ascii').includes('required final attack')).length,4);
   for(const [i,voice] of Object.values(reference).entries()){
    const part=parts[i];
    const program=part.filter(n=>n.kind===12);
    A.deepEqual(program,[{kind:12,channel:i,tick:0,note:voice.program,velocity:null}]);
    const notes=part.filter(e=>e.kind===8||e.kind===9);
    A.equal(notes.length,8);
    for(let n=0;n<4;n++){
     const [on,off]=notes.slice(n*2,n*2+2);
     A.deepEqual([on.kind,on.note,on.channel,off.kind,off.note,off.channel],[9,voice.notes[n],i,8,voice.notes[n],i]);
     A.equal(on.velocity,80);A.equal(off.velocity,0);A.ok(off.tick>on.tick);
     A.ok(nearHalfTick(on.tick,voice.starts[n]),'start timestamp');
     A.ok(nearHalfTick(off.tick,voice.starts[n]+voice.duration[n]),'end timestamp');
    }
   }
   const json=JSON.parse(files.cues.toString('utf8'));
   A.equal(json.status,'practice-draft');A.equal(json.study,id);
   A.equal(json.label,'练习草稿');
   A.equal(json.schema,'OVT-SCREEN-MOTIF-CUES-v1');
   A.equal(json.timing.interSceneGapMs,420);
   A.ok(Array.isArray(json.scenes)&&json.scenes.length===2);
   for(const [i,part] of Object.values(reference).entries()){
    const shot=json.scenes[i], key=i?'b':'a';
    A.equal(shot.id,key);A.equal(shot.instrument.channel,i+1);
    A.equal(shot.instrument.gmProgramByte,part.program);
    A.equal(shot.instrument.id,part.instrument);
    A.deepEqual(shot.notes.map(n=>n.midi),part.notes);
    A.deepEqual(shot.notes.map(n=>n.startMs),part.starts);
    A.deepEqual(shot.notes.map(n=>n.durationMs),part.duration);
    A.deepEqual(shot.notes.map(n=>n.localStartMs),part.starts.map(t=>t-shot.startMs));
    A.equal(shot.requiredFinalAttack.endExclusive,true);
    A.equal(shot.finalAttack.startMs,part.starts[3]);
    A.equal(shot.enteredStartTick,part.start);
    A.ok(shot.notes.every(n=>nearHalfTick(n.midiOnTick,n.startMs)&&nearHalfTick(n.midiOffTick,n.endMs)));
   }
   A.ok(!['passed','ruleMatch','checks','modality','receipt','listened','learner','device'].some(k=>k in json));
   A.ok(json.scenes.every(s=>!Object.hasOwn(s,'checks')));
   return {midi:hex(files.midi),cues:hex(files.cues),json};
  }
  const q=await setup(false),p=q.page;
  A.ok(await f(p,'export-midi').isDisabled());A.ok(await f(p,'export-cues').isDisabled());
  A.equal(q.downloads,0);
  await fill(p,guide);
  A.match(await f(p,'handoff-preview').textContent(),/尚未做软件核对/);
  await f(p,'export-midi').dispatchEvent('click');
  A.equal(q.downloads,0,'synthetic click must not start a download');
  const due=inspect(await take(q,'guide'),'guide',guide);
  await f(p,'play-both').press('Enter');await p.waitForFunction(()=>!document.getElementById('sma-check').disabled,null,{timeout:25000});
  await f(p,'check').press('Enter');
  A.equal(await f(p,'result').getAttribute('data-modality'),'audio');
  A.match(await f(p,'handoff-preview').textContent(),/声音版软件核对/);
  const re=inspect(await take(q,'guide'),'guide',guide);
  A.deepEqual([re.midi,re.cues],[due.midi,due.cues]);
  await edit(p,'a','start',1);
  A.match(await f(p,'handoff-preview').textContent(),/尚未做软件核对/);
  const wrong={...guide,a:{...guide.a,start:1,starts:guide.a.starts.map(t=>t-180)}};
  const revision=inspect(await take(q,'guide'),'guide',wrong);
  A.equal(revision.json.scenes[0].finalAttack.startMs,1620);
  A.notEqual(revision.midi,due.midi);A.notEqual(revision.cues,due.cues);
  A.equal(q.downloads,6);

  const w=await setup(true),t=w.page;
  await t.locator('[data-study="transfer"]').press('Enter');A.ok(await f(t,'fallback').isVisible());
  A.ok(await f(t,'export-midi').isDisabled());A.equal(w.downloads,0);
  await f(t,'visual-only').check();await fill(t,transfer);
  const got=inspect(await take(w,'transfer',true),'transfer',transfer);
  await f(t,'play-both').press('Enter');await t.waitForFunction(()=>!document.getElementById('sma-check').disabled,null,{timeout:25000});
  await f(t,'check').press('Enter');
  A.equal(await f(t,'result').getAttribute('data-modality'),'visual');
  A.match(await f(t,'handoff-preview').textContent(),/仅谱面与画面软件核对/);
  const copied=inspect(await take(w,'transfer',true),'transfer',transfer);
  A.deepEqual([got.midi,got.cues],[copied.midi,copied.cues]);
  A.equal(await t.evaluate(()=>outputTrace.starts),0);
  A.equal(w.downloads,4);A.deepEqual(errors,[]);A.deepEqual(outsiders,[]);
  console.log(JSON.stringify({engine,version:browser.version(),twoResidentFormats:true,explicitDownloads:q.downloads+w.downloads,
   matchedAudioModeFilesAreStillDrafts:true,visualNoAudioSameBytes:true,afterMutationNewArtifact:true,hardwareVerified:false,
   guide:{midi:due.midi,cues:due.cues},transfer:{midi:got.midi,cues:got.cues}}));
 }finally{await browser?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
