// Chromium acceptance. QA_STATIC=1 before navigation wiring.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
(async()=>{
 const root=resolve(__dirname,'..'),M=await import(root+'/src/ensemble-residency-model.js'),R=await import(root+'/src/ensemble-residency-scene.js');
 const port=Number(process.env.QA_PORT||4386),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
 const server=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let browser;
 try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert.ok(ready);
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:390,height:920},hasTouch:true,reducedMotion:'reduce'}),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(()=>{
   const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop,ramp=AudioParam.prototype.linearRampToValueAtTime;
   OscillatorNode.prototype.start=function(t=0){
    this.e={t,f:this.frequency.value,type:this.type};(window.enAudio||=[]).push(this.e);return start.call(this,t);
   };
   OscillatorNode.prototype.stop=function(t=0){if(this.e&&this.e.end==null)this.e.end=t;return stop.call(this,t);};
   AudioParam.prototype.linearRampToValueAtTime=function(v,t){
    (window.enGains||=[]).push(v);return ramp.call(this,v,t);
   };
  });
  await p.goto(origin+'/');
  if(direct)await p.goto(origin+'/ensemble-residency.html');
  else{await p.getByRole('button',{name:'Open navigation'}).tap();await p.locator('a[href="./ensemble-residency.html"]').click();await p.waitForURL('**/ensemble-residency.html');}
  const q=id=>p.locator('#en-'+id),canvas=q('canvas'),room=i=>p.locator('[data-room="'+i+'"]'),cue=a=>p.locator('[data-cue="'+a+'"]');
  const plan=M.initial();
  async function hit(pt){
   await canvas.scrollIntoViewIfNeeded();const r=await canvas.boundingBox(),[x,y]=R.project(r.width,r.height,pt);
   await p.touchscreen.tap(r.x+x,r.y+y);
  }
  async function aud(id,section){
   const want=M.performance(plan,section);
   const flat=want.events.flatMap(n=>[[n,n.hz,n.gain,n.type],...(n.mix?[[n,n.hz*2,n.gain*n.mix,'sine']]:[])]);
   await p.evaluate(()=>{window.enAudio=[];window.enGains=[];});
   await q(id).tap();await p.waitForFunction(n=>window.enAudio.length===n&&window.enAudio.every(e=>e.end>0),flat.length);
   const got=await p.evaluate(()=>({notes:window.enAudio,gains:window.enGains}));
   const t0=got.notes[0].t-flat[0][0].time;
   assert.equal(got.gains.length,flat.length);
   for(const [i,[n,f,g,type]] of flat.entries()){
    const a=got.notes[i];assert.ok(Math.abs(a.t-t0-n.time)<1e-6);assert.ok(Math.abs(a.end-a.t-n.length)<1e-6);
    assert.ok(Math.abs(a.f-f)<.003);assert.equal(a.type,type);assert.ok(Math.abs(got.gains[i]-g)<1e-8);
   }
   await q('stop').tap();return got;
  }
  assert.ok(await room(1).isDisabled());assert.ok(await room(2).isDisabled());
  await hit(R.cuePoint(0));assert.equal(await cue(0).getAttribute('aria-pressed'),'true');
  await q('check').tap();assert.match(await q('result').textContent(),/再核对/);
  await hit(R.cuePoint(3));assert.equal(await cue(1.5).getAttribute('aria-pressed'),'true');plan[0].cue=1.5;
  await aud('play',0);await q('check').tap();assert.match(await q('result').textContent(),/本段排练通过/);
  await hit(R.portalPoint(1));assert.match(await q('title').textContent(),/合排/);
  await q('entry').selectOption('0');await q('level').selectOption('76');
  await hit(R.chairPoint(1,'lead'));assert.equal(await q('lead').inputValue(),'oboe');
  await hit(R.chairPoint(0,'bed'));assert.equal(await q('bed').inputValue(),'flute');
  await hit(R.cuePoint(2));assert.equal(await cue(1).getAttribute('aria-pressed'),'true');
  Object.assign(plan[1],{cue:1,lead:'oboe',bed:'flute',inAt:0,weight:76});
  async function railPixel(beat){
   const rect=await canvas.boundingBox(),at=R.project(rect.width,rect.height,R.backingPoint(beat));
   return canvas.evaluate((c,p)=>{
    const rect=c.getBoundingClientRect(),x=Math.round(p[0]*c.width/rect.width),y=Math.round(p[1]*c.height/rect.height);
    const rgba=c.getContext('2d').getImageData(x-3,y-3,7,7).data;
    let mint=0;for(let i=0;i<rgba.length;i+=4)if(rgba[i]>155&&rgba[i+1]>220&&rgba[i+1]-rgba[i]>22&&rgba[i+2]<210)mint++;
    return mint;
   },at);
  }
  const activeMint=await railPixel(0);assert.ok(activeMint>1);
  await aud('play',1);await q('check').tap();assert.match(await q('proof').textContent(),/待核：衬托须在指定窗口/);
  await hit(R.entryPoint(2,5));assert.equal(await q('entry').inputValue(),'4');
  await hit(R.levelPoint(1));assert.equal(await q('level').inputValue(),'38');
  Object.assign(plan[1],{inAt:4,weight:38});
  const crossMint=await railPixel(0);assert.ok(crossMint<activeMint);
  const bedScore=q('score').locator('details').nth(2);
  assert.match(await bedScore.locator('summary').textContent(),/播放 6\/8/);
  await bedScore.locator('summary').tap();
  const printed=bedScore.locator('.en-score-text li');
  assert.equal(await printed.count(),8);
  assert.equal(await bedScore.locator('.en-score-text [data-attack-status="skipped"]').count(),2);
  assert.match(await printed.first().textContent(),/第 5 小节.*入场前跳过/);
  assert.equal(await bedScore.locator('.en-score-text [data-attack-status="sounding"]').count(),6);
  await aud('play',1);await q('check').tap();assert.match(await q('result').textContent(),/通过/);
  await q('next').tap();assert.match(await q('title').textContent(),/返场/);assert.match(await q('stage-tag').textContent(),/9–12/);
  await cue(0).focus();await p.keyboard.press('ArrowRight');await p.keyboard.press('Enter');assert.equal(await cue(.5).getAttribute('aria-pressed'),'true');
  await q('lead').selectOption('oboe');await q('bed').selectOption('flute');await q('entry').selectOption('5');await q('level').selectOption('50');
  await q('check').tap();assert.match(await q('proof').textContent(),/待核：选择与上一段不同/);
  await q('lead').selectOption('viola');Object.assign(plan[2],{cue:.5,lead:'viola',bed:'flute',inAt:5,weight:50});
  await q('check').tap();assert.match(await q('result').textContent(),/三厅排练完成/);
  await aud('all','all');await p.reload();
  assert.match(await q('title').textContent(),/返场/);assert.match(await q('timeline').textContent(),/返场厅.*已核对/);
  // Explicitly drive the retained-document event path, without claiming that this browser used BFCache.
  await p.evaluate(()=>{
   const key='overtone-ensemble-residency-v1',s=JSON.parse(sessionStorage.getItem(key));
   s.value[1].weight=50;s.valid[1]=false;s.valid[2]=false;s.room=2;
   sessionStorage.setItem(key,JSON.stringify(s));
   window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
  });
  assert.match(await q('title').textContent(),/合排/);assert.ok(await room(2).isDisabled());
  assert.equal(await q('level').inputValue(),'50');assert.equal(await q('lead').inputValue(),'oboe');
  assert.match(await q('audio').textContent(),/恢复此标签页最新/);
  await p.goto(origin+'/');await p.goBack();await p.waitForURL('**/ensemble-residency.html');
  assert.match(await q('title').textContent(),/合排/);assert.ok(await room(2).isDisabled());
  assert.deepEqual(errors,[]);
  const fb=await browser.newPage({viewport:{width:320,height:820},hasTouch:true,reducedMotion:'reduce'});
  await fb.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;localStorage.setItem('overtone-academy-v1','{"muted":true}');});
  await fb.goto(origin+'/ensemble-residency.html');assert.ok(await fb.locator('#en-fallback').isVisible());
  assert.equal(await fb.evaluate(()=>document.documentElement.scrollWidth),320);
  await fb.locator('[data-cue="1.5"]').focus();await fb.keyboard.press('Enter');
  await fb.locator('#en-check').tap();assert.match(await fb.locator('#en-result').textContent(),/通过/);
  await fb.locator('#en-play').tap();assert.match(await fb.locator('#en-audio').textContent(),/已静音/);
  await fb.locator('#en-mute').uncheck();
  const fq=id=>fb.locator('#en-'+id);
  const start=async()=>{await fq('all').tap();await fq('dock-stop').waitFor({state:'visible'});assert.equal(await fq('stop').isDisabled(),false);};
  await start();
  await fq('timeline').scrollIntoViewIfNeeded();
  const dock=await fq('dock-stop').evaluate(b=>{
   const a=b.getBoundingClientRect(),r=document.querySelector('#en-stop').getBoundingClientRect();
   return {hit:b.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)),bottom:a.bottom,view:innerHeight,stageStop:r.bottom};
  });
  assert.ok(dock.hit&&dock.bottom<=dock.view&&dock.stageStop<0);
  await fq('dock-stop').tap();assert.ok(await fq('stop').isDisabled());
  assert.match(await fq('audio').textContent(),/已停止/);
  if(await fq('dock-stop').isVisible()){
   assert.equal(await fq('dock-stop').getAttribute('aria-disabled'),'true');
   await fb.locator('[data-cue="1.5"]').focus();await fq('dock').waitFor({state:'hidden'});
  }
  await start();
  await fb.evaluate(()=>{
   const t=document.createElement('textarea');t.id='qa-writing';document.body.append(t);t.focus();
  });
  await fb.keyboard.press('Escape');assert.equal(await fq('stop').isDisabled(),false);
  await fb.evaluate(()=>{
   document.getElementById('qa-writing').remove();
   const d=document.createElement('dialog');d.id='qa-modal';const b=document.createElement('button');
   b.textContent='Dialog control';d.append(b);document.body.append(d);d.showModal();b.focus();
  });
  await fb.keyboard.press('Escape');assert.equal(await fq('stop').isDisabled(),false);
  await fb.evaluate(()=>document.getElementById('qa-modal').remove());
  await fb.locator('[data-cue="1.5"]').focus();await fb.keyboard.press('Escape');
  assert.equal(await fq('stop').isDisabled(),true);assert.match(await fq('audio').textContent(),/已停止/);
  console.log('Residency QA passed: projected roles/rails, accessible whole score with effective counts, exact oscillator schedule, rejected wrong and stale choices, Back/retained hook, 320px no Canvas, touch Stop and scoped Escape.');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
