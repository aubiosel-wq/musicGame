const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5205),base='http://127.0.0.1:'+port;
const vowel='vowel-resonance-bridge',bali='balinese-three-tone-interlock',scope='overtone-practice-receipt-v1:',atlas='overtone-atlas-v1';
const load=(p,id)=>p.locator('#'+id);
const key=(room,phase='guide')=>scope+room+':'+phase;
const raw=(p,k)=>p.evaluate(key=>localStorage.getItem(key),k);
async function stable(page,id,status){
 const q=load(page,id);
 await q.waitFor({state:status});
 return q;
}
async function proof(p){
 const faults=[],outside=[];
 p.on('pageerror',e=>faults.push(e.message));
 await p.addInitScript(()=>{
  window.practicePageshow=[];
  addEventListener('pageshow',e=>window.practicePageshow.push(e.persisted));
 });
 await p.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
 assert.equal((await p.goto(base+'/'+vowel+'.html')).status(),200);
 const v=id=>load(p,'vrb-'+id);
 await v('f2').locator('option').nth(12).waitFor({state:'attached'});
 assert.equal(await raw(p,key(vowel)),null);
 assert.ok(await v('receipt-save').isDisabled());
 await v('axis').selectOption('f2');await v('f2').selectOption('1680');
 await v('check').press('Enter');assert.ok(await v('receipt-save').isDisabled());
 await v('numeric-toggle').press('Enter');
 await v('check').press('Enter');assert.equal(await v('result').getAttribute('data-pass'),'true');
 assert.equal(await raw(p,key(vowel)),null);assert.ok(await v('receipt-save').isEnabled());
 await v('receipt-save').evaluate(e=>e.click());
 assert.equal(await raw(p,key(vowel)),null);
 await v('receipt-save').press('Enter');
 assert.equal(await p.evaluate(()=>document.activeElement.id),'vrb-receipt-status');
 const original=await raw(p,key(vowel)), first=JSON.parse(original);
 assert.equal(first.route,'numeric-reference');assert.equal(first.result,'matched');assert.equal(first.phase,'guide');
 assert.deepEqual(Object.keys(first).sort(),['caseRevision','phase','result','room','route','savedAt','version'].sort());
 assert.ok(await v('receipt-save').isDisabled());
 assert.equal(await raw(p,key(vowel,'transfer')),null);
 await p.reload();
 await v('f2').locator('option').nth(12).waitFor({state:'attached'});
 assert.equal(await raw(p,key(vowel)),original);
 assert.ok(await v('transfer').isDisabled());assert.ok(await v('receipt-save').isDisabled());
 const atlasV=base+'/learning-atlas.html#'+vowel;
 await p.goto(atlasV);
 const panel=await stable(p,'atlas-practice-receipts','visible'), list=load(p,'atlas-practice-list');
 assert.match(await list.innerText(),/引导练习.*查看数字证据.*符合/);
 assert.equal(await list.locator('li').count(),1);
 const atlasB=base+'/learning-atlas.html#'+bali;
 await p.goto(atlasB);await p.waitForFunction(()=>document.getElementById('atlas-enter').href.endsWith('/balinese-three-tone-interlock.html'));
 assert.ok(await load(p,'atlas-practice-clear').isDisabled());
 await Promise.all([p.waitForURL('**/'+bali+'.html'),load(p,'atlas-enter').click()]);
 const b=id=>load(p,'bti-'+id);
 await b('tick').locator('option').nth(15).waitFor({state:'attached'});
 await b('notation-toggle').press('Enter');await b('check').press('Enter');
 assert.ok(await b('receipt-save').isDisabled()); // a valid but blank failure is not a saved exercise
 await b('voice').selectOption('A');await b('tick').selectOption('0');await b('pitch').selectOption('L');await b('commit').press('Enter');
 await b('check').press('Enter');assert.equal(await b('result').getAttribute('data-pass'),'false');
 assert.ok(await b('receipt-save').isEnabled());assert.equal(await raw(p,key(bali)),null);
 await b('receipt-save').press('Enter');
 const stored=JSON.parse(await raw(p,key(bali)));
 assert.equal(stored.route,'notated-reference');assert.equal(stored.result,'needs-revision');
 await p.goBack();
 await p.waitForFunction(()=>document.getElementById('atlas-enter').href.endsWith('/balinese-three-tone-interlock.html')&&document.getElementById('atlas-practice-list').textContent.includes('查看谱面证据'));
 const lifecycle=await p.evaluate(()=>window.practicePageshow);
 const previous=await raw(p,atlas);
 await load(p,'atlas-practice-clear').evaluate(e=>e.click());
 assert.ok(await raw(p,key(bali)));
 await load(p,'atlas-practice-clear').press('Enter');
 assert.equal(await p.evaluate(()=>document.activeElement.id),'atlas-practice-status');
 assert.equal(await raw(p,key(bali)),null);assert.equal(await raw(p,key(vowel)),original);assert.equal(await raw(p,atlas),previous);
 assert.match(await load(p,'atlas-practice-status').innerText(),/只|本室/);
 await p.goto(atlasV);assert.ok(await panel.isVisible());assert.match(await list.innerText(),/查看数字证据/);
 assert.deepEqual(faults,[]);assert.deepEqual(outside,[]);
 return {directRoomAndNoAutoSave:true,scriptedClickCannotSaveOrClear:true,blankAndBlockedNotStored:true,exactFourRecordPolicy:true,localAtlasBackShowsReceipt:true,isolatedClear:true,focusKeptAtConfirmation:true,noUnlockOrGradeClaim:true,retainedBack:lifecycle.includes(true)};
}
(async()=>{
 const cwd=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd});let b,w;
 try{
  try{await Promise.race([once(host.stdout,'data'),once(host,'exit').then(([c])=>{throw Error('Fixture server exited: '+c);}),
   new Promise((_,reject)=>{w=setTimeout(()=>reject(Error('Fixture server did not start')),8000);})]);}finally{clearTimeout(w);}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage'],ignoreDefaultArgs:['--disable-back-forward-cache']}:{});
  const p=await b.newPage({viewport:{width:320,height:740},hasTouch:true,reducedMotion:'reduce'});
  console.log(JSON.stringify({engine,version:b.version(),...(await proof(p))}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
