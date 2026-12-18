// Optional release-budget fixture; no network throttling/FPS or physical-device claim.
// Run after npm run build with Playwright available.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {createServer}=require('node:http'),{createReadStream}=require('node:fs'),{stat}=require('node:fs/promises');
const {resolve,extname,sep}=require('node:path');
const bytes=x=>Math.round(x/1024*10)/10;
const budgets={
  '/':{kb:900,requests:50},
  '/learning-atlas.html':{kb:380,requests:24},
  '/restoration-bench.html':{kb:1150,requests:24},
  '/showcase-journey.html':{kb:350,requests:24},
};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.wav':'audio/wav','.webp':'image/webp'};
(async()=>{
  const dist=resolve(__dirname,'../dist');
  const {FIELD_STUDIES}=await import('../src/field-studies.js');
  for(const {file} of FIELD_STUDIES)assert.ok((await stat(resolve(dist,file))).isFile());
  const host=createServer(async(req,res)=>{
    try{
      const loc=new URL(req.url,'http://localhost'),file=resolve(dist,'.'+(loc.pathname==='/'?'/index.html':loc.pathname));
      if(!file.startsWith(dist+sep)||!types[extname(file)])throw Error();
      const info=await stat(file);if(!info.isFile())throw Error();
      res.writeHead(200,{'Content-Type':types[extname(file)],'Content-Length':info.size,'Cache-Control':'no-store'});
      createReadStream(file).pipe(res);
    }catch{res.writeHead(404).end();}
  });
  await new Promise(r=>host.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+host.address().port;
  let b;
  try{
    b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const proofs=[];
    for(const [route,budget] of Object.entries(budgets)){
      const p=await b.newPage({viewport:{width:390,height:900},reducedMotion:'reduce'});
      const seen=[],external=[],errors=[];
      p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});
      p.on('request',r=>{if(r.url().startsWith(origin)&&!r.url().endsWith('/favicon.ico'))seen.push(new URL(r.url()).pathname);else if(/^https?:/.test(r.url())&&!r.url().startsWith(origin))external.push(r.url());});
      await p.goto(origin+route);
      if(route==='/restoration-bench.html')await p.waitForFunction(()=>document.querySelector('#rb-proof')?.textContent.includes('相符。'));
      else if(route==='/learning-atlas.html')await p.locator('#atlas-room').waitFor();
      else if(route==='/showcase-journey.html')await p.locator('#sj-start').waitFor();
      else await p.locator('main').waitFor();
      const timing=await p.evaluate(()=>performance.getEntriesByType('resource').map(r=>({path:new URL(r.name).pathname,bytes:r.encodedBodySize})));
      const paths=[...new Set(seen)];let total=0;
      for(const file of paths){const candidate=resolve(dist,'.'+(file==='/'?'/index.html':file));total+=(await stat(candidate)).size;}
      assert.ok(bytes(total)<=budget.kb,route+' requested '+bytes(total)+' KiB');
      assert.ok(paths.length<=budget.requests,route+' requested '+paths.length+' files');
      assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
      const wav=paths.filter(path=>path.endsWith('.wav'));
      if(route==='/restoration-bench.html'){
        assert.deepEqual(wav,['/assets/restoration-bench-aria.wav']);
        const prior=seen.length;
        await p.locator('#rb-transfer').click();await p.waitForFunction(()=>document.querySelector('#rb-proof')?.textContent.includes('相符。'));
        assert.deepEqual(seen.slice(prior).filter(path=>path.endsWith('.wav')),['/assets/restoration-bench-variation1.wav']);
      }else assert.deepEqual(wav,[]);
      proofs.push({route,uniqueFiles:paths.length,uncompressedKiB:bytes(total),budgetKiB:budget.kb,
        resourceTimingEncodedKiB:bytes(timing.reduce((s,x)=>s+x.bytes,0)),externalRequests:external.length,initialWavCount:wav.length});
      await p.close();
    }
    console.log(JSON.stringify({builtProductionSnapshotBudget:true,browser:b.version(),registeredRoutes:FIELD_STUDIES.length,proofs,limitations:'local fresh browser context, no throttling or hardware latency'}));
  }finally{await b?.close();host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
