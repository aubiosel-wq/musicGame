'use strict';
// Real browser input and native playback monitors only. No audio-device,
// technique, screen-reader, grading-outcome, purchase, or storage claims.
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

const cadential=['cadential','hold','resolve'], passing=['passing','step','other'];
const solutions={guide:[cadential,passing],transfer:[passing,cadential]};
const slot={guide:480,transfer:560};
const localScore={
  guide:{a:[[41,57,65,72],[43,55,64,72],[43,55,62,71],[48,55,64,72]],
    b:[[41,57,65,72],[43,55,64,72],[45,53,65,72],[45,53,65,72]]},
  transfer:{a:[[48,56,68,75],[46,58,67,75],[44,60,68,75],[44,60,68,75]],
    b:[[48,56,68,75],[46,58,67,75],[46,58,65,74],[51,58,67,75]]},
};
const blank=['','',''], passed=[true,true,true,true];
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const el=(page,id)=>page.locator('#sf-'+id);
const fields=(page,id,...names)=>el(page,id).evaluate((n,k)=>k.map(x=>n.dataset[x]??''),names);
const modes=['kind','bass','upper'],branchIds=['a','b'],targetIds=[...branchIds,...modes].sort();
const app=page=>fields(page,'app','case','route','station');
const draft=page=>Promise.all(branchIds.map(branch=>fields(page,'draft-'+branch,...modes)));
const heard=async page=>Number((await fields(page,'audio','heard'))[0]);
const focus=page=>page.evaluate(()=>document.activeElement?.id);
const stats=page=>page.evaluate(()=>window.sixFourQA);
const readonly=page=>page.evaluate(()=>{
  const {storage,idb,media,hash}=window.sixFourQA;
  const map=s=>Object.fromEntries(Object.keys(s).sort().map(k=>[k,s.getItem(k)]));
  return {storage,idb,media,hash,url:location.href,length:history.length,local:map(localStorage),session:map(sessionStorage)};
});

