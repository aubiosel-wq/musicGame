// Trusted browser actions, isolated from the exact rhythm/scoring fixture.
// The lone HTMLElement.click() checks the non-pointer fallback independently.
'use strict';
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {spawn}=require('node:child_process');
const path=require('node:path');
const pw=require('playwright');
const tree=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
const port=+(process.env.QA_PORT||5484),engine=process.env.QA_BROWSER||'chromium';
const origin='http://127.0.0.1:'+port;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function run(browser,index) {
 const p=await browser.newPage({viewport:{width:390,height:850},isMobile:true,hasTouch:true});
 const errors=[],foreign=[];
 try{
  p.on('pageerror',e=>errors.push(String(e)));
  await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():(foreign.push(r.request().url()),r.abort()));
  await p.addInitScript(()=>{
   HTMLCanvasElement.prototype.getContext=()=>null;
   window.mlInputTrace=[];
   for(const type of ['pointerdown','keydown','keyup','click'])
    document.addEventListener(type,e=>{
     if(e.target.id!=='ml-hit')return;
     const value=document.getElementById('ml-count').textContent.match(/\d+/);
     window.mlInputTrace.push({type:e.type,key:e.key,pointer:e.pointerType??null,detail:e.detail,repeat:e.repeat??null,
      trusted:e.isTrusted,canceled:e.defaultPrevented,count:value?Number(value[0]):null});
    });
  });
  await p.goto(origin+'/meter-lock.html');
  const q=k=>p.locator('#ml-'+k),hit=q('hit');
  assert.ok(await q('fallback').isVisible());
  await q('split-3').tap();await q('start').tap();
  await p.waitForFunction(()=>document.getElementById('ml-hit').getAttribute('aria-disabled')==='false');
  const read=async()=>Number((await q('count').textContent()).match(/\d+/)?.[0]);
  const A=async expected=>assert.equal(await read(),expected,JSON.stringify(await p.evaluate(()=>window.mlInputTrace)));
  await A(0);
  await hit.tap();await A(1);
  await hit.focus();
  // Vary the input scheduling without changing simulated grading timestamps or tolerances.
  if(index%4)await delay(index%4*9);
  await p.keyboard.press('Space',{delay:index%2?23:0});
  await A(2);
  await p.keyboard.press('Enter');await A(3);
  await p.keyboard.down('Space');await A(4);
  await p.keyboard.down('Space');await A(4); // repeat: not a new strike
  await p.keyboard.up('Space');await A(4);
  await p.keyboard.press('Space');await A(5); // separate strike, no cooldown
  await hit.click();await A(6); // trusted mouse click is already counted at pointerdown
  await hit.evaluate(e=>e.click());await A(7); // non-pointer activation is kept
  await p.keyboard.press('Tab'); // unrelated key defaults are not canceled
  const trace=await p.evaluate(()=>window.mlInputTrace);
  const struck=trace.filter(e=>e.trusted&&[' ','Enter'].includes(e.key));
  for(const type of ['keydown','keyup']){
   const events=struck.filter(e=>e.type===type);
   assert.ok(events.length>=4&&events.every(e=>e.canceled),JSON.stringify(struck));
  }
  assert.ok(struck.some(e=>e.repeat&&e.count===4),JSON.stringify(struck));
  assert.ok(trace.some(e=>e.trusted&&e.type==='pointerdown'&&e.pointer==='touch'&&e.count===1));
  assert.ok(trace.some(e=>e.trusted&&e.type==='pointerdown'&&e.pointer==='mouse'&&e.count===6));
  assert.ok(trace.some(e=>!e.trusted&&e.type==='click'&&e.detail===0&&e.count===7));
  assert.ok(trace.some(e=>e.trusted&&e.type==='keydown'&&e.key==='Tab'&&!e.canceled));
  assert.ok(!trace.some(e=>e.trusted&&e.type==='click'&&e.detail===0),JSON.stringify(trace));
  await q('stop').tap();assert.equal(await q('count').textContent(),'');
  assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);
  return {index,count:7,canceledStrikeKeyUps:struck.filter(e=>e.type==='keyup'&&e.canceled).length,
   duplicateReleaseClick:false,repeatIgnored:true,standaloneNonpointerCounted:true};
 }finally{await p.close();}
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});
 let browser;
 try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Meter Lock server exited before ready');})]);
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const rounds=[];
  for(let i=0;i<8;i++)rounds.push(await run(browser,i));
  console.log(JSON.stringify({engine,version:browser.version(),rounds,exactTrustedBrowserInput:true,physicalDevice:false}));
 }finally{await browser?.close();server.kill();}
})().catch(err=>{console.error(err);process.exitCode=1;});
