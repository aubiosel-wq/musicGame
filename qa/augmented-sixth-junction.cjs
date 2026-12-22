'use strict';
const assert=require('node:assert/strict'),pw=require('playwright');
const {createServer}=require('node:http'),{readFile,realpath}=require('node:fs/promises');
const {resolve,extname,sep}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||0);
const built=Boolean(process.env.QA_STATIC_DIR);
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml',
 '.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.json':'application/json'};
let base;

const $=p=>id=>p.locator('#asj-'+id);
const samples={
 german:[['A♭2','E♭3','C4','F♯4'],['G2','E♭3','C4','G4'],['G2','D3','B3','G4']],
 germanF:[['D♭3','F4','A♭4','B4'],['C3','F4','A♭4','C5'],['C3','E4','G4','C5']],
 italian:[['A♭2','C3','C4','F♯4'],null,['G2','D3','B3','G4']],
 french:[['A♭2','D3','C4','F♯4'],null,['G2','D3','B3','G4']],
};
async function serve(){
 const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
 const server=createServer(async(req,res)=>{
  try{
   const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname),type=types[extname(path)];
   if(path==='/favicon.ico')return res.writeHead(204).end();
   if(!['GET','HEAD'].includes(req.method)||!type||!(/^\/(?:augmented-sixth-junction\.html|index\.html|styles\.css|(?:assets|src)\/[\w-]+\.[\w]+)$/.test(path)))
    return res.writeHead(404).end();
   const file=await realpath(resolve(root,'.'+path));
   if(!file.startsWith(root+sep))return res.writeHead(404).end();
   const bytes=await readFile(file);
   res.writeHead(200,{'Content-Type':type,'Content-Length':bytes.length,'Cache-Control':'no-store'});
   res.end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
 base='http://127.0.0.1:'+server.address().port;
 return server;
}
const counts=p=>p.evaluate(()=>Object.fromEntries(Object.entries(asjFixture).map(([key,array])=>[key,array.length])));
async function press(p,id,key='Enter'){
 const before=await counts(p);
 await $(p)(id).press(key);
 const actual=await p.evaluate(({key,click})=>[asjFixture.key.slice(key),asjFixture.click.slice(click)],before);
 assert.deepEqual(actual,[[['asj-'+id,key]],key==='Enter'?['asj-'+id]:[]],'trusted keyboard action '+id);
}
async function like(p,id,s){
 await p.waitForFunction(([id,s])=>document.querySelector('#asj-'+id).textContent.includes(s),[id,s],{timeout:10000});
}
async function open(p){
 const bad=[],outside=[];
 p.on('pageerror',e=>bad.push(e.message));
 p.on('response',r=>{if(r.status()>=400)bad.push(r.status()+' '+r.url());});
 await p.route('**/*',r=>{const req=r.request();
  if(new URL(req.url()).origin===base&&['GET','HEAD'].includes(req.method()))return r.continue();
  outside.push(req.url());return r.abort();
 });
 await p.addInitScript(()=>{
  const log=window.asjFixture={key:[],click:[],touch:[],start:[]};
  document.addEventListener('keydown',e=>{if(e.isTrusted)log.key.push([e.target.id,e.key]);},true);
  document.addEventListener('click',e=>{if(e.isTrusted)log.click.push(e.target.id);},true);
  document.addEventListener('pointerdown',e=>{if(e.isTrusted&&e.pointerType==='touch')log.touch.push(e.target.id);},true);
  const proto=OscillatorNode.prototype,start=proto.start;
  proto.start=function(...args){const value=start.apply(this,args);log.start.push(args[0]);return value;};
 });
 assert.equal((await p.goto(base+'/augmented-sixth-junction.html')).status(),200);
 await $(p)('kind').locator('option').nth(3).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(bad,[]);assert.deepEqual(outside,[]);};
}
async function setNote(p,ch,v,pitch){
 const loc=$(p);
 await loc('chord').selectOption(ch);await loc('voice').selectOption(String(v));await loc('pitch').selectOption(pitch);await press(p,'write');
}
async function write(p,type,route,s){
 const loc=$(p);
 await loc('kind').selectOption(type);await loc('route').selectOption(route);
 for(const [idx,notes] of s.entries())if(notes)for(const [v,pitch] of notes.entries())await setNote(p,['source','middle','end'][idx],v,pitch);
}
async function score(p,pass){
 const loc=$(p);
 await press(p,'check');assert.equal(await loc('result').getAttribute('data-pass'),String(pass),await loc('errors').textContent());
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
 assert.ok(target.w>=44-1e-7&&target.h>=44-1e-7);
 assert.deepEqual(await counts(p),{key:0,click:0,touch:0,start:0},'room must not autoplay');
 await p.touchscreen.tap(target.x,target.y);
 assert.deepEqual(await p.evaluate(()=>[asjFixture.touch,asjFixture.click]),[['asj-canvas'],['asj-canvas']],'trusted canvas touch');
 assert.equal(await loc('chord').inputValue(),'middle');
 await press(p,'canvas','ArrowDown');assert.notEqual(await loc('voice').inputValue(),'0');assert.match(await loc('draft-text').textContent(),/未写/);
 await write(p,'german','cad64',samples.german);
 await setNote(p,'source',3,'G♭4');await score(p,false);await like(p,'errors','拼写');
 await setNote(p,'source',3,'F♯4');await score(p,true);await like(p,'result','从 7 到 7');
 await loc('pair-a').selectOption('0');await loc('pair-b').selectOption('1');
 await press(p,'direct');
 assert.equal(await loc('route').inputValue(),'cad64');
 await press(p,'listen-pair');await like(p,'audio','正在试听：等长直达对照');await like(p,'audio','播放结束');
 assert.equal((await counts(p)).start,12,'two voices, two actual note onsets each, three oscillators per note');
 await press(p,'routed');await press(p,'listen-pair');await like(p,'audio','正在试听：我的稿');
 assert.equal((await counts(p)).start,24,'routed audition schedules its own two-voice notes');
 await press(p,'stop','Escape');await like(p,'audio','已停止');assert.equal(await loc('listen-pair').evaluate(e=>document.activeElement===e),true);
 await loc('route').selectOption('direct');await score(p,false);await like(p,'errors','德国增六');
 await press(p,'transfer');assert.match(await loc('title').textContent(),/F小调/);
 await write(p,'german','cad64',samples.germanF);await score(p,true);await like(p,'result','从 19 到 19');
 const names=['kind','route','chord','voice','pitch','pair-a','pair-b'];
 const before=await p.evaluate(ids=>{
  window.asjFixtureRoundTrip=true;
  return ids.map(id=>document.querySelector('#asj-'+id).value);
 },names);
 await press(p,'full');await p.waitForFunction(()=>document.getElementById('asj-audio').textContent.startsWith('正在试听'));
 const gestures=await counts(p);
 assert.equal(gestures.start,48,'four-voice transfer actually scheduled');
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
 done();return {projectedAndNativeControls:true,enharmonicSameMIDIStillRejected:true,sameActualPairFifthsInTwoRegisters:true,comparisonDoesNotChangeGradeRoute:true,historySelectionHonest:true,trustedTouch:gestures.touch,trustedKeys:gestures.key,nativeOscillatorStarts:gestures.start};
}
async function fallback(p){
 await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const done=await open(p),loc=$(p);await loc('fallback').waitFor({state:'visible'});
 assert.equal(await loc('canvas').isHidden(),true);
 await loc('muted').check();
 await write(p,'italian','direct',samples.italian);await score(p,true);
 await press(p,'reset');await write(p,'french','direct',samples.french);await score(p,true);
 await press(p,'full');await like(p,'audio','已静音');
 const gestures=await counts(p);assert.equal(gestures.start,0,'muted fallback must not schedule audio');
 assert.ok((await loc('check').boundingBox()).height>=44);
 done();return {italianAndFrenchWritten:true,noCanvasMutedKeyboard:true,trustedKeys:gestures.key,nativeOscillatorStarts:gestures.start};
}
(async()=>{
 assert.ok(['chromium','webkit'].includes(engine),'QA_BROWSER must be chromium or webkit');
 assert.ok(Number.isInteger(port)&&port>=0&&port<=65535,'invalid QA_PORT');
 const server=await serve();let b;
 try{
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  const rows=await Promise.all([{w:320,fn:live},{w:1440,fn:fallback}].map(async({w,fn})=>{
   const p=await b.newPage({viewport:{width:w,height:820},hasTouch:w===320,reducedMotion:'reduce',serviceWorkers:'block'});
   try{return await fn(p);}finally{await p.close();}
  }));
  console.log(JSON.stringify({engine,version:b.version(),built,rows}));
 }finally{try{await b?.close();}finally{await new Promise((yes,no)=>server.close(e=>e?no(e):yes()));}}
})().catch(e=>{console.error(e);process.exitCode=1;});