function observe(noCanvas){
  const q=window.sixFourQA={touch:[],key:[],contexts:0,starts:[],stops:[],ends:[],storage:0,idb:0,media:0,hash:0};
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
  const n=el(page,id), elementId='sf-'+id;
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
  const n=el(page,'stage');
  await page.waitForFunction(()=>{
    try{return JSON.parse(document.querySelector('#sf-stage')?.dataset.targets||'[]').length===5;}catch{return false;}
  });
  const items=JSON.parse(await n.getAttribute('data-targets')),box=await n.boundingBox();
  assert.ok(box,'no visible spatial branch stage');
  assert.deepEqual(items.map(t=>t.id).sort(),targetIds);
  for(const [index,t] of items.entries()){
    assert.ok([t.x,t.y,t.w,t.h].every(Number.isFinite)&&t.w>=44&&t.h>=44&&
      t.x-t.w/2>=-.75&&t.x+t.w/2<=box.width+.75&&t.y-t.h/2>=-.75&&t.y+t.h/2<=box.height+.75,
      'undersized or clipped branch/witness target '+JSON.stringify(t)+' within '+JSON.stringify(box));
    for(const other of items.slice(0,index)){
      assert.ok(Math.abs(t.x-other.x)>=(t.w+other.w)/2-.45||Math.abs(t.y-other.y)>=(t.h+other.h)/2-.45,
        'ambiguous branch/witness hit area '+JSON.stringify({t,other}));
    }
  }
  return items;
}
async function point(page,id,touch){
  const before=await draft(page),beforeStart=(await stats(page)).starts.length;
  if(touch){
    const t=(await targets(page)).find(t=>t.id===id);
    await act(page,'stage',true,{x:t.x,y:t.y});
  }else{
    await act(page,id,false);
    assert.equal(await focus(page),'sf-'+id,'native branch or station focus was not retained');
  }
  assert.equal((await app(page))[branchIds.includes(id)?1:2],id,'selected wrong projected branch or evidence station '+id);
  assert.deepEqual(await draft(page),before,'merely selecting a route or witness wrote an answer');
  assert.equal((await stats(page)).starts.length,beforeStart,'route or witness implicitly started audio');
}
async function write(page,mode,value,touch){
  await point(page,mode,touch);
  const [caseId,id]=await app(page),before=await draft(page),idx=branchIds.indexOf(id),field=modes.indexOf(mode);
  const choose=el(page,'choice-'+mode);
  assert.equal(await choose.evaluate(n=>n.tagName),'SELECT','station is not an accessible native select');
  assert.ok(await choose.isEnabled(),'active station cannot be written');
  assert.equal(await choose.inputValue(),before[idx][field],'native choice differs from the stored draft');
  await choose.focus();
  await choose.evaluate(n=>n.scrollIntoView({block:'center'}));
  const array=await choose.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value));
  const desired=array.indexOf(value),current=array.indexOf(before[idx][field]);
  assert.ok(desired>=0&&current>=0&&desired!==current,'cannot write missing option or a no-op');
  const key=desired>current?'ArrowDown':'ArrowUp';
  const snapshot=(await stats(page)).key.length;
  for(let i=0;i<Math.abs(desired-current);i++)await page.keyboard.press(key);
  // On WPE up/down may first open a native popup; Enter commits its
  // highlighted option. Chromium generally applies the option immediately.
  if(await choose.inputValue()!==value){
    await page.keyboard.press('Enter');
  }
  assert.equal(await choose.inputValue(),value,'trusted select did not commit '+caseId+'/'+id+'/'+mode);
  const afterKey=(await stats(page)).key.slice(snapshot);
  assert.ok(afterKey.some(x=>x[0]==='sf-choice-'+mode&&x[1]===key),'no trusted native selection key arrived');
  const expected=before.map((item,ri)=>item.map((old,fi)=>ri===idx&&fi===field?value:old));
  assert.deepEqual(await draft(page),expected,'native edit wrote something other than this single field');
}
async function writeBranch(page,id,values,touch){
  await point(page,id,touch);
  const index=branchIds.indexOf(id),now=(await draft(page))[index];
  for(const [i,v] of values.entries())if(now[i]!==v)await write(page,modes[i],v,touch);
  assert.deepEqual((await draft(page))[index],values);
}
async function assess(page,a,b,touch){
  await act(page,'assess',touch);
  const bits=v=>v.map(x=>x?'1':'0');
  assert.deepEqual(await fields(page,'grade-a','kind','bass','upper','pass'),bits(a));
  assert.deepEqual(await fields(page,'grade-b','kind','bass','upper','pass'),bits(b));
  assert.deepEqual(await fields(page,'receipt','state'),[a[3]&&b[3]?'pass':'retry']);
}
async function switchCase(page,id,touch){
  await act(page,id,touch);
  assert.equal((await app(page))[0],id);
}
function waitAudio(page,state){
  return page.locator('#sf-audio[data-state="'+state+'"]').waitFor({state:'attached',timeout:8500});
}
async function start(page,scope,touch){
  const now=(await stats(page)),[caseId]=await app(page);
  await act(page,'play-'+scope,touch);
  await waitAudio(page,'playing');
  assert.equal((await fields(page,'audio','scope'))[0],scope);
  const q=await stats(page),hit=q.starts.at(-1),expected=slot[caseId]*(scope==='center'?1:4)*48;
  assert.equal(q.starts.length,now.starts.length+1,'start did not emit one actual AudioBufferSourceNode');
  assert.deepEqual([hit.frames,hit.rate,hit.channels],[expected,48000,1],caseId+' emitted incorrect buffer dimensions');
  return hit.id;
}
async function ended(page,id){
  await page.waitForFunction(n=>window.sixFourQA.ends.includes(n),id,{timeout:8000});
}
async function untouched(page){
  assert.deepEqual(await draft(page),[blank,blank]);
  assert.deepEqual(await fields(page,'receipt','state','first'),['idle','']);
  assert.equal(await heard(page),0);
}
async function explicitEvidence(page,touch){
  const [caseId]=await app(page),observed={};
  for(const id of branchIds){
    await point(page,id,touch);
    observed[id]={};
    for(const mode of modes){
      await point(page,mode,touch);
      assert.deepEqual(await fields(page,'evidence','route','station'),[id,mode]);
      assert.ok((await el(page,'evidence').innerText()).trim().length>6,'empty on-site musical evidence '+id+'/'+mode);
      const actual=await page.locator('#sf-trace .sf-step').evaluateAll(items=>items.map(n=>[
        Number(n.dataset.step),Number(n.dataset.ms),n.dataset.midi.split(',').map(Number),n.dataset.center,
      ]));
      const expected=localScore[caseId][id].map((midi,i)=>[i,i*slot[caseId],
        mode==='bass'?midi.slice(0,1):mode==='upper'?midi.slice(2):midi,String(i===1)]);
      assert.deepEqual(actual,expected,'visible musical evidence not derived from authored score '+caseId+'/'+id+'/'+mode);
      observed[id][mode]=actual;
    }
  }
  assert.deepEqual(observed.a.kind.slice(0,2),observed.b.kind.slice(0,2),'matching center/prefix lost in evidence view');
  for(const mode of ['bass','upper','kind'])assert.notDeepEqual(observed.a[mode][2],observed.b[mode][2],'continuation evidence '+mode+' concealed');
  await untouched(page);
}
async function exercise(browser,origin,touch,errors){
  const context=await browser.newContext({viewport:{width:320,height:690},hasTouch:touch,
    reducedMotion:'reduce',serviceWorkers:'block'});
  try{
    const page=await context.newPage(),navigation=[];
    page.setDefaultTimeout(8500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('framenavigated',f=>{if(f===page.mainFrame())navigation.push(f.url());});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    page.on('popup',p=>{errors.push('unexpected popup '+p.url());p.close().catch(()=>{});});
    await page.addInitScript(observe,!touch);
    await context.route('**/*',route=>{
      const r=route.request(),url=new URL(r.url());
      if(url.origin===origin&&['GET','HEAD'].includes(r.method())&&
        !['media','fetch','xhr','eventsource','websocket','ping'].includes(r.resourceType()))return route.continue();
      errors.push('unexpected '+r.method()+' '+r.resourceType()+' '+r.url());return route.abort();
    });
    const address=origin+'/six-four-fork.html';
    assert.equal((await page.goto(address)).status(),200);
    await el(page,'grade-a').waitFor({state:'attached'});
    await page.waitForFunction(()=>document.querySelector('#sf-draft-a')?.dataset.kind!==undefined);
    assert.deepEqual(await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[320,320]);
    assert.equal((await app(page))[0],'guide');
    await untouched(page);
    const starting=await stats(page);
    assert.deepEqual([starting.contexts,starting.starts.length],[0,0],'audio started on launch');
    if(touch)await targets(page);
    else{
      await el(page,'fallback').waitFor();
      assert.ok(await el(page,'stage').isHidden(),'noCanvas did not activate a native alternate path');
    }
    const baseline=await readonly(page);
    await explicitEvidence(page,touch);

    await writeBranch(page,'a',solutions.guide[0],touch);
    // Same exact center leads to two different functions. The wrongly copied
    // kind must fail while B's separately correct evidence stays accepted.
    await writeBranch(page,'b',['cadential','step','other'],touch);
    await assess(page,passed,[false,true,true,false],touch);
    assert.deepEqual(await fields(page,'receipt','first'),['retry']);
    await write(page,'kind','passing',touch);
    await write(page,'bass','hold',touch);
    await assess(page,passed,[true,false,true,false],touch);
    await write(page,'bass','step',touch);
    await write(page,'upper','resolve',touch);
    await assess(page,passed,[true,true,false,false],touch);
    await write(page,'upper','other',touch);
    await assess(page,passed,passed,touch);
    assert.deepEqual(await fields(page,'receipt','first'),['retry'],'correcting a later attempt erased the first attempt');
    assert.equal(await heard(page),0,'exploration or grading fabricated an audio receipt');

    if(touch){
      const natural=await start(page,'center',true);
      await waitAudio(page,'ended');
      await ended(page,natural);
      assert.equal(await heard(page),1,'whole center sound not acknowledged once');
      assert.ok(!(await stats(page)).stops.includes(natural),'natural center was counted after an intentional stop');
      assert.deepEqual(await fields(page,'receipt','state','first'),['pass','retry'],'listening changed existing evidence grade');
      const stop=await start(page,'a',true);
      await act(page,'stop',true);
      await waitAudio(page,'stopped');
      await ended(page,stop);
      assert.ok((await stats(page)).stops.includes(stop),'Stop only mutated a status caption');
      assert.equal(await heard(page),1,'a stopped route augmented source completion');
      // The current selection is B (last edit); playing does not change the
      // selected route. Switch explicitly to A to interrupt an active B source.
      const change=await start(page,'b',true);
      const selected=(await app(page))[1];
      await point(page,selected==='a'?'b':'a',true);
      await ended(page,change);
      assert.ok((await stats(page)).stops.includes(change),'changing spatial route left a source active');
      assert.equal(await heard(page),1,'route switch credited a canceled monitor');
      const switchAway=await start(page,'a',true);
      await switchCase(page,'transfer',true);
      await ended(page,switchAway);
      assert.ok((await stats(page)).stops.includes(switchAway),'case switch left a source active');
    }else await switchCase(page,'transfer',false);
    await untouched(page);
    await explicitEvidence(page,touch);
    await writeBranch(page,'a',solutions.transfer[0],touch);
    await writeBranch(page,'b',solutions.transfer[1],touch);
    await assess(page,passed,passed,touch);
    assert.deepEqual(await fields(page,'receipt','first'),['pass'],'transferred attempt did not keep independent first verdict');
    if(touch){
      const reset=await start(page,'b',true);
      await act(page,'reset',true);
      await ended(page,reset);
      assert.ok((await stats(page)).stops.includes(reset),'reset left a real source active');
    }else await act(page,'reset',false);
    await untouched(page);
    await switchCase(page,'guide',touch);
    assert.deepEqual(await draft(page),solutions.guide,'transfer reset damaged guide evidence');
    assert.deepEqual(await fields(page,'receipt','state','first'),['pass','retry']);
    assert.equal(await heard(page),touch?1:0);
    const done=await stats(page),canvasTouches=done.touch.filter(x=>x==='sf-stage').length;
    if(touch){
      assert.ok(canvasTouches>=23&&done.key.length>=14&&done.starts.length===5);
      assert.equal(done.stops.length,4);
    }else assert.ok(done.touch.length===0&&done.key.length>=34&&done.starts.length===0&&done.contexts===0);
    assert.deepEqual(await readonly(page),baseline,'unintended persisted grade, media, network or address change');
    assert.deepEqual(navigation,[address]);
    return{mode:touch?'touch-3D/native-select':'keyboard-noCanvas',touches:done.touch.length,canvasTouches,
      keys:done.key.length,checks:['same exact center need not have same function','independent bass witness','independent upper witness',
        'reverse case with descending passing bass','explicit drafts and assessment','independent first grades and reset','no storage'],
      actualSourceStarts:done.starts.length,actualSourceStops:done.stops.length,nativeEndedEvents:done.ends.length};
  }finally{await context.close();}
}
(async()=>{
  const app=await serverAt();
  let browser;
  try{
    browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
    const errors=[],results=[];
    for(const mode of [true,false])results.push(await exercise(browser,app.origin,mode,errors));
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.refused,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built,results}));
  }finally{
    try{await browser?.close();}
    finally{await new Promise(ok=>app.server.close(ok));}
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
