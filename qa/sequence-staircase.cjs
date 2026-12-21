'use strict';

// Native UI witness; assertions drive trusted taps and keys, not DOM setters.
const assert=require('node:assert/strict');
const {readFile,realpath}=require('node:fs/promises');
const {createServer}=require('node:http');
const {resolve,extname,sep}=require('node:path');
const playwright=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
const port=Number(process.env.QA_PORT||0);
assert.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.svg':'image/svg+xml','.woff2':'font/woff2'};
const cards={
  guide:{rule:'tonal',foil:'real',choice:[['F4','F#4','Gb4'],['G4','G#4','Ab4']],
    wanted:['F4','G4'],wrong:['F#4','G#4'],anchor:'E4',source:['C4','D4','E4'],
    spelledWrong:['Gb4','Ab4'],sourceMidi:[60,62,64],draftMidi:[64,65,67],frames:[0,12000,30000,48000]},
  transfer:{rule:'real',foil:'tonal',choice:[['F4','F#4','Gb4'],['Eb4','E4','Fb4']],
    wanted:['F#4','E4'],wrong:['F4','E4'],anchor:'D4',source:['F4','A4','G4'],
    spelledWrong:['Gb4','Fb4'],sourceMidi:[65,69,67],draftMidi:[62,66,64],frames:[0,14400,26400,48000]},
};

async function serve(){
  const base=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
  const server=createServer(async(req,res)=>{
    if(req.method!=='GET')return res.writeHead(405).end();
    try{
      const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      if(url==='/favicon.ico')return res.writeHead(204).end();
      const path=await realpath(resolve(base,'.'+url));
      if(!path.startsWith(base+sep))return res.writeHead(404).end();
      const body=await readFile(path);
      return res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream','Cache-Control':'no-store'}).end(body);
    }catch{return res.writeHead(404).end();}
  });
  await new Promise((ok,no)=>server.once('error',no).listen(port,'127.0.0.1',ok));
  return {server,origin:'http://127.0.0.1:'+server.address().port};
}
function observe({noCanvas,noAudio}){
  const q=globalThis.sequenceQA={touches:[],keys:[],contexts:0,starts:[],stops:[],ends:[],pcms:new Map(),clock:()=>0};
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  document.addEventListener('pointerdown',e=>{
    if(e.isTrusted&&e.pointerType==='touch')q.touches.push({id:e.target.id,x:e.clientX,y:e.clientY});
  },true);
  document.addEventListener('keydown',e=>{
    if(e.isTrusted)q.keys.push({key:e.key,id:e.target.id,rule:e.target.dataset?.seqRule,
      note:e.target.dataset?.seqNote,slot:e.target.dataset?.seqSlot});
  },true);
  for(const name of ['AudioContext','webkitAudioContext']){
    if(noAudio){Object.defineProperty(globalThis,name,{value:undefined,configurable:true});continue;}
    const Base=globalThis[name];
    if(Base)globalThis[name]=class extends Base{
      constructor(...args){super(...args);q.contexts++;}
    };
  }
  const proto=globalThis.AudioBufferSourceNode?.prototype;
  if(!proto)return;
  const nativeStart=proto.start,nativeStop=proto.stop,ids=new WeakMap();
  proto.start=function(...args){
    const id=q.starts.length+1;
    ids.set(this,id);q.clock=()=>this.context.currentTime;
    this.addEventListener('ended',e=>q.ends.push({id,trusted:e.isTrusted,clock:this.context.currentTime,
      state:this.context.state}),{once:true});
    const start={id,when:args[0]??0,clock:this.context.currentTime,rate:this.buffer?.sampleRate,
      frames:this.buffer?.length,channels:this.buffer?.numberOfChannels};
    const value=nativeStart.apply(this,args);
    q.pcms.set(id,this.buffer);q.starts.push(start);
    return value;
  };
  proto.stop=function(...args){
    const value=nativeStop.apply(this,args);
    q.stops.push({id:ids.get(this),clock:this.context.currentTime});
    return value;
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
    assert.equal((await page.goto(origin+'/sequence-staircase.html')).status(),200);
    return {page,context};
  }catch(error){await context.close();throw error;}
}

