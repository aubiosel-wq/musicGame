// Real loopback playback, layout, and navigation. Not physical device acceptance.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),
 {once}=require('node:events'),path=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5791),
 origin='http://127.0.0.1:'+port,root=process.env.QA_TREE||path.resolve(__dirname,'..');
const q=p=>name=>p.locator('#bps-'+name);
const key='bps-qa-native';
async function edit(p,edge,tool,value,commit=true){
 const r=q(p);await r('tool').selectOption(tool);if(tool!=='layout')await r('edge').selectOption(String(edge));
 await r('value').selectOption(String(value));if(commit)await r('commit').press('Enter');
}
async function testPage(b,opt={}){
 const viewport=opt.compact?{width:320,height:590}:{width:1440,height:900};
 const p=await b.newPage({viewport,reducedMotion:'reduce',forcedColors:opt.forced?'active':'none',hasTouch:!!opt.compact});
 const errors=[],outside=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
  await p.addInitScript(({deny,key})=>{
   if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
   const counts=window.__boundQA={contexts:0,started:[],spread:[],trusted:0};
   document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='bps-canvas')counts.trusted++;},true);
   const real=window.AudioContext||window.webkitAudioContext;
   const bump=(k)=>sessionStorage.setItem(key+k,String(1+Number(sessionStorage.getItem(key+k)||0)));
   if(real){
    class Probe extends real{
     constructor(...xs){super(...xs);counts.contexts++;}
     createOscillator(){
      const o=super.createOscillator(),freq=o.frequency.setValueAtTime.bind(o.frequency),
       start=o.start.bind(o),stop=o.stop.bind(o);
      let hz,row;
      o.frequency.setValueAtTime=(v,t)=>{hz=v;return freq(v,t);};
      o.start=(t,...xs)=>{row=[hz,t,null];counts.started.push(row);bump('starts');return start(t,...xs);};
      o.stop=(...xs)=>{if(!xs.length)bump('stops');else if(row)row[2]=xs[0];return stop(...xs);};
      return o;
     }
    }
    if(window.AudioContext)window.AudioContext=Probe;else window.webkitAudioContext=Probe;
   }
  },{deny:!!opt.deny,key});
  await p.goto(origin+'/');
  if(opt.compact)await p.getByRole('button',{name:'Open navigation'}).click();
  await p.locator('a[href="./bound-part-spread.html"]').click();
  const r=q(p);const row=i=>r('rows').locator('[data-edge="'+i+'"]');
  await r('value').locator('option').nth(1).waitFor({state:'attached'});
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),viewport.width);
  A.equal(await p.evaluate(()=>window.__boundQA.contexts),0);
  A.equal(await r('canvas').isHidden(),!!(opt.deny||opt.forced));
  const grade=async expected=>{
   await r('check').press('Enter');A.equal(await r('result').getAttribute('data-pass'),String(expected));
  };
  const spread=()=>r('spread').evaluate(n=>[n.dataset.left,n.dataset.right,n.dataset.turning]);
  const waitSpread=(l,right)=>p.waitForFunction(([l,r])=>{
   const d=document.getElementById('bps-spread').dataset;return d.left===l&&d.right===r&&d.turning==='false';
  },[l,right],{polling:25,timeout:20000});
  const observe=()=>p.evaluate(()=>{
   const n=document.getElementById('bps-spread'),q=window.__boundQA;
   const sample=()=>{const a=[n.dataset.left,n.dataset.right,n.dataset.leaf,n.dataset.turning];
    if(q.spread.at(-1)?.join('|')!==a.join('|'))q.spread.push(a);};
   new MutationObserver(sample).observe(n,{attributes:true});sample();
  });
  const start=async (button)=>{
   const before=await p.evaluate(()=>window.__boundQA.started.length);
   await r(button).press('Enter');
   await p.waitForFunction(n=>window.__boundQA.started.length>n,before,{polling:25,timeout:4000});
   return p.evaluate(n=>{const a=window.__boundQA.started.slice(n),t0=a[0][1];return a.map(([hz,t,e])=>[hz,t-t0,e-t]);},before);
  };
  const compare=(a,b)=>{
   A.ok(a.length>15);A.equal(a.length,b.length);
   a.forEach((row,i)=>row.forEach((n,j)=>A.ok(Math.abs(n-b[i][j])<1e-7,JSON.stringify([row,b[i]]))));
  };
  if(opt.compact&&!opt.deny&&!opt.forced){
   const canvas=r('canvas');await canvas.scrollIntoViewIfNeeded();
   const point=()=>p.evaluate(async()=>{
    const {getStudy}=await import('/src/bound-part-spread-model.js');
    const {projectBoundPartSpread}=await import('/src/bound-part-spread-scene.js');
    const n=document.getElementById('bps-canvas'),rect=n.getBoundingClientRect();
    const t=projectBoundPartSpread(n.clientWidth,n.clientHeight,getStudy('guide'),{tool:'layout'}).layoutChoices.find(x=>x.value===2);
    const x=rect.left+n.clientLeft+t.x,y=rect.top+n.clientTop+t.y;
    return {x,y,w:t.w,h:t.h,hit:document.elementFromPoint(x,y)===n};
   });
   let target=await point();if(!target.hit){await p.evaluate(y=>scrollBy(0,y-innerHeight*.60),target.y);target=await point();}
   A.ok(target.hit&&target.w>=44&&target.h>=44,JSON.stringify(target));
   await p.touchscreen.tap(target.x,target.y);A.equal(await r('value').inputValue(),'2');
   A.equal(await p.evaluate(()=>window.__boundQA.trusted),1);
  }else await edit(p,0,'layout',2,false);
  A.notEqual(await r('spread').getAttribute('data-layout'),'2','preview alone cannot change layout');
  await r('commit').press('Enter');
  A.equal(await r('spread').getAttribute('data-layout'),'2');A.deepEqual((await spread()).slice(0,2),['2','3']);
  await edit(p,0,'decision','flip');await edit(p,0,'turn',22);
  A.equal(await row(0).getAttribute('data-tick'),'22');await grade(false);
  await edit(p,0,'decision','facing');
  A.equal(await row(0).getAttribute('data-decision'),'facing');
  A.notEqual(await row(0).getAttribute('data-tick'),'22');
  await edit(p,1,'decision','flip');await edit(p,1,'turn',46);await grade(true);
  if(!opt.compact){
   await observe();const original=await start('audition');await r('stop').press('Enter');
   const live=await start('rehearse');compare(original,live);
   await p.waitForFunction(()=>window.__boundQA.spread.some(([l,r,leaf,turn])=>l==='2'&&r==='3'&&leaf==='3'&&turn==='false'),null,{polling:25,timeout:13000});
   await waitSpread('4','');
   const seen=await p.evaluate(()=>window.__boundQA.spread);
   A.ok(seen.some(([l,right,,turn])=>l==='2'&&right==='3'&&turn==='true'),JSON.stringify(seen));
   await r('stop').press('Enter');
  }
  await r('transfer').press('Enter');
  await edit(p,0,'layout',1);await edit(p,0,'decision','flip');await edit(p,0,'turn',23);
  await edit(p,1,'decision','facing');await grade(false);
  await edit(p,0,'turn',22);await grade(true);
  if(!opt.compact){
   const fresh=await start('rehearse');A.ok(fresh.length>15);
   const held=await p.evaluate(async()=>{
    const {auditionPlan}=await import('/src/bound-part-spread-model.js');
    const plan=auditionPlan('transfer');return plan.events.filter(e=>e.midi===65);
   });
   A.ok(held.length>0);
   await waitSpread('2','3');
   const carry=await r('paper-right').locator('[data-note-id="n19"]').evaluate(n=>({
    continued:!!n.querySelector('[data-tie-continuation="in"]'),hasAttack:n.getAttribute('data-attack')
   }));
   A.deepEqual(carry,{continued:true,hasAttack:'false'});
   await p.waitForFunction(()=>{const d=document.getElementById('bps-spread').dataset;
    return d.left==='2'&&d.right==='3'&&d.leaf==='3'&&d.turning==='false';},null,{polling:25,timeout:15000});
   const saved=await p.evaluate(key=>[sessionStorage.getItem(key+'starts'),Number(sessionStorage.getItem(key+'stops')||0)],key);
   await p.locator('a[href="./index.html"]').click();
   A.ok(await p.evaluate(key=>Number(sessionStorage.getItem(key+'stops')||0),key)>saved[1],'actual Home stops oscillators');
   await p.goBack();await r('audition').waitFor({state:'attached'});
   A.equal(await p.evaluate(key=>sessionStorage.getItem(key+'starts'),key),saved[0]);
  } else {
   await r('return-controls').press('Enter');
   A.match(await p.evaluate(()=>document.activeElement.id),/^bps-/);
   A.equal(await p.evaluate(()=>window.__boundQA.contexts),0);
  }
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  return {compact:!!opt.compact,deny:!!opt.deny,forced:!!opt.forced,
   actualGuidePaperAndRead:!opt.compact,exactOriginalScheduling:!opt.compact,heldoutEarlyCue:true,physicalDeviceAcceptance:false};
 }finally{await p.close();}
}
(async()=>{
 const s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(s.stdout,'data'),once(s,'exit').then(()=>{throw Error('Local QA server exited');})]);
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const cases=[{}, {compact:true},{compact:true,deny:true},...(engine==='chromium'?[{compact:true,forced:true}]:[])],results=[];
  for(const c of cases)results.push(await testPage(b,c));
  console.log(JSON.stringify({engine,version:b.version(),results}));
 }finally{await b?.close();s.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
