'use strict';
// Independent experiment: neither answers nor geometry helpers are imported.
// Trusted browser input is exercised against the normal page or exact build.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {realpath,readFile}=require('node:fs/promises');
const {extname,resolve,sep}=require('node:path');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
const port=Number(process.env.QA_PORT||0);
assert.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png',
  '.woff2':'font/woff2','.json':'application/json'};
const get=(page,id)=>page.locator('#ci-'+id);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const edges=({x,y,w,h})=>[x-w/2,y-h/2,x+w/2,y+h/2];

async function serve(){
  const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
  const server=createServer(async(req,res)=>{
    if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
    try{
      const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      if(path==='/favicon.ico')return res.writeHead(204).end();
      const file=await realpath(resolve(root,'.'+path));
      if(!file.startsWith(root+sep))return res.writeHead(404).end();
      const bytes=await readFile(file);
      res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream',
        'Content-Length':bytes.length,'Cache-Control':'no-store'});
      res.end(req.method==='HEAD'?undefined:bytes);
    }catch{
      if(!res.headersSent)res.writeHead(404);
      res.end();
    }
  });
  await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
  return {origin:'http://127.0.0.1:'+server.address().port,
    close:()=>new Promise((yes,no)=>server.close(err=>err?no(err):yes()))};
}
function observe(noCanvas){
  const q=window.catalogQA={touches:[],clicks:[],enters:[],race:null};
  document.addEventListener('pointerdown',e=>{
    if(e.isTrusted&&e.pointerType==='touch')q.touches.push(e.target.id);
  },true);
  document.addEventListener('click',e=>{if(e.isTrusted)q.clicks.push(e.target.id);},true);
  document.addEventListener('keydown',e=>{
    if(e.isTrusted&&e.key==='Enter')q.enters.push(e.target.id);
  },true);
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
}
async function open(browser,app,noCanvas,run){
  const context=await browser.newContext({viewport:{width:320,height:800},
    hasTouch:!noCanvas,reducedMotion:'reduce',serviceWorkers:'block'});
  try{
    const page=await context.newPage(), faults=[];
    page.setDefaultTimeout(5500);
    page.on('pageerror',e=>faults.push('uncaught: '+e.message));
    page.on('console',m=>{if(m.type()==='error')faults.push('console: '+m.text());});
    page.on('response',r=>{if(r.status()>=400)faults.push(r.status()+' '+r.url());});
    await context.route('**/*',route=>{
      const request=route.request();
      if(['GET','HEAD'].includes(request.method())&&new URL(request.url()).origin===app.origin)return route.continue();
      faults.push('blocked '+request.method()+' '+request.url());return route.abort();
    });
    await page.addInitScript(observe,noCanvas);
    assert.equal((await page.goto(app.origin+'/catalog-identity.html')).status(),200);
    await page.waitForFunction(()=>document.querySelector('#ci-main')?.dataset.case==='guide'&&
      document.querySelectorAll('#ci-drafts tbody tr').length===3);
    const result=await run(page);
    assert.deepEqual(faults,[],'runtime or resource failures');
    return result;
  }finally{await context.close();}
}
async function snapshot(page){
  return page.evaluate(()=>{
    const el=k=>document.getElementById('ci-'+k);
    const fields=(o,keys)=>Object.fromEntries(keys.map(key=>[key,o.dataset[key]??'']));
    return {caseId:el('main').dataset.case,packet:el('main').dataset.packet,
      drafts:Object.fromEntries([...el('drafts').querySelectorAll('tbody tr')].map(tr=>
        [tr.dataset.packet,fields(tr,['work','recording'])])),
      receipt:fields(el('receipt'),['state','first','work','recording'])};
  });
}
const blank=(ids)=>Object.fromEntries(ids.map(id=>[id,{work:'',recording:''}]));
const idle=first=>({state:'idle',first,work:'',recording:''});
async function expectBlank(page,caseId,ids){
  const s=await snapshot(page);
  assert.equal(s.caseId,caseId);
  assert.deepEqual(s.drafts,blank(ids),'new case inherited an answer');
  assert.deepEqual(s.receipt,idle(''),'verdict present before submission');
  assert.equal(await get(page,'submit').isDisabled(),true,'empty draft can be scored');
  assert.equal(await get(page,'explanation').isVisible(),false,'scored explanation visible on new case');
}
async function geometry(page,ids){
  const stage=get(page,'stage');
  await stage.waitFor();
  await page.waitForFunction(n=>{
    const c=document.getElementById('ci-stage');
    try{return !c.hidden&&JSON.parse(c.dataset.targets||'[]').length===n;}
    catch{return false;}
  },ids.length+5);
  const {width,height,raw,opaque}=await stage.evaluate(c=>{
    const {width,height}=c.getBoundingClientRect(),g=c.getContext('2d');
    let opaque=0;
    for(const u of [.15,.35,.55,.75,.91])for(const v of [.15,.35,.55,.75,.91])
      if(g.getImageData(Math.floor(c.width*u),Math.floor(c.height*v),1,1).data[3]>0)opaque++;
    return {width,height,raw:c.dataset.targets,opaque};
  });
  const tiles=JSON.parse(raw), keys=tiles.map(t=>t.id);
  const expected=ids.map(x=>'packet-'+x).concat([
    'work-link-work','work-hold','recording-keep-recording','recording-new-recording','recording-hold']);
  assert.deepEqual(keys.sort(),expected.sort(),'projected packet and decision inventory');
  assert.ok(opaque>=8,'no substantial region of canvas visibly painted');
  for(const [i,t] of tiles.entries()){
    const [a,b,c,d]=edges(t);
    assert.deepEqual(Object.keys(t).sort(),['h','id','w','x','y'],'answer annotations leaked into hit geometry');
    assert.ok([t.x,t.y,t.w,t.h].every(Number.isFinite)&&t.w>=44&&t.h>=44&&
      a>=-.0001&&b>=-.0001&&c<=width+.0001&&d<=height+.0001,'invalid mobile tile '+JSON.stringify(t));
    for(const u of tiles.slice(0,i)){
      const [e,f,g,h]=edges(u);
      assert.ok(Math.min(c,g)-Math.max(a,e)<=.0001||Math.min(d,h)-Math.max(b,f)<=.0001,
        'overlapping choices: '+t.id+' and '+u.id);
    }
  }
  return {width,height,tiles,raw};
}
async function touch(page,id,ids,options={}){
  const stage=get(page,'stage'),layout=await geometry(page,ids);
  const tile=layout.tiles.find(t=>t.id===id);
  assert.ok(tile,'target '+id+' was not painted');
  const [beforeTouch,beforeClick]=await page.evaluate(()=>[catalogQA.touches.length,catalogQA.clicks.length]);
  await stage.tap({position:{x:options.nearEdge?tile.x-tile.w/2+3:tile.x,y:tile.y}});
  assert.deepEqual(await page.evaluate(([t,c])=>[catalogQA.touches.slice(t),catalogQA.clicks.slice(c)],
    [beforeTouch,beforeClick]),[['ci-stage'],['ci-stage']],id+' did not cause exactly one trusted canvas touch and click');
  return layout;
}
async function key(page,id){
  const b=get(page,id);
  const len=await page.evaluate(()=>catalogQA.enters.length);
  await b.press('Enter');
  assert.deepEqual(await page.evaluate(n=>catalogQA.enters.slice(n),len),['ci-'+id],'trusted Enter '+id);
  const focus=await b.evaluate(e=>{
    const r=e.getBoundingClientRect(), css=getComputedStyle(e);
    return {native:e.tagName,focused:e===document.activeElement,outline:css.outlineStyle,
      w:r.width,h:r.height};
  });
  assert.ok(focus.native==='BUTTON'&&focus.focused&&focus.outline!=='none'&&focus.w>=44&&focus.h>=44,
    'fallback button has no usable focus target: '+id+' '+JSON.stringify(focus));
}
async function select(page,id,operate){
  const before=await snapshot(page);
  assert.ok(own(before.drafts,id),'unknown packet '+id);
  await operate('packet-'+id);
  assert.deepEqual(await snapshot(page),{...before,packet:id},'packet navigation wrote a draft or altered a receipt');
  const evidence=await Promise.all(['work-evidence','recording-evidence'].map(x=>get(page,x).innerText()));
  assert.ok(evidence.every(x=>x.trim().length>0)&&evidence[0]!==evidence[1],'absent or conflated provenance evidence');
}
async function write(page,axis,value,operate){
  const before=await snapshot(page);
  assert.notEqual(before.drafts[before.packet][axis],value,'fixture expects a genuine write');
  await operate(axis+'-'+value);
  assert.deepEqual(await snapshot(page),{...before,
    drafts:{...before.drafts,[before.packet]:{...before.drafts[before.packet],[axis]:value}},
    receipt:idle(before.receipt.first)},'write crossed axis or packet, or retained stale grade');
  assert.equal(await get(page,'explanation').isVisible(),false,'edited draft retained scored explanation');
}
async function pair(page,id,work,recording,operate){
  await select(page,id,operate);
  await write(page,'work',work,operate);
  await write(page,'recording',recording,operate);
}
async function score(page,want,trigger){
  const before=await snapshot(page);
  assert.ok(await get(page,'submit').isEnabled(),'complete assignment cannot be submitted');
  await trigger('submit');
  assert.deepEqual(await snapshot(page),{...before,receipt:want},'submission scored wrong axis or rewrote draft');
}
async function race(page,ids){
  const before=await snapshot(page);
  const original=await get(page,'stage').evaluate(c=>c.getAttribute('style'));
  await get(page,'stage').evaluate(canvas=>{
    canvas.addEventListener('click',e=>{
      if(!e.isTrusted)return;
      const old=canvas.getBoundingClientRect(), raw=canvas.dataset.targets;
      Object.assign(canvas.style,{width:(old.width+35)+'px',maxWidth:'none',boxSizing:'border-box'});
      const next=canvas.getBoundingClientRect();
      catalogQA.race={oldWidth:old.width,newWidth:next.width,
        stable:old.height===next.height&&old.x===next.x&&old.y===next.y&&raw===canvas.dataset.targets,
        x:e.clientX-next.x,y:e.clientY-next.y};
    },{capture:true,once:true});
  });
  const layout=await touch(page,'work-link-work',ids);
  const witness=await page.evaluate(()=>catalogQA.race);
  assert.ok(witness?.stable&&witness.newWidth>witness.oldWidth+25,'did not exercise genuine stale dimensions');
  const [l,t,r,b]=edges(layout.tiles.find(tile=>tile.id==='work-link-work'));
  assert.ok(witness.x>=l&&witness.x<r&&witness.y>=t&&witness.y<b,
    'trusted cancel was not on a former write target');
  assert.deepEqual(await snapshot(page),before,'a trusted click against stale dimensions wrote a draft');
  await get(page,'stage').evaluate((canvas,value)=>{
    if(value===null)canvas.removeAttribute('style');else canvas.setAttribute('style',value);
  },original);
  await page.waitForFunction(w=>document.querySelector('#ci-stage').getBoundingClientRect().width===w,
    witness.oldWidth);
  return [witness.oldWidth,witness.newWidth];
}
const guide=['format','cover','unverified'], transfer=['collision','remix','partial','handoff'];
async function play(page){
  const touches=(id,options)=>touch(page,id,guide,options),
    cross=(id,options)=>touch(page,id,transfer,options),
    click=id=>get(page,id).click();
  const dimensions=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
  assert.deepEqual(dimensions,[320,320],'horizontal overflow at 320 CSS px');
  await get(page,'help').waitFor();
  await expectBlank(page,'guide',guide);
  const firstLayout=await geometry(page,guide);
  await select(page,'format',touches);
  const raceWidths=await race(page,guide);
  await write(page,'work','link-work',id=>touches(id,{nearEdge:true}));
  await write(page,'recording','keep-recording',touches);
  await select(page,'cover',touches);
  await get(page,'stage').evaluate(c=>{catalogQA.paintBefore=c.toDataURL();});
  await write(page,'work','link-work',touches);
  assert.ok(await get(page,'stage').evaluate(c=>c.toDataURL()!==catalogQA.paintBefore),
    'explicit work routing did not visibly update the painted board');
  await write(page,'recording','keep-recording',touches);
  await pair(page,'unverified','hold','hold',touches);
  await score(page,{state:'retry',first:'retry',work:'pass',recording:'fail'},click);
  await select(page,'cover',touches);
  await write(page,'recording','new-recording',touches);
  await score(page,{state:'pass',first:'retry',work:'pass',recording:'pass'},click);
  const priorGuide=await snapshot(page);

  await click('transfer');
  await expectBlank(page,'transfer',transfer);
  assert.equal(await get(page,'help').isVisible(),false,'guided help remains in transfer');
  await pair(page,'handoff','link-work','keep-recording',cross);
  await pair(page,'collision','link-work','hold',cross);
  await pair(page,'remix','link-work','new-recording',cross);
  await pair(page,'partial','hold','keep-recording',cross);
  await score(page,{state:'retry',first:'retry',work:'fail',recording:'pass'},click);
  await select(page,'collision',cross);
  await write(page,'work','hold',cross);
  await score(page,{state:'pass',first:'retry',work:'pass',recording:'pass'},click);
  const priorTransfer=await snapshot(page);
  await click('guide');
  const restoredGuide=await snapshot(page);
  assert.deepEqual([restoredGuide.caseId,restoredGuide.drafts,restoredGuide.receipt],
    [priorGuide.caseId,priorGuide.drafts,priorGuide.receipt],'guide replaced by transfer state');
  await click('transfer');
  const restoredTransfer=await snapshot(page);
  assert.deepEqual([restoredTransfer.caseId,restoredTransfer.drafts,restoredTransfer.receipt],
    [priorTransfer.caseId,priorTransfer.drafts,priorTransfer.receipt],'transfer draft/receipt lost on switch');
  return {viewport:dimensions[0],stage:[firstLayout.width,firstLayout.height],tilesPerProjection:firstLayout.tiles.length,
    trustedCanvasTouches:await page.evaluate(()=>catalogQA.touches.length),raceWidths,
    independentAxes:['work-pass/recording-fail','work-fail/recording-pass'],
    caseIsolation:true,firstReceiptImmutable:true,visibleRouteChanged:true};
}
async function fallback(page){
  assert.equal(await get(page,'stage').isVisible(),false);
  await get(page,'fallback').waitFor();
  assert.equal(await get(page,'stage').getAttribute('data-targets'),'[]');
  await page.keyboard.press('Tab');
  assert.ok(await page.locator('.ci-skip').evaluate(el=>el===document.activeElement),'cannot reach skip link first');
  await page.keyboard.press('Enter');
  assert.ok(await get(page,'controls').evaluate(el=>el===document.activeElement),'skip does not reach native workbench');
  await expectBlank(page,'guide',guide);
  const enter=id=>key(page,id);
  await pair(page,'format','link-work','keep-recording',enter);
  await pair(page,'cover','link-work','new-recording',enter);
  await pair(page,'unverified','hold','hold',enter);
  const submit=id=>get(page,id).press('Enter');
  await score(page,{state:'pass',first:'pass',work:'pass',recording:'pass'},submit);
  return {viewport:320,nativeFixture:true,keys:await page.evaluate(()=>catalogQA.enters.length)};
}
(async()=>{
  const app=await serve();let b;
  try{
    b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      args:engine==='chromium'?['--no-sandbox']:[]});
    const display=await open(b,app,false,play), keyboard=await open(b,app,true,fallback);
    console.log(JSON.stringify({engine,version:b.version(),built:Boolean(process.env.QA_STATIC_DIR),
      display,keyboard,limits:'Linux software/browser witness only; no hearing, licensing, course credit, device or learner claim.'}));
  }finally{try{await b?.close();}finally{await app.close();}}
})().catch(e=>{console.error(e);process.exitCode=1;});
