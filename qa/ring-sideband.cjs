'use strict';

// Native UI witness: Canvas touches select real patch/probe targets, the
// fallback uses trusted keyboard actions, and sounding is separate from scoring.
const assert=require('node:assert/strict');
const {readFile,realpath}=require('node:fs/promises');
const {createServer}=require('node:http');
const {resolve,extname,sep}=require('node:path');
const playwright=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
assert.ok(['chromium','webkit'].includes(engine));
const port=Number(process.env.QA_PORT||0);
assert.ok(Number.isInteger(port)&&port>=0&&port<=65535);
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.svg':'image/svg+xml','.woff2':'font/woff2'};
const cases={
  guide:{a:320,b:120,low:200,high:440,choices:[120,200,320,440]},
  transfer:{a:450,b:170,low:280,high:620,choices:[170,280,450,620]},
};

async function serve(){
  const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
  const server=createServer(async(req,res)=>{
    if(req.method!=='GET')return res.writeHead(405).end();
    try{
      const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      if(url==='/favicon.ico')return res.writeHead(204).end();
      const file=await realpath(resolve(root,'.'+url));
      if(!file.startsWith(root+sep))return res.writeHead(404).end();
      const body=await readFile(file);
      return res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(body);
    }catch{return res.writeHead(404).end();}
  });
  await new Promise((ok,no)=>server.once('error',no).listen(port,'127.0.0.1',ok));
  return {server,origin:'http://127.0.0.1:'+server.address().port};
}

function observe({noCanvas,noAudio}){
  const q=globalThis.ringQA={touches:[],keys:[],contexts:0,starts:[],stops:[],ends:[],stateChanges:[],pcms:new Map(),clock:()=>0};
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  document.addEventListener('pointerdown',e=>{
    if(e.isTrusted&&e.pointerType==='touch')q.touches.push({id:e.target.id,x:e.clientX,y:e.clientY});
  },true);
  document.addEventListener('keydown',e=>{
    if(e.isTrusted)q.keys.push({key:e.key,id:e.target.id,path:e.target.dataset?.rsbPath,
      lower:e.target.dataset?.rsbLower,upper:e.target.dataset?.rsbUpper});
  },true);
  for(const name of ['AudioContext','webkitAudioContext']){
    if(noAudio){Object.defineProperty(globalThis,name,{value:undefined,configurable:true});continue;}
    const Base=globalThis[name];
    if(Base)globalThis[name]=class extends Base{
      constructor(...args){
        super(...args);
        q.contexts++;
        this.addEventListener('statechange',()=>q.stateChanges.push([this.state,this.currentTime]));
      }
    };
  }
  const proto=globalThis.AudioBufferSourceNode?.prototype;
  if(!proto)return;
  const start=proto.start,stop=proto.stop,ids=new WeakMap();
  proto.start=function(...args){
    const id=q.starts.length+1;
    ids.set(this,id);q.clock=()=>this.context.currentTime;
    this.addEventListener('ended',e=>q.ends.push({id,trusted:e.isTrusted,clock:this.context.currentTime,
      context:this.context.state}),{once:true});
    const record={id,when:args[0]??0,current:this.context.currentTime,rate:this.buffer?.sampleRate,
      frames:this.buffer?.length,channels:this.buffer?.numberOfChannels};
    const out=start.apply(this,args);
    q.pcms.set(id,this.buffer);q.starts.push(record);
    return out;
  };
  proto.stop=function(...args){
    const out=stop.apply(this,args);
    q.stops.push({id:ids.get(this),clock:this.context.currentTime});
    return out;
  };
}

