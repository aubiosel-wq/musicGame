'use strict';
const A=require('node:assert/strict'),{chromium,webkit}=require('playwright');
const {spawn}=require('node:child_process'),{resolve,join}=require('node:path');
const root=resolve(process.env.QA_APP_ROOT||join(__dirname,'..')),port=Number(process.env.QA_PORT||4402);
const given=process.env.QA_ORIGIN, origin=given||'http://127.0.0.1:'+port, route='/orchestra-score-foundry.html';
const engine=process.env.QA_BROWSER||'chromium', executablePath=process.env.BROWSER_EXECUTABLE||undefined;
const modes=[{name:'touch',w:320,h:568,touch:true},{name:'desktop',w:1440,h:900},{name:'reduced',w:390,h:680,reduced:true},{name:'forced',w:320,h:568,forced:true},{name:'no-canvas',w:320,h:568,noCanvas:true}];
const nap=ms=>new Promise(r=>setTimeout(r,ms));
const routes=[['P01','strings','held'],['P19','woodwinds','pulse'],['P05','brass','held'],['P19','woodwinds','pulse']];
const written={'horn-a':'64','horn-b':'67','trumpet-a':'69','trumpet-b':'66','bass-final':'48'};

async function browserCase(browser,c){
 const p=await browser.newPage({viewport:{width:c.w,height:c.h},hasTouch:!!c.touch,
  reducedMotion:c.reduced?'reduce':'no-preference',forcedColors:c.forced?'active':'none',acceptDownloads:true});
 const f=id=>p.locator('#osf-'+id), canvas=f('canvas'), errors=[],external=[];
 p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.href);return r.abort();}return r.continue();});
  await p.addInitScript(({noCanvas})=>{
   const q=window.__osfQA={creates:0,starts:0,touch:[]};
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(Audio)window.AudioContext=class extends Audio{constructor(...a){super(...a);q.creates++;}};
   for(const t of [window.OscillatorNode,window.AudioBufferSourceNode])if(t?.prototype.start){
    const s=t.prototype.start;t.prototype.start=function(...a){const v=s.apply(this,a);q.starts++;return v;};
   }
   if(noCanvas){const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...a){return this.id==='osf-canvas'?null:g.call(this,kind,...a);};}
   document.addEventListener('touchstart',e=>{if(e.target.id==='osf-canvas')q.touch.push([e.isTrusted,e.touches.length]);},true);
  },c);
  await p.goto(origin+route,{waitUntil:'domcontentloaded'});
  await f('view-part').locator('option[value="P23"]').waitFor({state:'attached'});
  if(c.forced&&!await p.evaluate(()=>matchMedia('(forced-colors: active)').matches)){
   console.log(JSON.stringify({engine,mode:c.name,unsupported:'native forced colors unavailable'}));return;
  }
  const hidden=!!(c.forced||c.noCanvas);
  A.equal(await canvas.isHidden(),hidden);A.equal(await f('fallback').isHidden(),!hidden);
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
  A.equal(await f('view-part').locator('option').count(),24);
  A.match(await f('score-text').innerText(),/第 1 至 4 小节.*104/s);
  A.equal(await f('check').isDisabled(),true);
  for(const id of ['view-segment','view-family','view-part','view-pitch','view-prev','view-next','edit-segment','edit-lead','write-segment','written-id','written-pitch','write-note','cue-source','cue-tick','cue-pitch','write-cue','play-scope','play-window','play','stop','check','export-current']){
   const r=await f(id).boundingBox();A.ok(r&&r.width>=44&&r.height>=44,JSON.stringify({id,r}));
  }
  const blank=await f('draft').innerText();
  async function stageTap(kind,value,family=null,part=null,segment=0){
   const t=await p.evaluate(async({kind,value,family,part,segment})=>{
    const model=await import('/src/orchestra-score-foundry-model.js'), scene=await import('/src/orchestra-score-foundry-scene.js');
    const cv=document.getElementById('osf-canvas'), rect=cv.getBoundingClientRect();
    const b=scene.projectOrchestraScoreFoundry(Math.round(rect.width),Math.round(rect.height),model.getStudy(),{family,part,segment})
     .targets.find(t=>t.kind===kind&&t.value===value);
    if(!b)throw Error('Projected target missing: '+kind+'/'+value);
    const cy=rect.top+b.y+b.h/2;if(cy<60||cy>innerHeight-50)scrollBy(0,cy-innerHeight/2);
    const now=cv.getBoundingClientRect();return {x:now.left+b.x+b.w/2,y:now.top+b.y+b.h/2,w:b.w,h:b.h};
   },{kind,value,family,part,segment});
   A.ok(t.w>=44&&t.h>=44);await p.touchscreen.tap(t.x,t.y);
  }
  if(c.touch){
   await stageTap('family','brass');A.equal(await f('view-family').inputValue(),'brass');
   await stageTap('part','P12','brass');A.equal(await f('view-part').inputValue(),'P12');
   await stageTap('segment',2,'brass','P12');
   A.deepEqual(await p.evaluate(()=>__osfQA.touch),[[true,1],[true,1],[true,1]]);
  }else{
   await f('view-family').selectOption('brass');await f('view-part').selectOption('P12');
   if(hidden){await f('view-next').press('Enter');await f('view-next').press('Enter');}
   else {await canvas.focus();await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowRight');}
  }
  A.equal(await f('view-segment').inputValue(),'2');
  A.match(await f('score-text').innerText(),/第 9 至 12 小节.*P12.*116.*本段休止/s);
  A.equal(await f('draft').innerText(),blank,'scene focus cannot write');
  A.equal(await f('edit-segment').inputValue(),'0','view and edit must remain independent');
  A.equal(await f('play-scope').inputValue(),'all','view does not change transport scope');
  A.deepEqual(await p.evaluate(()=>[__osfQA.creates,__osfQA.starts]),[0,0]);
  async function writeNote(id,pitch){await f('written-id').selectOption(id);await f('written-pitch').selectOption(pitch);await f('write-note').press('Enter');}
  async function cue(source){await f('cue-source').selectOption(source);await f('cue-tick').selectOption('92');await f('cue-pitch').selectOption('69');await f('write-cue').press('Enter');}
  await cue('P05');await f('view-pitch').selectOption('written');
  const cueText=f('score-text').locator('[data-event-id="P12-cue"][data-cue="true"]');
  A.match(await cueText.innerText(),/静默提示.*A4.*P05/s);
  A.equal(await f('score-text').locator('[data-cue="false"]').count(),0,'cue is not a sounding onset');
  await writeNote('trumpet-a','69');await f('view-next').press('Enter');
  A.equal(await f('view-segment').inputValue(),'3');A.equal(await cueText.count(),0);
  const entry=f('score-text').locator('[data-event-id="trumpet-a"][data-cue="false"]');
  A.match(await entry.innerText(),/13 小节.*A4/s);
  await f('view-pitch').selectOption('concert');A.match(await entry.innerText(),/13 小节.*G4/s);
  await writeNote('horn-a','57');
  A.equal(await f('draft').locator('[data-written-id="horn-a"]').getAttribute('data-concert-midi'),'50');
  A.equal(await f('check').isDisabled(),true);
  let nativeFullMs=null;
  if(c.name==='desktop'){
   for(const [i,[lead,support,motion]] of routes.entries()){
    await f('edit-segment').selectOption(String(i));await f('edit-lead').selectOption(lead);
    await f('edit-support').selectOption(support);await f('edit-motion').selectOption(motion);await f('write-segment').press('Enter');
   }
   for(const [id,pitch] of Object.entries(written))if(id!=='horn-a'&&id!=='trumpet-a')await writeNote(id,pitch);
   const warm=await p.evaluate(()=>[__osfQA.creates,__osfQA.starts]);A.deepEqual(warm,[0,0]);
   const setScope=async (scope,window)=>{await f('play-scope').selectOption(scope);await f('play-window').selectOption(window);};
   const running=()=>p.waitForFunction(()=>/第 .*小节/.test(document.querySelector('#osf-playhead').textContent));
   await setScope('all','');await f('play').click();await running();await f('stop').click();
   A.match(await f('play-proof').innerText(),/全团 16 小节/);A.equal(await f('check').isDisabled(),true);
   await writeNote('horn-a',written['horn-a']);
   async function finish(scope,window,minimumMs){
    await setScope(scope,window);const start=performance.now();
    await f('play').click();await running();
    await p.waitForFunction(()=>document.querySelector('#osf-stop').disabled,undefined,{timeout:minimumMs+12500});
    const elapsed=performance.now()-start;A.ok(elapsed>=minimumMs,JSON.stringify({scope,window,elapsed}));return elapsed;
   }
   nativeFullMs=Math.round(await finish('all','',35000));
   A.doesNotMatch(await f('play-proof').innerText(),/全团 16 小节/);A.equal(await f('check').isDisabled(),true);
   await finish('P09','horn',2250);A.equal(await f('check').isDisabled(),true);
   await finish('P12','reentry',4100);
   A.match(await f('play-proof').innerText(),/已完成全段与两段分谱的软件试听/);
   await f('check').press('Enter');
   A.equal(await f('result').getAttribute('data-passed'),'true');A.equal(await f('result').getAttribute('data-modality'),'audio');
   A.equal(await p.evaluate(()=>document.activeElement.parentElement.id),'osf-result');
   A.ok(await p.evaluate(()=>__osfQA.creates===1&&__osfQA.starts>50));
   await f('view-prev').press('Enter');A.equal(await f('check').isDisabled(),false);
  }else if(c.noCanvas||c.reduced){
   await f('visual-only').check();await f('play-scope').selectOption('P12');await f('play-window').selectOption('reentry');
   await f('play').press('Enter');await p.waitForFunction(()=>/静默呈现/.test(document.querySelector('#osf-playhead').textContent));
   await f('stop').press('Enter');A.equal(await f('check').isDisabled(),true);
   A.deepEqual(await p.evaluate(()=>[__osfQA.creates,__osfQA.starts]),[0,0]);
  }
  if(c.touch||c.name==='desktop'){
   const got=p.waitForEvent('download');await f('export-current').press('Enter');const pkg=await got;
   A.equal(pkg.suggestedFilename(),'tide-tower-transposed-score-and-parts.zip');A.equal(await pkg.failure(),null);
   A.match(await f('packet-status').innerText(),/23 份编号分谱.*真人试排/s);
  }
  if(c.name==='desktop'){
   await cue('P19');A.equal(await f('check').isDisabled(),true);A.equal(await f('result').isHidden(),true);
   A.match(await f('play-proof').innerText(),/全团 16 小节.*P09.*P12/s);
  }
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
  if(process.env.QA_SCREENSHOTS_DIR&&!hidden){await canvas.scrollIntoViewIfNeeded();await canvas.screenshot({path:join(process.env.QA_SCREENSHOTS_DIR,engine+'-osf-'+c.name+'.png')});}
  console.log(JSON.stringify({engine,mode:c.name,viewport:[c.w,c.h],nativeFullMs,readOnlyFocus:true,realP12evidence:true,exported:c.touch||c.name==='desktop'}));
 }finally{await p.close();}
}
(async()=>{
 let b,server;
 try{
  if(!given){
   server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});
   for(let i=0;i<120;i++){
    if(await fetch(origin+route).then(r=>r.ok).catch(()=>false))break;
    if(i===119)throw Error('The local Orchestra Score Foundry route was not registered');await nap(50);
   }
  }
  A.ok(engine==='chromium'||engine==='webkit');
  b=engine==='chromium'?await chromium.launch({executablePath,args:['--no-sandbox']}):await webkit.launch({executablePath});
  const which=process.env.QA_VIS_MODE;A.ok(!which||modes.some(m=>m.name===which));
  for(const c of modes.filter(m=>!which||m.name===which))await browserCase(b,c);
 }finally{if(b)await b.close();if(server)server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
