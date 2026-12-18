const assert=require('node:assert/strict'),path=require('node:path');
const {spawn}=require('node:child_process'),{createServer}=require('node:http'),{once}=require('node:events');
const {createReadStream}=require('node:fs'),{stat}=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),slug='interpretation-pleading-room',port=Number(process.env.QA_PORT||4703);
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
async function ready(){for(let i=0;i<72;i++){try{if((await fetch(url)).ok)return;}catch{}await new Promise(r=>setTimeout(r,55));}throw Error('not served');}
const $=(p,id)=>p.locator('#ir-'+id);
const close=(a,b,tol=.00001)=>assert.ok(Math.abs(a-b)<=tol,a+' != '+b);
const intercept=()=>{
 const op=OscillatorNode.prototype,st=op.start,sp=op.stop,ap=AudioParam.prototype;
 const linear=ap.linearRampToValueAtTime,value=ap.setValueAtTime,connect=AudioNode.prototype.connect;
 const records=new WeakMap(),where=new WeakMap(),params=new WeakMap();window.oscs=[];
 for(const [name,fn] of [['setValueAtTime',value],['linearRampToValueAtTime',linear]])ap[name]=function(amp,at){
  const list=params.get(this)??[];list.push([amp,at]);params.set(this,list);return fn.call(this,amp,at);
 };
 AudioNode.prototype.connect=function(dst,...xs){if(this instanceof OscillatorNode&&dst instanceof GainNode)where.set(this,dst.gain);return connect.call(this,dst,...xs);};
 op.start=function(on){const d={on,hz:this.frequency.value,gain:params.get(where.get(this))};records.set(this,d);oscs.push(d);return st.call(this,on);};
 op.stop=function(off){const d=records.get(this);if(d&&typeof off==='number'&&d.off===undefined)d.off=off;return sp.call(this,off);};
};
const guideUpper=[[0,2,64],[2,2,67],[4,2,69],[6,2,67],[8,2,65],[10,2,64],[12,2,62],[14,2,60]],guideLower=[[0,2,48],[2,2,55],[4,2,57],[6,2,55],[8,2,53],[10,2,55],[12,2,59],[14,2,48]];
const heldUpper=[[1,2,70],[3,2,74],[5,2,72],[7,2,69],[9,2,67],[11,1,65]],heldLower=[[0,3,53],[3,3,57],[6,2,60],[8,2,55],[10,2,53]];
function expected(which,control){
 const guide=which==='guide',ticks=guide?16:12,step=guide?.3:30/126;
 const latest=[[],[]];
 const combined=[...(guide?guideUpper:heldUpper).map(r=>['upper',...r]),...(guide?guideLower:heldLower).map(r=>['lower',...r])].sort((a,b)=>a[1]-b[1]||(a[0]==='upper'?-1:1));
 for(const [k,take] of ['a','b'].entries()){
  const v=[...combined].flatMap(([v,at,length,pitch])=>{
   const useOff=take==='b'&&control==='gate'?'a':take;
   const useGain=take==='b'&&control==='level'?'a':take;
   let off=at+length-.12,amp=v==='upper'?.088:.052;
   if(guide){
    if(v==='upper'&&at===2)off=useOff==='a'?3.19:3.86;
    if(v==='upper'&&at===6)off=useOff==='a'?6.95:7.84;
    if(v==='lower'&&[4,12].includes(at))amp=useGain==='a'?.047:.103;
   }else{
    if(v==='lower'&&at===3)off=useOff==='a'?5.88:5;
    if(v==='lower'&&at===8)off=useOff==='a'?9.88:9.05;
    if(v==='upper'&&[1,7].includes(at))amp=useGain==='a'?.116:.051;
   }
   return (v==='upper'?[[1,.82],[2,.17]]:[[1,1],[3,.21]]).map(([ratio,scale])=>({
    hz:440*2**((pitch-69)/12)*ratio,on:k*(ticks*step+.31)+at*step,off:k*(ticks*step+.31)+off*step,amp:scale*amp
   }));
  });
  latest[k]=v;
 }
 return latest.flat();
}
async function pick(p,kind,id,obs){await $(p,'slot').selectOption(id);await $(p,'observation').selectOption(obs);await $(p,'pin-'+kind).tap();}
async function check(p,pass){
 await $(p,'submit').tap();assert.equal(await $(p,'result').getAttribute('data-pass'),String(pass),await $(p,'result').innerText());
}
async function brief(p,priority,preferred){
 await $(p,'priority').selectOption(priority);await $(p,'preferred').selectOption(preferred);
}
async function monitor(p,caseId,control){
 await $(p,control).tap();await p.evaluate(()=>oscs.length=0);await $(p,'ab').tap();
 const data=expected(caseId,control);
 await p.waitForFunction(n=>oscs.length>=n,data.length);
 const actual=await p.evaluate(()=>oscs),begin=actual[0].on-data[0].on;
 assert.equal(actual.length,data.length);
 for(const [i,v] of actual.entries()){
  const w=data[i];close(v.hz,w.hz,.00018);close(v.on-begin,w.on);close(v.off-begin,w.off);
  close(v.gain[1][0],w.amp);close(v.gain[3][0],0);close(v.gain[3][1],v.off);
 }
 await $(p,'stop').tap();assert.match(await $(p,'audio').innerText(),/已停止/);
 return actual.length;
}
async function pcm(p){
 return p.evaluate(async()=>{
  const {CASES,playPlan}=await import('/src/interpretation-pleading-room-model.js');
  const {schedule}=await import('/src/interpretation-pleading-room-audio.js');
  const sr=48000,out={};
  async function render(c,take,control){
   const plan=playPlan(c,[take],control);
   const ctx=new OfflineAudioContext(1,Math.ceil(plan.duration*sr),sr);schedule(ctx,ctx.destination,plan,0);
   return (await ctx.startRendering()).getChannelData(0);
  }
  function residual(a,b,[lo,hi],step){
   let sum=0,n=0;
   for(let i=Math.ceil(lo*step*sr);i<Math.ceil(hi*step*sr);i++){sum+=(a[i]-b[i])**2;n++;}
   return Math.sqrt(sum/n);
  }
  for(const id of ['guide','transfer']){
   const c=CASES[id],window=id==='guide'?{gate:[3.35,3.64],level:[4.21,5.39]}:{gate:[5.19,5.65],level:[1.24,2.41]};
   const a=await render(c,'a','raw'),report={};
   for(const control of ['raw','gate','level']){
    const b=await render(c,'b',control);
    report[control]=Object.fromEntries(Object.entries(window).map(([type,span])=>[type,residual(a,b,span,c.step)]));
   }
   out[id]=report;
  }
  return out;
 });
}
(async()=>{
 let browser;
 try{
  await launch();await ready();
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:320,height:730},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.addInitScript(intercept);await p.goto(url);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await $(p,'written').getAttribute('open'),null);
  const cv=$(p,'canvas');assert.equal(await cv.getAttribute('data-renderer'),'evidence-perspective');
  const projected=await p.evaluate(async()=>{
   const n=document.getElementById('ir-canvas'),{CASES}=await import('/src/interpretation-pleading-room-model.js');
   const {deskGeometry}=await import('/src/interpretation-pleading-room-scene.js');
   const desk=deskGeometry(n.clientWidth,n.clientHeight,CASES.guide,0);
   return {note:desk.tiles['upper-2'].point,control:desk.controls.gate.point};
  });
  const touch=p=>cv.tap({position:{x:p[0],y:p[1]}});
  await brief(p,'gate','a');
  await touch(projected.note);assert.equal(await $(p,'slot').inputValue(),'upper-2');
  await $(p,'observation').selectOption('a-gate');await $(p,'pin-support').tap();
  await pick(p,'counter','lower-4','b-level');
  await $(p,'level').tap();await check(p,false);
  assert.match(await $(p,'errors').innerText(),/当前路由/);
  await touch(projected.control);assert.equal(await $(p,'gate').getAttribute('aria-pressed'),'true');
  await $(p,'notes').fill('我不喜欢 A，但这条 A 延伸出来的证据仍然可核对。');await check(p,true);
  await $(p,'written').locator('summary').tap();assert.match(await $(p,'values').innerText(),/收音/);
  await brief(p,'level','b');await pick(p,'support','lower-12','b-level');await pick(p,'counter','upper-6','a-gate');
  await $(p,'level').tap();await check(p,true);
  const counts={};
  for(const mode of ['raw','gate','level'])counts['guide-'+mode]=await monitor(p,'guide',mode);
  await $(p,'transfer').tap();assert.ok(await $(p,'hint').isHidden());assert.equal(await $(p,'written').getAttribute('open'),null);
  assert.match(await $(p,'meter').innerText(),/3\/4 · 126/);
  await brief(p,'gate','b');await pick(p,'support','upper-3','b-gate');await pick(p,'counter','upper-1','a-level');await $(p,'gate').tap();
  await check(p,false);assert.match(await $(p,'errors').innerText(),/原始 A\/B 没有/);
  await pick(p,'support','lower-3','b-gate');await check(p,true);
  await brief(p,'level','a');await pick(p,'support','upper-7','a-level');await pick(p,'counter','lower-8','b-gate');await $(p,'level').tap();
  await check(p,true);
  for(const mode of ['raw','gate','level'])counts['held-'+mode]=await monitor(p,'transfer',mode);
  await $(p,'slot').selectOption('lower-8');await p.evaluate(()=>oscs.length=0);await $(p,'local').tap();
  await p.waitForFunction(()=>oscs.length>0);await p.waitForFunction(()=>document.getElementById('ir-audio').textContent.includes('已播放'),null,{timeout:10000});
  assert.ok(await $(p,'stop').isHidden());
  const waveform=await pcm(p);
  for(const r of Object.values(waveform)){
   assert.ok(r.raw.gate>.03&&r.raw.level>.022);
   assert.ok(r.gate.gate<1e-6);close(r.gate.level,r.raw.level,1e-7);
   assert.ok(r.level.level<1e-6);close(r.level.gate,r.raw.gate,1e-7);
  }
  const no=await browser.newPage({viewport:{width:320,height:710},reducedMotion:'reduce'});
  no.on('pageerror',e=>errors.push(String(e)));
  await no.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
  await no.goto(url);assert.ok(await $(no,'fallback').isVisible());
  await no.keyboard.press('Tab');assert.equal(await no.evaluate(()=>document.activeElement.className),'ir-skip');await no.keyboard.press('Enter');
  assert.equal(await no.evaluate(()=>document.activeElement.id),'ir-record');
  await $(no,'slot').focus();await no.keyboard.press('Home');await no.keyboard.press('ArrowDown');await no.keyboard.press('Enter');
  assert.match(await $(no,'selected').innerText(),/低声部.*格 0/);
  await $(no,'written').locator('summary').focus();await no.keyboard.press('Enter');assert.match(await $(no,'values').innerText(),/实际起音.*线性增益/);
  await $(no,'ab').focus();await no.keyboard.press('Enter');
  assert.match(await $(no,'audio').innerText(),/声音不可用.*不记为听辨/);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({counts,controlledPCM:waveform,touchEvidenceAndControl320:true,allFourReadings:true,wrongVoiceAndWrongControlRejected:true,noCanvasNoAudioKeyboard:true,errors}));
 }finally{await browser?.close();if(host?.close)host.close();else host?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