async function open(browser,origin,mode,errors){
  const context=await browser.newContext({viewport:{width:320,height:816},hasTouch:mode==='touch',
    reducedMotion:'reduce',serviceWorkers:'block'});
  try{
    const page=await context.newPage();
    page.setDefaultTimeout(8500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    await page.addInitScript(observe,{noCanvas:mode!=='touch',noAudio:mode==='silent'});
    await context.route('**/*',route=>{
      const req=route.request();
      if(new URL(req.url()).origin===origin&&req.method()==='GET')return route.continue();
      errors.push('unexpected request '+req.method()+' '+req.url());return route.abort();
    });
    assert.equal((await page.goto(origin+'/ring-sideband.html')).status(),200);
    return {page,context};
  }catch(e){await context.close();throw e;}
}

const el=(page,id)=>page.locator('#rsb-'+id);
const pick=(page,axis,value)=>page.locator('[data-rsb-'+axis+'="'+value+'"]');
const key=(locator)=>locator.press('Enter');
const press=(page,id)=>key(el(page,id));
const state=(page)=>el(page,'main').evaluate(node=>{
  const {case:id,path,lower,upper}=node.dataset;
  return {id,path,lower,upper};
});
const receipt=(page)=>el(page,'receipt').evaluate(node=>{
  const {state,path,lower,upper}=node.dataset;
  return {state,path,lower,upper};
});
const idleGrade={state:'unsubmitted',path:'',lower:'',upper:''};
async function grade(page,wanted,path,lower,upper){
  assert.deepEqual(await receipt(page),{state:wanted,path:path?'pass':'fail',lower:lower?'pass':'fail',upper:upper?'pass':'fail'});
}
async function status(page,wanted,kind=''){
  try{
    await page.waitForFunction(({wanted,kind})=>{
      const a=document.querySelector('#rsb-audio');
      return a?.dataset.state===wanted&&(!kind||a?.dataset.kind===kind);
    },{wanted,kind});
  }catch(error){
    const d=await page.evaluate(()=>({audio:document.querySelector('#rsb-audio')?.outerHTML,
      now:ringQA.clock(),starts:ringQA.starts,stops:ringQA.stops,ends:ringQA.ends,states:ringQA.stateChanges}));
    throw Error('Audio state '+wanted+'/'+kind+' unsettled: '+JSON.stringify(d),{cause:error});
  }
}
async function width(page,w){
  const d=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
  assert.equal(d[0],w);
  assert.ok(d[1]<=w+1,'horizontal overflow '+JSON.stringify(d));
}

async function layout(page,id){
  const {choices}=cases[id];
  const geometry=await el(page,'canvas').evaluate(async (node,choices)=>{
    const {ringSidebandLayout,ringSidebandHit}=await import('/src/ring-sideband-scene.js');
    const w=node.clientWidth,h=node.clientHeight;
    const scene=ringSidebandLayout(w,h,{lowerChoices:choices,upperChoices:choices});
    return {w,h,targets:scene.targets,hits:scene.targets.map(({x,y,w,h})=>ringSidebandHit(scene,x+w/2,y+h/2))};
  },choices);
  const {w,h,targets,hits}=geometry;
  assert.ok(w>=220&&h>=150,'Canvas collapsed: '+JSON.stringify(geometry));
  assert.equal(targets.length,10);
  assert.deepEqual(targets.filter(t=>t.axis==='path').map(t=>t.value).sort(),['add','multiply']);
  for(const axis of ['lower','upper'])
    assert.deepEqual(targets.filter(t=>t.axis===axis).map(t=>+t.value).sort((a,b)=>a-b),choices);
  const centers=axis=>targets.filter(t=>t.axis===axis).map(t=>[+t.value,t.x+t.w/2]).sort((a,b)=>a[0]-b[0]);
  const a=centers('lower'),b=centers('upper');
  assert.deepEqual(a,b,'same frequency lands in different columns on the two rails');
  const scale=(a.at(-1)[1]-a[0][1])/(a.at(-1)[0]-a[0][0]);
  assert.ok(scale>0&&a.every(([f,x])=>Math.abs(x-a[0][1]-(f-a[0][0])*scale)<1e-6),
    'frequency distances are not proportional in the scene');
  for(const [i,t] of targets.entries()){
    assert.ok(t.w>=44&&t.h>=44&&t.x>=-1&&t.y>=-1&&t.x+t.w<=w+1&&t.y+t.h<=h+1,
      'under-44px or clipped Canvas target '+JSON.stringify(t));
    assert.deepEqual([hits[i]?.axis,String(hits[i]?.value)],[t.axis,String(t.value)],'Canvas center hit maps wrong target');
    for(const prev of targets.slice(0,i))
      assert.ok(t.x+t.w<=prev.x||prev.x+prev.w<=t.x||t.y+t.h<=prev.y||prev.y+prev.h<=t.y,
        'overlapping target rects '+JSON.stringify([t,prev]));
  }
  return targets;
}

async function choose(page,id,axis,value,touch){
  const before=await state(page);
  if(touch){
    const t=(await layout(page,id)).find(x=>x.axis===axis&&String(x.value)===String(value));
    const old=await page.evaluate(()=>ringQA.touches.length);
    await el(page,'canvas').tap({position:{x:t.x+t.w/2,y:t.y+t.h/2}});
    assert.deepEqual(await page.evaluate(i=>ringQA.touches.slice(i).map(e=>e.id),old),['rsb-canvas'],'no actual trusted Canvas tap');
  }else{
    const locator=pick(page,axis,value);
    const n=await page.evaluate(()=>ringQA.keys.length);
    await key(locator);
    const u=await locator.evaluate(node=>{
      const r=node.getBoundingClientRect();
      return {focus:document.activeElement===node,w:r.width,h:r.height,outline:getComputedStyle(node).outlineStyle};
    });
    assert.ok(u.focus&&u.w>=44&&u.h>=44&&u.outline!=='none','visible focus/target geometry: '+JSON.stringify(u));
    assert.ok(await page.evaluate(({at,axis,v})=>ringQA.keys.slice(at).some(e=>e.key==='Enter'&&e[axis]===v),
      {at:n,axis,v:String(value)}),'no trusted keyboard input for '+axis);
  }
  assert.equal(await pick(page,axis,value).getAttribute('aria-pressed'),'true','native selected state not updated');
  assert.deepEqual(await state(page),{...before,[axis]:String(value)},'a choice wrote a different axis');
}

async function live(page,button,kind,mode,id,interrupt){
  const before=await receipt(page);
  const previous=await page.evaluate(()=>ringQA.starts.length);
  await press(page,button);
  await page.waitForFunction(n=>ringQA.starts.length===n+1,previous);
  const started=await page.evaluate(()=>ringQA.starts.at(-1));
  assert.deepEqual([started.rate,started.frames,started.channels],[48000,48000,1]);
  const error=await page.evaluate(({sid,row,mode})=>{
    const body=ringQA.pcms.get(sid).getChannelData(0);
    let error=0;
    for(let n=4800;n<8400;n++){
      const t=2*Math.PI*n/48000;
      const wanted=mode==='multiply'?.16*(Math.cos(t*row.low)-Math.cos(t*row.high)):
        mode==='dry-a'?.16*Math.sin(t*row.a):mode==='dry-b'?.16*Math.sin(t*row.b):
          .16*(Math.sin(t*row.a)+Math.sin(t*row.b));
      error=Math.max(error,Math.abs(body[n]-wanted));
    }
    return error;
  },{sid:started.id,row:cases[id],mode});
  assert.ok(error<8e-8,'wrong live PCM for '+kind+': '+error);
  if(interrupt) {
    await status(page,'playing',kind);
    await page.waitForFunction(t=>ringQA.clock()>t+.025,started.when);
    if(interrupt==='stop'){
      await press(page,'stop');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'rsb-'+button,'Stop did not restore focus to the originating audition');
    }else if(interrupt==='case')await key(pick(page,'case',id==='guide'?'transfer':'guide'));
    else await choose(page,id,'path',mode==='multiply'?'add':'multiply',false);
    await page.waitForFunction(i=>ringQA.stops.some(e=>e.id===i),started.id);
    await page.waitForFunction(t=>ringQA.clock()>t+1.035,started.when);
    assert.ok(['stopped','idle'].includes(await el(page,'audio').getAttribute('data-state')),
      'interruption or late native ended incorrectly marked complete');
    if(interrupt==='revision')assert.deepEqual(await receipt(page),idleGrade,'revision kept stale grade');
    else if(interrupt==='case')assert.notEqual((await state(page)).id,id,'audition prevented changing case');
    else assert.deepEqual(await receipt(page),before,'Stop changed independent grade');
  }else{
    await status(page,'complete',kind);
    await page.waitForFunction(i=>ringQA.ends.some(e=>e.id===i&&e.trusted&&e.context==='running'),started.id);
    assert.deepEqual(await receipt(page),before,'audition applied or revised a formal grade');
  }
  return {kind,mode,nativeSource:started.id,interruption:interrupt||null,liveSampleError:error};
}

