// Native input and Web Audio command evidence; this is a synthetic string, not a physical device.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6391);
const origin='http://127.0.0.1:'+port,root=process.env.QA_TREE||resolve(__dirname,'..'),room='/koto-release-studio.html';
const q=p=>id=>p.locator('#krs-'+id),f0=m=>440*Math.pow(2,(m-69)/12);
const near=(a,b,tol=.025)=>Math.abs(a-b)<tol;
const tickets={
 guide:{string:6,wrong:5,tick:.135,pluck:4,end:12,ref:14,base:63,cents:100,pre:[1,3],post:[6,9],damp:10},
 transfer:{string:9,wrong:10,tick:.150,pluck:5,end:15,ref:17,base:70,cents:200,pre:[2,4],post:[7,11],damp:13}
};
async function boot(b,{width=1440,deny=false}={}){
 const p=await b.newPage({viewport:{width,height:width===320?590:850},hasTouch:width<500,reducedMotion:'reduce',forcedColors:deny?'active':'none'});
 p.setDefaultTimeout(12000);
 const errs=[],net=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(net.push(r.request().url()),r.abort()));
 await p.addInitScript(deny=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const q=window.__krsTest={events:[],touch:0,contexts:0};
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.closest?.('#krs-canvas'))q.touch++;},true);
  const C=window.AudioContext||window.webkitAudioContext;
  if(!C)return;
  class Probe extends C{
   constructor(...a){super(...a);q.contexts++;}
   createOscillator(){
    const n=super.createOscillator(),on=n.start.bind(n),off=n.stop.bind(n),record={pitch:[],ends:[]};
    for(const m of ['setValueAtTime','linearRampToValueAtTime','exponentialRampToValueAtTime']){
     const f=n.frequency[m].bind(n.frequency);
     n.frequency[m]=(v,t)=>{record.pitch.push({m,v,t});return f(v,t);};
    }
    n.start=(t,...a)=>{record.t=t;q.events.push(record);return on(t,...a);};
    n.stop=(t,...a)=>{record.ends.push(t??null);return off(t,...a);};
    return n;
   }
  }
  if(window.AudioContext)window.AudioContext=Probe;
  if(window.webkitAudioContext)window.webkitAudioContext=Probe;
 },deny);
 await p.goto(origin+room);await q(p)('guide').waitFor({state:'visible'});
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 A.equal(await p.evaluate(()=>window.__krsTest.contexts),0);
 return {p,errs,net};
}
async function write(p,take,t,interval,{wrong=false,damp=null}={}){
 const r=q(p);await r('take').selectOption(take);
 await r('string').selectOption(String(wrong?t.wrong:t.string));
 await r('start').selectOption(String(interval[0]));await r('reach').selectOption(String(interval[1]));
 await r('damp').selectOption(damp===null?'':String(damp));await r('commit').press('Enter');
}
async function start(p,name){
 const r=q(p),n=await p.evaluate(()=>window.__krsTest.events.length);
 await r(name).press('Enter');await p.waitForFunction(n=>window.__krsTest.events.length>n,n,{polling:20});
 const rows=await p.evaluate(n=>window.__krsTest.events.slice(n),n);
 A.ok(rows.every(x=>Number.isFinite(x.t)&&x.pitch.length&&x.ends.length));
 return {rows,origin:Math.min(...rows.map(x=>x.t)),n};
}
async function end(p){
 await p.waitForFunction(()=>document.querySelector('#krs-audio').dataset.active==='false',null,{polling:25,timeout:8500});
}
async function check(p,pass,reason){
 const r=q(p);await r('check').press('Enter');A.equal(await r('result').getAttribute('data-pass'),String(pass));
 if(reason)A.equal(await r('result').getAttribute('data-reason'),reason);
}
function groups(play,t,ending=t.end){
 const rows=new Map();
 for(const n of play.rows){
  const k=+((n.t-play.origin).toFixed(5));
  const a=rows.get(k)??[];a.push(n);rows.set(k,a);
 }
 const offset=+(((t.ref-t.pluck)*t.tick).toFixed(5));
 A.deepEqual([...rows.keys()].sort((a,b)=>a-b),[0,offset]);
 const main=rows.get(0).sort((a,b)=>a.pitch[0].v-b.pitch[0].v),ref=rows.get(offset).sort((a,b)=>a.pitch[0].v-b.pitch[0].v);
 A.equal(main.length,5);A.equal(ref.length,5);
 A.ok(main.every(n=>near(n.ends[0]-play.origin,(ending-t.pluck)*t.tick,.00005)));
 return {main,ref};
}
async function caseRun(p,key,foils){
 const t=tickets[key],r=q(p);
 await write(p,'a',t,t.pre);const pre=await start(p,'play-a');await end(p);
 const a=groups(pre,t);A.ok(a.main[0].pitch.every(k=>near(k.v,f0(t.base))));
 if(foils){
  await write(p,'b',t,t.post,{wrong:true});const bad=groups(await start(p,'play-b'),t);
  A.ok(bad.main[0].pitch.every(k=>near(k.v,f0(t.base+t.cents/100))),'touching the wrong string cannot loosen the held main pressure');
  await end(p);await check(p,false,'review');
  await write(p,'b',t,t.post,{damp:t.damp});groups(await start(p,'play-b'),t,t.damp);
  await end(p);await check(p,false,'review');
 }
 await write(p,'b',t,t.post);const got=await start(p,'play-b'),b=groups(got,t);
 A.ok(near(b.main[0].pitch[0].v,f0(t.base+t.cents/100)),'B genuinely attacks at the raised pitch');
 const reached=b.main[0].pitch.find(k=>near(k.v,f0(t.base)));
 A.ok(reached&&near(reached.t-got.origin,(t.post[1]-t.pluck)*t.tick,.002)&&reached.m.includes('Ramp'));
 A.deepEqual(b.ref.map(x=>x.pitch[0].v),a.ref.map(x=>x.pitch[0].v));
 A.ok(b.ref.every(x=>x.pitch.every(k=>near(k.v,x.pitch[0].v,.0001))));
 await end(p);await check(p,true);
 return {once:b.main.length,refCount:b.ref.length,from:b.main[0].pitch[0].v,to:reached.v,baseAfterAttackMs:Math.round((reached.t-got.origin)*1000),rampDurationMs:Math.round((t.post[1]-t.post[0])*t.tick*1000)};
}
async function arrivalAndTouch(b){
 const {p,errs,net}=await boot(b,{width:390}),r=q(p),canvas=r('canvas');
 try{
  await p.goto(origin+'/koto-press-studio.html');
  await Promise.all([p.waitForURL(loc=>loc.pathname===room),p.locator('a[href="./koto-release-studio.html"]').press('Enter')]);
  await r('guide').waitFor({state:'visible'});
  await r('string-bank').selectOption('1');
  async function target(kind,value){
   await canvas.scrollIntoViewIfNeeded();
   const locate=()=>canvas.evaluate(async(c,{kind,value})=>{
    const {getStudy}=await import('/src/koto-release-studio-model.js');
    const {projectKotoRelease}=await import('/src/koto-release-studio-scene.js');
    const read=id=>document.querySelector('#krs-'+id).value;
    const layout=projectKotoRelease(c.clientWidth,c.clientHeight,{study:getStudy('guide'),stringBank:Number(read('string-bank')),timeBank:Number(read('time-bank')),rail:read('rail')});
    const b=c.getBoundingClientRect(),t=layout.targets.find(g=>g.kind===kind&&g.value===value);
    if(!t)throw Error('missing visual target '+kind+':'+value);
    const x=b.left+c.clientLeft+t.x,y=b.top+c.clientTop+t.y;
    return {x,y,w:t.w,h:t.h,valid:document.elementFromPoint(x,y)===c};
   },{kind,value});
   let xy=await locate();if(!xy.valid){await p.evaluate(y=>scrollBy(0,y-innerHeight*.60),xy.y);xy=await locate();}
   A.ok(xy.valid&&xy.w>=44&&xy.h>=44,JSON.stringify(xy));
   await p.touchscreen.tap(xy.x,xy.y);
  }
  await target('string',6);A.equal(await r('string').inputValue(),'6');
  await r('rail').selectOption('start');await r('time-bank').selectOption('1');
  await target('tick',6);A.equal(await r('start').inputValue(),'6');
  A.equal(await p.evaluate(()=>window.__krsTest.touch),2);
  A.equal(await p.evaluate(()=>window.__krsTest.contexts),0);
  A.deepEqual(errs,[]);A.deepEqual(net,[]);
 }finally{await p.close();}
}
async function play(b,opts){
 const {p,errs,net}=await boot(b,opts),r=q(p);
 try{
  if(opts.deny)A.equal(await r('canvas').isVisible(),false);
  const guide=await caseRun(p,'guide',true);
  await r('transfer').press('Enter');
  const transfer=await caseRun(p,'transfer',false);
  const playing=await start(p,'play-b');
  await r('stop').press('Enter');
  A.equal(await r('audio').getAttribute('data-active'),'false');
  A.ok(await p.evaluate(n=>window.__krsTest.events.slice(n).some(x=>x.ends.length>1),playing.n),'manual Stop cuts scheduled native nodes');
  A.deepEqual(errs,[]);A.deepEqual(net,[]);
  return {width:opts.width,native:!!opts.deny,guide,transfer};
 }finally{await p.close();}
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});
 let browser;
 try{
  const ready=await Promise.race([once(server.stdout,'data').then(([x])=>String(x).includes(origin)),once(server,'exit').then(()=>false)]);A.ok(ready);
  const opts=engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined;
  browser=await P[engine].launch(opts);
  await arrivalAndTouch(browser);
  const proof=[await play(browser,{width:1440}),await play(browser,{width:320,deny:true})];
  console.log(JSON.stringify({engine,browser:browser.version(),proof,sameOriginalAttackAndReference:true,actualDampFoil:true,trustedStringAndClockTap:true,cameFromPressRoom:true}));
 }finally{if(browser)await browser.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
