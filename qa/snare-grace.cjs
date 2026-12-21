'use strict';
// Linux browser, trusted input and original synthetic sound only. No
// physical instruments, performance timing, screen reader or student claims.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { realpath, readFile } = require('node:fs/promises');
const { resolve, sep, extname } = require('node:path');
const pw = require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
const port=Number(process.env.QA_PORT||0);
const built=Boolean(process.env.QA_STATIC_DIR);
assert.ok(['chromium','webkit'].includes(engine));
assert.ok(Number.isInteger(port)&&port>=0&&port<=65535);
const fixtures={
  guide:{duration:1500,flam:['','soft-L','accent-R'],drag:['soft-R','soft-R','accent-L']},
  transfer:{duration:1800,flam:['','soft-R','accent-L'],drag:['soft-L','soft-L','accent-R']},
};
const slots=['early','late','main'], hands=['L','R'];
const selectors=slots.flatMap(slot=>hands.map(hand=>slot+'-'+hand)).sort();
const blank=['','',''], pass=[true,true,true,true];
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const el=(page,id)=>page.locator('#sg-'+id);
const fields=(page,id,...names)=>el(page,id).evaluate((n,k)=>k.map(x=>n.dataset[x]??''),names);
const draft=page=>fields(page,'draft',...slots);
const heard=async page=>Number((await fields(page,'audio','heard'))[0]);
const main=page=>page.locator('main[data-snare-grace]');
const app=page=>main(page).evaluate(n=>[n.dataset.case,n.dataset.line]);
const focus=page=>page.evaluate(()=>document.activeElement?.id);
const stats=page=>page.evaluate(()=>window.snareGraceQA);
const readonly=page=>page.evaluate(()=>{
  const {storage,idb,media,hash}=window.snareGraceQA;
  const map=s=>Object.fromEntries(Object.keys(s).sort().map(k=>[k,s.getItem(k)]));
  return {storage,idb,media,hash,url:location.href,length:history.length,local:map(localStorage),session:map(sessionStorage)};
});