const el=(page,name)=>page.locator('#seq-'+name);
const chooseCase=(page,id)=>page.locator('[data-seq-case="'+id+'"]');
const chooseRule=(page,value)=>page.locator('[data-seq-rule="'+value+'"]');
const chooseNote=(page,slot,value)=>page.locator('[data-seq-note="'+value+'"][data-seq-slot="'+slot+'"]');
const key=node=>node.press('Enter');
const press=(page,name)=>key(el(page,name));
const checkbox=Object.freeze({state:'unsubmitted',rule:'',pitch0:'',spelling0:'',pitch1:'',spelling1:''});
const receipt=(page)=>el(page,'receipt').evaluate(node=>Object.fromEntries(
  ['state','rule','pitch0','spelling0','pitch1','spelling1'].map(k=>[k,node.dataset[k]])));
const state=(page)=>el(page,'main').evaluate(node=>Object.fromEntries(
  ['case','rule','note0','note1'].map(k=>[k,node.dataset[k]])));
async function score(page, rule,pitch0,spelling0,pitch1,spelling1){
  const expected={rule,pitch0,spelling0,pitch1,spelling1};
  const label=Object.fromEntries(Object.entries(expected).map(([key,value])=>[key,value?'pass':'fail']));
  await press(page,'check');
  assert.deepEqual(await receipt(page),{state:Object.values(expected).every(Boolean)?'passed':'retry',...label});
}
async function screen(page,w){
  const [viewport,doc]=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
  assert.equal(viewport,w);assert.ok(doc<=w+1,'horizontal overflow '+doc+' at '+w);
}
async function geometry(page,id){
  const j=await el(page,'canvas').evaluate(async (node,id)=>{
    const {CASES}=await import('/src/sequence-staircase-model.js');
    const {sequenceStaircaseLayout,sequenceStaircaseHit}=await import('/src/sequence-staircase-scene.js');
    const w=node.clientWidth,h=node.clientHeight,s=sequenceStaircaseLayout(w,h,CASES[id]);
    return {w,h,t:s.targets,hit:s.targets.map(({x,y,w,h})=>sequenceStaircaseHit(s,x+w/2,y+h/2))};
  },id);
  const {w,h,t,hit}=j;
  assert.ok(w>=240&&h>=150,'Canvas clipped or missing '+w+'×'+h);
  assert.equal(t.length,8,'anchor must not be an editable control, no slot quietly absent');
  assert.deepEqual(t.filter(x=>x.axis==='rule').map(x=>x.value).sort(),['real','tonal']);
  for(let slot=0;slot<2;slot++)assert.deepEqual(t.filter(x=>x.axis==='note'&&+x.slot===slot).map(x=>x.value).sort(),
    [...cards[id].choice[slot]].sort(),'spelling choices missing from real canvas');
  for(const [i,x] of t.entries()){
    assert.ok(x.w>=44&&x.h>=44&&x.x>=-1&&x.y>=-1&&x.x+x.w<=w+1&&x.y+x.h<=h+1,
      'under-44px/clipped canvas target '+JSON.stringify(x));
    assert.deepEqual([hit[i]?.axis,hit[i]?.value,hit[i]?.slot],[x.axis,x.value,x.slot],
      'canvas hit-test aliases another control');
    for(const y of t.slice(0,i))assert.ok(x.x+x.w<=y.x||y.x+y.w<=x.x||x.y+x.h<=y.y||y.y+y.h<=x.y,
      'overlapping hit items '+JSON.stringify([x,y]));
  }
  return t;
}
async function select(page,id,item,touch){
  const {axis,slot,value}=item, prior=await state(page);
  const node=axis==='rule'?chooseRule(page,value):chooseNote(page,slot,value);
  if(touch){
    const target=(await geometry(page,id)).find(x=>x.axis===axis&&x.value===value&&(axis==='rule'||+x.slot===slot));
    assert.ok(target,'no target for '+JSON.stringify(item));
    const n=await page.evaluate(()=>sequenceQA.touches.length);
    await el(page,'canvas').tap({position:{x:target.x+target.w/2,y:target.y+target.h/2}});
    assert.deepEqual(await page.evaluate(i=>sequenceQA.touches.slice(i).map(e=>e.id),n),['seq-canvas'],
      'operation did not use a trusted pointer');
  }else{
    const n=await page.evaluate(()=>sequenceQA.keys.length);
    await key(node);
    assert.ok(await page.evaluate(({n,axis,slot,value})=>sequenceQA.keys.slice(n).some(e=>
      e.key==='Enter'&&e[axis]===value&&(axis==='rule'||+e.slot===slot)),{n,axis,slot,value}),
      'operation did not use a trusted keyboard event');
    const b=await node.evaluate(node=>({focus:document.activeElement===node,w:node.offsetWidth,h:node.offsetHeight,
      outline:getComputedStyle(node).outlineStyle}));
    assert.ok(b.focus&&b.w>=44&&b.h>=44&&b.outline!=='none','inaccessible native input '+JSON.stringify(b));
  }
  assert.equal(await node.getAttribute('aria-pressed'),'true','native mirror does not reflect applied decision');
  const field=axis==='rule'?'rule':'note'+slot;
  assert.deepEqual(await state(page),{...prior,[field]:value},'choice silently changed another axis');
}
const note=(page,id,slot,value,touch)=>select(page,id,{axis:'note',slot,value},touch);
const rule=(page,id,value,touch)=>select(page,id,{axis:'rule',value},touch);

