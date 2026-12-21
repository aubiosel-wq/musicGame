// Real synthetic audio starts, not a language/voice accuracy or device demonstration.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6421);
const root=process.env.QA_TREE||resolve(__dirname,'..'),origin='http://127.0.0.1:'+port,room='/italian-stop-diction-studio.html';
const q=p=>id=>p.locator('#ids-'+id),hz=m=>440*Math.pow(2,(m-69)/12);
const near=(a,b,limit=.003)=>Math.abs(a-b)<limit;
async function setup(b,{width=1440,deny=false}={}){
 const p=await b.newPage({viewport:{width,height:width===320?575:880},hasTouch:width<500,reducedMotion:'reduce',forcedColors:deny?'active':'none'});
 p.setDefaultTimeout(11000);
 const errors=[],outside=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
 await p.addInitScript(deny=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const Q=window.__ids={contexts:0,osc:[],bursts:[],touch:0};
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.closest?.('#ids-canvas'))Q.touch++;},true);
  const C=window.AudioContext||window.webkitAudioContext;
  if(!C)return;
  class Probe extends C{
   constructor(...a){super(...a);Q.contexts++;}
   createOscillator(){
    const n=super.createOscillator(),start=n.start.bind(n),stop=n.stop.bind(n),rec={freq:[],stops:[]};
    for(const k of ['setValueAtTime','linearRampToValueAtTime','exponentialRampToValueAtTime']){
     const call=n.frequency[k].bind(n.frequency);
     n.frequency[k]=(v,t)=>{rec.freq.push({value:v,time:t,kind:k});return call(v,t);};
    }
    n.start=(t,...a)=>{rec.t=t;rec.f=rec.freq[0]?.value??n.frequency.value;rec.type=n.type;Q.osc.push(rec);return start(t,...a);};
    n.stop=(t,...a)=>{rec.stops.push(t??null);return stop(t,...a);};
    return n;
   }
   createBufferSource(){
    const n=super.createBufferSource(),start=n.start.bind(n),stop=n.stop.bind(n),rec={stops:[]};
    n.start=(t,...a)=>{rec.t=t;rec.duration=n.buffer?.duration;rec.args=a;Q.bursts.push(rec);return start(t,...a);};
    n.stop=(t,...a)=>{rec.stops.push(t??null);return stop(t,...a);};
    return n;
   }
  }
  if(window.AudioContext)window.AudioContext=Probe;
  if(window.webkitAudioContext)window.webkitAudioContext=Probe;
 },deny);
 await p.goto(origin+room);await q(p)('guide').waitFor({state:'visible'});
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 A.equal(await p.evaluate(()=>window.__ids.contexts),0);
 return {p,errors,outside};
}
async function put(n,value){
 const tag=await n.evaluate(el=>el.tagName);
 if(tag==='SELECT')await n.selectOption(String(value));else await n.fill(String(value));
}
async function listen(p,name){
 const r=q(p),initial=await p.evaluate(()=>({osc:window.__ids.osc.length,bursts:window.__ids.bursts.length}));
 await r(name).press('Enter');
 await p.waitForFunction(n=>window.__ids.osc.length>n.osc&&window.__ids.bursts.length>n.bursts,initial,{polling:20});
 const live=await p.evaluate(n=>({osc:window.__ids.osc.slice(n.osc),bursts:window.__ids.bursts.slice(n.bursts)}),initial);
 live.origin=Math.min(...live.osc.map(x=>x.t));
 A.ok(Number.isFinite(live.origin));
 return live;
}
async function naturalEnd(p){
 await p.waitForFunction(()=>['false','0'].includes(document.querySelector('#ids-audio').dataset.active),null,{polling:20,timeout:8000});
}
const cases={
 guide:{tick:.055,first:60,second:62,onset:16,a:14,b:11,bAlt:10,burst:.026,earlyB:.249},
 transfer:{tick:.046,first:65,second:64,onset:20,a:18,b:14,bAlt:13,burst:.024,earlyB:.252}
};
async function write(p,take,cut,next,releases){
 const r=q(p);await r('take').selectOption(take);
 await put(r('cut'),cut);await put(r('next'),next);await put(r('release'),releases);await r('commit').press('Enter');
}
async function result(p,pass,reason){
 const r=q(p);await r('check').press('Enter');
 A.equal(await r('result').getAttribute('data-pass'),String(pass));
 if(reason)A.equal(await r('result').getAttribute('data-reason'),reason);
}
function firstVowelStop(x,t){
 const matching=x.osc.filter(e=>near(e.f,hz(t.first),.02)&&near(e.t,x.origin,.002)&&Number.isFinite(e.stops[0]));
 A.ok(matching.length>0,JSON.stringify(x));
 return Math.max(...matching.map(e=>e.stops[0]))-x.origin;
}
function secondVowel(x,t,shift=0){
 const expected=x.origin+(t.onset+shift)*t.tick;
 return x.osc.some(e=>near(e.f,hz(t.second),.02)&&near(e.t,expected,.002)&&e.stops[0]-e.t>.25);
}
function closure(x,t){
 return Math.round((Math.min(...x.bursts.map(v=>v.t-x.origin))-firstVowelStop(x,t))*1000);
}
async function learn(p,key,foils){
 const t=cases[key],r=q(p);
 await write(p,'a',t.a,t.onset,'one');
 const a=await listen(p,'play-a');await naturalEnd(p);
 A.equal(a.bursts.length,1);
 A.ok(secondVowel(a,t));
 A.ok(near(a.bursts[0].t-a.origin,t.onset*t.tick-t.burst,.002));
 if(foils){
  await write(p,'b',t.bAlt,t.onset,'two');const duplicate=await listen(p,'play-b');await naturalEnd(p);
  A.equal(duplicate.bursts.length,2);
  A.equal(closure(duplicate,t),Math.round(t.earlyB*1000),'a duration-matched extra burst is still a separate audible error');
  A.ok(secondVowel(duplicate,t));await result(p,false,'review');
  await write(p,'b',t.b+1,t.onset+1,'one');const late=await listen(p,'play-b');await naturalEnd(p);
  A.equal(late.bursts.length,1);A.equal(closure(late,t),Math.round(t.earlyB*1000));
  A.equal(secondVowel(late,t),false);A.ok(secondVowel(late,t,1));await result(p,false,'review');
 }
 await write(p,'b',t.b,t.onset,'one');
 const b=await listen(p,'play-b');await naturalEnd(p);
 A.equal(b.bursts.length,1);A.equal(closure(b,t),Math.round(t.earlyB*1000));
 A.ok(secondVowel(b,t));A.ok(near(b.bursts[0].t-b.origin,a.bursts[0].t-a.origin,.002));
 A.ok(firstVowelStop(a,t)>firstVowelStop(b,t)+.12);
 await result(p,true);
 return {aClosureMs:closure(a,t),bClosureMs:closure(b,t),fixedVowelMs:Math.round(t.onset*t.tick*1000),bursts:[a.bursts.length,b.bursts.length]};
}
async function partialStop(p){
 const r=q(p);const before=await p.evaluate(()=>window.__ids.osc.length);
 await listen(p,'play-b');await r('stop').press('Enter');A.equal(await r('audio').getAttribute('data-active'),'false');
 A.ok(await p.evaluate(n=>window.__ids.osc.slice(n).some(e=>e.stops.length>1),before),'manual stop cuts already scheduled nodes');
}
async function checked(b,opts){
 const {p,errors,outside}=await setup(b,opts),r=q(p);
 try{
  if(opts.deny)A.equal(await r('canvas').isVisible(),false);
  const guide=await learn(p,'guide',true);await r('transfer').press('Enter');
  const transfer=await learn(p,'transfer',false);await partialStop(p);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  return {width:opts.width,native:!!opts.deny,guide,transfer};
 }finally{await p.close();}
}
async function spatialTouch(b){
 const {p,errors,outside}=await setup(b,{width:390}),r=q(p),c=r('canvas');
 try{
  await r('time-bank').selectOption('1');
  async function tap(kind,value){
   await c.scrollIntoViewIfNeeded();
   const locate=()=>c.evaluate(async(canvas,{kind,value})=>{
    const {getStudy}=await import('/src/italian-stop-diction-studio-model.js');
    const {projectItalianStopDiction}=await import('/src/italian-stop-diction-studio-scene.js');
    const read=k=>document.querySelector('#ids-'+k).value;
    const view=projectItalianStopDiction(canvas.clientWidth,canvas.clientHeight,{study:getStudy('guide'),rail:read('rail'),timeBank:Number(read('time-bank'))});
    const t=view.targets.find(t=>t.kind===kind&&t.value===value),a=canvas.getBoundingClientRect();
    if(!t)throw Error('missing current projected target '+kind+':'+value);
    const x=a.left+canvas.clientLeft+t.x,y=a.top+canvas.clientTop+t.y;
    return {x,y,w:t.w,h:t.h,visible:document.elementFromPoint(x,y)===canvas};
   },{kind,value});
   let box=await locate();if(!box.visible){await p.evaluate(y=>scrollBy(0,y-innerHeight*.60),box.y);box=await locate();}
   A.ok(box.visible&&box.w>=44&&box.h>=44,JSON.stringify(box));
   await p.touchscreen.tap(box.x,box.y);
  }
  await tap('tick',14);A.equal(await r('cut').inputValue(),'14');
  await tap('release','one');A.equal(await r('release').inputValue(),'one');
  A.equal(await p.evaluate(()=>window.__ids.touch),2);
  A.equal(await p.evaluate(()=>window.__ids.contexts),0);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
 }finally{await p.close();}
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});
 let b;
 try{
  const ready=await Promise.race([once(server.stdout,'data').then(([x])=>String(x).includes(origin)),once(server,'exit').then(()=>false)]);A.ok(ready);
  const opts=engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:{executablePath:process.env.BROWSER_EXECUTABLE||undefined};
  b=await P[engine].launch(opts);
  await spatialTouch(b);
  const proof=[await checked(b,{width:1440}),await checked(b,{width:320,deny:true})];
  console.log(JSON.stringify({engine,browser:b.version(),proof,trustedTargetTouches:2,actualDuplicateFoil:true,actualLateOnsetFoil:true}));
 }finally{if(b)await b.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
