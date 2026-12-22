// Selected lesson walkthrough using native audio clocks and real activation.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),
 {once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5977),
 origin='http://127.0.0.1:'+port,root=process.env.QA_TREE||resolve(__dirname,'..');
const staticDir=process.env.QA_STATIC_DIR;
const q=p=>k=>p.locator('#gsa-'+k);
const guide=[[5,3,6],[4,2,4],[4,3,6],[3,0,8]],transfer=[[5,10,5],[4,8,3],[4,7,5],[3,7,9]];
async function put(p,i,entry){
 const r=q(p);await r('note').selectOption(String(i));
 await r('string').selectOption(String(entry[0]));await r('fret').selectOption(String(entry[1]));
 await r('commit-position').press('Enter');
 await r('release').selectOption(String(entry[2]));await r('commit-release').press('Enter');
}
async function trial(b,opt={}){
 const viewport=opt.compact?{width:320,height:568}:{width:1440,height:900};
 const p=await b.newPage({viewport,reducedMotion:'reduce',forcedColors:opt.forced?'active':'none',hasTouch:!!opt.compact});
 p.setDefaultTimeout(9000);
 const errors=[],off=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(off.push(r.request().url()),r.abort()));
  await p.addInitScript(deny=>{
   if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
   const q=window.__gsaQA={ctx:0,osc:[],touch:0};
   const C=window.AudioContext||window.webkitAudioContext;
   document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='gsa-canvas')q.touch++;},true);
   const bump=k=>sessionStorage.setItem('gsa-fixture-'+k,String(1+Number(sessionStorage.getItem('gsa-fixture-'+k)||0)));
   if(!C)return;
   class Probe extends C{
    constructor(...a){super(...a);q.ctx++;}
    createOscillator(){
     const n=super.createOscillator(),start=n.start.bind(n),stop=n.stop.bind(n),
      freq=n.frequency.setValueAtTime.bind(n.frequency);let f,row;
     n.frequency.setValueAtTime=(v,t)=>{f=v;return freq(v,t);};
     n.start=(t,...a)=>{row={t,hz:f??n.frequency.value,end:null};q.osc.push(row);bump('starts');return start(t,...a);};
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
  const a=p.locator('a[href="./guitar-sustain-atelier.html"]');await a.waitFor({state:'visible',timeout:14000});
  await Promise.all([p.waitForURL('**/guitar-sustain-atelier.html'),a.press('Enter')]);
  const r=q(p);await r('note').locator('option').nth(3).waitFor({state:'attached'});
  const row=i=>r('rows').locator('[data-note="'+i+'"]');
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),viewport.width);
  A.equal(await p.evaluate(()=>window.__gsaQA.ctx),0);A.equal(await r('canvas').isHidden(),!!(opt.deny||opt.forced));
  if(opt.compact&&!opt.deny&&!opt.forced){
   const canvas=r('canvas');await canvas.scrollIntoViewIfNeeded();
   const point=()=>p.evaluate(async()=>{
    const {getStudy}=await import('/src/guitar-sustain-atelier-model.js');
    const {projectGuitarSustain}=await import('/src/guitar-sustain-atelier-scene.js');
    const n=document.getElementById('gsa-canvas'),rect=n.getBoundingClientRect();
    const t=projectGuitarSustain(n.clientWidth,n.clientHeight,getStudy('guide'),{tool:'position'}).targets.find(t=>t.kind==='string'&&t.value===5);
    const x=rect.left+n.clientLeft+t.x,y=rect.top+n.clientTop+t.y;
    return {x,y,w:t.w,h:t.h,hit:document.elementFromPoint(x,y)===n};
   });
   let t=await point();if(!t.hit){await p.evaluate(y=>scrollBy(0,y-innerHeight*.65),t.y);t=await point();}
   A.ok(t.hit&&t.w>=44&&t.h>=44,JSON.stringify(t));await p.touchscreen.tap(t.x,t.y);
   A.equal(await p.evaluate(()=>window.__gsaQA.touch),1);
   A.equal(await r('string').inputValue(),'5');
   A.notEqual(await row(0).getAttribute('data-string'),'5','projected choice is not an automatic write');
  }
  const grade=async wants=>{
   await r('check').press('Enter');for(const [k,v] of Object.entries(wants))A.equal(await r('result').getAttribute('data-'+k),String(v),k);
  };
  const count=k=>p.evaluate(k=>Number(sessionStorage.getItem('gsa-fixture-'+k)||0),k);
  const play=async name=>{
   const before=await p.evaluate(()=>window.__gsaQA.osc.length);
   await r(name).press('Enter');
   await p.waitForFunction(n=>window.__gsaQA.osc.length>n,before,{timeout:4200});
   return p.evaluate(n=>window.__gsaQA.osc.slice(n),before);
  };
  const expectedGraph=(rows,parts,tick)=>{
   const t0=Math.min(...rows.map(v=>v.t));
   for(const [m,st,en] of parts){
    const want=440*2**((m-69)/12);
    const found=rows.some(x=>Math.abs(x.hz-want)<1e-4&&Math.abs(x.t-t0-st*tick)<1e-7&&Math.abs(x.end-t0-en*tick)<1e-7);
    A.ok(found,JSON.stringify({parts,m,st,en,rows}));
   }
  };
  await r('note').selectOption('0');await r('string').selectOption('5');await r('fret').selectOption('3');
  A.notEqual(await row(0).getAttribute('data-string'),'5','uncommitted selection is not writing');
  await put(p,0,[5,3,4]);for(let i=1;i<4;i++)await put(p,i,guide[i]);
  await grade({pass:false,pitch:true,intent:false,actual:false});
  await put(p,0,guide[0]);await grade({pass:true,pitch:true,intent:true,actual:true});
  if(!opt.compact){
   const ref=await play('reference');expectedGraph(ref,[[48,0,6],[52,2,4],[53,4,6],[55,6,8]],.25);await r('stop').press('Enter');
   const user=await play('play-draft');expectedGraph(user,[[48,0,6],[52,2,4],[53,4,6],[55,6,8]],.25);await r('stop').press('Enter');
  }
  await r('transfer').press('Enter');
  for(let i=0;i<4;i++)await put(p,i,i===1?[5,13,3]:transfer[i]);
  await grade({pass:false,pitch:true,intent:true,actual:false,position:true});
  await r('trace').press('Enter');
  A.equal(await row(0).getAttribute('data-release'),'5');
  A.equal(await row(0).getAttribute('data-actual-end'),'1');
  A.equal(await row(0).getAttribute('data-clipped'),'true');
  if(!opt.compact){
   const foil=await play('play-draft');expectedGraph(foil,[[55,0,1],[58,1,3],[57,3,5],[62,5,9]],.23);
   await r('stop').press('Enter');
  }
  await put(p,1,[4,8,4]);await grade({pass:false,pitch:true,intent:false,actual:true});
  await put(p,1,transfer[1]);await grade({pass:true,pitch:true,intent:true,actual:true});
  if(!opt.compact){
   const user=await play('play-draft');expectedGraph(user,[[55,0,5],[58,1,3],[57,3,5],[62,5,9]],.23);
   const starts=await count('starts'),stops=await count('stops');
   const home=p.locator('header a[href="./index.html"], header a[href="/"]').first();
   await Promise.all([p.waitForURL(u=>['/','/index.html'].includes(u.pathname)),home.press('Enter')]);
   A.ok(await count('stops')>stops);await p.goBack();await r('reference').waitFor({state:'attached'});
   A.equal(await count('starts'),starts);
  }else{
   A.equal(await p.evaluate(()=>window.__gsaQA.ctx),0);
  }
  A.deepEqual(errors,[]);A.deepEqual(off,[]);
  return {compact:!!opt.compact,noCanvas:!!opt.deny,forced:!!opt.forced,trustedProjection:!!opt.compact&&!opt.deny&&!opt.forced,nativeAudio:!opt.compact,
   intendedAndPhysicalReleaseIndependent:true,exactAdjacentSameStringAccepted:true,samePitchTruncationRejected:true,hardware:false};
 }finally{await p.close();}
}
(async()=>{
 const s=staticDir
  ?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1','--directory',resolve(staticDir)],{cwd:root,stdio:['ignore','pipe','inherit']})
  :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});
 let b;
 try{
  await Promise.race([once(s.stdout,'data'),once(s,'exit').then(()=>{throw Error('Local QA server exited');})]);
  b=await P[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  const cases=[{}, {compact:true},{compact:true,deny:true},...(engine==='chromium'?[{compact:true,forced:true}]:[])],results=[];
  for(const v of cases)results.push(await trial(b,v));
  console.log(JSON.stringify({engine,version:b.version(),serve:staticDir?"static":"source",results}));
 }finally{await b?.close();s.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
