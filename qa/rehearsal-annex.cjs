const assert=require('node:assert/strict');
const {createServer}=require('node:http'),{once}=require('node:events'),{readFile}=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const allowed=new Set(['rehearsal-annex.html','choir-tuning-loft.html','index.html','assets/overtone.svg',
 ...['model.js','scene.js','game.js','audio.js'].map(s=>'src/choir-tuning-loft-'+s),
 'src/choir-tuning-loft.css','src/rehearsal-annex.css','reed-breath-bridge.html','src/reed-breath-bridge.css',
 ...['model.js','scene.js','game.js','audio.js'].map(s=>'src/reed-breath-bridge-'+s),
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
async function projectedReed(p,kind){
 await id(p,'scene').scrollIntoViewIfNeeded();
 const pt=await p.evaluate(async kind=>{
  const m=await import('/src/rehearsal-annex-model.js'),s=await import('/src/rehearsal-annex-scene.js');
  const r=document.querySelector('#ra-scene').getBoundingClientRect();
  const pads=s.practiceTargets(r.width,r.height,{at:m.MARKS.bench.pos,station:'reed'});
  const target=pads.find(t=>t.key===kind);
  return {at:[Math.round(target.point[0]+r.left),Math.round(target.point[1]+r.top)],radius:target.radius,
   gap:Math.hypot(pads[0].point[0]-pads[1].point[0],pads[0].point[1]-pads[1].point[1])-pads[0].radius-pads[1].radius};
 },kind);
 assert.equal(await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,pt.at),'ra-scene');
 assert.ok(pt.gap>9);return pt;
}
async function heardReed(p,kind,offset,act){
 const expected=await p.evaluate(async kind=>{
  const {reedExcerpt}=await import('/src/rehearsal-annex-model.js');
  const q=reedExcerpt(kind);
  return q.segments.flatMap(n=>[1,2,3,5,7].map(mult=>({hz:440*2**((n.midi-69)/12)*mult,when:n.when,stop:n.stop})));
 },kind);
 assert.equal(expected.length,50);
 await act();
 await p.waitForFunction(({n,k})=>proof.starts.length===n&&document.querySelector('#ra-sound').textContent.includes('正在听：木管 '+k),{n:offset+expected.length,k:kind.toUpperCase()});
 const rec=await trace(p);assert.equal(rec.context,1);
 const onset=rec.starts[offset].at;
 for(const [i,e] of expected.entries()){
  const n=rec.starts[offset+i],end=rec.stops.find(q=>q.id===offset+i);
  eq(n.hz,e.hz,.001);eq(n.at-onset,e.when,.000001);eq(end.at-onset,e.stop,.000001);
 }
 assert.deepEqual(rec.stored,[]);return rec;
}
function canceled(rec,a,b){
 return rec.stops.filter((s,i,all)=>s.id>=a&&s.id<b&&all.slice(0,i).some(v=>v.id===s.id&&v.at>s.at+.035));
}
const links=async p=>[await id(p,'reed-lesson').isVisible(),await id(p,'lesson').isVisible()];
async function annexStations(b,origin){
 const q=await go(b,origin,320,{reduced:true}),{p}=q;
 assert.deepEqual(await links(p),[false,false]);
 assert.ok(await id(p,'reed-a').isHidden());assert.ok(await id(p,'audition').isHidden());
 const a=(await hit(p,'bench')).slice(0,2);await p.touchscreen.tap(...a);
 assert.equal(await where(p),'bench');
 assert.deepEqual(await links(p),[true,false]);
 assert.ok(await id(p,'reed-a').isVisible());assert.ok(await id(p,'reed-b').isVisible());
 assert.ok(await id(p,'audition').isHidden());
 assert.match(await id(p,'station-prompt').textContent(),/同一段木管谱/);
 const first=await projectedReed(p,'a');
 await touchSwipe(p,...first.at);assert.equal(await where(p),'bench');
 assert.ok((await trace(p)).stageInput.some(v=>v[0]==='pointercancel'));
 assert.equal((await unchanged(p)).context,0);
 const firstReal=await projectedReed(p,'a');
 const A=await heardReed(p,'a',0,()=>p.touchscreen.tap(...firstReal.at));
 const second=await projectedReed(p,'b');
 const B=await heardReed(p,'b',50,()=>p.touchscreen.tap(...second.at));
 assert.ok(canceled(B,0,50).length>=40);
 assert.ok(B.stops.findIndex(s=>s.id===0&&s.at<A.stops.find(q=>q.id===0).at) < B.stops.findIndex(s=>s.id===50));
 await photo(p,'annex-320-woodwind-b-playing');
 for(const dest of ['west','east','center']){
  const pt=await hit(p,dest);await p.touchscreen.tap(pt[0],pt[1]);assert.equal(await where(p),dest);
  assert.ok(await id(p,'reed-a').isHidden());
  assert.deepEqual(await links(p),[false,dest==='center']);
 }
 const closure=await unchanged(p);
 assert.ok(canceled(closure,50,100).length>=40);assert.equal(closure.starts.length,100);assert.equal(closure.context,1);
 assert.match(await id(p,'sound').textContent(),/已经停止试听/);
 const choir=await cue(p,100);
 assert.equal((await trace(p)).context,1);
 assert.equal((await trace(p)).starts.length,106);
 await p.keyboard.press('Escape');
 assert.match(await id(p,'sound').textContent(),/已停止/);
 const noAudioFiles=q.requests.every(s=>!/\.(mp3|wav|flac)$/.test(s));assert.ok(noAudioFiles);
 safety(q);await p.close();
 return {sameContextAcrossReedAReedBChoir:true,firstPad:firstReal,secondPad:second,reedA:50,reedB:50,choir,oldCanceledBeforeNew:canceled(B,0,50).length,canceledOnDeparture:canceled(closure,50,100).length,noAudioFiles};
}
async function mutedReedAndHandoff(b,origin){
 const q=await go(b,origin,320,{forced:true,noCanvas:true,seedMute:true}),{p}=q;
 assert.ok(await id(p,'fallback').isVisible());
 await mark(p,'bench').focus();await p.keyboard.press('Enter');assert.equal(await where(p),'bench');
 assert.deepEqual(await links(p),[true,false]);
 assert.ok(await id(p,'muted').isChecked());
 await id(p,'reed-a').focus();await p.keyboard.press('Enter');
 assert.match(await id(p,'sound').textContent(),/已静音：没有启动试听/);
 assert.equal((await trace(p)).context,0);assert.equal((await trace(p)).starts.length,0);
 await id(p,'muted').focus();await p.keyboard.press('Space');assert.equal((await trace(p)).context,0);
 const keyboard=async key=>{await id(p,'reed-'+key).focus();await p.keyboard.press('Enter');};
 await heardReed(p,'b',0,()=>keyboard('b'));
 await id(p,'muted').focus();await p.keyboard.press('Space');
 assert.match(await id(p,'sound').textContent(),/本页已静音/);
 const muted=await trace(p);assert.ok(canceled(muted,0,50).length>=40);assert.equal(muted.frames.length,0);
 assert.equal(await p.evaluate(()=>localStorage.getItem('overtone-academy-v1')),'{"muted":true,"fixture":1}');
 assert.deepEqual(muted.stored,[]);
 await p.keyboard.press('Space');await heardReed(p,'a',50,()=>keyboard('a'));
 const receipt=await observeHide(p);await id(p,'reed-lesson').click();
 assert.match(await p.title(),/木管换气连桥/);
 const closed=await receipt();
 assert.equal(closed.trusted,true);assert.equal(closed.raf,0);assert.equal(closed.late,0);
 assert.ok(canceled(closed,50,100).length>=40);
 await p.waitForFunction(()=>document.querySelector('#rb-muted')?.checked===true);
 assert.equal((await trace(p)).context,0);safety(q);await p.close();
 return {nativeKeyboard:true,inheritedMuteZeroContext:true,muteDuringPlaybackCanceled:canceled(muted,0,50).length,handoffCanceled:canceled(closed,50,100).length,handoffDestination:'reed-breath-bridge.html',preferenceUnchanged:true};
}
async function pcmAtBothStations(b,origin){
 const q=await go(b,origin,320,{reduced:true}),{p}=q;
 const data=await p.evaluate(async()=>{
  const model=await import('/src/rehearsal-annex-model.js');
  const reed=await import('/src/reed-breath-bridge-model.js');
  const {renderReedPlan}=await import('/src/reed-breath-bridge-audio.js');
  const {loftAudio}=await import('/src/choir-tuning-loft-audio.js');
  const rate=48000;
  const channels=b=>Array.from({length:b.numberOfChannels},(_,i)=>b.getChannelData(i));
  async function render(p){
   const ctx=new OfflineAudioContext(2,Math.ceil((p.duration+.18)*rate),rate);
   renderReedPlan(ctx,p,0);return channels(await ctx.startRendering());
  }
  const [a,b,originalA,originalB]=await Promise.all([
   render(model.reedExcerpt('a')),render(model.reedExcerpt('b')),
   render(reed.schedule(reed.ROUNDS.guide,[[6,23],[6,26]])),
   render(reed.schedule(reed.ROUNDS.guide,[[6,23],[9,26]]))
  ]);
  const windowRms=(data,t0,t1)=>{
   const from=Math.ceil(t0*rate),to=Math.floor(t1*rate);
   return data.map(samples=>{let sum=0;for(let i=from;i<to;i++)sum+=samples[i]**2;return Math.sqrt(sum/(to-from));});
  };
  const delta=(data,reference,until)=>{
   const n=Math.floor(until*rate);let max=0;
   for(let k=0;k<data.length;k++)for(let i=0;i<n;i++)max=Math.max(max,Math.abs(data[k][i]-reference[k][i]));
   return max;
  };
  const tone=(samples,lo,hi,hz)=>{
   const from=Math.ceil(lo*rate),to=Math.floor(hi*rate);let re=0,im=0;
   for(let j=from;j<to;j++){
    const w=.5-.5*Math.cos(2*Math.PI*(j-from)/(to-from-1)),φ=2*Math.PI*hz*j/rate;
    re+=samples[j]*w*Math.cos(φ);im+=samples[j]*w*Math.sin(φ);
   }
   return 2*Math.hypot(re,im)/(to-from);
  };
  async function choirAt(id){
   const p=model.cueAt(model.MARKS[id].pos);
   const ctx=new OfflineAudioContext(2,Math.ceil((p.duration+.25)*rate),rate);
   const facade={state:'running',currentTime:0,destination:ctx.destination,
    createGain:ctx.createGain.bind(ctx),createStereoPanner:ctx.createStereoPanner.bind(ctx),createOscillator:ctx.createOscillator.bind(ctx)};
   const transport=loftAudio(()=>facade);
   await transport.play(p);const pcm=channels(await ctx.startRendering());transport.stop();
   return {head:windowRms(pcm,0,.06),body:windowRms(pcm,.24,3.17),tail:windowRms(pcm,3.48,3.61),
    fundamentals:p.events.map(e=>e.partials[0].f),fitted:p.events.map(e=>tone(pcm[0],.3,3.1,e.partials[0].f))};
  }
  const t=reed.ROUNDS.guide.step,end=22*t;
  return {rate,cropSeconds:end,
   cropOriginalADelta:delta(a,originalA,end),cropOriginalBDelta:delta(b,originalB,end),
   hole:{a:windowRms(a,6*t+.06,8*t-.06),b:windowRms(b,6*t+.06,8*t-.06),
    f4:tone(b[1],6*t+.064,8*t-.055,440*2**((65-69)/12)),adjacentTone:tone(b[1],6*t+.064,8*t-.055,440*2**((66-69)/12))},
   writtenRest:{a:windowRms(a,16*t+.05,18*t-.05),b:windowRms(b,16*t+.05,18*t-.05)},
   tails:{a:windowRms(a,end+.012,end+.13),b:windowRms(b,end+.012,end+.13)},
   choir:{center:await choirAt('center'),right:await choirAt('right')}};
 });
 assert.ok(data.cropOriginalADelta<=.000001&&data.cropOriginalBDelta<=.000001);
 for(const v of [data.hole.a,data.writtenRest.a,data.writtenRest.b,data.tails.a,data.tails.b,data.choir.center.head,data.choir.center.tail,data.choir.right.head,data.choir.right.tail])assert.deepEqual(v,[0,0]);
 assert.ok(data.hole.b.every(x=>x>.01));assert.ok(data.hole.f4>data.hole.adjacentTone*8);
 assert.deepEqual(data.choir.center.fundamentals,data.choir.right.fundamentals);
 assert.ok(data.choir.center.body.every(x=>x>.01));assert.ok(data.choir.right.fitted.every(x=>x>.01));
 assert.ok(data.choir.right.body[0]/data.choir.right.body[1]>data.choir.center.body[0]/data.choir.center.body[1]*1.15);
 safety(q);await p.close();return data;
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
  const result={browser:b.version()};
  if(!process.env.QA_STATIONS_ONLY)Object.assign(result,{mobile:await mobile(b,origin),desktop:await desktop(b,origin),exitDuringMovement:await motionExit(b,origin),native:await native(b,origin)});
  Object.assign(result,{stations:await annexStations(b,origin),nativeReed:await mutedReedAndHandoff(b,origin),pcm:await pcmAtBothStations(b,origin)});
  console.log(JSON.stringify(result,null,2));
 }finally{await b?.close();host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
