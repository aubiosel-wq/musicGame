'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49290),base='http://127.0.0.1:'+port;
const rooms={lse:'live-settlement-exchange',srw:'shamisen-resonance-witness'};
const where=k=>k==='lse'?'route-title':'stage-title',old=k=>k==='lse'?'station':'transport';
const q=(p,key,id)=>p.locator('#'+key+'-'+id);
const active=p=>p.evaluate(()=>document.activeElement?.id);
const state=(p,key)=>p.evaluate(k=>{
 const get=id=>document.getElementById(k+'-'+id),fields=k==='lse'?
  ['arrival','station','source','record','lane','branch','collect','enter','post','selected-record','draft','preview','result','status']:
  ['card','scope','reference-pitch','pitch','early-card','late-card','window','write','inspect','clock','proof','draft','result','status','inspection'];
 const track=window.stageJumpQA;
 return {
  sameDocument:track.documentTag,contexts:track.contexts,oscillators:track.oscillators,media:track.media,storageWrites:track.storageWrites,sideControls:track.sideControls,
  choices:[...document.querySelectorAll('[data-'+k+'-view],[data-'+k+'-study]')].map(x=>x.getAttribute('aria-pressed')),
  fields:Object.fromEntries(fields.map(id=>{
   const n=get(id);if(!n)return [id,null];
   return [id,{value:'value' in n?n.value:null,disabled:'disabled' in n?n.disabled:null,hidden:n.hidden,
    data:Object.fromEntries(Object.entries(n.dataset)),expanded:n.getAttribute('aria-expanded'),text:n.tagName==='SELECT'?null:n.textContent.trim()}];
  })),
  stores:[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)])),
 };
},key);
async function init(b,key,{touch=false,fallback=false}={}){
 const p=await b.newPage({viewport:{width:320,height:568},deviceScaleFactor:2,hasTouch:touch,
  forcedColors:fallback==='forced'?'active':'none',reducedMotion:fallback?'reduce':'no-preference'}),errors=[];
 p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 await p.addInitScript(({fallback,key})=>{
  const track=window.stageJumpQA={documentTag:Math.random(),contexts:0,oscillators:0,media:0,storageWrites:[],sideControls:[],touches:[]};
  const A=window.AudioContext||window.webkitAudioContext;
  if(A){
   class Count extends A{
    constructor(...args){super(...args);track.contexts++;}
    createOscillator(){track.oscillators++;return super.createOscillator();}
   }
   if(window.AudioContext)window.AudioContext=Count;
   if(window.webkitAudioContext)window.webkitAudioContext=Count;
  }
  const m=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){track.media++;return m.apply(this,args);};
  for(const name of ['setItem','removeItem','clear']){
   const f=Storage.prototype[name];
   Storage.prototype[name]=function(...args){track.storageWrites.push([name,...args.map(String)]);return f.apply(this,args);};
  }
  document.addEventListener('touchstart',e=>{
   const id=e.target?.closest?.('a')?.id;
   if(e.isTrusted&&[key+'-stage-entry',key+'-stage-return'].includes(id))track.touches.push(id);
  },true);
  document.addEventListener('click',e=>{
   const id=e.target?.closest?.('button')?.id;
   if(id&&new RegExp('^'+key+'-(enter|collect|post|clear|choose-branch|check|stop|play(?:-reference)?|inspect|write|reset)$').test(id))
    track.sideControls.push(id);
  },true);
  if(fallback==='noCanvas'){
   const f=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(...args){return this.id===key+'-canvas'?null:f.apply(this,args);};
  }
 },{key,fallback});
 const u=base+'/'+rooms[key]+'.html';
 a.equal((await p.goto(u)).status(),200);
 a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 a.equal(await p.evaluate(()=>scrollY),0);
 if(fallback){
  await q(p,key,'fallback').waitFor({state:'visible'});
  a.ok(await q(p,key,'canvas').isHidden());
 }else await q(p,key,'canvas').waitFor({state:'visible'});
 return {p,errors,u};
}
async function inView(l,clickTarget=false){
 const o=await l.evaluate((el,includePointer)=>{
  const r=el.getBoundingClientRect(),near=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
  return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,iw:innerWidth,ih:innerHeight,
   visible:getComputedStyle(el).visibility==='visible',pointer:!includePointer||near===el||el.contains(near)};
 },clickTarget);
 a.ok(o.visible&&o.l>=-1&&o.r<=o.iw+1&&o.t>=-1&&o.b<=o.ih+1&&o.pointer,JSON.stringify(o));
 return o;
}
async function focusRing(l){
 const f=await l.evaluate(el=>{
  const s=getComputedStyle(el);
  const rgb=str=>{const n=str.match(/^rgba?\(([^\)]*)\)$/)?.[1].match(/[\d.]+/g)?.map(Number);return n?.length>=3?n:null;};
  let p=el.parentElement,background=null;
  while(p){const b=rgb(getComputedStyle(p).backgroundColor);if(b&&(b[3]??1)===1){background=b;break;}p=p.parentElement;}
  const fg=rgb(s.outlineColor);
  const luminance=c=>c.slice(0,3).reduce((n,x,i)=>{const u=x/255;return n+[.2126,.7152,.0722][i]*(u<=.04045?u/12.92:((u+.055)/1.055)**2.4);},0);
  let ratio=null;if(background&&fg){const xs=[luminance(background),luminance(fg)].sort((x,y)=>y-x);ratio=(xs[0]+.05)/(xs[1]+.05);}
  return {visible:el.matches(':focus-visible'),style:s.outlineStyle,width:parseFloat(s.outlineWidth),col:s.outlineColor,ratio};
 });
 a.ok(f.visible&&f.style!=='none'&&f.style!=='hidden'&&f.width>=2&&f.col!=='transparent'&&f.col!=='rgba(0, 0, 0, 0)',JSON.stringify(f));
 if(f.ratio!==null)a.ok(f.ratio>=3,JSON.stringify(f)); // CSS eligibility, not physical screen/readability certification.
}
async function tabTo(p,id,limit=12){
 const trace=[];
 for(let i=0;i<limit;i++){
  await p.keyboard.press('Tab');
  trace.push(await active(p));if(trace.at(-1)===id)return trace;
 }
 throw Error('Tab did not reach '+id+': '+JSON.stringify(trace));
}
async function landing(p,key,u,where,{outline=false}={}){
 const id=key+'-'+where,l=q(p,key,where);
 await p.waitForURL(u+'#'+id);
 await p.waitForFunction(id=>document.activeElement?.id===id,id);
 a.equal(await p.evaluate(()=>document.querySelector(':target')?.id),id);
 await inView(l);if(outline)await focusRing(l);
}
async function cold(p,key){
 const target=where(key),entry=q(p,key,'stage-entry'),heading=q(p,key,target),back=q(p,key,'stage-return');
 a.equal(await entry.count(),1);a.equal(await heading.count(),1);a.equal(await back.count(),1);
 a.equal(await entry.getAttribute('href'),'#'+key+'-'+target);
 a.equal(await entry.getAttribute('aria-label'),'查看空间场景与文字导览');
 a.match(await entry.innerText(),/查看空间场景/);
 a.equal(await back.getAttribute('href'),'#'+key+'-stage-entry');
 a.equal(await heading.getAttribute('tabindex'),'-1');
 const layout=await entry.evaluate((el,{key,target:id})=>{
  const target=document.getElementById(key+'-'+id);
  const lastExpectedControl=document.getElementById(key+(key==='lse'?'-way-title':'-editor-title'));
  const before=lastExpectedControl?.closest('section'),back=document.getElementById(key+'-stage-return');
  const stage=target?.closest('section');
  return {anchor:el.tagName,buttonBack:back?.tagName,attrs:el.hasAttribute('target')||el.hasAttribute('download')||el.hasAttribute('onclick'),
   consoleAfterEntry:Boolean(el.compareDocumentPosition(before)&Node.DOCUMENT_POSITION_FOLLOWING),
   beforeCase:Boolean(el.compareDocumentPosition(document.querySelector('[data-'+key+'-study]'))&Node.DOCUMENT_POSITION_FOLLOWING),
   stageAfterConsole:Boolean(before?.compareDocumentPosition(stage)&Node.DOCUMENT_POSITION_FOLLOWING),
   stageContainsReturn:stage?.contains(back),s:target?.getBoundingClientRect().top,h:innerHeight};
 },{key,target});
 a.ok(layout.anchor==='A'&&layout.buttonBack==='A'&&!layout.attrs&&layout.consoleAfterEntry&&layout.stageAfterConsole&&
  layout.beforeCase&&layout.stageContainsReturn&&layout.s>=layout.h,JSON.stringify(layout));
 const size=await inView(entry,true);a.ok(size.w>=44&&size.h>=44,JSON.stringify(size));
}
async function seed(p,key){
 const sel=(id,v)=>q(p,key,id).selectOption(v),press=id=>q(p,key,id).press('Enter');
 if(key==='lse'){
  await sel('station','ticket');await press('enter');
  await sel('source','front-sales');await press('collect');
  await sel('record','front-sales');await sel('lane','face');await press('post');
  await sel('station','foyer');await sel('source','balcony-sales');
  a.match(await q(p,key,'arrival').innerText(),/票务清算台/);
  a.match(await q(p,key,'preview').innerText(),/1 \/ 10/);
  a.equal(await q(p,key,'draft').locator('li').count(),1);
  a.equal(await q(p,key,'source').inputValue(),'balcony-sales');
 }else{
  for(const [k,v] of [['pitch','f3'],['early-card','C'],['late-card','B'],['window','late']])await sel(k,v);
  await press('write');await press('inspect');
  const written=await q(p,key,'draft').innerText();
  a.match(written,/F3/);
  await sel('window','early');await sel('card','B');await sel('scope','core');await sel('reference-pitch','e3');
  a.equal(await q(p,key,'draft').innerText(),written);
  a.ok(await q(p,key,'inspection').isVisible());
  a.match(await q(p,key,'proof').innerText(),/0\/3.*文字证据/);
 }
}
async function assertNoEffects(p,key,marker){
 const s=await state(p,key);
 a.deepEqual(s,marker);
 a.equal(s.contexts,0);a.equal(s.oscillators,0);a.equal(s.media,0);
 a.deepEqual(s.storageWrites,[]);
}
async function keyboard(p,key,u,{fresh=false}={}){
 const marker=await state(p,key),entry=q(p,key,'stage-entry'),back=q(p,key,'stage-return');
 if(fresh){
  await p.keyboard.press('Tab');
  a.equal(await p.evaluate(()=>document.activeElement?.getAttribute('href')),'#'+key+'-'+old(key));
  const path=await tabTo(p,key+'-stage-entry');
  a.ok(!path.some(id=>[key+'-station',key+'-record',key+'-enter',key+'-card',key+'-play'].includes(id)),JSON.stringify(path));
 }else await entry.focus();
 await focusRing(entry);await p.keyboard.press('Enter');
 await landing(p,key,u,where(key),{outline:true});await assertNoEffects(p,key,marker);
 const expected=key==='lse'?['intake','audit']:['bench','body'];
 for(const camera of expected){
  await p.keyboard.press('Tab');
  a.equal(await p.evaluate(k=>document.activeElement?.getAttribute('data-'+k+'-view'),key),camera);
 }
 await p.keyboard.press('Tab');a.equal(await active(p),key+'-stage-return');
 const box=await inView(back);a.ok(box.w>=44&&box.h>=44);
 await focusRing(back);await p.keyboard.press('Enter');
 await landing(p,key,u,'stage-entry',{outline:true});await assertNoEffects(p,key,marker);
}
async function oldSkip(p,key,u){
 const marker=await state(p,key),legacy=p.locator('a[href="#'+key+'-'+old(key)+'"]');
 a.equal(await legacy.count(),1);
 await legacy.focus();await p.keyboard.press('Enter');
 await landing(p,key,u,old(key));await assertNoEffects(p,key,marker);
}
async function runningAudition(p,u){
 const key='srw';
 await q(p,key,'stage-return').press('Enter');await landing(p,key,u,'stage-entry');
 await q(p,key,'scope').selectOption('mix');
 await q(p,key,'play').press('Enter');
 await p.waitForFunction(()=>document.querySelector('#srw-clock')?.textContent==='播放中。');
 const active=await state(p,key);
 a.ok(active.contexts===1&&active.oscillators>=3);
 await q(p,key,'stage-entry').press('Enter');
 await landing(p,key,u,where(key));
 const landed=await state(p,key);
 for(const k of ['sameDocument','oscillators','contexts','media','sideControls','storageWrites','stores'])a.deepEqual(landed[k],active[k],k);
 for(const k of ['card','scope','window','draft','inspection'])a.deepEqual(landed.fields[k],active.fields[k],k);
 await p.waitForFunction(()=>document.querySelector('#srw-proof')?.textContent.includes('1/3'));
 const result=await state(p,key);
 a.equal(result.contexts,1);a.equal(result.oscillators,active.oscillators);
 a.deepEqual(result.sideControls,active.sideControls);a.deepEqual(result.storageWrites,[]);
}
async function touch(p,key,u){
 const marker=await state(p,key),entry=q(p,key,'stage-entry'),back=q(p,key,'stage-return');
 await entry.tap();await landing(p,key,u,where(key));await assertNoEffects(p,key,marker);
 await back.tap();await landing(p,key,u,'stage-entry');await assertNoEffects(p,key,marker);
 a.deepEqual(await p.evaluate(()=>window.stageJumpQA.touches),[key+'-stage-entry',key+'-stage-return']);
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=145)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});

  for(const key of Object.keys(rooms)){
   const k=await init(b,key);await cold(k.p,key);await keyboard(k.p,key,k.u,{fresh:true});await oldSkip(k.p,key,k.u);
   await seed(k.p,key);await keyboard(k.p,key,k.u);
   const marker=await state(k.p,key);
   await k.p.goBack();await k.p.waitForURL(k.u+'#'+key+'-'+where(key));await assertNoEffects(k.p,key,marker);
   if(key==='srw')await runningAudition(k.p,k.u);
   a.deepEqual(k.errors,[]);await k.p.close();

   const t=await init(b,key,{touch:true});await cold(t.p,key);await touch(t.p,key,t.u);
   a.deepEqual(t.errors,[]);await t.p.close();

   for(const fallback of ['forced','noCanvas']){
    const f=await init(b,key,{fallback});await cold(f.p,key);await keyboard(f.p,key,f.u,{fresh:true});
    await q(f.p,key,'fallback').waitFor({state:'visible'});a.ok(await q(f.p,key,'canvas').isHidden());
    a.deepEqual(f.errors,[]);await f.p.close();
   }
  }
  console.log(JSON.stringify({engine,version:b.version(),firstFold:'320x568',rooms:Object.values(rooms),
   realNativeKeyboardAndTouch:true,returnAndFocusRing:true,unchangedCommittedAndProvisionalState:true,
   forcedReducedNoCanvas:true,legacySkipAndCameraTabOrder:true,historyFragmentSameDocument:true,zeroAutoPlaybackOrDataWrites:true,oneDeliberateShamisenAuditionUnbroken:true,physical:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});