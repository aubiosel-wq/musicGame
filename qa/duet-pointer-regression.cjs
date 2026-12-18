const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..')),port=Number(process.env.QA_PORT||41971),origin='http://127.0.0.1:'+port;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const dMark=async(p,id)=>p.evaluate(async id=>{
 const c=document.querySelector('#db-canvas'),r=c.getBoundingClientRect();
 const {markPoint}=await import('/src/duet-blocking-studio-scene.js');
 const [x,y]=markPoint(Math.round(r.width),Math.round(r.height),id);
 return {x:Math.round(r.left+x*r.width/Math.round(r.width)),y:Math.round(r.top+y*r.height/Math.round(r.height)),w:r.width,h:r.height,top:r.top};
},id);
const scrollTop=p=>p.evaluate(()=>Math.round(scrollY));
async function swipe(p,pin){
 const cdp=await p.context().newCDPSession(p);
 const t=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:0}]});
 const before=await scrollTop(p);
 await t('touchStart',pin.x,pin.y); await wait(40);
 for(let i=1;i<=9;i++){await t('touchMove',pin.x,pin.y-12*i);await wait(17);}
 await t('touchEnd');await wait(230);
 await cdp.detach();return [before,await scrollTop(p)];
}
async function pinch(p,pin){
 const cdp=await p.context().newCDPSession(p);
 const mid=pin.x+32;const y=pin.y;
 const t=(type,x1,x2)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x1,y,id:0},{x:x2,y,id:1}]});
 const before=await p.evaluate(()=>visualViewport.scale);
 await t('touchStart',mid-32,mid+32);await wait(38);
 for(let i=1;i<=10;i++){await t('touchMove',mid-32-4*i,mid+32+4*i);await wait(16);}
 await t('touchEnd');await wait(220);
 await cdp.detach();return [before,await p.evaluate(()=>visualViewport.scale)];
}
async function open(b,room,w,mode='standard'){
 const p=await b.newPage({viewport:{width:w,height:w===320?640:900},isMobile:w===320,hasTouch:w===320,forcedColors:mode==='native'?'active':'none',reducedMotion:'reduce'});
 const bad=[];p.on('pageerror',e=>bad.push(e.message));p.on('request',r=>{if(!r.url().startsWith(origin+'/'))bad.push('unexpected '+r.url());});
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 await p.addInitScript(({mode})=>{
  window.trusted=[];
  for(const type of ['pointerdown','pointerup','pointercancel','click'])document.addEventListener(type,e=>{
   if(e.isTrusted&&e.target.tagName==='CANVAS')trusted.push([type,e.pointerType,e.clientX,e.clientY]);
  },true);
  if(mode==='native')HTMLCanvasElement.prototype.getContext=()=>null;
 },{mode});
 const response=await p.goto(origin+'/'+room+'.html');assert.ok(response.ok());
 return {p,bad};
}

