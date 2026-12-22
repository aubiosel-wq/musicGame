const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {createServer}=require('node:http');
const {createReadStream}=require('node:fs');
const {stat}=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const source=path.resolve(__dirname,'..'),root=path.resolve(process.env.QA_STATIC_DIR||source),slug='lyric-prosody-stage';
const staticMode=root!==source||Boolean(process.env.QA_STATIC);
const port=Number(process.env.QA_PORT||4597),base='http://127.0.0.1:'+port, url=base+'/'+slug+'.html';
let server;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const $=(p,id)=>p.locator('#lp-'+id);
const b=(p,i)=>p.locator('[data-index="'+i+'"]');
const expected={a:[0,1,2,3,6,9,10],b:[0,1,2,4,5,7,10]};
const guide={a:[0,3,4,5,7,9,10],b:[0,1,2,3,5,7,10]};
async function launch(){
 if(!staticMode){
  server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
  return;
 }
 server=createServer(async(req,res)=>{
  const pathname=new URL(req.url,base).pathname;
  const allowed=pathname==='/'+slug+'.html'||pathname==='/styles.css'||pathname==='/assets/overtone.svg'||/^\/src\/(?:lyric-prosody-stage|english-diphthong-tail)(?:[-a-z]+)?\.(?:js|css)$/.test(pathname);
  if(!allowed)return void res.writeHead(404).end();
  const abs=path.join(root,pathname);
  try{if(!(await stat(abs)).isFile())throw Error();}catch{return void res.writeHead(404).end();}
  res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.css':'text/css','.svg':'image/svg+xml','.js':'text/javascript; charset=utf-8'})[path.extname(abs)]);
  createReadStream(abs).pipe(res);
 });
 server.listen(port,'127.0.0.1');await once(server,'listening');
}
async function ready(){
 for(let k=0;k<80;k++){try {if((await fetch(url)).ok)return;}catch{}await delay(50);}
 throw new Error('not served: '+url);
}
async function submit(p,shouldPass){
 await $(p,'check').tap();assert.equal(await $(p,'checks').getAttribute('data-passed'),String(shouldPass));
}
async function writeNative(p,list){
 for(const i of list.slice(1))await b(p,i).tap();
}
async function playback(p,kind,starts){
 const pitches=[62,65,67,69,70,69,67,65,69,65,62];
 const steps=[1,2,1,1,2,1,1,1,1,2,2], onset=[0],dt=30/111;
 for(const d of steps)onset.push(onset.at(-1)+d);
 await p.evaluate(()=>window.soundProbe.length=0);
 await $(p,kind).tap();
 await p.waitForFunction(n=>window.soundProbe.length===n,2*starts.length);
 const events=await p.evaluate(()=>window.soundProbe),begin=events[0].start;
 const compare=(got,want)=>assert.ok(Math.abs(got-want)<1e-6,got+' != '+want);
 for(const [k,i] of starts.entries()){
  const end=starts[k+1]??11;
  for(let h=1;h<=2;h++){
    const osc=events[k*2+h-1];
    compare(osc.start-begin,onset[i]*dt);compare(osc.stop-begin,onset[end]*dt);
    assert.equal(osc.changes.length,end-i);
    for(let n=i;n<end;n++){
     const e=osc.changes[n-i];
     compare(e.at-begin,onset[n]*dt);compare(e.hz,h*440*2**((pitches[n]-69)/12));
    }
  }
 }
 await p.keyboard.press('Escape');assert.match(await $(p,'audio').innerText(),/已停止/);
 return events.length;
}
(async()=>{let browser;
try{
 await launch();await ready();
 browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:320,height:711},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',x=>errors.push(String(x)));
 await page.addInitScript(()=>{
   const oscPrototype=OscillatorNode.prototype, originalStart=oscPrototype.start, originalStop=oscPrototype.stop;
   const property=Object.getOwnPropertyDescriptor(oscPrototype,'frequency');
   const set=AudioParam.prototype.setValueAtTime, tracked=new WeakMap(), byNode=new WeakMap();
   window.soundProbe=[];
   Object.defineProperty(oscPrototype,'frequency',{configurable:property.configurable,enumerable:property.enumerable,get(){
     const param=property.get.call(this);
     if(!tracked.has(param)){const changes=[];tracked.set(param,changes);byNode.set(this,{changes});}
     return param;
   }});
   AudioParam.prototype.setValueAtTime=function(hz,at){const changes=tracked.get(this);if(changes)changes.push({hz,at});return set.call(this,hz,at);};
   oscPrototype.start=function(t){const record=byNode.get(this)??{changes:[]};record.start=t;soundProbe.push(record);return originalStart.call(this,t);};
   oscPrototype.stop=function(t){if(typeof t==='number'){const record=byNode.get(this);if(record&&record.stop===undefined)record.stop=t;}return originalStop.call(this,t);};
 });
 if(!staticMode){
   await page.goto(base);
   await page.getByRole('button',{name:'Open navigation'}).tap();
   await page.locator('a[href="./'+slug+'.html"]').first().click();
   await page.waitForURL(url);
 }else{await page.goto(url);}
 const canvas=$(page,'canvas');await canvas.waitFor();
 assert.equal(await canvas.getAttribute('data-renderer'),'perspective');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const points=await page.evaluate(async()=>{
    const m=await import('/src/lyric-prosody-stage-scene.js'),r=document.getElementById('lp-canvas').getBoundingClientRect();
    return Array.from({length:11},(_,i)=>m.stationPoint(Math.round(r.width),Math.round(r.height),i));
 });
 for(let i=1;i<11;i++){
   const [x,y]=points[i];
   await canvas.tap({position:{x,y}});assert.equal(await b(page,i).getAttribute('data-start'),'true');
   if(!guide.a.includes(i))await canvas.tap({position:{x,y}});
 }
 await submit(page,true);
 await $(page,'edit-b').tap();await writeNative(page,guide.b);await submit(page,true);
 assert.match(await $(page,'receipt').innerText(),/都通过/);
 const stable=await canvas.evaluate(c=>c.toDataURL());await page.waitForTimeout(250);
 assert.equal(await canvas.evaluate(c=>c.toDataURL()),stable);
 await $(page,'tune').tap();await page.waitForFunction(()=>document.body.dataset.playing==='true'&&document.getElementById('lp-audio').textContent.includes('正在听'));
 await $(page,'check').scrollIntoViewIfNeeded();assert.equal(await $(page,'stop').evaluate(e=>getComputedStyle(e).position),'fixed');
 assert.equal(await $(page,'stop').evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e;}),true);
 await $(page,'stop').tap();assert.match(await $(page,'audio').innerText(),/已停止/);
 await $(page,'transfer').tap();assert.ok(await $(page,'example').isHidden());assert.ok(await $(page,'coach').isHidden());
 assert.equal(await page.locator('[data-start=true]').count(),1);assert.match(await $(page,'clock').innerText(),/111 BPM/);
 await writeNative(page,expected.a);await submit(page,true);
 await $(page,'edit-b').tap();await writeNative(page,expected.a);await submit(page,false);
 assert.match(await $(page,'checks').locator('[data-check=focus]').innerText(),/未满足/);
 await $(page,'clear').tap();await writeNative(page,expected.b);await submit(page,true);
 assert.match(await $(page,'receipt').innerText(),/都通过/);
 assert.equal(await playback(page,'tune',Array.from({length:11},(_,i)=>i)),22);
 assert.equal(await playback(page,'hear-a',expected.a),14);
 assert.equal(await playback(page,'hear-b',expected.b),14);
 await b(page,2).tap();assert.doesNotMatch(await $(page,'receipt').innerText(),/都通过/);
 const noCanvas=await browser.newPage({viewport:{width:320,height:720},reducedMotion:'reduce'});
 await noCanvas.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 await noCanvas.goto(url);assert.ok(await $(noCanvas,'fallback').isVisible());
 await noCanvas.keyboard.press('Tab');assert.equal(await noCanvas.evaluate(()=>document.activeElement.className),'lp-skip');
 await noCanvas.keyboard.press('Enter');assert.equal(await noCanvas.evaluate(()=>document.activeElement.id),'lp-workbench');
 for(const i of guide.a.slice(1)){await b(noCanvas,i).focus();await noCanvas.keyboard.press('Enter');}
 assert.equal(await b(noCanvas,10).evaluate(e=>getComputedStyle(e).outlineStyle),'solid');
 await $(noCanvas,'check').focus();await noCanvas.keyboard.press('Enter');assert.equal(await $(noCanvas,'checks').getAttribute('data-passed'),'true');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({engine:'chromium',version:browser.version(),serve:root===source?'source':'static',guidedTwoAlternates:true,projectedMobileStations:10,transferStartsBlank:true,transferWrongFocusRejected:true,
  microtimingAndPitchEvents:{raw:22,a:14,b:14},sameTuneDifferentSyllableEnvelope:true,activeMobileStop:true,reducedIdle:true,noCanvasKeyboard:true,errors}));
}finally{await browser?.close();if(server?.close)server.close();else server?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
