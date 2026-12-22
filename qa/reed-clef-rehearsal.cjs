const assert=require('node:assert/strict'),path=require('node:path');
const {spawn}=require('node:child_process'),{createServer}=require('node:http'),{once}=require('node:events');
const {createReadStream}=require('node:fs'),{stat}=require('node:fs/promises');
const {chromium}=require('playwright');
const source=path.resolve(__dirname,'..'),root=path.resolve(process.env.QA_STATIC_DIR||source),slug='reed-clef-rehearsal',port=Number(process.env.QA_PORT||4707);
const base='http://127.0.0.1:'+port,url=base+'/'+slug+'.html';
let host;
async function launch(){
 if(root===source&&!process.env.QA_STATIC){host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});return;}
 host=createServer(async(req,res)=>{
  const p=new URL(req.url,base).pathname;
  if(![slug+'.html','assets/overtone.svg'].includes(p.slice(1))&&!/^\/src\/(?:reed-clef-rehearsal|reed-horn-handoff)(?:[-a-z]+)?\.(?:js|css)$/.test(p))return void res.writeHead(404).end();
  const abs=path.resolve(root,'.'+p);try{if(!abs.startsWith(root+'/')||!(await stat(abs)).isFile())throw Error();}catch{return void res.writeHead(404).end();}
  res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml'})[path.extname(abs)]);
  createReadStream(abs).pipe(res);
 });
 host.listen(port,'127.0.0.1');await once(host,'listening');
}
async function ready(){for(let i=0;i<73;i++){try{if((await fetch(url)).ok)return;}catch{}await new Promise(r=>setTimeout(r,52));}throw Error('not served');}
const $=(p,id)=>p.locator('#rc-'+id);
const close=(a,b,tol=.00001)=>assert.ok(Math.abs(a-b)<=tol,a+' != '+b);
const inject=()=>{
 const op=OscillatorNode.prototype,start=op.start,stop=op.stop,ap=AudioParam.prototype;
 const linear=ap.linearRampToValueAtTime,value=ap.setValueAtTime,connect=AudioNode.prototype.connect,records=new WeakMap(),where=new WeakMap(),params=new WeakMap();
 window.oscs=[];
 for(const [name,fn] of [['setValueAtTime',value],['linearRampToValueAtTime',linear]])ap[name]=function(amp,at){
  const list=params.get(this)??[];list.push([amp,at]);params.set(this,list);return fn.call(this,amp,at);
 };
 AudioNode.prototype.connect=function(dst,...xs){if(this instanceof OscillatorNode&&dst instanceof GainNode)where.set(this,dst.gain);return connect.call(this,dst,...xs);};
 op.start=function(on){const d={on,hz:this.frequency.value,gain:params.get(where.get(this))};records.set(this,d);oscs.push(d);return start.call(this,on);};
 op.stop=function(off){const d=records.get(this);if(d&&typeof off==='number'&&d.off===undefined)d.off=off;return stop.call(this,off);};
};
const held={p:{oboe:[62,65,65,62,64,65,63,65,67],clarinet:[70,74,69,70,72,74,67,69,70],bassoon:[43,46,50,55,57,58,60,62,63]},
 l:{oboe:[1,1,1,.5,1,1,1,.5,1],clarinet:[1,.5,1,1,.5,1,1,1,1],bassoon:[1,1,.5,1,1,1,1,1,1]},bpm:116,changes:{oboe:{6:64},clarinet:{0:68}}};
const guided={p:{oboe:[65,67,69,72,69,70,72,67],clarinet:[57,60,62,64,65,67,69,64],bassoon:[50,52,55,57,62,64,65,60]},
 l:{oboe:[1,1,.5,1,.5,1,1,1],clarinet:[1,.5,1,1,1,1,.5,1],bassoon:[1,1,1,1,1,1,1,1]},bpm:96,changes:{oboe:{3:73},clarinet:{3:62}}};
