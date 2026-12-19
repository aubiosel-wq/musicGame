'use strict';
const A=require('node:assert/strict'),pw=require('playwright');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||7041);
const origin='http://127.0.0.1:'+port;
const normal={width:320,height:568};
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<130;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;
   if(i===129)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const errors=[],foreign=[];
  async function fresh(option){
   const p=await b.newPage({viewport:normal,hasTouch:true,reducedMotion:'reduce',
    ...(option==='forced'?{forcedColors:'active'}:{})});
   p.on('pageerror',err=>errors.push(err.message));
   await p.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();foreign.push(r.request().url());return r.abort();});
   await p.addInitScript(option=>{
    const q=window.__deskProbe={notes:[],drops:0,starts:0,shots:'',touches:0};
    const original=HTMLCanvasElement.prototype.getContext;
    if(option==='denied')HTMLCanvasElement.prototype.getContext=function(...v){
     return this.id==='sma-score-canvas'?null:original.apply(this,v);
    };
    document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='sma-score-canvas')q.touches++;},true);
    const Osc=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(...v){q.starts++;return Osc.apply(this,v);};
    const C=CanvasRenderingContext2D.prototype;
    function wrap(k,observe){const current=C[k];C[k]=function(...args){
     if(this.canvas.id==='sma-score-canvas')observe(q,this,args);
     return current.apply(this,args);
    };}
    wrap('fillRect',(t,_,a)=>{if(a[0]===0&&a[1]===0&&a[2]>150){t.notes=[];t.drops++;}});
    wrap('beginPath',t=>t.path=[]);
    wrap('moveTo',(t,_,a)=>{t.path?.push(a);});
    wrap('lineTo',(t,_,a)=>{t.path?.push(a);});
    wrap('stroke',(t,c)=>{if(['#ffd4a1','#afe4df'].includes(c.strokeStyle)&&t.path?.length===2&&
     t.path[0][1]===t.path[1][1])t.notes.push(t.path.map(x=>x.slice()));});
   },option);
   await p.goto(origin+'/screen-motif-atelier.html');
   await p.waitForFunction(()=>document.getElementById('sma-score-text').querySelectorAll('li').length===4);
   return p;
  }
  const f=(p,k)=>p.locator('#sma-'+k), station=(p,i)=>p.locator('#sma-note-stations [data-note-slot="'+i+'"]');
  const rows=p=>f(p,'score-text').locator('li').allTextContents();
  const spans=p=>p.evaluate(()=>__deskProbe.notes);
  const edit=async(p,field,value)=>{
   if(await f(p,'field').inputValue()!==field)await f(p,'field').selectOption(field);
   await f(p,'value').selectOption(String(value));A.ok(!(await f(p,'commit').isDisabled()));
   await f(p,'commit').press('Enter');
  };
  const p=await fresh('normal'), c=f(p,'score-canvas');
  A.ok(await c.isVisible());A.ok(await f(p,'score-key').isVisible());
  A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
  A.deepEqual(await spans(p),[]);
  const pos=await p.evaluate(async()=>{
   const {projectScreenMotifScore}=await import('/src/screen-motif-scene.js');
   const {getStudy,emptyDraft}=await import('/src/screen-motif-model.js');
   const {screenMotifScoreDesk}=await import('/src/screen-motif-score-desk.js');
   const r=document.querySelector('#sma-score-canvas').getBoundingClientRect(),study=getStudy('guide');
   const track=screenMotifScoreDesk('guide',emptyDraft('guide'),'a');
   const s=projectScreenMotifScore(Math.round(r.width),Math.round(r.height),study.scenes[0],{track});
   return {targets:s.targets, width:s.w,height:s.h,axis:[s.x0,s.x1]};
  });
  A.equal(pos.targets.length,4);
  for(const t of pos.targets)A.ok(t.w>=44&&t.h>=44&&t.left>=0&&t.right<=pos.width&&t.top>=0&&t.bottom<=pos.height);
  const target=pos.targets[2];
  await c.tap({position:{x:target.x,y:target.y}});
  A.equal(await f(p,'field').inputValue(),'n2');A.equal(await station(p,2).getAttribute('aria-pressed'),'true');
  A.equal(await p.evaluate(()=>__deskProbe.touches),1);
  A.ok(await f(p,'commit').isDisabled());A.ok((await rows(p)).every(s=>s.includes('未写入音高')));
  await edit(p,'n2',68);
  A.match((await rows(p))[2],/A♭4.*未放置/);
  A.deepEqual(await spans(p),[]);
  const aRows=await rows(p);
  await c.focus();await p.keyboard.press('ArrowRight');A.equal(await f(p,'field').inputValue(),'n3');
  A.deepEqual(await rows(p),aRows);
  await edit(p,'start',1);
  const one=await spans(p);A.equal(one.length,1);A.match((await rows(p))[2],/本镜第 5 格起，时长 1 格/);
  const x=t=>pos.axis[0]+(pos.axis[1]-pos.axis[0])*t/16;
  A.ok(Math.abs(one[0][0][0]-x(5))<.01&&Math.abs(one[0][1][0]-x(6))<.01);
  await edit(p,'start',3);
  const moved=await spans(p);A.equal(moved.length,1);A.match((await rows(p))[2],/本镜第 7 格起，时长 1 格/);
  A.ok(Math.abs(moved[0][0][0]-x(7))<.01&&Math.abs(moved[0][1][0]-x(8))<.01);
  A.equal(moved[0][0][1],one[0][0][1]);
  A.equal(await p.evaluate(()=>__deskProbe.starts),0);
  A.ok(await f(p,'check').isDisabled());A.ok(await f(p,'export-midi').isDisabled());
  await f(p,'shot').selectOption('b');A.deepEqual(await spans(p),[]);A.ok(!(await rows(p)).some(s=>s.includes('A♭4')));
  await station(p,0).press('Enter');await edit(p,'n0',84);
  A.ok((await rows(p))[0].includes('C6'));
  await f(p,'shot').selectOption('a');
  A.match((await rows(p))[2],/A♭4.*本镜第 7 格起，时长 1 格/);A.equal((await spans(p)).length,1);
  await p.locator('[data-study="transfer"]').press('Enter');
  A.deepEqual(await spans(p),[]);
  A.ok((await rows(p)).every(s=>s.includes('未写入音高')));
  await edit(p,'start',4);await station(p,3).press('Enter');await edit(p,'n3',60);
  A.match((await rows(p))[3],/C4.*本镜第 12 格起，时长 2 格/);
  A.equal((await spans(p)).length,1,'do not snap an early written note to the public action');
  A.ok(await f(p,'result').isHidden());

  for(const mode of ['denied','forced']){
   const q=await fresh(mode);A.ok(await f(q,'score-canvas').isHidden());A.ok(await f(q,'score-fallback').isVisible());
   A.ok(await f(q,'score-key').isHidden());
   if(mode==='denied')A.ok(await f(q,'canvas').isVisible());
   const heights=await q.locator('#sma-note-stations button').evaluateAll(es=>es.map(x=>x.getBoundingClientRect().height));
   A.ok(heights.length===4&&heights.every(h=>h>=44));A.ok(await q.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   await station(q,2).press('Enter');A.equal(await f(q,'field').inputValue(),'n2');
   A.equal(await station(q,2).getAttribute('aria-pressed'),'true');
   await edit(q,'n2',68);A.match((await rows(q))[2],/A♭4.*未放置/);
   await edit(q,'start',1);A.match((await rows(q))[2],/本镜第 5 格起，时长 1 格/);
   A.equal(await q.evaluate(()=>__deskProbe.starts),0);
   A.ok(await f(q,'check').isDisabled());
  }
  A.deepEqual(errors,[]);A.deepEqual(foreign,[]);
  console.log(JSON.stringify({engine,version:b.version(),coldFour44pxSlots:true,actualCanvasTouch:true,nativeKeyboard:true,
   sparseDraftNoFakeInterval:true,exactWrittenRatios:true,caseIsolation:true,noGradeOrAudioOnSelect:true,deniedScoreOnly:true,forcedColors:true,physicalVerified:false,
   rasterStrokeStart:one,rasterStrokeMoved:moved}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
