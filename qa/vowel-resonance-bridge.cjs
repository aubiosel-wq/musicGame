const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5201),base='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#vrb-'+id);
async function init(p,noCanvas=false){
 if(noCanvas)await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const errors=[],outside=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
 assert.equal((await p.goto(base+'/vowel-resonance-bridge.html')).status(),200);
 await $(p)('f2').locator('option').nth(12).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);};
}
async function present(p,key,str){
 await p.waitForFunction(([key,str])=>document.getElementById('vrb-'+key).textContent.includes(str),[key,str]);
}
async function play(p,m,complete){
 const q=$(p);await q('play-'+m).press('Enter');
 await present(p,'audio','正在试听');
 if(complete)await present(p,'audio','播放完毕');
 else await q('stop').press('Escape');
}
async function check(p,expected){
 const q=$(p);await q('check').press('Enter');
 assert.equal(await q('result').getAttribute('data-pass'),expected==null?null:String(expected),await q('result').innerText());
}
async function ear(p){
 await p.addInitScript(()=>{
  const AC=AudioContext;
  window.AudioContext=new Proxy(AC,{construct(K,args,T){
   const ctx=Reflect.construct(K,args,T);window.vrbNativeContext=ctx;return ctx;
  }});
 });
 const q=$(p),ok=await init(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.ok(await q('numeric-panel').isHidden());
 assert.equal(await q('numeric-evidence').innerText(),'');
 await q('axis').selectOption('f2');await q('f2').selectOption('1680');
 for(const m of ['anchor','reference','draft'])await play(p,m,false);
 await check(p,null);await present(p,'result','先分别主动试听');
 await q('play-anchor').press('Enter');await present(p,'audio','正在试听');
 await p.evaluate(()=>window.vrbNativeContext.suspend());
 await present(p,'audio','声音中断');
 await check(p,null); // Scheduling, cancelling and native suspension earn no completed comparison mark.
 for(const m of ['anchor','reference','draft'])await play(p,m,true);
 assert.equal(await q('numeric-evidence').innerText(),'');
 await check(p,true);await present(p,'result','三段已播放完毕');
 await q('f1').selectOption('560');await check(p,null);
 await play(p,'draft',true);await check(p,false); // Even a plausible sounding two-band change cannot satisfy the task.
 assert.ok(await q('transfer').isEnabled());
 await q('transfer').press('Enter');
 assert.equal(await q('f1').inputValue(),'620');assert.equal(await q('f2').inputValue(),'2060');
 assert.equal(await q('numeric-evidence').innerText(),'');
 await q('numeric-toggle').press('Enter');await present(p,'numeric-evidence','390 Hz');
 await q('axis').selectOption('f1');await q('f1').selectOption('390');await check(p,true);await present(p,'result','数字对照');
 await q('guide').press('Enter');await q('transfer').press('Enter');
 assert.ok(await q('numeric-panel').isHidden());
 await q('axis').selectOption('f1');await q('f1').selectOption('390');await check(p,true);
 await present(p,'result','数字对照');
 ok();return {cancelledSamplesNotEvidence:true,realContextInterruptionNotEvidence:true,completeComparisonGate:true,untouchedChamberRequired:true,newRegister:true,numericExposurePersistsAfterSwitch:true};
}
async function native(p){
 const q=$(p),ok=await init(p,true);
 await q('fallback').waitFor();assert.ok(await q('canvas').isHidden());
 await q('muted').check();await q('play-anchor').press('Enter');await present(p,'audio','静音');await check(p,null);
 await q('numeric-toggle').press('Enter');await present(p,'numeric-evidence','1680 Hz');
 await q('axis').selectOption('f2');await q('f2').selectOption('1640');await check(p,true);
 await present(p,'result','数字对照');ok();
 return {nativeExplicitNumericNoAudio:true,gradedAsNumericNotHearing:true};
}
(async()=>{
 const cwd=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd});let b,w;
 try{
  try{await Promise.race([once(host.stdout,'data'),once(host,'exit').then(([n])=>{throw Error('Local server exit: '+n);}),
   new Promise((_,reject)=>{w=setTimeout(()=>reject(Error('Local server did not start')),8000);})]);}
  finally{clearTimeout(w);}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{executablePath:process.env.BROWSER_EXECUTABLE||undefined});
  const p=await b.newPage({viewport:{width:320,height:735},hasTouch:true,reducedMotion:'reduce'});
  const actual=await ear(p);await p.close();
  const n=await b.newPage({viewport:{width:1080,height:850},reducedMotion:'reduce'});
  const fallback=await native(n);await n.close();
  console.log(JSON.stringify({engine,version:b.version(),actual,fallback}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
