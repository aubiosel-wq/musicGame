// Actual loopback browser checks. Native scheduling is not physical page-turn or device acceptance.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),path=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5692),origin='http://127.0.0.1:'+port;
const q=p=>k=>p.locator('#pts-'+k);
const STOP='pts-qa-cancel',START='pts-qa-start';
const root=process.env.QA_TREE||path.resolve(__dirname,'..');
async function boot(browser,opt={}){
 const viewport=opt.compact?{width:320,height:568}:{width:1440,height:900};
 const p=await browser.newPage({viewport,hasTouch:!!opt.compact,reducedMotion:'reduce',forcedColors:opt.forced?'active':'none'});
 const outside=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
 await p.addInitScript(({STOP,START,deny})=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const a=window.__turnQA={starts:[],trusted:0,context:0};
  const bump=key=>sessionStorage.setItem(key,String(Number(sessionStorage.getItem(key)||0)+1));
  const C=window.AudioContext||window.webkitAudioContext;
  if(C){
   const Probe=class extends C{
    constructor(...xs){super(...xs);a.context++;}
    createOscillator(){
     const o=super.createOscillator(),freq=o.frequency.setValueAtTime.bind(o.frequency),start=o.start.bind(o),stop=o.stop.bind(o);
     let hz,row;
     o.frequency.setValueAtTime=(v,t)=>{hz=v;return freq(v,t);};
     o.start=(t,...xs)=>{row={hz,at:t,end:null};a.starts.push(row);bump(START);return start(t,...xs);};
     o.stop=(...xs)=>{if(xs.length===0)bump(STOP);else if(row)row.end=xs[0];return stop(...xs);};
     return o;
    }
   };
   if(window.AudioContext)window.AudioContext=Probe;else window.webkitAudioContext=Probe;
  }
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='pts-canvas')a.trusted++;},true);
 },{STOP,START,deny:!!opt.deny});
 await p.goto(origin+'/');
 if(opt.compact)await p.getByRole('button',{name:'Open navigation'}).click();
 await p.locator('a[href="./part-page-turn-studio.html"]').click();
 const r=q(p);await r('value').locator('option').nth(1).waitFor({state:'attached'});
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),viewport.width);
 return {p,r,clean:()=>{A.deepEqual(errors,[]);A.deepEqual(outside,[]);}};
}
async function change(p,index,tool,value,{commit=true}={}){
 const r=q(p);await r('hinge').selectOption(String(index));await r('tool').selectOption(tool);await r('value').selectOption(String(value));
 if(commit)await r('commit').press('Enter');
}
async function layout(p,b1,t1,b2,t2){
 for(const [i,b,t] of [[0,b1,t1],[1,b2,t2]]){
  await change(p,i,'break',b);await change(p,i,'turn',t);
 }
}
async function grade(p,pass){
 const r=q(p);await r('check').press('Enter');A.equal(await r('result').getAttribute('data-pass'),String(pass));
}
const native=(p,k)=>p.evaluate(k=>Number(sessionStorage.getItem(k)||0),k);
const snapshot=p=>p.evaluate(()=>JSON.parse(JSON.stringify(window.__turnQA)));
async function nowPlaying(p,k){
 const n=(await snapshot(p)).starts.length;
 await q(p)(k).press('Enter');
 await p.waitForFunction(n=>window.__turnQA.starts.length>n,n,{polling:25,timeout:4000});
 const rows=(await snapshot(p)).starts.slice(n);
 A.ok(rows.length>15);
 return rows.map(e=>[e.hz,e.at-rows[0].at,e.end-e.at]);
}
function compare(a,b){
 A.equal(a.length,b.length);
 for(let i=0;i<a.length;i++)for(let j=0;j<3;j++)A.ok(Math.abs(a[i][j]-b[i][j])<1e-7,JSON.stringify([a[i],b[i]]));
}
async function compactProjection(p){
 const r=q(p),canvas=r('canvas');
 await r('tool').selectOption('break');await canvas.scrollIntoViewIfNeeded();
 const witness=async()=>p.evaluate(async()=>{
  const {getStudy,emptyDraft}=await import('/src/part-page-turn-studio-model.js');
  const {projectPageTurnStudio}=await import('/src/part-page-turn-studio-scene.js');
  const c=document.getElementById('pts-canvas'),rect=c.getBoundingClientRect();
  const g=projectPageTurnStudio(c.clientWidth,c.clientHeight,{meta:getStudy('guide'),draft:emptyDraft('guide'),hinge:0,tool:'break',pending:null});
  const hit=g.controls.find(x=>x.kind==='value'&&x.value===3);
  if(!hit)return null;
  const x=rect.left+c.clientLeft+hit.x,y=rect.top+c.clientTop+hit.y;
  return {x,y,w:hit.w,h:hit.h,inside:document.elementFromPoint(x,y)===c};
 });
 let target=await witness();if(target&&!target.inside){await p.evaluate(y=>scrollBy(0,y-innerHeight*.72),target.y);target=await witness();}
 A.ok(target?.inside&&target.w>=44&&target.h>=44,JSON.stringify(target));
 await p.touchscreen.tap(target.x,target.y);
 A.equal((await snapshot(p)).trusted,1);
 A.equal(await r('value').inputValue(),'3');
 A.equal(await r('rows').locator('[data-turn="0"]').getAttribute('data-break'),null);
}
async function exercise(browser,opt){
 const {p,r,clean}=await boot(browser,opt);try{
  A.equal(await r('canvas').isHidden(),!!(opt.deny||opt.forced));A.equal((await snapshot(p)).context,0);
  if(opt.compact&&!opt.deny&&!opt.forced)await compactProjection(p);
  await change(p,0,'break',4,{commit:false});
  A.equal(await r('rows').locator('[data-turn="0"]').getAttribute('data-break'),null);
  await r('commit').press('Enter');
  A.equal(await r('rows').locator('[data-turn="0"]').getAttribute('data-break'),'4');
  await layout(p,4,32,8,61);await grade(p,false);
  await layout(p,3,21,9,70);await grade(p,false);
  await layout(p,4,31,7,56);await grade(p,false);
  await layout(p,4,31,8,61);await grade(p,true);
  const printed=await r('active-score').innerHTML();
  A.ok(printed.includes('<svg')&&!/(?:NaN|undefined)/.test(printed),'printed staff coordinates must be finite');
  if(!opt.compact){
   const pageProof=await p.evaluate(async()=>{
    const {getStudy}=await import('/src/part-page-turn-studio-model.js');
    const {printedPartPage}=await import('/src/part-page-turn-studio-scene.js');
    const m=getStudy('guide'),svg=printedPartPage(m,8,9),n=svg.querySelector('[data-note-id="n19"]');
    return {continues:!!n?.querySelector('[data-tie-continuation="in"]'),
     attack:n?.getAttribute('data-attack'),head:!!n?.querySelector('ellipse'),
     earlierCue:!!svg.querySelector('[data-cue-tick="66"]'),
     finite:!/(NaN|undefined)/.test(svg.outerHTML)};
   });
   A.deepEqual(pageProof,{continues:true,attack:'false',head:false,earlierCue:true,finite:true});
   const first=await nowPlaying(p,'play-source');await r('stop').press('Enter');
   const second=await nowPlaying(p,'rehearse');compare(first,second);
   await p.waitForFunction(()=>document.getElementById('pts-spread').dataset.page==='2',null,{polling:30,timeout:16000});
   await p.waitForFunction(()=>{const n=document.getElementById('pts-spread');return n.dataset.page==='3'&&n.dataset.turning==='false';},null,{polling:30,timeout:16000});
   await r('stop').press('Enter');
  }
  await r('transfer').press('Enter');await layout(p,4,22,8,46);await grade(p,false);
  await layout(p,5,28,9,52);await grade(p,true);
  if(opt.compact){
   await r('return-controls').press('Enter');A.equal(await p.evaluate(()=>document.activeElement.id),'pts-controls');
  } else {
   await nowPlaying(p,'rehearse');const cancel=await native(p,STOP),start=await native(p,START);
   await p.locator('a[href="./index.html"]').click();
   A.ok((await native(p,STOP))>cancel,'actual Home must stop pending oscillator graph');
   await p.goBack();await r('play-source').waitFor({state:'attached'});await p.waitForTimeout(200);
   A.equal(await native(p,START),start,'return must stay quiet');
  }
  clean();return {compact:!!opt.compact,noCanvas:!!opt.deny,forcedColors:!!opt.forced,realTimeRehearsal:!opt.compact,
   untouchedSource:!opt.compact,independentTransfer:true,physicalDeviceAcceptance:false};
 }finally{await p.close();}
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Local QA server exited');})]);
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const results=[await exercise(b,{}),await exercise(b,{compact:true}),await exercise(b,{compact:true,deny:true})];
  if(engine==='chromium')results.push(await exercise(b,{compact:true,forced:true}));
  console.log(JSON.stringify({engine,version:b.version(),results}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
