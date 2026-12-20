/* M341 genuine UI on a deterministic display clock; production audio tested separately by native PCM. */
const A=require('node:assert/strict');
const {open}=require('./m341-gong-cycle-runner.cjs');
const q=(p,id)=>p.locator('#jgc-'+id);
const key=(p,id)=>q(p,id).press('Enter');
const sel=(p,id,v)=>q(p,id).selectOption(String(v));
const text=(p,id)=>q(p,id).innerText();
const off=async(p,id)=>A.ok(await q(p,id).isDisabled(),'expected disabled: '+id);
const on=async(p,id)=>A.ok(await q(p,id).isEnabled(),'expected enabled: '+id);
const hide=async(p,id)=>A.ok(await q(p,id).isHidden(),'expected hidden: '+id);
const openPanel=(p,id)=>q(p,id+'-panel').waitFor({state:'visible'});
const mark=p=>p.evaluate(()=>{__jgc.start=__jgc.time;});
const advance=(p,positions)=>p.evaluate(async points=>{
 for(const stamp of points){
  __jgc.time=__jgc.start+stamp;
  await new Promise(resolve=>requestAnimationFrame(resolve));
 }
},positions);
const points=(duration)=>Array.from({length:Math.ceil(duration/31)},(_,i)=>i*31);
async function finish(p,duration){
 await advance(p,[...points(duration),duration+5]);
 await p.waitForFunction(()=>document.querySelector('#jgc-stop').disabled);
}
async function travel(p,prev,next,preselected=false){
 const before=await text(p,'draft');
 if(preselected)A.equal(await q(p,'station').inputValue(),next);else await sel(p,'station',next);
 await openPanel(p,prev);await hide(p,next+'-panel');A.equal(await text(p,'draft'),before);
 await mark(p);await key(p,'go');
 if(await q(p,'station').isDisabled())await advance(p,[150,300,450,600,750,900,1050,1200,1400,1650,1900,2100]);
 await openPanel(p,next);A.equal(await text(p,'draft'),before);
 A.equal(await p.evaluate(()=>document.activeElement.id),'jgc-arrival');
}
async function start(p,type,v){
 if(v)await sel(p,'return-version',v);
 await mark(p);await key(p,type==='return'?'play-return':'play-'+type);await on(p,'stop');
}
async function aim(p,expected){
 const proof=await text(p,'proof');
 for(const [name,label] of Object.entries({a:'甲完整片段',b:'乙完整片段',ar:'甲回接片段',br:'乙回接片段'})){
  A.equal(proof.includes(label+'：已呈现'),!!expected.includes(name),proof);
 }
}
async function noLeak(p){
 await hide(p,'result');A.equal(await q(p,'result').getAttribute('data-passed'),null);
 A.equal(await p.locator('.jgc [data-correct], .jgc [data-answer], #jgc-event-timeline [data-passed]').count(),0);
}
async function write(p,fields){
 const before=await text(p,'draft');
 for(const [name,v] of Object.entries(Object.fromEntries(['take','marker','terminal','entry','next','basis'].map((k,i)=>[k,fields[i]]))))await sel(p,name,v);
 A.equal(await text(p,'draft'),before,'preselection silently changed draft');
 await key(p,'write');await noLeak(p);
}
async function grade(p,flags){
 await on(p,'check');await noLeak(p);await key(p,'check');
 A.equal(await q(p,'result').getAttribute('data-passed'),String(Object.values(flags).every(Boolean)));
 const ls=await q(p,'result').locator('li').evaluateAll(es=>es.map(e=>[e.dataset.check,e.textContent.trim()]));
 A.equal(ls.length,6,JSON.stringify(ls));
 if(ls.every(([name])=>name!==undefined))A.deepEqual(Object.fromEntries(ls.map(([name,s])=>[name,s.endsWith('：符合')])),flags);
 else A.deepEqual(ls.map(([,s])=>s.endsWith('：符合')),['phase','marker','terminal','pickup','evidence','nextCycle'].map(k=>flags[k]));
}
const all={phase:true,marker:true,terminal:true,pickup:true,evidence:true,nextCycle:true};
const rows=(k,version,scope)=>{
 const guide=k==='guide',beats=guide?16:32,tick=guide?200:150,interior=guide?8:24,accepted=guide?'a':'b';
 const c=scope==='return',end=guide?2000:3980,last=guide?6:20;
 const lens={pulse:44,marker:116,gong:148},r=[];
 for(let i=1;i<=beats;i++){
  if(c&&last<i&&i<interior)continue;
  const at=c&&i>=interior?end+(i-interior)*tick:80+(i-1)*tick;
  const common=(guide?[4,12]:[8,16]).includes(i);
  const special=i===(version===accepted?beats:interior)?'gong':common||i===(version===accepted?interior:beats)?'marker':null;
  for(const role of ['pulse',...(special?[special]:[])])r.push([role+'-'+i,role,i,at,at+lens[role],at*48,(at+lens[role])*48]);
 }
 return r;
};
async function events(p,k,v,s){
 const got=await q(p,'event-timeline').locator('li[data-role]').evaluateAll(es=>es.map(({dataset:d})=>
 [d.id,d.role,+d.beat,+d.atMs,+d.endMs,+d.startSample,+d.endSample]));
 A.deepEqual(got,rows(k,v,s));
}
(async()=>{
 const run=await open(),errors=[],outside=[];
 try{
  async function page(native){
   const p=await run.browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:native?'reduce':'no-preference'});
   p.on('pageerror',e=>errors.push(e.stack??String(e)));
   await p.route('**/*',r=>{
    const url=r.request().url();
    if(url.startsWith(run.url+'/'))return r.continue();
    outside.push(url);return r.abort();
   });
   await p.addInitScript(({native})=>{
    const stats=window.__jgc={time:20000,start:20000,storage:0,sources:0,touch:0,trustedGo:0,canvasClick:0};
    performance.now=()=>stats.time;
    const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>raf(()=>f(stats.time));
    if(native)HTMLCanvasElement.prototype.getContext=()=>null;
    for(const call of ['setItem','removeItem','clear']){
     const method=Storage.prototype[call];Storage.prototype[call]=function(...a){stats.storage++;return method.apply(this,a);};
    }
    const context=window.AudioContext??window.webkitAudioContext;
    if(context){
     const old=context.prototype.createBufferSource;
     context.prototype.createBufferSource=function(...a){stats.sources++;return old.apply(this,a);};
    }
    document.addEventListener('touchstart',e=>{if(e.isTrusted&&e.target.closest('#jgc-read'))stats.touch++;},true);
    document.addEventListener('click',e=>{if(e.isTrusted&&e.target.closest('#jgc-go'))stats.trustedGo++;if(e.isTrusted&&e.target.closest('#jgc-canvas'))stats.canvasClick++;},true);
   },{native});
   await p.goto(run.url+'/javanese-gong-cycle.html');
   await p.waitForFunction(r=>document.querySelector('#jgc-stage-shell')?.dataset.renderer===r,native?'native':'canvas');
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);await openPanel(p,'score');
   A.equal(await q(p,'fallback').isVisible(),native);await noLeak(p);
   A.ok(await p.getByText(/教学用原创.*并非某首原曲/).isVisible(),'original-grid attribution is not visible');
   A.equal(await q(p,'event-timeline').locator('li[data-role]').count(),0);
   if(!native){
    const drawn=await q(p,'canvas').evaluate(c=>{
     const ctx=c.getContext('2d'),d=ctx.getImageData(0,0,c.width,c.height).data;
     const rgb=new Set();for(let i=0;i<d.length;i+=127*4)if(d[i+3])rgb.add(d[i]+','+d[i+1]+','+d[i+2]);
     return rgb.size;
    });A.ok(drawn>=8,'Canvas 3D view has no meaningful rendered pixels');
   }
   return p;
  }

  const g=await page(false);
  await q(g,'read').tap();A.ok(await g.evaluate(()=>__jgc.touch)>0);await noLeak(g);
  const canvas=q(g,'canvas'), canvasWidth=await canvas.evaluate(c=>c.clientWidth);
  await canvas.tap({position:{x:Math.floor(canvasWidth/2),y:70}});
  A.ok(await g.evaluate(()=>__jgc.canvasClick)>0,'no trusted station tap on actual Canvas');
  await travel(g,'score','observe',true);await q(g,'visual-only').check();await aim(g,[]);
  A.equal(await q(g,'event-timeline').locator('li[data-role]').count(),0);
  await key(g,'read-stamp');await noLeak(g);
  await start(g,'b');await advance(g,[88,400]);await key(g,'stop');await aim(g,[]);
  await start(g,'b');await advance(g,[3405]);
  await g.waitForFunction(()=>document.querySelector('#jgc-stop').disabled);await aim(g,[]);
  await start(g,'a');await events(g,'guide','a','full');await finish(g,3400);await aim(g,['a']);
  await start(g,'b');await events(g,'guide','b','full');await finish(g,3400);await aim(g,['a','b']);
  await start(g,'return','b');await events(g,'guide','b','return');
  await advance(g,[80,1400,1900]);A.match(await text(g,'playhead'),/来源间歇.*不补猜遗漏的源拍/);await noLeak(g);
  await advance(g,[2000,2001]);A.match(await text(g,'playhead'),/原谱第\s*8\s*拍/);
  await key(g,'stop');await aim(g,['a','b']);
  await start(g,'return','b');await events(g,'guide','b','return');await finish(g,3920);await aim(g,['a','b','br']);
  await travel(g,'observe','check');await write(g,['b',16,8,8,17,'source-stamp']);
  await grade(g,{...all,phase:false,marker:false,terminal:false});
  await write(g,['a',8,16,8,17,'source-stamp']);await off(g,'check');
  await travel(g,'check','observe');await start(g,'return','a');await events(g,'guide','a','return');await finish(g,3920);
  await aim(g,['a','b','ar','br']);
  await travel(g,'observe','check');
  await write(g,['a',8,16,8,16,'source-stamp']);await grade(g,{...all,nextCycle:false});
  await write(g,['a',8,16,8,17,'count-gap']);await grade(g,{...all,evidence:false});
  await write(g,['a',8,16,8,17,'source-stamp']);await grade(g,all);
  A.deepEqual(await g.evaluate(()=>[__jgc.storage,__jgc.sources]),[0,0]);
  A.ok(await g.evaluate(()=>__jgc.trustedGo)>=4);await g.close();

  const t=await page(true);
  await t.locator('[data-jgc-case=transfer]').press('Enter');await key(t,'read');
  await travel(t,'score','observe');await q(t,'visual-only').check();await key(t,'read-stamp');
  await start(t,'a');await events(t,'transfer','a','full');await finish(t,5000);
  await start(t,'b');await events(t,'transfer','b','full');await finish(t,5000);
  await start(t,'return','b');await events(t,'transfer','b','return');await finish(t,5450);await aim(t,['a','b','br']);
  await travel(t,'observe','check');
  await write(t,['b',24,32,23,32,'react-fast']);await grade(t,{...all,pickup:false,nextCycle:false,evidence:false});
  await write(t,['b',24,32,24,33,'source-stamp']);await grade(t,all);
  await key(t,'reset');await openPanel(t,'score');await noLeak(t);await aim(t,[]);
  A.deepEqual(await t.evaluate(()=>[__jgc.storage,__jgc.sources]),[0,0]);
  A.ok(await t.evaluate(()=>__jgc.trustedGo)>=2);await t.close();
  A.deepEqual({errors,outside},{errors:[],outside:[]});
  console.log(JSON.stringify({engine:run.engine,version:run.browser.version(),passed:true,scope:['320px trusted touch & painted Canvas guide','320px keyboard no-Canvas transfer','same-count swapped roles at terminal/interior','projected next downbeat differs from terminal','withheld pause stop/replay and scoped complete receipts','no reveal before check, no network/storage/audio in visual mode']},null,2));
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
