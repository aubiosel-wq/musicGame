'use strict';

// Trusted 320px pointer/keyboard interaction and native AudioBufferSource
// observation, against source or an explicitly provided built artifact.
const assert = require('node:assert/strict');
const { realpath, readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { resolve, extname, sep } = require('node:path');
const playwright = require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
assert.ok(['chromium','webkit'].includes(engine));
const port=Number(process.env.QA_PORT||0);
assert.ok(Number.isInteger(port)&&port>=0&&port<=65535);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.svg':'image/svg+xml','.woff2':'font/woff2'};
const fields={
  guide:{route:['C4','D4','E4','F4','G4','A4','B4'], midi:[60,63,63,66,66,69,72],
    pedals:[0,1,-1,1,-1,0,1], dedup:['C4','D4','F4','A4'], wrong:'D', wrongMidi:[60,62,63,66,66,69,72],
    pc:[0,3,6,9], ms:780,start:80,step:95,width:68},
  transfer:{route:['B4','A4','G4','F4','E4','D4','C4'],midi:[70,70,67,64,64,61,61],
    pedals:[1,-1,0,-1,0,1,-1],dedup:['B4','G4','F4','D4'],wrong:'A',wrongMidi:[70,69,67,64,64,61,61],
    pc:[1,4,7,10],ms:1010,start:110,step:120,width:84},
};
const letters='CDEFGAB';
async function server(){
  const root=await realpath(process.env.QA_STATIC_DIR || resolve(__dirname,'..'));
  const value=createServer(async(req,res)=>{
    if(req.method!=='GET')return res.writeHead(405).end();
    try{
      const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      if(p==='/favicon.ico')return res.writeHead(204).end();
      const file=await realpath(resolve(root,'.'+p));
      if(!file.startsWith(root+sep))return res.writeHead(404).end();
      res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'})
        .end(await readFile(file));
    }catch{res.writeHead(404).end();}
  });
  await new Promise((ok,fail)=>value.once('error',fail).listen(port,'127.0.0.1',ok));
  return {value,origin:'http://127.0.0.1:'+value.address().port};
}
function observe(noCanvas){
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  const q=globalThis.sweepQA={touches:[],keys:[],contexts:0,starts:[],stops:[],ends:[],buffers:new Map(),clock:()=>0,
    audioStates:[]};
  document.addEventListener('pointerdown',e=>{
    if(e.isTrusted&&e.pointerType==='touch')q.touches.push([e.target.id,e.clientX,e.clientY]);
  },true);
  document.addEventListener('keydown',e=>{
    if(e.isTrusted)q.keys.push([e.key,e.target.id,e.target.getAttribute('data-hss-string')]);
  },true);
  for(const name of ['AudioContext','webkitAudioContext']){
    const Base=globalThis[name];
    if(Base)globalThis[name]=class extends Base{
      constructor(...args){super(...args);q.contexts++;this.addEventListener('statechange',()=>q.audioStates.push([this.state,this.currentTime]));}
    };
  }
  const P=globalThis.AudioBufferSourceNode?.prototype;
  if(!P)return;
  const start=P.start,stop=P.stop,ids=new WeakMap();
  P.start=function(...args){
    const id=q.starts.length+1;ids.set(this,id);
    q.clock=()=>this.context.currentTime;
    this.addEventListener('ended',e=>q.ends.push({id,at:this.context.currentTime,state:this.context.state,trusted:e.isTrusted}),{once:true});
    const record={id,rate:this.buffer?.sampleRate,duration:this.buffer?.duration,when:args[0]??0,current:this.context.currentTime};
    const out=start.apply(this,args);
    q.buffers.set(id,this.buffer);q.starts.push(record); return out;
  };
  P.stop=function(...args){
    const out=stop.apply(this,args);q.stops.push({id:ids.get(this),at:this.context.currentTime});return out;
  };
}
async function open(browser,origin,touch,errors){
  const context=await browser.newContext({viewport:{width:320,height:735},hasTouch:touch,reducedMotion:'reduce',serviceWorkers:'block'});
  const p=await context.newPage();
  p.setDefaultTimeout(8500);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await p.addInitScript(observe,!touch);
  await context.route('**/*',route=>{
    const req=route.request();
    if(new URL(req.url()).origin===origin&&req.method()==='GET')return route.continue();
    errors.push('unexpected request '+req.method()+' '+req.url()); return route.abort();
  });
  assert.equal((await p.goto(origin+'/harp-string-sweep.html')).status(),200);
  return {p,context};
}
async function width(p){
  const geo=await p.evaluate(()=>({viewport:innerWidth,doc:document.documentElement.scrollWidth}));
  assert.equal(geo.viewport,320);
  assert.ok(geo.doc<=321,'horizontal overflow '+JSON.stringify(geo));
}
const el=(p,k)=>p.locator('#hss-'+k);
const pedal=(p,L,v)=>p.locator('[data-hss-pedal="'+L+'"][data-position="'+v+'"]');
const string=(p,s)=>p.locator('[data-hss-string="'+s+'"]');
const selectCase=(p,mode)=>p.locator('[data-hss-case="'+mode+'"]').press('Enter');
const press=(p,k)=>el(p,k).press('Enter');
const state=p=>el(p,'result').getAttribute('data-state');
const route=p=>el(p,'route').getAttribute('data-route');
const eqRoute=async(p,order)=>assert.equal((await route(p))||'',order.join(','));
async function writePedal(p,L,v){
  const node=pedal(p,L,v);
  const previous=await p.evaluate(()=>sweepQA.keys.length);
  await node.press('Enter');
  assert.equal(await node.getAttribute('aria-pressed'),'true','pedal selection '+L+v);
  assert.ok(await p.evaluate(n=>sweepQA.keys.length>n,previous),'not a native key event');
}
async function pitches(p,strings){
  return Promise.all(strings.map(async id=>{
    const current=await string(p,id).getAttribute('data-midi');
    return current==null||current===''?null:Number(current);
  }));
}
async function axes(p,result,expected){
  await p.waitForFunction(st=>document.querySelector('#hss-result')?.dataset.state===st,result);
  for(const [k,v] of Object.entries(expected))
    assert.equal(await el(p,'grade-'+k).getAttribute('data-pass'),String(v),'independent '+k+' axis');
}
async function geometry(p){
  const canvas=el(p,'canvas');
  const dims=await canvas.evaluate(async node=>{
    const {sweepStringTargets}=await import('/src/harp-string-sweep-scene.js');
    const bounds=node.getBoundingClientRect();
    return {w:node.clientWidth,h:node.clientHeight,rx:bounds.width,ry:bounds.height,left:node.clientLeft,top:node.clientTop,
      targets:sweepStringTargets(node.clientWidth,node.clientHeight)};
  });
  assert.ok(dims.w>=220&&dims.h>=145,'room Canvas does not have enough usable surface');
  assert.deepEqual([...new Set(dims.targets.map(t=>t.id))].sort(),Array.from(letters,L=>L+'4').sort());
  for(let i=0;i<7;i++){
    const a=dims.targets[i];
    assert.ok(a.width>=44&&a.height>=44,'small Canvas hitbox '+JSON.stringify(a));
    assert.ok(a.x-a.width/2>=-1&&a.x+a.width/2<=dims.w+1&&a.y-a.height/2>=-1&&a.y+a.height/2<=dims.h+1,
      'outside Canvas '+JSON.stringify(a));
    for(let j=i+1;j<7;j++){
      const b=dims.targets[j];
      assert.ok(Math.abs(a.x-b.x)>=(a.width+b.width)/2||Math.abs(a.y-b.y)>=(a.height+b.height)/2,
        'overlapping physical Canvas targets: '+a.id+'/'+b.id);
    }
  }
  return dims;
}
async function append(p,s,touch){
  if(touch){
    const canvas=el(p,'canvas');
    const {targets}=await geometry(p);
    const box=targets.find(row=>row.id===s);
    const before=await p.evaluate(()=>sweepQA.touches.length);
    await canvas.tap({position:{x:box.x,y:box.y}});
    assert.equal(await p.evaluate(n=>sweepQA.touches.slice(n).map(row=>row[0]).join(','),before),'hss-canvas',
      'expected trusted native touch on authored string '+s);
  }else{
    const before=await p.evaluate(()=>sweepQA.keys.length);
    const target=string(p,s);
    const atSeventh=((await route(p))||'').split(',').filter(Boolean).length===6;
    if(atSeventh)await target.evaluate(node=>node.scrollIntoView({block:'end'}));
    await target.press('Enter');
    assert.equal(await p.evaluate(n=>sweepQA.keys.slice(n).some(k=>k[0]==='Enter'),before),true,'string key untrusted '+s);
    const usable=await target.evaluate(node=>{
      const rect=node.getBoundingClientRect();
      const next=node.disabled?document.querySelector('#hss-check'):node;
      const box=next.getBoundingClientRect();
      const visible=box.top>=0&&box.bottom<=innerHeight&&box.left>=0&&box.right<=innerWidth;
      return [document.activeElement===next,rect.width,rect.height,getComputedStyle(next).outlineStyle,next.id,visible,
        Math.round(box.top),Math.round(box.bottom)];
    });
    assert.ok(usable[0]&&usable[1]>=44&&usable[2]>=44&&usable[3]!=='none'&&usable[5],
      'native hit size or visible focus on string '+s+': '+JSON.stringify(usable));
  }
}
async function author(p,seq,touch){
  let order=[];
  for(const s of seq){
    await append(p,s,touch);order=[...order,s];
    await eqRoute(p,order);
    assert.equal(await state(p),'unsubmitted','writing must not grade');
  }
}
async function bind(p,name,touch){
  const row=fields[name], order=row.route;
  await eqRoute(p,[]);
  assert.deepEqual(await pitches(p,order),Array(7).fill(null),'case must begin with explicit unset pedals');
  await press(p,'check');
  assert.equal(await state(p),'incomplete');
  for(let i=0;i<7;i++)await writePedal(p,letters[i],row.pedals[i]);
  assert.deepEqual(await pitches(p,order),row.midi,'physical string MIDI map disagrees with fixed literal tuning');
  await author(p,row.dedup,false);
  await press(p,'check');
  await axes(p,'retry',{pitch:true,coverage:false,order:false});
  await press(p,'clear');
  await eqRoute(p,[]);
  assert.deepEqual(await pitches(p,order),row.midi,'route clear must leave pedal card alone');
  await author(p,[...order].reverse(),false);
  await press(p,'check');
  await axes(p,'retry',{pitch:true,coverage:true,order:false});
  await press(p,'undo');
  await eqRoute(p,[...order].reverse().slice(0,-1));
  assert.equal(await state(p),'unsubmitted','undo must clear stale grade');
  await press(p,'clear');
  const before=touch?await el(p,'canvas').evaluate(node=>node.toDataURL()):null;
  await author(p,order,touch);
  if(touch)assert.notEqual(await el(p,'canvas').evaluate(node=>node.toDataURL()),before,'route edits did not change 3D scene pixels');
  const n=letters.indexOf(row.wrong);
  await writePedal(p,row.wrong,0);
  await eqRoute(p,order);
  assert.deepEqual(await pitches(p,order),row.wrongMidi);
  assert.deepEqual([...new Set(row.midi.map(x=>x%12))].sort((a,b)=>a-b),row.pc);
  await press(p,'check');
  await axes(p,'retry',{pitch:false,coverage:true,order:true});
  await writePedal(p,row.wrong,row.pedals[n]);
  await press(p,'check');
  await axes(p,'match',{pitch:true,coverage:true,order:true});
  assert.deepEqual(await p.evaluate(()=>[sweepQA.contexts,sweepQA.starts.length]),[0,0],
    'editing, Canvas touch, selecting cases and scoring must not start audio');
  await width(p);
  return {case:name,physical:order,midi:row.midi,pitchClasses:row.pc,dedupRejected:true,
    wrongOrderRejected:true,extraPitchRejected:true};
}
async function status(p,s,k){
  try{
    await p.waitForFunction(({s,k})=>{
      const a=document.querySelector('#hss-audio');
      return a?.dataset.state===s&&(!k||a?.dataset.kind===k);
    },{s,k});
  }catch(error){
    const diag=await p.evaluate(()=>({
      audio:document.querySelector('#hss-audio')?.outerHTML,
      hidden:document.hidden,starts:sweepQA.starts,stops:sweepQA.stops,ends:sweepQA.ends,
      states:sweepQA.audioStates,clock:sweepQA.clock(),
    }));
    throw Error('Audio status '+s+'/'+k+' did not settle: '+JSON.stringify(diag),{cause:error});
  }
}
async function play(p,button,kind,row,seq,interruption=null){
  const before=await state(p), count=await p.evaluate(()=>sweepQA.starts.length);
  await press(p,button);
  await p.waitForFunction(n=>sweepQA.starts.length===n+1,count);
  const event=await p.evaluate(()=>sweepQA.starts.at(-1));
  assert.ok(event.rate>=8000&&Math.abs(event.duration-row.ms/1000)<.001,JSON.stringify(event));
  const check=await p.evaluate(({id,conf,seq})=>{
    const b=sweepQA.buffers.get(id);
    if(!b)return null;
    const pcm=b.getChannelData(0),r=b.sampleRate, frame=ms=>Math.round(ms*r/1000);
    const ideal=new Float32Array(frame(conf.ms));
    for(const [i,midi] of seq){
      const startMs=conf.start+i*conf.step;
      const a=frame(startMs),size=frame(startMs+conf.width)-a;
      for(let j=0;j<size;j++){
        const t=j/r, phase=880*Math.PI*2**((midi-69)/12)*t;
        ideal[a+j]=.15*(.72*Math.sin(phase)+.2*Math.sin(phase*2)+.08*Math.sin(phase*3))*
          Math.min(1,j/Math.round(.004*r),(size-1-j)/Math.round(.016*r))*Math.exp(-13.5*t);
      }
    }
    let max=0;
    for(let i=0;i<pcm.length;i++)max=Math.max(max,Math.abs(pcm[i]-ideal[i]));
    return {channels:b.numberOfChannels,frames:pcm.length,expected:ideal.length,max};
  },{id:event.id,conf:row,seq});
  assert.ok(check?.channels===1&&check.frames===check.expected&&check.max<1.5e-7,
    'wrong live audio schedule/PCM for '+kind+' '+JSON.stringify(check));
  if(interruption){
    await status(p,'playing',kind);
    await p.waitForFunction(t=>sweepQA.clock()>=t+.03,event.when);
    if(interruption==='stop')await press(p,'stop');
    else await writePedal(p,row.wrong,0);
    await p.waitForFunction(i=>sweepQA.stops.some(e=>e.id===i),event.id);
    await p.waitForFunction(t=>sweepQA.clock()>=t+.10,event.when);
    assert.ok(['idle','stopped'].includes(await el(p,'audio').getAttribute('data-state')),'stopped preview became complete');
    if(interruption==='pedal')assert.equal(await state(p),'unsubmitted');
    else assert.equal(await state(p),before);
  }else{
    await status(p,'complete',kind);
    await p.waitForFunction(i=>sweepQA.ends.some(e=>e.id===i&&e.trusted),event.id);
    assert.equal(await state(p),before,'audition must not award or replace grade');
  }
  return {kind,sampleRate:event.rate,checkedFrames:check.frames,maxError:check.max,interruptedBy:interruption};
}
(async()=>{
  const {value,origin}=await server(); let browser;
  try{
    browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
    const errors=[],results=[];
    for(const touch of [true,false]){
      const {p,context}=await open(browser,origin,touch,errors);
      try{
        await string(p,'C4').waitFor();
        await width(p);
        if(touch){
          assert.ok(await el(p,'canvas').isVisible());
          for(const w of [320,390,511,560,720,850,851,940,1440]){
            await p.setViewportSize({width:w,height:735});
            const observed=await geometry(p);
            assert.ok(observed.w<=w,'Canvas cannot extend beyond viewport '+w);
          }
          await p.setViewportSize({width:320,height:735});
        }else{
          await el(p,'fallback').waitFor({state:'visible'});
          assert.equal(await el(p,'canvas').isVisible(),false);
          // Reach the custom-visible skip affordance with a trusted key.
          await p.keyboard.press('Tab');
          const hit=await p.evaluate(()=>({hash:document.activeElement?.getAttribute('href'),
            onScreen:document.activeElement?.getBoundingClientRect().top>=0}));
          assert.ok(hit.onScreen&&String(hit.hash).includes('#'),JSON.stringify(hit));
        }
        const guide=await bind(p,'guide',touch);
        await selectCase(p,'transfer');
        const transfer=await bind(p,'transfer',touch);
        await selectCase(p,'guide');
        await eqRoute(p,guide.physical);
        assert.deepEqual(await pitches(p,guide.physical),guide.midi,'case switch mutated independent guide draft');
        await selectCase(p,'transfer');
        await eqRoute(p,transfer.physical);
        const row=fields.transfer;
        const all=row.midi.map((m,i)=>[i,m]);
        const heard=[];
        if(touch){
          heard.push(await play(p,'reference','target',row,all));
          heard.push(await play(p,'dedup','dedup',row,[0,2,3,5].map(i=>[i,row.midi[i]])));
          heard.push(await play(p,'foil','wrong-pedal',row,row.wrongMidi.map((v,i)=>[i,v])));
          heard.push(await play(p,'order-foil','wrong-order',row,[...row.midi].reverse().map((v,i)=>[i,v])));
          heard.push(await play(p,'preview','draft',row,all,'stop'));
          heard.push(await play(p,'preview','draft',row,all,'pedal'));
        }else{
          const r=fields.guide;await selectCase(p,'guide');
          heard.push(await play(p,'reference','target',r,r.midi.map((m,i)=>[i,m])));
        }
        const e=await p.evaluate(()=>({touches:sweepQA.touches.length,starts:sweepQA.starts.length,
          stopped:sweepQA.stops.length,keys:sweepQA.keys.length}));
        assert.equal(e.touches,touch?14:0,'one real touch per physical string, per case');
        assert.ok(e.keys>24,'no actual keyboard path');
        assert.equal(e.starts,touch?6:1);assert.equal(e.stopped,touch?2:0);
        await press(p,'reset');
        await eqRoute(p,[]);
        assert.deepEqual(await pitches(p,Array.from(letters,L=>L+'4')),Array(7).fill(null));
        assert.equal(await state(p),'unsubmitted');
        await width(p);
        results.push({mode:touch?'canvas-touch':'native-keyboard',width:320,cases:[guide,transfer],heard,events:e});
      }finally{await context.close();}
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,results}));
  }finally{await browser?.close();await new Promise(ok=>value.close(ok));}
})().catch(e=>{console.error(e);process.exitCode=1;});
