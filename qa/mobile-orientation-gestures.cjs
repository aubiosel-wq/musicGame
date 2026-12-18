/* Exact tracked source A/B. Trusted orientation + two-finger CDP gestures, not CSS viewport screenshots. */
const assert=require('node:assert/strict'),{chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url');
const root=resolve(process.env.QA_SOURCE_ROOT||resolve(__dirname,'..'));
const before=process.env.QA_ORIENTATION_BASE?resolve(process.env.QA_ORIENTATION_BASE):null;
const out=process.env.CAPTURE_DIR?resolve(process.env.CAPTURE_DIR):null;if(out)fs.mkdirSync(out,{recursive:true});
const modes=(process.env.VARIANTS||(before?'base,after':'after')).split(',');
const dirFor=tag=>tag==='base'?before:root;
const include=new Set((process.env.ROOMS||'early,history,showcase').split(','));
const read=(name,src='base')=>import(pathToFileURL(resolve(dirFor(src)||root,'src',name+'.js')).href);
const vv=(p)=>p.evaluate(()=>({width:innerWidth,height:innerHeight,scale:visualViewport.scale,
 offset:[visualViewport.offsetLeft,visualViewport.offsetTop],visual:[visualViewport.width,visualViewport.height],
 orientation:screen.orientation.type,angle:screen.orientation.angle,scroll:[scrollX,scrollY],
 focus:document.activeElement?.id||document.activeElement?.getAttribute('data-seat')||null,
 widthDoc:document.documentElement.scrollWidth,documentId:gestureAudit.doc}));
const pointEq=(a,b,t=1.6)=>assert.ok(Math.abs(a-b)<t,JSON.stringify([a,b,t]));
async function main(){
 const [SJ,EF,EFS,HM,HS,CR,TE,TES]=await Promise.all(['showcase-journey-scene','early-field-model','early-field-scene','historical-argument-model','historical-argument-scene','contour-relay-model','tie-engraving-model','tie-engraving-scene'].map(name=>read(name)));
 async function variant(tag,i){
  const dir=dirFor(tag),port=+(process.env.QA_PORT||4880)+i,origin='http://127.0.0.1:'+port;
  const proc=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:dir});
  let browser;
  try{
   await once(proc.stdout,'data');browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
   async function pageCase(slug,go=true){
    const p=await browser.newPage({viewport:{width:390,height:640},deviceScaleFactor:2,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
    const cdp=await p.context().newCDPSession(p),errors=[],loads=[],external=[];
    await p.route('**/*',r=>{
     const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.origin);return r.abort();}
     loads.push(u.pathname);return r.continue();
    });
    p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});
    await p.addInitScript(()=>{
     const a=window.gestureAudit={doc:String(performance.timeOrigin)+'-'+Math.random(),touch:[],orient:[],windowResize:[],visualResize:[]};
     for(const n of ['touchstart','touchmove','touchend','pointerdown','pointerup','pointercancel','click'])document.addEventListener(n,e=>{
      if(e.isTrusted)a.touch.push([n,e.target.id||e.target.tagName,e.clientX??null,e.clientY??null,e.touches?.length??null]);},{passive:true,capture:true});
     screen.orientation.addEventListener('change',()=>a.orient.push([screen.orientation.type,screen.orientation.angle]));
     addEventListener('resize',()=>a.windowResize.push([innerWidth,innerHeight]));
     visualViewport.addEventListener('resize',()=>a.visualResize.push([visualViewport.width,visualViewport.height,visualViewport.scale]));
    });
    async function rotate(landscape){
     const width=landscape?844:390,height=landscape?390:640,type=landscape?'landscapePrimary':'portraitPrimary',angle=landscape?90:0;
     await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,screenWidth:width,screenHeight:height,deviceScaleFactor:2,mobile:true,screenOrientation:{type,angle}});
     if(p.url().startsWith(origin)){
      await p.waitForFunction(({width,height,angle})=>innerWidth===width&&innerHeight===height&&screen.orientation.angle===angle,{width,height,angle});
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     }
    }
    await rotate(false);
    if(go)await p.goto(origin+'/'+slug+'.html');
    async function photo(k){if(out)await p.screenshot({path:resolve(out,tag+'-'+slug+'-'+k+'.png')});}
    async function touch(start,changes=[]){
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:start});
     for(const points of changes){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points});await p.waitForTimeout(15);}
     await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(90);
    }
    const domRect=loc=>loc.evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};});
    const pans=[];
    async function target(selector,local=null){
     const loc=p.locator(selector);
     await loc.evaluate(e=>e.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));
     await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     let a;
     for(let attempt=0;attempt<6;attempt++){
      const r=await domRect(loc),z=await vv(p);
      const [cx,cy]=local?local(r):[r.x+r.width/2,r.y+r.height/2];
      a={x:cx-z.offset[0],y:cy-z.offset[1],cx,cy,rect:r,z};
      if(a.x>=4&&a.x<=z.visual[0]-4&&a.y>=4&&a.y<=z.visual[1]-4)break;
      assert.ok(z.scale>1.01,JSON.stringify([selector,a]));
      // Pan the zoomed visual viewport with the real input path, not scrollBy or clipping.
      const [vw,vh]=z.visual,axis=a.x<4||a.x>vw-4?0:1;
      const delta=axis===0?(a.x<4?1:-1)*Math.min(65,vw*.32):(a.y<4?1:-1)*Math.min(65,vh*.29);
      const x=Math.max(9,Math.min(vw-9,r.x+r.width/2-z.offset[0])),y=Math.max(10,Math.min(vh-10,r.y+r.height/2-z.offset[1]));
      const anchor=[Math.max(Math.abs(axis===0?delta:0)+8,Math.min(vw-Math.abs(axis===0?delta:0)-8,x)),
       Math.max(Math.abs(axis===1?delta:0)+8,Math.min(vh-Math.abs(axis===1?delta:0)-8,y))];
      const d=n=>[{x:anchor[0]+(axis===0?delta*n:0),y:anchor[1]+(axis===1?delta*n:0),id:1}];
      await touch(d(0),Array.from({length:12},(_,j)=>d((j+1)/12)));
      await p.waitForTimeout(140);
      const end=await vv(p);
      pans.push({selector,axis,from:z.offset,to:end.offset,scrollFrom:z.scroll,scrollTo:end.scroll});
     }
     assert.ok(await loc.evaluate((e,[x,y])=>e.contains(document.elementFromPoint(x,y)),[a.cx,a.cy]),JSON.stringify([selector,a]));
     return a;
    }
    async function tap(selector,local){
     const a=await target(selector,local);
     assert.ok(a.x>0&&a.x<a.z.visual[0]&&a.y>0&&a.y<a.z.visual[1],JSON.stringify([selector,a]));
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:a.x,y:a.y,id:1}]});
     const last=await p.evaluate(()=>gestureAudit.touch.filter(v=>v[0]==='pointerdown').at(-1));
     assert.ok(last,JSON.stringify([selector,a]));pointEq(last[2],a.cx);pointEq(last[3],a.cy);
     await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     await p.waitForTimeout(95);
     return [a.cx,a.cy];
    }
    async function pinch(selector,direction=1){
     const loc=p.locator(selector);await loc.evaluate(e=>e.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));
     await p.waitForTimeout(100);
     const before=await vv(p),r=await domRect(loc),[vw,vh]=before.visual;
     const midX=r.x+r.width/2-before.offset[0],midY=r.y+r.height/2-before.offset[1];
     const margin=Math.min(105,vw*.45),x=Math.max(margin,Math.min(vw-margin,midX)),y=Math.max(30,Math.min(vh-30,midY));
     const prior=await p.evaluate(()=>gestureAudit.touch.length);
     const run=d=>[{x:x-d,y,id:1},{x:x+d,y,id:2}];
     const large=Math.min(82,x-6,vw-x-6),small=Math.min(18,large*.29);
     const step=n=>run(direction>0?small+n*(large-small)/16:large-n*(large-small)/16);
     await touch(step(0),Array.from({length:16},(_,i)=>step(i+1)));
     await p.waitForTimeout(180);
     const after=await vv(p),signals=await p.evaluate(i=>gestureAudit.touch.slice(i),prior);
     assert.ok(signals.some(x=>x[0]==='touchstart'&&x[4]===2),JSON.stringify(signals));
     return {before:before.scale,after:after.scale,canceled:signals.some(x=>x[0]==='pointercancel'),two:signals.filter(x=>x[4]===2).length,
      target:signals.find(x=>x[0]==='pointerdown')?.[1]};
    }
    async function unzoom(selector){
     let z=await vv(p);
     for(let i=0;i<6&&z.scale>1.015;i++){await pinch(selector,-1);z=await vv(p);}
     assert.ok(Math.abs(z.scale-1)<=.025,JSON.stringify(z));return z;
    }
    async function scrollSwipe(selector){
     const loc=p.locator(selector);await loc.evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));await p.waitForTimeout(180);
     const r=await loc.boundingBox(),z=await vv(p),x=(r.x+r.width*.36-z.offset[0])*z.scale,y=Math.min(z.height-20,(r.y+r.height*.75-z.offset[1])*z.scale);
     const start=z.scroll[1];await touch([{x,y,id:1}],Array.from({length:11},(_,i)=>[{x,y:y-(i+1)*8,id:1}]));
     await p.waitForTimeout(250);const end=(await vv(p)).scroll[1];
     assert.ok(end>start+20,JSON.stringify([selector,start,end]));return {start,end};
    }
    async function done(){
     const audit=await p.evaluate(()=>gestureAudit);
     assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
     await p.close();return {orientationEvents:audit.orient,resizeEvents:audit.windowResize,visualResize:audit.visualResize.length,pans,requests:[...new Set(loads)].sort(),errors,external};
    }
    return {p,cdp,rotate,photo,touch,tap,target,pinch,unzoom,scrollSwipe,done};
   }
   const output={};
   if(include.has('early')){
    const q=await pageCase('early-field'),p=q.p;
    const status=()=>p.evaluate(()=>({seat:+document.querySelector('#ef-seats [aria-pressed=true]').dataset.seat,far:document.querySelector('[data-wall=far]').value,
      table:[...document.querySelectorAll('#ef-paths tr')].map(e=>e.innerText),mode:document.querySelector('#ef-canvas').dataset.depth}));
    const canvas='#ef-canvas';
    const pick=(which,i)=>q.tap(canvas,r=>{
      const a=EFS.fieldLayout(Math.round(r.width),Math.round(r.height),EF.LABS.transfer);
      const s=which==='seat'?a.seatPads[i]:a.wallPads.find(x=>x.id==='far'),xy=s.p??[s.x+s.w/2,s.y+s.h/2];
      return [r.x+xy[0],r.y+xy[1]];
    });
    await q.tap('#ef-transfer');await pick('seat',1);await pick('far');
    const original=await status(),identity=(await vv(p)).documentId;
    assert.equal(original.seat,1);assert.equal(original.far,'panel');
    await p.locator('#ef-seats [data-seat="1"]').focus();
    await q.rotate(true);const landscape=await vv(p);
    assert.equal(landscape.documentId,identity);assert.equal(landscape.focus,'1');assert.deepEqual(await status(),original);
    await pick('seat',2);const prior=await status();assert.equal(prior.seat,2);await q.photo('landscape');
    await q.rotate(false);assert.equal((await vv(p)).documentId,identity);assert.deepEqual(await status(),prior);
    const g=await q.pinch(canvas),afterGrip=await status();assert.deepEqual(afterGrip,prior);
    const expected=tag==='after';assert.equal(g.after>1.04,expected);assert.equal(g.canceled,expected);assert.equal(g.target,'ef-canvas');
    await pick('far');const changed=await status();assert.equal(changed.far,'felt');assert.equal(changed.seat,2);
    assert.deepEqual(changed.table.filter((_,i)=>i!==prior.table.findIndex(x=>x.startsWith('前墙'))),prior.table.filter(x=>!x.startsWith('前墙')));
    await q.photo('pinch-after-wall');if(expected)await q.unzoom(canvas);
    const swipe=await q.scrollSwipe(canvas);assert.equal((await vv(p)).documentId,identity);
    output.early={g,landscape,prior,changed,swipe,audit:await q.done()};
    if(out)fs.writeFileSync(resolve(out,tag+'-early.json'),JSON.stringify(output.early,null,2));
   }
   if(include.has('history')){
    const q=await pageCase('historical-argument'),p=q.p,item=HM.DOSSIERS.guide,canvas='#ha-canvas';
    const choice=()=>p.evaluate(()=>({source:document.querySelector('[data-source][aria-pressed=true]').dataset.source,
      index:+document.querySelector('[data-cell][aria-pressed=true]').dataset.cell,stamp:document.querySelector('#ha-ledger [data-role] small').textContent}));
    const pick=(src,index)=>q.tap(canvas,r=>{
     const u=HS.projectCells(r.width,r.height,item).find(x=>x.source===src&&x.index===index);
     return [r.x+u.x,r.y+u.y];
    });
    await pick('score-a',1);
    assert.equal((await choice()).index,1);
    const note=HM.materialCell(item,'score-a',1);assert.equal(note.kind,'note');
    await p.locator('#ha-kind').selectOption('note');await p.locator('#ha-midi').fill(String(note.midi));await q.tap('#ha-pin');
    assert.match(await p.locator('#ha-pin-status').textContent(),/^已放入/);
    const original=await choice(),identity=(await vv(p)).documentId;
    await p.locator('#ha-kind').focus();await q.rotate(true);const landscape=await vv(p);
    assert.equal(landscape.documentId,identity);assert.equal(landscape.focus,'ha-kind');assert.deepEqual(await choice(),original);
    await pick('score-b',2);assert.equal((await choice()).index,2);assert.equal((await choice()).source,'score-b');
    await q.photo('landscape');await q.rotate(false);
    const prior=await choice();assert.equal(prior.stamp,original.stamp);assert.equal((await vv(p)).documentId,identity);
    const g=await q.pinch(canvas),afterGrip=await choice();
    const expected=tag==='after';assert.equal(g.after>1.04,expected);assert.equal(g.canceled,expected);assert.equal(g.target,'ha-canvas');
    // The baseline may feed unclaimed two-finger pointer releases into scene selection.
    if(expected)assert.deepEqual(afterGrip,prior);
    assert.equal(afterGrip.stamp,original.stamp);
    await pick('score-a',4);const post=await choice();assert.equal(post.index,4);assert.equal(post.source,'score-a');
    assert.equal(post.stamp,original.stamp);
    await q.photo('pinch-after-pick');if(expected)await q.unzoom(canvas);
    const swipe=await q.scrollSwipe(canvas);assert.equal((await vv(p)).documentId,identity);
    output.history={g,landscape,prior,afterGrip,post,swipe,audit:await q.done()};
    if(out)fs.writeFileSync(resolve(out,tag+'-history.json'),JSON.stringify(output.history,null,2));
   }
   if(include.has('showcase')){
    const q=await pageCase('showcase-journey'),p=q.p;
    const pick=i=>q.tap('#sj-canvas',r=>{const x=SJ.showcaseTargets(Math.round(r.width),Math.round(r.height))[i];return [r.x+x.px,r.y+x.py];});
    const active=()=>p.locator('#sj-steps button[aria-pressed=true]').getAttribute('data-stop');
    const progress=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('overtone-showcase-journey-v1')));
    const old=(await vv(p)).documentId;
    await pick(1);assert.equal(await active(),'1');
    await p.locator('#sj-start').focus();await q.rotate(true);const landscape=await vv(p);
    assert.equal(landscape.documentId,old);assert.equal(landscape.focus,'sj-start');assert.equal(await active(),'1');
    await pick(2);assert.equal(await active(),'2');await q.rotate(false);assert.equal((await vv(p)).documentId,old);
    const g=await q.pinch('#sj-canvas');assert.ok(g.after>1.04&&g.canceled);assert.equal(await active(),'2');
    await pick(0);assert.equal(await active(),'0');await q.photo('pinch-after-pick');
    await q.unzoom('#sj-canvas');await q.tap('#sj-start');
    const token=(await progress()).token;
    await q.tap('#sj-enter');await p.waitForURL('**/contour-relay.html?showcase='+token);
    async function solveContour(c){
     await p.locator('#cr-group').press('Enter');
     await p.waitForFunction(()=>document.querySelector('#cr-progress').textContent.includes('3/3 条'),{},{timeout:13000});
     for(const [i,row] of CR.IDS.entries()){
      await p.locator('#cr-lanes button').nth(i).press('Enter');
      const ns=c.offsets[row];
      for(let k=0;k<5;k++){await p.locator('[data-edge="'+k+'"]').focus();await p.keyboard.press(ns[k+1]===ns[k]?'0':ns[k+1]>ns[k]?'ArrowUp':'ArrowDown');}
     }
     await p.locator('#cr-match').selectOption(c.good);await p.locator('#cr-submit').press('Enter');
    }
    await solveContour(CR.CASES[0]);await p.locator('#cr-transfer').press('Enter');await solveContour(CR.CASES[1]);
    assert.deepEqual((await progress()).done,['contour-relay']);
    const returnTo='#showcase-return a',crDoc=(await vv(p)).documentId;
    await p.locator(returnTo).focus();await q.rotate(true);
    assert.equal((await vv(p)).documentId,crDoc);assert.match(await p.locator(returnTo).getAttribute('href'),/showcase-journey/);
    await q.photo('landscape-return');
    await q.tap(returnTo);await p.waitForURL('**/showcase-journey.html');
    assert.match(await p.locator('#sj-progress').textContent(),/1 \/ 3/);
    await q.tap('#sj-enter');await p.waitForURL('**/tie-engraving.html?showcase='+token);
    const tw=async c=>{
     for(const row of TE.targetSegments(c)){
      await q.tap('#te-canvas',r=>{const x=TES.tieTargets(Math.round(r.width),Math.round(r.height),c)[row.at];return [r.x+x.px,r.y+x.py];});
      assert.equal(await p.locator('#te-slot').inputValue(),String(row.at));
      await p.locator('#te-length').selectOption(String(row.length));await p.locator('#te-tie').setChecked(row.tie);await p.locator('#te-write').press('Enter');
     }
     await p.locator('#te-submit').press('Enter');assert.equal(await p.locator('#te-result').getAttribute('data-state'),'pass');
    };
    await tw(TE.CASES[0]);await p.locator('#te-transfer').press('Enter');const tieDoc=(await vv(p)).documentId;
    await q.rotate(false);assert.equal((await vv(p)).documentId,tieDoc);
    await tw(TE.CASES[1]);assert.deepEqual((await progress()).done,['contour-relay','tie-engraving']);
    await q.tap(returnTo);await p.waitForURL('**/showcase-journey.html');
    assert.match(await p.locator('#sj-progress').textContent(),/2 \/ 3/);
    assert.match(await p.locator('#sj-enter').getAttribute('href'),/arrangement-atelier\.html\?showcase=/);
    output.showcase={g,landscape,returnedWith:(await progress()).done,audit:await q.done()};
   }
   if(out)fs.writeFileSync(resolve(out,tag+'-orientation.json'),JSON.stringify(output,null,2));
   return output;
  }finally{await browser?.close();proc.kill();}
 }
 const results=await Promise.allSettled(modes.map(variant));
 for(const [i,r] of results.entries()){
  if(r.status==='rejected'){console.error(modes[i],r.reason);process.exitCode=1;}
  else console.log(JSON.stringify({variant:modes[i],rooms:Object.fromEntries(Object.entries(r.value).map(([k,v])=>[k,{
   scale:v.g,orientation:v.landscape.orientation,nativeFocus:v.landscape.focus,swipe:v.swipe,
   retained:k==='early'?v.changed.seat:k==='history'?v.post.stamp:v.returnedWith,beforePinch:v.prior?.index,afterPinch:v.afterGrip?.index,
  }]))}));
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
