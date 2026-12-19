'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(process.env.QA_APP_ROOT||resolve(__dirname,'..')),port=Number(process.env.QA_PORT||6878),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium',old=process.env.QA_EXPECT_OLD==='1';
const guide={step:.36,a:[0,2,4],t:[2.52,3.24,3.96,5.04,5.76,6.48]},tr0={step:.28,a:[0,3,5],t:[1.96,2.80,3.36,3.92,4.76,5.32]},tr1={step:.32,a:[0,2,5],t:[2.24,2.88,3.84,4.48,5.12,6.08]},tr2={step:.28,a:[0,2,4],t:[1.96,2.52,3.08,3.92,4.48,5.04]};
const oldWrong=[1.96,2.52,3.08,3.92,4.48,5.04], plan=(p,blind)=>Array.from({length:21},(_,i)=>((!blind||i<7)&&p.a.includes(i%7)?(i>=7&&i%7===0?[155,433]:[495,801]):[320]).map(hz=>[Math.round(i*p.step*1e6),hz])).flat();
(async()=>{const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
try{
 for(let i=0;i<125;i++){if(await fetch(host+'/').then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
 b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']} : {});
 const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce'}),errors=[],external=[];
 p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{if(new URL(r.request().url()).origin===host)return r.continue();external.push(r.request().url());return r.abort();});
 await p.addInitScript(()=>{
  const random=Math.random.bind(Math);
  Math.random=()=>window.qaSevenDraws?.length?window.qaSevenDraws.shift():random();
  const q=window.__conduct={starts:[],contexts:0,keys:[],touchActions:0},AC=window.AudioContext??window.webkitAudioContext,native=OscillatorNode.prototype.start;
  class Observed extends AC{constructor(...a){super(...a);q.contexts++;}}if(window.AudioContext)window.AudioContext=Observed;else window.webkitAudioContext=Observed;
  OscillatorNode.prototype.start=function(at=0,...a){const r=native.call(this,at,...a);q.ctx=this.context;q.starts.push({at,hz:this.frequency.value});return r;};
  document.addEventListener('keydown',e=>{if(e.isTrusted&&q.v&&e.code==='Space'&&e.target.closest?.('#hall-tap')){q.v.stamp=e.timeStamp;q.keys.push(Math.round((q.v.at-q.starts[0].at)*1000));}},true);
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.closest?.('#hall-conduct-recovery-action'))q.touchActions++;},true);
 });
 const f=id=>p.locator('#hall-'+id),mode=x=>p.locator('[data-mode="'+x+'"]');
 const focus=()=>p.evaluate(()=>document.activeElement.id), snap=()=>p.evaluate(()=>({sources:__conduct.starts.length,contexts:__conduct.contexts,phase:document.querySelector('#hall-phase').textContent}));
 await p.goto(host+'/concert-hall.html');await mode('guided').press('Enter');
 A.equal(await mode('transfer').isDisabled(),true);A.equal(await p.locator('[data-cal-apply]').isChecked(),false);
 async function begin(preset,blind=false,actualFirst=false){
  await p.evaluate(()=>{__conduct.starts=[];__conduct.keys=[];});await f('start').press('Enter');
  const expected=plan(preset,blind);await p.waitForFunction(n=>__conduct.starts.length===n,expected.length);
  if(actualFirst)await p.waitForFunction(()=>__conduct.ctx.state==='running'&&__conduct.ctx.currentTime>=__conduct.starts[0].at+.03);
  const got=await p.evaluate(()=>{const q=__conduct,c=q.ctx;q.v={at:c.currentTime,stamp:null};Object.defineProperties(c,{currentTime:{configurable:true,get:()=>q.v.at},getOutputTimestamp:{configurable:true,value:()=>({contextTime:q.v.at,performanceTime:q.v.stamp??0})}});return q.starts.map((x,_,a)=>[Math.round((x.at-a[0].at)*1e6),x.hz]);});
  A.deepEqual(got,expected);A.equal(await focus(),'hall-tap');
 }
 const pos=t=>p.evaluate(t=>{const q=__conduct;q.v.at=q.starts[0].at+t;q.v.stamp=null;},t);
 const raf=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const restore=()=>p.evaluate(()=>{const q=__conduct;delete q.ctx.currentTime;delete q.ctx.getOutputTimestamp;delete q.v;});
 async function keys(ats){for(const at of [...ats].sort((a,b)=>a-b)){await pos(at);await p.keyboard.press('Space');}A.deepEqual(await p.evaluate(()=>__conduct.keys),[...ats].sort((a,b)=>a-b).map(x=>Math.round(x*1000)));}
 const layout=()=>p.evaluate(()=>{const d=document,r=d.getElementById('hall-results-title').getBoundingClientRect(),t=d.getElementById('hall-tap').getBoundingClientRect();return{focus:d.activeElement.id,y:scrollY,h:innerHeight,top:r.top,bottom:r.bottom,padBottom:t.bottom,hidden:d.getElementById('hall-feedback').hidden};});
 async function complete(preset){
  await pos(preset.step*21+.08);await p.waitForFunction(()=>!document.querySelector('#hall-feedback').hidden);await raf();
  const ret={layout:await layout(),summary:await f('summary').textContent(),end:await snap()};
  await restore();return ret;
 }
 async function action(id,to,touch=false){
  const box=f('conduct-recovery'),a=f('conduct-recovery-action');A.equal(await box.isVisible(),true);A.equal(await a.getAttribute('data-action'),id);
  const before=await snap(),note=await f('conduct-recovery-note').textContent();
  if(touch){await a.scrollIntoViewIfNeeded();const hit=await a.evaluate(e=>{const r=e.getBoundingClientRect(),x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;return{x,y,w:r.width,h:r.height,ok:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&document.elementFromPoint(x,y)?.closest('button')===e};});A.ok(hit.ok&&hit.w>=44&&hit.h>=44,JSON.stringify(hit));await p.touchscreen.tap(hit.x,hit.y);}
  else await a.press('Enter');
  await raf();
  A.deepEqual(await snap(),{...before,phase:'待命'},'preparing must not create a native start or a fresh audio context');
  A.equal(await mode(to).getAttribute('aria-pressed'),'true');A.equal(await f('tap').isDisabled(),true);A.equal(await focus(),'hall-start');A.equal(await f('start').textContent(),'开始指挥');
  A.equal(await f('feedback').isHidden(),true);A.equal(await box.isHidden(),true);A.equal(await f('poly-recovery').isHidden(),true);
  const visible=await Promise.all([f('status').textContent(),f('instructions').textContent()]);if(to==='transfer')A.ok(!visible.some(s=>/\d\s*\+\s*\d|本轮分组/.test(s)),JSON.stringify(visible));
  return note;
 }
 const detail=p.locator('#hall-calibration details');await detail.locator('summary').press('Enter');A.equal(await detail.evaluate(d=>d.open),true);
 await begin(guide,false,true);await f('tap').evaluate(e=>e.scrollIntoView({block:'end'}));const before=await layout();A.equal(before.focus,'hall-tap');A.equal(before.hidden,true);
 await keys(guide.t.slice(0,4));const miss=await complete(guide);A.match(miss.summary,/命中 4\/6；多击 0/);A.equal(miss.layout.focus,'hall-results-title');A.equal(await mode('transfer').isDisabled(),true);
 if(old){A.ok(miss.layout.top>=miss.layout.h||miss.layout.bottom>miss.layout.h,JSON.stringify({before,after:miss.layout}));A.equal(await f('conduct-recovery').count(),0);
  console.log(JSON.stringify({old,engine,before,after:miss.layout}));return;}
 A.ok(miss.layout.top>=0&&miss.layout.bottom<=miss.layout.h,JSON.stringify({before,after:miss.layout}));
 const causes=[await action('conduct-practice','guided')];
 await begin(guide);await f('start').press('Enter');await pos(8);await raf();A.equal(await f('feedback').isHidden(),true);A.equal(await f('conduct-recovery').isHidden(),true);A.equal(await focus(),'hall-start');await restore();
 await begin(guide);await keys([...guide.t,2.72,2.92]);await p.keyboard.press('Tab');A.equal(await focus(),'hall-mute');
 const extra=await complete(guide);A.match(extra.summary,/命中 6\/6；多击 2/);A.equal(extra.layout.focus,'hall-mute');A.equal(await mode('transfer').isDisabled(),true);
 causes.push(await action('conduct-practice','guided'));A.notEqual(causes[0],causes[1],'miss and excess-tap practice guidance should distinguish');
 await begin(guide);await keys([...guide.t.slice(0,5),2.72]);const lowered=await complete(guide);A.match(lowered.summary,/命中 5\/6；多击 1.*已解锁迁移/);
 await action('conduct-open-transfer','transfer',true);A.equal(await mode('transfer').isEnabled(),true);
 await p.evaluate(()=>window.qaSevenDraws=[.5/6,4.5/6,2.5/6]);
 await begin(tr0,true,true);await keys(oldWrong);const wrong=await complete(tr0);A.match(wrong.summary,/命中 2\/6；多击 4.*3 \+ 2 \+ 2/);
 const neutral=await action('conduct-return-guide','guided');A.doesNotMatch(neutral,/\d\s*\+\s*\d|第\s*\d\s*格/);A.equal(await mode('transfer').isEnabled(),true);
 await mode('transfer').press('Enter');await begin(tr1,true);await keys(tr1.t);const pass=await complete(tr1);A.match(pass.summary,/命中 6\/6；多击 0.*2 \+ 3 \+ 2/);
 await action('conduct-retry-transfer','transfer');await begin(tr2,true);await f('start').press('Enter');await restore();
 A.equal(await f('conduct-recovery').isHidden(),true);A.deepEqual(errors,[]);A.deepEqual(external,[]);
 const touches=await p.evaluate(()=>__conduct.touchActions);A.equal(touches,1);
 console.log(JSON.stringify({engine,version:b.version(),old,gesture:'trusted keyboard and touchscreen',focusBefore:before,focusAfter:miss.layout,externalFocus:extra.layout.focus,
  results:[miss.summary,extra.summary,lowered.summary,wrong.summary,pass.summary],blindTempoOrder:[.28,.32,.28],touches,noAutoplay:true,hardwareVerified:false}));
}finally{if(b)await b.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
