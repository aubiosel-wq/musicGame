const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4692),url='http://127.0.0.1:'+port+'/phrase-gallery.html';
  const m=await import(pathToFileURL(resolve(root,'src/phrase-gallery-model.js')));
  const {galleryTargets}=await import(pathToFileURL(resolve(root,'src/phrase-gallery-scene.js')));
  const server=process.env.PG_STATIC
    ?spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root})
    :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(server.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:1440,height:950},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.pgAudio=[];
      const params=new WeakMap(),vols=new WeakMap();
      const r=AudioParam.prototype.exponentialRampToValueAtTime,c=AudioContext.prototype.createGain,x=OscillatorNode.prototype.connect,s=OscillatorNode.prototype.start,t=OscillatorNode.prototype.stop;
      AudioContext.prototype.createGain=function(){const v=c.call(this),grad=[];params.set(v.gain,grad);vols.set(v,grad);return v;};
      AudioParam.prototype.exponentialRampToValueAtTime=function(value,sec){params.get(this)?.push([value,sec]);return r.call(this,value,sec);};
      OscillatorNode.prototype.connect=function(to,...rest){this.__pgVolumes=vols.get(to);return x.call(this,to,...rest);};
      OscillatorNode.prototype.start=function(when,...rest){this.__pgRow={when,hz:this.frequency.value,wave:this.type,volume:this.__pgVolumes};window.pgAudio.push(this.__pgRow);return s.call(this,when,...rest);};
      OscillatorNode.prototype.stop=function(when){if(this.__pgRow&&Number.isFinite(when))this.__pgRow.end=when;return t.call(this,when);};
    });
    await p.goto(url);
    const canvas=p.locator('canvas[data-renderer=perspective]'),result=p.locator('#pg-result');
    await canvas.waitFor();
    const {guide,transfer}=m.PIECES;
    const held=(i)=>transfer.phrases.map((q,j)=>({entry:j===1?i:0,release:i?-1:0,peak:q.peaks[i],level:i?2:1}));
    const native=(page,i)=>page.locator('#pg-phrases [data-phrase="'+i+'"]');
    const submit=(page)=>page.locator('#pg-form [type=submit]').click();
    async function readScore(expected){await submit(p);assert.equal(await result.getAttribute('data-pass'),String(Object.values(expected).every(Boolean)));
      for(const [k,v] of Object.entries(expected))assert.equal(await result.locator('[data-rule="'+k+'"]').getAttribute('data-pass'),String(v));}
    async function set(page,draft){for(const [i,d] of draft.entries()){
      await native(page,i).press('Enter');
      for(const f of ['entry','release','peak','level'])await page.locator('#pg-'+f).selectOption(String(d[f]));
    }}
    async function tap(mode,id,r,selected){
      const box=await canvas.boundingBox(),ph=r.phrases[selected],t=galleryTargets(Math.round(box.width),Math.round(box.height),ph.last-ph.first+1).find(b=>b.mode===mode&&b.id===id);
      assert.ok(t.w>=44&&t.h>=44);
      const before=await canvas.screenshot();
      await canvas.tap({position:{x:t.x+t.w/2,y:t.y+t.h/2}});
      if(mode==='phrase')await p.waitForFunction(v=>document.querySelector('canvas').dataset.phrase===String(v),id);
      else assert.equal(await p.locator('#pg-peak').inputValue(),String(ph.first+id));
      assert.ok(!before.equals(await canvas.screenshot()));
    }
    async function audition(mode,r,draft,stem='combined'){
      await p.evaluate(()=>window.pgAudio.length=0);
      await p.locator('[data-play='+mode+']').click();
      await p.waitForFunction(m=>document.querySelector('[data-play='+m+']').getAttribute('aria-pressed')==='true',mode);
      assert.equal(await p.locator('#pg-progress').isVisible(),false);
      const model=m.plan(r,draft,stem),got=await p.evaluate(()=>window.pgAudio.slice());
      const sounds={line:[['triangle',1,.63],['sine',2,.20],['sine',3,.095],['sine',5,.035]],sustain:[['sine',1,.82],['triangle',2,.12]],low:[['triangle',1,.84]],reply:[['sine',1,.79],['sine',2,.12]]};
      const base=got[0].when-model.events[0].at;
      let j=0;const trace=[];
      for(const e of model.events){
        for(const [i,[wave,part,level]] of sounds[e.part].entries()){
          const row=got[j++];
          assert.ok(Math.abs(row.hz-440*2**((e.midi-69)/12)*part)<.0003);
          assert.equal(row.wave,wave);
          assert.ok(Math.abs(row.when-base-e.at)<1e-8);
          assert.ok(Math.abs((row.end-row.when)-e.dur-.01)<1e-8);
          assert.ok(Math.abs(row.volume[0][0]-e.level*level)<1e-8);
          assert.ok(Math.abs(row.volume.at(-1)[1]-row.end+.01)<1e-8);
          if(i===0)trace.push([e.id,+((row.when-base).toFixed(6)),+(row.end-row.when-.01).toFixed(6),+row.volume[0][0].toFixed(6)]);
        }
      }
      assert.equal(j,got.length);
      await p.locator('#pg-stop').click();
      return {starts:got.length,trace};
    }
    const ok={entry:true,release:true,shape:true,reply:true};
    await readScore({...ok,shape:false});
    await p.setViewportSize({width:390,height:1000});
    await tap('phrase',1,guide,0);await tap('note',3,guide,1);
    await set(p,m.example(guide,'clear'));await readScore(ok);
    const guideDraft=await audition('draft',guide,m.example(guide,'clear'));
    const guideA=await audition('clear',guide,m.example(guide,'clear'));
    const guideB=await audition('flow',guide,m.example(guide,'flow'));
    assert.deepEqual(guideA,guideDraft);assert.notDeepEqual(guideA.trace,guideB.trace);
    const support=t=>t.trace.filter(r=>!r[0].startsWith('v'));
    assert.deepEqual(support(guideA),support(guideB));
    const only=await audition('ensemble',guide,m.initials(guide),'ensemble');
    assert.deepEqual(support(guideA),only.trace);
    if(process.env.PG_SCREENSHOTS)await p.screenshot({path:'/tmp/phrase-gallery-mobile.png',fullPage:true});
    await p.locator('#pg-transfer').click();
    assert.match(await p.locator('#pg-meter').textContent(),/F 大调 · 3\/4/);
    assert.equal(await p.locator('#pg-demos').isVisible(),false);assert.equal(await p.locator('#pg-peak').inputValue(),'-1');
    const wrong=held(0);wrong[0].release=1;wrong[2].entry=-1;
    await set(p,wrong);await readScore({entry:false,release:false,shape:true,reply:false});
    await set(p,held(0));await readScore(ok);const tA=await audition('draft',transfer,held(0));
    await set(p,held(1));await readScore(ok);const tB=await audition('draft',transfer,held(1));
    assert.deepEqual(support(tA),support(tB));assert.notDeepEqual(tA.trace,tB.trace);
    assert.deepEqual([guideA.starts,guideB.starts,only.starts,tA.starts,tB.starts],[96,96,24,84,84]);
    await p.setViewportSize({width:1440,height:950});
    if(process.env.PG_SCREENSHOTS)await p.screenshot({path:'/tmp/phrase-gallery-desktop.png',fullPage:true});
    const fallback=await browser.newPage({viewport:{width:320,height:800},reducedMotion:'reduce'});
    fallback.on('pageerror',e=>errors.push(e.message));
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
    await fallback.goto(url);await fallback.locator('#pg-fallback').waitFor();
    assert.equal(await fallback.locator('#pg-canvas').isVisible(),false);
    assert.equal(await fallback.evaluate(()=>document.documentElement.scrollWidth),320);
    await fallback.locator('#pg-transfer').press('Enter');await set(fallback,held(0));
    await fallback.locator('#pg-form [type=submit]').press('Enter');
    assert.equal(await fallback.locator('#pg-result').getAttribute('data-pass'),'true');
    await fallback.locator('[data-play=draft]').press('Enter');
    assert.match(await fallback.locator('#pg-audio-status').textContent(),/试听不可用/);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({probe:'phraseGalleryScoreReleaseAndEnsemble',result:'PASS',scores:['C-major 4/4: 18 lead notes','F-major 3/4: 15 lead notes'],accepted:[2,2],rejected:['early entrance','late release','masked ensemble reply','flat dynamic arc'],unchangedBackings:[24,24],webAudioStarts:[guideA.starts,guideB.starts,only.starts,tA.starts,tB.starts],controls:['390 projected touch','1440 desktop','320 keyboard no Canvas/Audio'],pageErrors:errors.length}));
  } finally {await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
