'use strict';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
const {chromium,webkit}=require('playwright');
const media=require('../src/goldberg-return-media.json');
const root=resolve(__dirname,'..'),host='127.0.0.1',port=Number(process.env.QA_PORT||4871);
const base='http://'+host+':'+port,url=base+'/goldberg-return.html';
const server=process.env.QA_DEV_SERVER==='1'
 ? spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'})
 : spawn('python3',['-m','http.server',String(port),'--bind',host],{cwd:resolve(process.env.QA_STATIC_DIR||root),stdio:'ignore'});
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let browser;
 try{
  let ready=false;
  for(let i=0;i<50;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Goldberg page failed to serve');
  const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
  browser=await(engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}));
  const page=await browser.newPage({viewport:{width:1280,height:860}});
  const requests=[],bad=[];
  page.on('request',r=>requests.push(r.url()));
  page.on('pageerror',e=>bad.push(e.message));
  page.on('response',r=>{if(r.status()>=400)bad.push(r.url()+': '+r.status());if(r.url().endsWith('.flac')&&!/^audio\/flac(?:;|$)/i.test(r.headers()['content-type']||''))bad.push('FLAC MIME: '+r.headers()['content-type']);});
  await page.addInitScript(()=>{
   window.grProbe={takes:[],beats:[],stopped:0};
   const b=AudioBufferSourceNode.prototype.start,o=OscillatorNode.prototype.start,d=AudioBufferSourceNode.prototype.stop;
   AudioBufferSourceNode.prototype.start=function(...a){
    grProbe.takes.push({buffer:this.buffer,offset:a[1]});
    return b.apply(this,a);
   };
   AudioBufferSourceNode.prototype.stop=function(...a){grProbe.stopped++;return d.apply(this,a);};
   OscillatorNode.prototype.start=function(...a){grProbe.beats.push(a[0]);return o.apply(this,a);};
  });
  await page.goto(url);
  const canvas=page.locator('#gr-scene[data-renderer=perspective]');
  await canvas.waitFor({timeout:7000});
  for(const width of [1280,780,390,320]){
    await page.setViewportSize({width,height:860});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.ok(await page.evaluate(async()=>{
      const {markerPoints}=await import('./src/goldberg-return-scene.js');
      const {ROUNDS}=await import('./src/goldberg-return-model.js');
      const r=document.querySelector('#gr-scene').getBoundingClientRect();
      return Object.values(ROUNDS).flatMap(v=>markerPoints(r.width,r.height,v)).every(p=>p.x>5&&p.y>5&&p.x<r.width-5&&p.y<r.height-5);
    }),'projected points must remain inside canvas');
  }
  assert.equal(requests.filter(x=>x.endsWith('.flac')).length,0,'do not buffer without a user gesture');
  const setEnd=(i)=>page.locator('input[name=gr-pin][value="'+i+'"]').check();
  const mark=(id,i)=>page.locator('button[data-take='+id+'][data-mark="'+i+'"]').click();
  const state=(id)=>page.locator('#'+id).getAttribute('data-state');
  const guide=page.locator('#gr-guide'),cadence=page.locator('#gr-cadence');
  assert.ok(await cadence.isDisabled());
  await page.setViewportSize({width:1280,height:860});
  const point=await page.evaluate(async()=>{
    const {markerPoints}=await import('./src/goldberg-return-scene.js');
    const {ROUNDS}=await import('./src/goldberg-return-model.js');
    const r=document.querySelector('#gr-scene').getBoundingClientRect();
    const {x,y}=markerPoints(r.width,r.height,ROUNDS.guide).find(p=>p.take==='open'&&p.i===0);
    return {x,y};
  });
  await canvas.click({position:point});
  assert.equal(await page.locator('[data-take=open][data-mark="0"]').getAttribute('aria-pressed'),'true');
  const observations=[];
  async function listen(id,phase,seek=false){
    const idx=await page.evaluate(()=>grProbe.takes.length);
    await page.locator('button[data-'+(seek?'seek':'listen')+'='+id+']').click();
    await page.waitForFunction(n=>grProbe.takes.length===n+1,idx,{timeout:5000});
    const spec=media.clips[id+'-'+phase];
    const expectedPitch=phase==='guide'?[[79,55],[81,54]]:[[55],[43,67]];
    const obs=await page.evaluate(({idx,ref,expectedPitch})=>{
      const {buffer,offset}=grProbe.takes[idx];
      const x=buffer.getChannelData(0),rate=buffer.sampleRate;
      const energy=k=>{
       let s=0,n=Math.round(rate*.02);
       for(let j=0;j<n;j++){const q=x[k+j]||0;s+=q*q;}
       return s/n;
      };
      const peaks=ref.map(center=>{
       let best=-Infinity,at=0;
       for(let ms=center-70;ms<=center+70;ms+=5){
        const hi=Math.round(rate*ms/1000),lo=Math.round(rate*(ms-20)/1000);
        const v=energy(hi)-energy(lo);
        if(v>best){best=v;at=ms;}
       }
       return {at,power:best};
      });
      const fingerprint=(ms,midi)=>{
       const start=Math.round(rate*(ms+50)/1000),n=Math.round(rate*.22),w=2*Math.PI*440*2**((midi-69)/12)/rate;
       let re=0,im=0;
       for(let i=0;i<n;i++){
        const value=(x[start+i]||0)*(.5-.5*Math.cos(2*Math.PI*i/(n-1)));
        re+=value*Math.cos(w*i);im+=value*Math.sin(w*i);
       }
       return Math.hypot(re,im)/n;
      };
      const notes=expectedPitch.map((bank,i)=>bank.map(midi=>{
       const ms=ref[i],p=fingerprint(ms,midi),other=Math.max(fingerprint(ms,midi-1),fingerprint(ms,midi+1));
       return {midi,p,ratio:p/Math.max(other,1e-8)};
      }));
      return {duration:buffer.duration,rate,samples:buffer.length,channelCount:buffer.numberOfChannels,offset,peaks,notes};
    },{idx,ref:spec.transientsClipMs,expectedPitch});
    assert.equal(obs.channelCount,1);
    const expectedSamples=Math.round((spec.to-spec.from)/1000*obs.rate);
    assert.ok(Math.abs(obs.samples-expectedSamples)<=1,id+'-'+phase+' got '+obs.samples+' samples at '+obs.rate+', expected '+expectedSamples);
    for (const note of obs.notes.flat()){
      assert.ok(note.p>.000075&&note.ratio>1.65,id+'-'+phase+' missing pitch evidence: '+JSON.stringify(note));
    }
    for(const [i,p] of obs.peaks.entries()){
      assert.ok(p.power>.00008,id+'-'+phase+' missing musical transient '+i);
      assert.ok(Math.abs(p.at-spec.transientsClipMs[i])<=30,id+'-'+phase+' onset '+i+' expected '+spec.transientsClipMs[i]+'ms, got '+p.at+'ms');
    }
    const expected=seek?Math.max(0,(spec.anchors[0]-180-spec.from)/1000):0;
    assert.ok(Math.abs(obs.offset-expected)<.001,id+'-'+phase+' scheduled wrong clip offset '+obs.offset+' expected '+expected);
    await page.locator('#gr-stop').click();
    observations.push({clip:id+'-'+phase,seek,duration:obs.duration,rate:obs.rate,samples:obs.samples,observed:obs.peaks.map(x=>x.at),pitchIntervals:obs.notes.map(a=>a.map(n=>n.midi))});
  }
  await listen('open','guide',true);await listen('return','guide');
  await mark('return',0);await setEnd(1);await mark('open',3);await mark('return',4);
  await page.locator('#gr-check').click();assert.equal(await state('gr-result'),'retry');
  await mark('open',4);await page.locator('#gr-check').click();assert.equal(await state('gr-result'),'pass');
  await cadence.click();assert.ok(await guide.isEnabled());
  assert.match(await page.locator('#gr-location').textContent(),/第 32 小节/);
  await page.locator('#gr-check').click();assert.equal(await state('gr-result'),'retry');
  await listen('open','cadence');await listen('return','cadence');
  await setEnd(0);await mark('open',2);await mark('return',2);
  await setEnd(1);await mark('open',4);await mark('return',4);
  await page.locator('#gr-check').click();assert.equal(await state('gr-result'),'pass');
  assert.match(await page.locator('#gr-summary').textContent(),/4.38.*4.80.*2.42.*2.20/);
  await page.locator('#gr-choice').selectOption('global');await page.locator('#gr-verdict').click();assert.equal(await state('gr-verdict-result'),'retry');
  await page.locator('#gr-choice').selectOption('limited');await page.locator('#gr-verdict').click();assert.equal(await state('gr-verdict-result'),'pass');
  const numbers=[];
  for(const [control,length,duration] of [['on',16,8],['off',8,4]]){
    await page.locator('#gr-repeat-'+control).click();
    await page.evaluate(()=>grProbe.beats.length=0);
    await page.locator('#gr-repeat-play').click();
    await page.waitForFunction(n=>grProbe.beats.length===n,length);
    const differences=await page.evaluate(()=>grProbe.beats.slice(1).map((t,i)=>t-grProbe.beats[i]));
    assert.ok(differences.every(a=>Math.abs(a-.5)<.00001));
    assert.match(await page.locator('#gr-repeat-readout').textContent(),new RegExp(duration+'\\.00'));
    numbers.push({length,duration,beat:Math.min(...differences)});
    await page.locator('#gr-stop').click();
  }
  await page.locator('button[data-listen=open]').click();
  await page.waitForFunction(()=>document.querySelector('#gr-play').dataset.state==='playing');
  const prior=await page.evaluate(()=>grProbe.stopped);
  // Explicit lifecycle event simulation; not a BFCache or physical-device claim.
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  assert.ok(await page.evaluate(n=>grProbe.stopped>n,prior));
  assert.equal(await state('gr-play'),'stopped');
  const fallback=await browser.newPage({viewport:{width:320,height:850},hasTouch:true});
  await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await fallback.goto(url);
  assert.ok(await fallback.locator('#gr-no-canvas').isVisible());
  const native=fallback.locator('[data-take=open][data-mark="0"]');
  await native.focus();await fallback.keyboard.press('Enter');assert.equal(await native.getAttribute('aria-pressed'),'true');
  const touch=fallback.locator('[data-take=return][data-mark="0"]');await touch.tap();
  assert.equal(await touch.getAttribute('aria-pressed'),'true');
  assert.deepEqual(requests.filter(x=>!x.startsWith(base+'/')),[]);
  assert.equal(new Set(requests.filter(x=>x.endsWith('.flac'))).size,4);
  assert.deepEqual(bad,[]);
  if(process.env.QA_SCREENSHOT)await page.screenshot({path:process.env.QA_SCREENSHOT,fullPage:true});
  console.log(JSON.stringify({engine,version:browser.version(),viewportChecks:[1280,780,390,320],observations,guide:true,heldOutTrue:true,globalRejected:true,localAudioOnly:true,repeatControl:numbers,lifecycle:'synthetic pagehide: actual source stopped',canvasPointerAndKeyboardTouchFallback:true,errors:bad}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
