'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||7280),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium';
const url=host+'/composition-practice-arcade.html?local=not-carried',f=(p,n)=>p.locator('#cpa-'+n);
const roomPaths=['row-mirror-gallery','phase-walk-studio','spectral-voicing-studio','composition-study-wing'];
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(host).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--no-sandbox']}:{})});
  const errors=[],outside=[];
  async function open(native){
   const p=await b.newPage({viewport:{width:320,height:660},hasTouch:true,reducedMotion:native?'reduce':'no-preference',forcedColors:native?'active':'none'});
   p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{if(r.request().url().startsWith(host+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
   await p.addInitScript(native=>{
    const q=window.__arcadeQA={audio:0,writes:0,touches:0};
    if(native)HTMLCanvasElement.prototype.getContext=()=>null;
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(Audio){class Counted extends Audio{constructor(...args){super(...args);q.audio++;}}
     if(window.AudioContext)window.AudioContext=Counted;else window.webkitAudioContext=Counted;}
    for (const k of ['setItem','removeItem','clear']){
     const fn=Storage.prototype[k];Storage.prototype[k]=function(...a){q.writes++;return fn.apply(this,a);};
    }
    document.addEventListener('touchstart',e=>{if(e.isTrusted&&e.target.id==='cpa-canvas')q.touches++;},true);
   },native);
   await p.goto(url);await f(p,'moves').locator('button').first().waitFor();
   A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   return p;
  }
  const ref=p=>p.evaluate(()=>document.referrer);
  const state=p=>f(p,'canvas').evaluate(e=>({...e.dataset}));
  const stats=p=>p.evaluate(()=>__arcadeQA);
  const waypoint=(p,id)=>p.waitForFunction(x=>{const d=document.querySelector('#cpa-canvas').dataset;return d.state==='stationary'&&d.waypoint===x;},id);
  const direction=(p,id)=>f(p,'moves').locator('[data-direction="'+id+'"]');
  const p=await open(false);
  await waypoint(p,'entry');A.ok(await f(p,'enter').isDisabled());
  const target=await p.evaluate(async()=>{
   const a=await import('/src/composition-practice-arcade-scene.js'),m=await import('/src/composition-practice-arcade-model.js');
   const r=document.querySelector('#cpa-canvas').getBoundingClientRect();
   return a.projectCompositionPracticeArcade(Math.round(r.width),Math.round(r.height),m.getArcade(),m.getView(m.enterArcade()))
    .targets.find(t=>t.kind==='move'&&t.value==='concourse');
  });
  A.ok(target&&target.w>=44&&target.h>=44,JSON.stringify(target));
  await f(p,'canvas').tap({position:{x:target.x,y:target.y}});
  await p.waitForFunction(()=>document.querySelector('#cpa-canvas').dataset.state==='moving');
  A.ok(await f(p,'enter').isDisabled());
  await waypoint(p,'concourse');
  await f(p,'canvas').press('ArrowUp');
  await p.waitForFunction(()=>{const d=document.querySelector('#cpa-canvas').dataset;return d.state==='moving'&&Number(d.x)>.55;});
  const bent=await state(p);A.ok(Number(bent.x)>.55&&Number(bent.z)<3.45);
  A.ok(await f(p,'enter').isDisabled());
  await f(p,'canvas').press('Escape');await waypoint(p,'concourse');
  A.equal((await state(p)).x,'0.0000');
  await direction(p,'north').press('Enter');await waypoint(p,'phase');
  A.equal(new URL(p.url()).pathname,'/composition-practice-arcade.html');
  const door=await p.evaluate(async()=>{
   const a=await import('/src/composition-practice-arcade-scene.js'),m=await import('/src/composition-practice-arcade-model.js');
   let s=m.startMove(m.enterArcade(),'concourse');s=m.advanceMove(s,1e4);s=m.startMove(s,'phase');s=m.advanceMove(s,1e4);
   const r=document.querySelector('#cpa-canvas').getBoundingClientRect();
   return a.projectCompositionPracticeArcade(Math.round(r.width),Math.round(r.height),m.getArcade(),m.getView(s))
    .targets.find(t=>t.kind==='door'&&t.value==='phase');
  });
  A.ok(door&&door.w>=44&&door.h>=44,JSON.stringify(door));
  await f(p,'canvas').tap({position:{x:door.x,y:door.y}});
  A.equal(await p.evaluate(()=>document.activeElement.id),'cpa-enter');
  A.equal(new URL(p.url()).pathname,'/composition-practice-arcade.html');
  A.deepEqual(await stats(p),{audio:0,writes:0,touches:2});
  await f(p,'enter').press('Enter');await p.waitForURL('**/phase-walk-studio.html');A.equal(await ref(p),'');
  A.equal(new URL(p.url()).search,'');
  await p.locator('footer a[href="./composition-practice-arcade.html"]').click();await waypoint(p,'entry');A.equal(await ref(p),'');
  // Real explicit return above opens a cold document. The following
  // synthesized persisted pageshow separately exercises the defensive reset.
  await direction(p,'south').press('Enter');await waypoint(p,'curriculum');A.ok(await f(p,'enter').isEnabled());
  await p.evaluate(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  await waypoint(p,'entry');A.ok(await f(p,'enter').isDisabled());
  A.deepEqual(await stats(p),{audio:0,writes:0,touches:0});await p.close();
  const n=await open(true);
  A.ok(await f(n,'canvas').isHidden());A.ok(await f(n,'fallback').isVisible());
  A.ok(await direction(n,'north').evaluate(e=>e.getBoundingClientRect().height>=44));
  await direction(n,'north').press('Enter');await waypoint(n,'concourse');
  await direction(n,'east').press('Enter');await waypoint(n,'spectrum');
  A.ok(await f(n,'enter').isEnabled());A.equal(new URL(n.url()).pathname,'/composition-practice-arcade.html');
  const direct=f(n,'direct-links').locator('a');
  A.deepEqual(await direct.evaluateAll(es=>es.map(a=>a.getAttribute('href'))),roomPaths.map(x=>'./'+x+'.html'));
  A.deepEqual(await stats(n),{audio:0,writes:0,touches:0});
  await direct.last().press('Enter');await n.waitForURL('**/composition-study-wing.html');A.equal(await ref(n),'');await n.close();
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),trustedPortalAndPathTouch:2,bentRoute:true,noAutoEntry:true,
   newDocumentColdReturn:true,simulatedPersistedReset:true,directPureBypass:true,bareNoReferrer:true,audioOrScore:false,physicalVerified:false}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
