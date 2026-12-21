const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5162),base='http://127.0.0.1:'+port;
const loc=p=>id=>p.locator('#tcd-'+id);
const A={g1:'32',g2:'29',g3:'26',g4:'23',g5:'29',g6:'26',g7:'23',g8:'29'};
const B={t1:'32',t2:'29',t3:'26',t4:'23',t5:'26',t6:'23',t7:'32'};
async function ready(p){
 const errors=[],outside=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
 assert.equal((await p.goto(base+'/timpani-change-deck.html')).status(),200);
 await loc(p)('event').locator('option').nth(7).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);};
}
async function text(p,id,part){await p.waitForFunction(([id,part])=>document.getElementById('tcd-'+id).textContent.includes(part),[id,part],{timeout:11000});}
async function assign(p,map){
 const $=loc(p);
 for(const [event,drum] of Object.entries(map)){
  await $('event').selectOption(event);await $('drum').selectOption(drum);await $('assign').press('Enter');
 }
}
async function window(p,drum,start,end,midi){
 const $=loc(p);
 await $('drum').selectOption(drum);await $('start').selectOption(String(start));await $('end').selectOption(String(end));await $('pitch').selectOption(String(midi));
 await $('save-change').press('Enter');
}
async function grade(p,ok){
 const $=loc(p);
 await $('check').press('Enter');assert.equal(await $('result').getAttribute('data-pass'),String(ok),await $('errors').innerText());
}
async function live(p){
 const done=await ready(p),$=loc(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.equal(await $('transfer').isDisabled(),true);assert.equal(await $('assign').isDisabled(),true);
 assert.equal(await $('draft-audio').isDisabled(),true);
 await $('canvas').scrollIntoViewIfNeeded();
 const point=await p.evaluate(async ()=>{
  const c=document.querySelector('#tcd-canvas'),r=c.getBoundingClientRect(),{CASES,publicMeta}=await import('/src/timpani-change-deck-model.js');
  const {projectTimpaniControls}=await import('/src/timpani-change-deck-scene.js');
  const g=projectTimpaniControls(r.width,r.height,{meta:publicMeta(CASES.guide),selected:{drum:'32',event:'',mark:'start',tick:0},changes:[],assignments:{}});
  const drum=g.drums.find(x=>x.drum==='26');
  return {x:r.x+drum.x,y:r.y+drum.y,w:drum.right-drum.left,h:drum.bottom-drum.top};
 });
 assert.ok(point.w>=44-1e-7&&point.h>=44-1e-7);
 await p.touchscreen.tap(point.x,point.y);
 assert.equal(await $('drum').inputValue(),'26');assert.equal(await $('assign').isDisabled(),true);
 await $('reference').press('Enter');await text(p,'audio','不标鼓位的原谱');
 await $('stop').press('Escape');await text(p,'audio','已停止');
 await assign(p,A);
 await window(p,'29',7,17,46);await window(p,'26',16,26,49);await grade(p,false);
 await text(p,'errors','同时占用');await text(p,'errors','草稿实际试听 C3');
 await $('remove-change').press('Enter');await window(p,'26',17,27,49);await grade(p,true);
 await $('drum-audio').press('Enter');await text(p,'audio','独听');await $('stop').press('Escape');
 assert.equal(await $('drum-audio').evaluate(e=>e===document.activeElement),true);
 await $('transfer').press('Enter');await text(p,'brief','至少 13 格');
 await assign(p,B);
 await window(p,'23',27,40,51);await window(p,'26',14,26,48);await grade(p,false);
 await text(p,'errors','最短调音窗');
 await $('remove-change').press('Enter');await window(p,'26',14,27,48);await grade(p,true);
 done();
 return {realProjectedBowl:true,centeredOriginalReferencePlayed:true,overlapFailsDespiteIntendedPitch:true,shortTwelveRejected:true,validAtNextAttackBoundary:true};
}
async function native(p){
 await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const done=await ready(p),$=loc(p);
 await $('fallback').waitFor({state:'visible'});assert.equal(await $('canvas').isHidden(),true);
 await $('muted').check();await $('reference').press('Enter');await text(p,'audio','已静音');
 assert.equal(await $('stop').isDisabled(),true);
 const guide={g1:'32',g2:'29',g3:'26',g4:'23',g5:'32',g6:'29',g7:'23',g8:'32'};
 await assign(p,guide);await window(p,'32',4,14,46);await window(p,'29',17,27,49);
 await grade(p,true);assert.ok((await $('check').boundingBox()).height>=44);
 done();return {noCanvasMutedNative:true,alternateValidBowlAssignment:true};
}
(async()=>{
 const dir=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:dir});let b;
 try{
  await once(host.stdout,'data');
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{}),});
  const jobs=[{w:320,fn:live},{w:1440,fn:native}];
  const results=await Promise.all(jobs.map(async ({w,fn})=>{
   const p=await b.newPage({viewport:{width:w,height:850},hasTouch:w===320,reducedMotion:'reduce'});
   try{return await fn(p);}finally{await p.close();}
  }));
  console.log(JSON.stringify({engine,version:b.version(),results}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
