'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const port=Number(process.env.QA_PORT||7484),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium';
const q=(p,s)=>p.locator('#esc-'+s),key=(p,s)=>q(p,s).press('Enter'),sel=(p,s,v)=>q(p,s).selectOption(v),off=async(p,s)=>A.ok(await q(p,s).isDisabled(),s),txt=(p,s)=>q(p,s).innerText();
const move=async(p,where)=>{await sel(p,'station',where);await key(p,'go');};
const cite=async(p,field,id)=>{await sel(p,'anchor',field);await sel(p,'excerpt',id);await key(p,'write-citation');};
const claim=async(p,a,b,w,r,cap='local-only')=>{
 for(const [s,v] of [['support',a],['counter',b],['window',w],['reason',r],['cap',cap]])await sel(p,s,v);
 await key(p,'write-claim');
};
const resultFlags=['source','quote','support','counter','window','reason','limit'];
async function verdict(p,good,bad=[]){
 A.ok(await q(p,'check').isEnabled(),'complete explicit same-mode comparison');
 await key(p,'check');A.equal(await q(p,'result').getAttribute('data-passed'),String(good));
 A.deepEqual((await q(p,'result').locator('li').allTextContents()).map(x=>x.endsWith('吻合')),resultFlags.map(x=>!bad.includes(x)));
}
const timeline=p=>q(p,'event-timeline').locator('li').evaluateAll(es=>es.map(e=>['startMs','endMs','midi','gainDropStart','gainDropEnd','gainDropTo'].map(k=>e.dataset[k]===undefined?null:Number(e.dataset[k]))));
async function begin(p,id){
 await sel(p,'sample',id);
 await p.evaluate(()=>__esc.origin=__esc.t);
 await key(p,'play');A.ok(await q(p,'stop').isEnabled());
}
async function advance(p,times){
 await p.evaluate(async ts=>{for(const t of ts){__esc.t=__esc.origin+t;await new Promise(r=>requestAnimationFrame(r));}},times);
}
async function show(p,id,ts){
 await begin(p,id);await advance(p,ts);
 await p.waitForFunction(()=>document.querySelector('#esc-stop').disabled);
}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:resolve(__dirname,'..'),env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(host).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('server unavailable');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const errors=[],outside=[];
  async function open(native){
   const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',...(native?{forcedColors:'active'}:{})});
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>r.request().url().startsWith(host+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
   await p.addInitScript(native=>{
    window.__esc={t:1000,origin:1000,taps:0,nodes:0,writes:0};
    performance.now=()=>__esc.t;
    if(native)HTMLCanvasElement.prototype.getContext=()=>null;
    const Audio=window.AudioContext??window.webkitAudioContext;
    if(Audio){const original=Audio.prototype.createOscillator;Audio.prototype.createOscillator=function(...a){__esc.nodes++;return original.apply(this,a);};}
    for(const op of ['setItem','removeItem','clear']){
     const orig=Storage.prototype[op];Storage.prototype[op]=function(...args){__esc.writes++;return orig.apply(this,args);};
    }
    document.addEventListener('touchstart',e=>{if(e.isTrusted&&e.target.closest('#esc-read'))__esc.taps++;},true);
   },native);
   await p.goto(host+'/english-source-counterclaim.html');
   await p.waitForFunction(x=>document.querySelector('#esc-stage-shell')?.dataset.visual===x,native?'native':'canvas');
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
   A.equal(await q(p,'canvas').isHidden(),native);A.equal(await q(p,'fallback').isVisible(),native);
   A.ok(await q(p,'review-panel').isHidden());return p;
  }
  const g=await open(false);
  const blank=await txt(g,'draft');A.deepEqual(await timeline(g),[]);
  await sel(g,'source','editor-note');await off(g,'write-source');
  A.equal(await txt(g,'draft'),blank);A.equal(await q(g,'passage').locator('q').count(),0);
  await q(g,'read').tap();A.equal(await g.evaluate(()=>__esc.taps),1);
  await key(g,'write-source');A.match(await txt(g,'draft'),/editor-note/);
  A.equal(await q(g,'passage').locator('q').count(),0);await off(g,'write-citation');
  await sel(g,'source','print-6');await off(g,'write-source');await key(g,'read');
  A.equal(await q(g,'passage').locator('q[lang=en]').count(),6);
  await sel(g,'anchor','quoteA');await sel(g,'excerpt','q2');
  await off(g,'write-citation');A.match(await txt(g,'draft'),/editor-note/);
  await key(g,'write-source');await cite(g,'quoteA','q1');
  await sel(g,'station','review');A.ok(await q(g,'review-panel').isHidden());await key(g,'go');
  A.equal(await g.evaluate(()=>document.activeElement.id),'esc-arrival');
  await q(g,'visual-only').check();await claim(g,'B','A','g3','handoff-gap');
  await off(g,'check');await sel(g,'sample','B');A.deepEqual(await timeline(g),[]);
  await begin(g,'B');A.equal((await timeline(g))[4][1],960);
  await sel(g,'sample','A');await off(g,'stop');A.deepEqual(await timeline(g),[]);
  A.match(await txt(g,'proof'),/尚无/);
  const gg=[145,445,505,625,745,865,930,995,1285,1490];
  await show(g,'A',gg.filter(t=>t!==930));A.match(await txt(g,'proof'),/尚无/,'all notes without the decisive silent window cannot certify');
  await show(g,'B',gg.filter(t=>t!==865&&t!==930));A.match(await txt(g,'proof'),/尚无/);
  await show(g,'B',gg);await off(g,'check');await show(g,'A',gg);
  A.deepEqual((await timeline(g))[4].slice(0,3),[840,900,67]);
  await verdict(g,false,['quote']);
  await move(g,'source');await cite(g,'quoteA','q2');await move(g,'review');
  await verdict(g,true);
  const authored=await txt(g,'draft');await sel(g,'window','g1');A.equal(await txt(g,'draft'),authored);
  await key(g,'write-claim');await verdict(g,false,['window']);
  await claim(g,'B','A','g3','handoff-gap','historic-recording');await verdict(g,false,['limit']);
  await q(g,'visual-only').uncheck();await off(g,'check');A.deepEqual(await timeline(g),[]);
  A.match(await txt(g,'proof'),/尚无/);
  A.deepEqual(await g.evaluate(()=>[__esc.nodes,__esc.writes]),[0,0]);await g.close();

  const h=await open(true);await h.locator('[data-esc-case=transfer]').press('Enter');
  await sel(h,'source','print-6');await key(h,'read');await key(h,'write-source');
  await cite(h,'quoteA','q5');await cite(h,'quoteCondition','q4');await cite(h,'quoteModal','q3');
  await move(h,'review');await q(h,'visual-only').check();
  await claim(h,'A','B','t3','quiet-level');
  const tt=[145,550,615,675,715,785,935,1230,1850],ct=[145,550,615,675,755,935,1085,1230,1850];
  await show(h,'A',tt.filter(t=>t!==935));A.match(await txt(h,'proof'),/尚无/,'skipping the held comparison window is not complete');
  await show(h,'A',tt);A.ok(await q(h,'event-timeline').locator('li').first().isVisible(),'no-Canvas user can see actual authored events');
  A.deepEqual((await timeline(h))[4],[750,1200,74,760,800,.04]);
  await show(h,'B',tt);A.deepEqual((await timeline(h))[4],[750,1200,74,null,null,null]);
  await verdict(h,false,['quote']);
  await move(h,'source');await cite(h,'quoteModal','q6');await move(h,'review');
  await verdict(h,true);
  await claim(h,'A','C','t3','quiet-level');await off(h,'check');
  await show(h,'C',ct);A.deepEqual((await timeline(h)).slice(3,5),[[880,1020,72,null,null,null],[1020,1200,74,1030,1060,.04]]);
  await verdict(h,false,['reason']);
  await claim(h,'A','C','t3','ongoing-alternation');await verdict(h,true);
  await claim(h,'A','B','t3','ongoing-alternation');await verdict(h,false,['reason']);
  await claim(h,'A','C','t3','ongoing-alternation','listener-guarantee');await verdict(h,false,['limit']);
  await h.locator('[data-esc-case=guide]').press('Enter');
  A.match(await txt(h,'proof'),/尚无/);A.deepEqual(await timeline(h),[]);
  await h.locator('[data-esc-case=transfer]').press('Enter');await off(h,'check');A.match(await txt(h,'proof'),/尚无/);
  A.deepEqual(await h.evaluate(()=>[__esc.nodes,__esc.writes]),[0,0]);await h.close();
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),trustedTouchRead:true,wrongSourceBlocked:true,wrongQuoteAndWindowAndLimitRejected:true,skippedAndStoppedNoReceipt:true,canvasDeniedRawEvents:true,twoTransferReasons:true,noAudioOrStorageForVisual:true}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