async function fresh(page,id){
  assert.deepEqual(await state(page),{id,path:'',lower:'',upper:''});
  assert.deepEqual(await receipt(page),idleGrade);
  assert.equal(await el(page,'check').isDisabled(),true);
  assert.equal(await el(page,'preview').isDisabled(),true,'blank patch unexpectedly auditions a draft');
  assert.equal(await el(page,'explanation').isVisible(),false,'unsubmitted answer visible');
  assert.equal(await el(page,'first').isVisible(),false,'prior grade visible on new ticket');
  assert.equal(await el(page,'guide-help').isVisible(),id==='guide','guide explanation leaked into held-out work order');
  const summary=await el(page,'case-summary').innerText();
  assert.ok(summary.includes(String(cases[id].a))&&summary.includes(String(cases[id].b)),'visible inputs omit source frequencies');
  assert.equal(await page.locator('[data-rsb-path][aria-pressed="true"],[data-rsb-lower][aria-pressed="true"],[data-rsb-upper][aria-pressed="true"]').count(),0,
    'fresh work order preselects an answer');
}
async function workOrder(page,id,touch){
  const row=cases[id];
  await fresh(page,id);
  const origin=touch?await el(page,'canvas').evaluate(n=>n.toDataURL()):null;
  // Same-count foil: both original input tones placed under a linear sum.
  await choose(page,id,'path','add',touch);
  await choose(page,id,'lower',row.b,touch);
  await choose(page,id,'upper',row.a,touch);
  assert.deepEqual(await receipt(page),idleGrade,'3D decision silently graded');
  if(touch)assert.notEqual(await el(page,'canvas').evaluate(n=>n.toDataURL()),origin,'patch and probes did not alter scene pixels');
  await press(page,'check');
  await grade(page,'retry',false,false,false);
  assert.equal(await el(page,'first').isVisible(),true);
  const first=await el(page,'first').innerText();
  assert.ok(first.trim());
  await choose(page,id,'lower',row.low,touch);
  await choose(page,id,'upper',row.high,touch);
  assert.deepEqual(await receipt(page),idleGrade,'changed answer kept a stale receipt');
  await press(page,'check');await grade(page,'retry',false,true,true);
  await choose(page,id,'path','multiply',touch);
  await choose(page,id,'lower',row.b,touch);
  await press(page,'check');await grade(page,'retry',true,false,true);
  await choose(page,id,'lower',row.low,touch);
  await choose(page,id,'upper',row.a,touch);
  await press(page,'check');await grade(page,'retry',true,true,false);
  await choose(page,id,'upper',row.high,touch);
  await press(page,'check');await grade(page,'passed',true,true,true);
  assert.equal(await el(page,'first').innerText(),first,'successful correction erased first failure');
  assert.equal(await el(page,'explanation').isVisible(),true);
  const explanation=await el(page,'explanation').innerText();
  assert.match(explanation,new RegExp('(?:^|[^0-9])'+row.low+'(?:[^0-9]|$)'));
  assert.match(explanation,new RegExp('(?:^|[^0-9])'+row.high+'(?:[^0-9]|$)'));
  return {case:id,originalInputFoil:true,independentAxes:true,firstFailurePreserved:true};
}

