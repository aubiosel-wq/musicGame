const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5203),base='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#frd-'+id);
async function probe(page,canvas){
 if(!canvas)await page.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const q=$(page),errors=[],outside=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
 assert.equal((await page.goto(base+'/foreground-reduction-desk.html')).status(),200);
 await q('source-event').locator('option[value=u3]').waitFor({state:'attached'});
 assert.equal(await page.locator('#frd-selection').count(),1);
 await q('stage').scrollIntoViewIfNeeded(); // deliberately no longer at page top
 const start=await page.evaluate(()=>scrollY);
 assert.ok(start>100);
 const seen=[];
 for(const [source,slot] of [['u1','第 1 小节第 1 拍'],['u3','第 1 小节第 2.25 拍']]){
  await q('source-event').selectOption(source);
  await q('commit').focus();
  const row=await q('selection').evaluate(el=>{
   const r=el.getBoundingClientRect(),d=el.closest('.frd-dock')?.getBoundingClientRect(),k=document.activeElement.getBoundingClientRect();
   return {msg:el.textContent,y:scrollY,box:r.toJSON(),dock:d?.toJSON(),active:k.toJSON(),
    visible:r.top>=0&&r.bottom<=innerHeight&&k.y>=0&&k.bottom<=innerHeight,w:innerWidth,
    clipped:el.scrollWidth>el.clientWidth};
  });
  assert.ok(row.visible&&!row.clipped&&row.dock,JSON.stringify(row));
  assert.ok(row.msg.includes(source)&&row.msg.includes('E5')&&row.msg.includes(slot),row.msg);
  assert.ok(Math.abs(row.y-start)<=1,JSON.stringify(row));
  assert.equal(await q('reduction').locator('[data-source-id='+source+']').count(),0);
  seen.push(row.msg);
 }
 assert.notEqual(seen[0],seen[1]);await q('commit').press('Enter');
 const chosen=q('reduction').locator('[data-source-id=u3]');
 assert.ok(await chosen.count()>0);
 assert.equal(await chosen.first().getAttribute('data-start'),'1.25');
 assert.equal(await q('reduction').locator('[data-source-id=u1]').count(),0);
 assert.ok(Math.abs(await page.evaluate(()=>scrollY)-start)<=1);
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 return {canvas,actualFolder:canvas?'stage':'native',samePitchDifferentSourceBothLegible:true,exactAbsoluteBeatBeforeCommit:true,scrollPreserved:true};
}
(async()=>{
 const cwd=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd});let b,w;
 try{
  try{await Promise.race([once(host.stdout,'data'),once(host,'exit').then(([code])=>{throw Error('Local server exited: '+code);}),
   new Promise((_,reject)=>{w=setTimeout(()=>reject(Error('Local server did not start')),8000);})]);}
  finally{clearTimeout(w);}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  const checks=[];
  for(const canvas of [true,false]){
   const p=await b.newPage({viewport:{width:320,height:650},hasTouch:true,reducedMotion:'reduce'});
   try{checks.push(await probe(p,canvas));}finally{await p.close();}
  }
  console.log(JSON.stringify({engine,version:b.version(),checks}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
