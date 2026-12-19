// Real synthetic audio starts, not a language/voice accuracy or device demonstration.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6461);
const root=process.env.QA_TREE||resolve(__dirname,'..'),origin='http://127.0.0.1:'+port,room='/italian-phrase-link-studio.html';
const q=p=>id=>p.locator('#ipl-'+id),hz=m=>440*Math.pow(2,(m-69)/12);
const near=(a,b,limit=.003)=>Math.abs(a-b)<limit;
async function setup(b,{width=1440,deny=false}={}){
 const p=await b.newPage({viewport:{width,height:width===320?575:880},hasTouch:width<500,reducedMotion:'reduce',forcedColors:deny?'active':'none'});
 p.setDefaultTimeout(11000);
 const errors=[],outside=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
 await p.addInitScript(deny=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const Q=window.__ipl={contexts:0,osc:[],bursts:[],touch:0};
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.closest?.('#ipl-canvas'))Q.touch++;},true);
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
 A.equal(await p.evaluate(()=>window.__ipl.contexts),0);
 return {p,errors,outside};
}
async function put(n,value){
 const tag=await n.evaluate(el=>el.tagName);
 if(tag==='SELECT')await n.selectOption(String(value));else await n.fill(String(value));
}
async function listen(p,name){
 const r=q(p),initial=await p.evaluate(()=>({osc:window.__ipl.osc.length,bursts:window.__ipl.bursts.length}));
 await r(name).press('Enter');
 await p.waitForFunction(n=>window.__ipl.osc.length>n.osc&&window.__ipl.bursts.length>n.bursts,initial,{polling:20});
 const live=await p.evaluate(n=>({osc:window.__ipl.osc.slice(n.osc),bursts:window.__ipl.bursts.slice(n.bursts)}),initial);
 live.origin=Math.min(...live.osc.map(x=>x.t));
 A.ok(Number.isFinite(live.origin));
 return live;
}
async function naturalEnd(p){
 await p.waitForFunction(()=>['false','0'].includes(document.querySelector('#ipl-audio').dataset.active),null,{polling:20,timeout:8000});
}
const cases={
 guide:{tick:.048,first:62,second:64,start:4,next:16,a:14,b:11,bAlt:10,burst:.022,short:74,long:218,tokens:[55,58]},
 transfer:{tick:.044,first:65,second:63,start:5,next:20,a:18,b:14,bAlt:13,burst:.024,short:64,long:240,tokens:[56,60]}
};
async function write(p,take,token,cut,next,releases){
 const r=q(p);await r('take').selectOption(take);await r('word').selectOption(token);
 await put(r('cut'),cut);await put(r('next'),next);await put(r('release'),releases);await r('commit').press('Enter');
}
async function result(p,expected){
 const r=q(p);await r('check').press('Enter');
 A.equal(await r('result').getAttribute('data-pass'),String(expected),await r('result').innerText());
}
function firstStop(x,t){
 const ns=x.osc.filter(e=>near(e.f,hz(t.first),.02)&&near(e.t-x.origin,t.start*t.tick,.002)&&Number.isFinite(e.stops[0]));
 A.ok(ns.length>0,JSON.stringify(x));
 return Math.max(...ns.map(e=>e.stops[0]))-x.origin;
}
function hasPitch(x,m,time){return x.osc.some(e=>near(e.f,hz(m),.02)&&near(e.t-x.origin,time,.002));}
function measured(x,t){return Math.round((Math.min(...x.bursts.map(v=>v.t-x.origin))-firstStop(x,t))*1000);}
async function audition(p,name){const x=await listen(p,name);await naturalEnd(p);return x;}
async function learn(p,key,foils){
 const t=cases[key];
 await write(p,'a','la',t.a,t.next,'one');
 const a=await audition(p,'play-a');
 A.equal(a.bursts.length,1);A.equal(measured(a,t),t.short);A.ok(hasPitch(a,t.second,t.next*t.tick));
 A.ok(hasPitch(a,t.tokens[0],2*t.tick));
 if(foils){
  // A context error despite correct short mechanics for that actual context.
  await write(p,'b','la',t.a,t.next,'one');const wrong=await audition(p,'play-b');
  A.equal(measured(wrong,t),t.short);A.ok(hasPitch(wrong,t.tokens[0],2*t.tick));await result(p,false);
  // A long value is required for the requested context, not just the written word.
  await write(p,'b','a',t.a,t.next,'one');const short=await audition(p,'play-b');
  A.equal(measured(short,t),t.short);A.ok(hasPitch(short,t.tokens[1],2*t.tick));await result(p,false);
  await write(p,'b','a',t.bAlt,t.next,'two');const duplicate=await audition(p,'play-b');
  A.equal(duplicate.bursts.length,2);A.equal(measured(duplicate,t),t.long);A.ok(hasPitch(duplicate,t.second,t.next*t.tick));await result(p,false);
  await write(p,'b','a',t.b+1,t.next+1,'one');const late=await audition(p,'play-b');
  A.equal(late.bursts.length,1);A.equal(measured(late,t),t.long);
  A.ok(!hasPitch(late,t.second,t.next*t.tick));A.ok(hasPitch(late,t.second,(t.next+1)*t.tick));await result(p,false);
 }
 await write(p,'b','a',t.b,t.next,'one');
 const b=await audition(p,'play-b');
 A.equal(b.bursts.length,1);A.equal(measured(b,t),t.long);A.ok(hasPitch(b,t.second,t.next*t.tick));
 A.ok(hasPitch(b,t.tokens[1],2*t.tick));A.ok(near(a.bursts[0].t-a.origin,b.bursts[0].t-b.origin,.002));
 await result(p,true);
 return {shortMs:measured(a,t),longMs:measured(b,t),nextVowelMs:Math.round(t.next*t.tick*1000)};
}
async function cycle(browser,opt){
 const {p,errors,outside}=await setup(browser,opt),r=q(p);
 try{
  if(opt.deny)A.equal(await r('canvas').isVisible(),false);
  const guide=await learn(p,'guide',!opt.deny);
  await r('transfer').press('Enter');
  A.doesNotMatch(await r('brief').innerText(),/64\s*[–-]\s*108|240\s*[–-]\s*284/,'held-out brief must not expose scoring bands');
  const transfer=await learn(p,'transfer',false);
  await write(p,'b','a',cases.transfer.bAlt,cases.transfer.next,'one');
  await result(p,false);
  A.equal(await r('result').getAttribute('data-reason'),'listen','an edit invalidates the old completed audition');
  const before=await p.evaluate(()=>window.__ipl.osc.length);
  await listen(p,'play-b');await r('stop').press('Enter');
  A.equal(await r('audio').getAttribute('data-active'),'false');
  A.equal(await r('play-proof').getAttribute('data-b-complete'),'false','manual stop is not an audition receipt');
  await result(p,false);
  A.ok(await p.evaluate(n=>window.__ipl.osc.slice(n).some(e=>e.stops.length>1),before));
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  return {guide,transfer,nativeFallback:!!opt.deny};
 }finally{await p.close();}
}
async function spatial(browser){
 const {p,errors,outside}=await setup(browser,{width:390}),r=q(p),c=r('canvas');
 try{
  async function tap(kind,value){
   await c.scrollIntoViewIfNeeded();
   const locate=()=>c.evaluate(async(canvas,{kind,value})=>{
    const {getStudy}=await import('/src/italian-phrase-link-studio-model.js');
    const {projectItalianPhraseLink}=await import('/src/italian-phrase-link-studio-scene.js');
    const read=k=>document.querySelector('#ipl-'+k).value;
    const view=projectItalianPhraseLink(canvas.clientWidth,canvas.clientHeight,{study:getStudy('guide'),rail:read('rail'),timeBank:Number(read('time-bank'))});
    const t=view.targets.find(t=>t.kind===kind&&String(t.value)===String(value)),a=canvas.getBoundingClientRect();
    if(!t)throw Error('missing projected target '+kind+':'+value);
    const x=a.left+canvas.clientLeft+t.x,y=a.top+canvas.clientTop+t.y;
    return {x,y,w:t.w,h:t.h,visible:document.elementFromPoint(x,y)===canvas};
   },{kind,value});
   let box=await locate();if(!box.visible){await p.evaluate(y=>scrollBy(0,y-innerHeight*.60),box.y);box=await locate();}
   A.ok(box.visible&&box.w>=44&&box.h>=44,JSON.stringify(box));
   await p.touchscreen.tap(box.x,box.y);
  }
  await tap('word','la');A.equal(await r('word').inputValue(),'la');
  await tap('word','a');A.equal(await r('word').inputValue(),'a');
  await c.press('l');A.equal(await r('word').inputValue(),'la');
  await tap('release','two');A.equal(await r('release').inputValue(),'two');
  A.equal(await p.evaluate(()=>window.__ipl.touch),3);
  A.equal(await p.evaluate(()=>window.__ipl.contexts),0);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
 }finally{await p.close();}
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});
 let b;
 try{
  const ready=await Promise.race([once(server.stdout,'data').then(([x])=>String(x).includes(origin)),once(server,'exit').then(()=>false)]);A.ok(ready);
  const opts=engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined;
  b=await P[engine].launch(opts);
  await spatial(b);
  const proof=[await cycle(b,{width:1440}),await cycle(b,{width:320,deny:true})];
  console.log(JSON.stringify({engine,browser:b.version(),proof,trustedTouches:3,wrongContext:true,wrongDuration:true,actualDuplicate:true,actualLate:true,physicalDeviceAcceptance:false}));
 }finally{if(b)await b.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
