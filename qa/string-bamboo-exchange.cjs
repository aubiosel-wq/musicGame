const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createServer}=require('node:http'),{once}=require('node:events');
const {createReadStream}=require('node:fs');const {stat}=require('node:fs/promises');
const path=require('node:path');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),slug='string-bamboo-exchange',port=Number(process.env.QA_PORT||4611),base='http://127.0.0.1:'+port,url=base+'/'+slug+'.html';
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
const $=(p,k)=>p.locator('#sx-'+k);
const view=(p,v)=>$(p,'view-'+v).tap();
const tick=(p,i)=>p.locator('button[data-tick="'+i+'"]');
const str=(p,i)=>p.locator('button[data-string="'+i+'"]');
const hole=(p,i)=>p.locator('button[data-hole="'+i+'"]');
const scoreA=[[0,1,4,0],[1,2,6,3],[3,1,7,7],[4,1,'rest','rest'],[5,2,0,0],[7,1,6,3]];
const scoreB=[[0,2,8,12],[2,1,6,3],[3,1,4,0],[4,1,'rest','rest'],[5,2,'hold',7],[7,1,8,12],[8,2,6,3]];
async function projected(p,part,i){
 const canvas=$(p,'canvas');await canvas.scrollIntoViewIfNeeded();
 const pos=await p.evaluate(async({part,i})=>{
  const {exchangePoint}=await import('/src/string-bamboo-exchange-scene.js'),r=document.getElementById('sx-canvas').getBoundingClientRect();
  return exchangePoint(Math.round(r.width),Math.round(r.height),part,i);
 },{part,i});
 await canvas.tap({position:{x:pos[0],y:pos[1]}});
}
async function layout(p,rows){
 for(const [at,span,koto,tube] of rows){
  await tick(p,at).tap();await $(p,'span').selectOption(String(span));
  if(typeof koto==='number')await str(p,koto).tap();
  else await $(p,'koto-'+koto).tap();
  if(tube==='rest')await $(p,'tube-rest').tap();
  else{
   for(let i=0;i<5;i++){
    const want=Boolean(tube&(1<<i));
    if((await hole(p,i).getAttribute('aria-pressed')==='true')!==want)await hole(p,i).tap();
   }
   await $(p,'tube-write').tap();
  }
 }
}
async function check(p,pass){
 await $(p,'check').tap();assert.equal(await $(p,'result').getAttribute('data-passed'),String(pass));
}
const aEvents=[[0,1,62],[1,2,67],[3,1,69],[5,2,62],[7,1,67]];
const aDuet=aEvents.flatMap(([at,span,m])=>[[at,span,m,3],[at,span,m,2]]);
const bDuet=[[0,2,72,3],[0,2,72,2],[2,1,67,3],[2,1,67,2],[3,1,62,3],[3,1,62,2],
 [5,2,69,2],[7,1,72,3],[7,1,72,2],[8,2,67,3],[8,2,67,2]];
