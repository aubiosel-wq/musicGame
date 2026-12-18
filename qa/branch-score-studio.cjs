'use strict';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
const {chromium,webkit}=require('playwright');
const root=resolve(__dirname,'..'),host='127.0.0.1',port=Number(process.env.QA_PORT||4911);
const base='http://'+host+':'+port,url=base+'/branch-score-studio.html';
const server=spawn('python3',['-m','http.server',String(port),'--bind',host],{cwd:resolve(process.env.QA_STATIC_DIR||root),stdio:'ignore'});
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let browser;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Branch studio page failed to serve');
  const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
  browser=await(engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}));
  const p=await browser.newPage({viewport:{width:1280,height:860}});
  const requests=[],bad=[];
  p.on('request',r=>requests.push(r.url()));
  p.on('pageerror',e=>bad.push(e.message));
  p.on('response',r=>{if(r.status()>=400)bad.push(r.url()+': '+r.status());});
  await p.addInitScript(()=>{
   window.bsProbe={starts:[],stops:[]};
   const set=AudioParam.prototype.setValueAtTime,a=OscillatorNode.prototype.start,b=OscillatorNode.prototype.stop;
   const freq=new WeakMap(),nodes=new WeakMap();
   AudioParam.prototype.setValueAtTime=function(value,when){freq.set(this,value);return set.call(this,value,when);};
   OscillatorNode.prototype.start=function(when){
    const f=freq.get(this.frequency),pitch=Math.round(69+12*Math.log2(f/440)),i=bsProbe.starts.length;
    nodes.set(this,i);bsProbe.starts.push({when,f,pitch,wave:this.type});
    return a.call(this,when);
   };
   OscillatorNode.prototype.stop=function(when){
    bsProbe.stops.push({i:nodes.get(this),when});
    return b.call(this,when);
   };
  });
  await p.goto(url);
  const canvas=p.locator('#bs-scene[data-renderer=perspective]');
  await canvas.waitFor({timeout:7000});
  assert.equal(await p.evaluate(()=>bsProbe.starts.length),0,'no autoplay');
  for(const width of [1280,760,390,320]){
   await p.setViewportSize({width,height:860});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   assert.ok(await p.evaluate(async()=>{
    const {gatePoints}=await import('./src/branch-score-studio-scene.js');
    const r=document.querySelector('#bs-scene').getBoundingClientRect();
    return gatePoints(r.width,r.height).every(p=>p.cx>10&&p.cy>10&&p.cx<r.width-10&&p.cy<r.height-10);
   }));
  }
  await p.setViewportSize({width:1280,height:860});
  for(const [q,v] of Object.entries({watch:'beat',alarm:'beat',release:'bar',priority:'latest',repeat:'once',cue:'bell'})){
    await p.locator('#bs-'+q).selectOption(v);
  }
  async function walk(id,viaCanvas=false){
    const from=await p.evaluate(()=>bsProbe.starts.length);
    if(viaCanvas){
     const pos=await p.evaluate(async id=>{
      const {gatePoints}=await import('./src/branch-score-studio-scene.js'),r=document.querySelector('#bs-scene').getBoundingClientRect();
      const {cx,cy}=gatePoints(r.width,r.height).find(x=>x.id===id);return {x:cx,y:cy};
     },id);
     await canvas.click({position:pos});
    }else await p.locator('[data-walk='+id+']').click();
    await p.waitForFunction(x=>document.querySelector('#bs-run').dataset.state==='complete'&&bsProbe.starts.length>x,from,{timeout:13000});
    const observed=await p.evaluate(from=>{
     const list=bsProbe.starts.slice(from),anchor=list[0].when;
     return list.map((n,i)=>{
      const end=bsProbe.stops.find(x=>x.i===from+i).when;
      return {tick:(n.when-anchor)/.0625,end:(end-anchor)/.0625,pitch:n.pitch,wave:n.wave,f:n.f};
     });
    },from);
    assert.ok(observed.every(n=>Math.abs(n.tick-Math.round(n.tick))<1e-6));
    return observed.map(n=>({...n,tick:Math.round(n.tick),end:Math.round(n.end*100)/100}));
  }
  const badA=await walk('a',true);
  assert.ok(badA.some(n=>n.tick===16&&n.pitch===55),'newest scout must actually win in the negative');
  assert.ok(!badA.some(n=>n.tick===16&&n.pitch===63));
  assert.ok(await p.locator('#bs-check').isDisabled());
  await walk('b');
  await p.locator('#bs-check').click();
  assert.equal(await p.locator('#bs-grade').getAttribute('data-state'),'retry');
  assert.match(await p.locator('#bs-grade').textContent(),/A \/ 分歧地点/);
  assert.doesNotMatch(await p.locator('#bs-grade').textContent(),/警戒优先|第.?16|MIDI/);
  const lever=await p.evaluate(async()=>{
   const {switchPoints}=await import('./src/branch-score-studio-scene.js'),r=document.querySelector('#bs-scene').getBoundingClientRect();
   const {cx,cy}=switchPoints(r.width,r.height).find(x=>x.id==='priority');return {x:cx,y:cy};
  });
  await canvas.click({position:lever});
  assert.equal(await p.locator('#bs-priority').inputValue(),'safety');
  await p.locator('#bs-cue').selectOption('reed'); // Real alternative, same material pitches.
  assert.ok(await p.locator('#bs-check').isDisabled());
  const a=await walk('a',true),b=await walk('b');
  assert.ok(a.some(n=>n.tick===16&&n.pitch===63));
  assert.ok(b.some(n=>n.tick===64&&n.pitch===57));
  assert.ok(b.some(n=>n.tick===96&&n.pitch===48));
  const voices=x=>x.filter(n=>n.pitch>=72).map(n=>[n.tick,n.pitch,n.end]);
  assert.deepEqual(voices(a),[[16,72,18],[18,75,20]]);
  assert.deepEqual(voices(b),[[24,72,26],[26,75,28],[56,72,58],[58,75,60]]);
  assert.ok(a.every(n=>n.tick<80&&n.end<=80));assert.ok(b.every(n=>n.tick<104&&n.end<=104));
  assert.ok(!b.some(n=>n.tick===8&&n.pitch>=72));
  for(const [trace,limit] of [[a,80],[b,104]]){
    assert.deepEqual(trace.filter(n=>n.pitch===36||n.pitch===43).map(n=>n.tick),Array.from({length:limit/8},(_,i)=>i*8));
    assert.ok(trace.filter(n=>n.pitch>=72).every(n=>n.wave==='triangle'));
    assert.ok(trace.every(n=>Math.abs(n.f-440*2**((n.pitch-69)/12))<1e-8));
  }
  await p.locator('#bs-check').click();assert.equal(await p.locator('#bs-grade').getAttribute('data-state'),'pass');
  await p.locator('[data-inspected=a]').click();assert.match(await p.locator('#bs-log').textContent(),/刻 16 · 冲突弃置/);
  await p.locator('[data-inspected=b]').click();const journal=await p.locator('#bs-log').textContent();
  assert.match(journal,/刻 6 · 未进入警戒，无解除声/);
  assert.match(journal,/刻 51 · 新遭遇使旧解除失效/);
  assert.match(journal,/刻 100 · 越出路线终点/);
  const isolated=await p.evaluate(async()=>{
   const {ROUTES,planRoute}=await import('./src/branch-score-studio-model.js');
   const {renderCueProof}=await import('./src/branch-score-studio-audio.js');
   const design={watch:'beat',alarm:'beat',release:'bar',priority:'safety',repeat:'once',cue:'bell'};
   const exact={a:[[16,18,72],[18,20,75]],b:[[24,26,72],[26,28,75],[56,58,72],[58,60,75]]};
   const out={};
   for(const id of ['a','b']){
    const trace=planRoute(ROUTES[id],design),cue=await renderCueProof(trace),x=cue.getChannelData(0);
    const ranges=exact[id].map(([s,t,pitch])=>[s*3000,t*3000,pitch]);let outside=0,peak=0;
    for(let i=0;i<x.length;i++)if(!ranges.some(([s,t])=>s<=i&&i<t)){
     if(x[i]!==0)outside++;
     peak=Math.max(peak,Math.abs(x[i]));
    }
    const notes=ranges.map(([s,t,pitch])=>{
     let energy=0;for(let i=s;i<t;i++)energy+=x[i]**2;
     function fingerprint(q){
      const w=2*Math.PI*440*2**((q-69)/12)/cue.sampleRate;
      let re=0,im=0;
      for(let i=s;i<t;i++){
       const k=i-s,y=x[i]*(.5-.5*Math.cos(2*Math.PI*k/(t-s-1)));
       re+=y*Math.cos(w*k);im+=y*Math.sin(w*k);
      }
      return Math.hypot(re,im);
     }
     return {pitch,energy,ratio:fingerprint(pitch)/Math.max(1e-6,fingerprint(pitch-1),fingerprint(pitch+1))};
    });
    out[id]={rate:cue.sampleRate,samples:x.length,outside,peak,notes};
   }
   return out;
  });
  for(const [id,q] of Object.entries(isolated)){
   assert.equal(q.rate,48000);assert.equal(q.samples,(id==='a'?80:104)*3000);
   assert.equal(q.outside,0,'actual rendered cue-bus signal beyond authorized half-open windows');assert.equal(q.peak,0);
   assert.ok(q.notes.every(n=>n.energy>1&&n.ratio>8));
  }
  if(process.env.QA_SCREENSHOT)await p.screenshot({path:process.env.QA_SCREENSHOT,fullPage:true});
  const before=await p.evaluate(()=>bsProbe.stops.length);
  await p.locator('[data-walk=b]').click();await p.waitForFunction(()=>document.querySelector('#bs-run').dataset.state==='playing');
  const normal=await p.evaluate(()=>bsProbe.stops.length);
  assert.ok(normal>before);
  await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  const after=await p.evaluate(()=>bsProbe.stops.length);
  assert.equal(after-normal,normal-before,'every planned source explicitly stopped after synthetic pagehide');
  assert.ok(await p.locator('#bs-check').isDisabled());
  const f=await browser.newPage({viewport:{width:320,height:860},hasTouch:true});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await f.goto(url);assert.ok(await f.locator('#bs-fallback').isVisible());
  const native=f.locator('[data-walk=a]');
  await native.focus();await f.keyboard.press('Enter');
  await f.waitForFunction(()=>document.querySelector('#bs-run').dataset.state==='playing');
  await f.locator('#bs-stop').tap();assert.equal(await f.locator('#bs-run').getAttribute('data-state'),'idle');
  assert.deepEqual(requests.filter(x=>!x.startsWith(base+'/')),[]);
  assert.deepEqual(requests.filter(x=>/\.(?:wav|mp3|flac|ogg)(?:$|\?)/i.test(x)),[]);
  assert.deepEqual(bad,[]);
  console.log(JSON.stringify({engine,version:browser.version(),viewportChecks:[1280,760,390,320],negativeLatestScout:true,excludesOldRelease:true,
   cues:{a:voices(a),b:voices(b)},isolatedCueProof:isolated,compiledWindowEnds:[80,104],syntheticPagehideActualSourcesStopped:after-normal,spatialPolicySwitch:true,canvasPointerAndNativeFallback:true,noMediaRequests:true,errors:bad}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
