// Actual player assignment, native UI and scheduling in two browser engines.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),
 {once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||6019),
 origin='http://127.0.0.1:'+port,root=process.env.QA_TREE||resolve(__dirname,'..');
const q=p=>k=>p.locator('#vdi-'+k);
const players=['p1','p2','p3','p4'],paired=Array(4).fill('both'),div=['low','high','high','low'];
async function place(p,take,slot,method,assignments=[]){
 const r=q(p);await r('take').selectOption(take);await r('slot').selectOption(String(slot));
 await r('method').selectOption(method);await r('commit-method').press('Enter');
 for(const [i,part] of assignments.entries()){
  await r('player').selectOption(players[i]);await r('assignment').selectOption(part);await r('commit-player').press('Enter');
 }
}
async function trial(b,opt={}){
 const viewport=opt.compact?{width:320,height:568}:{width:1440,height:900};
 const p=await b.newPage({viewport,reducedMotion:'reduce',forcedColors:opt.forced?'active':'none',hasTouch:!!opt.compact});
 p.setDefaultTimeout(10000);
 const errors=[],off=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(off.push(r.request().url()),r.abort()));
  await p.addInitScript(deny=>{
   if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
   const q=window.__vdiQA={ctx:0,osc:[],touch:0};
   const C=window.AudioContext||window.webkitAudioContext;
   document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='vdi-canvas')q.touch++;},true);
   const bump=k=>sessionStorage.setItem('vdi-fixture-'+k,String(1+Number(sessionStorage.getItem('vdi-fixture-'+k)||0)));
   if(!C)return;
   class Probe extends C{
    constructor(...a){super(...a);q.ctx++;}
    createOscillator(){
     const n=super.createOscillator(),start=n.start.bind(n),stop=n.stop.bind(n),
      freq=n.frequency.setValueAtTime.bind(n.frequency);let f,row;
     n.frequency.setValueAtTime=(v,t)=>{f=v;return freq(v,t);};
     n.start=(t,...a)=>{row={t,hz:f??n.frequency.value,end:null,wave:n.type,clock:this.currentTime};q.osc.push(row);bump('starts');return start(t,...a);};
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
  const a=p.locator('a[href="./violin-divisi-studio.html"]');await a.waitFor({state:'visible',timeout:14000});
  await Promise.all([p.waitForURL('**/violin-divisi-studio.html'),a.press('Enter')]);
  const r=q(p);await r('player').locator('option').nth(3).waitFor({state:'attached'});
  const read=(take,slot,who)=>r('rows').locator('[data-take="'+take+'"][data-slot="'+slot+'"][data-player="'+who+'"]');
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),viewport.width);
  A.equal(await p.evaluate(()=>window.__vdiQA.ctx),0);A.equal(await r('canvas').isHidden(),!!(opt.deny||opt.forced));
  if(opt.compact&&!opt.deny&&!opt.forced){
   const canvas=r('canvas');await canvas.scrollIntoViewIfNeeded();
   const point=()=>p.evaluate(async()=>{
    const {projectViolinDivisi}=await import('/src/violin-divisi-studio-scene.js');
    const n=document.getElementById('vdi-canvas'),rect=n.getBoundingClientRect();
    const t=projectViolinDivisi(n.clientWidth,n.clientHeight,{take:'a',slot:0,player:'p1'}).targets.find(t=>t.kind==='player'&&t.value==='p2');
    const x=rect.left+n.clientLeft+t.x,y=rect.top+n.clientTop+t.y;
    return {x,y,w:t.w,h:t.h,hit:document.elementFromPoint(x,y)===n};
   });
   let pos=await point();if(!pos.hit){await p.evaluate(y=>scrollBy(0,y-innerHeight*.66),pos.y);pos=await point();}
   A.ok(pos.hit&&pos.w>=44&&pos.h>=44,JSON.stringify(pos));
   await p.touchscreen.tap(pos.x,pos.y);
   A.equal(await p.evaluate(()=>window.__vdiQA.touch),1);A.equal(await r('player').inputValue(),'p2');
   A.notEqual(await read('a',0,'p2').getAttribute('data-assignment'),'both');
  }
  const grade=async want=>{
   await r('check').press('Enter');A.equal(await r('result').getAttribute('data-pass'),String(want));
  };
  const count=k=>p.evaluate(k=>Number(sessionStorage.getItem('vdi-fixture-'+k)||0),k);
  const play=async name=>{
   const before=await p.evaluate(()=>window.__vdiQA.osc.length);
   await r(name).press('Enter');
   await p.waitForFunction(n=>window.__vdiQA.osc.length>n,before,{timeout:4200});
   return p.evaluate(n=>window.__vdiQA.osc.slice(n),before);
  };
  await r('take').selectOption('a');await r('slot').selectOption('0');
  await r('player').selectOption('p1');await r('assignment').selectOption('both');
  A.notEqual(await read('a',0,'p1').getAttribute('data-assignment'),'both','preselection is not writing');
  await place(p,'a',0,'double',paired);await place(p,'a',1,'double',paired);
  await place(p,'b',0,'divisi',div);await place(p,'b',1,'divisi',['high','high','high','low']);
  await grade(false);await place(p,'b',1,'divisi',['high','low','low','high']);await grade(true);
  if(!opt.compact){
   const f=await play('reference');await r('stop').press('Enter');
   const x=await play('play-a');await r('stop').press('Enter');
   const y=await play('play-b');await r('stop').press('Enter');
   A.deepEqual([f.length,x.length,y.length],[16,64,32]);
   const hz=m=>440*2**((m-69)/12);
   for(const src of [f,x,y]){
    const t0=Math.min(...src.map(n=>n.t));
    for(const [m,at] of [[55,0],[62,0],[62,1.1],[69,1.1]])A.ok(src.some(n=>Math.abs(n.hz-hz(m))<1e-4&&Math.abs(n.t-t0-at)<1e-7),JSON.stringify({m,at,src}));
   }
   await r('take').selectOption('a');await r('player').selectOption('p1');
   const single=await play('play-player');await r('stop').press('Enter');
   const desk=await play('play-desk');await r('stop').press('Enter');
   A.deepEqual([single.length,desk.length],[16,32]);
  }
  await r('transfer').press('Enter');
  await place(p,'a',0,'double',paired);await place(p,'a',1,'double',paired);
  await place(p,'b',0,'divisi',['low','low','high','high']);await place(p,'b',1,'divisi',['high','low','high','low']);
  await grade(false);
  if(!opt.compact){
   const illegal=await play('play-a');await r('stop').press('Enter');
   const hz=m=>440*2**((m-69)/12);
   A.equal(illegal.length,32,'following legal slot remains auditionable; first invalid dyad produces no carriers');
   for(const m of [62,66])A.ok(!illegal.some(n=>Math.abs(n.hz-hz(m))<1e-4),'invalid first dyad fundamental must not be scheduled');
   for(const m of [64,69])A.equal(illegal.filter(n=>Math.abs(n.hz-hz(m))<1e-4).length,4);
   A.ok(illegal[0].t-illegal[0].clock>.80,'missing first slot must not fast-forward the following legal attack');
   A.ok(illegal.every(n=>Math.abs(n.end-n.t-.85)<1e-7));
  }
  // Independent explicit unavailability cannot be inferred from blank tiles.
  await r('take').selectOption('a');await r('slot').selectOption('0');
  for(const name of players){await r('player').selectOption(name);await r('clear-player').press('Enter');}
  await grade(false);await place(p,'a',0,'blocked');await grade(true);
  if(!opt.compact){
   await play('play-b');
   const starts=await count('starts'),stops=await count('stops');
   const home=p.locator('header a[href="./index.html"],header a[href="/"]').first();
   await Promise.all([p.waitForURL(u=>['/','/index.html'].includes(u.pathname)),home.press('Enter')]);
   A.ok(await count('stops')>stops);await p.goBack();await r('reference').waitFor({state:'attached'});
   A.equal(await count('starts'),starts);
  }else A.equal(await p.evaluate(()=>window.__vdiQA.ctx),0);
  A.deepEqual(errors,[]);A.deepEqual(off,[]);
  return {compact:!!opt.compact,noCanvas:!!opt.deny,forced:!!opt.forced,trustedProjection:!!opt.compact&&!opt.deny&&!opt.forced,nativeAudio:!opt.compact,
   exactPitchIndependent:true,unbalancedRejected:true,explicitUnavailableRequired:true,
   physicalDeviceAcceptance:false};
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