async function audio(p,key,want,dt){
 await p.evaluate(()=>made.length=0);await $(p,key).tap();
 await p.waitForFunction(n=>window.made.length===n,want.length*2);
 const nodes=await p.evaluate(()=>window.made), t0=nodes[0].at;
 const close=(x,y,d=1e-6)=>assert.ok(Math.abs(x-y)<d,x+' != '+y);
 for(const [i,[at,span,midi,mult]] of want.entries())for(const j of [0,1]){
  const n=nodes[i*2+j];close(n.at-t0,at*dt);close(n.end-n.at,span*dt);close(n.f,440*2**((midi-69)/12)*(j?mult:1),.00025);
 }
 await p.keyboard.press('Escape');assert.match(await $(p,'audio').innerText(),/已停止/);
 return nodes.length;
}
(async()=>{let browser;
try{
 await launch();await ready();
 browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
 const p=await browser.newPage({viewport:{width:320,height:695},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.addInitScript(()=>{
  const proto=OscillatorNode.prototype,original=proto.start,close=proto.stop,refs=new WeakMap();
  window.made=[];proto.start=function(at){const o={at,f:this.frequency.value};refs.set(this,o);made.push(o);return original.call(this,at);};
  proto.stop=function(end){const o=refs.get(this);if(o&&typeof end==='number'&&o.end===undefined)o.end=end;return close.call(this,end);};
 });
 await p.goto(url);const scene=$(p,'canvas');assert.equal(await scene.getAttribute('data-renderer'),'perspective');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await projected(p,'rail',5);assert.match(await $(p,'selection').innerText(),/当前格 6/);await projected(p,'rail',0);
 await view(p,'koto');await projected(p,'koto',0);
 assert.match(await $(p,'selection').innerText(),/一弦 D4/);
 await projected(p,'koto',12);assert.match(await $(p,'selection').innerText(),/巾弦 A5/);
 await projected(p,'koto',4);assert.match(await $(p,'selection').innerText(),/五弦 D4/);
 await view(p,'tube');
 for(const i of [0,1,2,3,4]){await projected(p,'tube',i);assert.equal(await hole(p,i).getAttribute('aria-pressed'),'true');}
 for(const i of [4,3,2,1,0]){await projected(p,'tube',i);assert.equal(await hole(p,i).getAttribute('aria-pressed'),'false');}
 await $(p,'tube-write').tap();await layout(p,scoreA.slice(1));await check(p,true);
 await tick(p,0).tap();await str(p,0).tap();await check(p,false);assert.match(await $(p,'result').innerText(),/源谱动作：需复查/);
 await str(p,4).tap();await check(p,true);
 assert.equal(await audio(p,'play-both',aDuet,30/92),20);
 await $(p,'transfer').tap();
 assert.equal(await p.locator('[data-tick] span').first().innerText(),'箏 —／尺八 —');
 assert.match(await $(p,'source').innerText(),/ハ/);assert.match(await $(p,'config').innerText(),/雲井調子/);
 await layout(p,scoreB);await check(p,true);
 await tick(p,5).tap();await str(p,12).tap();await check(p,false);
 assert.match(await $(p,'selection').innerText(),/A5/);
 await str(p,7).tap();await check(p,false);
 assert.match(await $(p,'selection').innerText(),/A♭4/);
 await $(p,'koto-rest').tap();await check(p,false);
 await $(p,'koto-hold').tap();await check(p,true);
 await $(p,'pin').tap();await $(p,'witness-string').selectOption('6');await $(p,'witness-check').tap();
 assert.equal(await $(p,'witness-result').getAttribute('data-passed'),'false');
 await $(p,'witness-string').selectOption('7');await $(p,'witness-check').tap();
 assert.equal(await $(p,'witness-result').getAttribute('data-passed'),'true');
 assert.match(await $(p,'witness-result').innerText(),/A4.*A♭4.*A4/);
 assert.equal(await audio(p,'play-both',bDuet,30/112),22);
 assert.equal(await audio(p,'witness-play',[[0,.48,69,3],[.70,.48,68,3],[1.40,.48,69,2]],1),6);
 const no=await browser.newPage({viewport:{width:320,height:720},reducedMotion:'reduce'});
 await no.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
 await no.goto(url);assert.ok(await $(no,'fallback').isVisible());
 await no.keyboard.press('Tab');assert.equal(await no.evaluate(()=>document.activeElement.className),'sx-skip');
 await no.keyboard.press('Enter');assert.equal(await no.evaluate(()=>document.activeElement.id),'sx-work');
 async function enter(l){await l.focus();await no.keyboard.press('Enter');}
 await enter(str(no,4));await enter($(no,'tube-write'));assert.match(await $(no,'selection').innerText(),/五弦 D4.*ロ D4/);
 await enter($(no,'play-source'));assert.match(await $(no,'audio').innerText(),/声音不可用/);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({documentedKumoiHold:true,guideRejectsEqualSoundWrongSourceAction:true,heldOutDifferentSourceAndTempo:true,projectedRailStringsAndAllFiveHoles320:true,
  trueTimingAndPitchOscillators:{guideDuet:20,heldOutDuet:22,witness:6},restAndAbsentKotoSilent:true,wrongOctaveAndNearPitchRejected:true,noCanvasAudioKeyboard:true,errors}));
}finally{await browser?.close();if(host?.close)host.close();else host?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
