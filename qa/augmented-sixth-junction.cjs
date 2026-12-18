const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5153),base='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#asj-'+id);
const samples={
 german:[['A♭2','E♭3','C4','F♯4'],['G2','E♭3','C4','G4'],['G2','D3','B3','G4']],
 germanF:[['D♭3','F4','A♭4','B4'],['C3','F4','A♭4','C5'],['C3','E4','G4','C5']],
 italian:[['A♭2','C3','C4','F♯4'],null,['G2','D3','B3','G4']],
 french:[['A♭2','D3','C4','F♯4'],null,['G2','D3','B3','G4']],
};
async function like(p,id,s){
 await p.waitForFunction(([id,s])=>document.querySelector('#asj-'+id).textContent.includes(s),[id,s],{timeout:10000});
}
async function open(p){
 const bad=[],outside=[];
 p.on('pageerror',e=>bad.push(e.message));
 await p.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
 assert.equal((await p.goto(base+'/augmented-sixth-junction.html')).status(),200);
 await $(p)('kind').locator('option').nth(3).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(bad,[]);assert.deepEqual(outside,[]);};
}
async function setNote(p,ch,v,pitch){
 const loc=$(p);
 await loc('chord').selectOption(ch);await loc('voice').selectOption(String(v));await loc('pitch').selectOption(pitch);await loc('write').press('Enter');
}
async function write(p,type,route,s){
 const loc=$(p);
 await loc('kind').selectOption(type);await loc('route').selectOption(route);
 for(const [idx,notes] of s.entries())if(notes)for(const [v,pitch] of notes.entries())await setNote(p,['source','middle','end'][idx],v,pitch);
}
async function score(p,pass){
 const loc=$(p);
 await loc('check').press('Enter');assert.equal(await loc('result').getAttribute('data-pass'),String(pass),await loc('errors').textContent());
}
async function live(p){
 const done=await open(p),loc=$(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.match(await loc('source-text').textContent(),/未写/);
 assert.equal(await loc('transfer').isDisabled(),true);
 assert.equal(await loc('direct').isDisabled(),true);
 await loc('canvas').scrollIntoViewIfNeeded();
 const target=await p.evaluate(async()=>{
  const c=document.querySelector('#asj-canvas'),r=c.getBoundingClientRect();
  const {projectAugmentedSixthControls}=await import('/src/augmented-sixth-junction-scene.js');
  const g=projectAugmentedSixthControls(r.width,r.height,{source:[null,null,null,null],draft:{middle:[null,null,null,null],end:[null,null,null,null]},
   focus:{chord:'source',voice:0},compare:'routed',pair:[0,1],range:[39,77]});
  const q=g.chords.find(c=>c.chord==='middle');return {x:r.x+q.x,y:r.y+q.y,w:q.right-q.left,h:q.bottom-q.top};
 });
 assert.ok(target.w>=44-1e-7&&target.h>=44-1e-7);await p.touchscreen.tap(target.x,target.y);
 assert.equal(await loc('chord').inputValue(),'middle');
 await loc('canvas').press('ArrowDown');assert.notEqual(await loc('voice').inputValue(),'0');assert.match(await loc('draft-text').textContent(),/未写/);
 await write(p,'german','cad64',samples.german);
 await setNote(p,'source',3,'G♭4');await score(p,false);await like(p,'errors','拼写');
 await setNote(p,'source',3,'F♯4');await score(p,true);await like(p,'result','从 7 到 7');
 await loc('pair-a').selectOption('0');await loc('pair-b').selectOption('1');
 await loc('direct').press('Enter');
 assert.equal(await loc('route').inputValue(),'cad64');
 await loc('listen-pair').press('Enter');await like(p,'audio','等长直达对照');await like(p,'audio','播放结束');
 await loc('routed').press('Enter');await loc('listen-pair').press('Enter');await like(p,'audio','我的稿');
 await loc('stop').press('Escape');assert.equal(await loc('listen-pair').evaluate(e=>document.activeElement===e),true);
 await loc('route').selectOption('direct');await score(p,false);await like(p,'errors','德国增六');
 await loc('transfer').press('Enter');assert.match(await loc('title').textContent(),/F小调/);
 await write(p,'german','cad64',samples.germanF);await score(p,true);await like(p,'result','从 19 到 19');
 const names=['kind','route','chord','voice','pitch','pair-a','pair-b'];
 const before=await p.evaluate(ids=>{
  window.asjFixtureRoundTrip=true;
  return ids.map(id=>document.querySelector('#asj-'+id).value);
 },names);
 await loc('full').press('Enter');await p.waitForFunction(()=>document.getElementById('asj-audio').textContent.startsWith('正在试听'));
 await Promise.all([p.waitForURL(base+'/index.html'),p.locator('.asj-bar a[href="./index.html"]').press('Enter')]);
 await p.goBack({waitUntil:'domcontentloaded'});
 await loc('kind').locator('option').nth(3).waitFor({state:'attached'});
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const after=await p.evaluate(ids=>({
  same:window.asjFixtureRoundTrip===true, values:ids.map(id=>document.querySelector('#asj-'+id).value),
  playing:!document.getElementById('asj-stop').disabled,
  pass:document.getElementById('asj-result').dataset.pass??null,
 }),names);
 assert.equal(after.playing,false);
 assert.deepEqual(after.values,after.same?before:['','','source','0','','0','1']);
 assert.equal(after.pass,after.same?'true':null);
 done();return {projectedAndNativeControls:true,enharmonicSameMIDIStillRejected:true,sameActualPairFifthsInTwoRegisters:true,comparisonDoesNotChangeGradeRoute:true,historySelectionHonest:true};
}
async function fallback(p){
 await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const done=await open(p),loc=$(p);await loc('fallback').waitFor({state:'visible'});
 assert.equal(await loc('canvas').isHidden(),true);
 await loc('muted').check();
 await write(p,'italian','direct',samples.italian);await score(p,true);
 await loc('reset').press('Enter');await write(p,'french','direct',samples.french);await score(p,true);
 await loc('full').press('Enter');await like(p,'audio','已静音');
 assert.ok((await loc('check').boundingBox()).height>=44);
 done();return {italianAndFrenchWritten:true,noCanvasMutedKeyboard:true};
}
(async()=>{
 const cwd=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd});let b;
 try{
  await once(host.stdout,'data');
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  const rows=await Promise.all([{w:320,fn:live},{w:1440,fn:fallback}].map(async({w,fn})=>{
   const p=await b.newPage({viewport:{width:w,height:820},hasTouch:w===320,reducedMotion:'reduce'});
   try{return await fn(p);}finally{await p.close();}
  }));
  console.log(JSON.stringify({engine,version:b.version(),rows}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
