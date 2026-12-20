'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49226),base='http://127.0.0.1:'+port;
const url=base+'/trumpet-lip-slur-atelier.html';
const q=(p,id)=>p.locator('#btb-'+id), bclick=(p,id)=>q(p,id).click();
const option=(p,id,v)=>q(p,id).selectOption(String(v));
const trueRows={G:['partial','tube','intermediate',800],S:['valves','partial','step',980],R:['valves','partial','restart',980]};
async function enterRows(p,order,swap=false,keyboard=false){
 const action=n=>keyboard?q(p,n).press('Enter'):bclick(p,n);
 for(const [i,card] of ['A','B','C'].entries()){
  const row=[...trueRows[order[i]]];
  if(swap&&order[i]!=='G')row[2]=row[2]==='step'?'restart':'step';
  await option(p,'specimen',card);
  for(const [j,id] of ['held','changed','sound','markerMs'].entries())await option(p,id,row[j]);
  if(await q(p,'write').isEnabled())await action('write');
 }
}
const proof=(p,needle)=>p.waitForFunction(n=>document.getElementById('btb-proof')?.textContent.includes(n),needle);
const audible=(p,n)=>p.waitForFunction(n=>btbNative.calls.length>=n,n);
async function wire(p){
 await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 await p.addInitScript(()=>{
  const A=window.AudioContext||window.webkitAudioContext;
  window.btbNative={contexts:0,calls:[],ramps:0,levels:[]};if(!A)return;
  class Wrapped extends A{
   constructor(...v){super(...v);btbNative.contexts++;}
   createOscillator(){
    const o=super.createOscillator(),start=o.start.bind(o),r=o.frequency.exponentialRampToValueAtTime.bind(o.frequency);
    o.start=t=>{start(t);btbNative.calls.push(t);};
    o.frequency.exponentialRampToValueAtTime=(v,t)=>{btbNative.ramps++;return r(v,t);};return o;
   }
   createGain(){
    const g=super.createGain(),r=g.gain.exponentialRampToValueAtTime.bind(g.gain);
    g.gain.exponentialRampToValueAtTime=(v,t)=>{btbNative.levels.push(v);return r(v,t);};return g;
   }
  }
  if(window.AudioContext)window.AudioContext=Wrapped;
  if(window.webkitAudioContext)window.webkitAudioContext=Wrapped;
 });
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let j=0;;j++){if((await fetch(base).catch(()=>null))?.ok)break;if(j>=125)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:2});
  const errors=[];p.on('pageerror',error=>errors.push(error.message));await wire(p);
  a.equal((await p.goto(url)).status(),200);
  a.ok(await q(p,'root').isHidden());
  a.equal(await p.evaluate(()=>btbNative.contexts),0);
  await p.locator('#tls-valve').selectOption('open');await p.locator('#tls-partial').selectOption('2');
  await p.locator('#tls-write').click();const draft=await p.locator('#tls-draft').innerText();
  await bclick(p,'open');await q(p,'root').waitFor({state:'visible'});
  a.equal(await p.evaluate(()=>document.activeElement.id),'btb-title');
  a.equal(await p.locator('.tls-skip').getAttribute('href'),'#btb-transport');
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  await enterRows(p,'GSR');await bclick(p,'check');
  a.match(await q(p,'result').innerText(),/三张匿名卡各自然播完/);
  a.doesNotMatch(await q(p,'result').innerText(),/匹配|复查/);
  const canvas=q(p,'canvas');await canvas.waitFor({state:'visible'});
  const raster=()=>canvas.evaluate(el=>el.toDataURL());
  const initial=await raster();
  await option(p,'specimen','A');await bclick(p,'play');await audible(p,1);
  a.equal(await raster(),initial);await bclick(p,'stop');await proof(p,'0/3');
  let noteCount=1;
  for(const [i,card] of ['A','B','C'].entries()){
   await option(p,'specimen',card);await bclick(p,'play');noteCount+=i===2?2:1;await audible(p,noteCount);
   a.equal(await raster(),initial);await proof(p,(i+1)+'/3');
  }
  a.equal(await p.evaluate(()=>btbNative.ramps),2);
  const levels=await p.evaluate(()=>btbNative.levels);
  a.equal(levels.length,15);
  for(let i=0;i<levels.length;i+=3)a.deepEqual(levels.slice(i,i+3),[.135,.135,.0001]);
  await bclick(p,'check');a.match(await q(p,'result').innerText(),/均匹配/);
  await enterRows(p,'GSR',true);await bclick(p,'check');
  a.match(await q(p,'result').innerText(),/复查 连接变化/);
  a.doesNotMatch(await q(p,'result').innerText(),/复查 时间证据/);
  const button=await canvas.evaluate(async el=>{
   const {getStudy}=await import('/src/brass-trajectory-bridge-model.js');
   const {projectBrassTrajectoryBridge}=await import('/src/brass-trajectory-bridge-scene.js');
   const s=projectBrassTrajectoryBridge(el.clientWidth,el.clientHeight,getStudy('guide'),{station:'tube'});
   const t=s.targets.find(x=>x.kind==='station'&&x.value==='envelope');
   return{x:t.x+t.w/2+el.clientLeft,y:t.y+t.h/2+el.clientTop,w:t.w,h:t.h};
  });
  a.ok(Math.min(button.w,button.h)>=44);
  await canvas.tap({position:{x:button.x,y:button.y}});
  a.equal(await q(p,'stop-envelope').getAttribute('aria-pressed'),'true');
  const neutral=await raster();await bclick(p,'inspect');
  a.match(await q(p,'witness').innerText(),/读图辅助/);await proof(p,'图证辅助');
  a.notEqual(await raster(),neutral);
  await canvas.press('ArrowLeft');a.equal(await q(p,'stop-tube').getAttribute('aria-pressed'),'true');
  await option(p,'order',3);await proof(p,'0/3');a.ok(await q(p,'witness').isHidden());
  a.match(await q(p,'draft').innerText(),/未写/);
  await p.locator('[data-btb-study=transfer]').click();a.equal(await q(p,'order').inputValue(),'4');
  await enterRows(p,'RGS');
  await q(p,'quiet').press('Enter');await q(p,'check').press('Enter');
  a.match(await q(p,'result').innerText(),/均匹配/);await proof(p,'无声核对');
  await q(p,'quiet').press('Enter');await proof(p,'无声核对');await bclick(p,'check');
  a.match(await q(p,'result').innerText(),/三张匿名卡各自然播完/);
  await bclick(p,'back');
  a.ok(await q(p,'root').isHidden());
  a.match(await p.locator('#tls-draft').innerText(),/空阀/);
  a.equal(await p.locator('#tls-draft').innerText(),draft);
  a.equal(await p.locator('.tls-skip').getAttribute('href'),'#tls-transport');
  a.ok(await p.evaluate(()=>{const n=document.activeElement,r=n.getBoundingClientRect();return n.id==='btb-open'&&r.bottom>0&&r.top<innerHeight;}));
  await bclick(p,'open');await q(p,'root').waitFor({state:'visible'});await proof(p,'0/3');
  a.doesNotMatch(await q(p,'proof').innerText(),/无声核对/);a.match(await q(p,'draft').innerText(),/未写/);
  a.deepEqual(errors,[]);
  for(const mode of ['forced','noCanvas']){
   const h=await b.newPage({viewport:{width:320,height:568},forcedColors:mode==='forced'?'active':'none',reducedMotion:'reduce'});
   await wire(h);
   if(mode==='noCanvas')await h.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...v){return this.id==='btb-canvas'?null:get.apply(this,v);};});
   await h.goto(url);await q(h,'open').press('Enter');await q(h,'fallback').waitFor({state:'visible'});
   await q(h,'stop-envelope').press('Enter');await q(h,'inspect').press('Enter');
   a.match(await q(h,'witness').innerText(),/读图辅助/);
   await enterRows(h,'GSR',false,true);await q(h,'check').press('Enter');
   a.match(await q(h,'result').innerText(),/均匹配/);
   a.equal(await h.evaluate(()=>btbNative.contexts),0);
   await q(h,'back').press('Enter');a.ok(await q(h,'root').isHidden());await h.close();
  }
  console.log(JSON.stringify({engine,version:b.version(),blindCanvas:true,receiptClock:true,neutralEnvelope:true,
    actualProjectedTouch:true,quietFeedbackSticky:true,independentAnalyticAxes:true,keyboardAndNoCanvas:true,parentUnchanged:true,hardware:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
