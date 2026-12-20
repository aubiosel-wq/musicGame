'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44999);
const base='http://127.0.0.1:'+port,url=base+'/orchestra-stage.html';
const q=(p,k)=>p.locator('#pcw-'+k),click=(p,k)=>q(p,k).click(),sel=(p,k,v)=>q(p,k).selectOption(String(v));
const text=(p,k,v)=>p.waitForFunction(([k,v])=>document.getElementById('pcw-'+k)?.textContent.includes(v),[k,v]);
async function write(p,k,v){if(await q(p,k).inputValue()!==String(v))await sel(p,k,v);if(await q(p,'write-'+k).isEnabled())await click(p,'write-'+k);}
async function result(p,grade,d){await click(p,'check');a.equal(await q(p,'result').getAttribute('data-pass'),String(grade));if(d)a.match(await q(p,'result').innerText(),d);}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:1});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.addInitScript(()=>{
   const proof=window.pcwProof={starts:[],contexts:[],heads:[],clockBase:null,lastFrameText:[]};
   const c=CanvasRenderingContext2D.prototype, e=c.ellipse,txt=c.fillText,trans=c.setTransform;
   c.setTransform=function(...args){
    if(this.canvas.id==='pcw-canvas')proof.lastFrameText=[];
    return trans.apply(this,args);
   };
   c.fillText=function(s,...args){if(this.canvas.id==='pcw-canvas')proof.lastFrameText.push(s);return txt.call(this,s,...args);};
   c.ellipse=function(x,y,rx,ry,...angles){
    if(this.canvas.id==='pcw-canvas'&&rx===4.5&&ry===4.6){
     const now=proof.contexts.at(-1)?.currentTime,ms=Number.isFinite(now)&&proof.clockBase!==null?(now-proof.clockBase)*1000:null;
     proof.heads.push({x,y,ms,w:this.canvas.width,h:this.canvas.height});
    }
    return e.call(this,x,y,rx,ry,...angles);
   };
   const Native=window.AudioContext||window.webkitAudioContext;
   if(!Native)return;
   class Wrapped extends Native{
    constructor(...args){super(...args);proof.contexts.push(this);}
    createBufferSource(){
     const src=super.createBufferSource(),start=src.start.bind(src);
     src.start=(...args)=>{
      start(...args);
      if(proof.clockBase===null)proof.clockBase=args[0]-2;
      proof.starts.push(['buffer',args[0],src.buffer.duration]);
     };return src;
    }
    createOscillator(){
     const osc=super.createOscillator(),start=osc.start.bind(osc);
     osc.start=(...args)=>{start(...args);proof.starts.push(['osc',args[0],osc.frequency.value]);};
     return osc;
    }
   }
   if(window.AudioContext)window.AudioContext=Wrapped;
   if(window.webkitAudioContext)window.webkitAudioContext=Wrapped;
  });
  a.equal((await p.goto(url)).status(),200);
  const level=p.locator('#orch-level');
  await level.press('End');await level.press('ArrowLeft');
  const prior=await level.inputValue();
  const priorOutput=await p.locator('#orch-level-value').innerText();
  await p.locator('#orch-mute').check();
  a.ok(!await q(p,'root').isVisible());
  await q(p,'open').tap();
  const c=q(p,'canvas');await c.waitFor({state:'visible'});
  a.equal(await p.evaluate(()=>document.activeElement.id),'pcw-transport');
  a.equal(await p.locator('.orch-skip').getAttribute('href'),'#pcw-transport');
  a.ok(await q(p,'visual-only').isChecked());
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const cold=await q(p,'draft').innerText(), b=await c.boundingBox();
  a.ok(b.width>=218&&b.height>=430);
  const tap=await p.evaluate(async({w,h})=>{
   const [{projectPercussionChangeWalk},{getStudy}]=await Promise.all([import('/src/percussion-change-walk-scene.js'),import('/src/percussion-change-walk-model.js')]);
   return projectPercussionChangeWalk(w,h,getStudy('guide')).targets.find(x=>x.value==='west');
  },{w:Math.round(b.width),h:Math.round(b.height)});
  await c.tap({position:{x:tap.x,y:tap.y}});
  a.equal(await q(p,'pad').inputValue(),'west');a.equal(await q(p,'draft').innerText(),cold);
  a.ok(!(await p.evaluate(()=>pcwProof.lastFrameText)).includes('当前已装鼓'));
  await c.press('ArrowRight');a.equal(await q(p,'pad').inputValue(),'east');
  await write(p,'pad','east');
  a.ok((await p.evaluate(()=>pcwProof.lastFrameText)).includes('当前已装鼓'));
  await write(p,'departure',17);await write(p,'cue','oboe');await result(p,true);
  await write(p,'departure',18);await result(p,false,/晚于所选提示的起点/);
  await write(p,'departure',15);await result(p,false,/仍在主动演奏/);
  await click(p,'play-draft');await text(p,'status','仅看');
  a.equal(await p.evaluate(()=>pcwProof.contexts.length),0);
  await click(p,'stop');a.match(await q(p,'proof').innerText(),/尚无/);
  await p.locator('[data-pcw-study=transfer]').click();
  await write(p,'pad','east');await write(p,'departure',9);await write(p,'cue','early');
  await result(p,false,/不属于指定的真实声部时窗/);
  await write(p,'cue','cue-copy');await result(p,false,/小字提示不能增加声音/);
  await write(p,'pad','west');await write(p,'departure',10);await write(p,'cue','flute');await result(p,true);
  await q(p,'visual-only').uncheck();
  await click(p,'play-draft');await text(p,'status','正在呈现');
  await p.waitForFunction(()=>pcwProof.heads.some(x=>x.ms>2812.5&&x.ms<2937.5),null,{timeout:8500});
  const mid=await p.evaluate(()=>pcwProof.heads.find(x=>x.ms>2812.5&&x.ms<2937.5));
  // Independently reconstructed from the fixed camera with west path z=1
  // while it crosses the signed x=-.25..-.75 interval.
  function expected({x,ms,w,h}) {
   const eye=[2.35,5.65,7.85], center=[0,.14,.49];
   const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
   const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
   const unit=v=>v.map(x=>x/Math.hypot(...v));
   const f=unit(sub(center,eye)),r=unit(cross(f,[0,1,0])),up=cross(r,f);
   const project=(x,y,z)=>{const v=sub([x,y,z],eye),d=dot(v,f);return [dot(v,r)/d,-dot(v,up)/d];};
   const bounds=[];
   for(const xx of [-2.75,2.75])for(const z of [-.75,1.75])for(const y of [0,1.52])bounds.push(project(xx,y,z));
   const xi=Math.min(...bounds.map(x=>x[0])),xa=Math.max(...bounds.map(x=>x[0]));
   const yi=Math.min(...bounds.map(x=>x[1])),ya=Math.max(...bounds.map(x=>x[1]));
   const k=Math.min((w-29)/(xa-xi),Math.max(100,h-204)/(ya-yi),930);
   const [rx,ry]=project(-(ms/250-11),.87,1);
   return [(w-k*(xi+xa))/2+k*rx,(h-97-k*(yi+ya))/2+k*ry];
  }
  const [xx,yy]=expected(mid);
  a.ok(Math.hypot(mid.x-xx,mid.y-yy)<4,JSON.stringify({mid,xx,yy}));
  await text(p,'status','实际呈现完整结束');
  a.deepEqual(await p.evaluate(()=>pcwProof.starts.map(x=>x[0])),['buffer','osc','osc','osc','buffer']);
  a.match(await q(p,'proof').innerText(),/当前换位/);
  const done=await q(p,'draft').innerText();
  await click(p,'back');
  a.equal(await p.evaluate(()=>document.activeElement.id),'pcw-open');
  a.equal(await p.locator('.orch-skip').getAttribute('href'),'#orch-console');
  a.equal(await level.inputValue(),prior);
  a.equal(await p.locator('#orch-level-value').innerText(),priorOutput);
  await click(p,'open');await c.waitFor({state:'visible'});a.equal(await q(p,'draft').innerText(),done);
  await p.locator('.orch-bar a').first().click();await p.waitForURL(base+'/');
  await p.goBack();await p.waitForURL(url);a.ok(!await q(p,'root').isVisible());
  await click(p,'open');await c.waitFor({state:'visible'});a.equal(await q(p,'draft').innerText(),cold);
  for(const mode of ['forced','noCanvas']){
   const p2=await browser.newPage({viewport:{width:320,height:568},reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none'});
   await p2.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   if(mode==='noCanvas')await p2.addInitScript(()=>{
    const orig=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='pcw-canvas'?null:orig.apply(this,args);};
   });
   await p2.goto(url);await click(p2,'open');await q(p2,'fallback').waitFor({state:'visible'});
   a.ok(!await q(p2,'canvas').isVisible());a.equal(await p2.evaluate(()=>matchMedia('(forced-colors:active)').matches),mode==='forced');
   await write(p2,'pad','east');await write(p2,'departure',16);await write(p2,'cue','cello');await result(p2,true);
   await p2.close();
  }
  a.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,width:320,nativeOscillators:3,nativePercussion:2,actualWalkDrawing:{at:mid.ms,x:mid.x,y:mid.y},quietNoContext:true,sameEntryCanMissCue:true,legacyDraftAndTrueBack:true,hardware:false}));
 }finally{if(browser)await browser.close();srv.kill();}
})().catch(err=>{console.error(err);process.exitCode=1;});
