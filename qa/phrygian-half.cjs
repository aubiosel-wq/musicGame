'use strict';
// Native gameplay witnesses; no live musician, device, or learner-outcome claim.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {realpath,readFile}=require('node:fs/promises');
const {resolve,sep,extname}=require('node:path');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
const port=Number(process.env.QA_PORT||0);
const built=Boolean(process.env.QA_STATIC_DIR);
assert.ok(['chromium','webkit'].includes(engine));
assert.ok(Number.isInteger(port)&&port>=0&&port<=65535);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const el=(page,id)=>page.locator('#ph-'+id);
const read=(page,id,...keys)=>el(page,id).evaluate((n,k)=>k.map(x=>n.dataset[x]??''),keys);
const stats=page=>page.evaluate(()=>window.phHalfQA);
const focus=page=>page.evaluate(()=>document.activeElement?.id);

function observe(noCanvas){
  const q=window.phHalfQA={touch:[],key:[],contexts:0,starts:[],stops:[],ends:[],storage:0,media:0};
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  addEventListener('pointerdown',e=>{if(e.isTrusted&&e.pointerType==='touch')q.touch.push(e.target.closest('button,canvas,select,a')?.id??e.target.id);},true);
  addEventListener('keydown',e=>{if(e.isTrusted)q.key.push([e.target.id,e.key]);},true);
  for(const key of ['AudioContext','webkitAudioContext']){
    const original=globalThis[key];
    if(original)globalThis[key]=class extends original{constructor(...args){super(...args);q.contexts++;}};
  }
  const prototype=globalThis.AudioBufferSourceNode?.prototype;
  if(prototype){
    const {start,stop}=prototype,ids=new WeakMap();
    prototype.start=function(...args){
      const result=Reflect.apply(start,this,args),id=q.starts.length,b=this.buffer;
      ids.set(this,id);
      const pcm=b?.getChannelData(0);
      q.starts.push({frames:b?.length,rate:b?.sampleRate,channels:b?.numberOfChannels,args,
        sound:pcm?pcm.some(a=>a!==0):false,prefix:pcm?[...pcm.subarray(128,152)]:[],
        finalSlotSounds:pcm?pcm.subarray(pcm.length*3/4).some(v=>v!==0):false});
      this.addEventListener('ended',()=>q.ends.push(id),{once:true});
      return result;
    };
    prototype.stop=function(...args){
      const result=Reflect.apply(stop,this,args),id=ids.get(this);
      if(Number.isInteger(id))q.stops.push(id);
      return result;
    };
  }
  for(const [obj,methods,field] of [[Storage.prototype,['setItem','removeItem','clear'],'storage'],
    [IDBObjectStore.prototype,['add','put','delete','clear'],'storage'],
    [HTMLMediaElement.prototype,['play'],'media']]){
    for(const name of methods){
      const fn=obj[name]; if(typeof fn==='function')obj[name]=function(...args){q[field]++;return Reflect.apply(fn,this,args);};
    }
  }
}

async function serverAt(){
  const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..')),refused=[];
  const server=createServer(async(req,res)=>{
    if(!['GET','HEAD'].includes(req.method)){refused.push(req.method);return res.writeHead(405).end();}
    try{
      const u=new URL(req.url,'http://localhost');
      if(u.pathname==='/favicon.ico')return res.writeHead(204).end();
      const file=await realpath(resolve(root,'.'+decodeURIComponent(u.pathname)));
      if(!file.startsWith(root+sep))return res.writeHead(404).end();
      const body=await readFile(file);
      res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'});
      res.end(req.method==='HEAD'?undefined:body);
    }catch{if(!res.headersSent)res.writeHead(404);res.end();}
  });
  await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
  return {origin:'http://127.0.0.1:'+server.address().port,refused,server};
}

