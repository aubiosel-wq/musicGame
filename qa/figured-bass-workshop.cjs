const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createServer}=require('node:http'),{once}=require('node:events');
const {createReadStream}=require('node:fs');const {stat}=require('node:fs/promises');
const path=require('node:path');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),slug='figured-bass-workshop',port=Number(process.env.QA_PORT||4619),base='http://127.0.0.1:'+port,url=base+'/'+slug+'.html';
let host;
async function launch(){
 if(!process.env.QA_STATIC){host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});return;}
 host=createServer(async(req,res)=>{
  const p=new URL(req.url,base).pathname;
  if(![slug+'.html','styles.css','assets/overtone.svg'].includes(p.slice(1))&&!p.startsWith('/src/'+slug+'-')&&p!=='/src/'+slug+'.css')return void res.writeHead(404).end();
  const abs=path.resolve(root,'.'+p);
  try{if(!abs.startsWith(root+'/')||!(await stat(abs)).isFile())throw Error();}catch{return void res.writeHead(404).end();}
  res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml'})[path.extname(abs)]);
  createReadStream(abs).pipe(res);
 });
 host.listen(port,'127.0.0.1');await once(host,'listening');
}
async function ready(){for(let i=0;i<70;i++){try{if((await fetch(url)).ok)return;}catch{}await new Promise(r=>setTimeout(r,55));}throw Error('not served');}
const $=(p,k)=>p.locator('#fb-'+k),jump=(p,i)=>p.locator('[data-slot="'+i+'"]');
const guide={draft:[[52,55],[55,60],[60,65],[57,62],[55,65],[55,64]],alt:[[52,60],[55,60],[60,65],[62,65],[65,67],[64,67]],
 b:[48,52,53,53,47,48],s:[67,67,69,69,74,72],q:60/80};
const held={draft:[[53,58],[55,58],[53,65],[57,65],[58,65],[53,63],[53,62]],alt:[[53,62],[55,67],[58,65],[65,69],[65,70],[63,65],[62,65]],
 b:[50,51,46,48,50,45,46],s:[70,70,74,75,74,72,70],q:60/96};
