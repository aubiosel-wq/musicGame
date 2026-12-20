'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),pw=require('playwright'),crypto=require('node:crypto');
const root=path.resolve(process.env.QA_TREE||path.join(__dirname,'..')),slug='historical-phrase-observatory';
const files=['/'+slug+'.html',...['model','scene','game','audio'].map(x=>'/src/'+slug+'-'+x+'.js'),'/src/'+slug+'.css','/src/historical-phrase-score-ledger.js'];
const data=new Map(files.map(x=>[x,fs.readFileSync(path.join(root,x))]));
const digest=d=>crypto.createHash('sha256').update(d).digest('hex');
const server=http.createServer((q,r)=>{
 const buf=data.get(q.url);
 if(!buf){r.writeHead(404);r.end();return;}
 r.writeHead(200,{'Content-Type':{css:'text/css',js:'text/javascript',html:'text/html'}[q.url.split('.').at(-1)]+';charset=utf-8'});r.end(buf);
});
(async()=>{
 let b;
 try{
  await new Promise((r,j)=>{server.once('error',j);server.listen(Number(process.env.QA_PORT||0),'127.0.0.1',r);});
  const origin='http://127.0.0.1:'+server.address().port,engine=process.env.QA_BROWSER||'chromium';
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage({viewport:{width:390,height:700}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   const old=CanvasRenderingContext2D.prototype.stroke;
   const q=window.__cursor={count:0};
   CanvasRenderingContext2D.prototype.stroke=function(...xs){
    if(this.canvas?.id==='hpo-canvas'&&this.strokeStyle==='#e1deca'&&Math.abs(this.lineWidth-1.35)<1e-6)q.count++;
    return old.apply(this,xs);
   };
  });
  await p.goto(origin+'/'+slug+'.html');
  const f=x=>p.locator('#hpo-'+x),pick=(x,n)=>f(x).selectOption(String(n)),press=x=>f(x).press('Enter');
  await p.locator('[data-study=transfer]').press('Enter');await f('visual-only').check();
  assert.ok(await f('canvas').isVisible());
  const pin=async(k,n)=>{await pick('pin-slot',k);await pick('candidate',n);await press('commit-pin');};
  await pin('middle','m8q1');await pin('end','m16q1');
  await pick('claim','same-tonic-family');await pick('witness-kind','upper');await pick('witness-a',73);await pick('witness-b',81);await press('commit-evidence');
  await pick('candidate','m8q1');await press('view-window');
  const zoom=await f('page-status').innerText();
  assert.match(zoom,/放大：第 8 小节/);assert.equal(await f('view-window').getAttribute('aria-pressed'),'true');
  await pick('candidate','m16q1');await pick('scope','all');await press('play-window');
  // Measure the owned run immediately while the deliberately zoomed viewport
  // remains the distant m8 region. The scene must hide its off-window cursor.
  const initial=await p.evaluate(()=>{
   const by=x=>document.querySelector('#hpo-'+x);
   const choose=(id,value)=>{const n=by(id);n.value=value;n.dispatchEvent(new Event('change',{bubbles:true}));};
   const view=by('page-status').textContent;
   choose('candidate','m15q1');choose('scope','right');
   return {before:view,after:by('page-status').textContent,play:by('playhead').textContent,
     status:by('status').textContent,cursor:__cursor.count,stop:by('stop').disabled};
  });
  assert.match(initial.before,/放大：第 8 小节/);assert.match(initial.after,/放大：第 8 小节/);
  assert.match(initial.play,/回放 第 16 小节/);assert.match(initial.play,/双手/);assert.match(initial.status,/下次回放/);
  assert.equal(initial.cursor,0);assert.equal(initial.stop,false);
  await press('view-full');
  await p.waitForFunction(()=>__cursor.count>0,null,{timeout:850});
  const visible=await p.evaluate(()=>({cursor:__cursor.count,play:document.querySelector('#hpo-playhead').textContent}));
  assert.ok(visible.cursor>0);assert.match(visible.play,/回放 第 16 小节/);
  await p.waitForFunction(()=>document.querySelector('#hpo-stop').disabled,null,{timeout:4000});
  assert.ok(await f('check').isDisabled());
  await pick('candidate','m8q1');await pick('scope','all');await press('play-window');
  await p.waitForFunction(()=>document.querySelector('#hpo-stop').disabled,null,{timeout:4000});
  assert.ok(await f('check').isEnabled(),'continued m16 receipt must be credited to original, not selected m15');
  await press('check');assert.equal(await f('result').getAttribute('data-passed'),'true');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:b.version(),game:digest(data.get('/src/'+slug+'-game.js')),immutableZoomDespiteSelection:true,
   outsideCursorHiddenThenNativeFullCursor:true,currentScopeRemainedAll:true,receiptStayedOnOwnedAnchor:true,physicalVerified:false}));
 }finally{await b?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
