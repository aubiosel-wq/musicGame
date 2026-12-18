const assert=require('node:assert/strict'),path=require('node:path');
const {spawn}=require('node:child_process'),{createServer}=require('node:http'),{once}=require('node:events');
const {createReadStream}=require('node:fs'),{stat}=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),slug='jazz-comping-stand',port=Number(process.env.QA_PORT||4691);
const base='http://127.0.0.1:'+port,url=base+'/'+slug+'.html';
let host;
async function launch(){
 if(!process.env.QA_STATIC){host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});return;}
 host=createServer(async(req,res)=>{
  const p=new URL(req.url,base).pathname;
  if(![slug+'.html','assets/overtone.svg'].includes(p.slice(1))&&!p.startsWith('/src/'+slug+'-')&&p!=='/src/'+slug+'.css')return void res.writeHead(404).end();
  const abs=path.resolve(root,'.'+p);try{if(!abs.startsWith(root+'/')||!(await stat(abs)).isFile())throw Error();}catch{return void res.writeHead(404).end();}
  res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml'})[path.extname(abs)]);
  createReadStream(abs).pipe(res);
 });
 host.listen(port,'127.0.0.1');await once(host,'listening');
}
async function ready(){for(let i=0;i<67;i++){try{if((await fetch(url)).ok)return;}catch{}await new Promise(r=>setTimeout(r,55));}throw Error('not served');}
const $=(p,id)=>p.locator('#jc-'+id),rows=(...xs)=>xs.map(([at,len,...pitches])=>({at,len,pitches}));
const gA=rows([1,2,53,57,60],[9,2,53,59,62],[17,2,52,55,59],[21,2,55,61,64],[30,2,53,57,60]);
const gB=rows([2,2,57,60,65],[14,2,59,62,65],[16,1,55,59,64],[19,1,55,59,64],[23,1,55,61],[25,1,57,60,65]);
const hA=rows([1,1,53,57,62],[7,2,50,56,59],[9,2,52,55,60],[13,2,53,57,60],[19,2,52,54,60]);
const hB=rows([4,2,50,53,57],[6,1,56,59,62],[11,1,55,60,64],[17,1,57,60,65],[23,1,54,60,64]);
const brokenG=gA.map(x=>x.at===9?{...x,len:3}:x),brokenH=hA.map(x=>x.at===19?{...x,len:3}:x);
const close=(a,b,e=.00001)=>assert.ok(Math.abs(a-b)<=e,a+' != '+b);
const audioTap=()=>{
 const op=OscillatorNode.prototype,st=op.start,sp=op.stop;
 const ap=AudioParam.prototype,ar=ap.linearRampToValueAtTime;
 const connect=AudioNode.prototype.connect,env=new WeakMap(),ramps=new WeakMap(),data=new WeakMap();
 window.realNodes=[];
 AudioNode.prototype.connect=function(dst,...other){if(this instanceof OscillatorNode&&dst instanceof GainNode)env.set(this,dst.gain);return connect.call(this,dst,...other);};
 ap.linearRampToValueAtTime=function(value,at){const list=ramps.get(this)??[];list.push([value,at]);ramps.set(this,list);return ar.call(this,value,at);};
 op.start=function(on){const d={on,hz:this.frequency.value,ramps:ramps.get(env.get(this))};data.set(this,d);realNodes.push(d);return st.call(this,on);};
 op.stop=function(off){const d=data.get(this);if(d&&typeof off==='number'&&d.off===undefined)d.off=off;return sp.call(this,off);};
};
async function put(p,r){
 await $(p,'tick').selectOption(String(r.at));await $(p,'len').selectOption(String(r.len));
 for(const m of r.pitches){const b=p.locator('#jc-keys [data-midi="'+m+'"]');if(await b.getAttribute('aria-pressed')==='false')await b.tap();}
 await $(p,'write').tap();
}
async function grade(p,value){await $(p,'check').tap();assert.equal(await $(p,'result').getAttribute('data-pass'),String(value));}
async function fill(p,rs){await $(p,'reset').tap();for(const r of rs)await put(p,r);}
async function listen(p,type,id,draft,mode=type){
 const expected=await p.evaluate(async({id,draft,mode})=>{
  const {CASES,scorePlan,freq}=await import('/src/jazz-comping-stand-model.js');
  const c=CASES[id],plan=scorePlan(c,draft,mode);
  return plan.events.flatMap(e=>[0,1].map(part=>({at:e.at*plan.step,end:e.end*plan.step,
    hz:freq(e.midi)*(part?({tick:2.73,kick:1.6})[e.voice]??2:1)})));
 },{id,draft,mode});
 await p.evaluate(()=>realNodes.length=0);await $(p,type).tap();
 await p.waitForFunction(n=>realNodes.length>=n,expected.length);
 const actual=await p.evaluate(()=>realNodes),start=actual[0].on-expected[0].at;
 assert.equal(actual.length,expected.length);
 for(const [i,a] of actual.entries()){
  const b=expected[i];
  close(a.on-start,b.at);close(a.off-start,b.end);close(a.hz,b.hz,.001);
  close(a.ramps.at(-1)[0],0);close(a.ramps.at(-1)[1],a.off);assert.ok(a.ramps.at(-2)[1]<a.off);
 }
 assert.equal(await $(p,'stop').isVisible(),true);
 await $(p,'stop').tap();assert.match(await $(p,'audio').innerText(),/已停止/);
 return actual.length;
}
async function audibility(page){
 return page.evaluate(async({gA,gB,hA,hB,brokenG,brokenH})=>{
  const {CASES,scorePlan}=await import('/src/jazz-comping-stand-model.js');
  const {scheduleTake}=await import('/src/jazz-comping-stand-audio.js');
  const rate=48000;
  async function render(c,draft,mode){
   const plan=scorePlan(c,draft,mode),ctx=new OfflineAudioContext(1,Math.ceil((plan.duration+.03)*rate),rate);
   const bus=ctx.createGain();bus.gain.value=.75;bus.connect(ctx.destination);scheduleTake(ctx,bus,plan,0);
   return (await ctx.startRendering()).getChannelData(0);
  }
  function metrics(A,B,start,end){
   let sum=0,peak=0,n=0;
   for(let j=Math.ceil(start*rate);j<Math.ceil(end*rate);j++){
    const d=Math.abs(A[j]-(B?.[j]??0));sum+=d*d;peak=Math.max(peak,d);n++;
   }
   return {rms:Math.sqrt(sum/n),peak};
  }
  const result={};
  for(const [id,a,b,bad] of [['guide',gA,gB,brokenG],['transfer',hA,hB,brokenH]]){
   const c=CASES[id];
   const [fixed,validA,validB,fault,stemA,stemB]=await Promise.all([
    render(c,[],'no-piano'),render(c,a,'mix'),render(c,b,'mix'),render(c,bad,'mix'),render(c,a,'piano'),render(c,b,'piano')]);
   result[id]={difference:metrics(validA,validB,0,c.end*c.step),windows:c.space.map(([a,b])=>{
    const at=a*c.step,end=b*c.step;
    return {solo:metrics(fixed,null,at,end),aLeak:metrics(validA,fixed,at,end),bLeak:metrics(validB,fixed,at,end),
     stemA:metrics(stemA,null,at,end),stemB:metrics(stemB,null,at,end),fault:metrics(fault,fixed,at,end)};
   })};
  }
  return result;
 },{gA,gB,hA,hB,brokenG,brokenH});
}
(async()=>{
 let browser;
 try{
  await launch();await ready();browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:320,height:720},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.addInitScript(audioTap);await p.goto(url);
  assert.equal(await $(p,'canvas').getAttribute('data-renderer'),'jazz-perspective');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await grade(p,false);
  const cv=$(p,'canvas');
  await cv.scrollIntoViewIfNeeded();
  const touch=await p.evaluate(async()=>{
   const node=document.getElementById('jc-canvas'),{projectedControls}=await import('/src/jazz-comping-stand-scene.js');
   return projectedControls(node.clientWidth,node.clientHeight,8);
  });
  const tap=([x,y])=>cv.tap({position:{x,y}});
  await tap(touch.slotCenters[1]);
  for(const m of [53,57,60])await tap(touch.keyCenters[m-49]);
  assert.match(await $(p,'editor').innerText(),/F3、A3、C4/);
  await $(p,'len').selectOption('2');await $(p,'write').tap();
  assert.match(await p.locator('#jc-list [data-at="1"]').innerText(),/F3、A3、C4/);
  for(const r of gA.slice(1))await put(p,r);
  await grade(p,true);await $(p,'save').tap();await fill(p,gB);
  await grade(p,true);await $(p,'compare').tap();assert.equal(await $(p,'result').getAttribute('data-compare'),'true');
  const played={};
  played.guideNoPiano=await listen(p,'no-piano','guide',[]);played.guideA=await listen(p,'a','guide',gA,'mix');played.guideB=await listen(p,'mix','guide',gB);
  await fill(p,brokenG);await grade(p,false);assert.match(await $(p,'feedback').innerText(),/压到独奏专用格 11–14/);
  await $(p,'transfer').tap();assert.ok(await $(p,'example').isHidden());assert.ok(await $(p,'coach').isHidden());assert.ok(await $(p,'a').isDisabled());
  assert.match(await $(p,'meter').innerText(),/3\/4 · 128/);
  await fill(p,hA);await grade(p,true);await $(p,'save').tap();await fill(p,hB);await grade(p,true);
  await $(p,'compare').tap();assert.equal(await $(p,'result').getAttribute('data-compare'),'true');
  played.heldA=await listen(p,'a','transfer',hA,'mix');played.heldB=await listen(p,'mix','transfer',hB);
  played.heldPiano=await listen(p,'piano','transfer',hB);
  await fill(p,brokenH);await grade(p,false);assert.match(await $(p,'feedback').innerText(),/压到独奏专用格 21–23/);
  const waves=await audibility(p);
  for(const c of Object.values(waves)){
   assert.ok(c.difference.rms>.009,c.difference.rms);
   for(const k of c.windows){
    assert.ok(k.solo.rms>.018);
    for(const key of ['aLeak','bLeak','stemA','stemB'])assert.ok(k[key].peak<.00001,JSON.stringify(k));
   }
   assert.ok(c.windows.some(k=>k.fault.rms>.01));
  }
  const fallback=await browser.newPage({viewport:{width:320,height:680},reducedMotion:'reduce'});
  fallback.on('pageerror',e=>errors.push(String(e)));
  await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
  await fallback.goto(url);assert.ok(await $(fallback,'fallback').isVisible());assert.ok(await $(fallback,'canvas').isHidden());
  await fallback.keyboard.press('Tab');assert.equal(await fallback.evaluate(()=>document.activeElement.className),'jc-skip');
  await fallback.keyboard.press('Enter');assert.equal(await fallback.evaluate(()=>document.activeElement.id),'jc-edit');
  await $(fallback,'tick').focus();await fallback.keyboard.press('Home');await fallback.keyboard.press('ArrowDown');await fallback.keyboard.press('Enter');
  assert.match(await $(fallback,'selection').innerText(),/起音格 1/);
  for(const m of [53,60]){await fallback.locator('#jc-keys [data-midi="'+m+'"]').focus();await fallback.keyboard.press('Space');}
  await $(fallback,'write').focus();await fallback.keyboard.press('Enter');
  assert.match(await fallback.locator('#jc-list [data-at="1"]').innerText(),/F3、C4/);
  await $(fallback,'mix').focus();await fallback.keyboard.press('Enter');
  assert.match(await $(fallback,'audio').innerText(),/声音不可用.*不是试听/);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({played,projectedTouch320:true,keyboardNoCanvasNoAudio:true,
   fourPassingDraftsAndTwoCrossingTailFailures:true,
   protectedPCM:waves,errors}));
 }finally{await browser?.close();if(host?.close)host.close();else host?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
