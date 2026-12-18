const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');

(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4693),url='http://127.0.0.1:'+port+'/spotting-room.html';
  const m=await import(pathToFileURL(resolve(root,'src/spotting-room-model.js')));
  const {sceneTimeline}=await import(pathToFileURL(resolve(root,'src/spotting-room-scene.js')));
  const server=process.env.SR_STATIC
    ?spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root})
    :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(server.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:1440,height:950},hasTouch:true,reducedMotion:'reduce',acceptDownloads:true});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.srAudio=[];window.srLive=null;
      const o=OscillatorNode.prototype.start,t=OscillatorNode.prototype.stop;
      OscillatorNode.prototype.start=function(when,...args){
        this.__srRow={when,hz:this.frequency.value,wave:this.type};window.srAudio.push(this.__srRow);window.srLive=this.context;
        return o.call(this,when,...args);
      };
      OscillatorNode.prototype.stop=function(when){if(this.__srRow&&Number.isFinite(when))this.__srRow.end=when;return t.call(this,when);};
    });
    await p.goto(url);
    const canvas=p.locator('canvas[data-renderer=perspective]'),rules=p.locator('#sr-result');
    await canvas.waitFor();
    const {guide,transfer}=m.ROOMS;
    const g0=m.guidedVersion(guide,'wide'),g1=m.guidedVersion(guide,'tight');
    const t0=[{start:0,end:9,hit:3,fade:2,palette:'dusk'},{start:21,end:36,hit:28,fade:2,palette:'glass'}];
    const t1=[{start:0,end:6,hit:3,fade:1,palette:'lift'},{start:24,end:33,hit:28,fade:1,palette:'weave'}];
    const pass={spot:true,silence:true,boundary:true,arrange:true};
    async function set(page,draft){for(const [i,c] of draft.entries()){
      await page.locator('button[data-cue="'+i+'"]').press('Enter');
      for(const f of ['start','end','hit','fade','palette'])await page.locator('#sr-'+f).selectOption(String(c[f]));
    }}
    async function expect(expected){
      await p.locator('#sr-form [type=submit]').click();
      assert.equal(await rules.getAttribute('data-pass'),String(Object.values(expected).every(Boolean)));
      for(const [id,ok] of Object.entries(expected))
        assert.equal(await rules.locator('[data-rule='+id+']').getAttribute('data-pass'),String(ok));
    }
    async function spot(room,track,tick){
      const b=await canvas.boundingBox(),l=sceneTimeline(Math.round(b.width),Math.round(b.height));
      await canvas.tap({position:{x:l.x+l.span*tick/room.ticks,y:l.tracks[track].y+l.tracks[track].h/2}});
      assert.equal(await p.locator('#sr-hit').inputValue(),String(tick));
      assert.equal(await p.locator('button[data-cue="'+track+'"]').getAttribute('aria-pressed'),'true');
    }
    async function sound(room,draft,showClock=false){
      const model=m.renderPlan(room,draft);
      await p.evaluate(()=>window.srAudio.length=0);
      await p.locator('#sr-mix').click();
      await p.waitForFunction(()=>document.getElementById('sr-mix').getAttribute('aria-pressed')==='true');
      const rows=await p.evaluate(()=>window.srAudio.slice());
      const zero=rows[0].when-model.events[0].at;
      assert.equal(rows.length,model.events.length);
      for(const [i,e] of model.events.entries()){
        const row=rows[i];
        assert.ok(Math.abs(row.when-zero-e.at)<1e-8);
        assert.ok(Math.abs(row.end-row.when-e.duration)<1e-8);
        assert.ok(Math.abs(row.hz-440*2**((e.midi-69)/12))<.0004);
        assert.equal(row.wave,e.wave);
      }
      let liveDelta=null;
      if(showClock){
        await p.waitForFunction(()=>document.querySelector('canvas').dataset.shot==='1');
        liveDelta=await p.evaluate(({zero,at})=>window.srLive.currentTime-zero-at,{zero,at:m.seconds(room,room.events[0].tick)});
        assert.ok(liveDelta>=-.04&&liveDelta<.29,'picture follows audio clock, observed '+liveDelta);
      }
      await p.locator('#sr-stop').click();
      return {count:rows.length,liveDelta};
    }
    async function exportAndRead(room){
      const pending=p.waitForEvent('download');
      await p.locator('#sr-export').click();
      const d=await pending;
      assert.equal(d.suggestedFilename(),'overtone-score-'+room.id+'.wav');
      const stream=await d.createReadStream(),parts=[];
      for await(const data of stream)parts.push(data);
      const wav=Buffer.concat(parts),frames=wav.readUInt32LE(40)/4;
      assert.equal(wav.subarray(0,4).toString(),'RIFF');assert.equal(wav.readUInt16LE(20),1);
      assert.equal(wav.readUInt16LE(22),2);assert.equal(wav.readUInt32LE(24),32000);assert.equal(wav.readUInt16LE(34),16);
      assert.equal(frames,Math.ceil(m.seconds(room,room.ticks)*32000));
      assert.equal(wav.length,44+frames*4);
      const start=Math.ceil(m.seconds(room,room.dialogue.start)*32000),end=Math.floor(m.seconds(room,room.dialogue.end)*32000);
      let silentSamples=0,soundingSamples=0,max=0,stereo=false;
      for(let i=0;i<frames;i++){
        const a=wav.readInt16LE(44+i*4),b=wav.readInt16LE(46+i*4);
        if(i>=start&&i<end){assert.equal(a,0);assert.equal(b,0);silentSamples++;}
        else if(a!==0||b!==0)soundingSamples++;
        if(a!==b)stereo=true;
        max=Math.max(max,Math.abs(a),Math.abs(b));
      }
      assert.ok(stereo&&max>1000&&max<32767&&soundingSamples>10000&&silentSamples>45000);
      assert.equal(await d.failure(),null);
      return {wav,report:{frames,silentSamples,soundingSamples,length:wav.length,hash:createHash('sha256').update(wav).digest('hex')}};
    }
    const compareWav=(a,b)=>{
      assert.deepEqual(a.subarray(0,44),b.subarray(0,44));
      assert.equal(a.length,b.length);
      let modified=0,peak=0,square=0;
      for(let at=44;at<a.length;at+=2){
        const delta=Math.abs(a.readInt16LE(at)-b.readInt16LE(at));
        if(delta)modified++;
        peak=Math.max(delta,peak);
        square+=delta*delta;
      }
      return {modified,peak,rms:Math.sqrt(square/((a.length-44)/2))};
    };
    await expect({spot:false,silence:false,boundary:false,arrange:false});
    await p.setViewportSize({width:390,height:970});
    await set(p,g0.map(c=>({...c,hit:c.hit+1})));
    await spot(guide,0,4);await spot(guide,1,26);await expect(pass);
    const liveA=await sound(guide,g0,true);
    await set(p,g1);await expect(pass);const liveB=await sound(guide,g1);
    if(process.env.SR_SCREENSHOTS)await p.screenshot({path:'/tmp/spotting-room-mobile.png',fullPage:true});
    await p.locator('#sr-transfer').press('Enter');
    assert.match(await p.locator('#sr-clock').textContent(),/3\/4/);
    assert.equal(await p.locator('#sr-demos').isVisible(),false);
    assert.match(await p.locator('#sr-script-items').textContent(),/航标翻面/);
    const invalid=t0.map((c,i)=>i===0?{...c,end:12}:c);
    await set(p,invalid);await expect({...pass,silence:false});
    await set(p,t0.map((c,i)=>i===1?{...c,start:22,fade:0}:c));await expect({...pass,boundary:false});
    await set(p,t0);await expect(pass);
    const liveC=await sound(transfer,t0),wavA=await exportAndRead(transfer);
    const repeatA=compareWav(wavA.wav,(await exportAndRead(transfer)).wav);
    await set(p,t1);await expect(pass);
    const liveD=await sound(transfer,t1),wavB=await exportAndRead(transfer);
    const repeatB=compareWav(wavB.wav,(await exportAndRead(transfer)).wav);
    const different=compareWav(wavA.wav,wavB.wav);
    // Offline Web Audio may round a few 16-bit samples differently. Repeats
    // must still be acoustically equivalent, not just have the right header.
    for(const r of [repeatA,repeatB])assert.ok(r.peak<=2&&r.rms<.05,'repeat PCM '+JSON.stringify(r));
    assert.ok(different.modified>10000&&different.rms>100,'authored contrast PCM '+JSON.stringify(different));
    assert.equal(wavA.report.silentSamples,wavB.report.silentSamples);
    await p.setViewportSize({width:1440,height:950});
    const phase=p.locator('#sr-playhead');
    await phase.focus();
    await p.keyboard.press('End');
    await p.waitForFunction(()=>document.querySelector('canvas').dataset.shot==='4');
    if(process.env.SR_SCREENSHOTS)await p.screenshot({path:'/tmp/spotting-room-desktop.png',fullPage:true});
    const fallback=await browser.newPage({viewport:{width:320,height:820},reducedMotion:'reduce'});
    fallback.on('pageerror',e=>errors.push(e.message));
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
    await fallback.goto(url);await fallback.locator('#sr-fallback').waitFor();
    assert.equal(await fallback.locator('#sr-canvas').isVisible(),false);
    assert.equal(await fallback.evaluate(()=>document.documentElement.scrollWidth),320);
    await fallback.locator('#sr-transfer').press('Enter');await set(fallback,t0);await fallback.locator('#sr-form [type=submit]').press('Enter');
    assert.equal(await fallback.locator('#sr-result').getAttribute('data-pass'),'true');
    await fallback.locator('#sr-mix').press('Enter');
    assert.match(await fallback.locator('#sr-player-status').textContent(),/声音不可用/);
    await fallback.locator('#sr-picture').press('Enter');
    assert.equal(await fallback.locator('#sr-picture').getAttribute('aria-pressed'),'true');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({probe:'spottingRoomLinearMusicDelivery',result:'PASS',exactAudioStarts:[liveA,liveB,liveC,liveD].map(x=>x.count),webAudioRelativePictureFollowingMs:Math.round(liveA.liveDelta*1000),accepted:[2,2],wav:[wavA.report,wavB.report],pcm:{repeatA,repeatB,different},controls:['390 projected cue spotting','1440 keyboard scrub','320 no Canvas/no Audio solution and silent picture'],pageErrors:errors.length}));
  } finally {await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
