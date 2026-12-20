'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49201);
const base='http://127.0.0.1:'+port,url=base+'/agbadza-response-court.html';
const q=(p,id)=>p.locator('#agc-'+id),click=(p,id)=>q(p,id).click(),sel=(p,id,v)=>q(p,id).selectOption(String(v));
async function entry(p,cycle,claim,hits){
 await sel(p,'cycle',cycle);await sel(p,'window',claim);
 if(await q(p,'write-window').isEnabled())await click(p,'write-window');
 for(const [phase,tone] of hits){
  await sel(p,'phase',phase);await sel(p,'stroke',tone);
  if(await q(p,'write').isEnabled())await click(p,'write');
 }
}
async function grade(p,pass){
 await click(p,'check');a.equal(await q(p,'result').getAttribute('data-pass'),String(pass));
}
async function observed(p,needle){return p.waitForFunction(s=>document.querySelector('#agc-status')?.textContent.includes(s),needle);}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=120)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:2});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.addInitScript(()=>{
   const Native=window.AudioContext||window.webkitAudioContext;window.agcNative={contexts:0,notes:[]};
   if(!Native)return;
   class Wrapped extends Native{
    constructor(...args){super(...args);agcNative.contexts++;}
    createOscillator(){
     const osc=super.createOscillator(),start=osc.start.bind(osc),n=osc.frequency.setValueAtTime.bind(osc.frequency);
     let f;osc.frequency.setValueAtTime=(hz,t)=>{f=hz;return n(hz,t);};
     osc.start=t=>{start(t);agcNative.notes.push([t,f]);};return osc;
    }
   }
   if(window.AudioContext)window.AudioContext=Wrapped;
   if(window.webkitAudioContext)window.webkitAudioContext=Wrapped;
  });
  a.equal((await p.goto(url)).status(),200);
  const c=q(p,'canvas');await c.waitFor({state:'visible'});
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  a.equal(await q(p,'transcript').textContent(),'');a.ok(await q(p,'transcript').isHidden());
  const prior=await q(p,'draft').innerText();
  const target=await c.evaluate(async el=>{
   const {getStudy}=await import('/src/agbadza-response-model.js');
   const {projectAgbadzaResponseCourt}=await import('/src/agbadza-response-court-scene.js');
   const b=projectAgbadzaResponseCourt(el.clientWidth,el.clientHeight,getStudy('guide'),{viewpoint:'court',cycle:0,phase:0});
   const t=b.targets.find(z=>z.value===4);
   return {x:t.x+t.w/2+el.clientLeft,y:t.y+t.h/2+el.clientTop,w:t.w,h:t.h,d:el.width/el.clientWidth};
  });
  a.ok(Math.min(target.w,target.h)>=44);a.equal(target.d,2);
  await c.tap({position:{x:target.x,y:target.y}});a.equal(await q(p,'phase').inputValue(),'4');
  await c.press('ArrowRight');a.equal(await q(p,'phase').inputValue(),'5');
  a.equal(await q(p,'draft').innerText(),prior);
  const image=await c.evaluate(el=>el.toDataURL());
  await sel(p,'scope','lead');await click(p,'play');
  await p.waitForFunction(()=>agcNative.notes.length===4);
  a.equal(await c.evaluate(el=>el.toDataURL()),image);
  a.equal(await q(p,'transcript').textContent(),'');
  await click(p,'stop');a.match(await q(p,'proof').innerText(),/尚无完整领鼓/);
  await click(p,'play');await observed(p,'实际播放完整结束');
  a.match(await q(p,'proof').innerText(),/本题完整播过/);
  await click(p,'show-transcript');a.match(await q(p,'transcript').innerText(),/比第一个高.*(\n|\s).*比第一个低/s);
  a.match(await q(p,'proof').innerText(),/本题含辅助/);
  await entry(p,0,'early',[[4,'open'],[7,'rim']]);await entry(p,1,'late',[[8,'rim'],[11,'open']]);await grade(p,true);
  await sel(p,'cycle',0);await sel(p,'window','late');await click(p,'write-window');await grade(p,false);
  a.equal(await q(p,'result').locator('[data-check=cue]').getAttribute('data-ok'),'false');
  await p.locator('[data-agc-study=transfer]').click();
  a.ok(await q(p,'transcript').isHidden());a.equal(await q(p,'transcript').textContent(),'');
  await entry(p,0,'late',[[9,'rim'],[11,'open']]);await entry(p,1,'early',[[5,'open'],[6,'rim']]);await grade(p,true);
  await sel(p,'cycle',1);await sel(p,'phase',6);await click(p,'clear');
  await entry(p,1,'early',[[4,'rim']]);await grade(p,false);
  a.equal(await q(p,'result').locator('[data-check=stepClear]').getAttribute('data-ok'),'false');
  a.deepEqual(errors,[]);
  for(const kind of ['forced','noCanvas']){
   const h=await b.newPage({viewport:{width:320,height:568},forcedColors:kind==='forced'?'active':'none',reducedMotion:'reduce'});
   if(kind==='noCanvas')await h.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='agc-canvas'?null:get.apply(this,args);};});
   await h.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   await h.goto(url);await q(h,'fallback').waitFor({state:'visible'});a.ok(await q(h,'canvas').isHidden());
   await entry(h,0,'early',[[4,'open'],[5,'rim']]);await entry(h,1,'late',[[10,'rim'],[11,'open']]);await grade(h,true);
   a.equal(await q(h,'transcript').textContent(),'');await h.close();
  }
  console.log(JSON.stringify({engine,width:320,projectedTouch:true,fixedBlindRaster:true,nativeLeadComplete:true,explicitTextAssistance:true,multipleAnswers:true,transfer:true,forcedAndNoCanvas:true,physical:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
