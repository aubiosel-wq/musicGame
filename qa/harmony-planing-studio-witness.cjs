'use strict';
const A=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),
 crypto=require('node:crypto'),pw=require('playwright');
const root=path.resolve(process.env.QA_TREE||path.join(__dirname,'..')),name='harmony-planing-studio';
const file=n=>fs.readFileSync(path.join(root,n));
const keys=['/'+name+'.html',...['model','scene','game','audio'].map(f=>'/src/'+name+'-'+f+'.js'),'/src/'+name+'.css'];
// The original-room regression also serves the closed annex assets on the
// integrated page. Prior snapshots without this annex remain rerunnable.
if(file(keys[0]).includes('src/common-tone-bridge-game.js'))
 keys.push('/src/common-tone-bridge-game.js','/src/common-tone-bridge-model.js','/src/common-tone-bridge.css');
const src=new Map(keys.map(n=>[n,file(n)]));
const digest=x=>crypto.createHash('sha256').update(x).digest('hex');
const s=http.createServer((req,res)=>{
 const bytes=src.get(req.url);
 if(!bytes){res.writeHead(404);res.end();return;}
 const type={js:'text/javascript',html:'text/html',css:'text/css'}[req.url.split('.').at(-1)];
 res.writeHead(200,{'Content-Type':type+';charset=utf-8'});res.end(bytes);
});
(async()=>{
 let b;
 try{
 const eng=process.env.QA_BROWSER||'chromium';
 await new Promise((r,j)=>{s.once('error',j);s.listen(Number(process.env.QA_PORT||0),'127.0.0.1',r);});const origin='http://127.0.0.1:'+s.address().port;
 const launch=process.env.BROWSER_EXECUTABLE;
 b=await pw[eng].launch({executablePath:launch||undefined,...eng==='chromium'?{args:['--no-sandbox']}:{}});
 const p=await b.newPage({viewport:{width:320,height:600}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',x=>x.request().url().startsWith(origin+'/')?x.continue():x.abort());
 await p.addInitScript(()=>{
  const q=window.__witness={audio:0,writes:0};
  const Native=window.AudioContext||window.webkitAudioContext;
  if(Native){class Traced extends Native{constructor(...xs){super(...xs);q.audio++;}}
   if(window.AudioContext)window.AudioContext=Traced;else window.webkitAudioContext=Traced;}
  for(const k of ['setItem','removeItem','clear']){const before=Storage.prototype[k];Storage.prototype[k]=function(...a){q.writes++;return before.apply(this,a);};}
 });
 await p.goto(origin+'/'+name+'.html');
 const f=x=>p.locator('#hps-'+x),num=(x,n)=>f(x).selectOption(String(n)),key=x=>f(x).press('Enter');
 A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
 async function note(t,v,i,n){
  await num('take',t);await num('voice',v);await num('index',i);await num('pitch',n);
 }
 const data=(t,i)=>p.locator('#hps-draft [data-take="'+t+'"][data-index="'+i+'"]').evaluate(e=>['low','middle','top'].map(k=>e.dataset[k]===undefined?null:Number(e.dataset[k])));
 async function witness(pick,voice,delta){
  await num('witness-index',pick);await num('witness-voice',voice);await num('witness-delta',delta);
  await key('witness-commit');
 }
 async function play(t){
  await key('play-'+t);
  await p.waitForFunction(()=>document.querySelector('#hps-stop').disabled,null,{timeout:8000});
 }
 async function grade(expected){
  A.ok(await f('check').isEnabled());
  await key('check');const result=f('result');
  A.equal(await result.getAttribute('data-passed'),String(expected));
  A.equal(await result.getAttribute('data-modality'),'visual');
  A.equal((await result.locator('li').allTextContents()).at(-1).endsWith('：符合'),expected);
 }
 A.deepEqual(await data('strict',0),[60,64,67]);A.deepEqual(await data('scale',3),[null,null,null]);
 const a=[[62,66,69],[64,68,71],[65,69,72]],bs=[[62,65,69],[64,67,71],[65,69,72]];
 // Populate the common top from the B edit pane: selection alone neither
 // changes A nor fills the current station.
 for(const [j,n] of a.entries()){
  const i=j+1;await note('scale','top',i,n[2]);A.deepEqual(await data('strict',i),[null,null,null]);A.deepEqual(await data('scale',i),[null,null,null]);
  await key('commit');A.deepEqual(await data('strict',i),[null,null,n[2]]);A.deepEqual(await data('scale',i),[null,null,n[2]]);
  for(const [t,x] of [['strict',n],['scale',bs[j]]])for(const [h,v] of ['low','middle'].entries()){
   await note(t,v,i,x[h]);await key('commit');
  }
 }
 await f('visual-only').check();
 await witness(1,'middle',-1);
 A.ok(await f('check').isDisabled());
 await num('scope','top');await play('strict');A.ok(await f('check').isDisabled());
 await num('scope','all');await play('strict');A.ok(await f('check').isDisabled());await play('scale');
 await grade(false);
 await witness(3,'middle',0);await grade(false);
 await witness(1,'middle',1);await grade(true);
 // Same value/no write and a witness correction cannot spend a new receipt.
 await note('strict','low',1,62);A.ok(await f('commit').isDisabled());A.ok(await f('check').isEnabled());
 await note('strict','low',1,63);A.ok(await f('check').isEnabled());A.deepEqual(await data('strict',1),[62,66,69]);
 await key('commit');A.deepEqual(await data('strict',1),[63,66,69]);A.deepEqual(await data('scale',1),[62,65,69]);
 A.ok(await f('check').isDisabled());A.equal(await f('witness-index').inputValue(),'');A.equal(await f('witness-delta').inputValue(),'');
 A.ok(await f('result').isHidden());await witness(1,'middle',1);A.ok(await f('check').isDisabled());
 await p.locator('[data-study=transfer]').click();A.deepEqual(await data('strict',0),[53,60,68]);A.deepEqual(await data('scale',1),[null,null,null]);
 A.ok(await f('check').isDisabled());
 A.deepEqual(await p.evaluate(()=>__witness),{audio:0,writes:0});A.deepEqual(errors,[]);
 console.log(JSON.stringify({engine:eng,version:b.version(),exactGame:digest(src.get('/src/'+name+'-game.js')),
 nativeControls:true,sharedTopAndSeparateLower:true,emptyTransfer:true,witnessSignAndNonzeroIndependent:true,
 witnessOnlyKeepsAuditionProof:true,realEditRevokesBothAuditionProofs:true,visualOnlyNoAudioOrStorage:true,physicalVerified:false}));
 }finally{await b?.close();await new Promise(r=>s.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
