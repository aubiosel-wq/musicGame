const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5199),base='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#shl-'+id);
const answers={
 guide:[['III','2/3'],['III','1/4'],['I','1/2'],['III','1/2'],['II','2/4'],['III','3/4']],
 transfer:[['III','2/3'],['III','1/2'],['I','1/2'],['IV','1/4'],['IV','1/3'],['II','1/2']]
};
async function init(p,denied=false){
 if(denied)await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const errors=[],outside=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
 assert.equal((await p.goto(base+'/string-harmonic-luthier.html')).status(),200);
 await $(p)('slot').locator('option').nth(6).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);};
}
async function edit(p,i,s,d,m='touch'){
 const q=$(p);
 await q('slot').selectOption('n'+i);await q('string').selectOption(s);await q('detent').selectOption(d);
 await q('method').selectOption(m);await q('commit').press('Enter');
}
async function goal(p,id){
 for(const [i,[s,d]] of answers[id].entries())await edit(p,i+1,s,d);
}
async function verdict(p,pass){
 const q=$(p);await q('check').press('Enter');
 assert.equal(await q('result').getAttribute('data-pass'),String(pass),await q('errors').innerText());
}
async function projected(p){
 // Wait for the actual freshly visible drawing after a tool switch and scroll.
 // A preexisting canvas backing-store size is not proof of the node-mode frame.
 await p.addInitScript(()=>{
  const draw=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(t,...args){
   if(this.canvas.id==='shl-canvas'){
    if(t==='沿弦选择实际挂点')this.canvas.dataset.observedFrame='string';
    else if(typeof t==='string'&&t.includes('位置放大'))this.canvas.dataset.observedFrame='detent';
   }
   return draw.call(this,t,...args);
  };
 });
 const q=$(p), done=await init(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.equal(await q('transfer').isDisabled(),true);
 await q('canvas').scrollIntoViewIfNeeded();
 const mark=async(kind,v)=>{
  const tool=q('tool-'+(kind==='string'?'string':'node'));
  if(await tool.getAttribute('aria-pressed')!=='true')await tool.click();
  await q('canvas').scrollIntoViewIfNeeded();
  await p.waitForFunction(k=>document.querySelector('#shl-canvas').dataset.observedFrame===k,kind);
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const point=await p.evaluate(async ({kind,v})=>{
   const {CASES,publicMeta,newDraft}=await import('/src/string-harmonic-luthier-model.js');
   const {projectStringHarmonicsControls}=await import('/src/string-harmonic-luthier-scene.js');
   const canvas=document.querySelector('#shl-canvas'),r=canvas.getBoundingClientRect(),meta=publicMeta(CASES.guide);
   const view={meta,draft:newDraft(CASES.guide),selection:{slot:'n1',string:kind==='detent'?'III':null,detent:null,method:null},tool:kind==='string'?'string':'node'};
   const controls=projectStringHarmonicsControls(r.width-canvas.clientLeft*2,r.height-canvas.clientTop*2,view).controls;
   const c=controls.find(k=>k.kind===kind&&(k.string===v||k.detent===v));
   return {x:r.x+canvas.clientLeft+c.x,y:r.y+canvas.clientTop+c.y,w:c.right-c.left,h:c.bottom-c.top};
  },{kind,v});
  assert.ok(point.w>=44-1e-7&&point.h>=44-1e-7);
  await p.waitForFunction(({x,y})=>document.elementFromPoint(x,y)===document.querySelector('#shl-canvas'),point);
  await p.touchscreen.tap(point.x,point.y);
 };
 await mark('string','III');assert.equal(await q('string').inputValue(),'III');
 await mark('detent','2/3');assert.equal(await q('detent').inputValue(),'2/3');
 const before=await q('rows').innerText();assert.match(before,/尚未写入/);
 await q('method').selectOption('stop');await q('commit').press('Enter');
 await verdict(p,false);
 assert.equal(await q('errors').locator('[data-pitch=true][data-method=false]').count(),1);
 await q('play-one').press('Enter');
 await p.waitForFunction(()=>document.querySelector('#shl-audio').textContent.includes('正在试听'));
 await q('stop').press('Escape');
 assert.equal(await q('play-one').evaluate(el=>document.activeElement===el),true);
 await goal(p,'guide');await verdict(p,true);
 await q('transfer').press('Enter');assert.equal(await q('string').inputValue(),'');
 await goal(p,'transfer');await verdict(p,true);
 done();return {realNodeAndStringPicks:true,selectionNotCommit:true,samePitchWrongMethod:true,nativePhysicalAudition:true,independentViola:true};
}
async function leave(p){
 const q=$(p);
 await p.addInitScript(()=>{
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return;
  const make=AC.prototype.createOscillator,key='m197:witness';
  const add=k=>{const v=JSON.parse(sessionStorage.getItem(key)||'{}');v[k]=(v[k]||0)+1;sessionStorage.setItem(key,JSON.stringify(v));};
  AC.prototype.createOscillator=function(){
   const n=make.call(this),start=n.start,stop=n.stop;
   let scheduled=0;
   n.start=function(...a){const x=start.apply(this,a);add('starts');return x;};
   n.stop=function(...a){const x=stop.apply(this,a);if(scheduled++)add('cuts');else add('scheduledEnds');return x;};
   return n;
  };
 });
 await init(p);await edit(p,1,'III','2/3','touch');
 await q('play-target').press('Enter');
 await p.waitForFunction(()=>document.querySelector('#shl-audio').textContent.includes('正在试听'));
 const witness=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('m197:witness')||'{}'));
 const before=await witness();
 assert.equal(before.starts,24);assert.equal(before.scheduledEnds,24);
 await Promise.all([p.waitForURL('**/index.html'),p.locator('header.shl-bar a').first().click()]);
 const away=await witness();assert.ok(away.cuts>0&&away.cuts<=24);
 await p.goBack();
 await p.waitForFunction(()=>{
   const s=document.querySelector('#shl-string');
   return s?.options.length===5&&s.value===''&&document.querySelector('#shl-stop').disabled;
 });
 assert.equal((await witness()).starts,24);
 assert.equal(await q('detent').inputValue(),'');
 return {realLeavingCutsLiveSchedule:true,noAutoplayOnBack:true,coldDraftDoesNotReuseNativeSelect:true};
}
async function fallback(p){
 const q=$(p), done=await init(p,true);await q('fallback').waitFor();assert.ok(await q('canvas').isHidden());
 await q('muted').check();
 await edit(p,1,'III','0','touch');await verdict(p,false);
 assert.match(await q('errors').innerText(),/弦枕/);
 await goal(p,'guide');await verdict(p,true);
 await q('play-target').press('Enter');assert.match(await q('audio').innerText(),/静音/);
 done();return {noCanvasStudyStillEquivalent:true,endpointIsntTouchNode:true,explicitMutedEvidence:true};
}
(async()=>{
 const cwd=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd});let b,watch;
 try{
  try{
   await Promise.race([once(host.stdout,'data'),once(host,'exit').then(([code])=>{throw Error('Local fixture server exited: '+code);}),
    new Promise((_,reject)=>{watch=setTimeout(()=>reject(Error('Local fixture server did not start')),8000);})]);
  }finally{clearTimeout(watch);}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  const p=await b.newPage({viewport:{width:320,height:650},hasTouch:true,reducedMotion:'reduce'});
  const a=await projected(p);await p.close();
  const x=await b.newPage({viewport:{width:1280,height:850},reducedMotion:'reduce'});
  const f=await fallback(x);await x.close();
  const h=await b.newPage({viewport:{width:1050,height:850},reducedMotion:'reduce'});
  const history=await leave(h);await h.close();
  console.log(JSON.stringify({engine,version:b.version(),a,f,history}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