function expected(c,scope,modes){
 const roles=scope==='all'?['oboe','clarinet','bassoon']:[scope],out=[],keys=c.p.oboe.length,beat=60/c.bpm;
 for(const [j,m] of modes.entries())for(let i=0;i<keys;i++)for(const role of roles){
  const x=m==='incoming'?c.changes[role]?.[i]??c.p[role][i]:c.p[role][i],t=j*(keys*beat+.35);
  for(const r of role==='clarinet'?[1,2,3,5]:[1,2,3,4])out.push({on:t+i*beat,off:t+(i+c.l[role][i])*beat,hz:440*2**((x-69)/12)*r});
 }
 return out;
}
async function select(p,part,i){await $(p,part).tap();await $(p,'cell').selectOption(String(i));}
async function note(p,part,i,step,acc){
 await select(p,part,i);await $(p,'step').selectOption(String(step));await $(p,'acc').selectOption(String(acc));
}
async function grade(p,s,w,r){
 await $(p,'check').tap();
 for(const [id,yes] of [['sound',s],['written',w],['reading',r],['pass',s&&w&&r]])assert.equal(await $(p,'result').getAttribute('data-'+id),String(yes));
}
async function listen(p,id,fixture,scope,modes){
 await $(p,'stem').selectOption(scope);await p.evaluate(()=>oscs.length=0);await $(p,id).tap();
 const wants=expected(fixture,scope,modes);
 await p.waitForFunction(n=>oscs.length>=n,wants.length);
 const obs=await p.evaluate(()=>oscs),start=obs[0].on-wants[0].on;
 assert.equal(wants.length,obs.length);
 for(const [i,o] of obs.entries()){
  const w=wants[i];close(o.hz,w.hz,.00035);close(o.on-start,w.on);close(o.off-start,w.off);close(o.gain.at(-1)[0],0);close(o.gain.at(-1)[1],o.off);
 }
 await $(p,'stop').tap();assert.match(await $(p,'audio').innerText(),/已停止/);
 return obs.length;
}
async function proof(page){
 return page.evaluate(async()=>{
  const {CASES,draftFor,copy,playPlan}=await import('/src/reed-clef-rehearsal-model.js');
  const {schedule}=await import('/src/reed-clef-rehearsal-audio.js');
  const rate=48000,out={};
  async function render(c,d,mode){
   const plan=playPlan(c,d,d,'bassoon',[mode]);
   const ctx=new OfflineAudioContext(1,Math.ceil(plan.duration*rate),rate);
   schedule(ctx,ctx.destination,plan,0);return (await ctx.startRendering()).getChannelData(0);
  }
  function window(a,b,start,end){
   let sq=0,mag=0,peak=0,N=0;
   for(let i=Math.ceil(start*rate);i<Math.ceil(end*rate);i++){
    const d=Math.abs(a[i]-b[i]);sq+=d*d;mag+=a[i]*a[i];peak=Math.max(peak,d);N++;
   }
   return {diff:Math.sqrt(sq/N),signal:Math.sqrt(mag/N),peak};
  }
  for(const [id,c] of Object.entries(CASES)){
   const allBass=draftFor(c,Array(c.bars).fill('bass'),true),early=draftFor(c,['bass',...Array(c.bars-1).fill('tenor')],true);
   const late=draftFor(c,c.id==='guide'?['bass','tenor']:['bass','bass','tenor'],true),stale=copy(allBass);
   stale.clefs=[...late.clefs];
   const [reference,a,e,l,bad]=await Promise.all([render(c,early,'reference'),render(c,allBass,'draft'),render(c,early,'draft'),render(c,late,'draft'),render(c,stale,'draft')]);
   const end=c.count*c.on,start=(c.bars-1)*c.beats*c.on;
   out[id]={allBassVsReference:window(reference,a,0,end),earlyVsReference:window(reference,e,0,end),
    lateVsReference:window(reference,l,0,end),wrongPrefix:window(reference,bad,0,start),staleHighRegister:window(reference,bad,start,end)};
  }
  return out;
 });
}
(async()=>{
 let browser;
 try{
  await launch();await ready();browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:320,height:720},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.addInitScript(inject);await p.goto(url);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const cv=$(p,'canvas');assert.equal(await cv.getAttribute('data-renderer'),'reed-perspective');
  const performed={};
  performed.incoming=await listen(p,'incoming',guided,'all',['incoming']);
  await grade(p,false,false,false);
  await note(p,'oboe',3,5,0);await note(p,'clarinet',3,1,1);
  await grade(p,true,true,false);
  await select(p,'bassoon',4);await $(p,'clef').selectOption('tenor');
  assert.match(await $(p,'current').innerText(),/A4 → A4/);
  await grade(p,false,false,false);
  await cv.scrollIntoViewIfNeeded();
  const bounds=await cv.boundingBox(),points=await p.evaluate(async()=>{
   const node=document.getElementById('rc-canvas');
   const {geometry}=await import('/src/reed-clef-rehearsal-scene.js');
   const f=geometry(node.clientWidth,node.clientHeight,4);
   return [f.point(0,11),f.point(0,7)];
  });
  const cdp=await p.context().newCDPSession(p);
  const touch=([x,y])=>({x:Math.round(bounds.x+x),y:Math.round(bounds.y+y)});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touch(points[0])]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[touch(points[1])]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await $(p,'step').inputValue(),'7');assert.match(await $(p,'current').innerText(),/D4 → D4/);
  for(const [i,k] of [[5,8],[6,9],[7,6]])await note(p,'bassoon',i,k,0);
  await grade(p,true,true,true);
  performed.guideStem=await listen(p,'ab',guided,'bassoon',['incoming','draft']);
  performed.guideMix=await listen(p,'draft',guided,'all',['draft']);
  await $(p,'transfer').tap();assert.ok(await $(p,'coach').isHidden());assert.match(await $(p,'brief').innerText(),/3\/4.*B♭ 单簧管/);
  await note(p,'oboe',6,0,-1);await note(p,'clarinet',0,5,0);
  await grade(p,true,true,false);
  await select(p,'bassoon',6);await $(p,'clef').selectOption('tenor');
  for(const [i,k,a] of [[6,6,0],[7,7,0],[8,8,-1]])await note(p,'bassoon',i,k,a);
  await grade(p,true,true,true);
  performed.heldOboe=await listen(p,'ab',held,'oboe',['incoming','draft']);
  performed.heldClarinet=await listen(p,'ab',held,'clarinet',['incoming','draft']);
  await select(p,'bassoon',3);await $(p,'clef').selectOption('tenor');
  for(const [i,k,a] of [[3,3,0],[4,4,0],[5,5,-1]])await note(p,'bassoon',i,k,a);
  await grade(p,true,true,true);
  performed.heldReference=await listen(p,'reference',held,'all',['reference']);
  performed.heldAlternate=await listen(p,'draft',held,'all',['draft']);
  const waves=await proof(p);
  for(const x of Object.values(waves)){
   for(const k of ['allBassVsReference','earlyVsReference','lateVsReference','wrongPrefix']){
    assert.ok(x[k].peak<1e-6);assert.ok(x[k].signal>.035);
   }
   assert.ok(x.staleHighRegister.diff>.065,x.staleHighRegister.diff);
  }
  const no=await browser.newPage({viewport:{width:320,height:720},reducedMotion:'reduce'});
  no.on('pageerror',e=>errors.push(String(e)));
  await no.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
  await no.goto(url);assert.ok(await $(no,'fallback').isVisible());
  await no.keyboard.press('Tab');assert.equal(await no.evaluate(()=>document.activeElement.className),'rc-skip');await no.keyboard.press('Enter');
  assert.equal(await no.evaluate(()=>document.activeElement.id),'rc-edit');
  await $(no,'cell').focus();await no.keyboard.press('Home');await no.keyboard.press('ArrowDown');await no.keyboard.press('Enter');
  assert.match(await $(no,'target').innerText(),/第 2 拍/);
  await $(no,'step').focus();await no.keyboard.press('ArrowDown');await no.keyboard.press('Enter');
  assert.match(await $(no,'current').innerText(),/F3 → F3/);
  await $(no,'draft').focus();await no.keyboard.press('Enter');
  assert.match(await $(no,'audio').innerText(),/声音不可用.*不是试听/);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine:'chromium',version:browser.version(),serve:root===source?'source':'static',performed,rawWaveforms:waves,projectedTouchDrag320:true,distinctLegibilityFailure:true,twoHeldOutLayouts:true,nativeNoCanvasNoAudio:true,errors}));
 }finally{await browser?.close();if(host?.close)host.close();else host?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