async function notes(p,rows){
 for(const [i,[t,a]] of rows.entries()){
  await jump(p,i).tap();
  await $(p,'tenor').tap();await $(p,'pitch').selectOption(String(t));
  await $(p,'alto').tap();await $(p,'pitch').selectOption(String(a));
 }
}
async function submit(p,pass){await $(p,'check').tap();assert.equal(await $(p,'result').getAttribute('data-passed'),String(pass));}
const proof=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' != '+b);
async function sound(p,key,caseData,draft){
 await p.evaluate(()=>heardNodes.length=0);await $(p,key).tap();
 const want=caseData.b.length*8;
 await p.waitForFunction(n=>window.heardNodes.length===n,want);
 const nodes=await p.evaluate(()=>window.heardNodes),first=nodes[0].at;
 for(const [i,pair] of draft.entries()){
  const row=[caseData.b[i],pair[0],pair[1],caseData.s[i]];
  for(const [part,m] of row.entries())for(const h of [0,1]){
   const e=nodes[i*8+part*2+h],mult=h?(part===2?3:2):1;
   proof(e.f,440*2**((m-69)/12)*mult,.00024);
   proof(e.at-first,i*caseData.q);
   proof(e.end-e.at,(i===draft.length-1?3:1)*caseData.q*.97);
  }
 }
 await p.keyboard.press('Escape');assert.match(await $(p,'audio').innerText(),/已停止/);
 return nodes.length;
}
const hook=()=>{
 window.heardNodes=[];
 const p=OscillatorNode.prototype,start=p.start,stop=p.stop,refs=new WeakMap();
 p.start=function(at){const e={at,f:this.frequency.value};refs.set(this,e);heardNodes.push(e);return start.call(this,at);};
 p.stop=function(end){const e=refs.get(this);if(e&&typeof end==='number'&&e.end===undefined)e.end=end;return stop.call(this,end);};
};
const points=(p,args)=>p.evaluate(async({count,slot,lane,note})=>{
 const r=document.getElementById('fb-canvas').getBoundingClientRect();
 const {framePoint}=await import('/src/figured-bass-workshop-scene.js');
 return {local:framePoint(Math.round(r.width),Math.round(r.height),count,slot,lane,note),
  step:Math.max(4,Math.round(r.height)*.022),left:r.left,top:r.top};
},args);
(async()=>{let browser;
try{
 await launch();await ready();browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
 const p=await browser.newPage({viewport:{width:320,height:701},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.addInitScript(hook);
 await p.goto(url);const cv=$(p,'canvas');assert.equal(await cv.getAttribute('data-renderer'),'perspective');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await cv.scrollIntoViewIfNeeded();
 const {local}=await points(p,{count:6,slot:4,lane:'alto',note:null});
 await cv.tap({position:{x:local[0],y:local[1]}});assert.match(await $(p,'selection').innerText(),/格 5 · 女低/);
 assert.equal(await p.locator('#fb-notation svg').count(),1);
 await notes(p,guide.draft);await submit(p,true);await $(p,'save').tap();
 await notes(p,guide.alt);await submit(p,true);
 assert.equal(await sound(p,'hear-a',guide,guide.draft),48);
 assert.equal(await sound(p,'hear-all',guide,guide.alt),48);
 await notes(p,guide.draft);
 await jump(p,2).tap();await $(p,'tenor').tap();await $(p,'pitch').selectOption('57');await $(p,'alto').tap();await $(p,'pitch').selectOption('60');
 await submit(p,false);assert.equal(await $(p,'feedback').locator('[data-issue=parallel]').count(),1);
 assert.match(await $(p,'feedback').innerText(),/格 2 → 3 · 男高 T／高音 S.*八度/);
 await $(p,'transfer').tap();
 assert.ok(await $(p,'coach').isHidden());assert.ok(await $(p,'hear-guide').isHidden());assert.ok(await $(p,'hear-a').isDisabled());
 assert.match(await $(p,'meter').innerText(),/B♭ 大调.*3\/4/);assert.match(await $(p,'notation').innerText(),/4\/3/);
 await notes(p,held.draft);await submit(p,true);await notes(p,held.alt);await submit(p,true);
 assert.equal(await sound(p,'hear-all',held,held.alt),56);

 const desktop=await browser.newPage({viewport:{width:1024,height:850},reducedMotion:'reduce'});
 await desktop.goto(url);await $(desktop,'canvas').scrollIntoViewIfNeeded();
 const g=await points(desktop,{count:6,slot:0,lane:'tenor',note:null});
 const x=g.left+g.local[0],y=g.top+g.local[1];
 await desktop.mouse.move(x,y);await desktop.mouse.down();await desktop.mouse.move(x,y+3*g.step,{steps:5});await desktop.mouse.up();
 assert.match(await $(desktop,'selection').innerText(),/格 1 · 男高 T · E3/);
 const fallback=await browser.newPage({viewport:{width:320,height:720},reducedMotion:'reduce'});
 await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
 await fallback.goto(url);assert.ok(await $(fallback,'fallback').isVisible());
 await fallback.keyboard.press('Tab');assert.equal(await fallback.evaluate(()=>document.activeElement.className),'fb-skip');
 await fallback.keyboard.press('Enter');assert.equal(await fallback.evaluate(()=>document.activeElement.id),'fb-edit');
 await $(fallback,'pitch').focus();await fallback.keyboard.press('Home');await fallback.keyboard.press('ArrowDown');await fallback.keyboard.press('Enter');
 assert.match(await $(fallback,'selection').innerText(),/男高 T · C3/);
 await $(fallback,'hear-outer').focus();await fallback.keyboard.press('Enter');
 assert.match(await $(fallback,'audio').innerText(),/音频不可用/);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({projectsSelect320:true,projectedActualPitchDrag:true,fixedStaffVisible:true,bFlatTransferBlankNoGuide:true,
   distinctAAndBPlayedPrecisely:true,guide48OscillatorsPerRealization:true,transfer56Oscillators:true,voiceAlignedParallelDiagnosis:true,
   noCanvasNoAudioKeyboard:true,errors}));
}finally{await browser?.close();if(host?.close)host.close();else host?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
