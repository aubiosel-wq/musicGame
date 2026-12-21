'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const port=Number(process.env.QA_PORT||7489),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium';
const q=(p,s)=>p.locator('#ard-'+s),key=(p,s)=>q(p,s).press('Enter'),sel=(p,s,v)=>q(p,s).selectOption(v),txt=(p,s)=>q(p,s).innerText();
const off=async(p,n)=>A.ok(await q(p,n).isDisabled(),n);
const flags=['source','roots','coverage','claim','witness','decision','reason','keep'];
const timeline=p=>q(p,'timeline').locator('li[data-midi]').evaluateAll(es=>es.map(e=>[+e.dataset.fromMs,+e.dataset.toMs,+e.dataset.midi]));
async function advance(p,values){
 await p.evaluate(async xs=>{for(const t of xs){__ard.now=__ard.start+t;await new Promise(r=>requestAnimationFrame(r));}},values);
}
async function travel(p,s){
 await sel(p,'station',s);await p.evaluate(()=>__ard.start=__ard.now);await key(p,'go');
 if(await q(p,'station').isDisabled())await advance(p,[270,540,810,1085]);
 await q(p,s+'-panel').waitFor({state:'visible'});
 A.equal(await p.evaluate(()=>document.activeElement.id),'ard-arrival');
}
async function start(p,id){
 await sel(p,'record',id);
 if(await q(p,'read-record').isEnabled())await key(p,'read-record');
 await p.evaluate(()=>__ard.start=__ard.now);
 await key(p,'observe');A.ok(await q(p,'stop').isEnabled(),'active explicit observation');
}
async function finish(p,ms,steps){
 const n=Math.max(3,Math.ceil(ms/80));
 await advance(p,[...(steps??Array.from({length:n},(_,i)=>ms*(i+.5)/n)),ms+5]);
 await p.waitForFunction(()=>document.querySelector('#ard-stop').disabled);
}
async function observe(p,id,ms){
 await start(p,id);await finish(p,ms);
 A.ok((await txt(p,'proof')).includes(id+'（时间图）'),id+' has an explicit timeline receipt');
}
async function write(p,left,right,claim,witness,decision,reason,keep){
 for(const [s,v] of Object.entries({'cite-source':'print',left,right,claim,witness,decision,reason,...(keep?{keep}:{})}))await sel(p,s,v);
 await key(p,'write');await off(p,'file');
}
async function check(p,bad=[]){
 await key(p,'check');A.equal(await q(p,'result').getAttribute('data-passed'),String(!bad.length));
 const actual=(await q(p,'result').locator('li').allTextContents()).map(x=>x.endsWith('：相符'));
 A.deepEqual(actual,flags.map(x=>!bad.includes(x)));
 A.equal(await q(p,'file').isEnabled(),!bad.length);
}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:resolve(__dirname,'..'),env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(host).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('server unavailable');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--no-sandbox']}:{})});
  const errors=[],outside=[];
  async function open(native){
   const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:native?'reduce':'no-preference',...(native?{forcedColors:'active'}:{})});
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>r.request().url().startsWith(host+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
   await p.addInitScript(native=>{
    window.__ard={now:10000,start:10000,tap:0,storage:0,nodes:0};
    performance.now=()=>__ard.now;
    const r=requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>r(()=>cb(__ard.now));
    if(native)HTMLCanvasElement.prototype.getContext=()=>null;
    for(const op of ['setItem','removeItem','clear']){
     const orig=Storage.prototype[op];Storage.prototype[op]=function(...a){__ard.storage++;return orig.apply(this,a);};
    }
    const ac=window.AudioContext??window.webkitAudioContext;
    if(ac){const orig=ac.prototype.createBufferSource;ac.prototype.createBufferSource=function(...a){__ard.nodes++;return orig.apply(this,a);};}
    document.addEventListener('touchstart',e=>{if(e.isTrusted&&e.target.closest('#ard-read-source'))__ard.tap++;},true);
   },native);
   await p.goto(host+'/archive-revision-dispatch.html');
   await p.waitForFunction(x=>document.querySelector('#ard-stage-shell')?.dataset.renderer===x,native?'native':'canvas');
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
   A.equal(await q(p,'canvas').isHidden(),native);A.equal(await q(p,'fallback').isVisible(),native);
   A.match(await txt(p,'version'),/V1/);A.match(await txt(p,'proof'),/尚无/);
   return p;
  }
  const g=await open(false);
  await sel(g,'source','print');A.match(await txt(g,'source-detail'),/尚未/);
  await q(g,'read-source').tap();A.equal(await g.evaluate(()=>__ard.tap),1);
  const blank=await txt(g,'draft');
  await sel(g,'station','media');A.ok(await q(g,'source-panel').isVisible());A.ok(await q(g,'media-panel').isHidden());
  await g.evaluate(()=>__ard.start=__ard.now);
  await key(g,'go');await off(g,'station');A.match(await txt(g,'arrival'),/正前往/);
  await advance(g,[270]);A.ok(await q(g,'media-panel').isHidden());A.equal(await txt(g,'draft'),blank);
  await advance(g,[545]);await q(g,'media-panel').waitFor({state:'visible'});
  A.equal(await g.evaluate(()=>document.activeElement.id),'ard-arrival');
  await q(g,'visual-only').check();
  await off(g,'expand');A.equal(await q(g,'record').locator('option[value=g-a-full]').count(),0);
  await sel(g,'record','g-a-cut');await off(g,'observe');A.deepEqual(await timeline(g),[]);
  await start(g,'g-a-cut');A.deepEqual(await timeline(g),[[960,1020,64]]);A.match(await txt(g,'timeline'),/960.*1020.*未提供，不是静默/);
  await finish(g,60,[5,25]);A.match(await txt(g,'proof'),/尚无/);
  await start(g,'g-a-cut');await advance(g,[29]);A.match(await txt(g,'playhead'),/980/);
  await key(g,'stop');A.match(await txt(g,'proof'),/尚无/);
  await observe(g,'g-a-cut',60);await observe(g,'g-b',1440);
  await travel(g,'review');await write(g,'g-b','g-a-cut','g-handoff','g-gap','refute','observed-gap');
  await check(g,['decision','reason']);A.match(await txt(g,'initial'),/未签发/);
  await write(g,'g-b','g-a-cut','g-handoff','g-gap','unknown','coverage-gap');
  await check(g);A.match(await txt(g,'initial'),/未签发/);await key(g,'file');
  const initial=await txt(g,'initial');A.match(initial,/V1.*旧封套/);A.match(initial,/还不能判断/);
  await travel(g,'media');await sel(g,'record','g-a-cut');A.match(await txt(g,'version'),/V1/);
  await key(g,'expand');A.match(await txt(g,'version'),/V2/);A.equal(await txt(g,'initial'),initial);
  await observe(g,'g-a-edge',119);A.match(await txt(g,'timeline'),/901.*1020.*未提供/);
  await observe(g,'g-a-full',1440);const all=await timeline(g);
  A.ok(all.some(x=>x[1]===900)&&all.some(x=>x[0]===960));A.ok(!all.some(x=>x[0]<960&&x[1]>900));
  await travel(g,'review');await write(g,'g-b','g-a-edge','g-handoff','g-gap','refute','observed-gap','source-only');await check(g,['coverage','reason']);
  await write(g,'g-b','g-a-full','g-handoff','g-gap','refute','observed-gap','source-only');await check(g);
  await key(g,'file');A.match(await txt(g,'revision'),/V2.*当前/);A.equal(await txt(g,'initial'),initial);
  A.deepEqual(await g.evaluate(()=>[__ard.storage,__ard.nodes]),[0,0]);await g.close();

  const t=await open(true);await t.locator('[data-ard-case=transfer]').press('Enter');
  await sel(t,'source','print');await key(t,'read-source');await travel(t,'media');await q(t,'visual-only').check();
  for(const id of ['t-a-late','t-a-copy','t-c-late'])await observe(t,id,120);
  A.deepEqual(await timeline(t),[[1060,1180,74]]);
  A.match(await txt(t,'timeline'),/0\.04.*从原音内部开始/);
  await travel(t,'review');await write(t,'t-a-late','t-a-copy','t-late','t-late','support-scoped','equal-late');await check(t,['roots']);
  await write(t,'t-a-late','t-c-late','t-late','t-late','support-scoped','equal-late');await check(t);await key(t,'file');
  const keep=await txt(t,'initial');A.match(keep,/本窗口内获得支持/);
  await travel(t,'media');await key(t,'expand');await observe(t,'t-a-full',1800);await observe(t,'t-c-full',1800);
  const c=await timeline(t);
  A.ok(c.some(x=>x[0]===880&&x[1]===1020&&x[2]===72)&&c.some(x=>x[0]===1020&&x[1]===1200&&x[2]===74));
  await travel(t,'review');await write(t,'t-a-full','t-c-full','t-broad','t-pivot','refute','late-alternation','erase');await check(t,['keep']);
  await write(t,'t-a-full','t-c-full','t-broad','t-pivot','refute','late-alternation','late-only');await check(t);await key(t,'file');
  A.equal(await txt(t,'initial'),keep);A.match(await txt(t,'revision'),/保留先前窄窗中已证实的观察/);
  A.deepEqual(await t.evaluate(()=>[__ard.storage,__ard.nodes]),[0,0]);
  await key(t,'reset');A.match(await txt(t,'version'),/V1/);A.match(await txt(t,'proof'),/尚无/);
  A.match(await txt(t,'initial'),/未签发/);A.match(await txt(t,'revision'),/未签发/);await t.close();
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),noCanvas:true,trustedTouchRead:true,shortClipThreeBins:true,cropCannotClaimSilence:true,deliberateTravel:true,writtenHistoryFrozen:true,sameRootRejected:true,heldNarrowKept:true,noAudioOrStoresInTimeline:true}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
