'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49217),base='http://127.0.0.1:'+port;
const url=base+'/trumpet-lip-slur-atelier.html';
const q=(page,id)=>page.locator('#tls-'+id);
const opt=(page,id,v)=>q(page,id).selectOption(String(v));
const click=(page,id)=>q(page,id).click();
async function save(p,i,v,n,join=i?'step':null,keyboard=false){
 const go=button=>keyboard?q(p,button).press('Enter'):click(p,button);
 await opt(p,'slot',i);await opt(p,'valve',v);await opt(p,'partial',n);
 if(await q(p,'write').isEnabled())await go('write');
 if(join){await opt(p,'join',join);if(await q(p,'write-join').isEnabled())await go('write-join');}
}
async function check(p,want,keyboard=false){
 if(keyboard)await q(p,'check').press('Enter');else await click(p,'check');
 a.equal(await q(p,'result').getAttribute('data-pass'),String(want));return q(p,'result').innerText();
}
async function finished(p,word){
 await p.waitForFunction(word=>document.getElementById('tls-proof')?.textContent.includes(word),word);
}
async function guard(p){
 await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 return p;
}
async function count(p,want){await p.waitForFunction(n=>tlsNative.starts.length===n,want);}
async function wire(p){
 await p.addInitScript(()=>{
  const Native=window.AudioContext||window.webkitAudioContext;
  window.tlsNative={contexts:0,starts:[],ramps:0};
  if(!Native)return;
  class Registered extends Native{
   constructor(...v){super(...v);tlsNative.contexts++;}
   createOscillator(){
    const o=super.createOscillator(),start=o.start.bind(o),ramp=o.frequency.exponentialRampToValueAtTime.bind(o.frequency);
    o.start=t=>{start(t);tlsNative.starts.push(t);};
    o.frequency.exponentialRampToValueAtTime=(v,t)=>{tlsNative.ramps++;return ramp(v,t);};
    return o;
   }
  }
  if(window.AudioContext)window.AudioContext=Registered;
  if(window.webkitAudioContext)window.webkitAudioContext=Registered;
 });
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let j=0;;j++){if((await fetch(base).catch(()=>null))?.ok)break;if(j>=125)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await guard(await b.newPage({viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:2}));
  const errors=[];p.on('pageerror',error=>errors.push(error.message));await wire(p);
  a.equal((await p.goto(url)).status(),200);
  const c=q(p,'canvas');await c.waitFor({state:'visible'});
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const baseline=await q(p,'draft').innerText();
  const stageTarget=async(kind,value,viewpoint='bench')=>c.evaluate(async(el,{kind,value,viewpoint})=>{
   const {getStudy,emptyDraft}=await import('/src/trumpet-lip-slur-model.js');
   const {projectTrumpetLipSlur}=await import('/src/trumpet-lip-slur-scene.js');
   const view=projectTrumpetLipSlur(el.clientWidth,el.clientHeight,getStudy('guide'),{viewpoint,slot:0,draft:emptyDraft('guide')});
   const target=view.targets.find(t=>t.kind===kind&&t.value===value);
   return{x:target.x+target.w/2+el.clientLeft,y:target.y+target.h/2+el.clientTop,w:target.w,h:target.h};
  },{kind,value,viewpoint});
  const touch=async(kind,value,viewpoint)=>{
   const t=await stageTarget(kind,value,viewpoint);a.ok(Math.min(t.h,t.w)>=44,JSON.stringify(t));
   await c.tap({position:{x:t.x,y:t.y}});
  };
  await touch('slot',2);a.equal(await q(p,'slot').inputValue(),'2');
  await c.press('ArrowLeft');a.equal(await q(p,'slot').inputValue(),'1');
  await p.locator('[data-tls-view=path]').click();
  await touch('valve','open','path');await touch('partial',3,'path');
  a.equal(await q(p,'valve').inputValue(),'open');a.equal(await q(p,'partial').inputValue(),'3');
  a.equal(await q(p,'draft').innerText(),baseline);a.equal(await p.evaluate(()=>tlsNative.starts.length),0);
  const still=()=>c.evaluate(el=>el.toDataURL());
  const image=await still();
  await click(p,'play-reference');await count(p,4);
  a.equal(await still(),image);
  await click(p,'stop');a.match(await q(p,'proof').innerText(),/尚无完整参照/);
  await click(p,'play-reference');await count(p,8);
  await finished(p,'参照完整播放过');
  a.equal(await still(),image);
  for(const [i,n] of [2,3,4,3].entries())await save(p,i,'open',n);
  a.match(await check(p,true),/全句一个起音/);
  await click(p,'play-draft');await count(p,9);await finished(p,'当前草稿完整播放过');
  await save(p,2,'v23',5);a.match(await check(p,false),/目标实际音高：一致/);
  a.match(await q(p,'proof').innerText(),/当前草稿尚无完整/);
  await save(p,2,'open',4);await save(p,1,'open',3,'reattack');
  a.match(await check(p,false),/再次起音/);await click(p,'play-draft');await count(p,11);await click(p,'stop');
  await save(p,1,'open',3,'glide');
  a.match(await check(p,false),/写入的连续滑音/);await click(p,'play-draft');await count(p,12);
  a.equal(await p.evaluate(()=>tlsNative.ramps),1);await click(p,'stop');
  await p.locator('[data-tls-study=transfer]').click();
  await p.locator('details.tls-score summary').click();
  a.match(await q(p,'score').innerText(),/F♯4/);
  for(const [i,n] of [4,3,2,3,4].entries())await save(p,i,'v2',n);
  await check(p,true);await opt(p,'slot',2);await click(p,'clear');
  await check(p,false);a.ok(await q(p,'play-draft').isDisabled());
  a.deepEqual(errors,[]);
  for(const kind of ['forced','noCanvas']){
   const h=await guard(await b.newPage({viewport:{width:320,height:568},forcedColors:kind==='forced'?'active':'none',reducedMotion:'reduce'}));
   await wire(h);
   if(kind==='noCanvas')await h.addInitScript(()=>{const f=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...v){return this.id==='tls-canvas'?null:f.apply(this,v);};});
   await h.goto(url);await q(h,'fallback').waitFor({state:'visible'});a.ok(await q(h,'canvas').isHidden());
   await q(h,'visual-only').press('Enter');
   a.equal(await q(h,'visual-only').getAttribute('aria-pressed'),'true');
   a.equal(await h.evaluate(()=>document.documentElement.scrollWidth),320);
   for(const [i,n] of [2,3,4,3].entries())await save(h,i,'open',n,undefined,true);
   await check(h,true,true);
   a.ok(await q(h,'play-reference').isDisabled());a.ok(await q(h,'play-draft').isDisabled());
   a.equal(await h.evaluate(()=>tlsNative.contexts),0);
   await q(h,'reset').press('Enter');
   a.match(await q(h,'draft').innerText(),/未写/);await h.close();
  }
  console.log(JSON.stringify({engine,version:b.version(),width:320,projectedTrustedTouch:true,nativeKeyboard:true,
   clockProof:true,fixedReferenceRaster:true,guideAndTransfer:true,exactAlternateAndRealFoils:true,forcedAndNoCanvas:true,physical:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
