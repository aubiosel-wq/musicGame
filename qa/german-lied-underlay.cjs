// Independent, actual-browser writing/attachment QA. Local oscillator receipts are not human hearing.
'use strict';
const assert=require('node:assert/strict');
const { spawn }=require('node:child_process');
const { once }=require('node:events');
const path=require('node:path');
const Playwright=require('playwright');
const root=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5561);
const origin='http://127.0.0.1:'+port,room='german-lied-underlay',prefix='glu-';
const sourceKey='fixture-glu-native-starts-v1',stopKey='fixture-glu-native-cancels-v1';
const q=page=>name=>page.locator('#'+prefix+name);
const noteKey=(syllableId,slotId)=>({syllableId,slotId});

// The QA oracle is literal, not a call to the app's grade(), expected-map or lesson audio exporter.
const scoreOracle={
 guide:{
  // Mutopia #1001/C.F. Peters Band I, p.1, first-verse mm.3–4 before “in”. Independent visual transcription.
  score:{meter:2,meterDenominator:2,beatTicks:4,tickMs:216,tickCount:14,
   notes:[['n0',2,4,69,true],['n1',4,6,74,true],['n2',6,8,74,true],['n3',8,14,66,true]]},
  underlay:['du-0','holde-0','holde-1','kunst-0'],stresses:[null,noteKey('holde-0','n1'),null],
  reference:[[69,2,4],[74,4,6],[74,6,8],[66,8,14]],
  writtenMarks:[2,4,6,8],stressMarks:[4],
 },
 transfer:{
  // Private authored transfer score, not a claimed external score edition.
  score:{meter:3,meterDenominator:4,beatTicks:2,tickMs:285,tickCount:12,
   notes:[['n0',0,3,65,true],['n1',3,4,67,true],['n2',4,6,69,true],['n3',6,8,67,true],
    ['n4',8,9,67,false],['n5',9,11,65,true]]},
  underlay:['musik-0','musik-1','klingt-0','heute-0','hold','heute-1'],
  stresses:[noteKey('musik-1','n1'),null,noteKey('heute-0','n3')],
  reference:[[65,0,3],[67,3,4],[69,4,6],[67,6,9],[65,9,11]],
  writtenMarks:[0,3,4,6,9],stressMarks:[3,6],
 },
};

async function boot(browser,{width=1440,height=900,fromAcademy=false,touch=false,noCanvas=false,forced=false}={}){
 const page=await browser.newPage({viewport:{width,height},hasTouch:touch,reducedMotion:'reduce',
  forcedColors:forced?'active':'none',serviceWorkers:'block'});
 const errors=[],foreign=[];
 await page.route('**/*',route=>{
  const req=route.request();
  return req.url().startsWith(origin+'/')&&req.method()==='GET'?route.continue():(foreign.push(req.method()),route.abort());
 });
 page.on('pageerror',error=>errors.push(error.message));
 page.on('response',response=>{if(response.url().startsWith(origin+'/')&&response.status()>=400)errors.push('HTTP '+response.status());});
 await page.addInitScript(({noCanvas,sourceKey,stopKey})=>{
  const p=window.__liedAudit={context:0,oscillators:[],trusted:{canvas:0,touch:0},micRequests:0,speechRequests:0};
  const add=key=>sessionStorage.setItem(key,String(Number(sessionStorage.getItem(key)||0)+1));
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  const C=window.AudioContext||window.webkitAudioContext;
  if(C){
   const capture=class extends C{
    constructor(...args){super(...args);p.context++;}
    createOscillator(){
     const osc=super.createOscillator(),record={hz:null,at:null,stop:null,shape:null};let chosen=null;
     const setter=osc.frequency.setValueAtTime.bind(osc.frequency),start=osc.start.bind(osc),stop=osc.stop.bind(osc);
     osc.frequency.setValueAtTime=(hz,at)=>{chosen=hz;return setter(hz,at);};
     osc.start=(...a)=>{record.hz=chosen??osc.frequency.value;record.at=a[0]??this.currentTime;record.shape=osc.type;
      p.oscillators.push(record);add(sourceKey);return start(...a);};
     osc.stop=(...a)=>{if(a[0]==null)add(stopKey);else record.stop=a[0];return stop(...a);};return osc;
    }
   };
   if(window.AudioContext)window.AudioContext=capture;else window.webkitAudioContext=capture;
  }
  if(navigator.mediaDevices?.getUserMedia)navigator.mediaDevices.getUserMedia=()=>{
   p.micRequests++;return Promise.reject(new DOMException('Fixture never uses microphone input','NotAllowedError'));
  };
  if(window.speechSynthesis?.speak)window.speechSynthesis.speak=()=>{p.speechRequests++;};
  for(const kind of ['pointerup','pointerdown'])document.addEventListener(kind,e=>{
   if(e.isTrusted&&e.target.id==='glu-canvas'){
    p.trusted.canvas++;if(e.pointerType==='touch')p.trusted.touch++;
   }
  },true);
 },{noCanvas,sourceKey,stopKey});
 if(fromAcademy){
  assert.equal((await page.goto(origin+'/')).status(),200);
  await page.locator('.study-group a[href="./'+room+'.html"]').click();
  await page.waitForURL('**/'+room+'.html');
 }else assert.equal((await page.goto(origin+'/'+room+'.html')).status(),200);
 const r=q(page);
 await r('score').locator('svg').waitFor({timeout:7000});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
 assert.ok(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches));
 return {page,r,errors,foreign,clean(){assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);}};
}
const snapshot=page=>page.evaluate(()=>JSON.parse(JSON.stringify(window.__liedAudit)));
const session=(page,key)=>page.evaluate(key=>Number(sessionStorage.getItem(key)||0),key);
const href=page=>page.locator('header a[href="./index.html"],header a[href="./"]').first();

