const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createServer}=require('node:http'),{once}=require('node:events');
const {createReadStream}=require('node:fs');const {readFile,stat}=require('node:fs/promises');
const path=require('node:path');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),slug='royalty-reconciliation-room',port=Number(process.env.QA_PORT||4621),base='http://127.0.0.1:'+port,url=base+'/'+slug+'.html';
let host;
async function launch(){
 if(!process.env.QA_STATIC){host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});return;}
 host=createServer(async(req,res)=>{
  const p=new URL(req.url,base).pathname;
  if(![slug+'.html','styles.css','assets/overtone.svg'].includes(p.slice(1))&&!p.startsWith('/src/'+slug+'-')&&p!=='/src/'+slug+'.css')return void res.writeHead(404).end();
  const abs=path.resolve(root,'.'+p);
  try{if(!abs.startsWith(root+'/')||!(await stat(abs)).isFile())throw Error();}catch{return void res.writeHead(404).end();}
  res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml'})[path.extname(abs)]);
  createReadStream(abs).pipe(res);
 });
 host.listen(port,'127.0.0.1');await once(host,'listening');
}
async function ready(){for(let i=0;i<70;i++){try{if((await fetch(url)).ok)return;}catch{}await new Promise(r=>setTimeout(r,55));}throw Error('not served');}
const $=(p,id)=>p.locator('#rr-'+id);
const select=(p,i)=>p.locator('#rr-editor-buttons [data-row-index="'+i+'"]');
const a=[['p1-work',72,48],['p1-master',150,50],['p2-work',90,60],['dup'],['p2-master',135,45],['hold']];
const b=[['hold'],['dup'],['p1-master',126,54],['p2-work',70,70],['p1-work',90,90],['p2-master',154,66]];
async function entry(p,i,[v,x,y]){
 await select(p,i).tap();await $(p,'vault').selectOption(v);await $(p,'place').tap();
 if(x!==undefined){await $(p,'share-0').fill(String(x));await $(p,'share-1').fill(String(y));}
}
async function grade(p,outcome){await $(p,'check').tap();assert.equal(await $(p,'result').getAttribute('data-passed'),String(outcome));}
async function download(p){
 const [f]=await Promise.all([p.waitForEvent('download'),$(p,'export').tap()]);
 return JSON.parse(await readFile(await f.path(),'utf8'));
}
async function point(p,type,i){
 return p.evaluate(async({type,i})=>{
  const {ledgerPoint}=await import('/src/royalty-reconciliation-room-scene.js');
  const r=document.getElementById('rr-canvas').getBoundingClientRect(),[x,y]=ledgerPoint(Math.round(r.width),Math.round(r.height),type,i);
  return {x,y,left:r.left,top:r.top};
 },{type,i});
}
(async()=>{let browser;
try{
 await launch();await ready();browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
 const p=await browser.newPage({viewport:{width:320,height:708},hasTouch:true,isMobile:true,acceptDownloads:true,reducedMotion:'reduce'});
 const errors=[],received=[];p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>received.push(r.url()));
 await p.goto(url);const cv=$(p,'canvas');assert.equal(await cv.getAttribute('data-renderer'),'perspective');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.match(await $(p,'policy').innerText(),/导练示例/);
 await cv.scrollIntoViewIfNeeded();
 let q=await point(p,'card',0);await cv.tap({position:{x:q.x,y:q.y}});
 q=await point(p,'vault',0);await cv.tap({position:{x:q.x,y:q.y}});
 assert.equal(await $(p,'vault').inputValue(),'p1-work');
 await $(p,'share-0').fill('72');await $(p,'share-1').fill('48');
 for(let i=1;i<a.length;i++)await entry(p,i,a[i]);
 await $(p,'witness-row').selectOption('A06');await $(p,'request').selectOption('mapping');await grade(p,true);
 let artifact=await download(p);
 assert.deepEqual(artifact.summary,{bank:720,posted:650,held:70,excluded:200});
 assert.equal(artifact.rows.find(r=>r.id==='A04').canonicalSourceRow,'A02');
 assert.equal(artifact.unmatched.notResolved,true);

 await $(p,'transfer').tap();assert.match(await $(p,'raw').innerText(),/990.*990/);
 assert.doesNotMatch(await $(p,'policy').innerText(),/导练示例|L11|72；/);
 assert.ok(await $(p,'export').isDisabled());
 for(const [i,v] of b.entries())await entry(p,i,v);
 await $(p,'witness-row').selectOption('B01');await $(p,'request').selectOption('mapping');await grade(p,true);
 await $(p,'statement').locator('summary').tap();
 const r0=await $(p,'raw-statement').innerText();
 assert.match(r0,/B03 · 雾岛回声[\s\S]*F12[\s\S]*180/);
 assert.match(r0,/B05 · 雾岛回声[\s\S]*F11[\s\S]*180/);
 await entry(p,2,['dup']);await grade(p,false);assert.match(await $(p,'feedback').innerText(),/B03/);
 await entry(p,2,b[2]);await grade(p,true);
 // Moving the canonical copy to duplicate and posting its late mirror conserves both
 // independent cash totals, but each row's authority is now wrong.
 await entry(p,4,['dup']);await entry(p,1,['p1-work',90,90]);await grade(p,false);
 assert.equal((await $(p,'balances').innerText()).match(/余额差（控制−草稿−待证） 0/g).length,2);
 assert.match(await $(p,'feedback').innerText(),/B02[\s\S]*B05/);
 assert.ok(await $(p,'export').isDisabled());
 await entry(p,4,b[4]);await entry(p,1,b[1]);await grade(p,true);
 // Same sum but wrong fractions, independent of source/amount validation.
 await entry(p,2,['p1-master',120,60]);await grade(p,false);
 assert.match(await $(p,'feedback').innerText(),/B03.*金额或拆分/);
 await entry(p,2,b[2]);
 await $(p,'request').selectOption('title');await grade(p,false);
 await $(p,'request').selectOption('corrected');await grade(p,true);artifact=await download(p);
 assert.deepEqual(artifact.summary,{bank:810,posted:720,held:90,excluded:180});
 assert.equal(artifact.rows.find(r=>r.id==='B01').vault,'hold');
 assert.equal(artifact.rows.find(r=>r.id==='B01').shares.every(x=>x===null),true);
 assert.equal(artifact.unmatched.notResolved,true);
 assert.match(artifact.unmatched.verificationRequested,/更正报表/);
 assert.equal(artifact.rows.find(r=>r.id==='B02').canonicalSourceRow,'B05');
 assert.equal(artifact.rows.find(r=>r.id==='B02').period,'p1');
 assert.ok(received.every(u=>u.startsWith(base)||u.startsWith('blob:')));

 const d=await browser.newPage({viewport:{width:1040,height:820},reducedMotion:'reduce'});
 await d.goto(url);await $(d,'canvas').scrollIntoViewIfNeeded();
 const [start,end]=await Promise.all([point(d,'card',3),point(d,'vault',5)]);
 await d.mouse.move(start.left+start.x,start.top+start.y);await d.mouse.down();
 await d.mouse.move(end.left+end.x,end.top+end.y,{steps:8});await d.mouse.up();
 assert.match(await $(d,'selection').innerText(),/A04/);assert.equal(await $(d,'vault').inputValue(),'dup');

 const fallback=await browser.newPage({viewport:{width:320,height:720},reducedMotion:'reduce'});
 await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 await fallback.goto(url);assert.ok(await $(fallback,'fallback').isVisible());
 await fallback.keyboard.press('Tab');assert.equal(await fallback.evaluate(()=>document.activeElement.className),'rr-skip');
 await fallback.keyboard.press('Enter');assert.equal(await fallback.evaluate(()=>document.activeElement.id),'rr-editor');
 await $(fallback,'vault').focus();await fallback.keyboard.press('Home');await fallback.keyboard.press('ArrowDown');await fallback.keyboard.press('Enter');
 await $(fallback,'place').focus();await fallback.keyboard.press('Enter');
 assert.ok(await $(fallback,'share-panel').isVisible());
 assert.equal(await $(fallback,'place').evaluate(e=>getComputedStyle(e).outlineStyle),'solid');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({projectedTouch320:true,realDragCabinet:true,sameTitleAmountStillDistinctBankTickets:true,
   lateMirrorSwappedFailsDespiteConservation:true,wrongRatiosFailDespiteConservation:true,unknownBothHypothesesRemainHold:true,
   localReceiptCanonicalLinks:true,noExternalRequest:true,noCanvasKeyboard:true,errors}));
}finally{await browser?.close();if(host?.close)host.close();else host?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
