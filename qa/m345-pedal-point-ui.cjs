/* Production UI; trusted inputs, controlled visual-clock witness. No device/audio claim here. */
const A=require('node:assert/strict');
const {open}=require('./m345-pedal-point-runner.cjs');
const q=(p,id)=>p.locator('#bp-'+id);
const play=(p,id)=>p.locator('[data-bp-play="'+id+'"]');
const proof=(p,id)=>p.locator('[data-bp-proof="'+id+'"]');
const key=(p,id)=>q(p,id).press('Enter');
const sources=['upper','a','b'];
const spec={
 guide:{midi:48,span:560,good:'a',foil:'b',upper:[[60,64,67],[59,62,65,67],[60,65,69]]},
 transfer:{midi:40,span:460,good:'b',foil:'a',upper:[[64,68,71],[63,66,69,71],[61,64,68]]}
};
const begin=p=>p.evaluate(()=>{__bpQA.start=__bpQA.now;});
const advance=(p,ms)=>p.evaluate(async positions=>{
 for(const t of positions){
  __bpQA.now=__bpQA.start+t;
  await new Promise(resolve=>requestAnimationFrame(resolve));
 }
},ms);
const assignments=(p,id)=>q(p,id).evaluate(el=>[el.dataset.version,el.dataset.relations]);
async function hideGrade(p){
 A.equal(await q(p,'result').getAttribute('data-passed'),null,'grade before explicit check');
 A.equal(await p.locator('main [data-answer],main [data-correct],main [data-solution]').count(),0,'answer-labelled markup');
}
async function evidence(p,expected){
 for(const s of sources)A.equal(await proof(p,s).getAttribute('data-complete'),String(expected.includes(s)),'receipt for '+s);
}
async function start(p,s){
 await begin(p); await play(p,s).press('Enter');
 A.ok(await q(p,'stop').isEnabled(),'explicit playback did not start');
}
const spanRows=(k,s)=>{
 let events=k.upper.flatMap((tones,i)=>tones.map(m=>['upper',i,m,80+i*k.span,80+(i+1)*k.span]));
 if(s===k.good)events.push(['pedal',null,k.midi,80,80+3*k.span]);
 else if(s===k.foil)for(let i=0;i<3;i++)events.push(['pedal',i,k.midi,80+i*k.span,80+(i+1)*k.span]);
 return events.sort((a,b)=>a[3]-b[3]||a[2]-b[2]).map(row=>[...row,row[3]*48,row[4]*48]);
};
async function timeline(p,id,s){
 const actual=await q(p,'timeline').locator('li[data-role]').evaluateAll(rows=>rows.map(({dataset:d})=>
   [d.role,d.span===''||d.span==='null'||d.span===undefined?null:Number(d.span),Number(d.pitch),Number(d.atMs),Number(d.endMs),Number(d.startSample),Number(d.endSample)]));
 A.deepEqual(actual,spanRows(spec[id],s),id+' '+s+' independently timed visual events');
}
async function finish(p,id){
 const d=180+3*spec[id].span;
 await advance(p,[...Array.from({length:Math.ceil(d/48)},(_,i)=>i*48),d-5,d+10]);
 await p.waitForFunction(()=>document.querySelector('#bp-stop').disabled);
}
async function compare(p,id,s){await start(p,s);await timeline(p,id,s);await finish(p,id);}
async function write(p,{version,relations,basis='held-through-foreign'}){
 const old=await assignments(p,'draft');
 await q(p,'version').selectOption(version);
 for(let i=0;i<3;i++)await q(p,'members-'+i).selectOption(relations[i]);
 await q(p,'boundary').selectOption(basis);
 A.deepEqual(await assignments(p,'draft'),old,'preselection changed stored draft');
 A.deepEqual(await assignments(p,'pending'),[version,relations.join(',')]);
 A.ok(await q(p,'write').isEnabled(),'completed edit cannot be written');
 await key(p,'write');
 A.deepEqual(await assignments(p,'draft'),[version,relations.join(',')]);
 await hideGrade(p);
}
async function check(p,success,wrong=[]){
 A.ok(await q(p,'check').isEnabled(),'compared committed draft cannot be checked');
 await hideGrade(p);await key(p,'check');
 A.equal(await q(p,'result').getAttribute('data-passed'),String(success));
 for(const name of ['continuity','membership-0','membership-1','membership-2','basis']){
  const row=q(p,'result').locator('[data-check="'+name+'"]');
  A.equal(await row.count(),1,'missing distinct grade for '+name);
  const tx=await row.textContent();
  if(wrong.includes(name))A.match(tx,/需|不|重试|错误/,name);
  else A.match(tx,/符合|正确|通过/,name);
 }
}
(async()=>{
 const run=await open(),errors=[],outside=[];
 try{
  async function view(native){
   const p=await run.browser.newPage({viewport:{width:320,height:650},hasTouch:true,reducedMotion:native?'reduce':'no-preference'});
   p.on('pageerror',e=>errors.push(e.stack??String(e)));
   await p.route('**/*',r=>{
    const u=r.request().url();if(u.startsWith(run.origin+'/'))return r.continue();
    outside.push(u);return r.abort();
   });
   await p.addInitScript(native=>{
    const qa=window.__bpQA={now:20000,start:20000,storage:0,sources:0,canvasTouch:0,openTouch:0,key:0};
    performance.now=()=>qa.now;
    const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>raf(()=>f(qa.now));
    if(native)HTMLCanvasElement.prototype.getContext=()=>null;
    for(const name of ['setItem','removeItem','clear']){
     const m=Storage.prototype[name];Storage.prototype[name]=function(...a){qa.storage++;return m.apply(this,a);};
    }
    const C=window.AudioContext??window.webkitAudioContext;
    if(C){const m=C.prototype.createBufferSource;C.prototype.createBufferSource=function(...a){qa.sources++;return m.apply(this,a);};}
    document.addEventListener('touchstart',e=>{
     if(e.isTrusted&&e.target.id==='bp-canvas')qa.canvasTouch++;
     if(e.isTrusted&&e.target.closest('#bp-open'))qa.openTouch++;
    },true);
    document.addEventListener('keydown',e=>{if(e.isTrusted&&e.key==='Enter')qa.key++;},true);
   },native);
   A.equal((await p.goto(run.origin+'/bass-pedal-point.html')).status(),200);
   await p.waitForFunction(last=>document.querySelector('#bp-stage-shell')?.dataset.renderer===last,native?'native':'canvas');
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320,'320px horizontal overflow');
   A.ok(await q(p,'check').isDisabled(),'grade available with no draft/evidence');
   A.equal(await q(p,'timeline').locator('li[data-role]').count(),0,'initial source evidence filled');
   await hideGrade(p);await evidence(p,[]);
   const draft=await assignments(p,'draft');A.ok(!draft[0],'initial version prewritten');
   if(native) A.equal(await q(p,'canvas').isVisible(),false,'native fallback must not require Canvas');
   else{
    const colors=await q(p,'canvas').evaluate(c=>{
     const {data}=c.getContext('2d').getImageData(0,0,c.width,c.height),set=new Set();
     for(let i=0;i<data.length;i+=173*4)if(data[i+3])set.add(data[i]+' '+data[i+1]+' '+data[i+2]);
     return set.size;
    });
    A.ok(colors>=8,'Canvas painted no textured lesson scene');
   }
   return p;
  }
  async function quiet(p){
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
   A.deepEqual(await p.evaluate(()=>[__bpQA.storage,__bpQA.sources,localStorage.length,sessionStorage.length]),[0,0,0,0]);
  }
  const members=['member','foreign','member'];
  const guide=await view(false);
  await q(guide,'open').tap(); A.ok(await guide.evaluate(()=>__bpQA.openTouch)>0,'score reader did not use trusted touch');
  await q(guide,'mode').check();
  const rails=await q(guide,'canvas').evaluate(async c=>{
   const {projectBassPedalPoint}=await import('/src/bass-pedal-point-scene.js');
   const {getStudy,auditionPlan}=await import('/src/bass-pedal-point-model.js');
   const study=getStudy('guide'),a=auditionPlan('guide','a'),b=auditionPlan('guide','b');
   const pixels=plan=>{
    const x=projectBassPedalPoint(c.clientWidth,c.clientHeight,study,{opened:true,plan});
    return x.rails.map(r=>[(r.x0-x.from)/x.laneW,(r.x1-x.from)/x.laneW].map(n=>Math.round(n*1e8)/1e8));
   };
   return {without:pixels(null),held:pixels(a),segmented:pixels(b)};
  });
  A.deepEqual(rails,{without:[],held:[[0,3]],segmented:[[0,1],[1,2],[2,3]]},'spatial route does not preserve boundary crossings and same-pitch reattacks');
  for(const [kind,value] of [['take','a'],['span',1]]){
   const pos=await q(guide,'canvas').evaluate(async (c,{kind,value})=>{
    const {projectBassPedalPoint,hitBassPedalPoint}=await import('/src/bass-pedal-point-scene.js');
    const {getStudy}=await import('/src/bass-pedal-point-model.js');
    const p=projectBassPedalPoint(c.clientWidth,c.clientHeight,getStudy('guide'),{opened:true,editing:true});
    const t=p.targets.find(x=>x.kind===kind&&x.value===value);
    if(!t)throw Error('Missing projected Canvas target '+kind+' '+value);
    const x=t.x+t.w/2,y=t.y+t.h/2,h=hitBassPedalPoint(p,x,y);
    if(!h||h.kind!==kind||h.value!==value||t.w<44||t.h<44)throw Error('Inadequate or ambiguous hit target '+kind+' '+value);
    return {x,y};
   },{kind,value});
   await q(guide,'canvas').tap({position:pos});
  }
  A.equal(await guide.evaluate(()=>__bpQA.canvasTouch),2);
  A.equal((await assignments(guide,'pending'))[0],'a','projected take tap did not update pending version');
  A.ok((await assignments(guide,'pending'))[1].split(',')[1],'projected span tap did not update pending membership');
  A.ok(!(await assignments(guide,'draft'))[0],'canvas auto-wrote draft');
  await hideGrade(guide);await evidence(guide,[]);await quiet(guide);

  await start(guide,'upper');await advance(guide,[90,350]);await key(guide,'stop');await evidence(guide,[]);
  await start(guide,'upper');await advance(guide,[1870]);
  await guide.waitForFunction(()=>document.querySelector('#bp-stop').disabled);await evidence(guide,[]);
  for(const [i,s] of sources.entries()){
   await compare(guide,'guide',s);await evidence(guide,sources.slice(0,i+1));await hideGrade(guide);
  }
  await write(guide,{version:'b',relations:members});await check(guide,false,['continuity']);
  await write(guide,{version:'a',relations:members});await check(guide,true);
  await quiet(guide);

  const transfer=await view(true);
  await transfer.locator('[data-bp-case="transfer"]').press('Enter');
  await key(transfer,'open');await q(transfer,'mode').check();
  await evidence(transfer,[]);await hideGrade(transfer);
  await write(transfer,{version:'b',relations:['member','member','member']});
  A.ok(await q(transfer,'check').isDisabled(),'no comparison evidence unlocked native scoring');
  for(const [i,s] of sources.entries()){
   await compare(transfer,'transfer',s);await evidence(transfer,sources.slice(0,i+1));
  }
  await check(transfer,false,['membership-1']);
  await write(transfer,{version:'b',relations:members,basis:'same-pitch-only'});await check(transfer,false,['basis']);
  await write(transfer,{version:'b',relations:members});await check(transfer,true);
  await q(transfer,'mode').uncheck();await evidence(transfer,[]);await hideGrade(transfer);
  A.ok(await q(transfer,'check').isDisabled(),'visual proof reused for audio mode');
  A.ok(await transfer.evaluate(()=>__bpQA.key)>=8,'keyboard fallback did not receive real browser Enter input');
  await quiet(transfer);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine:run.engine,version:run.browser.version(),viewport:320,
   proofs:['trusted Canvas and native keyboard','commit/evidence/Check distinct','literal compared event ledger','wrong continuity, membership and same-pitch basis rejected',
    'visual stop and skipped frames not credited','audio/visual modes do not borrow proof','no autoplay, storage or external requests']},null,2));
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