async function fresh(page,id){
  assert.deepEqual(await state(page),{case:id,rule:'',note0:'',note1:''});
  assert.deepEqual(await receipt(page),checkbox);
  assert.equal(await el(page,'check').isDisabled(),true,'fixed anchor silently sufficient for grade');
  assert.equal(await el(page,'preview').isDisabled(),true,'fixed anchor silently sufficient for draft');
  assert.equal(await el(page,'explanation').isVisible(),false,'answer visible before submission');
  assert.equal(await el(page,'first').isVisible(),false,'wrong case previous first result visible');
  assert.equal(await page.locator('[data-seq-rule][aria-pressed="true"],[data-seq-note][aria-pressed="true"]').count(),0,
    'case starts with a selected decision');
}
async function exercise(page,id,touch){
  const row=cards[id];
  await fresh(page,id);
  const old=touch?await el(page,'canvas').evaluate(n=>n.toDataURL()):null;
  await rule(page,id,row.rule,touch);
  await note(page,id,0,row.wrong[0],touch);
  assert.equal(await el(page,'check').isDisabled(),true,'one editable pitch absent but submission allowed');
  await note(page,id,1,row.wrong[1],touch);
  assert.deepEqual(await receipt(page),checkbox,'draft edits graded without explicit submit');
  if(touch)assert.notEqual(await el(page,'canvas').evaluate(n=>n.toDataURL()),old,
    'Canvas draft left scene pixels unchanged');
  await score(page,true,false,false,id==='transfer',id==='transfer');
  const first=await el(page,'first').innerText();
  assert.ok(first.trim());
  await rule(page,id,row.foil,touch);
  await note(page,id,0,row.wanted[0],touch);
  if(id==='guide')await note(page,id,1,row.wanted[1],touch);
  assert.deepEqual(await receipt(page),checkbox,'changing draft kept stale receipt');
  await score(page,false,true,true,true,true);
  if(id==='transfer'){
    await rule(page,id,row.rule,touch);
    await note(page,id,0,row.spelledWrong[0],touch);
    await note(page,id,1,row.spelledWrong[1],touch);
    await score(page,true,true,false,true,false);
    await note(page,id,0,row.wanted[0],touch);
    await note(page,id,1,row.wanted[1],touch);
  }else await rule(page,id,row.rule,touch);
  await score(page,true,true,true,true,true);
  assert.equal(await el(page,'first').innerText(),first,'later valid draft erased first failure');
  assert.equal(await el(page,'explanation').isVisible(),true);
  return {case:id,anchorMatchedFoilRejected:true,ruleIndependent:true,retainedFirstAttempt:true,
    enharmonicSpellingIndependentlyRejected:id==='transfer'};
}