async function act(page,id,touch,position){
  const n=el(page,id),target='ph-'+id,prior=await stats(page);
  if(touch){
    const box=await n.boundingBox();
    assert.ok(box?.width>=44&&box?.height>=44,target+' undersized: '+JSON.stringify(box));
    await n.tap(position?{position}:undefined);
    assert.deepEqual((await stats(page)).touch.slice(prior.touch.length),[target],target+' trusted touch');
  }else{
    assert.equal(await n.evaluate(node=>node.tagName),'BUTTON',target+' missing native fallback button');
    await n.press('Enter');
    assert.ok((await stats(page)).key.slice(prior.key.length).some(k=>k[0]===target&&k[1]==='Enter'),
      target+' intended trusted Enter missing');
  }
}
async function targets(page,stations){
  const n=el(page,'stage');
  await page.waitForFunction(ids=>{
    try{const t=JSON.parse(document.querySelector('#ph-stage')?.dataset.targets||'[]');
      return ids.every(id=>t.some(p=>p.id===id));}catch{return false;}
  },stations);
  const items=JSON.parse(await n.getAttribute('data-targets')),box=await n.boundingBox();
  assert.ok(box&&items.length>=3&&new Set(items.map(x=>x.id)).size===items.length,'bad station geometry');
  for(const [i,t] of items.entries()){
    assert.ok([t.x,t.y,t.w,t.h].every(Number.isFinite)&&t.w>=44&&t.h>=44&&
      t.x>=-.75&&t.x+t.w<=box.width+.75&&t.y>=-.75&&t.y+t.h<=box.height+.75,
      'clipped or undersized '+JSON.stringify({t,box}));
    for(const other of items.slice(0,i))
      assert.ok(t.x+t.w<=other.x+.45||other.x+other.w<=t.x+.45||t.y+t.h<=other.y+.45||other.y+other.h<=t.y+.45,
        'ambiguous hit area '+JSON.stringify({t,other}));
  }
  return items;
}

const stations=['bass','voicing','phrase'],routes=['a','b','c'],blank=['','',''];
const fixture={
  guide:{slotMs:480,classified:['phrygian','continuous','ordinary'],close:'a',continue:'b',foil:'c',
    bass:[45,41,40],iv6:[41,50,57,62],bvi:[41,48,53,57]},
  transfer:{slotMs:560,classified:['ordinary','phrygian','continuous'],close:'b',continue:'c',foil:'a',
    bass:[52,48,47],iv6:[48,57,64,69],bvi:[48,55,60,64]},
};
const app=page=>read(page,'app','case','route','station');
const draft=page=>Promise.all(routes.map(r=>read(page,'draft-'+r,'bass','voicing','phrase')));
const receipt=page=>read(page,'receipt','state','first');
const heard=async page=>Number((await read(page,'audio','heard'))[0]);
const waitAudio=(page,state)=>page.locator('#ph-audio[data-state="'+state+'"]').waitFor({state:'attached',timeout:8000});
const ended=(page,id)=>page.waitForFunction(n=>window.phHalfQA.ends.includes(n),id,{timeout:8000});
const bits=v=>v.map(Boolean).map(x=>x?'1':'0');

