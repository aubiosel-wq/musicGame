'use strict';
// Genuine browser input, actual native scheduling and Canvas. Timestamps controlled, not hardware evidence.
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(process.env.QA_APP_ROOT||resolve(__dirname,'..')),port=Number(process.env.QA_PORT||6875),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium',old=process.env.QA_EXPECT_OLD==='1';
const guide={step:.36,accents:[0,2,4]},tr0={step:old?.29:.28,accents:[0,3,5]},tr1={step:.32,accents:[0,2,5]},indices=[0,1,2,3,4,5,6,7,8,9,10,11,12,13];
const expect=(recipe,blind)=>Array.from({length:21},(_,i)=>{
 const strong=(!blind||i<7)&&recipe.accents.includes(i%7);
 return (strong?(i>=7&&i%7===0?[155,433]:[495,801]):[320]).map(hz=>[Math.round(i*recipe.step*1e6),hz]);
}).flat();
const targets=(recipe)=>[7,14].flatMap(start=>recipe.accents.map(i=>(start+i)*recipe.step));
(async()=>{const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let browser;try{
 for(let i=0;i<125;i++){if(await fetch(host+'/').then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('test server not ready');await new Promise(r=>setTimeout(r,50));}
 browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--no-sandbox']}:{})});
 const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true}),errors=[],external=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==host){external.push(u.href);return r.abort();}
  if(u.pathname!=='/src/concert-hall-scene.js')return r.continue();
  const res=await r.fetch(),src=await res.text(),marker='export function mountConcertHall';A.equal(src.split(marker).length,2);
  return r.fulfill({contentType:'text/javascript; charset=utf-8',body:src.replace(marker,'function actualMountConcertHall')+
   '\nexport function mountConcertHall(c){const s=actualMountConcertHall(c);return {...s,render(x){window.__seven.frames.push(x);return s.render(x);}}}'});});
 await p.addInitScript(()=>{
  const random=Math.random.bind(Math);
  Math.random=()=>window.qaSevenDraws?.length?window.qaSevenDraws.shift():random();
  const q=window.__seven={starts:[],frames:[],inputs:[],rasters:new Map()},native=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(at=0,...a){const out=native.call(this,at,...a);q.ctx=this.context;q.starts.push({at,hz:this.frequency.value});return out;};
  for(const k of ['keydown','pointerdown'])document.addEventListener(k,e=>{
   if(!e.isTrusted||!q.v||e.target.closest?.('#hall-tap')?.id!=='hall-tap')return;
   if(k==='keydown'&&e.code!=='Space'||k==='pointerdown'&&e.pointerType!=='touch')return;
   q.v.stamp=e.timeStamp;q.inputs.push([k,Math.round((q.v.at-q.starts[0].at)*1000)]);
  },true);
 });
 const f=id=>p.locator('#hall-'+id),mode=id=>p.locator('[data-mode="'+id+'"]');
 await p.goto(host+'/concert-hall.html');await mode('guided').press('Enter');
 A.equal(await mode('transfer').isDisabled(),true);A.equal(await p.locator('[data-cal-apply]').isChecked(),false);
 async function start(recipe,blind=false,proveRunning=false){
  await p.evaluate(()=>{const q=__seven;q.starts=[];q.frames=[];q.inputs=[];q.rasters.clear();});
  await f('start').press('Enter');
  const want=expect(recipe,blind);
  await p.waitForFunction(n=>__seven.starts.length===n,want.length);
  if(proveRunning)await p.waitForFunction(()=>__seven.ctx.state==='running'&&__seven.ctx.currentTime>__seven.starts[0].at+.025);
  const native=await p.evaluate(()=>{const q=__seven,t0=q.starts[0].at,c=q.ctx;q.v={at:c.currentTime,stamp:null};Object.defineProperties(c,{currentTime:{configurable:true,get:()=>q.v.at},getOutputTimestamp:{configurable:true,value:()=>({contextTime:q.v.at,performanceTime:q.v.stamp??0})}});return q.starts.map(e=>[Math.round((e.at-t0)*1e6),e.hz]);});
  A.deepEqual(native,want);A.equal(await f('tap').evaluate(x=>x===document.activeElement),true);return native.length;
 }
 const pos=async(t,frame=true)=>p.evaluate(async({t,frame})=>{const q=__seven;q.v.at=q.starts[0].at+t;q.v.stamp=null;
  if(frame)await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const read=id=>document.getElementById('hall-'+id).textContent;
  return {status:read('status'),phase:read('phase')};},{t,frame});
 const key=async t=>{await pos(t,false);await p.keyboard.press('Space');};
 async function touch(t){
  const hit=f('tap');await hit.scrollIntoViewIfNeeded();await pos(t,false);
  const rect=await hit.evaluate(x=>{const r=x.getBoundingClientRect(),cx=(r.left+r.right)/2,cy=(r.top+r.bottom)/2;return{cx,cy,w:r.width,h:r.height,valid:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&document.elementFromPoint(cx,cy)?.closest('button')===x};});
  A.ok(rect.valid&&rect.w>=44&&rect.h>=44,JSON.stringify(rect));await p.touchscreen.tap(rect.cx,rect.cy);return [rect.w,rect.h];
 }
 async function frames(recipe){
  const out=await p.evaluate(async({step,indices})=>{const q=__seven,c=document.querySelector('canvas'),out=[];
   for(const i of indices){const count=q.frames.length;q.v.at=q.starts[0].at+(i+.17)*step;q.v.stamp=null;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const s=q.frames.at(-1),data=c.toDataURL();if(!q.rasters.has(data))q.rasters.set(data,q.rasters.size+1);
    out.push({i,newFrame:q.frames.length>count,a:s.groupA,b:s.groupB,pulse:s.pulse,running:s.running,reduced:s.reducedMotion,raster:q.rasters.get(data),len:data.length});}
   return out;},{step:recipe.step,indices});
  A.ok(out.every(r=>r.newFrame&&r.len>300),JSON.stringify(out));return out;
 }
 const assertPrep=(rows,recipe,blind,reduced)=>{
  const prep=rows.slice(0,7),score=rows.slice(7);
  A.ok(rows.every(x=>x.reduced===reduced));
  A.deepEqual(prep.map(r=>r.a>.07),indices.slice(0,7).map(i=>(!blind||old)&&recipe.accents.includes(i)));
  A.deepEqual(prep.map(r=>r.b>.07),indices.slice(0,7).map(i=>(!blind||old)&&!recipe.accents.includes(i)));
  if(blind&&!old)A.ok(prep.every(r=>r.a===0&&r.b===0));
  A.ok(prep.every(r=>r.running&&Math.abs(r.pulse-(r.i+.17)/7)<1e-9),JSON.stringify(prep));
  if(blind){A.ok(score.every(r=>!r.running&&r.pulse===0&&r.a===0&&r.b===0));A.equal(new Set(score.map(r=>r.raster)).size,1);}
  if(reduced)A.equal(new Set(prep.map(r=>r.raster)).size,blind&&!old?1:2);
  return {sourceLit:prep.filter(r=>r.a>.07).map(r=>r.i),prepRasters:new Set(prep.map(r=>r.raster)).size};
 };
 async function finish(recipe){
  await pos(21*recipe.step+.08,false);await f('feedback').waitFor({state:'visible'});
  const out={summary:await f('summary').textContent(),title:await f('results-title').textContent(),details:await f('results').locator('li').allTextContents(),keys:await p.evaluate(()=>__seven.inputs)};
  await p.evaluate(()=>{const q=__seven;delete q.ctx.currentTime;delete q.ctx.getOutputTimestamp;delete q.v;});return out;
 }
 async function early(recipe,times,blind){
  const before=await pos(times[0]),inside=await pos(times[1]);A.deepEqual(inside,before);A.equal(before.phase,'预备小节');
  if(old)A.match(before.status,/不计分/);else{A.match(before.status,/准备击拍/);A.doesNotMatch(before.status,/不计分|不记分/);}
  await key(times[0]);const geom=blind?await touch(times[1]):(await key(times[1]),null);
  A.deepEqual(await pos(times[1]),before);
  A.equal(await p.evaluate(()=>__seven.starts.length),blind?24:30,'7/8 does not add player audio');
  const real=await pos(7*recipe.step+.012);A.equal(real.phase,blind?'独立击拍':'击拍小节 1 / 2');
  return {before:before.status,geom};
 }
 const guidedCount=await start(guide,false,true);
 const guided=assertPrep(await frames(guide),guide,false,false);
 await p.emulateMedia({reducedMotion:'reduce'});const guidedStill=assertPrep(await frames(guide),guide,false,true);
 const guideEarly=await early(guide,[2.380,2.470],false),under=await finish(guide);
 A.match(under.summary,/命中 1\/6；多击 0 次；平均绝对误差 50/);A.match(under.details[0],/提前 50 毫秒/);A.deepEqual(under.keys,[['keydown',2380],['keydown',2470]]);
 A.equal(await mode('transfer').isDisabled(),true);
 await start(guide);for(const t of targets(guide))await key(t);
 const guidePass=await finish(guide);A.match(guidePass.summary,/命中 6\/6；多击 0/);A.equal(await mode('transfer').isDisabled(),false);
 await mode('transfer').press('Enter');
 if(!old)await p.evaluate(()=>window.qaSevenDraws=[.5/6,4.5/6]);
 const attempts=[];
 for(const [k,recipe] of [tr0,tr1].entries()){
  await p.emulateMedia({reducedMotion:'no-preference'});const audioStarts=await start(recipe,true,true);
  A.equal(await f('feedback').isHidden(),true);A.doesNotMatch(await f('instructions').textContent(),/\d\s*\+\s*\d/);
  const open=assertPrep(await frames(recipe),recipe,true,false);
  await p.emulateMedia({reducedMotion:'reduce'});const still=assertPrep(await frames(recipe),recipe,true,true);
  let edge=null;
  if(k===0)edge=await early(recipe,old?[1.890,1.980]:[1.820,1.910],true);else{for(const t of targets(recipe))await key(t);}
  const r=await finish(recipe);
  if(k===0){A.match(r.summary,/命中 1\/6；多击 0 次；平均绝对误差 50.*3 \+ 2 \+ 2/);A.match(r.details[0],/提前 50 毫秒/);A.deepEqual(r.keys,old?[['keydown',1890],['pointerdown',1980]]:[['keydown',1820],['pointerdown',1910]]);}
  else{A.match(r.summary,/命中 6\/6；多击 0.*2 \+ 3 \+ 2/);A.match(r.title,/已通过/);}
  attempts.push({audioStarts,open,still,edge,summary:r.summary});
 }
 A.deepEqual(errors,[]);A.deepEqual(external,[]);
 console.log(JSON.stringify({engine,version:browser.version(),old,guidedCount,guided,guidedStill,guideEarly,guidePass:guidePass.summary,attempts,nativeScheduled:true,controlledClock:true,hardwareVerified:false}));
}finally{if(browser)await browser.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
