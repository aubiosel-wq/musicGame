const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const root=require('node:path').resolve(__dirname,'..');
const port=Number(process.env.QA_PORT||4631),url='http://127.0.0.1:'+port+'/learning-atlas.html';
const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'}),wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  for(let i=0;i<40;i++){try{if((await fetch(url)).ok)break}catch{}await wait(55);}
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  for(const [width,height,disabled] of [[320,568,true],[390,650,false],[1440,900,false]]){
   const p=await b.newPage({viewport:{width,height},reducedMotion:'reduce',hasTouch:width<400,forcedColors:disabled?'active':'none'});
   const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
   if(disabled)await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
   await p.goto(url);
   const box=p.locator('#atlas-specialist-panel'),select=p.getByLabel('按专业方向选择');
   assert.equal(await select.locator('option').count(),9);
   assert.match(await p.locator('#atlas-count').innerText(),/登记/);
   const storage=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('overtone-atlas-v1')||'{}'));
   assert.deepEqual(await storage(),{});
   await box.locator('summary').focus();await p.keyboard.press('Enter');
   await select.selectOption('S03');assert.match(await p.locator('#atlas-specialist-aim').textContent(),/新材料/);
   const preview=p.getByRole('button',{name:'预览 延留音对位工坊'});
   assert.equal(await preview.count(),1);await preview.focus();await p.keyboard.press('Enter');
   assert.equal(await p.evaluate(()=>document.activeElement.id),'atlas-room');
   assert.match(await p.locator('#atlas-sector').innerText(),/S03 专业试点/);
   assert.match(await p.locator('#atlas-objective').innerText(),/延留.*逐级/);
   assert.deepEqual(await storage(),{});
   await p.locator('#atlas-search').fill('S03 延留');
   assert.equal(await p.locator('#atlas-search-results li').count(),1);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   await p.getByRole('link',{name:'进入 延留音对位工坊（专业试点）'}).click();
   await p.waitForURL('**/suspension-workshop.html');
   assert.deepEqual((await storage()).visits,['suspension-workshop']);
   assert.deepEqual(errors,[]);
   await p.close();
  }
  console.log(JSON.stringify({inputs:['320 forced-colors/no Canvas keyboard','390 responsive browser','1440 desk'],tracks:8,
   verifiedRealPilotNavigation:true,previewsAreNotVisits:true,subjectSearch:true,addedAchievement:false}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
