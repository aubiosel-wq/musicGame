// Opt-in sight + sound regression. Playwright browser is a software fixture, not device/ear validation.
// Run from any cwd: node qa/concert-hall-stage-listen.cjs [project-root]
// QA_BROWSER=webkit or QA_CAPTURE=1 (fresh OS temporary screenshots only).
const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {createServer}=require('node:net'),path=require('node:path'),os=require('node:os'),fs=require('node:fs'),pw=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..')),engine=process.env.QA_BROWSER||'chromium';
assert.ok(['chromium','webkit'].includes(engine),'Select chromium or webkit');
const capture=process.env.QA_CAPTURE==='1'?fs.mkdtempSync(path.join(os.tmpdir(),'overtone-stage-listen-')):null;
const shot=(p,f)=>capture?p.screenshot({path:path.join(capture,f+'.png')}):Promise.resolve();
const delay=ms=>new Promise(r=>setTimeout(r,ms)), $=(p,id)=>p.locator('#hall-'+id);
const activate=(el,touch)=>touch?el.tap():el.click();
async function serve(){
 const socket=createServer().listen(0,'127.0.0.1');await once(socket,'listening');
 const port=socket.address().port,base='http://127.0.0.1:'+port;await new Promise(r=>socket.close(r));
 const host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
 for(let i=0;i<100;i++){try{if((await fetch(base+'/concert-hall.html')).ok)return {host,base};}catch{}await delay(40);}
 host.kill();throw Error('Hall server did not start');
}
async function prepare(b,base,w,h,{touch=false,reduced=false,noCanvas=false,force=false}={}){
 const p=await b.newPage({viewport:{width:w,height:h},hasTouch:touch,reducedMotion:reduced?'reduce':'no-preference',
  ...(touch&&engine==='chromium'?{isMobile:true}:{})});
 if(force)try{await p.emulateMedia({forcedColors:'active'});}catch(e){if(engine==='chromium')throw e;}
 const errors=[],requests=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{
  const u=r.request().url();if(u.startsWith(base+'/'))return r.continue();
  requests.push(u);return r.abort();
 });
 await p.addInitScript(noCanvas=>{
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  window.stageProbe={events:[],audioStarts:0,created:0};
  const O=OscillatorNode.prototype,start=O.start,C=window.AudioContext||window.webkitAudioContext;
  O.start=function(...a){stageProbe.audioStarts++;return start.apply(this,a);};
  if(C)window.AudioContext=class extends C{constructor(...a){super(...a);stageProbe.created++;}};
  addEventListener('pointerup',e=>{if(e.isTrusted&&e.target.id==='hall-listen')stageProbe.events.push(e.pointerType);},true);
 },noCanvas);
 return {p,check(){assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);}};
}
async function join(p,base,touch){
 await p.goto(base+'/');
 if(touch)await activate(p.locator('button[data-action="nav-toggle"]'),touch);
 await activate(p.locator('a[href="./learning-atlas.html"]').first(),touch);
 await p.waitForURL('**/learning-atlas.html');
 await p.locator('#atlas-enter[href$="concert-hall.html"]').waitFor();
 await activate(p.locator('#atlas-enter'),touch);
 await p.waitForURL('**/concert-hall.html');
 await $(p,'listen').waitFor();assert.equal(await $(p,'listen').count(),1);
}
async function read(p){
 return p.evaluate(()=>{
  const box=(q)=>{const r=document.querySelector(q).getBoundingClientRect();return{
   bounds:[r.left,r.top,r.width,r.height],visible:Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0)),
  };};
  return {scroll:scrollY,width:innerWidth,body:document.documentElement.scrollWidth,focus:document.activeElement?.id,
   phase:box('#hall-phase'),canvas:box('.hall-canvas'),play:box('#hall-listen'),audio:stageProbe.audioStarts,
   contexts:stageProbe.created,inputs:[...stageProbe.events]};
 });
}
function coVisible(q){
 assert.equal(q.scroll,0);assert.equal(q.body,q.width);
 for(const k of ['canvas','phase','play'])assert.ok(Math.abs(q[k].visible-q[k].bounds[3])<.55,JSON.stringify({k,q}));
}
async function play(p){
 await p.waitForFunction(()=>stageProbe.audioStarts>0);
 await p.waitForFunction(()=>document.querySelector('#hall-phase').textContent.includes('复节奏'));
}
async function normal(b,base,w,h,reduced=false){
 const m=w<500,{p,check}=await prepare(b,base,w,h,{touch:m,reduced});
 await join(p,base,m);
 assert.equal(await p.locator('.hall-stage #hall-listen').count(),1);
 const q=await read(p);coVisible(q);assert.equal(q.contexts,0);
 const [x0,y0,bw,bh]=q.play.bounds,xy=[Math.round(x0+bw/2),Math.round(y0+bh/2)];
 assert.equal(await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,xy),'hall-listen');
 await (m?p.touchscreen.tap(...xy):p.mouse.click(...xy));await play(p);
 const after=await read(p);coVisible(after);assert.equal(after.contexts,1);assert.ok(after.inputs.includes(m?'touch':'mouse'));
 await shot(p,w+'-first-audition');
 await activate($(p,'listen'),m);
 await activate(p.locator('[data-mode=poly-guided]'),m);assert.ok(await $(p,'listen-controls').isHidden());assert.ok(await $(p,'poly-start').isVisible());
 await activate(p.locator('[data-mode=guided]'),m);assert.ok(await $(p,'listen-controls').isHidden());assert.ok(await $(p,'start').isVisible());
 await activate(p.locator('[data-mode=listen]'),m);assert.ok(await $(p,'listen-controls').isVisible());
 check();await p.close();
 return {w,h,reduced,playY:q.play.bounds[1],canvasVisible:after.canvas.visible,phaseVisible:after.phase.visible,
  scroll:after.scroll,oscillatorsScheduled:after.audio,realActivation:after.inputs[0],rehearsalModesPreserved:true};
}
async function native(b,base){
 const {p,check}=await prepare(b,base,320,568,{reduced:true,noCanvas:true,force:true});
 await p.goto(base+'/concert-hall.html');await $(p,'listen').waitFor();
 assert.ok(await p.locator('.hall-canvas').isHidden());
 for(const selector of ['.hall-brand','.room-atlas-return','#hall-listen']){
  await p.keyboard.press('Tab');assert.ok(await p.locator(selector).evaluate(e=>e===document.activeElement),selector);
 }
 const scope=$(p,'audition-scope'),mix=$(p,'voice-mix');
 assert.equal(await scope.evaluate(e=>e.disabled),true);assert.equal(await mix.isChecked(),true);
 await p.keyboard.press('Enter');await play(p);await shot(p,'keyboard-fallback');
 const active=await p.evaluate(()=>matchMedia('(forced-colors:active)').matches);
 assert.ok(await $(p,'listen').evaluate(e=>parseFloat(getComputedStyle(e).outlineWidth)>=2));
 await p.keyboard.press('Tab');
 assert.equal(await p.evaluate(()=>document.activeElement.id),'hall-voice-mix');
 for(const [key,seat] of [['ArrowLeft','a'],['ArrowRight','mix'],['ArrowRight','b'],['ArrowLeft','mix']]){
  await p.keyboard.press(key);assert.equal(await $(p,'voice-'+seat).isChecked(),true);
  assert.equal(await p.evaluate(()=>stageProbe.audioStarts),60);
 }
 await p.keyboard.press('Shift+Tab');assert.equal(await p.evaluate(()=>document.activeElement.id),'hall-listen');
 await p.keyboard.press('Enter');assert.equal(await scope.evaluate(e=>e.disabled),true);assert.equal(await mix.isChecked(),true);
 check();await p.close();
 return {nativeTabOrder:true,fallbackPlayed:true,forcedColorsEmulated:active};
}
(async()=>{
 let b,s;
 try{
  s=await serve();
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  const rows=[];for(const [w,h,m] of [[320,568,false],[390,650,true],[1440,900,false]])rows.push(await normal(b,s.base,w,h,m));
  console.log(JSON.stringify({engine,browser:b.version(),rows,native:await native(b,s.base),...(capture?{screenshots:capture}:{})}));
 }finally{await b?.close();s?.host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
