// Independently tests trusted cloud-browser input and the exact production Web Audio graph.
// QA_SOURCE_ROOT=<checkout/dist>, BROWSER_EXECUTABLE=<Chromium>, QA_CAPTURE_DIR=<optional private artifacts>.
const assert=require('node:assert/strict');
const {join,resolve,extname}=require('node:path');
const {readFile,mkdir,writeFile}=require('node:fs/promises');
const {createServer}=require('node:http');const {once}=require('node:events');
let browserAPI;try{browserAPI=require('playwright');}catch{browserAPI=require('playwright-core');}
const root=resolve(process.env.QA_SOURCE_ROOT||resolve(__dirname,'..')),capture=process.env.QA_CAPTURE_DIR&&resolve(process.env.QA_CAPTURE_DIR);
const room='/orchestral-part-prep.html',stem='/src/orchestral-part-prep';
const allow=new Set([room,stem+'.css',...['-game','-model','-scene','-audio'].map(x=>stem+x+'.js')]);
const $=(p,id)=>p.locator('#opp-'+id),near=(a,b,d,m='')=>assert.ok(Math.abs(a-b)<=d,[m,a,b,d]);
const spec={
 guide:{bars:[['pickup',0,1,'pickup'],['17',1,9,'4/4'],['18',9,17,'4/4'],['19',17,23,'3/4'],['20',23,29,'3/4'],['21',29,35,'3/4'],['22',35,39,'2/4']],
 rest:[['18','18'],['19','19'],['20','21']],cue:'guide-flute',foil:'guide-oboe-late',switch:[30,4,'bassBb'],notes:[[37,1,64],[38,1,66]],actual:50,wrongActual:62},
 transfer:{bars:[['pickup',0,2,'pickup'],['31',2,7,'5/8=2+3'],['32',7,12,'5/8=2+3'],['33',12,16,'2/4'],['34',16,20,'2/4'],['35',20,24,'2/4'],['36',24,30,'3/4']],
 rest:[['32','32'],['33','33'],['34','35']],cue:'transfer-bassoon',foil:'transfer-flute-late',switch:[17,3,'A'],notes:[[27,1,68],[28,2,70]],actual:65,wrongActual:66},
};
const Hz=m=>440*2**((m-69)/12);
const server=createServer(async(req,res)=>{
 if(req.url==='/assets/overtone.svg'||req.url==='/favicon.ico')return void res.writeHead(204).end();
 if(!allow.has(req.url))return void res.writeHead(404).end();
 try{const body=await readFile(join(root,req.url));res.writeHead(200,{'content-type':{'.js':'text/javascript','.css':'text/css','.html':'text/html'}[extname(req.url)]+'; charset=utf-8'}).end(body);}
 catch(e){res.writeHead(500).end(String(e));}
});
const select=(p,id,value)=>$(p,id).selectOption(String(value));
const fill=(p,id,value)=>$(p,id).fill(String(value));
const press=(p,id,key='Enter')=>$(p,id).press(key);
async function renderMap(p,[id,start,end,meter]){await select(p,'map-bar',id);await fill(p,'map-start',start);await fill(p,'map-length',end-start);await select(p,'map-meter',meter);await press(p,'map-apply');}
async function rest(p,first,last){await select(p,'rest-first',first);await select(p,'rest-last',last);await press(p,'rest-apply');}
async function switchPlan(p,[start,length,pipe]){await fill(p,'switch-start',start);await fill(p,'switch-length',length);await select(p,'switch-instrument',pipe);await press(p,'switch-apply');}
async function entry(p,notes){
 await fill(p,'entry-tick',notes[0][0]);
 for(const [i,[at,length,pitch]] of notes.entries()){await fill(p,'entry-at-'+i,at);await fill(p,'entry-length-'+i,length);await select(p,'entry-pitch-'+i,pitch);}
 await press(p,'entry-apply');
}
async function shot(p,name){if(capture){await mkdir(capture,{recursive:true});await p.screenshot({path:join(capture,name+'.png'),fullPage:true});}}
async function check(p,pass){await press(p,'check');assert.equal(await $(p,'result').getAttribute('data-pass'),String(pass));}
async function nativeBuild(p,d){
 await press(p,'tool-map');for(const row of d.bars)await renderMap(p,row);
 await press(p,'tool-rest');for(const item of d.rest)await rest(p,...item);
 await press(p,'tool-cue');await select(p,'cue-source',d.cue);await press(p,'cue-apply');
 await press(p,'tool-switch');await switchPlan(p,d.switch);
 await press(p,'tool-entry');await entry(p,d.notes);
}
async function hit(p,id,barId,tool,kind,target){
 const canvas=$(p,'scene');await canvas.scrollIntoViewIfNeeded();
 const pt=await p.evaluate(async({id,barId,tool,kind,target})=>{
  const {projectPartControls}=await import('/src/orchestral-part-prep-scene.js'),{CASES}=await import('/src/orchestral-part-prep-model.js');
  const r=document.querySelector('#opp-scene').getBoundingClientRect();
  const o=projectPartControls(r.width,r.height,{tool,barId,score:CASES[id].score});
  const group=kind==='source'?o.sources:kind==='bar'?o.marks:o.ticks;
  const g=group.find(x=>(kind==='tick'?x.tick:x.id)===target&&x.enabled);
  return g&&{x:r.x+g.point[0],y:r.y+g.point[1]};
 },{id,barId,tool,kind,target});
 assert.ok(pt,`Missing hit ${kind} ${target}`);await p.touchscreen.tap(pt.x,pt.y);
}
async function open(cx,origin,{withoutCanvas=false}={}){
 const p=await cx.newPage();p.setDefaultTimeout(8000);const errors=[],foreign=[];
 p.on('pageerror',e=>errors.push(String(e)));await p.route('**/*',r=>{let o=new URL(r.request().url()).origin;if(o===origin)return r.continue();foreign.push(o);return r.abort();});
 await p.addInitScript(disabled=>{
  window.audit={sound:[],trusted:[],texts:[]};
  addEventListener('pointerup',e=>{if(e.target.id==='opp-scene')audit.trusted.push([e.isTrusted,e.pointerType]);},true);
  if(disabled){HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;return;}
  const A=OscillatorNode.prototype,start=A.start,stop=A.stop,log=new WeakMap(),draw=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(t){if(this.canvas.id==='opp-scene'){audit.texts.push(String(t));if(audit.texts.length>1600)audit.texts.splice(0,400);}return draw.apply(this,arguments);};
  A.start=function(t){if(this.context instanceof AudioContext){const d={f:this.frequency.value,t};audit.sound.push(d);log.set(this,d);}return start.apply(this,arguments);};
  A.stop=function(t){const d=log.get(this);if(d&&d.off===undefined)d.off=t;return stop.apply(this,arguments);};
 },withoutCanvas);
 await p.goto(origin+room);await $(p,'map-bar').locator('option').nth(7).waitFor({state:'attached'});
 return {p,errors,foreign};
}
async function live(p,which){
 await p.evaluate(()=>{audit.sound.length=0;});await press(p,'play-'+which);
 await p.waitForFunction(()=>audit.sound.length>0&&document.querySelector('#opp-stop').getAttribute('aria-disabled')==='false');
 const osc=await p.evaluate(()=>audit.sound);await press(p,'stop');assert.equal(await $(p,'stop').getAttribute('aria-disabled'),'true');
 assert.equal(await p.evaluate(()=>document.activeElement.id),'opp-play-'+which);return osc;
}
async function verifyMobile(browser,origin){
 const cx=await browser.newContext({viewport:{width:390,height:760},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 const {p,errors,foreign}=await open(cx,origin);
 try{
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.equal(await $(p,'scene').getAttribute('data-renderer'),'perspective');
  await hit(p,'guide','pickup','map','bar','19');
  await hit(p,'guide','19','map','tick',19);
  assert.equal(await $(p,'map-start').inputValue(),'');assert.equal(await $(p,'map-length').inputValue(),'3');
  assert.ok(await p.evaluate(()=>['+0','+1','+5'].every(label=>audit.texts.includes(label)))); // meter-local marks only, not chart coordinates
  assert.equal(await $(p,'map-list').locator('li').count(),0);
  const guide=spec.guide;
  for(const n of guide.bars)await renderMap(p,n[0]==='22'?['22',34,38,'2/4']:n);
  await press(p,'tool-entry');await hit(p,'guide','22','entry','tick',37);
  assert.equal(await $(p,'entry-tick').inputValue(),'36'); // raw hit does not reveal true absolute tick
  await press(p,'tool-map');await renderMap(p,guide.bars.at(-1));
  await press(p,'tool-rest');for(const b of guide.rest.slice(0,2))await rest(p,...b);
  await hit(p,'guide','22','rest','bar','20');await hit(p,'guide','20','rest','bar','21');
  assert.equal(await $(p,'rest-first').inputValue(),'20');assert.equal(await $(p,'rest-last').inputValue(),'21');await press(p,'rest-apply');
  await press(p,'tool-cue');await hit(p,'guide','21','cue','bar','22');
  await hit(p,'guide','22','cue','source',guide.foil);assert.equal(await $(p,'cue-source').inputValue(),guide.foil);await press(p,'cue-apply');
  const foil=await live(p,'cue');near(foil[0].f,Hz(64),.00004);
  await press(p,'tool-switch');await switchPlan(p,guide.switch);
  await press(p,'tool-entry');await hit(p,'guide','22','entry','tick',37);assert.equal(await $(p,'entry-tick').inputValue(),'37');await entry(p,guide.notes);
  await check(p,false);assert.match(await $(p,'feedback').textContent(),/提示来源：这条提示不在/);
  await press(p,'tool-cue');await hit(p,'guide','22','cue','source',guide.cue);await press(p,'cue-apply');
  assert.equal(await $(p,'result').getAttribute('data-pass'),null);await check(p,true);
  const cue=await live(p,'cue');near(cue[0].f,Hz(72),.00004);assert.equal(new Set(cue.map(n=>n.t)).size,1);
  const part=await live(p,'part');const start=part[0].t;
  const at=37*30/88,entrance=part.filter(n=>Math.abs(n.t-start-at)<1e-5);
  near(entrance[0].f,Hz(50),.00004);near(entrance[0].off-entrance[0].t,30/88,1e-6);
  assert.ok(part.every(n=>Math.abs(n.t-start-36*30/88)>1e-5)); // cue never feeds the part
  assert.ok((await p.evaluate(()=>audit.trusted)).every(n=>n[0]&&n[1]==='touch'));
  assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);await shot(p,'m177-guided-touch');
  return {viewport:390,liveWrongCueNoCredit:true,entryFromCommittedMap:true,renderedLocalCells:true,trustedProjectedActions:(await p.evaluate(()=>audit.trusted)).length,cueOscillators:cue.length,guideEntrance:{f:entrance[0].f,offset:entrance[0].t-start}};
 }finally{await cx.close();}
}
async function verifyNative(browser,origin){
 const cx=await browser.newContext({viewport:{width:320,height:680},reducedMotion:'reduce'});
 const {p,errors,foreign}=await open(cx,origin,{withoutCanvas:true});
 try{
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);assert.equal(await $(p,'scene').isVisible(),false);assert.ok(await $(p,'fallback').isVisible());
  await press(p,'mode-transfer');assert.equal(await $(p,'map-list').locator('li').count(),0);
  const f=spec.transfer;await nativeBuild(p,f);
  await press(p,'play-part');await p.waitForFunction(()=>document.querySelector('#opp-audio').textContent.includes('无法启动'));await check(p,true);
  await press(p,'tool-rest');await rest(p,'33','34');await check(p,false);assert.match(await $(p,'feedback').textContent(),/排练字母 C/);
  await press(p,'rest-clear');for(const pair of f.rest)await rest(p,...pair);
  await press(p,'tool-switch');await switchPlan(p,[f.switch[0],f.switch[1],'Bb']);await check(p,false);assert.match(await $(p,'feedback').textContent(),/换管目标/);
  await switchPlan(p,f.switch);await check(p,true);
  await press(p,'mode-guide');assert.equal(await $(p,'map-list').locator('li').count(),0);
  await press(p,'mode-transfer');assert.equal(await $(p,'map-list').locator('li').count(),7);assert.equal(await $(p,'result').getAttribute('data-pass'),'true');
  assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);await shot(p,'m177-transfer-native');
  return {viewport:320,transferUnseeded:true,nativeScoreAssessedWithoutAudio:true,editionAndGearFaultsRejected:true,confirmedDraftRetained:true};
 }finally{await cx.close();}
}
async function pcm(p){
 return p.evaluate(async({spec})=>{
  const {CASES,audition}=await import('/src/orchestral-part-prep-model.js');const {renderPartSound}=await import('/src/orchestral-part-prep-audio.js');
  const sr=48000,offset=.059,frequency=m=>440*2**((m-69)/12);
  async function run(plan){const source=new OfflineAudioContext(2,Math.ceil((offset+plan.duration+.06)*sr),sr);
   const graph=renderPartSound(source,plan,offset);const rendered=await source.startRendering();graph.disconnect();return rendered;}
  function energy(buf,left,right){
   const w=[...Array(2)].map((_,i)=>buf.getChannelData(i));const a=Math.ceil(left*sr),b=Math.min(w[0].length,Math.ceil(right*sr));
   let q=0,m=0;for(let i=a;i<b;i++)for(const z of w){q+=z[i]*z[i];m=Math.max(m,Math.abs(z[i]));}
   return {rms:Math.sqrt(q/(2*(b-a))),max:m,samples:b-a};
  }
  function spectral(buf,f,left,right){
   const a=Math.ceil(left*sr),b=Math.ceil(right*sr),wave=buf.getChannelData(0);let re=0,im=0,s=0;
   for(let i=a;i<b;i++){
    const win=.5-.5*Math.cos(2*Math.PI*(i-a)/(b-a)),x=win*wave[i],part=2*Math.PI*f*i/sr;
    re+=x*Math.cos(part);im+=x*Math.sin(part);s+=win;
   }return 2*Math.hypot(re,im)/s;
  }
  const out={};
  for(const id of Object.keys(spec)){
   const d=spec[id],c=CASES[id],at=t=>offset+t*c.step;
   const draft={cueIds:[d.cue],switch:{start:d.switch[0],length:d.switch[1],instrument:d.switch[2]},
    written:d.notes.map(([at,length,midi])=>({at,length,midi}))};
   const late={...draft,switch:{...draft.switch,start:id==='guide'?34:25}};
   const incorrect={...draft,switch:{...draft.switch,instrument:'Bb'}};
   const cuePlan=audition(c,draft,'cue'),source=cuePlan.events[0];
   const [master,own,wrong,lateMix,cue]=await Promise.all([run(audition(c,draft,'master')),run(audition(c,draft,'part')),run(audition(c,incorrect,'part')),run(audition(c,late,'part')),run(cuePlan)]);
   const end=at(d.notes[0][0]+d.notes[0][1])-.05,start=at(d.notes[0][0])+.05;
   const sw=[at(d.switch[0]),at(d.switch[0]+d.switch[1])];
   out[id]={ownSilentInSwitch:energy(own,...sw),backingDuringSwitch:energy(master,...sw),ownSilentDuringCue:energy(own,at(source.start),at(source.end)),
    trueEntrance:energy(own,start,end),lateBlockedEntrance:energy(lateMix,start,end),lateSecondAllowed:energy(lateMix,at(d.notes[1][0])+.05,at(d.notes[1][0]+d.notes[1][1])-.05),
    correctFundamental:spectral(own,frequency(d.actual),start,end),wrongFundamental:spectral(wrong,frequency(d.wrongActual),start,end),
    missingOriginalWhenWrong:spectral(wrong,frequency(d.actual),start,end),cueFundamental:spectral(cue,frequency(source.midi),offset+source.when+.04,offset+source.stop-.05),sourceMIDI:source.midi};
  }
  return out;
 },{spec});
}
(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening');const origin=`http://127.0.0.1:${server.address().port}`;
 let browser;
 try{
  browser=await browserAPI.chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const mobile=await verifyMobile(browser,origin),native=await verifyNative(browser,origin);
  const cx=await browser.newContext();const {p,errors}=await open(cx,origin);
  const waveform=await pcm(p);await cx.close();assert.deepEqual(errors,[]);
  for(const [name,o] of Object.entries(waveform)){
   assert.equal(o.ownSilentInSwitch.max,0,name);assert.equal(o.ownSilentDuringCue.max,0,name);assert.equal(o.lateBlockedEntrance.max,0,name);
   assert.ok(o.backingDuringSwitch.rms>.012&&o.trueEntrance.rms>.03&&o.lateSecondAllowed.rms>.03,name);
   assert.ok(o.correctFundamental>.04&&o.wrongFundamental>.04&&o.cueFundamental>.03,name);
   assert.ok(o.missingOriginalWhenWrong<.012,name);
  }
  const report=JSON.stringify({mobile,native,waveform},null,2)+'\n';
  if(capture){await mkdir(capture,{recursive:true});await writeFile(join(capture,'M177-browser-audio.json'),report);}
  process.stdout.write(report);
 }finally{await browser?.close();if(server.listening)await new Promise(done=>server.close(done));}
})().catch(e=>{console.error(e);process.exitCode=1;});
