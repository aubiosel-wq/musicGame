// Optional Chromium or Linux WebKit verification. Default targets the repository above qa/.
// QA_BROWSER=webkit selects WebKit. QA_CAPTURE=1 writes screenshots only to a fresh OS temporary directory.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{createServer}=require('node:net'),pw=require('playwright');
const full=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const engine=process.env.QA_BROWSER||'chromium';
assert.ok(['chromium','webkit'].includes(engine),'QA_BROWSER must be chromium or webkit');
const screenshots=process.env.QA_CAPTURE==='1'?fs.mkdtempSync(path.join(os.tmpdir(),'overtone-counterpoint-qa-')):null;
const photo=(p,f)=>screenshots?p.screenshot({path:path.join(screenshots,f)}):Promise.resolve();
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const links=p=>p.locator('.cp-route nav a');
const map=p=>p.locator('.cp-route');
const stops=['第一类','第二类','第三类','第四类局部','第五类','补练'];
const sourceStops=['第二类','第四类局部','补练'];
const labels=async p=>(await p.locator('.cp-route nav strong').allTextContents()).map(q=>q.split(' · ')[0]);
const common=p=>p.locator('.cp-route summary');
const proof=p=>p.evaluate(()=>window.pathProof);
async function ensureViewport(p,w){assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);}
async function createReleaseShadow(root){
 const shadow=fs.mkdtempSync(path.join(os.tmpdir(),'overtone-counterpoint-shadow-'));
 try{
  const {FIELD_STUDIES}=await import(pathToFileURL(path.join(root,'src','field-studies.js')).href);
  const omit=new Set(['species-counterpoint','florid-counterpoint']);
  assert.ok([...omit].every(id=>FIELD_STUDIES.some(room=>room.id===id)),'Run full QA after both pending rooms are registered');
  const retained=FIELD_STUDIES.filter(room=>!omit.has(room.id));
  fs.mkdirSync(path.join(shadow,'assets'));
  for(const f of ['styles.css','server.mjs','package.json','assets/overtone.svg','counterpoint-gallery.html','suspension-workshop.html','tie-engraving.html'])
   fs.copyFileSync(path.join(root,f),path.join(shadow,f));
  fs.cpSync(path.join(root,'src'),path.join(shadow,'src'),{recursive:true});
  // Reconstruct the production manifest's exact retained records without editing the checked-out source.
  fs.writeFileSync(path.join(shadow,'src','field-studies.js'),
   'export const FIELD_STUDIES=Object.freeze('+JSON.stringify(retained)+'.map(Object.freeze));\n'+
   'export const FIELD_STUDY_FILES=Object.freeze(FIELD_STUDIES.map(({file})=>file));\n');
  return shadow;
 }catch(err){fs.rmSync(shadow,{recursive:true,force:true});throw err;}
}
async function start(root){
 const socket=createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');
 const port=socket.address().port;await new Promise(r=>socket.close(r));
 const host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','ignore','pipe']});
 const url='http://127.0.0.1:'+port;
 for(let i=0;i<120;i++){try{if((await fetch(url+'/counterpoint-gallery.html')).ok)return {url,host};}catch{}await wait(45);}
 host.kill();throw Error('server did not start '+root);
}
async function page(browser,w,origin,force){
 const options={viewport:{width:w,height:w===320?568:910},hasTouch:w===320,reducedMotion:'reduce',
  ...(engine==='chromium'&&w===320?{isMobile:true}:{})};
 const p=await browser.newPage(options);
 if(force)try{await p.emulateMedia({forcedColors:'active'});}catch(e){if(engine==='chromium')throw e;}
 const monitor={errors:[],external:[],requests:[]};
 p.on('pageerror',e=>monitor.errors.push(e.message));
 p.on('request',req=>{monitor.requests.push(req.url());});
 p.on('response',res=>{if(res.status()>=400)monitor.errors.push(res.status()+': '+res.url());});
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():(monitor.external.push(r.request().url()),r.abort()));
 await p.addInitScript(({force})=>{
  if(force)HTMLCanvasElement.prototype.getContext=()=>null;
  window.pathProof={activation:0,writes:0,audio:0};
  addEventListener('click',e=>{if(e.isTrusted&&e.target.closest('.cp-route'))pathProof.activation++;},true);
  const original=Storage.prototype.setItem;Storage.prototype.setItem=function(...a){pathProof.writes++;return original.apply(this,a);};
  if(globalThis.OscillatorNode){
   const start=OscillatorNode.prototype.start;
   OscillatorNode.prototype.start=function(...a){pathProof.audio++;return start.apply(this,a);};
  }
 },{force});
 const forcedColorsActive=await p.evaluate(()=>matchMedia('(forced-colors: active)').matches);
 if(force&&engine==='chromium')assert.equal(forcedColorsActive,true);
 return {p,monitor,forcedColorsActive};
}
async function open(p,w,keyboard=false){
 if(!await map(p).evaluate(e=>e.open)){
  if(keyboard){await common(p).focus();await p.keyboard.press('Enter');}
  else await (w===320?common(p).tap():common(p).click());
 }
 await p.locator('.cp-route nav').waitFor();
 assert.ok((await common(p).boundingBox()).height>=44);
 for(const item of await links(p).all())assert.ok((await item.boundingBox()).height>=44);
 await ensureViewport(p,w);
}
async function hop(p,w,label,path,keyboard=false){
 const entry=links(p).filter({hasText:label});assert.equal(await entry.count(),1);
 if(keyboard){await entry.focus();await p.keyboard.press('Enter');}
 else await (w===320?entry.tap():entry.click());
 await p.waitForURL(u=>u.pathname+u.hash===path);
}
async function emptyWrites(p){
 const q=await proof(p);assert.equal(q.writes,0);assert.equal(q.audio,0);
}
async function partial(browser,origin){
 const {p,monitor}=await page(browser,320,origin,false);
 await p.goto(origin+'/counterpoint-gallery.html');
 await p.locator('#cp-note-5').waitFor();
 assert.equal(await map(p).evaluate(e=>e.open),false);
 assert.ok(await common(p).isVisible());await ensureViewport(p,320);
 await photo(p,'320-second-closed.png');
 assert.equal(await p.locator('#cp-transfer').isDisabled(),true);
 await p.locator('#cp-note-5').selectOption('57');
 assert.ok(!monitor.requests.some(u=>u.endsWith('/src/field-studies.js')));
 await open(p,320);
 assert.deepEqual(await labels(p),sourceStops);
 assert.equal(await links(p).count(),2);
 assert.equal(await p.locator('.cp-route [aria-current=page] strong').textContent(),'第二类 · 二对一');
 assert.ok(monitor.requests.some(u=>u.endsWith('/src/field-studies.js')));
 assert.equal(await p.locator('#cp-note-5').inputValue(),'57');
 assert.ok(await p.locator('#cp-result').isHidden());await emptyWrites(p);
 await photo(p,'320-second-release-only.png');
 await hop(p,320,'第四类局部','/suspension-workshop.html');
 assert.equal(await p.locator('#su-transfer').isDisabled(),true);
 assert.equal(await p.locator('#su-tie').isChecked(),false);await emptyWrites(p);
 assert.deepEqual(monitor.external,[]);assert.deepEqual(monitor.errors,[]);
 await p.close();
 return {sourceRegistryOnly:sourceStops,lazyUntilOpened:true,secondDraftPreserved:true,mobileRealTap:true,unregisteredNeverAdvertised:true};
}
async function walk(browser,origin,w,forced){
 const {p,monitor,forcedColorsActive}=await page(browser,w,origin,forced);
 await p.goto(origin+'/counterpoint-gallery.html');await p.locator('#cp-note-5').waitFor();
 if(forced)assert.ok(await p.locator('#cp-fallback').isVisible());
 await open(p,w,forced);
 assert.deepEqual(await labels(p),stops);
 assert.equal(await p.locator('.cp-route [aria-current=page] strong').textContent(),'第二类 · 二对一');
 if(w!==320&&forced){
  await common(p).scrollIntoViewIfNeeded();
  await photo(p,'1440-full-route-keyboard.png');
  assert.equal(await p.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle),'solid');
 }else await photo(p,w+'-full-route-open.png');
 await emptyWrites(p);
 await hop(p,w,'第一类','/species-counterpoint.html#sc-species-one',forced);
 await p.locator('#sc-slot option').first().waitFor({state:'attached'});
 assert.equal(await p.locator('#sc-species-one').getAttribute('aria-pressed'),'true');
 await open(p,w,forced);
 await hop(p,w,'第三类','/species-counterpoint.html#sc-species-four',forced);
 // Plain anchor reaches the actual mode control; the reader makes the choice, not the path.
 assert.equal(await p.locator('#sc-species-four').getAttribute('aria-pressed'),'false');
 const nativeFragmentFocus=await p.evaluate(()=>document.activeElement.id==='sc-species-four');
 if(engine==='chromium')assert.equal(nativeFragmentFocus,true);
 if(!nativeFragmentFocus){assert.ok(await p.locator('#sc-species-four').isVisible());await p.locator('#sc-species-four').focus();}
 if(forced)await p.keyboard.press('Enter');else if(w===320) await p.locator('#sc-species-four').tap();else await p.locator('#sc-species-four').click();
 assert.equal(await p.locator('#sc-species-four').getAttribute('aria-pressed'),'true');
 assert.equal(await p.locator('#sc-slot option').count(),4);
 await emptyWrites(p);
 await hop(p,w,'第四类局部','/suspension-workshop.html',forced);
 assert.equal(await p.locator('#su-transfer').isDisabled(),true);
 await open(p,w,forced);await hop(p,w,'第五类','/florid-counterpoint.html',forced);
 assert.ok(await p.locator('#fc-transfer').isDisabled());
 assert.match(await p.locator('#fc-draft-text').textContent(),/尚未|空|还没|未写/);
 assert.ok(await p.locator('#fc-result').textContent()==='');
 await emptyWrites(p);
 await open(p,w,forced);
 assert.equal(await p.locator('.cp-route [aria-current=page] strong').textContent(),'第五类 · 混合节奏');
 assert.match(await p.locator('[data-path-optional]').textContent(),/不是第四类对位/);
 await hop(p,w,'补练','/tie-engraving.html',forced);
 assert.ok(await p.locator('#te-transfer').isDisabled());await emptyWrites(p);
 await p.goBack();assert.match(p.url(),/florid-counterpoint\.html$/);
 assert.deepEqual(monitor.external,[]);assert.deepEqual(monitor.errors,[]);
 await p.close();
 return {w,forcedKeyboard:forced,forcedColorsActive,nativeFragmentFocus,stops,explicitThirdChoice:true,optionalTieIsNotFourth:true,noGradeOrAudioOrStorage:true,nativeBack:true};
}
(async()=>{
 let a,c,b,shadow;
 try{
  shadow=await createReleaseShadow(full);
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  a=await start(shadow);c=await start(full);
  // The shadow cannot serve the two omitted HTML pages; only the official registered asset allowlist is used.
  for(const file of ['species-counterpoint','florid-counterpoint'])
   assert.equal((await fetch(a.url+'/'+file+'.html')).status,404);
  const receipt={scope:'M185 local official-server release shadow and full tree; no deployment or physical-device claim',engine,browser:b.version(),
   ...(screenshots?{screenshots}:{}),partial:await partial(b,a.url),mobile:await walk(b,c.url,320,false),desktop:await walk(b,c.url,1440,false),
   keyboardNoCanvas:await walk(b,c.url,1440,true)};
  console.log(JSON.stringify(receipt,null,2));
 }finally{a?.host.kill();c?.host.kill();await b?.close();if(shadow)fs.rmSync(shadow,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
