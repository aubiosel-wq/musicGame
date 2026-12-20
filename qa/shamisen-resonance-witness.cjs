'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49260),base='http://127.0.0.1:'+port;
const url=base+'/shamisen-resonance-witness.html', q=(p,k)=>p.locator('#srw-'+k);
const click=(p,k)=>q(p,k).click(),select=(p,k,v)=>q(p,k).selectOption(v);
async function write(p,pitch,early,late,window,key=false){
 for(const [k,v] of [['pitch',pitch],['early-card',early],['late-card',late],['window',window]])await select(p,k,v);
 if(key)await q(p,'write').press('Enter');else await click(p,'write');
}
async function init(b,opts,mode){
 const p=await b.newPage(opts);
 await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 await p.addInitScript(mode=>{
  const A=window.AudioContext||window.webkitAudioContext;
  window.srwNative={contexts:0,starts:[]};
  if(A){
   class Traced extends A{
    constructor(...v){super(...v);srwNative.contexts++;}
    createOscillator(){
     const o=super.createOscillator(),original=o.start.bind(o);
     o.start=t=>{original(t);srwNative.starts.push(t);};return o;
    }
   }
   if(window.AudioContext)window.AudioContext=Traced;
   if(window.webkitAudioContext)window.webkitAudioContext=Traced;
  }
  if(mode==='noCanvas'){
   const f=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='srw-canvas'?null:f.apply(this,args);};
  }
 },mode??'');
 await p.goto(url);return p;
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=150)throw Error('No local server');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await init(b,{viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:2});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const c=q(p,'canvas');await c.waitFor({state:'visible'});
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  a.ok(await q(p,'inspection').isHidden());
  const target=await c.evaluate(async n=>{
   const {getStudy,emptyDraft}=await import('/src/shamisen-witness-model.js');
   const {projectShamisenWitness}=await import('/src/shamisen-resonance-witness-scene.js');
   const s=projectShamisenWitness(n.clientWidth,n.clientHeight,getStudy('guide'),{viewpoint:'bench',draft:emptyDraft('guide')});
   const r=s.targets.find(v=>v.kind==='window'&&v.value==='late');
   return {x:r.x+r.w/2+n.clientLeft,y:r.y+r.h/2+n.clientTop,w:r.w,h:r.h};
  });
  a.ok(Math.min(target.w,target.h)>=44);
  const draft=await q(p,'draft').innerText();await c.tap({position:{x:target.x,y:target.y}});
  a.equal(await q(p,'window').inputValue(),'late');a.equal(await q(p,'draft').innerText(),draft);
  a.equal(await p.evaluate(()=>srwNative.contexts),0);
  await write(p,'f3','C','B','late');await click(p,'check');
  a.match(await q(p,'result').innerText(),/三张样本各合听完整/);
  a.equal(await q(p,'result').getAttribute('data-pass'),null);
  const pixel=()=>c.evaluate(n=>n.toDataURL());
  const baseline=await pixel();
  await select(p,'reference-pitch','e3');await click(p,'play-reference');
  await p.waitForFunction(()=>srwNative.starts.length===1);await click(p,'stop');
  a.match(await q(p,'proof').innerText(),/0\/3/);
  await select(p,'scope','color');await click(p,'play');
  await p.waitForFunction(()=>srwNative.starts.length===3);await click(p,'stop');
  a.match(await q(p,'proof').innerText(),/0\/3/);
  await select(p,'scope','mix');
  for(const [i,card] of ['A','B','C'].entries()){
   await select(p,'card',card);
   a.equal(await pixel(),baseline);await click(p,'play');
   await p.waitForFunction(n=>document.getElementById('srw-proof')?.textContent.includes(n+'/3'),i+1);
   a.equal(await pixel(),baseline);
  }
  await click(p,'check');a.equal(await q(p,'result').getAttribute('data-pass'),'true');
  await write(p,'f3','C','B','whole');await click(p,'check');
  a.equal(await q(p,'result').getAttribute('data-pass'),'false');
  a.match(await q(p,'result').innerText(),/整段响度/);
  await click(p,'inspect');a.match(await q(p,'inspection').innerText(),/文字辅助/);
  await click(p,'reset');a.ok(await q(p,'inspection').isHidden());
  a.match(await q(p,'proof').innerText(),/曾主动查看/);
  await p.locator('[data-srw-study=transfer]').press('Enter');
  a.doesNotMatch(await q(p,'proof').innerText(),/曾主动查看/);
  a.deepEqual(errors,[]);
  for(const type of ['forced','noCanvas']){
   const h=await init(b,{viewport:{width:320,height:568},forcedColors:type==='forced'?'active':'none',reducedMotion:'reduce'},type);
   await q(h,'fallback').waitFor({state:'visible'});
   await h.locator('[data-srw-study=transfer]').press('Enter');
   await q(h,'inspect').press('Enter');await write(h,'a3','A','C','late',true);await q(h,'check').press('Enter');
   a.equal(await q(h,'result').getAttribute('data-pass'),'true');
   a.match(await q(h,'result').innerText(),/文字证据辅助/);
   a.equal(await h.evaluate(()=>srwNative.contexts),0);
   await h.close();
  }
  console.log(JSON.stringify({engine,version:b.version(),projectedTrustedTouch:true,receiptAlwaysScoped:true,
   blindNoAnswerRaster:true,alternateCases:true,assistMonotone:true,forcedNoCanvas:true,physical:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