async function audioState(page,want,kind){
  await page.waitForFunction(({want,kind})=>{
    const el=document.querySelector('#seq-audio');
    return el?.dataset.state===want&&(!kind||el?.dataset.kind===kind);
  },{want,kind});
}
async function live(page,id,kind,interrupt){
  const row=cards[id],before=await receipt(page),button=kind==='source'?'source':'preview';
  const prior=await page.evaluate(()=>sequenceQA.starts.length);
  await press(page,button);
  await page.waitForFunction(n=>sequenceQA.starts.length===n+1,prior);
  const start=await page.evaluate(()=>sequenceQA.starts.at(-1));
  assert.deepEqual([start.rate,start.frames,start.channels],[48000,48000,1]);
  const delta=await page.evaluate(({start,frames,midi})=>{
    const pcm=sequenceQA.pcms.get(start).getChannelData(0);
    let maximum=0;
    for(let note=0;note<3;note++){
      const f=440*2**((midi[note]-69)/12), lo=frames[note],end=frames[note+1],dur=end-lo;
      for(let j=0;j<dur;j+=17){
        const target=Math.min(1,j/240,(dur-1-j)/240)*.18*Math.sin(2*Math.PI*f*j/48000);
        maximum=Math.max(maximum,Math.abs(target-pcm[lo+j]));
      }
    }
    return maximum;
  },{start:start.id,frames:row.frames,midi:kind==='source'?row.sourceMidi:row.draftMidi});
  assert.ok(Number.isFinite(delta)&&delta<6e-8,'wrong live audio '+id+'/'+kind+' '+delta);
  if(interrupt){
    await audioState(page,'playing',kind);
    await page.waitForFunction(t=>sequenceQA.clock()>t+.03,start.when);
    if(interrupt==='stop')await press(page,'stop');
    else await note(page,id,0,row.wrong[0],false);
    await page.waitForFunction(i=>sequenceQA.stops.some(e=>e.id===i),start.id);
    await page.waitForFunction(t=>sequenceQA.clock()>t+1.035,start.when);
    assert.ok(['stopped','idle'].includes(await el(page,'audio').getAttribute('data-state')),
      'explicit stop or revision credited as natural completion');
    assert.deepEqual(await receipt(page),interrupt==='stop'?before:checkbox,'audio interruption misapplied grade');
  }else{
    await audioState(page,'complete',kind);
    await page.waitForFunction(i=>sequenceQA.ends.some(e=>e.id===i&&e.trusted&&e.state==='running'),start.id);
    assert.deepEqual(await receipt(page),before,'preview submitted or changed a grade');
  }
  return {case:id,kind,nativeSource:start.id,interruption:interrupt||null,liveSampleError:delta};
}

(async()=>{
  const {server,origin}=await serve();let browser;
  try{
    browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{} )});
    const errors=[],results=[];
    for(const mode of ['touch','keyboard','silent']){
      const {page,context}=await open(browser,origin,mode,errors);
      try{
        const touch=mode==='touch',snap=process.env.QA_SEQUENCE_SNAP_DIR;
        assert.equal(await el(page,'canvas').isVisible(),touch);
        await screen(page,320);
        if(touch){
          for(const width of [320,360,390,480,768,1024,1366]){
            await page.setViewportSize({width,height:816});
            await screen(page,width);await geometry(page,'guide');
          }
          if(snap&&engine==='chromium')await page.screenshot({path:resolve(snap,'sequence-guide-1366.png'),fullPage:true});
          await page.setViewportSize({width:320,height:816});
          if(snap&&engine==='chromium')await page.screenshot({path:resolve(snap,'sequence-guide-320.png'),fullPage:true});
          const bounds=await page.evaluate(()=>Object.fromEntries(['canvas','source','controls'].map(id=>[
            id,document.getElementById('seq-'+id).getBoundingClientRect().top,
          ])));
          assert.ok(bounds.canvas<bounds.source&&bounds.source<bounds.controls,'mobile listening step requires crossing native duplicate controls');
        }else{
          assert.equal(await el(page,'fallback').isVisible(),true);
          await key(page.locator('.seq-skip'));
          assert.equal(await page.evaluate(()=>document.activeElement.id),'seq-controls','skip link lost focus in noCanvas path');
        }
        const heard=[],lessons=[];
        if(mode==='silent'){
          await press(page,'source');await audioState(page,'unavailable');
          assert.deepEqual(await receipt(page),checkbox);
          lessons.push(await exercise(page,'guide',false));
          assert.equal(await page.evaluate(()=>sequenceQA.starts.length),0);
        }else{
          if(touch)heard.push(await live(page,'guide','source'));
          lessons.push(await exercise(page,'guide',touch));
          if(touch)heard.push(await live(page,'guide','draft','stop'));
          await key(chooseCase(page,'transfer'));
          lessons.push(await exercise(page,'transfer',touch));
          if(snap&&touch&&engine==='chromium')await page.screenshot({path:resolve(snap,'sequence-transfer-passed-320.png'),fullPage:true});
          heard.push(await live(page,'transfer','draft'));
          if(touch)heard.push(await live(page,'transfer','draft','revision'));
          await key(chooseCase(page,'guide'));
          assert.equal((await receipt(page)).state,'passed','switching worked example erased its prior result');
        }
        results.push({mode,lessons,heard,...await page.evaluate(()=>({
          realTouchCount:sequenceQA.touches.length,realKeyCount:sequenceQA.keys.length,starts:sequenceQA.starts.length,
        }))});
        if(touch)assert.ok(results.at(-1).realTouchCount>=14,'too few genuine touch interactions');
      }finally{await context.close();}
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,results}));
  }finally{
    if(browser)await browser.close();
    await new Promise(ok=>server.close(ok));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
