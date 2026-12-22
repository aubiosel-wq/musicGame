'use strict';
// Independent native-browser witness for draft-writing scene tiles. A trusted
// click really hits the painted canvas. The only race injection is a CSS width
// change in capture, before the product handler: no synthetic pointer events,
// forged hit regions, or draft/score writes. This is not an incidence estimate.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {realpath,readFile}=require('node:fs/promises');
const {resolve,extname,sep}=require('node:path');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
const port=Number(process.env.QA_PORT||0);
assert.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const rooms=[
  {room:'sample-fold',p:'sf',height:318,tile:'frequency:700',shifted:'frequency:500',
    redraw:'clock-1800',field:'frequency',old:'700',fresh:'500',
    narrow:178,exactFit:179,fallbackButton:'freq-300',
    draftFields:['frequency','clock'],receiptFields:['state','first','frequency','clock']},
  {room:'release-timeline',p:'rt',height:365,tile:'day-2',shifted:'day-1',
    redraw:'release-7',field:'master',old:'2',fresh:'1',
    narrow:163,exactFit:164,fallbackButton:'day-0',
    draftFields:['master','art','validation','intake','release','decision'],
    receiptFields:['state','first','readiness','dependencies','frontier','decision']},
];
const el=(page,s,id)=>page.locator('#'+s.p+'-'+id);
const same=(a,b,why)=>assert.deepEqual(a,b,why);
async function serve(){
  const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
  const server=createServer(async(req,res)=>{
    if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
    try{
      const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      if(path==='/favicon.ico')return res.writeHead(204).end();
      const file=await realpath(resolve(root,'.'+path));
      if(!file.startsWith(root+sep))return res.writeHead(404).end();
      const body=await readFile(file);
      res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
      res.end(req.method==='HEAD'?undefined:body);
    }catch{if(!res.headersSent)res.writeHead(404);res.end();}
  });
  await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
  return {origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(yes=>server.close(yes))};
}
function observe({p,height,noCanvas}){
  const q=window.sceneWriteQA={touches:[],clicks:[],keys:[],audioCalls:0};
  document.addEventListener('pointerdown',e=>{
    if(e.isTrusted&&e.pointerType==='touch')q.touches.push(e.target.id);
  },true);
  document.addEventListener('click',e=>{
    if(e.isTrusted)q.clicks.push(e.target.id);
  },true);
  document.addEventListener('keydown',e=>{
    if(e.isTrusted&&e.key==='Enter')q.keys.push(e.target.id);
  },true);
  for(const name of ['AudioContext','webkitAudioContext','Audio']){
    const Original=window[name];
    if(Original)window[name]=class extends Original {constructor(...args){super(...args);q.audioCalls++;}};
  }
  for(const [proto,methods] of [[window.AudioBufferSourceNode?.prototype,['start','stop']],
                               [window.HTMLMediaElement?.prototype,['play','pause']]]){
    for(const method of methods){
      const invoke=proto?.[method];
      if(invoke)proto[method]=function(...args){q.audioCalls++;return invoke.apply(this,args);};
    }
  }
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  else document.addEventListener('DOMContentLoaded',()=>{
    const c=document.getElementById(p+'-stage');
    Object.assign(c.style,{width:'280px',height:height+'px',maxWidth:'none',boxSizing:p==='sf'?'content-box':'border-box'});
  },{once:true});
}
async function open(browser,app,s,noCanvas,task){
  const context=await browser.newContext({viewport:{width:noCanvas?320:1366,height:850},hasTouch:!noCanvas,
    reducedMotion:'reduce',serviceWorkers:'block'});
  const faults=[];
  try{
    const page=await context.newPage();
    page.setDefaultTimeout(4500);
    page.on('pageerror',e=>faults.push(e.message));
    page.on('console',m=>{if(m.type()==='error')faults.push(m.text());});
    page.on('response',r=>{if(r.status()>=400)faults.push(r.status()+' '+r.url());});
    await context.route('**/*',route=>{
      const request=route.request();
      if(['GET','HEAD'].includes(request.method())&&new URL(request.url()).origin===app.origin)return route.continue();
      faults.push(request.method()+' '+request.url());return route.abort();
    });
    await page.addInitScript(observe,{p:s.p,height:s.height,noCanvas});
    assert.equal((await page.goto(app.origin+'/'+s.room+'.html')).status(),200);
    await el(page,s,'draft').waitFor();
    const result=await task(page);
    same(faults,[],'runtime or request failures');
    return result;
  }finally{await context.close();}
}
async function state(page,s){
  return page.evaluate(({p,draftFields,receiptFields})=>{
    const get=id=>document.getElementById(p+'-'+id);
    const fields=(node,keys)=>Object.fromEntries(keys.map(k=>[k,node?.dataset[k]??'']));
    const rows=get('rows');
    return {caseId:get('main').dataset.case,task:get('stage').dataset.selected??'',
      draft:fields(get('draft'),draftFields),receipt:fields(get('receipt'),receiptFields),
      audio:fields(get('audio'),['state','kind','heard']),audioCalls:window.sceneWriteQA.audioCalls,
      spans:rows?[...rows.querySelectorAll('tr')].map(t=>[t.dataset.task,t.dataset.start,t.dataset.end]):[]};
  },s);
}
async function waitProjection(page,s,w,old=null){
  await page.waitForFunction(({p,w,old})=>{
    const c=document.getElementById(p+'-stage'),r=c.getBoundingClientRect();
    const middle=JSON.parse(c.dataset.targets||'[]').find(t=>
      p==='sf'?t.kind==='frequency'&&t.value===500:t.id==='task-master');
    // Both these landmarks are centered in the CSS box. Checking the actual
    // projection as well as rect width avoids a mixed-frame read on WebKit.
    return !c.hidden&&r.width===w&&c.dataset.targets!==old&&Math.abs(middle?.x-w/2)<.01;
  },{p:s.p,w,old});
}
async function projection(page,s){
  const live=await el(page,s,'stage').evaluate(c=>{
    const {left,top,width,height}=c.getBoundingClientRect();
    return {left,top,width,height,raw:c.dataset.targets||'[]'};
  });
  live.tiles=JSON.parse(live.raw).map(t=>({...t,key:t.id??t.kind+':'+t.value}));
  assert.ok(live.tiles.length>0,'no displayed tiles');
  same(new Set(live.tiles.map(t=>t.key)).size,live.tiles.length,'duplicate tile identities');
  for(const [i,t] of live.tiles.entries()){
    assert.ok([t.x,t.y,t.w,t.h].every(Number.isFinite)&&t.w>=44&&t.h>=44&&
      t.x-t.w/2>=0&&t.y-t.h/2>=0&&t.x+t.w/2<=live.width&&t.y+t.h/2<=live.height,
    'undersized or out-of-bounds tile at '+live.width+'px: '+JSON.stringify(t));
    for(const u of live.tiles.slice(0,i))
      assert.ok(Math.abs(t.x-u.x)>=(t.w+u.w)/2||Math.abs(t.y-u.y)>=(t.h+u.h)/2,
        'overlapping tiles '+t.key+' and '+u.key);
  }
  return live;
}
const contains=(t,x,y)=>x>=t.x-t.w/2&&x<t.x+t.w/2&&y>=t.y-t.h/2&&y<t.y+t.h/2;
const locate=(r,x,y)=>r.tiles.filter(t=>contains(t,x,y)).map(t=>t.key);
async function tap(page,s,dx,dy){
  const node=el(page,s,'stage');
  await node.scrollIntoViewIfNeeded();
  const {x,y}=await node.boundingBox();
  const counts=await page.evaluate(()=>[sceneWriteQA.touches.length,sceneWriteQA.clicks.length]);
  await page.touchscreen.tap(x+dx,y+dy);
  const events=await page.evaluate(([a,b])=>[sceneWriteQA.touches.slice(a),sceneWriteQA.clicks.slice(b)],counts);
  same(events,[[s.p+'-stage'],[s.p+'-stage']],'missing one trusted touch and one trusted canvas click');
}
async function resizeInsideClick(page,s){
  await el(page,s,'stage').evaluate(canvas=>{
    window.sceneWriteQA.race=null;
    canvas.addEventListener('click',event=>{
      if(!event.isTrusted)return;
      const before=canvas.getBoundingClientRect(), prior=canvas.dataset.targets;
      canvas.style.width='420px';
      const after=canvas.getBoundingClientRect();
      window.sceneWriteQA.race={before:before.width,after:after.width,
        sameOriginAndHeight:before.left===after.left&&before.top===after.top&&before.height===after.height,
        oldMap:prior,unchangedMap:prior===canvas.dataset.targets,
        x:event.clientX-after.left,y:event.clientY-after.top};
    },{capture:true,once:true});
  });
  const prev=await projection(page,s);
  const hit=prev.tiles.find(t=>t.key===s.tile);
  assert.ok(hit,'no old tile to touch');
  await tap(page,s,hit.x,hit.y);
  const witness=await page.evaluate(()=>sceneWriteQA.race);
  assert.ok(witness&&witness.sameOriginAndHeight&&witness.unchangedMap,'no controlled stale-map overlap');
  same([witness.before,witness.after],[280,420],'unexpected race sizes');
  same(witness.oldMap,prev.raw,'race drew a different hit map before product handled the click');
  same(locate(prev,witness.x,witness.y),[s.tile],'physical input did not uniquely land on the old tile');
  return witness;
}
async function expectWrite(page,s,before,field,value){
  const after=await state(page,s);
  same(after.draft,{...before.draft,[field]:value},'unexpected draft mutation');
  same([after.caseId,after.task,after.audio,after.audioCalls],
    [before.caseId,before.task,before.audio,before.audioCalls],'draft write changed case, task or audio');
  same([after.receipt.state,after.receipt.first],['idle',before.receipt.first],'draft edit created a score or rewrote first receipt');
  if(s.p==='rt'){
    const hours={master:3,art:2,validation:2,intake:2};
    same(after.spans,before.spans.map(span=>span[0]===field?[field,value,String(+value+hours[field])]:span),
      'calendar visual starts/ends not linked to the written wall draft');
  }
}
async function keyboard(page,s,id){
  const button=el(page,s,id);
  const n=await page.evaluate(()=>sceneWriteQA.keys.length);
  await button.press('Enter');
  same(await page.evaluate(n=>sceneWriteQA.keys.slice(n),n),[s.p+'-'+id],'no fresh trusted Enter');
  const b=await button.evaluate(x=>{
    const r=x.getBoundingClientRect(),css=getComputedStyle(x);
    return {native:x.tagName==='BUTTON',focus:x===document.activeElement,
      outline:css.outlineStyle,w:r.width,h:r.height};
  });
  assert.ok(b.native&&b.focus&&b.outline!=='none'&&b.w>=44&&b.h>=44,'no selectable native focus target '+JSON.stringify(b));
}
async function setWidth(page,s,w){
  await el(page,s,'stage').evaluate((c,w)=>{c.style.width=w+'px';},w);
  // Also cause a real parent layout change to exercise the room's redraw path.
  const v=page.viewportSize();
  await page.setViewportSize({width:v.width===1366?1026:1366,height:v.height});
}
async function scenario(page,s){
  // A real case change redraws any previous-sized layout. Returning to the
  // guide keeps its untouched draft and score blank.
  await el(page,s,'transfer').click();
  await el(page,s,'guide').click();
  await waitProjection(page,s,280);
  const initial=await state(page,s);
  same(initial.draft[s.field],'','race must start with an unset field');
  const first=await resizeInsideClick(page,s);
  const afterRace=await state(page,s);
  same(afterRace,initial,s.room+' stale width wrote a blank draft, grade or audio: '+JSON.stringify(afterRace.draft));
  await el(page,s,s.redraw).click();
  await waitProjection(page,s,420,first.oldMap);
  const fresh=await projection(page,s);
  same(locate(fresh,first.x,first.y),[s.shifted],'old point does not occupy the expected different fresh tile');
  const before=await state(page,s);
  await tap(page,s,first.x,first.y);
  await expectWrite(page,s,before,s.field,s.fresh);
  const old=fresh.tiles.find(t=>t.key===s.tile);
  const beforeEdge=await state(page,s);
  // Two pixels inside the left edge limits browser coordinate rounding effects.
  await tap(page,s,old.x-old.w/2+2,old.y);
  await expectWrite(page,s,beforeEdge,s.field,s.old);
  // Repeat with an existing non-idle grade, using normal native controls.
  if(s.p==='sf')await el(page,s,'freq-500').click();
  else{
    for(const [task,day] of [['art',0],['validation',3],['intake',5],['master',1]]){
      await el(page,s,'task-'+task).click();await el(page,s,'day-'+day).click();
    }
    await el(page,s,'keep').click();
  }
  await el(page,s,'submit').click();
  const submitted=await state(page,s);
  assert.notEqual(submitted.receipt.state,'idle','receipt stress case was not actually scored');
  assert.notEqual(submitted.receipt.first,'','missing immutable first receipt');
  await setWidth(page,s,280);
  await waitProjection(page,s,280);
  const second=await resizeInsideClick(page,s);
  same(await state(page,s),submitted,s.room+' stale width overwrote a saved draft or receipt');
  await waitProjection(page,s,420,second.oldMap);
  same(locate(await projection(page,s),second.x,second.y),[s.shifted]);
  // Verify the alternate five-column wide Release Timeline projection as well.
  let wideDays=null;
  if(s.p==='rt'){
    await el(page,s,'transfer').click();await el(page,s,'task-art').click();
    const wide=await projection(page,s);
    const days=wide.tiles.filter(t=>t.key.startsWith('day-'));
    wideDays=days.map(t=>t.key);
    same(wideDays,['day-0','day-1','day-2','day-3','day-4']);
    assert.equal(new Set(days.map(t=>t.y)).size,1,'five days not in the wide single row');
    await el(page,s,'guide').click();
    same(await state(page,s),submitted,'changing case did not restore existing guide state');
  }
  if(s.exactFit){
    await setWidth(page,s,s.exactFit);await waitProjection(page,s,s.exactFit);
    same(Math.min(...(await projection(page,s)).tiles.map(t=>t.w)),44,'exact usable tile width');
  }
  const beforeNarrow=await state(page,s);
  await setWidth(page,s,s.narrow);
  await el(page,s,'fallback').waitFor();
  same(await el(page,s,'stage').getAttribute('data-targets'),'[]','fallback advertises stale hit targets');
  assert.equal(await el(page,s,'stage').isVisible(),false,'undersized canvas not hidden');
  same(await state(page,s),beforeNarrow,'falling back changed saved state');
  await keyboard(page,s,s.fallbackButton);
  await expectWrite(page,s,beforeNarrow,s.field,s.p==='sf'?'300':'0');
  const nativeWrite=await state(page,s);
  await setWidth(page,s,420);
  await waitProjection(page,s,420);
  assert.equal(await el(page,s,'fallback').isVisible(),false,'fallback stayed active after Canvas recovered');
  same(await state(page,s),nativeWrite,'expanding from fallback lost the native-written draft');
  return {room:s.room,staleClickWidths:[first.before,first.after],oldTile:s.tile,shiftedTile:s.shifted,
    witness:[first.x,first.y],blankDraftPreserved:true,scoredDraftAndReceiptPreserved:true,
    freshWrites:[s.fresh,s.old],wideDays,narrowFallbackAt:s.narrow,exactFit:s.exactFit,expandedDraftPreserved:true};
}
async function noCanvas(page,s){
  await el(page,s,'fallback').waitFor();
  assert.equal(await el(page,s,'stage').isVisible(),false);
  same(await el(page,s,'stage').getAttribute('data-targets'),'[]');
  await page.keyboard.press('Tab');
  assert.ok(await page.locator('.'+s.p+'-skip').evaluate(x=>x===document.activeElement),'first Tab did not reach room skip link');
  await page.keyboard.press('Enter');
  assert.ok(await el(page,s,'controls').evaluate(x=>x===document.activeElement),'skip link did not reach native controls');
  await keyboard(page,s,s.redraw);
  const before=await state(page,s);
  await keyboard(page,s,s.fallbackButton);
  await expectWrite(page,s,before,s.field,s.p==='sf'?'300':'0');
}
(async()=>{
  const app=await serve();let browser;
  const rows=[],errors=[];
  try{
    browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      args:engine==='chromium'?['--no-sandbox']:[]});
    for(const s of rooms){
      try{
        const row=await open(browser,app,s,false,p=>scenario(p,s));
        await open(browser,app,s,true,p=>noCanvas(p,s));
        rows.push({...row,noCanvasKeyboard:true});
      }catch(e){errors.push({room:s.room,error:e.stack||String(e)});}
    }
    console.log(JSON.stringify({engine,version:browser.version(),built:Boolean(process.env.QA_STATIC_DIR),rows,errors},null,2));
    assert.equal(errors.length,0,'scene draft-writing touch regressions');
  }finally{try{await browser?.close();}finally{await app.close();}}
})().catch(e=>{console.error(e);process.exitCode=1;});
