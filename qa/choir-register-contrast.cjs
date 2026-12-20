'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49288),base='http://127.0.0.1:'+port;
const url=base+'/choral-repertoire-hall.html',q=(p,k,lane='crt')=>p.locator('#'+lane+'-'+k);
const select=(p,k,v,lane='crt')=>q(p,k,lane).selectOption(String(v));
const act=(p,k,lane='crt')=>q(p,k,lane).press('Enter');
const phase=(p,lane='crt')=>q(p,'clock',lane).getAttribute('data-state');
const receipt=(p,lane='crt')=>q(p,'proof',lane).getAttribute('data-heard');
const active=p=>p.evaluate(()=>document.activeElement?.id);
const trace=p=>p.evaluate(()=>window.crtQA);
const stored=p=>p.evaluate(()=>[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)])));
const counts=(p,lane='crt')=>q(p,'draft',lane).evaluate(n=>({...n.dataset}));
async function init(b,opts,mode){
 const p=await b.newPage(opts),errors=[];
 p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 await p.addInitScript(mode=>{
  const T=window.crtQA={audio:0,media:0,osc:[],writes:[],touch:0,serial:0},A=window.AudioContext||window.webkitAudioContext;
  if(A){
   class Count extends A{
    constructor(...args){super(...args);this.testId=T.audio++;}
    createOscillator(){
     const n=super.createOscillator(),on=n.start.bind(n),off=n.stop.bind(n),r={on:[],off:[],onOrder:[],offOrder:[],ctx:this.testId};T.osc.push(r);
     n.start=t=>{r.hz=n.frequency.value;r.on.push(t);r.onOrder.push(++T.serial);return on(t);};
     n.stop=t=>{r.off.push(t);r.offOrder.push(++T.serial);return off(t);};return n;
    }
   }
   if(window.AudioContext)window.AudioContext=Count;
   if(window.webkitAudioContext)window.webkitAudioContext=Count;
  }
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){T.media++;return play.apply(this,args);};
  for(const op of ['setItem','removeItem','clear']){
   const f=Storage.prototype[op];Storage.prototype[op]=function(...args){T.writes.push([op,...args.map(String)]);return f.apply(this,args);};
  }
  document.addEventListener('pointerdown',e=>{
   if(e.isTrusted&&e.pointerType==='touch'&&e.target?.id==='crt-canvas')T.touch++;
  },true);
  if(mode==='noCanvas'){
   const f=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='crt-canvas'?null:f.apply(this,args);};
  }
 },mode??'');
 a.equal((await p.goto(url)).status(),200);
 a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 a.equal(await q(p,'open').getAttribute('aria-controls'),'crt-root');
 a.equal(await q(p,'open').getAttribute('aria-expanded'),'false');
 a.ok(await q(p,'root').isHidden());a.equal((await trace(p)).audio,0);
 return {p,errors};
}
async function open(p,key=true){
 if(key)await act(p,'open');else await q(p,'open').tap();
 await q(p,'root').waitFor({state:'visible'});
 a.equal(await q(p,'open').getAttribute('aria-expanded'),'true');
 a.equal(await active(p),'crt-title');
}
async function close(p){
 await act(p,'back');await q(p,'root').waitFor({state:'hidden'});
 a.equal(await q(p,'open').getAttribute('aria-expanded'),'false');
 a.equal(await active(p),'crt-open');
}
async function touch(p,card){
 const c=q(p,'canvas');
 const r=await c.evaluate(async(n,card)=>{
  const {getStudy}=await import('/src/choir-register-model.js');
  const {projectChoirRegisterContrast,hitChoirRegisterContrast}=await import('/src/choir-register-contrast-scene.js');
  const s=projectChoirRegisterContrast(n.clientWidth,n.clientHeight,getStudy('guide'),{viewpoint:'rack',view:'rack'});
  const v=s.targets.find(t=>t.kind==='score'&&t.value===card);
  if(!s.available||!v)throw Error('Projected card missing: '+card);
  const x=v.x+v.w/2,y=v.y+v.h/2;
  return {x:x+n.clientLeft,y:y+n.clientTop,w:v.w,h:v.h,hit:hitChoirRegisterContrast(s,x,y)};
 },card);
 a.ok(r.w>=44&&r.h>=44);a.deepEqual(r.hit,{kind:'score',value:card});
 await c.tap({position:{x:r.x,y:r.y}});
}
async function read(p,c,lane='crt'){
 await select(p,'score',c,lane);await act(p,'read',lane);
}
async function write(p,card,voice,inside,voiced){
 const before=await counts(p);
 await select(p,'choice',card);await select(p,'voice',voice);await select(p,'voiced',voiced);await select(p,'inside',inside);
 a.deepEqual(await counts(p),before);
 await act(p,'write');
 const d=await counts(p);a.deepEqual([d.card,d.voice,d.inside,d.voiced],[card,voice,String(inside),String(voiced)]);
}
async function grade(p,yes,bad=[]){
 await act(p,'check');
 const n=q(p,'result');
 a.equal(await n.getAttribute('data-pass'),String(yes));a.equal(await active(p),'crt-result');
 for(const k of ['hardRange','coverage','witnessVoice','counts']){
  const slot=n.locator('[data-criterion="'+k+'"]');
  a.equal(await slot.getAttribute('data-ok',{timeout:3500}),String(!bad.includes(k)),k);
 }
}
async function start(p,lane='crt'){
 const before=(await trace(p)).osc.length;
 await act(p,'play',lane);
 await p.waitForFunction(l=>document.getElementById(l+'-clock')?.dataset.state==='playing',lane);
 const n=(await trace(p)).osc.length;
 a.ok(n>before);
 return [before,n];
}
async function cancel(p,slice,lane,successor=null){
 const logs=(await trace(p)).osc,x=logs.slice(...slice);
 a.ok(x.length>=5);
 a.ok(x.every(n=>n.on.length===1&&n.off.length===2&&n.off[1]<n.off[0]),JSON.stringify(x));
 if(successor){
  const emitted=logs.slice(...successor);
  a.ok(emitted.length>0&&Math.max(...x.map(n=>n.offOrder[1]))<Math.min(...emitted.map(n=>n.onOrder[0])),
   'old notes were canceled before any new native source started');
 }
 a.equal(await phase(p,lane),'stopped');
}
async function choose(p,id){
 const card=p.locator('[data-crt-study='+id+']');
 await card.press('Enter');a.equal(await card.getAttribute('aria-pressed'),'true');
 a.equal(await phase(p),'idle');a.equal(await receipt(p),'');
 a.deepEqual(await counts(p),{card:'',voice:'',inside:'',voiced:'',readCount:'0'});
}
async function noEffects(p,saved,touches){
 const r=await trace(p);
 a.equal(r.touch,touches);a.equal(r.media,0);a.deepEqual(r.writes,[]);
 a.deepEqual(await stored(p),saved);
}
async function hallGo(p,next){
 await select(p,'station',next,'crh');await act(p,'go','crh');
 a.equal(await active(p),'crh-arrival');
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=145)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});

  const {p,errors}=await init(b,{viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:2});
  const saved=await stored(p);
  await open(p,false);
  a.equal((await trace(p)).audio,0);a.equal(await receipt(p),'');
  const unselected=await q(p,'dossier').textContent();
  await p.locator('[data-crt-view=rack]').press('Enter');
  await touch(p,'b');a.equal(await q(p,'score').inputValue(),'b');
  a.equal(await q(p,'dossier').textContent(),unselected);a.equal((await counts(p)).readCount,'0');
  a.ok(await q(p,'play').isDisabled());
  await read(p,'b');await read(p,'a');a.equal((await counts(p)).readCount,'2');

  await write(p,'a','upper',4,6);await grade(p,false,['counts']); // in-band note count is not in-band duration.
  await write(p,'b','upper',7,12);await grade(p,false,['coverage']); // same hard pitch extrema still fail.
  await write(p,'a','lower',9,11);await grade(p,false,['witnessVoice']);
  await write(p,'a','upper',9,12);await grade(p,true);
  a.match(await q(p,'result').innerText(),/9／12/);
  const registerGood=await counts(p);
  await close(p);a.equal((await trace(p)).audio,0);

  await read(p,'a','crh');await hallGo(p,'stage');await hallGo(p,'decision');
  await select(p,'choice','a','crh');await select(p,'window','m2','crh');
  await act(p,'write','crh');await act(p,'check','crh');
  a.equal(await q(p,'result','crh').getAttribute('data-pass'),'true');
  const parentGood=await counts(p,'crh');
  await hallGo(p,'stage');await select(p,'score','a','crh');
  const parentFirst=await start(p,'crh');
  await open(p);a.equal(await phase(p,'crh'),'playing');a.deepEqual(await counts(p),registerGood);
  a.equal((await trace(p)).osc.length,parentFirst[1]); // merely opening did not start the annex.
  await select(p,'mode','upper');
  const annexFirst=await start(p);
  await cancel(p,parentFirst,'crh',annexFirst);a.equal(await receipt(p,'crh'),'');
  const parentSecond=await start(p,'crh');
  await cancel(p,annexFirst,'crt',parentSecond);a.equal(await receipt(p),'');
  await close(p);a.equal(await phase(p,'crh'),'playing');
  await open(p);a.equal(await phase(p,'crh'),'playing');
  const annexSecond=await start(p);
  await cancel(p,parentSecond,'crh',annexSecond);await close(p);
  await cancel(p,annexSecond,'crt');a.equal(await receipt(p),'');
  await open(p);a.deepEqual(await counts(p),registerGood);a.deepEqual(await counts(p,'crh'),parentGood);
  a.equal(await q(p,'result','crh').getAttribute('data-pass'),'true');
  await start(p);await p.waitForFunction(()=>document.getElementById('crt-clock')?.dataset.state==='complete');
  a.equal(await receipt(p),'a:upper');a.equal(await receipt(p,'crh'),'');
  await noEffects(p,saved,1);

  await choose(p,'transfer');await read(p,'a');await read(p,'b');
  await write(p,'a','lower',5,9);await grade(p,false,['coverage']);
  await write(p,'b','upper',6,8);await grade(p,false,['witnessVoice']); // rest not counted in voiced ticks.
  a.equal(await q(p,'voiced').locator('option[value="10"]').count(),0); // the held score has only nine written grid ticks.
  await write(p,'b','lower',6,8);await grade(p,false,['counts']);
  await write(p,'b','lower',6,9);await grade(p,true); // inclusive exact two thirds.
  a.match(await q(p,'result').innerText(),/6／9/);a.equal(await receipt(p),'');
  await noEffects(p,saved,1);a.deepEqual(errors,[]);
  await p.reload();a.ok(await q(p,'root').isHidden());await open(p);
  a.deepEqual(await counts(p),{card:'',voice:'',inside:'',voiced:'',readCount:'0'});
  a.equal(await p.locator('[data-crt-study=guide]').getAttribute('aria-pressed'),'true');
  await noEffects(p,saved,0);a.deepEqual(errors,[]);

  for(const mode of ['forced','noCanvas']){
   const {p:h,errors:issues}=await init(b,{viewport:{width:320,height:568},forcedColors:mode==='forced'?'active':'none',reducedMotion:'reduce'},mode);
   const baseState=await stored(h);await open(h);
   await q(h,'fallback').waitFor({state:'visible'});a.ok(await q(h,'canvas').isHidden());
   if(mode==='noCanvas')await choose(h,'transfer');
   const id=mode==='forced'?'a':'b';
   await read(h,id);await write(h,id,mode==='forced'?'upper':'lower',mode==='forced'?9:6,mode==='forced'?12:9);
   await grade(h,true);a.equal(await receipt(h),'');a.equal((await trace(h)).audio,0);
   await noEffects(h,baseState,0);a.deepEqual(issues,[]);await h.close();
  }
  console.log(JSON.stringify({engine,version:b.version(),trusted320CanvasSelection:true,explicitOpenReadAndWrite:true,
   bothDirectionsCancelWithoutStacking:true,closeInvalidatesOnlyAnnexAndKeepsDraft:true,
   noteCountEqualDurationsDifferent:true,actualVoicedDenominatorExcludesRest:true,inclusiveTwoThirds:true,
   keyboardForcedAndNoCanvas:true,zeroPersistentData:true,realSingerSuitability:false,physical:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});