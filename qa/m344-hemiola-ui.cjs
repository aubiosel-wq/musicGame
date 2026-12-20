/* M344 production UI with trusted input and a controlled visual clock.
   Live AudioContext and independently verified PCM are covered separately. */
const A=require('node:assert/strict');
const {open}=require('./m344-hemiola-runner.cjs');
const q=(p,id)=>p.locator('#hb-'+id);
const beat=(p,id)=>p.locator('[data-hb-beat="'+id+'"]');
const play=(p,id)=>p.locator('[data-hb-play="'+id+'"]');
const proof=(p,id)=>p.locator('[data-hb-proof="'+id+'"]');
const choose=(p,id,v)=>q(p,id).selectOption(String(v));
const key=(p,id)=>q(p,id).press('Enter');
const absDuration=2080;
const allSources=['score','a','b'];

const begin=p=>p.evaluate(()=>{window.__hbQA.start=window.__hbQA.now;});
const steps=(p,ms)=>p.evaluate(async positions=>{
 for(const t of positions){
  __hbQA.now=__hbQA.start+t;
  await new Promise(resolve=>requestAnimationFrame(resolve));
 }
},ms);
const beforeCheck=async p=>{
 A.equal(await q(p,'feedback').getAttribute('data-passed'),null,'grade leaked before explicit Check');
 A.equal(await p.locator('main [data-answer], main [data-correct], main [data-solution]').count(),0,'premarked answer found');
};
async function evidence(p,expected){
 for(const s of allSources)A.equal(await proof(p,s).getAttribute('data-complete'),String(expected.includes(s)),'receipt '+s);
}
async function start(p,id){
 await begin(p);await play(p,id).press('Enter');await q(p,'stop').waitFor({state:'visible'});
 A.ok(await q(p,'stop').isEnabled(),'explicitly selected source did not start');
}
const cfg={
 guide:{first:1,tick:250,dur:155,last:8,a:[1,3,5],b:[1,4,6]},
 transfer:{first:-1,tick:200,dur:125,last:8,a:[1,2,5],b:[1,3,5]}
};
function referenceRows(id,marks){
 const c=cfg[id];
 return Array.from({length:c.last-c.first+1},(_,i)=>{
  const b=c.first+i,at=80+i*c.tick;
  return [b,marks.includes(b)||b===7,at*48,(at+c.dur)*48];
 });
}
async function timeline(p,id,marks){
 const rows=await q(p,'timeline').locator('li[data-beat]').evaluateAll(es=>es.map(({dataset:d})=>[+d.beat,d.accent==='true',+d.startSample,+d.endSample]));
 A.deepEqual(rows,referenceRows(id,marks),id+' timeline');
}
async function finish(p){
 const progress=Array.from({length:Math.ceil(absDuration/38)},(_,i)=>i*38);
 await steps(p,[...progress,absDuration+12]);
 await p.waitForFunction(()=>document.querySelector('#hb-stop').disabled);
}
async function compare(p,id,source){
 await start(p,source);await timeline(p,id,source==='score'?[1,4]:cfg[id][source]);await finish(p);
}
const marks=(p,id)=>q(p,id).getAttribute('data-marks');
async function nativeMarks(p,requested){
 const old=await marks(p,'draft');
 const current=(await marks(p,'pending')??'').split(',').filter(Boolean).map(Number);
 for(const n of [...current.filter(n=>!requested.includes(n)),...requested.filter(n=>!current.includes(n))]){
  await beat(p,n).press('Space');
 }
 A.equal(await marks(p,'pending'),requested.join(','));
 A.equal(await marks(p,'draft'),old,'draft changed before explicit Write');
}
async function write(p,{version,requested,returned,basis='accent-placement'}){
 const old=await marks(p,'draft'), prior=await q(p,'feedback').getAttribute('data-passed');
 await choose(p,'take',version);await choose(p,'return',returned);await choose(p,'basis',basis);
 A.equal(await marks(p,'draft'),old,'native selectors changed committed draft');
 const visible=await q(p,'feedback').getAttribute('data-passed');
 A.ok(visible===null||visible===prior,'preselection computed a new grade');
 await key(p,'write');
 A.equal(await marks(p,'draft'),requested.join(','));
 await beforeCheck(p);
}
async function grade(p,want){
 A.ok(await q(p,'check').isEnabled());
 await beforeCheck(p);await key(p,'check');
 A.equal(await q(p,'feedback').getAttribute('data-passed'),String(want));
}