const baseline=process.argv.includes('--expect-baseline');
const status=p=>p.evaluate(()=>({
 roles:[...document.querySelectorAll('#db-marks button')].map(e=>e.textContent),
 entry:document.querySelector('#db-entry').value,
 grade:document.querySelector('#db-result').dataset.passed??null,
 result:document.querySelector('#db-result').textContent,
 issues:[...document.querySelectorAll('#db-feedback li')].map(e=>e.textContent)
}));
const isOpening=(data,code)=>new RegExp(' · '+code+'$').test(data.roles[0]);
const duet=(b,w,mode='standard')=>open(b,'duet-blocking-studio',w,mode);
async function fullGuide(p){
 const mark=p.locator('#db-marks button'),point=(key)=>p.locator('#db-floor [data-key="'+key+'"]');
 for(const [i,id] of ['L1','L2','C1','L1'].entries()){
  await mark.nth(i).tap();await point(id).tap();
 }
 await p.locator('#db-entry').selectOption('1');
 await p.locator('#db-submit').tap();
 assert.equal((await status(p)).grade,'true');
 await mark.nth(0).tap();
 assert.equal((await status(p)).grade,'true');
 await p.locator('#db-canvas').scrollIntoViewIfNeeded();
}
async function swipeGrade(b){
 const {p,bad}=await duet(b,320);
 await fullGuide(p);
 const before=await status(p);
 assert.ok(isOpening(before,'L1'));
 const pt=await dMark(p,'C2'),scroll=await swipe(p,pt),after=await status(p);
 assert.ok(scroll[1]-scroll[0]>40,JSON.stringify(scroll));
 const gesture=await p.evaluate(()=>trusted.slice());
 assert.ok(gesture.some(e=>e[0]==='pointercancel'));
 assert.ok(!gesture.some(e=>e[0]==='click'));
 if(baseline){assert.ok(isOpening(after,'C2'));assert.equal(after.grade,null);}
 else assert.deepEqual(after,before);
 // Fourteen CSS pixels off center, toward empty space rather than a neighboring mark.
 const edge=await dMark(p,'C2');await p.touchscreen.tap(edge.x+14,edge.y);
 const tap=await status(p);
 assert.ok(isOpening(tap,'C2'));assert.equal(tap.grade,null);
 await p.locator('#db-transfer').tap();
 await p.locator('#db-canvas').scrollIntoViewIfNeeded();
 const held=await dMark(p,'R1');
 await p.touchscreen.tap(held.x,held.y);
 const transfer=await status(p);
 assert.ok(isOpening(transfer,'R1'));
 assert.ok(await p.locator('#db-hint').isHidden());
 assert.deepEqual(bad,[]);await p.close();
 return {scroll,gesture,before,after,edge:[edge.x+14,edge.y],tap,transfer};
}
async function pinchTap(b){
 const {p,bad}=await duet(b,320);
 const pt=await dMark(p,'C2'),before=await status(p),scales=await pinch(p,pt),after=await status(p);
 const gesture=await p.evaluate(()=>trusted.slice());
 if(baseline){assert.equal(scales[1],1);assert.ok(isOpening(after,'C2'));}
 else{assert.ok(scales[1]>1.2,JSON.stringify(scales));assert.deepEqual(after,before);assert.ok(gesture.some(e=>e[0]==='pointercancel'));}
 const ptAfter=await dMark(p,'C3');
 const vv=await p.evaluate(()=>({l:visualViewport.offsetLeft,t:visualViewport.offsetTop,s:visualViewport.scale,w:visualViewport.width,h:visualViewport.height}));
 const x=Math.round(ptAfter.x-vv.l),y=Math.round(ptAfter.y-vv.t);
 assert.ok(x>=0&&x<vv.w&&y>=0&&y<vv.h,JSON.stringify({x,y,vv,ptAfter}));
 await p.touchscreen.tap(x,y);
 const chosen=await status(p),last=await p.evaluate(()=>trusted.at(-1));
 assert.ok(isOpening(chosen,'C3'),JSON.stringify({chosen,vv,last,ptAfter,x,y}));
 assert.ok(Math.abs(last[2]-ptAfter.x)<=1&&Math.abs(last[3]-ptAfter.y)<=1,JSON.stringify({last,ptAfter}));
 if(!baseline)assert.ok(await p.evaluate(()=>visualViewport.scale)>1.2);
 assert.deepEqual(bad,[]);await p.close();
 return {scales,gesture,before,after,zoomedTap:{css:[x,y],layout:[ptAfter.x,ptAfter.y],last,chosen}};
}
async function mouseCross(b){
 const {p,bad}=await duet(b,1440);
 const a=await dMark(p,'L2'),z=await dMark(p,'R2'),before=await status(p);
 await p.mouse.move(a.x,a.y);await p.mouse.down();
 const down=await status(p);
 await p.mouse.move(z.x,z.y,{steps:8});await p.mouse.up();
 const cross=await status(p);
 if(baseline){assert.ok(isOpening(down,'L2'));assert.ok(isOpening(cross,'L2'));}
 else{assert.deepEqual(down,before);assert.deepEqual(cross,before);}
 const center=await dMark(p,'C2');
 // Excursion and return to the same hit area are still a drag.
 await p.mouse.move(center.x,center.y);await p.mouse.down();
 await p.mouse.move(center.x+45,center.y,{steps:6});await p.mouse.move(center.x+3,center.y,{steps:6});await p.mouse.up();
 const returnDrag=await status(p);
 if(baseline)assert.ok(isOpening(returnDrag,'C2'));else assert.deepEqual(returnDrag,before);
 // A small ordinary pointer tremor before release still selects the same mark.
 await p.mouse.move(z.x,z.y);await p.mouse.down();await p.mouse.move(z.x+3,z.y+3);await p.mouse.up();
 const same=await status(p);assert.ok(isOpening(same,'R2'));
 assert.deepEqual(bad,[]);await p.close();
 return {from:[a.x,a.y],to:[z.x,z.y],down,cross,returnDrag,same};
}
(async()=>{
 const host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});
 let b;
 try{
  await once(host.stdout,'data');
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage','--mute-audio']});
  console.log(JSON.stringify({browser:b.version(),baseline,swipe:await swipeGrade(b),pinch:await pinchTap(b),desktop:await mouseCross(b)},null,2));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
