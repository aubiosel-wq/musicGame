const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5202),base='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#bti-'+id);
const data={
 guide:{a:[1,5,10],cue:2,landing:12,rows:[[0,'L'],[1,'M'],[2,'H'],[3,'M'],[4,'L'],[5,'M'],[6,'H'],[7,'M'],[9,'L'],[10,'M'],[11,'H'],[12,'M']]},
 transfer:{a:[0,2,12],cue:1,landing:15,rows:[[0,'M'],[1,'H'],[2,'M'],[4,'L'],[5,'M'],[6,'H'],[8,'M'],[9,'L'],[10,'H'],[12,'M'],[14,'L'],[15,'H']]}
};
async function init(p,noCanvas=false){
 if(noCanvas)await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const errors=[],outside=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
 assert.equal((await p.goto(base+'/balinese-three-tone-interlock.html')).status(),200);
 await $(p)('tick').locator('option').nth(15).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);};
}
async function put(p,voice,tick,pitch){
 const q=$(p);await q('voice').selectOption(voice);await q('tick').selectOption(String(tick));
 if(pitch==null){await q('remove').press('Enter');return;}
 await q('pitch').selectOption(pitch);await q('commit').press('Enter');
}
async function fill(p,id){
 const f=data[id],q=$(p);
 for(const [tick,pitch] of f.rows)await put(p,pitch==='L'||(pitch==='M'&&f.a.includes(tick))?'A':'B',tick,pitch);
 await q('cue').selectOption(String(f.cue));await q('landing').selectOption(String(f.landing));
}
async function check(p,expected){
 const q=$(p);await q('check').press('Enter');
 assert.equal(await q('result').getAttribute('data-pass'),expected==null?null:String(expected),await q('errors').innerText());
}
async function projected(p){
 const q=$(p),done=await init(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.ok(await q('notation-panel').isHidden());
 assert.equal(await q('notation-data').innerText(),'');
 await check(p,null);
 const play=async()=>{
  await q('play-reference').press('Enter');
  await p.waitForFunction(()=>document.getElementById('bti-audio').textContent.includes('正在试听'));
  await q('stop').press('Escape');
 };
 await play();await check(p,null);
 await q('canvas').scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>document.getElementById('bti-canvas').height>=435);
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const tap=async (wanted,tool='notes')=>{
  const at=await p.evaluate(async ({wanted,tool})=>{
   const {CASES,publicMeta,newDraft}=await import('/src/balinese-three-tone-interlock-model.js'),{projectInterlock}=await import('/src/balinese-three-tone-interlock-scene.js');
   const c=document.getElementById('bti-canvas'),r=c.getBoundingClientRect(),id=CASES.guide,voice=document.getElementById('bti-voice').value,
    tick=Number(document.getElementById('bti-tick').value),pitch=document.getElementById('bti-pitch').value;
   const v=projectInterlock(r.width-2*c.clientLeft,r.height-2*c.clientTop,{meta:publicMeta(id),draft:newDraft(id),selection:{voice,tick,pitch},tool});
   const x=v.controls.find(o=>Object.entries(wanted).every(([k,value])=>o[k]===value));
   return {x:r.x+c.clientLeft+x.x,y:r.y+c.clientTop+x.y,w:x.width,h:x.height};
  },{wanted,tool});
  assert.ok(at.w>=44&&at.h>=44);
  await p.waitForFunction(({x,y})=>document.elementFromPoint(x,y)===document.getElementById('bti-canvas'),at);
  await p.touchscreen.tap(at.x,at.y);
 };
 await tap({kind:'cell',voice:'B',tick:2});assert.equal(await q('voice').inputValue(),'B');assert.equal(await q('tick').inputValue(),'2');
 await tap({kind:'pitch',pitch:'H'});assert.equal(await q('pitch').inputValue(),'H');
 assert.equal(await q('draft-score').locator('[data-pitch=H][data-tick="2"]').count(),0);
 await q('commit').press('Enter');assert.equal(await q('draft-score').locator('[data-voice=B][data-pitch=H][data-tick="2"]').count(),1);
 await q('canvas').focus();await q('canvas').press('1');await q('canvas').press('ArrowRight');
 assert.match(await q('preview').innerText(),/B 架.*第 4 格/);
 assert.equal(await q('voice').inputValue(),'B');assert.equal(await q('tick').inputValue(),'2');
 await q('canvas').press('ArrowUp');assert.match(await q('preview').innerText(),/A 架.*第 4 格/);
 await q('canvas').press('Enter');assert.equal(await q('voice').inputValue(),'A');assert.equal(await q('tick').inputValue(),'3');
 assert.equal(await q('draft-score').locator('[data-voice=A][data-tick="3"]').count(),0);
 await q('tool-cue').click();await q('canvas').scrollIntoViewIfNeeded();
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await tap({kind:'witness',point:'cue',tick:2},'cue');assert.equal(await q('cue').inputValue(),'2');
 await q('notation-toggle').press('Enter');await q('notation-data').locator('li').nth(1).waitFor({state:'visible'});
 await fill(p,'guide');await check(p,true);
 await put(p,'A',5,null);await put(p,'A',6,'M');await check(p,false);
 const notes=await q('errors').innerText();
 assert.match(notes,/两个架同时打击/);assert.match(notes,/缺少必要击音/);
 await put(p,'A',6,null);await put(p,'A',5,'M');await check(p,true);
 await q('transfer').press('Enter');assert.equal(await q('cue').inputValue(),'');
 await q('notation-toggle').press('Enter');await fill(p,'transfer');await check(p,true);
 await put(p,'A',4,null);await put(p,'B',4,'L');await check(p,false);
 assert.match(await q('errors').innerText(),/外侧音交给了.*不符合/);
 done();return {actualTouchCellsAndPitch:true,explicitCommit:true,keyboardTimeAndRackAxes:true,physicalWitnessAbsoluteTick:true,sameCountCollisionDetected:true,independentTransferWrongRole:true,naturalAudioCompletionRequired:true};
}
async function history(p){
 const q=$(p);
 await p.addInitScript(()=>{
  const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!AC)return;const make=AC.prototype.createOscillator,key='bti-graph-proof';
  const add=k=>{const v=JSON.parse(sessionStorage.getItem(key)||'{}');v[k]=(v[k]||0)+1;sessionStorage.setItem(key,JSON.stringify(v));};
  AC.prototype.createOscillator=function(){
   const n=make.call(this),start=n.start,stop=n.stop;let initial=0;
   n.start=function(...a){const x=start.apply(this,a);add('starts');return x;};
   n.stop=function(...a){const x=stop.apply(this,a);if(initial++)add('cuts');else add('ends');return x;};
   return n;
  };
 });
 await init(p);await put(p,'A',0,'L');
 const home=p.locator('header a[href="./index.html"]').first();
 await home.scrollIntoViewIfNeeded();
 const r=await home.boundingBox();assert.ok(r&&r.y>=0&&r.y+r.height<850);
 const at={x:r.x+r.width*.55,y:r.y+r.height*.55};
 await q('play-reference').click();
 await p.waitForFunction(()=>document.getElementById('bti-audio').textContent.includes('正在试听'));
 const read=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('bti-graph-proof')||'{}'));
 assert.equal((await read()).starts,48);assert.equal((await read()).ends,48);
 // Navigate with a genuine hit at the already exposed link, without automation
 // scrolling/focusing past the end of the short audio before clicking it.
 assert.ok(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('a')?.getAttribute('href')==='./index.html',at));
 await Promise.all([p.waitForURL('**/index.html'),p.mouse.click(at.x,at.y)]);
 const away=await read();assert.ok(away.cuts>0&&away.cuts<=48,JSON.stringify(away));
 await p.goBack();
 await p.waitForFunction(()=>document.getElementById('bti-pitch').value===''&&document.getElementById('bti-stop').disabled);
 assert.equal((await read()).starts,48);
 return {trustedLeaveCutsNativeSchedule:true,coldBackNoAutoStart:true};
}
async function fallback(p){
 const q=$(p),done=await init(p,true);
 await q('fallback').waitFor();assert.ok(await q('canvas').isHidden());
 await q('muted').check();await q('notation-toggle').press('Enter');
 await fill(p,'guide');await check(p,true);assert.match(await q('result').innerText(),/按谱核对/);
 await q('part').selectOption('A');assert.ok(await q('play-reference').isDisabled());assert.ok(await q('play-draft').isEnabled());
 done();return {noCanvasNoAudioStillTestsNotation:true,referenceDoesNotTeachExactRackSplit:true};
}
(async()=>{
 const cwd=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd});let b,w;
 try{
  try{await Promise.race([once(host.stdout,'data'),once(host,'exit').then(([code])=>{throw Error('Local server exited: '+code);}),
   new Promise((_,reject)=>{w=setTimeout(()=>reject(Error('Local server did not start')),8000);})]);}
  finally{clearTimeout(w);}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  const p=await b.newPage({viewport:{width:320,height:720},hasTouch:true,reducedMotion:'reduce'});
  const a=await projected(p);await p.close();
  const n=await b.newPage({viewport:{width:1100,height:850},reducedMotion:'reduce'});
  const f=await fallback(n);await n.close();
  const h=await b.newPage({viewport:{width:1050,height:850},reducedMotion:'reduce'});
  const nav=await history(h);await h.close();
  console.log(JSON.stringify({engine,version:b.version(),a,f,nav}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
