'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49192),base='http://127.0.0.1:'+port;
const atlas=base+'/learning-atlas.html',cases=[
 ['foreground-reduction-desk','nvl','声部层级连线台','邻音组'],
 ['figured-bass-workshop','obf','自由上声数字低音台','无给定高声部'],
 ['shakuhachi-notation-room','spg','尺八音高姿态台','ＭＥＲＩ'],
 ['compressor-studio','sdc','外部侧链避让台','侧链'],
 ['compound-tide','ct-blind','听组法对照','六格分组盲听','ctb','section','ctb-controls'],
 ['trumpet-lip-slur-atelier','btb','铜管连接对照桥','接缝重起','btb','main','btb-title'],
 ['trumpet-lip-slur-atelier','tmb','小号弱音器准备台','休止内换弱音器','tmb','main','tmb-title']
];
const q=(p,k)=>p.locator('#atlas-'+k);
const snapshots=p=>p.evaluate(()=>[localStorage,sessionStorage].map(storage=>
 Object.keys(storage).sort().map(k=>[k,storage.getItem(k)])));
async function observe(p,{noCanvas=false}={}){
 await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 await p.addInitScript(({noCanvas})=>{
  window.atlasAttachedTrace={contexts:0,plays:0};
  const Native=window.AudioContext||window.webkitAudioContext;
  if(Native){
   class Watched extends Native{constructor(...args){super(...args);++atlasAttachedTrace.contexts;}}
   if(window.AudioContext)window.AudioContext=Watched;
   if(window.webkitAudioContext)window.webkitAudioContext=Watched;
  }
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){++atlasAttachedTrace.plays;return play.apply(this,args);};
  if(noCanvas){
   const get=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(...args){return this.classList.contains('atlas-canvas')?null:get.apply(this,args);};
  }
 },{noCanvas});
}
async function land(p,room,tag,markerSnapshot,keyboard=false,panelTag=tag,element='section'){
 const link=q(p,'attached-list').locator('[data-atlas-attachment="'+tag+'-open"]');
 a.equal(await link.getAttribute('href'),'/'+room+'.html#'+tag+'-open');
 a.equal(await link.getAttribute('data-open'),null);
 a.equal(await link.getAttribute('data-preview'),null);
 const box=await link.boundingBox();a.ok(box.width>=44&&box.height>=44);
 if(keyboard){await link.focus();await link.press('Enter');}else await link.tap();
 await p.waitForURL(base+'/'+room+'.html#'+tag+'-open');
 const opener=p.locator('#'+tag+'-open'),panel=p.locator('#'+panelTag+'-root');
 await p.waitForFunction(id=>{
  const e=document.querySelector(':target');if(e?.id!==id)return false;
  const box=e.getBoundingClientRect(),css=getComputedStyle(e);
  return box.width>=30&&box.height>0&&box.top>=-1&&box.bottom<=innerHeight+1&&css.visibility==='visible';
 },tag+'-open');
 a.equal(await opener.getAttribute('aria-expanded'),'false');a.ok(await panel.isHidden());
 a.equal(await panel.evaluate(x=>x.localName),element);
 if(room==='trumpet-lip-slur-atelier')for(const sibling of ['btb','tmb'])a.ok(await p.locator('#'+sibling+'-root').isHidden());
 a.deepEqual(await p.evaluate(()=>atlasAttachedTrace),{contexts:0,plays:0});
 a.deepEqual(await snapshots(p),markerSnapshot);
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=120)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true});
  const errs=[],requests=[];p.on('pageerror',e=>errs.push(e.message));p.on('request',r=>requests.push(new URL(r.url()).pathname));
  await observe(p);
  a.equal((await p.goto(atlas+'#concert-hall')).status(),200);
  const manifest=await import(require('node:url').pathToFileURL(resolve(root,'src/field-studies.js')).href);
  const registered=manifest.FIELD_STUDIES.length, atlasRooms=registered-1;
  a.equal(await q(p,'count').innerText(),atlasRooms+' 个已登记场景');
  await q(p,'jump').selectOption('concert-hall');
  a.ok(await q(p,'attached').isHidden());
  const blank=await snapshots(p);
  await q(p,'enter').click();await p.waitForURL(base+'/concert-hall.html');
  a.notDeepEqual(await snapshots(p),blank);
  await p.goBack();await p.waitForURL(atlas+'#concert-hall');
  const seeded=await snapshots(p);
  a.ok(seeded[0].some(([,json])=>json.includes('concert-hall')));
  const optional=/\/(nested-voice-links|open-figured-bass|shakuhachi-pitch-gesture|sidechain-ducking|compound-tide-metric-contrast|brass-trajectory-bridge|trumpet-mute-prep)-game\.js$/;
  for(const [i,[room,tag,title,query,panelTag=tag,element='section',focused]] of cases.entries()){
   await q(p,'search').fill(query);
   const hit=q(p,'search-results').locator('[data-search-preview]');
   await hit.first().waitFor();a.equal(await hit.count(),1);await hit.first().click();
   a.equal(await q(p,'jump').inputValue(),room);
   const entries=q(p,'attached-list').locator('li');
   a.equal(await entries.count(),room==='trumpet-lip-slur-atelier'?2:1);
   a.equal(await entries.filter({has:p.locator('[data-atlas-attachment="'+tag+'-open"]')}).locator('h4').innerText(),title);
   a.equal(await q(p,'enter').getAttribute('href'),'/'+room+'.html');
   a.deepEqual(await snapshots(p),seeded);
   requests.length=0;
   await land(p,room,tag,seeded,i===2||i===5,panelTag,element);
   a.ok(!requests.some(path=>optional.test(path)));
   if(i===0||focused){
    await p.locator('#'+tag+'-open').tap();
    await p.locator('#'+panelTag+'-root').waitFor({state:'visible'});
    if(focused)await p.waitForFunction(id=>document.activeElement.id===id,focused);
    if(room==='trumpet-lip-slur-atelier')a.ok(await p.locator('#'+(tag==='btb'?'tmb':'btb')+'-root').isHidden());
    a.ok(requests.some(path=>optional.test(path)));a.deepEqual(await p.evaluate(()=>atlasAttachedTrace),{contexts:0,plays:0});
    await p.locator('#'+panelTag+'-back').click();await p.waitForFunction(id=>document.activeElement.id===id,tag+'-open');
   }
   await p.goBack();await p.waitForURL(atlas+'#'+room);
   await q(p,'attached').waitFor({state:'visible'});
   a.deepEqual(await snapshots(p),seeded);
  }
  await q(p,'jump').selectOption('concert-hall');a.ok(await q(p,'attached').isHidden());
  a.equal(await q(p,'attached-list').locator('a').count(),0);
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);a.deepEqual(errs,[]);
  const fallback=await b.newPage({viewport:{width:320,height:568},forcedColors:'active',reducedMotion:'reduce'});
  await observe(fallback,{noCanvas:true});await fallback.goto(atlas+'#compressor-studio');
  await q(fallback,'attached').waitFor({state:'visible'});
  a.equal(await fallback.evaluate(()=>document.documentElement.scrollWidth),320);
  await land(fallback,'compressor-studio','sdc',await snapshots(fallback),true);
  console.log(JSON.stringify({engine,roomManifest:registered,atlasCards:atlasRooms,actualFragmentLandings:8,newVisitRecords:0,
   trackingPositiveControl:true,secondExplicitActivation:true,keyboardTouchNoCanvas:true,hardware:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
