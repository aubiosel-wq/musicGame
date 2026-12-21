'use strict';
// Exercises the handoff via the real links a learner can click, not direct URL navigation alone.
const A=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
const {once}=require('node:events');

(async()=>{
  const root=resolve(__dirname,'..');
  const engine=process.env.QA_BROWSER||'chromium';
  A.ok(['chromium','webkit'].includes(engine));
  const port=Number(process.env.QA_PORT||7159);
  A.ok(Number.isSafeInteger(port)&&port>1024&&port<65536);
  const origin='http://127.0.0.1:'+port;
  const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try {
    const ready=await Promise.race([
      once(server.stdout,'data').then(([x])=>String(x).includes(origin)),
      once(server,'exit').then(()=>false)
    ]);
    A.equal(ready,true,'production routes did not bind');
    browser=await require('playwright')[engine].launch({headless:true,
      ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{}),
    });
    const p=await browser.newPage({viewport:{width:320,height:680},reducedMotion:'reduce'});
    const errors=[];
    p.on('pageerror',e=>errors.push(String(e)));
    p.on('response',r=>{if(r.url().startsWith(origin+'/')&&r.status()>=400)errors.push(r.status()+' '+r.url());});
    const sources=['rhythmic-scaling','flute-octave','compound-interval'];
    for (const id of sources) {
      A.equal((await p.goto(origin+'/'+id+'.html')).status(),200);
      const link=p.locator('footer a[href="/evidence-transfer.html"]');
      A.equal(await link.count(),1,id+' has no unique return link');
      await link.press('Enter');
      await p.waitForURL(origin+'/evidence-transfer.html');
      A.equal(await p.locator('main h1').textContent(),'证据换轨厅');
      A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
      for(const target of sources)
        A.ok(await p.locator('main a[href="/'+target+'.html"]').count()>0,'missing return to '+target);
      await p.locator('main a[href="/'+id+'.html"]').first().press('Enter');
      await p.waitForURL(origin+'/'+id+'.html');
    }
    A.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),viewport:320,keyboardRoundTrips:sources,pageErrors:errors}));
  } finally {try{await browser?.close();}finally{server.kill();}}
})().catch(e=>{console.error(e);process.exitCode=1;});