function observe(noCanvas){
  const q=window.snareGraceQA={touch:[],key:[],contexts:0,starts:[],stops:[],ends:[],storage:0,idb:0,media:0,hash:0};
  if(noCanvas) HTMLCanvasElement.prototype.getContext=()=>null;
  addEventListener('pointerdown',e=>{
    if(e.isTrusted&&e.pointerType==='touch')q.touch.push(e.target.closest('button,canvas,select,a')?.id??e.target.id);
  },true);
  addEventListener('keydown',e=>{if(e.isTrusted)q.key.push([e.target.id,e.key]);},true);
  addEventListener('hashchange',()=>q.hash++);
  for(const key of ['AudioContext','webkitAudioContext']){
    const original=globalThis[key];
    if(original)globalThis[key]=class extends original{
      constructor(...args){super(...args);q.contexts++;}
    };
  }
  const Source=window.AudioBufferSourceNode?.prototype;
  if(Source){
    const {start,stop}=Source;
    const ids=new WeakMap();
    Source.start=function(...args){
      const id=q.starts.length;
      const result=Reflect.apply(start,this,args);
      ids.set(this,id);
      q.starts.push({id,frames:this.buffer?.length,rate:this.buffer?.sampleRate,
        channels:this.buffer?.numberOfChannels,args});
      this.addEventListener('ended',()=>q.ends.push(id),{once:true});
      return result;
    };
    Source.stop=function(...args){
      const id=ids.get(this);
      const result=Reflect.apply(stop,this,args);
      if(Number.isInteger(id))q.stops.push(id);
      return result;
    };
  }
  for(const [prototype,methods,field] of [
    [Storage.prototype,['setItem','removeItem','clear'],'storage'],
    [window.IDBObjectStore?.prototype,['add','put','delete','clear'],'idb'],
    [HTMLMediaElement.prototype,['play'],'media'],
  ]){
    for(const name of methods){
      const original=prototype?.[name];
      if(!original)continue;
      prototype[name]=function(...args){q[field]++;return Reflect.apply(original,this,args);};
    }
  }
}
async function serverAt(){
  const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
  const refused=[];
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
  const n=el(page,id), elementId='sg-'+id;
  const prior=await stats(page);
  if(touch){
    const box=await n.boundingBox();
    assert.ok(box?.width>=44&&box?.height>=44,elementId+' has an undersized touch target: '+JSON.stringify(box));
    await n.tap(position?{position}:undefined);
    assert.deepEqual((await stats(page)).touch.slice(prior.touch.length),[elementId],
      elementId+' did not receive trusted real touch');
  }else{
    assert.equal(await n.evaluate(node=>node.tagName),'BUTTON',elementId+' is not a native fallback control');
    await n.press('Enter');
    assert.ok((await stats(page)).key.slice(prior.key.length).some(k=>k[0]===elementId&&k[1]==='Enter'),
      elementId+' did not receive Enter as a native keyboard event');
  }
}
async function targets(page){
  const canvas=el(page,'stage');
  await page.waitForFunction(()=> {
    try{return JSON.parse(document.querySelector('#sg-stage')?.dataset.targets||'[]').length===6;}catch{return false;}
  });
  const geometry=JSON.parse(await canvas.getAttribute('data-targets'));
  const bounds=await canvas.boundingBox();
  assert.ok(bounds,'no visible spatial stage');
  assert.deepEqual(geometry.map(t=>t.id).sort(),selectors);
  for(const [i,t] of geometry.entries()){
    assert.deepEqual(t.id.split('-'),[t.slot,t.hand]);
    assert.ok([t.x,t.y,t.w,t.h].every(Number.isFinite)&&t.w>=44&&t.h>=44&&
      t.x-t.w/2>=-.75&&t.x+t.w/2<=bounds.width+.75&&t.y-t.h/2>=-.75&&t.y+t.h/2<=bounds.height+.75,
      'undersized/clipped geometry: '+JSON.stringify(t));
    for(const q of geometry.slice(0,i))
      assert.ok(Math.abs(t.x-q.x)>=(t.w+q.w)/2-.5||Math.abs(t.y-q.y)>=(t.h+q.h)/2-.5,
        'ambiguous action geometry '+JSON.stringify({t,q}));
  }
  const [mode]=await app(page);
  const expectedRatio=mode==='guide'?22/45:.5;
  for(const hand of hands){
    const [early,late,main]=slots.map(slot=>geometry.find(t=>t.slot===slot&&t.hand===hand));
    assert.ok(early.x<late.x&&late.x<main.x&&early.y===late.y&&late.y===main.y,
      'hand rail did not move forward with time: '+hand);
    assert.ok(Math.abs((late.x-early.x)/(main.x-early.x)-expectedRatio)<.012,
      'projection did not preserve early/late spacing for '+mode+' '+hand);
  }
  const [left,right]=hands.map(hand=>geometry.find(t=>t.slot==='main'&&t.hand===hand));
  assert.ok(Math.abs(left.y-right.y)>=44&&Math.abs(left.x-right.x)<=16,
    'both hands must have distinct lanes at the same visible beat gate');
  return geometry;
}
async function chooseCell(page,slot,hand,touch){
  const id=slot+'-'+hand, before=await draft(page);
  if(touch){
    const g=(await targets(page)).find(x=>x.id===id);
    await act(page,'stage',true,{x:g.x,y:g.y});
  }else{
    await act(page,'cell-'+id,false);
    assert.equal(await focus(page),'sg-cell-'+id,'selected native geometry lost focus');
    const bounds=await el(page,'cell-'+id).boundingBox();
    assert.ok(bounds?.width>=44&&bounds.height>=44,'native alternative too small at 320px');
  }
  assert.deepEqual(await fields(page,'selected','slot','hand'),[slot,hand],'selected wrong cell');
  assert.deepEqual(await draft(page),before,'selection implicitly wrote a strike');
}
async function write(page,slot,value,touch){
  const [dynamic,hand]=value?value.split('-'):['clear','L'];
  const before=await draft(page), after=[...before];
  after[slots.indexOf(slot)]=value;
  await chooseCell(page,slot,hand,touch);
  await act(page,dynamic,touch);
  assert.deepEqual(await draft(page),after,'writing one cell mutated another strike');
  assert.equal(await el(page,slot).inputValue(),value,'native ledger disagrees with Canvas/draft');
}
async function line(page,id,touch){
  if((await app(page))[1]!==id)await act(page,id,touch);
  assert.equal((await app(page))[1],id,'wrong work line opened');
}
async function caseId(page,id,touch){
  await act(page,id,touch);
  assert.equal((await app(page))[0],id);
}
async function chooseRow(page,id,values,touch){
  await line(page,id,touch);
  for(const [i,value] of values.entries())if((await draft(page))[i]!==value)await write(page,slots[i],value,touch);
  assert.deepEqual(await draft(page),values);
}
async function assess(page,flam,drag,touch){
  await act(page,'assess',touch);
  const bits=x=>x.map(value=>value?'1':'0');
  assert.deepEqual(await fields(page,'grade-flam','position','hand','dynamic','pass'),bits(flam));
  assert.deepEqual(await fields(page,'grade-drag','position','hand','dynamic','pass'),bits(drag));
  const verdict=flam[3]&&drag[3]?'pass':'retry';
  assert.deepEqual(await fields(page,'receipt','state'),[verdict]);
}
function audioState(page,s) {
  return page.locator('#sg-audio[data-state="'+s+'"]').waitFor({state:'attached',timeout:8000});
}
async function start(page,touch,model){
  const before=(await stats(page)).starts.length;
  await act(page,'preview',touch);
  await audioState(page,'playing');
  const q=await stats(page), start=q.starts.at(-1);
  assert.equal(q.starts.length,before+1,'did not issue a single real AudioBufferSourceNode start');
  assert.deepEqual([start.frames,start.rate,start.channels],[model.duration*48,48000,1],
    'player did not emit the authored dry sum at the correct rate/duration');
  return start.id;
}
async function endEvent(page,id) {
  await page.waitForFunction(n=>window.snareGraceQA.ends.includes(n),id);
}