(async()=>{
 const run=await open(),errors=[],outside=[];
 try{
  async function openPage(native){
   const p=await run.browser.newPage({viewport:{width:320,height:650},hasTouch:true,reducedMotion:native?'reduce':'no-preference'});
   p.on('pageerror',e=>errors.push(e.stack??String(e)));
   await p.route('**/*',r=>{
    const url=r.request().url();if(url.startsWith(run.origin+'/'))return r.continue();
    outside.push(url);return r.abort();
   });
   await p.addInitScript(native=>{
    const qa=window.__hbQA={now:20000,start:20000,storage:0,sources:0,canvasTouch:0,openTouch:0};
    performance.now=()=>qa.now;
    const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>raf(()=>f(qa.now));
    if(native)HTMLCanvasElement.prototype.getContext=()=>null;
    for(const name of ['setItem','removeItem','clear']){
     const method=Storage.prototype[name];Storage.prototype[name]=function(...a){qa.storage++;return method.apply(this,a);};
    }
    const C=window.AudioContext??window.webkitAudioContext;
    if(C){
     const old=C.prototype.createBufferSource;
     C.prototype.createBufferSource=function(...a){qa.sources++;return old.apply(this,a);};
    }
    document.addEventListener('touchstart',e=>{
     if(e.isTrusted&&e.target.id==='hb-canvas')qa.canvasTouch++;
     if(e.isTrusted&&e.target.closest('#hb-open'))qa.openTouch++;
    },true);
   },native);
   A.equal((await p.goto(run.origin+'/hemiola-bridge.html')).status(),200);
   await p.waitForFunction(renderer=>document.querySelector('#hb-stage-shell')?.dataset.renderer===renderer,native?'native':'canvas');
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
   A.equal(await q(p,'fallback').isVisible(),native);
   A.ok(await q(p,'check').isDisabled(),'grade without committed comparison');
   await beforeCheck(p);await evidence(p,[]);
   A.equal(await q(p,'timeline').locator('li[data-beat]').count(),0);
   A.equal(await marks(p,'draft'),'');
   if(!native){
    const colors=await q(p,'canvas').evaluate(c=>{
     const {data}=c.getContext('2d').getImageData(0,0,c.width,c.height),set=new Set();
     for(let j=0;j<data.length;j+=101*4)if(data[j+3])set.add(data[j]+' '+data[j+1]+' '+data[j+2]);
     return set.size;
    });
    A.ok(colors>=8,'projection must paint a meaningful Canvas scene');
   }
   return p;
  }
  async function quiet(p){
   A.deepEqual(await p.evaluate(()=>[__hbQA.storage,__hbQA.sources,localStorage.length,sessionStorage.length]),[0,0,0,0]);
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  }

  const g=await openPage(false);
  await q(g,'open').tap();
  A.ok(await g.evaluate(()=>__hbQA.openTouch)>0,'read score did not use real touch');
  await q(g,'visual').check();await evidence(g,[]);await beforeCheck(g);
  for(const b of [1,3,5]){
   const position=await q(g,'canvas').evaluate(async(c,n)=>{
    const {projectHemiolaBridge}=await import('/src/hemiola-bridge-scene.js');
    const projection=projectHemiolaBridge(c.clientWidth,c.clientHeight,{opened:true,view:'perspective'});
    const hit=projection.targets.find(x=>x.beat===n);
    if(!hit)throw Error('projected beat not in canvas: '+n);
    return {x:hit.x+hit.w/2,y:hit.y+hit.h/2};
   },b);
   await q(g,'canvas').tap({position});
  }
  A.equal(await g.evaluate(()=>__hbQA.canvasTouch),3);
  A.equal(await marks(g,'pending'),'1,3,5','real projected taps did not place edit accents');
  A.equal(await marks(g,'draft'),'','projected preselection changed committed draft');
  A.ok(await q(g,'check').isDisabled());
  await start(g,'score');await steps(g,[90,280]);await key(g,'stop');await evidence(g,[]);
  // A wall-clock jump cannot be mistaken for observing all visual attacks.
  await start(g,'score');await steps(g,[absDuration+12]);
  await g.waitForFunction(()=>document.querySelector('#hb-stop').disabled);
  await evidence(g,[]);
  for(const [i,s] of allSources.entries()){
   await compare(g,'guide',s);await evidence(g,allSources.slice(0,i+1));await beforeCheck(g);
  }
  await nativeMarks(g,[1,4,6]);
  await write(g,{version:'b',requested:[1,4,6],returned:7});await grade(g,false);
  // Recommit the same score's edits, not a different meter.
  await nativeMarks(g,[1,3,5]);
  await write(g,{version:'a',requested:[1,3,5],returned:8});await grade(g,false);
  await write(g,{version:'a',requested:[1,3,5],returned:7,basis:'changed-meter'});await grade(g,false);
  await write(g,{version:'a',requested:[1,3,5],returned:7});
  await start(g,'draft');await timeline(g,'guide',[1,3,5]);await finish(g);
  await evidence(g,allSources);await grade(g,true);await quiet(g);await g.close();

  const t=await openPage(true);
  await t.locator('[data-hb-case="transfer"]').press('Enter');await key(t,'open');
  await q(t,'visual').check();await evidence(t,[]);await beforeCheck(t);
  for(const s of allSources)await compare(t,'transfer',s);
  await evidence(t,allSources);
  await nativeMarks(t,[1,2,5]);
  await write(t,{version:'a',requested:[1,2,5],returned:7});await grade(t,false);
  await nativeMarks(t,[1,3,5]);
  await write(t,{version:'b',requested:[1,3,5],returned:7,basis:'count-only'});await grade(t,false);
  await write(t,{version:'b',requested:[1,3,5],returned:7});await grade(t,true);
  await quiet(t);await t.close();
  A.deepEqual({errors,outside},{errors:[],outside:[]});
  console.log(JSON.stringify({engine:run.engine,version:run.browser.version(),passed:true,width:320,
   scope:['trusted Canvas touch and no-Canvas keyboard','exact score/A/B and draft event rows','same-count foils and separate next-bar downbeat','visual interruption and missing frames do not grant proof','no pre-reveal grade, automatic write, audio or persistence']},null,2));
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
