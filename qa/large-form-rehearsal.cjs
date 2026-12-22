'use strict';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
const {chromium,webkit}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4940),host='127.0.0.1',base='http://'+host+':'+port;
const url=base+'/large-form-rehearsal.html',wait=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn('python3',['-m','http.server',String(port),'--bind',host],{cwd:resolve(process.env.QA_STATIC_DIR||root),stdio:'ignore'});
(async()=>{
 let browser;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'room not served');
  const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
  browser=await(engine==='webkit'?webkit.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined}):chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}));
  const p=await browser.newPage({viewport:{width:1280,height:860}});
  const bad=[],urls=[];
  p.on('pageerror',e=>bad.push(e.message));
  p.on('response',r=>{if(r.status()>=400)bad.push(r.status()+' '+r.url());});
  p.on('request',r=>urls.push(r.url()));
  await p.addInitScript(()=>{
   window.lfProbe={starts:[],stops:[]};
   const q=AudioParam.prototype.setValueAtTime,s=OscillatorNode.prototype.start,t=OscillatorNode.prototype.stop;
   const f=new WeakMap(),ids=new WeakMap();
   AudioParam.prototype.setValueAtTime=function(v,a){f.set(this,v);return q.call(this,v,a);};
   OscillatorNode.prototype.start=function(a){
    const frequency=f.get(this.frequency),i=lfProbe.starts.length;
    ids.set(this,i);lfProbe.starts.push({a,pitch:Math.round(69+12*Math.log2(frequency/440)),wave:this.type});return s.call(this,a);
   };
   OscillatorNode.prototype.stop=function(z){lfProbe.stops.push({i:ids.get(this),z});return t.call(this,z);};
  });
  await p.goto(url);
  const scene=p.locator('#lf-scene[data-renderer=perspective]');await scene.waitFor({timeout:7000});
  for(const width of [1280,760,390,320]){
   await p.setViewportSize({width,height:860});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   assert.ok(await p.evaluate(async()=>{
    const {panelPoints}=await import('./src/large-form-rehearsal-scene.js');
    const r=document.querySelector('#lf-scene').getBoundingClientRect();
    return panelPoints(r.width,r.height).every(t=>t.cx>5&&t.cx<r.width-5&&t.cy>5&&t.cy<r.height-5);
   }));
  }
  await p.setViewportSize({width:1280,height:860});
  assert.equal(await p.evaluate(()=>lfProbe.starts.length),0);
  assert.ok(await p.locator('[data-case=transfer]').isDisabled());
  const pos=await p.evaluate(async()=>{
    const {panelPoints}=await import('./src/large-form-rehearsal-scene.js');
    const r=document.querySelector('#lf-scene').getBoundingClientRect();
    const {cx,cy}=panelPoints(r.width,r.height).find(q=>q.v==='b'&&q.block===0);return {x:cx,y:cy};
  });
  await scene.click({position:pos});
  assert.equal(await p.locator('#lf-version').inputValue(),'b');
  await p.locator('#lf-density').selectOption('pulse');
  await p.locator('#lf-block').selectOption('2');
  await p.locator('#lf-carrier').selectOption('reed');
  const observed=[];
  async function listen(locator,tempo,label,finish,hide=false){
   const from=await p.evaluate(()=>lfProbe.starts.length);
   await p.locator(locator).click();
   await p.waitForFunction(n=>lfProbe.starts.length>n&&document.querySelector('#lf-audio').dataset.state==='playing',from,{timeout:7000});
   const requests=await p.evaluate(({from,tempo})=>{
    const rows=lfProbe.starts.slice(from),base=rows[0].a,resize=x=>Math.round((x-base)*tempo/30*1e5)/1e5;
    return rows.map((x,i)=>({t:resize(x.a),z:resize(lfProbe.stops.find(q=>q.i===from+i).z),pitch:x.pitch,wave:x.wave}));
   },{from,tempo});
   const before=await p.evaluate(()=>lfProbe.stops.length);
   if(finish)await p.waitForFunction(()=>document.querySelector('#lf-audio').dataset.state==='complete',null,{timeout:34000});
   else if(hide)await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
   else await p.locator('#lf-stop').click();
   if(!finish)assert.equal(await p.evaluate(()=>lfProbe.stops.length)-before,requests.length,'real sources must be stopped');
   observed.push({label,events:requests.length,end:Math.max(...requests.map(x=>x.z)),finished:finish});
   return requests;
  }
  function expectWhole(trace,tonic,returnAt,start){
   assert.ok(trace.length>80);
   assert.equal(Math.max(...trace.map(x=>x.z)),128);
   assert.ok(trace.some(e=>e.t===0&&e.pitch===start));
   assert.ok(trace.some(e=>e.t===returnAt&&e.pitch===start));
   assert.ok(trace.some(e=>e.t===120&&e.pitch===tonic&&e.z===128));
   assert.ok(trace.every(e=>e.z<=128&&e.t>=0));
  }
  function local(trace,b,expectedLead){
   assert.ok(trace.every(n=>(n.t>=0&&n.z<=8)||(n.t>=10&&n.z<=18)),'A→B has an exact half-open gap');
   assert.ok(trace.some(n=>n.t===0&&n.pitch===expectedLead));
   assert.ok(trace.some(n=>n.t===10&&n.pitch===expectedLead));
   assert.ok(trace.length>6);
  }
  const a=await listen('[data-whole=a]',144,'guide A whole scheduled then stopped',false,true);
  expectWhole(a,60,64,60);
  const b=await listen('[data-whole=b]',144,'guide B whole actual natural end',true);
  expectWhole(b,60,64,60);
  assert.equal(a.find(n=>n.t===64&&n.pitch===60).wave,'triangle');
  assert.equal(b.find(n=>n.t===64&&n.pitch===60).wave,'square');
  assert.ok(b.length>a.length);
  await p.locator('#lf-check').click();assert.equal(await p.locator('#lf-result').getAttribute('data-state'),'retry');
  assert.ok(await p.locator('#lf-answer-0').isDisabled());
  const interrupted=await listen('[data-pair="0"]',144,'guard against half-play receipt',false);
  local(interrupted,144,71);assert.ok(await p.locator('#lf-answer-0').isDisabled());
  const p0=await listen('[data-pair="0"]',144,'guide m4',true);
  local(p0,144,71);
  assert.equal(new Set(p0.filter(n=>n.pitch===59&&n.t<8).map(n=>n.t)).size,1);
  assert.equal(new Set(p0.filter(n=>n.pitch===59&&n.t>=10).map(n=>n.t)).size,4);
  const p1=await listen('[data-pair="1"]',144,'guide m9',true);local(p1,144,60);
  await p.locator('#lf-answer-0').selectOption('denser-b');await p.locator('#lf-answer-1').selectOption('support-only');
  await p.locator('#lf-check').click();assert.equal(await p.locator('#lf-result').getAttribute('data-state'),'retry');
  await p.locator('#lf-answer-1').selectOption('carrier-only');
  await p.locator('#lf-check').click();assert.equal(await p.locator('#lf-result').getAttribute('data-state'),'pass');
  await p.locator('[data-case=transfer]').click();
  assert.match(await p.locator('#lf-stage-title').textContent(),/岛脊/);
  assert.ok(await p.locator('#lf-answer-1').isDisabled());
  await p.locator('#lf-version').selectOption('a');await p.locator('#lf-block').selectOption('1');await p.locator('#lf-density').selectOption('pulse');
  await p.locator('#lf-version').selectOption('b');await p.locator('#lf-block').selectOption('3');await p.locator('#lf-support').selectOption('grain');
  const h=await listen('[data-whole=b]',150,'transfer B whole scheduled then stopped',false);
  expectWhole(h,62,96,69);
  const tr0=await listen('[data-pair="0"]',150,'transfer m7',true);local(tr0,150,74);
  const tr1=await listen('[data-pair="1"]',150,'transfer m13',true);local(tr1,150,69);
  assert.equal(tr1.find(n=>n.t===0&&n.pitch===69).wave,tr1.find(n=>n.t===10&&n.pitch===69).wave);
  assert.notEqual(tr1.find(n=>n.t===0&&n.pitch===53).wave,tr1.find(n=>n.t===10&&n.pitch===53).wave);
  await p.locator('#lf-answer-0').selectOption('denser-a');await p.locator('#lf-answer-1').selectOption('support-only');
  await p.locator('#lf-check').click();assert.equal(await p.locator('#lf-result').getAttribute('data-state'),'pass');
  const renderProof=await p.evaluate(async()=>{
   const {BRIEFS,freshDraft,whole,excerpts}=await import('./src/large-form-rehearsal-model.js');
   const {renderReference}=await import('./src/large-form-rehearsal-audio.js');
   const out={};
   for(const b of Object.values(BRIEFS)){
    const draft=freshDraft();
    if(b.id==='guide'){draft.b[0].density='pulse';draft.b[2].carrier='reed';}
    else{draft.a[1].density='pulse';draft.b[3].support='grain';}
    const af=await renderReference(b,whole(b,draft,'a')),bf=await renderReference(b,whole(b,draft,'b'));
    const tick=30/b.tempo;
    const energy=(buffer,from,to)=>{
     const pcm=buffer.getChannelData(0),rate=buffer.sampleRate;let en=0;
     for(let x=Math.round(from*tick*rate);x<Math.round(to*tick*rate);x++)en+=pcm[x]**2;
     return en;
    };
    const clips=[];
    for(const i of [0,1]){
      const obj=await renderReference(b,excerpts(b,draft,i));
      clips.push({guard:energy(obj,8,10),a:energy(obj,0,8),b:energy(obj,10,18),samples:obj.length});
    }
    out[b.id]={tick,wholeSamples:[af.length,bf.length],finalEnergy:[energy(af,120,128),energy(bf,120,128)],clips};
   }
   return out;
  });
  for(const [id,x] of Object.entries(renderProof)){
   const actual=id==='guide'?1_280_000:1_228_800;
   assert.deepEqual(x.wholeSamples,[actual,actual]);
   assert.ok(x.finalEnergy.every(n=>n>10));
   for(const q of x.clips){assert.equal(q.guard,0);assert.ok(q.a>1&&q.b>1);}
  }
  if(process.env.QA_SCREENSHOT)await p.screenshot({path:process.env.QA_SCREENSHOT,fullPage:true});
  await p.locator('#lf-octave').selectOption('12');assert.ok(await p.locator('#lf-answer-1').isDisabled());
  const fallback=await browser.newPage({viewport:{width:320,height:860},hasTouch:true});
  await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await fallback.goto(url);assert.ok(await fallback.locator('#lf-fallback').isVisible());
  await fallback.locator('[data-whole=a]').focus();await fallback.keyboard.press('Enter');
  await fallback.waitForFunction(()=>document.querySelector('#lf-audio').dataset.state==='playing');
  await fallback.locator('#lf-stop').tap();assert.equal(await fallback.locator('#lf-audio').getAttribute('data-state'),'idle');
  assert.deepEqual(urls.filter(x=>!x.startsWith(base+'/')),[]);
  assert.deepEqual(urls.filter(x=>/\.(?:wav|mp3|flac|ogg)(?:$|\?)/i.test(x)),[]);assert.deepEqual(bad,[]);
  console.log(JSON.stringify({engine,version:browser.version(),observed,renderProof,viewportChecks:[1280,760,390,320],
   refusedBadListening:true,noOldReceiptAfterEdits:true,actualSourceStopOnSyntheticPagehide:true,spatialSelectionAndNativeFallback:true,errors:bad}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
