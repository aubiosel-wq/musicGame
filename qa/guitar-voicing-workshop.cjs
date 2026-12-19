// Native input and Web Audio scheduling across fixed, written and invalid placements.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),
 {once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5961),
 origin='http://127.0.0.1:'+port,root=process.env.QA_TREE||resolve(__dirname,'..');
const q=p=>name=>p.locator('#gvw-'+name);
const guideA=[[5,3],[4,2],[3,0]],guideB=[[6,8],[5,7],[4,5]],
 transferA=[[4,5],[3,3],[2,4]],transferB=[[5,10],[4,8],[3,8]],transferC=[[6,15],[5,13],[4,13]];
const clips=p=>p.evaluate(()=>window.__gvAudit);
async function boot(b,opt){
 const viewport=opt.compact?{width:320,height:568}:{width:1440,height:900};
 const p=await b.newPage({viewport,reducedMotion:'reduce',forcedColors:opt.forced?'active':'none',hasTouch:!!opt.compact});
 p.setDefaultTimeout(8000);
 const errors=[],outside=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
  await p.addInitScript(deny=>{
   if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
   const data=window.__gvAudit={contexts:0,osc:[],buffers:[],touch:0};
   document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='gvw-canvas')data.touch++;},true);
   const C=window.AudioContext||window.webkitAudioContext;
   if(!C)return;
   const bump=name=>sessionStorage.setItem('qa-gvw-'+name,String(1+Number(sessionStorage.getItem('qa-gvw-'+name)||0)));
   class Probe extends C{
    constructor(...args){super(...args);data.contexts++;}
    createOscillator(){
     const n=super.createOscillator(),start=n.start.bind(n),stop=n.stop.bind(n),
      setFrequency=n.frequency.setValueAtTime.bind(n.frequency);let row,hz;
     n.frequency.setValueAtTime=(v,t)=>{hz=v;return setFrequency(v,t);};
     n.start=(t,...a)=>{row={t,hz:hz??n.frequency.value,end:null};data.osc.push(row);bump('start');return start(t,...a);};
     n.stop=(...args)=>{if(!args.length)bump('stop');else if(row)row.end=args[0];return stop(...args);};
     return n;
    }
    createBufferSource(){
     const n=super.createBufferSource(),start=n.start.bind(n),stop=n.stop.bind(n);let row;
     n.start=(t,...a)=>{row={t,len:n.buffer?.length,rate:n.buffer?.sampleRate,end:null};data.buffers.push(row);bump('start');return start(t,...a);};
     n.stop=(...args)=>{if(!args.length)bump('stop');else if(row)row.end=args[0];return stop(...args);};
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
  const link=p.locator('a[href="./guitar-voicing-workshop.html"]');
  await link.waitFor({state:'visible',timeout:14000});
  await Promise.all([p.waitForURL('**/guitar-voicing-workshop.html'),link.press('Enter')]);
  await q(p)('voice').locator('option').nth(2).waitFor({state:'attached'});
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),viewport.width);
  return {p,clean:()=>{A.deepEqual(errors,[]);A.deepEqual(outside,[]);}};
 }catch(e){await p.close();e.message+='; room entry path: '+JSON.stringify(opt);throw e;}
}
async function place(p,pos,i,string,fret,commit=true){
 const r=q(p);await r('position').selectOption(pos);await r('voice').selectOption(String(i));
 await r('string').selectOption(String(string));await r('fret').selectOption(String(fret));
 if(commit)await r('commit').press('Enter');
}
async function set(p,pos,tab){for(const [i,[s,f]] of tab.entries())await place(p,pos,i,s,f);}
async function identify(p,label){
 const r=q(p);await r('inversion').selectOption(label);await r('commit-inversion').press('Enter');
}
async function grade(p,want){
 const r=q(p);await r('check').press('Enter');A.equal(await r('result').getAttribute('data-pass'),String(want));
}
const count=(p,k)=>p.evaluate(k=>Number(sessionStorage.getItem('qa-gvw-'+k)||0),k);
async function play(p,id){
 const start=await count(p,'start');await q(p)(id).press('Enter');
 await p.waitForFunction(n=>Number(sessionStorage.getItem('qa-gvw-start')||0)>n,start,{timeout:4200});
 return (await count(p,'start'))-start;
}
async function trial(b,opt={}){
 const {p,clean}=await boot(b,opt);
 try{
  const r=q(p),row=(pos,i)=>r('rows').locator('[data-position="'+pos+'"][data-voice="'+i+'"]');
  A.equal((await clips(p)).contexts,0);A.equal(await r('canvas').isHidden(),!!(opt.deny||opt.forced));
  if(opt.compact&&!opt.deny&&!opt.forced){
   const canvas=r('canvas');await canvas.scrollIntoViewIfNeeded();
   const front=()=>p.evaluate(async()=>{
    const {getStudy}=await import('/src/guitar-voicing-workshop-model.js');
    const {projectGuitarBoard}=await import('/src/guitar-voicing-workshop-scene.js');
    const n=document.getElementById('gvw-canvas'),rc=n.getBoundingClientRect();
    const pr=projectGuitarBoard(n.clientWidth,n.clientHeight,getStudy('guide'),{position:'low',page:0});
    const t=pr.targets.find(x=>x.kind==='cell'&&x.string===5&&x.fret===0);
    if(!t)return null;
    const x=rc.left+n.clientLeft+t.x,y=rc.top+n.clientTop+t.y;
    return {x,y,w:t.w,h:t.h,visible:document.elementFromPoint(x,y)===n};
   });
   let t=await front();if(t&&!t.visible){await p.evaluate(y=>scrollBy(0,y-innerHeight*.68),t.y);t=await front();}
   A.ok(t?.visible&&t.w>=44&&t.h>=44,JSON.stringify(t));await p.touchscreen.tap(t.x,t.y);
   A.equal((await clips(p)).touch,1);A.equal(await r('string').inputValue(),'5');A.equal(await r('fret').inputValue(),'0');
   A.notEqual(await row('low',0).getAttribute('data-string'),'5','projected preselection does not commit');
  }
  await place(p,'low',0,5,3,false);A.notEqual(await row('low',0).getAttribute('data-string'),'5');
  await r('commit').press('Enter');A.equal(await row('low',0).getAttribute('data-string'),'5');
  await set(p,'low',guideA);await set(p,'high',guideB);
  await identify(p,'first');await grade(p,false);
  await identify(p,'root');await grade(p,true);
  if(!opt.compact){
   for(const id of ['reference','play-a','play-b']){
    const i=(await clips(p)).osc.length;
    A.equal(await play(p,id),12);
    const rows=(await clips(p)).osc.slice(i),t0=rows[0].t;
    A.equal(rows.length,12);
    const hz=[48,52,55].flatMap(m=>[1,2,3,4].map(h=>h*440*2**((m-69)/12)));
    rows.forEach((n,i)=>{
     A.ok(Math.abs(n.hz-hz[i])<1e-5&&Math.abs(n.t-t0)<1e-7&&Math.abs(n.end-n.t-1.25)<1e-7,JSON.stringify({n,i,hz}));
    });
    await r('stop').press('Enter');
   }
  }
  await r('transfer').press('Enter');
  await set(p,'low',[[3,0],[3,3],[2,4]]);await set(p,'high',transferB);await identify(p,'first');await grade(p,false);
  // Correct three exact tones on paper still cannot share a virtual string.
  const overlap=await count(p,'start');
  if(!await r('play-a').isDisabled()){
   await r('play-a').press('Enter');await p.waitForTimeout(130);
  }
  A.equal(await count(p,'start'),overlap);
  await set(p,'low',transferA);await set(p,'high',[[5,10],[4,8],[1,11]]);await grade(p,false);
  await set(p,'high',transferB);await grade(p,true);
  await set(p,'high',transferC);await grade(p,true);
  if(!opt.compact){
   await play(p,'play-b');
   const stops=await count(p,'stop'),starts=await count(p,'start');
   const home=p.locator('.gvw-nav a[href="./index.html"]');
   A.equal(await r('audio').getAttribute('data-active'),'true','navigate during native playback');
   await Promise.all([p.waitForURL('**/index.html'),home.press('Enter')]);
   A.ok(await count(p,'stop')>stops,'real navigation must cancel active graph');
   await p.goBack();await r('reference').waitFor({state:'attached'});A.equal(await count(p,'start'),starts);
  }else{
   await r('return-controls').press('Enter');
   A.match(await p.evaluate(()=>document.activeElement?.id),/^gvw-/);
   A.equal((await clips(p)).contexts,0);
  }
  clean();return {compact:!!opt.compact,noCanvas:!!opt.deny,forced:!!opt.forced,trustedProjection:!!opt.compact&&!opt.deny&&!opt.forced,
   wrongOctaveRejected:true,collisionRejectedWithoutNativeSound:true,independentInversion:true,secondHighHeldoutAccepted:true,
   actualAuditionsAndQuietReturn:!opt.compact,physicalDeviceAcceptance:false};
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
