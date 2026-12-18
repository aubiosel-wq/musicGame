const assert=require('node:assert/strict');
const {createServer}=require('node:http'),{once}=require('node:events'),{readFile}=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const allowed=new Set(['rehearsal-annex.html','choir-tuning-loft.html','index.html','assets/overtone.svg',
 ...['model.js','scene.js','game.js','audio.js'].map(s=>'src/choir-tuning-loft-'+s),
 'src/choir-tuning-loft.css','src/rehearsal-annex.css',
 ...['model','scene','game'].map(s=>'src/rehearsal-annex-'+s+'.js')]);
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const eq=(x,y,tol=.001)=>assert.ok(Math.abs(x-y)<=tol,[x,y]);
const id=(p,k)=>p.locator('#ra-'+k), mark=(p,k)=>p.locator('#ra-waypoints [data-mark="'+k+'"]');
const where=p=>p.locator('#ra-waypoints [aria-current="location"]').getAttribute('data-mark');
const trace=p=>p.evaluate(()=>window.proof);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function instrument({noCanvas,seedMute}){
 if(seedMute)localStorage.setItem('overtone-academy-v1','{"muted":true,"fixture":1}');
 const proof={frames:[],context:0,starts:[],stops:[],stageInput:[],stored:[],timer:[],raf:0,hidden:false},ids=new WeakMap();
 window.proof=proof;
 const raf=requestAnimationFrame.bind(window),cancel=cancelAnimationFrame.bind(window),waiting=new Set();
 window.requestAnimationFrame=fn=>{const handle=raf(t=>{waiting.delete(handle);proof.raf=waiting.size;fn(t);});waiting.add(handle);proof.raf=waiting.size;return handle;};
 window.cancelAnimationFrame=handle=>{cancel(handle);waiting.delete(handle);proof.raf=waiting.size;};
 window.addEventListener('pagehide',()=>{proof.hidden=true;});
 window.addEventListener('pageshow',()=>{proof.hidden=false;});
 const contexts=['AudioContext','webkitAudioContext'];
 for(const key of contexts)if(typeof window[key]==='function')window[key]=new Proxy(window[key],{construct(target,args,newTarget){
  proof.context++;proof.timer.push(performance.now());return Reflect.construct(target,args,newTarget);
 }});
 const draw=CanvasRenderingContext2D.prototype.setTransform;
 CanvasRenderingContext2D.prototype.setTransform=function(...args){
  if(this.canvas.id==='ra-scene'){
   if(proof.hidden){
    const s=sessionStorage.getItem('__annex_fixture_pagehide');
    if(s){const receipt=JSON.parse(s);receipt.late++;window.fixtureReceipt(receipt);}
   }
   proof.frames.push({t:performance.now(),room:document.body.dataset.room,motion:document.body.dataset.motion,at:document.querySelector('#ra-waypoints [aria-current=location]')?.dataset.mark});
  }
  return draw.apply(this,args);
 };
 if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
 const start=OscillatorNode.prototype.start,end=OscillatorNode.prototype.stop;
 OscillatorNode.prototype.start=function(at){ids.set(this,proof.starts.length);proof.starts.push({hz:this.frequency.value,at});return start.call(this,at);};
 OscillatorNode.prototype.stop=function(at){proof.stops.push({id:ids.get(this),at});return end.call(this,at);};
 const native=Storage.prototype.setItem;
 window.fixtureReceipt=data=>native.call(sessionStorage,'__annex_fixture_pagehide',JSON.stringify(data));
 Storage.prototype.setItem=function(...v){proof.stored.push(v[0]);return native.apply(this,v);};
 for(const t of ['pointerup','pointercancel','keydown'])document.addEventListener(t,e=>{
  if(e.isTrusted&&e.target.id==='ra-scene')proof.stageInput.push([t,e.pointerType??e.key,e.clientX,e.clientY]);
 },true);
}
async function go(b,origin,w,{forced=false,noCanvas=false,reduced=false,seedMute=false}={}){
 const p=await b.newPage({viewport:{width:w,height:w===320?640:900},isMobile:w===320,hasTouch:w===320,forcedColors:forced?'active':'none',reducedMotion:reduced?'reduce':'no-preference'});
 const requests=[],external=[],errors=[];
 p.on('request',r=>requests.push(r.url().slice(origin.length)));
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',route=>{
  const u=route.request().url();
  if(!u.startsWith(origin+'/')){external.push(u);return route.abort();}
  if(!allowed.has(new URL(u).pathname.slice(1))){external.push('unexpected local '+u);return route.abort();}
  return route.continue();
 });
 await p.addInitScript(instrument,{noCanvas,seedMute});
 const result=await p.goto(origin+'/rehearsal-annex.html');assert.ok(result.ok());
 assert.equal(await where(p),'arrival');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const quiet=await trace(p);
 assert.equal(quiet.context,0);assert.equal(quiet.starts.length,0);assert.deepEqual(quiet.stored,[]);
 return {p,requests,external,errors};
}
async function hit(p,dest){
 await id(p,'scene').scrollIntoViewIfNeeded();
 const pt=await p.evaluate(async dest=>{
  const {MARKS}=await import('/src/rehearsal-annex-model.js');
  const {stageTargets}=await import('/src/rehearsal-annex-scene.js');
  const m=document.querySelector('#ra-waypoints [aria-current=location]').dataset.mark;
  const r=document.querySelector('#ra-scene').getBoundingClientRect();
  const t=stageTargets(r.width,r.height,MARKS[m].pos,m).find(x=>x.id===dest);
  return [Math.round(t.point[0]+r.left),Math.round(t.point[1]+r.top),t.enabled];
 },dest);
 const v=p.viewportSize();
 assert.ok(pt[0]>1&&pt[0]<v.width-1&&pt[1]>1&&pt[1]<v.height-1,JSON.stringify({pt,v}));
 assert.equal(await p.evaluate(([x,y])=>document.elementFromPoint(x,y).id,pt),'ra-scene');
 return pt;
}
async function touchSwipe(p,x,y){
 const c=await p.context().newCDPSession(p);
 const send=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:9}]});
 await send('touchStart',x,y);
 for(let i=1;i<=8;i++){await send('touchMove',x,y-i*10);await wait(16);}
 await send('touchEnd',x,y);await wait(155);await c.detach();
}
async function unchanged(p,ms=200){
 const one=await trace(p);await wait(ms);const two=await trace(p);
 assert.equal(two.frames.length,one.frames.length,'idle stage painted');
 return two;
}
async function moveWithTime(p,to,act){
 const from=await where(p);
 const ms=await p.evaluate(async({from,to})=>(await import('/src/rehearsal-annex-model.js')).travel(from,to).ms,{from,to});
 const start=await p.evaluate(()=>performance.now());await act();
 await p.waitForFunction(to=>document.body.dataset.motion==='still'&&document.querySelector('[aria-current=location]').dataset.mark===to,to,{timeout:6500});
 const end=await p.evaluate(()=>performance.now()),frames=(await trace(p)).frames.filter(f=>f.t>=start&&f.t<=end&&f.motion==='walking');
 assert.ok(end-start>=ms*.90,JSON.stringify({ms,elapsed:end-start}));
 assert.ok(frames.length>=10,JSON.stringify({from,to,frames:frames.length}));
 return {from,to,ms,elapsed:end-start,frames:frames.length,thresholdFrames:frames.filter(v=>v.room==='threshold').length};
}
async function photo(p,name){
 if(process.env.QA_SCREEN_DIR){await id(p,'scene').scrollIntoViewIfNeeded();await id(p,'scene').screenshot({path:path.join(process.env.QA_SCREEN_DIR,name+'.png')});}
}
async function cue(p,fromCount,keyboard=false){
 const expected=await p.evaluate(async()=>{
  const m=await import('/src/rehearsal-annex-model.js'),k=document.querySelector('[aria-current=location]').dataset.mark;
  return m.cueAt(m.MARKS[k].pos).events.flatMap(v=>v.partials.map(a=>a.f));
 });
 if(keyboard){await id(p,'audition').focus();await p.keyboard.press('Enter');}else await id(p,'audition').click();
 await p.waitForFunction(n=>proof.starts.length===n&&document.querySelector('#ra-sound').textContent.includes('正在听'),fromCount+6);
 const {starts,stops,context,stored}=await trace(p);
 assert.equal(context,1);assert.deepEqual(stored,[]);
 for(const [i,frequency] of expected.entries()){
  const a=starts[fromCount+i],stop=stops.find(s=>s.id===fromCount+i);
  eq(a.hz,frequency);eq(a.at,starts[fromCount].at,.000001);eq(stop.at-a.at,3.4,.000001);
 }
 return expected;
}
async function observeHide(p){
 // Test-only session receipt survives actual navigation; the application does not create it.
 await p.evaluate(()=>window.addEventListener('pagehide',e=>{
  const receipt={
   trusted:e.isTrusted,persisted:e.persisted,raf:proof.raf,frames:proof.frames.length,motion:document.body.dataset.motion,
   at:document.querySelector('[aria-current=location]').dataset.mark,context:proof.context,starts:proof.starts,stops:proof.stops,late:0
  };
  window.fixtureReceipt(receipt);
 },{once:true}));
 return async()=>{
  const receipt=await p.evaluate(()=>sessionStorage.getItem('__annex_fixture_pagehide'));
  assert.ok(receipt,'no trusted pagehide receipt');
  return JSON.parse(receipt);
 };
}
function safety(q){
 assert.deepEqual(q.errors,[]);assert.deepEqual(q.external,[]);
 assert.ok(q.requests.every(s=>!/\.(mp3|wav|flac|woff2?)$/.test(s)));
}
async function mobile(b,origin){
 const q=await go(b,origin,320),{p}=q;
 const canvas=id(p,'scene');
 assert.equal(await canvas.getAttribute('data-renderer'),'perspective');
 await p.waitForFunction(()=>proof.frames.length>0);
 const first=(await unchanged(p)).frames[0];
 assert.ok(Number.isFinite(first.t)&&first.t>0,JSON.stringify(first));
 const before=[...q.requests];
 await photo(p,'annex-320-arrival');
 const far=await hit(p,'center');assert.equal(far[2],false);
 await p.touchscreen.tap(far[0],far[1]);assert.equal(await where(p),'arrival');
 const bench=await hit(p,'bench');assert.equal(bench[2],true);
 await touchSwipe(p,bench[0],bench[1]);assert.equal(await where(p),'arrival');
 assert.ok((await trace(p)).stageInput.some(v=>v[0]==='pointercancel'));
 const rides=[];
 for(const step of ['bench','west','east','center']){
  const target=await hit(p,step);assert.equal(target[2],true);
  rides.push(await moveWithTime(p,step,()=>p.touchscreen.tap(target[0],target[1])));
  if(step==='west'||step==='east')await photo(p,'annex-320-'+step);
 }
 assert.ok(rides.find(r=>r.to==='east').thresholdFrames>1);
 assert.match(await id(p,'walk').textContent(),/可选择试听/);assert.equal(await id(p,'lesson').isVisible(),true);
 assert.equal((await unchanged(p)).context,0);
 const pitches=await cue(p,0);
 await photo(p,'annex-320-center-playing');
 await p.waitForFunction(()=>document.querySelector('#ra-sound').textContent.includes('试听结束'),undefined,{timeout:5300});
 const afterSound=await unchanged(p);
 assert.equal(afterSound.starts.length,6);assert.deepEqual(afterSound.stored,[]);
 assert.deepEqual(q.requests,before);
 // A new requested audition is interrupted by leaving the seat, not sustained into the new place.
 await cue(p,6);
 const planned=(await trace(p)).stops.filter(v=>v.id>=6&&v.id<=11);
 assert.equal(planned.length,6);
 await p.emulateMedia({reducedMotion:'reduce'});
 await mark(p,'right').tap();
 assert.equal(await where(p),'right');
 assert.match(await id(p,'sound').textContent(),/已经停止试听/);
 const rightPitch=await cue(p,12);assert.deepEqual(rightPitch,pitches);
 await p.keyboard.press('Escape');assert.match(await id(p,'sound').textContent(),/已停止/);
 const leftStops=(await trace(p)).stops;
 const early=planned.map(v=>v.at-Math.min(...leftStops.filter(x=>x.id===v.id).map(x=>x.at)));
 assert.ok(early.every(s=>s>1.20),JSON.stringify(early));
 const final=await trace(p);
 assert.equal(final.context,1);assert.equal(final.starts.length,18);assert.deepEqual(final.stored,[]);
 safety(q);await p.close();
 return {first,normalTime:rides.reduce((a,r)=>a+r.ms,3400),rides,quietBeforeFirstContext:final.timer[0],firstLoad:[...new Set(before)],oscillators:final.starts.length,departureStopsEarly:early,pitches};
}
async function desktop(b,origin){
 const q=await go(b,origin,1440),{p}=q;
 await p.waitForFunction(()=>proof.frames.length>0);
 const first=(await unchanged(p)).frames[0];
 await photo(p,'annex-1440-arrival');
 await id(p,'scene').focus();
 const ride=await moveWithTime(p,'bench',()=>p.keyboard.press('ArrowRight'));
 assert.equal(await p.evaluate(()=>document.activeElement.id),'ra-scene');
 await p.keyboard.press('ArrowRight');await p.waitForFunction(()=>document.body.dataset.motion==='walking');
 await p.emulateMedia({reducedMotion:'reduce'});
 await p.waitForFunction(()=>document.body.dataset.motion==='still'&&document.querySelector('[aria-current=location]').dataset.mark==='west');
 for(const dest of ['east','center']){
  const start=await p.evaluate(()=>performance.now());await p.keyboard.press('ArrowRight');
  await p.waitForFunction(dest=>document.querySelector('[aria-current=location]').dataset.mark===dest,dest);
  const span=await p.evaluate(start=>performance.now()-start,start);
  assert.ok(span<450,span);
 }
 await photo(p,'annex-1440-center');
 assert.equal((await unchanged(p)).context,0);
 await cue(p,0);
 await photo(p,'annex-1440-center-playing');
 const receipt=await observeHide(p);
 await id(p,'lesson').click();
 assert.match(p.url(),/\/choir-tuning-loft\.html$/);
 assert.match(await p.title(),/合唱音准阁楼/);
 assert.equal((await trace(p)).starts.length,0);
 await wait(160);
 const old=await receipt();assert.equal(old.trusted,true);assert.equal(old.raf,0);assert.equal(old.late,0);
 assert.equal(old.starts.length,6);assert.equal(old.stops.length,12);
 for(const e of old.stops.slice(6)){const scheduled=old.stops.find(s=>s.id===e.id);assert.ok(scheduled.at-e.at>1.2);}
 safety(q);await p.close();return {first,ride,keyboardRoutes:true,instantOnLivePreference:true,handoff:{realPagehide:true,latePaints:old.late,canceledVoices:6,persisted:old.persisted}};
}
async function motionExit(b,origin){
 const q=await go(b,origin,1440),{p}=q;
 const receipt=await observeHide(p);
 await id(p,'scene').focus();await p.keyboard.press('ArrowRight');
 await p.waitForFunction(()=>proof.raf>0&&document.body.dataset.motion==='walking');
 await p.getByRole('link',{name:/Overtone 音乐学院/}).click();
 assert.equal(await p.title(),'Academy return fixture');
 await wait(180);
 const old=await receipt();assert.equal(old.late,0);
 const {at,motion,raf,context,trusted,persisted}=old;
 assert.deepEqual({at,motion,raf,context,trusted},{at:'arrival',motion:'still',raf:0,context:0,trusted:true});
 safety(q);await p.close();return {at,motion,raf,context,trusted,persisted,latePaints:old.late};
}
async function native(b,origin){
 const q=await go(b,origin,320,{forced:true,noCanvas:true,seedMute:true}),{p}=q;
 assert.ok(await id(p,'scene').isHidden());
 assert.ok(await id(p,'fallback').isVisible());
 await p.keyboard.press('Tab');await p.keyboard.press('Enter');
 assert.equal(await p.evaluate(()=>document.activeElement.id),'ra-controls');
 await p.keyboard.press('Tab');
 assert.equal(await p.evaluate(()=>document.activeElement.dataset.mark),'arrival');
 await p.keyboard.press('Tab');
 assert.equal(await p.evaluate(()=>document.activeElement.dataset.mark),'bench');
 for(const step of ['bench','west','east','right']){
  await mark(p,step).focus();await p.keyboard.press('Enter');assert.equal(await where(p),step);
 }
 const boot=await unchanged(p);
 assert.equal(boot.frames.length,0);assert.equal(boot.context,0);
 assert.equal(await id(p,'lesson').isVisible(),true);
 assert.equal(await id(p,'muted').isChecked(),true);
 await id(p,'audition').focus();await p.keyboard.press('Enter');
 assert.match(await id(p,'sound').textContent(),/已静音：没有启动试听/);
 const blocked=await trace(p);assert.equal(blocked.context,0);assert.equal(blocked.starts.length,0);
 await id(p,'muted').focus();await p.keyboard.press('Space');
 assert.equal(await id(p,'muted').isChecked(),false);assert.equal((await trace(p)).context,0);
 const pitches=await cue(p,0,true);
 await id(p,'muted').focus();await p.keyboard.press('Space');
 assert.match(await id(p,'sound').textContent(),/已停止试听；本页已静音/);
 assert.equal(await p.evaluate(()=>document.activeElement.id),'ra-muted');
 const stopped=await trace(p);
 assert.equal(stopped.starts.length,6);assert.equal(stopped.stops.length,12);
 for(const e of stopped.stops.slice(6))assert.ok(stopped.stops.find(s=>s.id===e.id).at-e.at>1.2);
 assert.deepEqual(stopped.stored,[]);
 assert.equal(await p.evaluate(()=>localStorage.getItem('overtone-academy-v1')),'{"muted":true,"fixture":1}');
 safety(q);await p.close();return {sameNativeGraph:true,initialGlobalMute:true,mutedZeroContextAndOscillators:true,explicitUnmuteSixOscillators:true,toggleOnStopsAll:true,preferenceNotWritten:true,pitches};
}
(async()=>{
 const host=createServer(async(req,res)=>{
  const file=new URL(req.url,'http://localhost').pathname.slice(1);
  if(!allowed.has(file))return res.writeHead(404).end();
  if(file==='index.html')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end('<!doctype html><title>Academy return fixture</title><p>Local navigation target only.</p>');
  try{const data=await readFile(path.join(root,file));res.writeHead(200,{'Content-Type':MIME[path.extname(file)]}).end(data);}
  catch{res.writeHead(404).end();}
 });
 let b;
 try{
  host.listen(0,'127.0.0.1');await once(host,'listening');
  const origin='http://127.0.0.1:'+host.address().port;
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage','--mute-audio']});
  console.log(JSON.stringify({browser:b.version(),mobile:await mobile(b,origin),desktop:await desktop(b,origin),exitDuringMovement:await motionExit(b,origin),native:await native(b,origin)},null,2));
 }finally{await b?.close();host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
