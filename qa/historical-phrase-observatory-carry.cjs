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
  const p=await b.newPage({viewport:{width:320,height:620},forcedColors:'active'}),outside=[],errors=[];
  await p.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   const q=window.__qa={audio:0,writes:0};const Original=window.AudioContext||window.webkitAudioContext;
   if(Original){class Trace extends Original{constructor(...xs){super(...xs);q.audio++;}}if(window.AudioContext)window.AudioContext=Trace;else window.webkitAudioContext=Trace;}
   for(const k of ['setItem','removeItem','clear']){const old=Storage.prototype[k];Storage.prototype[k]=function(...a){q.writes++;return old.apply(this,a);};}
  });
  await p.goto(origin+'/'+slug+'.html');
  const f=x=>p.locator('#hpo-'+x),pick=(x,n)=>f(x).selectOption(String(n)),press=x=>f(x).press('Enter');
  await p.locator('[data-study=transfer]').press('Enter');
  assert.ok(await f('canvas').isHidden());assert.ok(await f('fallback').isVisible());
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
  assert.ok(await f('check').isDisabled());
  await f('visual-only').check();
  let now=0;
  const pin=async(k,n)=>{await pick('pin-slot',k);await pick('candidate',n);await press('commit-pin');};
  await pick('candidate','m16q1');
  const read=await f('score-ledger').locator('dd').allTextContents();
  assert.match(read[0],/C♯5/);assert.match(read[0],/A5/);assert.doesNotMatch(read[0],/A4/);
  assert.match(read[1],/A4/);
  assert.equal(await f('pins').locator('[data-slot][data-anchor]').count(),0);
  await pin('middle','m8q1');await pin('end','m16q1');
  const witness=async(kind,a,b)=>{await pick('claim','same-tonic-family');await pick('witness-kind',kind);await pick('witness-a',a);await pick('witness-b',b);await press('commit-evidence');};
  await witness('upper',73,69);assert.ok(await f('check').isDisabled());
  const play=async(n,scope)=>{await pick('candidate',n);await pick('scope',scope);await press('play-window');await p.waitForFunction(()=>document.querySelector('#hpo-stop').disabled,null,{timeout:5000});now++;};
  await play('m16q1','right');assert.ok(await f('check').isDisabled());
  await play('m16q1','all');assert.ok(await f('check').isDisabled());
  await play('m8q1','all');
  const verdict=async(ok)=>{
   assert.ok(await f('check').isEnabled());await press('check');
   assert.equal(await f('result').getAttribute('data-passed'),String(ok));assert.equal(await f('result').getAttribute('data-modality'),'visual');
   assert.deepEqual((await f('result').locator('li').allTextContents()).map(x=>x.endsWith('：符合')),[true,true,ok]);
  };
  await verdict(false);await witness('upper',73,81);await verdict(true);await witness('lower',52,57);await verdict(true);
  assert.equal(now,3);
  await pin('middle','m15q1');
  assert.ok(await f('check').isDisabled());assert.ok(await f('result').isHidden());
  await witness('lower',52,57);assert.ok(await f('check').isDisabled(),'new elected anchor invalidates presentation, even with old correct notes');
  assert.deepEqual(await p.evaluate(()=>__qa),{audio:0,writes:0});assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),game:digest(data.get('/src/'+slug+'-game.js')),narrow:true,
    trueWrittenCarryDistinguished:true,soloNotCredit:true,bothCurrentMarkersNeeded:true,carriedPitchAsFreshRejected:true,alternativeProofsPassedWithoutNewPlayback:true,markerEditInvalidatedProof:true,physicalVerified:false}));
 }finally{await b?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
