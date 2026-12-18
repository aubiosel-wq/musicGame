const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
  const root=resolve(__dirname,'..');
  const M=await import(pathToFileURL(resolve(root,'src/tie-engraving-model.js')));
  const S=await import(pathToFileURL(resolve(root,'src/tie-engraving-scene.js')));
  const port=Number(process.env.QA_PORT||4354),url='http://127.0.0.1:'+port+'/tie-engraving.html',host=process.env.TE_STATIC?
    spawn('python3',['-u','-m','http.server','--bind','127.0.0.1',String(port)],{cwd:root}):
    spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;const errors=[];
  try{
    await once(host.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:390,height:860},hasTouch:true,reducedMotion:'reduce'});
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.tieAudio=[];
      const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
      OscillatorNode.prototype.start=function(at){const stamp={at,hz:this.frequency.value};this.tieProbe=stamp;tieAudio.push(stamp);return start.call(this,at);};
      OscillatorNode.prototype.stop=function(at){if(this.tieProbe&&Number.isFinite(at))this.tieProbe.end=at;return stop.call(this,at);};
    });
    await p.goto(url);const b=id=>p.locator('#te-'+id),canvas=p.locator('#te-canvas[data-te-renderer=perspective]');await canvas.waitFor();
    const [guide,transfer]=M.CASES;
    async function pick(at,c){
      await canvas.scrollIntoViewIfNeeded();const box=await canvas.boundingBox();
      const hit=S.tieTargets(Math.round(box.width),Math.round(box.height),c).find(t=>t.at===at);
      await p.touchscreen.tap(box.x+hit.px,box.y+hit.py);
      assert.equal(await b('slot').inputValue(),String(at));
    }
    async function place(at,length,tie,c){
      await pick(at,c);await b('length').selectOption(String(length));await b('tie').setChecked(tie);await b('write').tap();
    }
    async function sound(button,count,c,lengths){
      await p.evaluate(()=>tieAudio=[]);await b(button).tap();
      await p.waitForFunction(n=>tieAudio.length===n&&tieAudio.every(x=>Number.isFinite(x.end)),count);
      const notes=await p.evaluate(()=>tieAudio);
      notes.forEach((x,i)=>{assert.ok(Math.abs(x.hz-M.hz(c.pitch))<.001);assert.ok(Math.abs(x.end-x.at-lengths[i]*c.step)<1e-6);});
      await b('stop').tap();return notes;
    }
    await sound('reference',1,guide,[3]);
    await place(3,3,true,guide);
    await place(4,1,false,guide);
    assert.match(await b('result').textContent(),/盖住另一音/);
    assert.equal(await b('score').locator('[data-slot]').count(),1);
    assert.equal(await b('score').locator('[data-tie]').count(),0);
    await sound('play',1,guide,[3]);await b('submit').tap();
    assert.match(await b('result').textContent(),/音长 正确.*拍组写法 未达要求/);
    await place(3,1,false,guide);await place(4,2,false,guide);await sound('play',2,guide,[1,2]);await b('submit').tap();
    assert.match(await b('result').textContent(),/拍组写法 正确.*没有连成/);
    await place(3,1,true,guide);await sound('play',1,guide,[3]);await b('submit').tap();
    assert.equal(await b('result').getAttribute('data-state'),'pass');
    await b('transfer').tap();assert.equal(await b('score').locator('[data-slot]').count(),0);
    await place(5,1,true,transfer);await place(6,3,false,transfer);
    assert.equal(await b('score').locator('[data-tie="true"]').count(),1);
    await sound('play',1,transfer,[4]);await b('submit').tap();
    assert.equal(await b('result').getAttribute('data-state'),'pass');
    for(const width of [320,390,1440]){
      await p.setViewportSize({width,height:850});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    }
    const native=await browser.newPage({viewport:{width:320,height:820},hasTouch:true});
    native.on('pageerror',e=>errors.push(e.message));
    await native.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await native.goto(url);await native.locator('#te-fallback').waitFor();
    await native.locator('#te-slot').focus();await native.keyboard.press('End');await native.keyboard.press('Enter');
    assert.equal(await native.locator('#te-slot').inputValue(),'15');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({trueDurationMatchesWrongEngraving:true,splitWithoutTieReattacks:true,heldOutCrossBarOneAttack:true,overlappingDraftPrevented:true,
      actualProjectionTouch:true,authenticNotationElements:true,widths:[320,390,1440],keyboardWithoutCanvas:true,errors}));
  }finally{await browser?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