async function choose(page,id,touch){
  const before=await draft(page),r=await receipt(page),starts=(await stats(page)).starts.length;
  await act(page,id,touch);
  assert.equal((await app(page))[1],id,'selected wrong route');
  assert.equal(await el(page,id).getAttribute('aria-pressed'),'true');
  assert.deepEqual(await draft(page),before,'preselection wrote an answer');
  assert.deepEqual(await receipt(page),r,'preselection scored an answer');
  assert.equal((await stats(page)).starts.length,starts,'preselection started native audio');
}
async function station(page,id,touch){
  const before=await draft(page),r=await receipt(page),starts=(await stats(page)).starts.length;
  if(touch){
    const box=(await targets(page,stations)).find(x=>x.id===id);
    await act(page,'stage',true,{x:box.x+box.w/2,y:box.y+box.h/2});
  }else{
    await act(page,id,false);
    assert.equal(await focus(page),'ph-'+id,'native focus escaped station');
  }
  assert.equal((await app(page))[2],id,'wrong projected station');
  assert.equal(await el(page,id).getAttribute('aria-pressed'),'true');
  assert.deepEqual(await draft(page),before,'mere observation wrote an answer');
  assert.deepEqual(await receipt(page),r,'mere observation scored an answer');
  assert.equal((await stats(page)).starts.length,starts,'mere observation started native audio');
}
async function evidence(page,id,touch,f){
  await choose(page,id,touch);
  await station(page,'bass',touch);
  const bass=el(page,'trace').locator('[data-voice="bass"][data-midi]');
  assert.deepEqual(await bass.evaluateAll(nodes=>nodes.filter(n=>['1','2'].includes(n.dataset.slot))
    .map(n=>Number(n.dataset.midi))),f.bass.slice(1),id+' actual lower voice approach');
  await station(page,'voicing',touch);
  const parts=el(page,'trace').locator('[data-slot="1"][data-voice][data-midi]');
  assert.deepEqual(await parts.evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.midi))),
    id===f.foil?f.bvi:f.iv6,id+' independent penultimate pitch evidence');
  await station(page,'phrase',touch);
  const phrase=el(page,'trace').locator('[data-slot][data-phrase][data-phrase-end][data-rest]');
  assert.deepEqual(await phrase.evaluateAll(nodes=>nodes.filter(n=>['2','3'].includes(n.dataset.slot))
    .map(n=>[n.dataset.slot,n.dataset.phrase,n.dataset.phraseEnd,n.dataset.rest])),
    id===f.continue?[['2','inside','false','false'],['3','inside','true','false']]:
      [['2','inside','true','false'],['3','outside','false','true']],id+' written bracket versus rest');
}
async function write(page,field,value,touch){
  await station(page,field,touch);
  const [,route]=await app(page),before=await draft(page),row=routes.indexOf(route),col=stations.indexOf(field);
  const selected=el(page,'choice-'+field);
  assert.equal(await selected.evaluate(n=>n.tagName),'SELECT','missing native field');
  assert.equal(await selected.inputValue(),before[row][col],'draft and native field differ');
  if(before[row][col]===value)return;
  await selected.focus();
  await selected.evaluate(n=>n.scrollIntoView({block:'center'}));
  const values=await selected.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value));
  const to=values.indexOf(value),from=values.indexOf(before[row][col]);
  assert.ok(to>=0&&from>=0,'missing desired option '+JSON.stringify({field,value,values}));
  const key=to>from?'ArrowDown':'ArrowUp',oldK=(await stats(page)).key.length;
  for(let i=0;i<Math.abs(to-from);i++)await page.keyboard.press(key);
  if(await selected.inputValue()!==value)await page.keyboard.press('Enter');
  assert.equal(await selected.inputValue(),value,'native selection failed '+route+'/'+field);
  assert.ok((await stats(page)).key.slice(oldK).some(x=>x[0]==='ph-choice-'+field&&x[1]===key),
    'no trusted editor key');
  before[row][col]=value;
  assert.deepEqual(await draft(page),before,'edit affected an unrelated route or field');
}
function rowFlags(page,id){return read(page,'grade-'+id,'bass','voicing','phrase','pass');}
async function grade(page,bad,badField,touch){
  await act(page,'assess',touch);
  for(const route of routes){
    const scores=stations.map(s=>route!==bad||s!==badField);
    const expected=bits([...scores,scores.every(Boolean)]);
    assert.deepEqual(await rowFlags(page,route),expected,route+' orthogonal grading');
  }
  assert.equal((await receipt(page))[0],bad?'retry':'pass','whole sheet status disagrees');
  if(!bad){
    const [study]=await app(page),expected=fixture[study].classified;
    assert.deepEqual(await Promise.all(routes.map(async id=>(await read(page,'grade-'+id,'classification'))[0])),expected);
  }
}
async function writeRoute(page,id,values,touch){
  await choose(page,id,touch);
  for(const [i,value] of values.entries())await write(page,stations[i],value,touch);
  assert.deepEqual((await draft(page))[routes.indexOf(id)],values);
}
async function start(page,scope,touch){
  const n=(await stats(page)).starts.length,[study,route]=await app(page);
  await act(page,'play-'+scope,touch);
  await waitAudio(page,'playing');
  const q=await stats(page),hit=q.starts[n];
  assert.equal(q.starts.length,n+1,'explicit listen must start precisely one native source');
  assert.deepEqual([hit.frames,hit.rate,hit.channels,hit.sound],[fixture[study].slotMs*4*48,48000,1,true],
    study+'/'+scope+' actual source geometry');
  assert.equal(hit.finalSlotSounds,route===fixture[study].continue,study+'/'+route+'/'+scope+' wrong phrase tail in real source');
  return n;
}
async function stop(page,id,touch){
  await act(page,'stop',touch); await waitAudio(page,'stopped'); await ended(page,id);
  assert.ok((await stats(page)).stops.includes(id),'cancel did not stop the native source');
}
async function fresh(page){
  assert.deepEqual(await draft(page),[blank,blank,blank]);
  assert.equal((await receipt(page))[0],'idle');
  assert.equal(await heard(page),0,'fresh exercise credited sound');
}
async function exercise(browser,origin,touch,errors){
  const context=await browser.newContext({viewport:{width:320,height:690},hasTouch:touch,
    reducedMotion:'reduce',serviceWorkers:'block'});
  const address=origin+'/phrygian-half.html';
  try{
    const page=await context.newPage(),navigation=[];
    page.setDefaultTimeout(8500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('framenavigated',f=>{if(f===page.mainFrame())navigation.push(f.url());});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    page.on('popup',p=>{errors.push('unexpected popup '+p.url());p.close().catch(()=>{});});
    await page.addInitScript(observe,!touch);
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===origin&&['GET','HEAD'].includes(req.method())&&
        !['media','fetch','xhr','eventsource','websocket','ping'].includes(req.resourceType()))return route.continue();
      errors.push('unexpected request '+req.method()+' '+req.resourceType()+' '+req.url());return route.abort();
    });
    assert.equal((await page.goto(address)).status(),200);
    await page.waitForFunction(()=>document.querySelector('#ph-choice-bass')?.options.length>1);
    const beginning=await page.evaluate(()=>({width:innerWidth,documentWidth:document.documentElement.scrollWidth,
      local:Object.keys(localStorage),session:Object.keys(sessionStorage),length:history.length}));
    assert.deepEqual([beginning.width,beginning.documentWidth],[320,320],'narrow viewport horizontal overflow');
    assert.deepEqual(await app(page),['guide','a','bass']);
    await fresh(page);
    const q0=await stats(page);
    assert.deepEqual([q0.contexts,q0.starts.length],[0,0],'audio started at launch');
    if(touch)await targets(page,stations);
    else{
      await el(page,'fallback').waitFor();
      assert.ok(await el(page,'stage').isHidden(),'disabled canvas not replaced by keyboard route');
    }

    // The actual identical bass doesn't fix chord identity or assign a phrase
    // boundary; independently push one wrong answer at a time.
    for(const route of routes)await evidence(page,route,touch,fixture.guide);
    await writeRoute(page,'a',['whole','iv6','end'],touch);
    await writeRoute(page,'b',['semitone','iv6','continues'],touch);
    await writeRoute(page,'c',['semitone','bvi','end'],touch);
    await grade(page,'a','bass',touch);
    await choose(page,'a',touch);
    await write(page,'bass','semitone',touch);
    await write(page,'voicing','bvi',touch);
    await grade(page,'a','voicing',touch);
    await write(page,'voicing','iv6',touch);
    await write(page,'phrase','continues',touch);
    await grade(page,'a','phrase',touch);
    await write(page,'phrase','end',touch);
    await grade(page,null,null,touch);
    assert.equal((await receipt(page))[1],'retry','first complete submit must remain the first');
    assert.equal(await heard(page),0,'grades fabricated playback');

    const cancelled=await start(page,'route',touch);
    await stop(page,cancelled,touch);
    assert.equal(await heard(page),0,'explicit cancel was heard as a completed preview');
    const natural=await start(page,'route',touch);
    await waitAudio(page,'ended'); await ended(page,natural);
    assert.ok(!(await stats(page)).stops.includes(natural),'natural completion depended on stop');
    assert.equal(await heard(page),1,'native completion credited incorrectly');
    assert.equal((await receipt(page))[0],'pass','natural preview changed grading');
    const moving=await start(page,'bass',touch);
    await choose(page,'b',touch);
    await ended(page,moving);
    assert.ok((await stats(page)).stops.includes(moving),'route change left old source running');
    assert.equal((await read(page,'audio','heardBass'))[0],'0','new route received old bass completion');
    assert.equal(await heard(page),0,'new route received prior route credit');
    const continuing=await start(page,'route',touch);
    await waitAudio(page,'ended');await ended(page,continuing);
    const witnesses=(await stats(page)).starts;
    assert.deepEqual(witnesses[natural].prefix,witnesses[continuing].prefix,'two route controls emitted a different opening');
    assert.notDeepEqual(witnesses[natural].prefix,witnesses[moving].prefix,'bass isolate emitted the full four-part opening');
    assert.equal(await heard(page),1,'continuing route did not independently credit natural playback');
    await act(page,'transfer',touch);
    assert.equal((await app(page))[0],'transfer');
    await fresh(page);
    assert.ok(await el(page,'hint').isHidden(),'guided hint leaked into transfer');
    for(const route of routes)await evidence(page,route,touch,fixture.transfer);
    await writeRoute(page,'a',['semitone','iv6','end'],touch);
    await writeRoute(page,'b',['semitone','iv6','end'],touch);
    await writeRoute(page,'c',['semitone','iv6','continues'],touch);
    await grade(page,'a','voicing',touch);
    await choose(page,'a',touch);
    await write(page,'voicing','bvi',touch);
    await grade(page,null,null,touch);
    await act(page,'reset',touch);
    await fresh(page);
    await act(page,'guide',touch);
    assert.deepEqual(await draft(page),[['semitone','iv6','end'],['semitone','iv6','continues'],['semitone','bvi','end']],
      'resetting transfer corrupted the guide sheet');
    const done=await stats(page);
    const geometry=await page.evaluate(()=>({width:innerWidth,documentWidth:document.documentElement.scrollWidth,
      local:Object.keys(localStorage),session:Object.keys(sessionStorage),length:history.length}));
    assert.deepEqual(geometry,beginning,'exercise changed history, storage, or document width');
    assert.deepEqual(navigation,[address],'exercise unexpectedly navigated');
    assert.deepEqual([done.contexts,done.starts.length,done.stops.length,done.storage,done.media],[1,4,2,0,0]);
    const projectedTouches=done.touch.filter(x=>x==='ph-stage').length;
    if(touch)assert.ok(projectedTouches>=20&&done.key.length>=16,'coverage missing touch or native select input');
    else assert.ok(done.touch.length===0&&done.key.length>=38,'noCanvas keyboard path skipped edits');
    return {width:320,mode:touch?'touch':'noCanvas',projectedTouches,realTouches:done.touch.length,
      trustedKeys:done.key.length,nativeStarts:done.starts.length,nativeStops:done.stops.length,nativeEnds:done.ends.length,
      cases:2,isolatedScoringFoils:4};
  }finally{await context.close();}
}
(async()=>{
  const site=await serverAt();let browser;
  try{
    browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
    const errors=[],results=[];
    for(const touch of [true,false])results.push(await exercise(browser,site.origin,touch,errors));
    assert.deepEqual(site.refused,[]);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built,results}));
  }finally{try{await browser?.close();}finally{await new Promise(ok=>site.server.close(ok));}}
})().catch(e=>{console.error(e);process.exitCode=1;});
