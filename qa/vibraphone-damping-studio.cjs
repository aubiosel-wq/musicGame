// Actual player path and native oscillator timing, not physical bar damping.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),
 {once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5988),
 origin='http://127.0.0.1:'+port,root=process.env.QA_TREE||resolve(__dirname,'..');
const q=p=>k=>p.locator('#vds-'+k);
const guide=[['spot',67,4],['spot',69,6],['pedal',null,8]],
 transfer=[['spot',70,3],['spot',72,5],['spot',74,8],['pedal',null,9]];
async function choose(p,i,[type,bar,tick],commit=true){
 const r=q(p);await r('action').selectOption(String(i));await r('tool').selectOption(type);
 if(bar!==null)await r('bar').selectOption(String(bar));await r('tick').selectOption(String(tick));
 if(commit)await r('commit').press('Enter');
}
async function complete(p,actions){for(const [i,a] of actions.entries())await choose(p,i,a);}
async function trial(b,opt={}){
 const viewport=opt.compact?{width:320,height:568}:{width:1440,height:900};
 const p=await b.newPage({viewport,reducedMotion:'reduce',forcedColors:opt.forced?'active':'none',hasTouch:!!opt.compact});
 p.setDefaultTimeout(9000);
 const errors=[],off=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(off.push(r.request().url()),r.abort()));
  await p.addInitScript(deny=>{
   if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
   const q=window.__vdsQA={ctx:0,osc:[],touch:0};
   const C=window.AudioContext||window.webkitAudioContext;
   document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='vds-canvas')q.touch++;},true);
   const bump=k=>sessionStorage.setItem('vds-fixture-'+k,String(1+Number(sessionStorage.getItem('vds-fixture-'+k)||0)));
   if(!C)return;
   class Probe extends C{
    constructor(...a){super(...a);q.ctx++;}
    createOscillator(){
     const n=super.createOscillator(),start=n.start.bind(n),stop=n.stop.bind(n),
      freq=n.frequency.setValueAtTime.bind(n.frequency);let f,row;
     n.frequency.setValueAtTime=(v,t)=>{f=v;return freq(v,t);};
     n.start=(t,...a)=>{row={t,hz:f??n.frequency.value,end:null};q.osc.push(row);bump('starts');return start(t,...a);};
     n.stop=(...a)=>{if(a.length&&row)row.end=a[0];else if(!a.length)bump('stops');return stop(...a);};
     return n;
    }
   }
   if(window.AudioContext)window.AudioContext=Probe;else window.webkitAudioContext=Probe;
  },!!opt.deny);
  await p.goto(origin+'/');
  if(opt.compact){
   await p.getByRole('button',{name:'Open navigation'}).press('Enter');
   await p.locator('[data-action="nav-toggle"][aria-expanded="true"]').waitFor({state:'attached'});
  }
  const a=p.locator('a[href="./vibraphone-damping-studio.html"]');await a.waitFor({state:'visible',timeout:14000});
  await Promise.all([p.waitForURL('**/vibraphone-damping-studio.html'),a.press('Enter')]);
  const r=q(p);await r('action').locator('option').nth(2).waitFor({state:'attached'});
  const note=m=>r('rows').locator('[data-midi="'+m+'"]');
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),viewport.width);
  A.equal(await p.evaluate(()=>window.__vdsQA.ctx),0);A.equal(await r('canvas').isHidden(),!!(opt.deny||opt.forced));
  if(opt.compact&&!opt.deny&&!opt.forced){
   const canvas=r('canvas');await canvas.scrollIntoViewIfNeeded();
   const lookup=()=>p.evaluate(async()=>{
    const {getStudy}=await import('/src/vibraphone-damping-studio-model.js');
    const {projectVibraphoneDamping}=await import('/src/vibraphone-damping-studio-scene.js');
    const n=document.getElementById('vds-canvas'),rect=n.getBoundingClientRect();
    const t=projectVibraphoneDamping(n.clientWidth,n.clientHeight,getStudy('guide'),{tool:'spot',page:0}).targets.find(x=>x.kind==='bar'&&x.value===67);
    if(!t)return null;
    const x=rect.left+n.clientLeft+t.x,y=rect.top+n.clientTop+t.y;
    return {x,y,w:t.w,h:t.h,hit:document.elementFromPoint(x,y)===n};
   });
   let t=await lookup();
   if(t&&!t.hit){await p.evaluate(y=>scrollBy(0,y-innerHeight*.63),t.y);t=await lookup();}
   A.ok(t?.hit&&t.w>=44&&t.h>=44,JSON.stringify(t));await p.touchscreen.tap(t.x,t.y);
   A.equal(await p.evaluate(()=>window.__vdsQA.touch),1);A.equal(await r('bar').inputValue(),'67');
  }
  const grade=async want=>{
   await r('check').press('Enter');A.equal(await r('result').getAttribute('data-pass'),String(want));
  };
  const count=k=>p.evaluate(k=>Number(sessionStorage.getItem('vds-fixture-'+k)||0),k);
  const play=async name=>{
   const before=await p.evaluate(()=>window.__vdsQA.osc.length);
   await r(name).press('Enter');
   await p.waitForFunction(n=>window.__vdsQA.osc.length>n,before,{timeout:4200});
   return p.evaluate(n=>window.__vdsQA.osc.slice(n),before);
  };
  const expectedGraph=(rows,parts,tick)=>{
   const t0=Math.min(...rows.map(v=>v.t));
   for(const [m,st,en] of parts){
    const want=440*2**((m-69)/12);
    A.ok(rows.some(x=>Math.abs(x.hz-want)<1e-4&&Math.abs(x.t-t0-st*tick)<1e-7&&Math.abs(x.end-t0-en*tick)<1e-7),JSON.stringify({parts,m,st,en,rows}));
   }
  };
  await choose(p,0,guide[0],false);await grade(false);
  await complete(p,guide);await grade(true);
  if(!opt.compact){
   const ref=await play('reference');expectedGraph(ref,[[60,0,8],[64,0,8],[67,2,4],[69,4,6]],.24);await r('stop').press('Enter');
   const authored=await play('play-draft');expectedGraph(authored,[[60,0,8],[64,0,8],[67,2,4],[69,4,6]],.24);await r('stop').press('Enter');
  }
  await r('transfer').press('Enter');
  await complete(p,[['pedal',null,3],...transfer.slice(1)]);
  await grade(false);await r('trace').press('Enter');
  A.equal(await note(55).getAttribute('data-actual-end'),'3');
  A.equal(await note(62).getAttribute('data-actual-end'),'3');
  A.equal(await note(72).getAttribute('data-actual-end'),'5','new bar at same tick survives earlier clear');
  if(!opt.compact){
   const foil=await play('play-draft');expectedGraph(foil,[[55,0,3],[62,0,3],[70,1,3],[72,3,5],[74,6,8]],.21);
   await r('stop').press('Enter');
  }
  await choose(p,0,transfer[0]);await grade(true);await r('trace').press('Enter');
  A.equal(await note(55).getAttribute('data-actual-end'),'9');
  A.equal(await note(62).getAttribute('data-actual-end'),'9');
  await choose(p,4,['spot',72,3]);await grade(false);
  await r('trace').press('Enter');A.equal(await note(72).getAttribute('data-actual-end'),'5');
  await r('remove').press('Enter');await grade(true);
  await choose(p,3,['spot',55,9]);await choose(p,4,['spot',62,9]);await grade(false);
  await r('trace').press('Enter');A.equal(await note(55).getAttribute('data-actual-end'),'9');
  A.equal(await note(62).getAttribute('data-actual-end'),'9');
  await r('remove').press('Enter');await choose(p,3,transfer[3]);await grade(true);
  if(!opt.compact){
   const proper=await play('play-draft');expectedGraph(proper,[[55,0,9],[62,0,9],[70,1,3],[72,3,5],[74,6,8]],.21);
   const starts=await count('starts'),stops=await count('stops');
   const home=p.locator('header a[href="./index.html"], header a[href="/"]').first();
   await Promise.all([p.waitForURL(u=>['/','/index.html'].includes(u.pathname)),home.press('Enter')]);
   A.ok(await count('stops')>stops);await p.goBack();await r('reference').waitFor({state:'attached'});
   A.equal(await count('starts'),starts);
  }else A.equal(await p.evaluate(()=>window.__vdsQA.ctx),0);
  A.deepEqual(errors,[]);A.deepEqual(off,[]);
  return {compact:!!opt.compact,noCanvas:!!opt.deny,forced:!!opt.forced,trustedProjection:!!opt.compact&&!opt.deny&&!opt.forced,
   selectiveDampingMaintainsBass:true,sameTickFreshAttackSurvives:true,earlyPedalFails:true,individualFinalNoPedalFails:true,nativeAudio:!opt.compact,hardware:false};
 }finally{await p.close();}
}
(async()=>{
 const s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(s.stdout,'data'),once(s,'exit').then(()=>{throw Error('Local QA server exited');})]);
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const cases=[{}, {compact:true},{compact:true,deny:true},...(engine==='chromium'?[{compact:true,forced:true}]:[])],results=[];
  for(const v of cases)results.push(await trial(b,v));
  console.log(JSON.stringify({engine,version:b.version(),results}));
 }finally{await b?.close();s.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
