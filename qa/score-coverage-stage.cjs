'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49291),base='http://127.0.0.1:'+port;
const url=base+'/score-coverage-stage.html';
const q=(p,k)=>p.locator('#scs-'+k),select=(p,k,v)=>q(p,k).selectOption(v);
const act=(p,k,key=true)=>key?q(p,k).press('Enter'):q(p,k).click();
const active=p=>p.evaluate(()=>document.activeElement?.id);
const phase=p=>q(p,'clock').getAttribute('data-state');
const receipt=p=>q(p,'proof').getAttribute('data-heard');
const audit=p=>p.evaluate(()=>window.scsQA);
const stored=p=>p.evaluate(()=>[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)])));
const labels={shelves:/当前位置：原谱架/,stage:/排练席/,decision:/选曲台/};
async function init(b,opts,fallback=false){
 const p=await b.newPage(opts),errors=[];
 p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 await p.addInitScript(fallback=>{
  const T=window.scsQA={audio:0,media:0,osc:[],markers:[],writes:[],touch:0};
  const A=window.AudioContext||window.webkitAudioContext;
  if(A){
   class Count extends A{
    constructor(...args){super(...args);T.audio++;}
    createConstantSource(){
     const n=super.createConstantSource(),on=n.start.bind(n),off=n.stop.bind(n),r={on:[],off:[]};T.markers.push(r);
     n.start=t=>{r.offset=n.offset.value;r.on.push(t);return on(t);};
     n.stop=t=>{r.off.push(t);return off(t);};return n;
    }
    createOscillator(){
     const n=super.createOscillator(),on=n.start.bind(n),off=n.stop.bind(n),r={on:[],off:[]};T.osc.push(r);
     n.start=t=>{r.hz=n.frequency.value;r.on.push(t);return on(t);};
     n.stop=t=>{r.off.push(t);return off(t);};return n;
    }
   }
   if(window.AudioContext)window.AudioContext=Count;
   if(window.webkitAudioContext)window.webkitAudioContext=Count;
  }
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){T.media++;return play.apply(this,args);};
  for(const name of ['setItem','removeItem','clear']){
   const f=Storage.prototype[name];
   Storage.prototype[name]=function(...args){T.writes.push([name,...args.map(String)]);return f.apply(this,args);};
  }
  document.addEventListener('pointerdown',e=>{
   if(e.isTrusted&&e.pointerType==='touch'&&e.target?.id==='scs-canvas')T.touch++;
  },true);
  if(fallback){
   const f=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='scs-canvas'?null:f.apply(this,args);};
  }
 },fallback);
 a.equal((await p.goto(url)).status(),200);
 a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 a.match(await q(p,'arrival').innerText(),labels.shelves);a.equal(await phase(p),'idle');
 a.equal(await receipt(p),'');a.equal(await q(p,'draft').getAttribute('data-read-count'),'0');
 a.equal(await q(p,'draft').getAttribute('data-card'),'');a.equal(await q(p,'draft').getAttribute('data-window'),'');
 a.ok(await q(p,'play').isDisabled()&&await q(p,'write').isDisabled());
 return {p,errors};
}
async function touch(p,kind,value,viewpoint){
 const c=q(p,'canvas');
 const hit=await c.evaluate(async(n,{kind,value,viewpoint})=>{
  const {getStudy}=await import('/src/score-coverage-model.js');
  const {projectScoreCoverageStage,hitScoreCoverageStage}=await import('/src/score-coverage-stage-scene.js');
  const g=projectScoreCoverageStage(n.clientWidth,n.clientHeight,getStudy('guide'),{station:'shelves',viewpoint});
  const r=g.targets.find(t=>t.kind===kind&&t.value===value);
  if(!r||!g.available)throw Error('Missing '+kind+' '+value+' in projected shelves');
  const x=r.x+r.w/2,y=r.y+r.h/2;
  return {x:x+n.clientLeft,y:y+n.clientTop,w:r.w,h:r.h,got:hitScoreCoverageStage(g,x,y)};
 },{kind,value,viewpoint});
 a.ok(Math.min(hit.w,hit.h)>=44);a.deepEqual(hit.got,{kind,value});
 await c.tap({position:{x:hit.x,y:hit.y}});
}
async function go(p,there,{selected=false}={}){
 if(!selected)await select(p,'station',there);
 await act(p,'go');a.equal(await active(p),'scs-arrival');a.match(await q(p,'arrival').innerText(),labels[there]);
}
async function readAll(p){
 // Explicit reads are the positive contrast with pointer/option previews.
 for(const c of ['a','b','c']){
  await select(p,'score',c);await act(p,'read');
 }
 a.equal(await q(p,'draft').getAttribute('data-read-count'),'3');
 a.ok((await q(p,'dossier').innerText()).trim().length>20);
 a.equal(await q(p,'draft').getAttribute('data-card'),'');a.equal(await q(p,'draft').getAttribute('data-window'),'');
}
async function start(p,count,duration=1.96){
 const before=await audit(p);
 await act(p,'play');
 await p.waitForFunction(()=>document.getElementById('scs-clock')?.dataset.state==='playing');
 const after=await audit(p),nodes=after.osc.slice(before.osc.length),marks=after.markers.slice(before.markers.length);
 a.equal(nodes.length,count);
 a.ok(nodes.every(x=>x.on.length===1&&x.off.length===1&&x.off[0]>x.on[0]),JSON.stringify(nodes));
 a.equal(marks.length,1);
 a.ok(marks[0].offset===0&&marks[0].on.length===1&&marks[0].off.length===1&&
  Math.abs(marks[0].off[0]-marks[0].on[0]-duration)<1e-6,JSON.stringify(marks));
 return {osc:before.osc.length,markers:before.markers.length,n:count};
}
async function finish(p,n,duration){
 const begin=await start(p,n,duration);
 await p.waitForFunction(()=>document.getElementById('scs-clock')?.dataset.state==='complete');
 return begin;
}
async function canceled(p,begin){
 const after=await audit(p),nodes=after.osc.slice(begin.osc,begin.osc+begin.n),marks=after.markers.slice(begin.markers,begin.markers+1);
 a.equal(nodes.length,begin.n);a.equal(marks.length,1);
 a.ok([...nodes,...marks].every(x=>x.off.length===2&&x.off[1]<x.off[0]),JSON.stringify({nodes,marks}));
 a.equal(await phase(p),'stopped');
}
async function write(p,card,window){
 const d=q(p,'draft'),unchanged=[await d.getAttribute('data-card'),await d.getAttribute('data-window')];
 await select(p,'choice',card);await select(p,'window',window);
 a.deepEqual([await d.getAttribute('data-card'),await d.getAttribute('data-window')],unchanged);
 await act(p,'write');
 a.deepEqual([await d.getAttribute('data-card'),await d.getAttribute('data-window')],[card,window]);
}
async function check(p,yes,bad=[]){
 await act(p,'check');
 const target=q(p,'result');
 a.equal(await target.getAttribute('data-pass'),String(yes));a.equal(await active(p),'scs-result');
 for(const k of ['coverage','window']){
  const el=target.locator('[data-criterion='+k+']');
  a.equal(await el.getAttribute('data-ok',{timeout:3500}),String(!bad.includes(k)),k+' at '+(await q(p,'draft').getAttribute('data-card')));
 }
}
async function noEffects(p,mark,touches){
 const obs=await audit(p);
 a.equal(obs.touch,touches);a.equal(obs.media,0);a.deepEqual(obs.writes,[]);
 a.deepEqual(await stored(p),mark);
}
async function choose(p,id){
 const b=p.locator('[data-scs-study='+id+']');
 await b.press('Enter');a.equal(await b.getAttribute('aria-pressed'),'true');
 a.match(await q(p,'arrival').innerText(),labels.shelves);
 a.equal(await q(p,'draft').getAttribute('data-read-count'),'0');a.equal(await receipt(p),'');
 a.equal(await q(p,'draft').getAttribute('data-card'),'');a.equal(await q(p,'draft').getAttribute('data-window'),'');
 a.ok(await q(p,'result').isHidden());
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=145)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});

  const {p,errors}=await init(b,{viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:2});
  const marker=await stored(p),initialArrival=await q(p,'arrival').innerText(),dossier=await q(p,'dossier').textContent();
  await p.locator('[data-scs-view=gallery]').press('Enter');
  await touch(p,'score','a','gallery');
  a.equal(await q(p,'score').inputValue(),'a');a.equal(await q(p,'dossier').textContent(),dossier);
  a.equal(await q(p,'draft').getAttribute('data-read-count'),'0');
  await touch(p,'station','stage','gallery');
  a.equal(await q(p,'station').inputValue(),'stage');a.equal(await q(p,'arrival').innerText(),initialArrival);
  a.equal((await audit(p)).audio,0);

  await go(p,'stage',{selected:true});
  a.ok(await q(p,'play').isDisabled());a.equal(await q(p,'score').locator('option[value=a]').count(),0);
  await go(p,'shelves');
  await select(p,'score','a');await act(p,'read');
  a.match(await q(p,'dossier').innerText(),/印有提示（不演奏）/);
  for(const card of ['b','c']){await select(p,'score',card);await act(p,'read');}
  a.equal(await q(p,'draft').getAttribute('data-read-count'),'3');
  await go(p,'stage');await select(p,'score','a');
  await select(p,'mode','absent');await select(p,'scope','melody');
  a.equal((await audit(p)).audio,0);
  let n=await start(p,0);
  await select(p,'station','decision');a.equal(await phase(p),'playing');
  await go(p,'decision',{selected:true});await canceled(p,n);a.equal(await receipt(p),'');

  await go(p,'stage');await select(p,'score','a');
  await finish(p,0);a.equal(await receipt(p),'a:absent:melody');
  await select(p,'mode','full');await select(p,'scope','mix');
  n=await start(p,9);
  await select(p,'mode','absent');await canceled(p,n);a.equal(await receipt(p),'a:absent:melody');
  await select(p,'score','b');await select(p,'scope','melody');
  n=await start(p,2);await act(p,'stop');await canceled(p,n);a.equal(await receipt(p),'a:absent:melody');
  await finish(p,2);a.equal(await receipt(p),'a:absent:melody,b:absent:melody');
  await select(p,'scope','bass');await finish(p,3);
  a.equal(await receipt(p),'a:absent:melody,b:absent:bass,b:absent:melody');
  await go(p,'decision');
  await write(p,'a','m2');await check(p,false,['coverage']);
  await write(p,'c','m2');await check(p,false,['coverage']);
  await write(p,'b','m1');await check(p,false,['window']);
  await write(p,'b','m2');await check(p,true);
  a.match(await q(p,'result').innerText(),/2 个旋律音/);
  await noEffects(p,marker,2);

  await choose(p,'transfer');await readAll(p);await go(p,'stage');
  await select(p,'score','c');await select(p,'mode','absent');await select(p,'scope','melody');
  await finish(p,0,1.87);a.equal(await receipt(p),'c:absent:melody');
  await go(p,'decision');
  await write(p,'a','m3');await check(p,true);
  await write(p,'b','m3');await check(p,false,['coverage']);
  await write(p,'c','m3');await check(p,false,['coverage']);
  await write(p,'a','m1');await check(p,false,['window']);
  a.equal(await receipt(p),'c:absent:melody');
  await act(p,'reset');a.equal(await p.locator('[data-scs-study=transfer]').getAttribute('aria-pressed'),'true');
  a.match(await q(p,'arrival').innerText(),labels.shelves);
  a.equal(await q(p,'draft').getAttribute('data-read-count'),'0');a.equal(await q(p,'draft').getAttribute('data-card'),'');
  a.ok(await q(p,'result').isHidden());await noEffects(p,marker,2);a.deepEqual(errors,[]);

  for(const mode of ['forced','noCanvas']){
   const {p:h,errors:issues}=await init(b,{viewport:{width:320,height:568},forcedColors:mode==='forced'?'active':'none',reducedMotion:'reduce'},mode==='noCanvas');
   const save=await stored(h);
   await q(h,'fallback').waitFor({state:'visible'});a.ok(await q(h,'canvas').isHidden());
   if(mode==='noCanvas')await choose(h,'transfer');
   await readAll(h);await go(h,'stage');await go(h,'decision');
   if(mode==='forced')await write(h,'b','m2');else await write(h,'a','m3');
   await check(h,true);
   a.equal(await receipt(h),'');a.equal((await audit(h)).audio,0);
   await noEffects(h,save,0);a.deepEqual(issues,[]);await h.close();
  }
  console.log(JSON.stringify({engine,version:b.version(),twoCasesAndDifferentAbsentChairs:true,trusted320TouchAndExplicitTravel:true,
   explicitReadingAndAtomicWrittenMeasure:true,manualScopeAndRouteCancel:true,completionScopeSeparated:true,
   paperCueAndWrongMeasureAssignmentFoils:true, silentMelodyCompletionOnOriginalClock:true,keyboardForcedAndNoCanvas:true,zeroPersistentData:true,realOrchestraOrRepertoireSuitability:false,physical:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});