const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5207),base='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#oea-'+id);
const example={guide:[55,57,55,57,62,60,55,57,62],transfer:[55,57,55,55,54,55]};
async function load(p,noCanvas){
 if(noCanvas)await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const outside=[],errors=[];
 await p.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
 p.on('pageerror',e=>errors.push(e.message));
 assert.equal((await p.goto(base+'/octave-exchange-atelier.html')).status(),200);
 await p.locator('#oea-slot option').nth(8).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);};
}
async function ink(p,slot,midi,tie=false){
 const q=$(p);await q('tool').selectOption('ink');await q('slot').selectOption(String(slot));
 await q('pitch').selectOption(midi==null?'':String(midi));
 if(await q('tie').isEnabled())await q('tie').selectOption(String(tie));await q('commit').press('Enter');
}
async function action(p,tool,val){const q=$(p);await q('tool').selectOption(tool);await q(tool).selectOption(val);await q('commit').press('Enter');}
async function check(p,pass){const q=$(p);await q('check').press('Enter');assert.equal(await q('result').getAttribute('data-pass'),String(pass),await q('errors').innerText());return q('errors').innerText();}
async function play(p,which,end){
 const q=$(p);await q('play-'+which).press('Enter');
 await p.waitForFunction(()=>document.getElementById('oea-audio').textContent.includes('正在试听'));
 if(end)await p.waitForFunction(()=>document.getElementById('oea-audio').textContent.includes('播放结束'));
}
async function native(p,fallback){
 const q=$(p),done=await load(p,fallback);
 assert.ok(await q('transfer').isDisabled());assert.equal(await q('fallback').isVisible(),fallback);
 assert.equal(await q('canvas').isVisible(),!fallback);assert.equal(await q('score').locator('svg').count(),1);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 await q('commit').scrollIntoViewIfNeeded();
 const controls=await q('commit').evaluate(node=>{const r=node.getBoundingClientRect();return {w:r.width,h:r.height,open:node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};});
 assert.ok(controls.w>=44&&controls.h>=44&&controls.open,JSON.stringify(controls));
 await q('pitch').selectOption('55');
 assert.equal(await q('rows').locator('[data-slot="0"]').getAttribute('data-midi'),null);
 assert.match(await q('selection').innerText(),/未写入/);
 if(!fallback){
  // A trusted key selection in the spatial rail prepares—but never commits—a real written slot.
  await q('canvas').scrollIntoViewIfNeeded();
  await p.waitForFunction(()=>document.getElementById('oea-canvas').width>250);
  await q('canvas').focus();await q('canvas').press('1');await q('canvas').press('ArrowRight');
  assert.match(await q('preview').innerText(),/格 1/);
  await q('canvas').press('Enter');assert.equal(await q('slot').inputValue(),'1');
  assert.equal(await q('rows').locator('[data-midi]').count(),0);
 }
 for(const [i,v] of example.guide.entries())await ink(p,i,v);
 assert.ok(await q('tie').isDisabled(),'no next slot can be tied from the final note');
 assert.match(await check(p,false),/先写入交换路线/);
 await q('play-exchanged').press('Enter');assert.match(await q('audio').innerText(),/尚没有第二版/);assert.ok(await q('stop').isDisabled());
 await action(p,'witness','1');await action(p,'placement','lower-down');
 const wrong=await check(p,false);assert.match(wrong,/原谱：符合/);assert.match(wrong,/还没有形成相反/);
 await q('exchanged').press('Enter');assert.match(await q('score-text').textContent(),/A0 · 原谱格 0–1 · G2/);
 await action(p,'placement','lower-up');
 assert.match(await q('score-text').textContent(),/A0 · 原谱格 0–1 · G4/);
 await ink(p,4,58);
 const sameCount=await check(p,false);
 assert.equal(await q('rows').locator('[data-midi]').count(),9);assert.match(sameCount,/原谱：符合/);assert.match(sameCount,/新低音上方的四度/);
 await ink(p,4,62);await check(p,true);
 await q('part').selectOption('a');
 if(!fallback){
  await play(p,'exchanged',true);await play(p,'original',false);
  await q('exchanged').press('Enter'); // already active view, not a change
  assert.ok(await q('stop').isEnabled());await q('original').press('Enter');
  assert.ok(await q('stop').isDisabled());assert.match(await q('audio').innerText(),/不自动播放/);
 }
 await q('transfer').press('Enter');assert.equal(await q('result').getAttribute('data-pass'),null);
 for(const [i,v] of example.transfer.entries())await ink(p,i,v);
 await action(p,'placement','upper-down');await action(p,'witness','6');await q('exchanged').press('Enter');
 const broken=await check(p,false);assert.match(broken,/原谱：符合/);assert.match(broken,/新低音上方的四度/);
 const a=await q('rows').locator('[data-midi]').count();assert.equal(a,6);
 await ink(p,2,55,true);
 assert.equal(await q('rows').locator('[data-midi]').count(),a);assert.match(await q('score-text').textContent(),/同音跨到下一格，下一格不重起/);
 await q('muted').check();await check(p,true);
 await q('play-exchanged').press('Enter');assert.match(await q('audio').innerText(),/不验证听辨/);assert.ok(await q('stop').isDisabled());
 if(!fallback){
  await q('muted').uncheck();await play(p,'original',false);
  await p.locator('.oea-bar a').first().click();await p.waitForURL(/index.html/);
  await p.goBack();await p.waitForURL(/octave-exchange-atelier.html/);
  assert.ok(await q('stop').isDisabled());assert.doesNotMatch(await q('audio').innerText(),/正在试听/);
 }
 done();
 return {fallback,realKeys:!fallback,validGuide:true,wrongSameCount:9,transferJoined:6,releasesOnHome:!fallback};
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{stdio:['ignore','pipe','inherit']});
 let browser;
 try{
  await once(server.stdout,'data');
  browser=engine==='chromium'?await pw.chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage']}):await pw.webkit.launch();
  const a=await browser.newPage({viewport:{width:320,height:820}}),first=await native(a,false);await a.close();
  const b=await browser.newPage({viewport:{width:320,height:820}}),second=await native(b,true);await b.close();
  console.log(JSON.stringify({engine,version:browser.version(),first,second}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
