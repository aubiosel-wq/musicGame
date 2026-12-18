const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {resolve}=require('node:path'),pw=require('playwright');
const root=resolve(__dirname,'..'),port=+(process.env.QA_PORT||5074),origin='http://127.0.0.1:'+port;
(async()=>{
 const name=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
 const host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});let b;
 try{
  await once(host.stdout,'data');
  b=await pw[name].launch(name==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  const p=await b.newPage({viewport:{width:320,height:640},isMobile:name==='chromium',hasTouch:true,reducedMotion:'reduce'});
  const errors=[],external=[],routeEvents=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('framenavigated',f=>{if(f===p.mainFrame())routeEvents.push(f.url());});
  await p.route('**/*',r=>{const x=new URL(r.request().url());if(x.origin!==origin){external.push(x.origin);return r.abort();}return r.continue();});
  const visited=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('overtone-atlas-v1')||'{"visits":[]}').visits);
  await p.goto(origin+'/learning-atlas.html');
  const search=p.locator('#atlas-search'),room=p.locator('#atlas-room');
  const preview=id=>p.locator('#atlas-search-results [data-preview="'+id+'"]');
  await search.fill('木管换气');await preview('rehearsal-annex').waitFor();await preview('reed-breath-bridge').waitFor();
  await preview('rehearsal-annex').press('Enter');await p.waitForFunction(()=>document.querySelector('#atlas-room').textContent.includes('排练侧廊'));
  assert.equal(new URL(p.url()).pathname,'/learning-atlas.html');assert.deepEqual(await visited(),[]);
  await search.fill('合唱试听');await preview('rehearsal-annex').waitFor();
  await preview('rehearsal-annex').press('Enter');
  const launch=p.locator('#atlas-enter[data-open="rehearsal-annex"]');await launch.waitFor();
  await launch.press('Enter');await p.waitForURL(origin+'/rehearsal-annex.html');
  assert.deepEqual(await visited(),['rehearsal-annex']);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const back=p.getByRole('link',{name:'返回合奏台图谱'});
  assert.ok((await back.boundingBox()).height>=44);
  await back.press('Enter');await p.waitForURL(origin+'/learning-atlas.html#rehearsal-annex');
  await room.waitFor();await p.waitForFunction(()=>document.querySelector('#atlas-room').textContent.includes('排练侧廊'));
  assert.deepEqual(await visited(),['rehearsal-annex']);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  assert.equal(routeEvents.filter(x=>x.endsWith('/rehearsal-annex.html')).length,1);
  console.log(JSON.stringify({browser:name,previewNotCounted:true,lookupTwoTerms:true,returnsToPortal:true,rehearsalRecordedOnce:true,external:0}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