async function exercise(browser,origin,touch,errors) {
  const context=await browser.newContext({viewport:{width:320,height:690},hasTouch:touch,
    reducedMotion:'reduce',serviceWorkers:'block'});
  try{
    const page=await context.newPage(), navigation=[];
    page.setDefaultTimeout(8000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('framenavigated',f=>{if(f===page.mainFrame())navigation.push(f.url());});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    page.on('popup',p=>{errors.push('unexpected popup '+p.url());p.close().catch(()=>{});});
    await page.addInitScript(observe,!touch);
    await context.route('**/*',route=>{
      const r=route.request(), url=new URL(r.url());
      if(url.origin===origin&&['GET','HEAD'].includes(r.method())&&
        !['media','fetch','xhr','eventsource','websocket','ping'].includes(r.resourceType()))return route.continue();
      errors.push('unexpected '+r.method()+' '+r.resourceType()+' '+r.url()); return route.abort();
    });
    const address=origin+'/snare-grace.html';
    assert.equal((await page.goto(address)).status(),200);
    await el(page,'early').waitFor();
    assert.deepEqual(await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[320,320]);
    assert.deepEqual(await app(page),['guide','flam']);
    assert.deepEqual(await draft(page),blank);
    assert.deepEqual(await fields(page,'receipt','state'),['idle']);
    assert.equal(await heard(page),0);
    assert.deepEqual([(await stats(page)).contexts,(await stats(page)).starts.length],[0,0],'startup emits audio');
    if(touch)await targets(page);
    else{
      await el(page,'fallback').waitFor();
      assert.ok(await el(page,'stage').isHidden(),'Canvas failure did not activate native alternative');
    }
    const baseline=await readonly(page);
    const guide=fixtures.guide, transfer=fixtures.transfer;
    await chooseRow(page,'flam',[guide.flam[1],'',guide.flam[2]],touch);
    await chooseRow(page,'drag',guide.drag,touch);
    await assess(page,[false,true,true,false],pass,touch); // same count, wrong slot
    assert.deepEqual(await fields(page,'receipt','first'),['retry'],'first failed attempt was not retained');
    await line(page,'flam',touch);
    await write(page,'early','',touch);
    await write(page,'late','soft-R',touch);
    await assess(page,[true,false,true,false],pass,touch); // exact same time/level, wrong hand
    await write(page,'late','accent-L',touch);
    await assess(page,[true,true,false,false],pass,touch); // accent leads instead of grace
    await write(page,'late',guide.flam[1],touch);
    await assess(page,pass,pass,touch);
    assert.equal(await heard(page),0,'grading fabricated a heard receipt');
    assert.deepEqual(await fields(page,'receipt','first'),['retry'],'passing erased the first attempt');

    if(touch){
      const interrupted=await start(page,touch,guide);
      await act(page,'stop',touch);
      await audioState(page,'stopped');
      await endEvent(page,interrupted);
      assert.ok((await stats(page)).stops.includes(interrupted),'stop only mutated UI');
      assert.equal(await heard(page),0,'a canceled buffer was credited as naturally heard');
      const natural=await start(page,touch,guide);
      await audioState(page,'ended');
      await endEvent(page,natural);
      assert.ok(!(await stats(page)).stops.includes(natural),'natural playback reported after stop');
      assert.equal(await heard(page),1,'actual ended source did not receive one heard receipt');
      const switchAway=await start(page,touch,guide);
      await caseId(page,'transfer',touch);
      await endEvent(page,switchAway);
      assert.ok((await stats(page)).stops.includes(switchAway),'case switch failed to stop sound');
    }else await caseId(page,'transfer',touch);
    assert.deepEqual(await draft(page),blank,'transfer inherited guide writes');
    assert.deepEqual(await fields(page,'receipt','state'),['idle'],'transfer inherited a result');
    assert.equal(await heard(page),0,'transfer inherited sound credit');
    if(touch)await audioState(page,'idle');
    await chooseRow(page,'flam',transfer.flam,touch);
    await chooseRow(page,'drag',[transfer.drag[0],'',transfer.drag[2]],touch);
    await assess(page,pass,[false,true,true,false],touch); // dropped grace preserves role/dynamics
    await write(page,'late',transfer.drag[1],touch);
    await assess(page,pass,pass,touch);
    if(touch) {
      const reset=await start(page,touch,transfer);
      await act(page,'reset',touch);
      await endEvent(page,reset);
      assert.ok((await stats(page)).stops.includes(reset),'reset did not stop an active sample');
    }else await act(page,'reset',touch);
    assert.deepEqual(await draft(page),blank,'reset did not clear active draft');
    assert.deepEqual(await fields(page,'receipt','state'),['idle']);
    assert.equal(await heard(page),0);
    await line(page,'flam',touch);
    assert.deepEqual(await draft(page),blank,'reset left the other study line in the draft');
    await caseId(page,'guide',touch);
    assert.deepEqual(await draft(page),guide[(await app(page))[1]],'transfer reset damaged the guide draft');
    assert.deepEqual(await fields(page,'receipt','state','first'),['pass','retry']);
    assert.equal(await heard(page),touch?1:0,'stopping on case switch changed the prior natural receipt');
    const after=await stats(page), canvasTouches=after.touch.filter(x=>x==='sg-stage').length;
    if(touch)assert.ok(canvasTouches>=12&&after.key.length===0&&after.starts.length===4);
    else assert.ok(after.touch.length===0&&after.key.length>=34&&after.starts.length===0&&after.contexts===0);
    assert.deepEqual(await readonly(page),baseline,'unintended storage, media, or address change');
    assert.deepEqual(navigation,[address]);
    return {mode:touch?'touch-3D':'keyboard-noCanvas',touches:after.touch.length,canvasTouches,keys:after.key.length,
      checks:['same count wrong slot','equal sound wrong hand','wrong dynamic','transfer reversed hands',
        'second drag grace missing','both authored cases passed','reset clears two lines','no storage'],
      realSourceStarts:after.starts.length,intentionalSourceStops:after.stops.length,sourceEndEvents:after.ends.length};
  } finally { await context.close(); }
}
(async()=>{
  const app=await serverAt();
  let browser;
  try {
    browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
    const errors=[],results=[];
    for(const mode of [true,false])results.push(await exercise(browser,app.origin,mode,errors));
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.refused,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built,results}));
  } finally {
    try { await browser?.close(); }
    finally { await new Promise(ok=>app.server.close(ok)); }
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