async function write(page,kind,index,value){
 const r=q(page);
 await r('tool').selectOption(kind);
 if(index!=null)await r('index').selectOption(String(index));
 if(kind==='stress'){
  await r('value').selectOption(value.syllableId);await r('anchor').selectOption(value.slotId);
 }else await r('value').selectOption(value);
 await r('commit').press('Enter');
}
async function fill(page,id){
 const o=scoreOracle[id];assert.ok(o);
 for(const [i,v] of o.underlay.entries())await write(page,'underlay',i,v);
 for(const [i,v] of o.stresses.entries())if(v)await write(page,'stress',i,v);
}
async function submit(page,want){
 const r=q(page);await r('check').press('Enter');assert.equal(await r('result').getAttribute('data-pass'),String(want));
 assert.equal(await r('result').getAttribute('data-scope'),'written-underlay-and-lexical-stress-anchor');
 return await r('result').textContent();
}
async function exactReference(page,id){
 // Verify the actual immutable authored score independently of the spatial UI,
 // then link the same ticks/pitches to rendered browser markers when available.
 const actual=await page.evaluate(async id=>{
  const {getStudy}=await import('/src/german-lied-underlay-model.js'),s=getStudy(id);
  return {meter:s.meter,meterDenominator:s.meterDenominator,beatTicks:s.beatTicks,tickMs:s.tickMs,tickCount:s.tickCount,notes:s.noteSlots.map(({id,at,end,midi,attack})=>[id,at,end,midi,attack])};
 },id);
 assert.deepEqual(actual,scoreOracle[id].score);
 const rendered=await q(page)('score').locator('[data-note-id]').evaluateAll(rows=>rows.map(
  e=>[e.dataset.noteId,+e.dataset.sourceAt,+e.dataset.sourceEnd,+e.dataset.midi,e.dataset.attack==='true']));
 assert.deepEqual(rendered,scoreOracle[id].score.notes,'actual rendered score cannot be relocated by writing');
 return actual;
}
async function waitForStarts(page,count){
 await page.waitForFunction(n=>window.__liedAudit.oscillators.length>=n,count,{polling:25,timeout:7500});
 return (await snapshot(page)).oscillators;
}

