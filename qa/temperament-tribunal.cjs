const assert=require('node:assert/strict'),path=require('node:path');
const {spawn}=require('node:child_process'),{createServer}=require('node:http'),{once}=require('node:events');
const {createReadStream}=require('node:fs'),{stat}=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),slug='temperament-tribunal',port=Number(process.env.QA_PORT||4699);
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
const $=(p,id)=>p.locator('#tt-'+id);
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
async function authored(p,take,third,fifth){
 await $(p,take).tap();if(third!==null)await $(p,'third-hz').fill(String(third));await $(p,'fifth-hz').fill(String(fifth));
}
async function submit(p,third,fifth,expected){
 await $(p,'claim-third').fill(String(third));await $(p,'claim-fifth').fill(String(fifth));
 await $(p,'check').tap();
 assert.equal(await $(p,'result').getAttribute('data-pass'),String(expected),await $(p,'result').innerText());
}
async function monitor(p,route,source,values,order=[0,0,6.58,6.58],level=.074){
 await $(p,'view-'+route).tap();await p.evaluate(()=>oscs.length=0);await $(p,source).tap();
 await p.waitForFunction(n=>oscs.length>=n,values.length);
 const result=await p.evaluate(()=>oscs);
 assert.equal(result.length,values.length);
 const start=result[0].on;
 for(const [i,node] of result.entries()){
  close(node.hz,values[i],.00018);close(node.on-start,order[i]);close(node.off-node.on,6.24);
  if(level!==null)close(node.gain[1][0],level);
  close(node.gain[0][0],0);close(node.gain[1][1]-node.on,.075);close(node.gain[2][1],node.off-.14);
  close(node.gain[3][0],0);close(node.gain[3][1],node.off);
 }
 assert.ok(await $(p,'stop').isVisible());await $(p,'stop').tap();assert.match(await $(p,'audio').innerText(),/已停止/);
 return result.length;
}
async function waveMeasurements(page){
 return page.evaluate(async()=>{
  const {CASES,targets,playPlan}=await import('/src/temperament-tribunal-model.js');
  const {schedule}=await import('/src/temperament-tribunal-audio.js');
  // Signed PCM from the very same scheduling code as the live player, not an AM substitute.
  const sr=48000,W=0.008,dt=.006,report={};
  const overlay=[
   ['guidePureThird','guide','a','third',{}],['guidePureFifth','guide','a','fifth',{}],
   ['guideETThird','guide','b','third',{}],['guideETFifth','guide','b','fifth',{}],
   ['heldLockedThird','transfer','b','third',{}],['heldGIndependent','transfer','b','fifth',{}],
   ['heldWrongGridFifth','transfer','b','fifth',{fifth:391.99543598175}],
  ];
  for(const [label,id,take,pair,patch] of overlay){
   const c=CASES[id],draft={a:targets(c,'a'),b:targets(c,'b')};
   draft[take]={...draft[take],...patch};
   const plan=playPlan(c,draft,pair,[take]);
   const ctx=new OfflineAudioContext(1,Math.ceil(plan.duration*sr),sr);schedule(ctx,ctx.destination,plan,0);
   const wave=(await ctx.startRendering()).getChannelData(0);
   function energy(at){
    let sum=0,N=0;
    for(let i=Math.floor((at-W)*sr);i<Math.floor((at+W)*sr);i++){sum+=wave[i]**2;N++;}
    return Math.sqrt(sum/N);
   }
   const samples=[];
   for(let t=.28;t<6;t+=dt)samples.push([t,energy(t)]);
   const high=Math.max(...samples.map(x=>x[1])),low=Math.min(...samples.map(x=>x[1]));
   if(low>high*.9){report[label]={hz:0,peakCount:0,high,low};continue;}
   let segment=[],peaks=[];
   const cut=high*.68;
   for(const r of samples){
    if(r[1]>cut){segment.push(r);continue;}
    if(segment.length){const max=segment.reduce((a,b)=>a[1]>b[1]?a:b);peaks.push(max[0]);segment=[];}
   }
   // Ignore the first/last crests if they may have been split by the observation window.
   peaks=peaks.filter(t=>t>.34&&t<5.91);
   const hz=(peaks.length-1)/(peaks.at(-1)-peaks[0]);
   report[label]={hz,peakCount:peaks.length,span:peaks.at(-1)-peaks[0],high,low};
  }
  return report;
 });
}
(async()=>{
 let browser;
 try{
  await launch();await ready();
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:320,height:740},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.addInitScript(intercept);await p.goto(url);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const cv=$(p,'canvas');assert.equal(await cv.getAttribute('data-renderer'),'3d-tribunal');
  await cv.scrollIntoViewIfNeeded();
  const bounds=await cv.boundingBox();
  const geometry=await p.evaluate(async()=>{
   const node=document.getElementById('tt-canvas'),{railGeometry}=await import('/src/temperament-tribunal-scene.js');
   const rails=railGeometry(node.clientWidth,node.clientHeight).rails;
   return Object.fromEntries(Object.entries(rails).map(([k,r])=>[k,{a:r.a,b:r.b}]));
  });
  const old=await $(p,'third-hz').inputValue(),fifth=await $(p,'fifth-hz').inputValue(),client=await p.context().newCDPSession(p);
  const tpos=(lane,u)=>({x:Math.round(bounds.x+lane.a[0]+(lane.b[0]-lane.a[0])*u),y:Math.round(bounds.y+lane.a[1])});
  const from=tpos(geometry.third,.34),to=tpos(geometry.third,.625);
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[from]});
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[to]});
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.notEqual(await $(p,'third-hz').inputValue(),old);
  close(Number(await $(p,'third-hz').inputValue()),276.6*2**(8/1200),.035);
  assert.equal(await $(p,'fifth-hz').inputValue(),fifth);
  await authored(p,'a',275,330);await authored(p,'b',277.183,329.628);
  await submit(p,2.183,.372,false);assert.equal(await $(p,'result').getAttribute('data-pitches'),'true');
  await submit(p,8.731,.744,true);
  await $(p,'fifth-hz').fill('402');await $(p,'third-hz').fill('277.183');
  await $(p,'check').tap();assert.match(await $(p,'result').innerText(),/未录入/);
  await $(p,'fifth-hz').fill('329.628');await submit(p,8.731,.744,true);
  const audioCounts={};
  audioCounts.guideThird=await monitor(p,'third','ab',[1100,1100,1100,1108.732]);
  audioCounts.guideFifth=await monitor(p,'fifth','ab',[660,660,660,659.256]);
  const gP=[220,275,330].flatMap(f=>Array.from({length:6},(_,i)=>f*(i+1)));
  const gT=[220,277.183,329.628].flatMap(f=>Array.from({length:6},(_,i)=>f*(i+1)));
  audioCounts.guideChord=await monitor(p,'chord','ab',[...gP,...gT],Array.of(...gP.map(()=>0),...gT.map(()=>6.58)),null);
  await $(p,'transfer').tap();assert.ok(await $(p,'coach').isHidden());assert.equal(await $(p,'math').getAttribute('open'),null);
  assert.match(await $(p,'docket').innerText(),/C4.*固定 E4/);
  await authored(p,'a',327.032,392.438);await authored(p,'b',null,391.995);
  assert.equal(await $(p,'third-hz').getAttribute('readonly'),'');assert.ok(await $(p,'third-up').isDisabled());
  assert.equal(await $(p,'third-hz').inputValue(),'329.628');
  await submit(p,10.382,.887,false);assert.equal(await $(p,'result').getAttribute('data-evidence'),'true');
  assert.match(await $(p,'feedback').innerText(),/C4 → G4：偏低/);
  await $(p,'fifth-hz').fill('392.438');await submit(p,10.382,.001,true);
  const anchor=261.6255653005986,fixedE=329.6275569128699;
  audioCounts.heldThird=await monitor(p,'third','ab',[5*anchor,4*327.032,5*anchor,4*fixedE]);
  audioCounts.heldIndependentFifth=await monitor(p,'fifth','ab',[3*anchor,2*392.438,3*anchor,2*392.438]);
  const report=await waveMeasurements(p);
  for(const id of ['guidePureThird','guidePureFifth','heldGIndependent']){
   assert.equal(report[id].hz,0);assert.ok(report[id].low>.09);
  }
  for(const [id,expected] of [['guideETThird',8.730524],['guideETFifth',.744886],['heldLockedThird',10.382401],['heldWrongGridFifth',.885824]]){
   close(report[id].hz,expected,.035);
   assert.ok(report[id].peakCount>=4);assert.ok(report[id].low<.025);assert.ok(report[id].high>.099);
  }
  assert.ok(report.guideETFifth.span>3);
  const no=await browser.newPage({viewport:{width:320,height:710},reducedMotion:'reduce'});
  no.on('pageerror',e=>errors.push(String(e)));
  await no.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
  await no.goto(url);assert.ok(await $(no,'fallback').isVisible());
  await no.keyboard.press('Tab');assert.equal(await no.evaluate(()=>document.activeElement.className),'tt-skip');
  await no.keyboard.press('Enter');assert.equal(await no.evaluate(()=>document.activeElement.id),'tt-control');
  await $(no,'third-cents').focus();const before=await $(no,'third-hz').inputValue();await no.keyboard.press('ArrowRight');
  assert.notEqual(await $(no,'third-hz').inputValue(),before);
  await $(no,'play').focus();await no.keyboard.press('Enter');assert.match(await $(no,'audio').innerText(),/声音不可用.*不记作听辨/);
  await $(no,'math').locator('summary').focus();await no.keyboard.press('Enter');assert.match(await $(no,'math-lines').innerText(),/大三度.*Hz/);
  assert.ok(await no.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({audioCounts,measuredPCM:report,touchDrag320:true,noCanvasNoAudioKeyboard:true,pitchVsWitnessSeparation:true,errors}));
 }finally{await browser?.close();if(host?.close)host.close();else host?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
