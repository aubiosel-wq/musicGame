// Actual Web Audio scheduling and native room input, not physical koto/acoustic measurement.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6361);
const origin='http://127.0.0.1:'+port,root=process.env.QA_TREE||resolve(__dirname,'..'),room='/koto-press-studio.html';
const q=p=>id=>p.locator('#kps-'+id);
const hz=m=>440*Math.pow(2,(m-69)/12);
async function setup(b,{width=1440,deny=false}={}){
 const p=await b.newPage({viewport:{width,height:width===320?580:850},hasTouch:width<500,forcedColors:deny?'active':'none',reducedMotion:'reduce'});
 const errs=[],net=[];p.on('pageerror',e=>errs.push(e.message));
 p.setDefaultTimeout(12000);
 await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?
  r.continue():(net.push(r.request().url()),r.abort()));
 await p.addInitScript(deny=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const Q=window.__kps={contexts:0,events:[],touch:0,ctx:null};
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.closest?.('#kps-canvas'))Q.touch++;},true);
  const C=window.AudioContext||window.webkitAudioContext;
  if(C){
   class Probe extends C{
    constructor(...a){super(...a);Q.contexts++;Q.ctx=this;}
    createOscillator(){
     const n=super.createOscillator(),attack=n.start.bind(n),off=n.stop.bind(n),rec={freq:[],ends:[]};
     for(const method of ['setValueAtTime','linearRampToValueAtTime','exponentialRampToValueAtTime']){
      const call=n.frequency[method].bind(n.frequency);
      n.frequency[method]=(v,t)=>{rec.freq.push({method,v,t});return call(v,t);};
     }
     n.start=(t,...a)=>{rec.t=t;rec.type=n.type;Q.events.push(rec);return attack(t,...a);};
     n.stop=(t,...a)=>{rec.ends.push(t??null);return off(t,...a);};
     return n;
    }
   }
   if(window.AudioContext)window.AudioContext=Probe;
   if(window.webkitAudioContext)window.webkitAudioContext=Probe;
  }
 },deny);
 await p.goto(origin+room);
 await q(p)('guide').waitFor({state:'visible'});
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 A.equal(await p.evaluate(()=>window.__kps.contexts),0);
 return {p,errs,net};
}
async function nativeValue(n,v){
 const type=await n.evaluate(el=>el.tagName);
 if(type==='SELECT')await n.selectOption(String(v));else await n.fill(String(v));
}
async function edit(p,take,string,start,ramp,amount,repluck=''){
 const r=q(p);
 await r('take').selectOption(take);
 for(const [k,value] of Object.entries({string,start,ramp,amount,repluck}))await nativeValue(r(k),value);
 await r('commit').press('Enter');
}
const tickets={
 guide:{string:5,tick:.125,pluck:4,reference:14,base:62,end:63,amount:100,pre:1,preReach:3,post:6,postReach:8},
 transfer:{string:7,tick:.145,pluck:3,reference:15,base:67,end:69,amount:200,pre:0,preReach:2,post:5,postReach:7}
};
async function begin(p,mode){
 const r=q(p),count=await p.evaluate(()=>window.__kps.events.length);
 await r(mode).press('Enter');
 await p.waitForFunction(n=>window.__kps.events.length>n,count,{polling:20});
 const turns=await p.evaluate(n=>window.__kps.events.slice(n),count);
 A.ok(turns.every(x=>Number.isFinite(x.t)&&x.freq.length&&x.ends.length));
 const origin=Math.min(...turns.map(x=>x.t));
 return {turns,origin};
}
const match=(a,b,e=1e-6)=>Math.abs(a-b)<e;
function eventGroup(c,t){
 const groups=new Map();
 for(const row of c.turns){
  const relative=+(row.t-c.origin).toFixed(5);
  const a=groups.get(relative)??[];a.push(row);groups.set(relative,a);
 }
 A.deepEqual([...groups.keys()].sort((a,b)=>a-b),[0,+((t.reference-t.pluck)*t.tick).toFixed(5)]);
 const strike=groups.get(0).sort((a,b)=>a.freq[0].v-b.freq[0].v);
 const occupied=groups.get(+((t.reference-t.pluck)*t.tick).toFixed(5));
 return {strike,reference:occupied};
}
function exactContour(a,b,t){
 const before=eventGroup(a,t),after=eventGroup(b,t);
 A.equal(before.strike.length,after.strike.length,'one source note, same partial count, not a doubled attack');
 A.ok(before.strike.length>=2);
 A.ok(match(before.strike[0].freq[0].v,hz(t.end),.02));
 A.ok(match(after.strike[0].freq[0].v,hz(t.base),.02));
 A.ok(before.strike[0].freq.every(x=>match(x.v,hz(t.end),.02)),'prepress uses an already raised attack, not a glide');
 const bending=after.strike[0].freq.filter(x=>x.method==='exponentialRampToValueAtTime'||x.method==='linearRampToValueAtTime');
 A.ok(bending.some(x=>match(x.v,hz(t.end),.02)&&match(x.t-b.origin,(t.postReach-t.pluck)*t.tick,.002)));
 const arrival=after.strike[0].freq.find(x=>match(x.v,hz(t.end),.02));
 A.ok(arrival&&arrival.t>b.origin+.20,'app achieves raised target during the ringing note, not before it');
 A.deepEqual(before.reference.map(x=>x.freq[0].v).sort((x,y)=>x-y),after.reference.map(x=>x.freq[0].v).sort((x,y)=>x-y));
 A.ok(after.reference.every(x=>x.freq.every(v=>match(v.v,x.freq[0].v,.0001))));
 return {partials:after.strike.length,referencePartials:after.reference.length,baseHz:after.strike[0].freq[0].v,endHz:arrival.v};
}
async function finish(p){
 await p.waitForFunction(()=>['false','0'].includes(document.querySelector('#kps-audio').dataset.active),null,{timeout:9000,polling:20});
}
async function check(p,pass){
 const r=q(p);await r('check').press('Enter');
 A.equal(await r('result').getAttribute('data-pass'),String(pass));
}
async function playExercise(p,key,{foil=true}={}){
 const t=tickets[key],r=q(p);
 await edit(p,'a',t.string,t.pre,t.preReach,t.amount);
 const pre=await begin(p,'play-a');await finish(p);
 if(foil){
  await edit(p,'b',t.string+1,t.post,t.postReach,t.amount);
  const bad=eventGroup(await begin(p,'play-b'),t);
  A.ok(bad.strike[0].freq.every(x=>match(x.v,hz(t.base),.02)),'pressure on the other side of another string cannot bend the modeled onset');
  await finish(p);
  await check(p,false);
  A.equal(await r('result').getAttribute('data-reason'),'review');
  await edit(p,'b',t.string,t.post,t.postReach,t.amount,9);
  const twice=await begin(p,'play-b');
  const attacks=[...new Set(twice.turns.map(x=>+(x.t-twice.origin).toFixed(5)))].sort((a,b)=>a-b);
  A.deepEqual(attacks,[0,+((9-t.pluck)*t.tick).toFixed(5),+((t.reference-t.pluck)*t.tick).toFixed(5)],'negative foil actually sounds a second re-strike, never a hidden grading rule');
  await finish(p);
  await check(p,false);
  A.equal(await r('result').getAttribute('data-reason'),'review');
 }
 await edit(p,'b',t.string,t.post,t.postReach,t.amount);
 const post=await begin(p,'play-b');await finish(p);
 const signature=exactContour(pre,post,t);
 await check(p,true);
 return signature;
}
async function actual(b,opts){
 const {p,errs,net}=await setup(b,opts),r=q(p);
 try{
  if(opts.deny)A.equal(await r('canvas').isVisible(),false);
  const guide=await playExercise(p,'guide');
  await r('transfer').press('Enter');
  const transfer=await playExercise(p,'transfer',{foil:false});
  const beforeStop=await p.evaluate(()=>window.__kps.events.length);
  await begin(p,'play-b');
  await p.waitForFunction(()=>['true','1'].includes(document.querySelector('#kps-audio').dataset.active),null,{polling:20});
  await r('stop').press('Enter');
  A.equal(await r('audio').getAttribute('data-active'),'false');
  A.ok(await p.evaluate(n=>window.__kps.events.slice(n).some(x=>x.ends.length>1),beforeStop),'manual stop cancels real scheduled nodes');
  A.deepEqual(errs,[]);A.deepEqual(net,[]);
  return {width:opts.width,nativeFallback:!!opts.deny,guide,transfer};
 }finally{await p.close();}
}
async function nativeTouch(b){
 const {p,errs,net}=await setup(b,{width:390}),r=q(p),canvas=r('canvas');
 try{
  await p.goto(origin+'/koto-room.html');
  const passage=p.locator('a[href="./koto-press-studio.html"]');
  await Promise.all([p.waitForURL(loc=>loc.pathname===room),passage.press('Enter')]);
  await r('guide').waitFor({state:'visible'});
  await nativeValue(r('string-bank'),1);
  async function tap(kind,value){
   await canvas.scrollIntoViewIfNeeded();
   const locate=()=>canvas.evaluate(async(c,{kind,value})=>{
    const {getStudy}=await import('/src/koto-press-studio-model.js');
    const {projectKotoPress}=await import('/src/koto-press-studio-scene.js');
    const get=k=>document.querySelector('#kps-'+k);
    const boxes=projectKotoPress(c.clientWidth,c.clientHeight,{study:getStudy('guide'),
     stringBank:Number(get('string-bank').value),timeBank:Number(get('time-bank').value),rail:get('rail').value}).targets;
    const t=boxes.find(x=>x.kind===kind&&x.value===value),b=c.getBoundingClientRect();
    if(!t)throw Error('missing visible target '+kind+' '+value);
    const x=b.left+c.clientLeft+t.x,y=b.top+c.clientTop+t.y;
    return {x,y,w:t.w,h:t.h,visible:document.elementFromPoint(x,y)===c};
   },{kind,value});
   let got=await locate();if(!got.visible){await p.evaluate(y=>scrollBy(0,y-innerHeight*.61),got.y);got=await locate();}
   A.ok(got.visible&&got.w>=44&&got.h>=44,JSON.stringify(got));
   await p.touchscreen.tap(got.x,got.y);
  }
  await tap('string',5);
  A.equal(await r('string').inputValue(),'5');
  await nativeValue(r('rail'),'start');await nativeValue(r('time-bank'),1);
  await tap('tick',6);A.equal(await r('start').inputValue(),'6');
  A.equal(await p.evaluate(()=>window.__kps.touch),2);A.equal(await p.evaluate(()=>window.__kps.contexts),0);
  A.deepEqual(errs,[]);A.deepEqual(net,[]);
 }finally{await p.close();}
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});
 let b;
 try{
  const up=await Promise.race([once(server.stdout,'data').then(([x])=>String(x).includes(origin)),once(server,'exit').then(()=>false)]);
  A.ok(up,'test server not up');
  const launch=engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined;
  b=await P[engine].launch(launch);
  await nativeTouch(b);
 const proof=[await actual(b,{width:1440}),await actual(b,{width:320,deny:true})];
  console.log(JSON.stringify({engine,browser:b.version(),proof,actualScopedScheduling:true,oneContinuousAdvance:true,trustedStringAndClockTap:true,reachableFromOriginalKotoRoom:true}));
 }finally{if(b)await b.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
