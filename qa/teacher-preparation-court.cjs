'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44934),origin='http://127.0.0.1:'+port;
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const errs=[],off=[],navigations=[];
  async function open(mode){
   const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:mode==='reduced'?'reduce':'no-preference',
    forcedColors:mode==='forced'?'active':'none',serviceWorkers:'block'});
   p.on('pageerror',e=>errs.push(e.message));
   await p.route('**/*',r=>{
    const q=r.request(),u=new URL(q.url());
    if(u.origin!==origin||q.method()!=='GET'){off.push(q.url());return r.abort();}
    if(q.isNavigationRequest())navigations.push([u.pathname,q.headers()['referer']??null]);
    return r.continue();
   });
   await p.addInitScript(mode=>{
    if(mode==='native')HTMLCanvasElement.prototype.getContext=()=>null;
    window.audioAttempts=0;const Old=window.AudioContext??window.webkitAudioContext;
    if(Old)window.AudioContext=class extends Old{constructor(...args){super(...args);window.audioAttempts++;}};
   },mode);
   return p;
  }
  const select=(p,id)=>p.locator('#tpc-'+id),button=(p,dir)=>p.locator('#tpc-moves [data-direction='+dir+']');
  const page=await open('draw');
  await page.goto(origin+'/learning-atlas.html');
  const atlasPanel=page.locator('#atlas-specialist-panel'), atlasSummary=atlasPanel.locator('summary');
  A.equal(await atlasPanel.evaluate(node=>node.open),false);
  A.equal(await page.locator('#atlas-teacher-preparation-court').isVisible(),false);
  await atlasSummary.tap({timeout:4500});
  await page.waitForFunction(()=>document.querySelector('#atlas-specialist-panel').open);
  const courtLink=page.getByRole('link',{name:'走进备课内院 · 音乐教育',exact:true});
  A.equal(await courtLink.getAttribute('id'),'atlas-teacher-preparation-court');
  A.ok(await courtLink.isVisible());
  await courtLink.tap({timeout:4500});await page.waitForURL(origin+'/teacher-preparation-court.html');
  A.deepEqual(navigations.at(-1),['/teacher-preparation-court.html',null]);
  const at=k=>select(page,k),bound=await button(page,'left').boundingBox();
  A.ok(bound.width>=44&&bound.height>=44&&bound.y>=0&&bound.y+bound.height<=568,'320px first view must already offer a native path');
  A.ok(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
  A.equal(await at('enter').getAttribute('href'),null);A.equal(await at('enter').isHidden(),true);
  const clean=await page.evaluate(()=>({...localStorage}));
  await button(page,'left').press('Enter');
  await at('stop').waitFor();
  A.equal(await button(page,'left').isDisabled(),true);
  A.equal(await at('enter').getAttribute('href'),null);
  await at('stop').press('Enter');
  await page.waitForFunction(()=>document.querySelector('#tpc-canvas').dataset.motion==='stationary'&&
   document.querySelector('#tpc-position').textContent==='当前位置：备课桌'&&
   !document.querySelector('#tpc-moves [data-direction=left]').disabled&&document.querySelector('#tpc-stop').disabled);
  A.match(await at('status').textContent(),/回到备课桌/);
  A.equal(await at('enter').getAttribute('href'),null);
  async function projected(kind,value,nodeKey,viewMore={}){
   const loc=at('canvas');await loc.scrollIntoViewIfNeeded();const b=await loc.boundingBox();
   const target=await page.evaluate(async({width,height,kind,value,nodeKey,viewMore})=>{
    const G=await import('/src/teacher-preparation-court-scene.js'),M=await import('/src/teacher-preparation-court-model.js');
    const map={floor:M.WORLD,obstacles:M.SOLIDS,waypoints:Object.entries(M.NODES).map(([id,position])=>({id,position})),
     edges:[],doors:Object.entries(M.ROOMS).map(([id,r])=>({id,position:r.portal,label:r.title}))};
    const moves=Object.entries(M.PATHS[nodeKey]).map(([direction,id])=>({id,direction,position:M.NODES[id]}));
    return G.projectTeacherPreparationCourt(width,height,map,{at:nodeKey,moves,position:M.NODES[nodeKey],...viewMore}).targets.find(t=>t.kind===kind&&t.value===value);
   },{width:b.width,height:b.height,kind,value,nodeKey,viewMore});
   A.ok(target&&target.w>=44&&target.h>=44);
   await page.touchscreen.tap(b.x+target.x,b.y+target.y);
  }
  await projected('walk','class','bench');await page.waitForFunction(()=>document.querySelector('#tpc-status').textContent.includes('已到课堂备课廊'));
  A.equal(await at('enter').getAttribute('href'),null);
  await projected('walk','echo','class');await page.waitForFunction(()=>document.querySelector('#tpc-enter').getAttribute('href')==='./echo-answer-teaching-studio.html');
  await projected('door','echo','echo',{door:{id:'echo'}});
  // Do not force or assign focus: verify native touch's compatibility click
  // cannot retake focus after the real projected stationary-door action.
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  A.match(await at('status').textContent(),/门已选中，仍需明确进入/);
  A.ok(await at('enter').evaluate(e=>document.activeElement===e));A.equal(new URL(page.url()).pathname,'/teacher-preparation-court.html');
  A.deepEqual(await page.evaluate(()=>({...localStorage})),clean);
  A.equal(await page.evaluate(()=>audioAttempts),0);
  await page.keyboard.press('Enter');await page.waitForURL(origin+'/echo-answer-teaching-studio.html');
  A.deepEqual(navigations.at(-1),['/echo-answer-teaching-studio.html',null]);
  await page.goBack();await at('position').waitFor();A.match(await at('position').textContent(),/备课桌/);A.equal(await at('enter').getAttribute('href'),null);
  for(const [mode,paths,file] of [
   ['native',['left','left'],'rote-to-note-classroom'],['forced',['right','right'],'teaching-loop-studio'],['reduced',['right','up'],'school-choir-release-room'],
  ]){
   const f=await open(mode);
   await f.goto(origin+'/teacher-preparation-court.html');
   await f.waitForFunction(()=>!document.querySelector('[data-direction=left]').disabled);
   A.equal(await select(f,'canvas').isHidden(),mode!=='reduced');
   A.equal(await select(f,'stage-keys').isHidden(),mode!=='reduced');
   await button(f,paths[0]).tap();A.equal(await select(f,'enter').getAttribute('href'),null);
   A.ok(await select(f,'stop').isDisabled());
   await button(f,paths[1]).tap();A.equal(await select(f,'enter').getAttribute('href'),'./'+file+'.html');
   A.equal(await f.evaluate(()=>audioAttempts),0);A.equal(new URL(f.url()).pathname,'/teacher-preparation-court.html');
   await select(f,'enter').tap();await f.waitForURL(origin+'/'+file+'.html');A.deepEqual(navigations.at(-1),['/'+file+'.html',null]);
   await f.close();
  }
  A.deepEqual(errs,[]);A.deepEqual(off,[]);
  console.log(JSON.stringify({engine,version:browser.version(),distinctDoors:4,originalPathsAndCancel:true,explicitEntry:true,signedProjectionTouch:true,keyboardAndFirstFold:true,coldBack:true,noReferrerAudioOrStorage:true,countsAsDegreeOrDevice:false}));
 }finally{await browser?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
