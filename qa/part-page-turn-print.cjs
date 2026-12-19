// Chromium PDF output proof only; does not open a native dialog or send to a printer.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),path=require('node:path');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events');
const port=+(process.env.QA_PORT||5701),origin='http://127.0.0.1:'+port,tree=process.env.QA_TREE||path.resolve(__dirname,'..');
const q=p=>id=>p.locator('#pts-'+id);
function pop(exe,args,bytes){
 const r=spawnSync(exe,args,{input:bytes,encoding:'utf8',timeout:6000,maxBuffer:1000000});
 if(r.error||r.status!==0)throw Error(String(r.error??r.stderr));return r.stdout;
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});let browser;
 try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server stopped');})]);
  browser=await P.chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const outside=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
  await p.addInitScript(()=>{
   const v=window.__printProof={calls:0,audio:0};
   window.print=()=>{v.calls++;};
   const C=window.AudioContext||window.webkitAudioContext;
   if(C){const O=class extends C{constructor(...x){super(...x);v.audio++;}};if(window.AudioContext)window.AudioContext=O;else window.webkitAudioContext=O;}
  });
  await p.goto(origin+'/part-page-turn-studio.html');const r=q(p);
  await r('value').locator('option').nth(1).waitFor({state:'attached'});
  A.ok(await r('print').isDisabled());
  for(const [i,tool,v] of [[0,'break',4],[0,'turn',31],[1,'break',8],[1,'turn',61]]){
   await r('hinge').selectOption(String(i));await r('tool').selectOption(tool);await r('value').selectOption(String(v));await r('commit').press('Enter');
  }
  A.ok(await r('print').isEnabled());await r('print').press('Enter');
  A.deepEqual(await p.evaluate(()=>window.__printProof),{calls:1,audio:0});
  await p.emulateMedia({media:'print'});
  const bytes=await p.pdf({format:'A4',preferCSSPageSize:true,displayHeaderFooter:false});
  const info=pop(process.env.QA_PDFINFO||'pdfinfo',['-'],bytes);
  A.equal(Number(info.match(/^Pages:\s+(\d+)/m)?.[1]),3,info);
  const txt=pop(process.env.QA_PDFTOTEXT||'pdftotext',['-layout','-','-'],bytes);
  const nonempty=txt.split('').map(s=>s.trim()).filter(Boolean);
  A.equal(nonempty.length,3);
  A.ok(nonempty.every(s=>s.length>20));
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  if(process.env.QA_PRINT_PDF)require('node:fs').writeFileSync(process.env.QA_PRINT_PDF,bytes);
  console.log(JSON.stringify({engine:browser.version(),pages:3,nonblank:nonempty.length,userTriggeredBrowserDialogStub:true,printerUsed:false}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