(async()=>{
  const {server,origin}=await serve();let browser;
  try{
    browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{} )});
    const errors=[],results=[];
    for(const mode of ['touch','keyboard']){
      const {page,context}=await open(browser,origin,mode,errors);
      try{
        const touch=mode==='touch';
        await width(page,320);
        if(touch){
          assert.equal(await el(page,'canvas').isVisible(),true);
          for(const w of [320,360,390,480,768,900,1366]){
            await page.setViewportSize({width:w,height:816});await width(page,w);
            await layout(page,'guide');
          }
          const snap=process.env.QA_RING_SNAP_DIR;
          if(snap&&engine==='chromium')await page.screenshot({path:resolve(snap,'ring-guide-1366.png'),fullPage:true});
          await page.setViewportSize({width:320,height:816});
          const mobile=await page.evaluate(()=>{
            const bounds=id=>document.getElementById('rsb-'+id).getBoundingClientRect();
            return {canvasBottom:bounds('canvas').bottom,reference:bounds('reference').top,controlTop:bounds('controls').top};
          });
          assert.ok(mobile.canvasBottom<mobile.reference&&mobile.reference<mobile.controlTop,
            'mobile audition must follow the Canvas and precede duplicate native controls '+JSON.stringify(mobile));
          if(snap&&engine==='chromium')await page.screenshot({path:resolve(snap,'ring-guide-320.png'),fullPage:true});
        }else{
          await el(page,'fallback').waitFor({state:'visible'});
          assert.equal(await el(page,'canvas').isVisible(),false);
          await page.keyboard.press('Tab');
          assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('href')),'#rsb-controls');
          await page.keyboard.press('Enter');
          assert.equal(await page.evaluate(()=>document.activeElement.id),'rsb-controls');
        }
        const lessons=[await workOrder(page,'guide',touch)];
        await key(pick(page,'case','transfer'));
        lessons.push(await workOrder(page,'transfer',touch));
        if(touch&&process.env.QA_RING_SNAP_DIR&&engine==='chromium')
          await page.screenshot({path:resolve(process.env.QA_RING_SNAP_DIR,'ring-transfer-passed-320.png'),fullPage:true});
        await key(pick(page,'case','guide'));
        assert.deepEqual(await state(page),{id:'guide',path:'multiply',lower:'200',upper:'440'});
        await grade(page,'passed',true,true,true);
        assert.deepEqual(await page.evaluate(()=>[ringQA.contexts,ringQA.starts.length]),[0,0],
          'switching, patching and grading made sound without user audition');
        const heard=[];
        if(touch){
          heard.push(await live(page,'dry-a','dry-a','dry-a','guide'));
          await key(pick(page,'case','transfer'));
          heard.push(await live(page,'dry-b','dry-b','dry-b','transfer'));
          heard.push(await live(page,'reference','reference','multiply','transfer'));
          heard.push(await live(page,'preview','draft','multiply','transfer','stop'));
          heard.push(await live(page,'preview','draft','multiply','transfer','case'));
          await key(pick(page,'case','transfer'));
          await grade(page,'passed',true,true,true);
          heard.push(await live(page,'preview','draft','multiply','transfer','revision'));
          heard.push(await live(page,'preview','draft','add','transfer'));
        }else heard.push(await live(page,'preview','draft','multiply','guide'));
        const events=await page.evaluate(()=>({touches:ringQA.touches.length,keys:ringQA.keys.length,
          starts:ringQA.starts.length,stops:ringQA.stops.length}));
        assert.equal(events.touches,touch?20:0);
        assert.ok(events.keys>=(touch?17:32),'incomplete native keyboard workflow: '+JSON.stringify(events));
        assert.equal(events.starts,touch?7:1);
        assert.equal(events.stops,touch?3:0);
        results.push({mode,width:320,lessons,heard,events});
      }finally{await context.close();}
    }
    const silent=await open(browser,origin,'silent',errors);
    try{
      const {page}=silent;
      await fresh(page,'guide');
      await press(page,'reference');
      await status(page,'unavailable');
      assert.deepEqual(await receipt(page),idleGrade);
      await choose(page,'guide','path','multiply',false);
      await choose(page,'guide','lower',200,false);
      await choose(page,'guide','upper',440,false);
      await press(page,'check');await grade(page,'passed',true,true,true);
      assert.deepEqual(await page.evaluate(()=>[ringQA.contexts,ringQA.starts.length]),[0,0]);
      results.push({mode:'no-native-audio',unavailableNotCompleted:true,textGradingWorks:true});
    }finally{await silent.context.close();}
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,results}));
  }finally{await browser?.close();await new Promise(ok=>server.close(ok));}
})().catch(e=>{console.error(e);process.exitCode=1;});
