'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49237),base='http://127.0.0.1:'+port;
const url=base+'/trumpet-lip-slur-atelier.html', q=(p,k)=>p.locator('#tmb-'+k);
const click=(p,k)=>q(p,k).click(),sel=(p,k,v)=>q(p,k).selectOption(String(v));
async function write(p,mute,r,i,cue,keyboard=false){
 const go=k=>keyboard?q(p,k).press('Enter'):click(p,k);
 for(const [k,button,v] of [['mute','write-mute',mute],['remove-tick','write-remove',r],['insert-tick','write-insert',i],['cue','write-cue',cue]]){
  await sel(p,k,v);if(await q(p,button).isEnabled())await go(button);
 }
}
async function check(p,passed,keyboard=false){
 if(keyboard)await q(p,'check').press('Enter');else await click(p,'check');
 a.equal(await q(p,'result').getAttribute('data-pass'),String(passed));return q(p,'result').innerText();
}
async function wire(p){
 await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 await p.addInitScript(()=>{
  const A=window.AudioContext||window.webkitAudioContext;
  window.tmbNative={contexts:0,starts:[],waves:[]};if(!A)return;
  class Wrapped extends A{
   constructor(...v){super(...v);tmbNative.contexts++;}
   createPeriodicWave(real,imag,opts){
    tmbNative.waves.push({real:[...real],imag:[...imag],normalize:opts?.disableNormalization});
    return super.createPeriodicWave(real,imag,opts);
   }
   createOscillator(){
    const x=super.createOscillator(),start=x.start.bind(x),set=x.frequency.setValueAtTime.bind(x.frequency);
    let frequency;
    x.frequency.setValueAtTime=(hz,time)=>{frequency=hz;return set(hz,time);};
    x.start=t=>{start(t);tmbNative.starts.push([t,x.type,frequency]);};
    return x;
   }
  }
  if(window.AudioContext)window.AudioContext=Wrapped;
  if(window.webkitAudioContext)window.webkitAudioContext=Wrapped;
 });
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let j=0;;j++){if((await fetch(base).catch(()=>null))?.ok)break;if(j>=125)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:2});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));await wire(p);
  a.equal((await p.goto(url)).status(),200);
  a.ok(await q(p,'root').isHidden());
  a.ok(await p.locator('#btb-root').isHidden());
  await p.locator('#tls-valve').selectOption('open');await p.locator('#tls-partial').selectOption('2');
  await p.locator('#tls-write').click();const original=await p.locator('#tls-draft').innerText();
  await p.locator('#btb-open').click();await p.locator('#btb-root').waitFor({state:'visible'});
  await p.locator('#btb-quiet').press('Enter');
  await p.locator('#btb-back').press('Enter');
  a.equal(await p.evaluate(()=>document.activeElement.id),'btb-open');
  await click(p,'open');await q(p,'root').waitFor({state:'visible'});
  a.equal(await p.evaluate(()=>document.activeElement.id),'tmb-title');
  a.equal(await p.locator('.tls-skip').getAttribute('href'),'#tmb-transport');
  a.ok(await p.locator('#btb-root').isHidden());a.equal(await p.evaluate(()=>tmbNative.contexts),0);
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  a.match(await q(p,'score').innerText(),/谱台 B/);
  const c=q(p,'canvas');await c.waitFor({state:'visible'});
  const tool=await c.evaluate(async el=>{
   const {getStudy,emptyDraft,auditionPlan}=await import('/src/trumpet-mute-prep-model.js');
   const {projectTrumpetMuteBench}=await import('/src/trumpet-mute-bench-scene.js');
   const b=projectTrumpetMuteBench(el.clientWidth,el.clientHeight,getStudy('guide'),
    {viewpoint:'bench',selectedMute:null,plan:auditionPlan('guide',emptyDraft('guide'),'mix')});
   const t=b.targets.find(x=>x.kind==='mute'&&x.value==='cup');
   return {x:t.x+t.w/2+el.clientLeft,y:t.y+t.h/2+el.clientTop,w:t.w,h:t.h};
  });
  a.ok(Math.min(tool.w,tool.h)>=44);
  const plain=await q(p,'draft').innerText();await c.tap({position:{x:tool.x,y:tool.y}});
  a.equal(await q(p,'mute').inputValue(),'cup');
  a.equal(await q(p,'draft').innerText(),plain);
  a.equal(await p.evaluate(()=>tmbNative.contexts),0);
  await c.press('ArrowRight');
  a.equal(await p.locator('[data-tmb-view=side]').getAttribute('aria-pressed'),'true');
  await write(p,'cup',7,9,'desk-b');await check(p,true);
  await sel(p,'scope','mix');
  await click(p,'play');await p.waitForFunction(()=>tmbNative.starts.length===4);
  const sounds=await p.evaluate(()=>tmbNative.starts);
  a.deepEqual(sounds.map(v=>v[1]),['custom','sine','sine','custom']);
  a.ok(Math.abs((sounds[3][0]-sounds[0][0])*1000-2420)<.01);a.equal(sounds[0][2],sounds[3][2]);
  await click(p,'stop');a.match(await q(p,'proof').innerText(),/暂无/);
  await write(p,'cup',8,10,'desk-b');
  a.match(await check(p,false),/实际音色符合原谱/);a.match(await q(p,'result').innerText(),/尚未准备好/);
  await write(p,'cup',8,11,'desk-b');
  a.match(await check(p,false),/音色不符合原谱/);a.match(await q(p,'draft').innerText(),/没有完整执行/);
  await write(p,'cup',5,7,'desk-a');
  a.match(await check(p,false),/提示来源不符/);
  await p.locator('[data-tmb-study=transfer]').click();
  a.match(await q(p,'score').innerText(),/写音 A4/);
  await write(p,'straight',4,6,'desk-a');await check(p,true);
  await sel(p,'scope','sample-quiet-open');await click(p,'play');
  await p.waitForFunction(()=>tmbNative.starts.length===5);
  await p.waitForFunction(()=>document.getElementById('tmb-proof')?.textContent.includes('开口减低音量'));
  await click(p,'back');
  a.equal(await p.locator('#tls-draft').innerText(),original);
  a.ok(await q(p,'root').isHidden());
  a.ok(await p.evaluate(()=>{const n=document.activeElement,r=n.getBoundingClientRect();return n.id==='tmb-open'&&r.top<innerHeight&&r.bottom>0;}));
  await p.locator('#btb-open').press('Enter');
  await p.locator('#btb-root').waitFor({state:'visible'});
  a.equal(await p.locator('#btb-quiet').getAttribute('aria-pressed'),'false');
  a.equal(await p.evaluate(()=>tmbNative.starts.length),5);await p.locator('#btb-back').press('Enter');
  await q(p,'open').press('Enter');await q(p,'root').waitFor({state:'visible'});
  a.equal(await q(p,'mute').inputValue(),'');a.match(await q(p,'proof').innerText(),/暂无/);
  a.ok(await q(p,'result').isHidden());a.deepEqual(errors,[]);
  for(const mode of ['forced','noCanvas']){
   const h=await b.newPage({viewport:{width:320,height:568},forcedColors:mode==='forced'?'active':'none',reducedMotion:'reduce'});
   await wire(h);
   if(mode==='noCanvas')await h.addInitScript(()=>{const f=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...v){return this.id==='tmb-canvas'?null:f.apply(this,v);};});
   await h.goto(url);await q(h,'open').press('Enter');await q(h,'fallback').waitFor({state:'visible'});
   await q(h,'visual-only').press('Enter');a.ok(await q(h,'play').isDisabled());
   await write(h,'cup',5,8,'desk-b',true);await check(h,true,true);
   a.equal(await h.evaluate(()=>tmbNative.contexts),0);
   await q(h,'back').press('Enter');a.ok(await q(h,'root').isHidden());await h.close();
  }
  console.log(JSON.stringify({engine,version:b.version(),physical:false,projectedTouch:true,writtenCue:true,fixedNativeEntry:true,
   actualOscillators:true,coldExclusiveAnnex:true,forcedNoCanvas:true,keyboard:true}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
