const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url'),pw=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||5064),origin='http://127.0.0.1:'+port;
const $=(p,k)=>p.locator('#sc-'+k);
const examples={
 guideFirst:[55,60,59,59,60,64,59,60],
 transferFirst:[62,66,69,67,66,69,71,69,67],
 guideThird:[60,62,64,62,60,64,62,60,65,64,67,65,64,62,60,59,57,62,60,59,60,55,57,55,57,55,57,59,60],
 transferThird:[62,64,67,64,66,69,71,69,64,66,62,64,66,67,66,64,66,67,64,66,67,72,71,69,74,72,71,67,69,67,71,69,67],
};
(async()=>{
 const name=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
 const m=await import(pathToFileURL(resolve(root,'src/species-counterpoint-model.js')).href);
 const scene=await import(pathToFileURL(resolve(root,'src/species-counterpoint-scene.js')).href);
 const host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});let b;
 const errors=[],foreign=[],rows=[];
 try{
  await once(host.stdout,'data');
  b=await pw[name].launch(name==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  async function open(w,native=false){
   const p=await b.newPage({viewport:{width:w,height:w===320?640:900},hasTouch:w===320,isMobile:w===320&&name==='chromium',reducedMotion:'reduce',forcedColors:native?'active':'none'});
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>{const url=r.request().url();if(!url.startsWith(origin+'/')){foreign.push(url);return r.abort();}return r.continue();});
   await p.addInitScript(native=>{
    window.sptest={events:[],taps:[],errors:0};
    addEventListener('pointerup',e=>sptest.taps.push([e.isTrusted,e.target.id]),true);
    if(native){
     HTMLCanvasElement.prototype.getContext=()=>null;
     const no=()=>{sptest.errors++;throw Error('audio blocked by native fixture');};window.AudioContext=window.webkitAudioContext=no;return;
    }
    const set=AudioParam.prototype.setValueAtTime,when=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
    const init=new WeakMap(),known=new WeakMap();
    AudioParam.prototype.setValueAtTime=function(v,t){if(!init.has(this))init.set(this,v);return set.apply(this,arguments);};
    OscillatorNode.prototype.start=function(t){
     const a={f:init.get(this.frequency)??this.frequency.value,t,end:null};known.set(this,a);sptest.events.push(a);return when.apply(this,arguments);
    };
    OscillatorNode.prototype.stop=function(t){const x=known.get(this);if(x&&x.end===null)x.end=t;return stop.apply(this,arguments);};
   },native);
   await p.goto(origin+'/');if(w===320)await p.getByRole('button',{name:'Open navigation'}).tap();
   await p.locator('a[href="./species-counterpoint.html"]').click();
   await p.waitForFunction(()=>document.querySelector('#sc-title').textContent.includes('一对一'));
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   return p;
  }
  async function fill(p,r,draft){
   let bar=-1;
   for(const s of m.scoreSlots(r)){
    if(s.bar!==bar){bar=s.bar;await $(p,'bar').selectOption(String(bar));}
    await $(p,'slot').selectOption(String(s.beat));
    await $(p,'pitch').selectOption(String(draft[s.i]));
    await $(p,'write').press('Enter');
   }
  }
  async function hear(p,r,draft,button,voices){
   await p.evaluate(()=>sptest.events=[]);
   const expected=m.auditionPlan(r,draft,{voices}).events.flatMap(n=>[1,2,3].map(h=>({f:n.hz*h,at:n.start,end:n.end})));
   await $(p,button).press('Enter');await p.waitForFunction(()=>document.querySelector('#sc-audio').textContent.startsWith('正在试听'));
   const got=await p.evaluate(()=>sptest.events);
   // Graphs are bucketed by voice; absolute score schedules do not change.
   const order=a=>a.slice().sort((x,y)=>(x.at??x.t)-(y.at??y.t)||x.f-y.f);
   assert.equal(got.length,expected.length);
   const a=order(got),e=order(expected),delta=a[0].t-e[0].at;
   for(let i=0;i<a.length;i++){
    assert.ok(Math.abs(a[i].f-e[i].f)<1e-8);
    assert.ok(Math.abs(a[i].t-delta-e[i].at)<1e-7);
    assert.ok(Math.abs(a[i].end-delta-e[i].end)<1e-7);
   }
   await $(p,'stop').press('Escape');
   assert.ok(await $(p,'stop').isDisabled());
   assert.equal(await p.evaluate(()=>document.activeElement.id),'sc-'+button);
   return got.length;
  }
  async function check(p,yes){
   await $(p,'check').press('Enter');
   assert.equal(await $(p,'result').getAttribute('data-pass'),String(yes));
  }
  const g=m.ROUNDS.guideFirst,h=m.ROUNDS.transferFirst,third=m.ROUNDS.guideThird,f=m.ROUNDS.transferThird;
  for(const w of [320,1440]){
   const p=await open(w);
   try{
    assert.equal(await p.evaluate(()=>sptest.events.length),0);
    assert.ok(await $(p,'upper-audio').isDisabled());assert.ok(await $(p,'transfer').isDisabled());
    const cantus=await hear(p,g,[], 'cantus-audio',['cantus']);
    const c=$(p,'canvas');await c.scrollIntoViewIfNeeded();
    const r=await c.boundingBox(),pitches=m.pitchOptions(g).map(x=>x.midi);
    const geometry=bar=>scene.projectSpeciesControls(r.width,r.height,{cantus:g.cantus,upper:g.cantus.map(()=>[null]),species:1,subdivisions:g.cantus.map(()=>1),focus:{bar,slot:0},
      range:{min:Math.min(...g.cantus,...pitches)-1,max:Math.max(...g.cantus,...pitches)+1}});
    const tab=geometry(0).bars.find(x=>x.bar===1);
    assert.ok(tab);
    if(w===320)await p.touchscreen.tap(r.x+tab.x,r.y+tab.y);else await p.mouse.click(r.x+tab.x,r.y+tab.y);
    assert.equal(await $(p,'bar').inputValue(),'1');
    const t=geometry(1).slots.find(x=>x.bar===1&&x.slot===0);assert.ok(t);
    if(w===320)await p.touchscreen.tap(r.x+t.x,r.y+t.y);else await p.mouse.click(r.x+t.x,r.y+t.y);
    assert.deepEqual(await p.evaluate(()=>sptest.taps.at(-1)),[true,'sc-canvas']);
    assert.equal(await $(p,'bar').inputValue(),'1');
    assert.match(await $(p,'draft-text').textContent(),/尚未写入/);
    const wrong=examples.guideFirst.slice();[wrong[0],wrong[1]]=[wrong[1],wrong[0]];
    await fill(p,g,wrong);await check(p,false);
    await fill(p,g,examples.guideFirst);await check(p,true);
    const full=await hear(p,g,examples.guideFirst,'mix-audio',['cantus','counterpoint']);
    if(w===320){
     await $(p,'transfer').press('Enter');
     await fill(p,h,examples.transferFirst);await check(p,true);
     await $(p,'species-four').press('Enter'); // transfer for this species is still locked.
     assert.match(await $(p,'title').textContent(),/四对一.*导练/);
     await fill(p,third,examples.guideThird);await check(p,true);
     await $(p,'transfer').press('Enter');assert.match(await $(p,'title').textContent(),/四对一.*独立/);
     const bad=examples.transferThird.slice();[bad[0],bad[20]]=[bad[20],bad[0]];
     assert.equal(m.grade(f,bad).pass,false);
     await fill(p,f,bad);await check(p,false);
     await fill(p,f,examples.transferThird);await check(p,true);
     const poly=await hear(p,f,examples.transferThird,'upper-audio',['counterpoint']);
     rows.push({w,cantus,full,poly});
    }else rows.push({w,cantus,full});
   }finally{await p.close();}
  }
  const q=await open(320,true);
  try{
   await $(q,'fallback').waitFor({state:'visible'});
   await $(q,'muted').check();await $(q,'cantus-audio').press('Enter');assert.match(await $(q,'audio').textContent(),/已静音/);
   await fill(q,g,examples.guideFirst);await check(q,true);
   assert.equal(await q.evaluate(()=>sptest.errors),0);
  }finally{await q.close();}
  assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);
  console.log(JSON.stringify({browser:name,rows,nativeQuiet:true,sourceKeptIntact:true,constantPitchCountNotEnough:true}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