const frequency=midi=>440*2**((midi-69)/12);
const near=(a,b,t)=>Math.abs(a-b)<=t;
const inPitch=(x,midi)=>near(x.hz,frequency(midi),.025);
function proveNotes(notes,id,{written=[],stress=[]}={}){
 const o=scoreOracle[id],tick=o.score.tickMs/1000,earliest=o.reference[0][1],base=Math.min(...notes.map(n=>n.at));
 const byPitch=m=>notes.filter(n=>inPitch(n,m));
 const data=[];
 for(const m of new Set(o.reference.map(n=>n[0]))){
  const heard=byPitch(m),expected=o.reference.filter(n=>n[0]===m);
  assert.equal(heard.length,expected.length,'reference source oscillator witness count for MIDI '+m);
  for(const [index,entry] of expected.entries()){
   const [_,start,end]=entry,actual=heard[index];
   assert.ok(near(actual.at-base,(start-earliest)*tick,.0025),JSON.stringify({id,entry,actual,base}));
   // Native oscillator stop may include a small release pad; reference sustain must still span the scored clock.
   assert.ok(near(actual.stop-actual.at,(end-start)*tick,.020),JSON.stringify({id,entry,actual}));
   data.push([m,Math.round((actual.at-base)*1000),Math.round((actual.stop-actual.at)*1000)]);
  }
 }
 for(const [m,expected] of [[88,written],[91,stress]]){
  const actual=byPitch(m).map(n=>n.at-base);
  assert.equal(actual.length,expected.length,'annotation witness count for MIDI '+m);
  for(const [i,slot] of expected.entries())
   assert.ok(near(actual[i],(slot-earliest)*tick,.003),JSON.stringify({id,m,slot,actual}));
 }
 return data.sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
}
async function listen(page,part,expectedMinimum){
 const r=q(page),current=(await snapshot(page)).oscillators.length;
 await r('part').selectOption(part);await r('play').press('Enter');
 const seen=await waitForStarts(page,current+3*expectedMinimum);
 assert.equal(seen.length,current+3*expectedMinimum);
 assert.ok(seen.slice(current).every(x=>Number.isFinite(x.hz)&&Number.isFinite(x.at)&&Number.isFinite(x.stop)));
 return seen.slice(current);
}
async function muteCannotPlay(page){
 const r=q(page),before=await session(page,sourceKey);
 await r('muted').check();await r('play').press('Enter');
 assert.equal(await session(page,sourceKey),before);
 await r('muted').uncheck();
}
async function mentorDoesNotGrade(page){
 const r=q(page);await r('tool').selectOption('phrase');
 const memo='fixture: try phrasing with teacher';await r('mentor').fill(memo);
 const ids=await r('value').locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean));
 assert.ok(ids.length>=2);
 for(const choice of ids.slice(0,2)){
  await r('value').selectOption(choice);await r('commit').press('Enter');await submit(page,true);
  assert.match(await r('phrase-summary').textContent(),/导师讨论，不参与自动评分/);
 }
 assert.equal(await r('mentor').inputValue(),memo);
}
const underlayCheck=(r,id)=>r('feedback').locator('[data-underlay-check="'+id+'"]');
const stressCheck=(r,id)=>r('feedback').locator('[data-stress-check="'+id+'"]');
async function stressBits(r,id,lexical,anchor){
 assert.equal(await stressCheck(r,id).getAttribute('data-lexical'),String(lexical));
 assert.equal(await stressCheck(r,id).getAttribute('data-anchor'),String(anchor));
}
async function strictGuide(page){
 const r=q(page);await fill(page,'guide');
 // Both D5s attack. Moving the correct lexical stress from n1 to n2 is not a valid anchor.
 await write(page,'stress',1,noteKey('holde-0','n2'));await submit(page,false);
 await stressBits(r,'holde',true,false);
 await write(page,'stress',1,noteKey('holde-0','n1'));
 // Same multiset/number of syllables, same written stress, but two attachments reversed.
 await write(page,'underlay',1,'holde-1');await write(page,'underlay',2,'holde-0');await submit(page,false);
 await stressBits(r,'holde',true,true);
 for(const id of ['n1','n2'])assert.equal(await underlayCheck(r,id).getAttribute('data-correct'),'false');
 await write(page,'underlay',1,'holde-0');await write(page,'underlay',2,'holde-1');
 await write(page,'stress',1,noteKey('holde-1','n1'));await submit(page,false);
 await stressBits(r,'holde',false,true);
 await write(page,'stress',1,noteKey('holde-0','n1'));await submit(page,true);
 assert.equal(await r('transfer').isEnabled(),true);await mentorDoesNotGrade(page);
 await exactReference(page,'guide');
}
async function strictTransfer(page,{sound=false}={}){
 const r=q(page);await r('transfer').press('Enter');await exactReference(page,'transfer');
 await submit(page,false); // grade must not carry over from guide.
 await fill(page,'transfer');
 await write(page,'stress',0,noteKey('musik-0','n1'));await submit(page,false);
 await stressBits(r,'musik',false,true);
 assert.equal(await r('anchor').locator('option[value="n4"]').count(),0,'a non-attack may not be a native stress anchor');
 await write(page,'stress',0,noteKey('musik-1','n1'));
 // "heute" remains first-syllable-stressed even though its sustained G4 crosses the empty tied slot.
 await write(page,'underlay',4,'heute-1');await write(page,'underlay',5,'hold');await submit(page,false);
 for(const id of ['n4','n5'])assert.equal(await underlayCheck(r,id).getAttribute('data-correct'),'false');
 await stressBits(r,'heute',true,true);
 let tiedClock=false,quietReturn=false;
 if(sound){
  const bad=await listen(page,'annotation',12);
  proveNotes(bad,'transfer',{written:[0,3,4,6,8],stress:[3,6]});
  assert.match(await r('audio').textContent(),/不是德语发音|不播放德语发音|未播放德语发音|非人声/);
  await r('stop').press('Enter');
 }
 await write(page,'underlay',4,'hold');await write(page,'underlay',5,'heute-1');
 const boundary=await submit(page,true);
 // Success is a written rubric only; no pronunciation/hearing result.
 assert.match(boundary,/未验证.{0,8}发音|不(?:测量|评估|验证).{0,8}发音/);
 assert.match(boundary,/导师复核/);
 if(sound){
  const noteOnly=await listen(page,'reference',5),observedScore=proveNotes(noteOnly,'transfer');
  await r('stop').press('Enter');
  const all=await listen(page,'annotation',12);
  assert.deepEqual(proveNotes(all,'transfer',{written:[0,3,4,6,9],stress:[3,6]}),observedScore);
  // Navigate through the real Academy link while this short plan is still active.
  const beforeCancel=await session(page,stopKey),beforeStarts=await session(page,sourceKey);
  await href(page).click();await page.waitForURL(url=>['/','/index.html'].includes(url.pathname));
  assert.ok(await session(page,stopKey)>beforeCancel,'real pagehide must end native scheduled source');
  await page.goBack();await r('score').locator('svg').waitFor({timeout:7000});
  assert.equal(await session(page,sourceKey),beforeStarts,'Back does not start audio');
  const audit=await snapshot(page);assert.equal(audit.micRequests,0);assert.equal(audit.speechRequests,0);
  tiedClock=true;quietReturn=true;
 }
 return {tiedClock,quietReturn};
}

