const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events');
(async()=>{
 const root=require('node:path').resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4791),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});let browser;
 try{
  await once(host.stdout,'data');browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const summary=[],steps=['contour-relay','tie-engraving','arrangement-atelier'];
  for(const [w,h]of [[320,568],[390,650],[1440,900]])for(let count=0;count<=3;count++){
   const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:'reduce',forcedColors:w===320&&count===2?'active':'none'});
   await p.addInitScript(({count,steps})=>{
    if(count)sessionStorage.setItem('overtone-showcase-journey-v1',JSON.stringify({token:'0123456789abcdef01234567',done:steps.slice(0,count)}));
   },{count,steps});
   await p.goto('http://127.0.0.1:'+port+'/showcase-journey.html');
   const target=p.locator(count===0?'#sj-start':count===3?'#sj-progress':'#sj-enter');
   const rect=await target.boundingBox(),map=await p.locator('.sj-map').boundingBox(),panel=await p.locator('.sj-current').boundingBox();
   assert.ok(rect.y>=0&&rect.y+rect.height<=h);
   assert.equal(await p.evaluate(()=>innerWidth-document.documentElement.scrollWidth),0);
   const status=p.getByRole('status');assert.match(await status.textContent(),new RegExp(count+' / 3'));
   assert.equal(await status.getAttribute('aria-atomic'),'true');
   const order=await p.locator('.sj-layout').evaluate(el=>el.firstElementChild.classList.contains('sj-current'));
   assert.equal(order,true);
   if(w<900)assert.ok(panel.y+panel.height<=map.y);else assert.ok(map.x+map.width<=panel.x);
   await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('href')),'/learning-atlas.html');
   await p.keyboard.press('Tab');
   if(count===3){
     assert.equal(await p.evaluate(()=>document.activeElement.id),'sj-soundcheck');
     const optional=await p.locator('#sj-soundcheck').boundingBox();
     assert.ok(optional.y>=0&&optional.y+optional.height<=h);
     assert.equal(await p.locator('#sj-soundcheck').getAttribute('href'),'/showcase-soundcheck.html');
   }
   else {
    assert.equal(await target.evaluate(el=>el===document.activeElement),true);
    assert.equal(await target.evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
    assert.equal(await target.evaluate(el=>el.contains(document.elementFromPoint(el.getBoundingClientRect().x+el.getBoundingClientRect().width/2,el.getBoundingClientRect().y+el.getBoundingClientRect().height/2))),true);
   }
   if(process.env.SHOWCASE_CAPTURE_DIR) await p.screenshot({path:process.env.SHOWCASE_CAPTURE_DIR+'/action-first-'+count+'-'+w+'x'+h+'.png'});
   if(count===0){
    await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(()=>document.activeElement.id),'sj-enter');
    const after=await p.locator('#sj-enter').boundingBox();
    assert.equal(await p.evaluate(()=>scrollY),0);
    assert.ok(after.y+after.height<=h);
   }
   summary.push({width:w,height:h,done:count,y:[Math.round(rect.y),Math.round(rect.y+rect.height)],status:await status.textContent(),forced:w===320&&count===2});
   await p.close();
  }
  console.log(JSON.stringify({scope:'viewport geometry for four isolated state fixtures; separate real journey regression',nativeOrder:true,focusVisible:true,desktopMapPreserved:true,summary},null,2));
 } finally {await browser?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