async function projectedFirst(page,{touch}){
 const r=q(page),canvas=r('canvas');
 await canvas.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>document.querySelector('#glu-canvas')?.height>=480,null,{polling:25,timeout:5500});
 const point=(kind,value,area)=>page.evaluate(async({kind,value,area})=>{
  const cv=document.getElementById('glu-canvas'),box=cv.getBoundingClientRect();
  const [{getStudy,emptyDraft},{projectLiedUnderlay}]=await Promise.all([
   import('/src/german-lied-underlay-model.js'),import('/src/german-lied-underlay-scene.js')]);
  const view={meta:getStudy('guide'),draft:emptyDraft('guide'),tool:'underlay',selection:{index:0,value:null,anchor:null}};
  const control=projectLiedUnderlay(cv.clientWidth,cv.clientHeight,view,{area,page:0}).controls.find(c=>
   c.kind===kind&&(kind==='area'?c.area===value:c.value===value));
  if(!control)return null;
  const x=box.left+cv.clientLeft+control.x,y=box.top+cv.clientTop+control.y;
  return {x,y,width:control.w,height:control.h,hit:document.elementFromPoint(x,y)===cv};
 },{kind,value,area});
 for(const [kind,name,area] of [['area','value','index'],['value','du-0','value']]){
  let t=await point(kind,name,area);
  if(t&&!t.hit){await page.evaluate(y=>scrollBy(0,y-innerHeight*.72),t.y);t=await point(kind,name,area);}
  assert.ok(t?.hit&&t.width>=44&&t.height>=44,JSON.stringify(t));
  if(touch)await page.touchscreen.tap(t.x,t.y);else await page.mouse.click(t.x,t.y);
 }
 const tile=r('rows').locator('[data-slot="n0"]');
 assert.equal(await r('value').inputValue(),'du-0');
 assert.equal(await tile.getAttribute('data-syllable'),null,'projected selection alone cannot write');
 if(touch){
  await r('return-controls').tap();assert.equal(await page.evaluate(()=>location.hash),'#glu-controls');
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'glu-controls');
  await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement?.id),'glu-tool');
 }
 await r('commit').scrollIntoViewIfNeeded();
 const button=await r('commit').evaluate(e=>{const box=e.getBoundingClientRect();return [box.width,box.height,document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)===e];});
 assert.ok(button[0]>=44&&button[1]>=44&&button[2]);
 if(touch)await r('commit').tap();else await r('commit').click();
 assert.equal(await tile.getAttribute('data-syllable'),'du-0');
 const seen=(await snapshot(page)).trusted;assert.ok(seen.canvas>=4);
 if(touch)assert.ok(seen.touch>=4);
}
async function actual(browser){
 const {page,r,clean}=await boot(browser,{fromAcademy:true});
 try{
  assert.equal(await r('transfer').isDisabled(),true);
  assert.equal((await snapshot(page)).context,0);
  await exactReference(page,'guide');
  await projectedFirst(page,{touch:false});
  await strictGuide(page);
  await muteCannotPlay(page);
  const guide=scoreOracle.guide;
  const notes=await listen(page,'reference',4);
  const raw=proveNotes(notes,'guide');
  await r('stop').press('Enter');
  const marks=await listen(page,'annotation',9);
  assert.deepEqual(proveNotes(marks,'guide',{written:guide.writtenMarks,stress:guide.stressMarks}),raw);
  await r('stop').press('Enter');
  const out=await strictTransfer(page,{sound:true});
  clean();
  return {desktopActualAcademyEntry:true,projectedPointer:true,exactSignedExcerpt:true,sameCountMisalignmentFails:true,
   correctLexicalOnWrongSamePitchFails:true,wrongLexicalOnCorrectSlotFails:true,mentorOnly:true,distinctReferenceNoteAttacks:true,
   nativeCueNotSpeech:true,independentTransfer:true,...out};
 }finally{await page.close();}
}
async function compact(browser){
 const {page,r,clean}=await boot(browser,{width:320,height:568,touch:true});
 try{
  assert.ok(await r('canvas').isVisible());
  await projectedFirst(page,{touch:true});
  await strictGuide(page);await strictTransfer(page);
  const p=await snapshot(page);assert.ok(p.trusted.touch>=2);assert.equal(p.context,0);
  clean();
  return {width:320,height:568,actualTrustedTouch:true,returnFocusAndOnwardTab:true,
    noAudioRequiredForWrittenGrade:true,independentTransfer:true};
 }finally{await page.close();}
}
async function fallback(browser,{forced=false}={}){
 const {page,r,clean}=await boot(browser,{width:390,height:480,noCanvas:!forced,forced});
 try{
  if(forced)assert.ok(await page.evaluate(()=>matchMedia('(forced-colors: active)').matches));
  assert.ok(await r('canvas').isHidden());assert.ok(await r('fallback').isVisible());
  await strictGuide(page);await strictTransfer(page);
  const p=await snapshot(page);assert.equal(p.context,0);assert.equal(p.micRequests,0);assert.equal(p.speechRequests,0);
  clean();return {width:390,height:480,nativeOnly:true,forcedColors:forced,noCanvas:!forced,independentTransfer:true};
 }finally{await page.close();}
}
(async()=>{
 assert.ok(['chromium','webkit'].includes(engine));
 const child=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});
 let b;
 try{
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw new Error('Loopback start failed');})]);
  b=await Playwright[engine].launch(engine==='chromium'&&process.env.BROWSER_EXECUTABLE?
   {executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}: {});
  const results=[await actual(b),await compact(b),await fallback(b)];
  if(engine==='chromium')results.push(await fallback(b,{forced:true}));
  console.log(JSON.stringify({engine,version:b.version(),results,physicalDeviceAcceptance:false,
   learnerHearingMeasured:false,pronunciationMeasured:false}));
 }finally{await b?.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
