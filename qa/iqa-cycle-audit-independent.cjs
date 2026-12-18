// Independent local verification. Playwright (or Playwright Core + BROWSER_EXECUTABLE) for the browser half.
// Optional: QA_SOURCE_ROOT=<checkout/dist>, QA_MODEL_ONLY=1, QA_CAPTURE_DIR=<private output>.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {readFile,mkdir,writeFile}=require('node:fs/promises'),{join,resolve,extname}=require('node:path'),{pathToFileURL}=require('node:url');
const {createServer}=require('node:http'),{once}=require('node:events');
const root=resolve(process.env.QA_SOURCE_ROOT||resolve(__dirname,'..')),out=process.env.QA_CAPTURE_DIR&&resolve(process.env.QA_CAPTURE_DIR);
const room='/iqa-cycle-courtyard.html',stem='/src/iqa-cycle-courtyard';
const allowed=new Set([room,stem+'.css',...['-game','-model','-scene','-audio'].map(x=>stem+x+'.js')]);
const $=(p,id)=>p.locator('#iq-'+id),near=(a,b,t,m)=>assert.ok(Math.abs(a-b)<=t,`${m||'approx'}: ${a} vs ${b} ±${t}`);
const witnesses={
 // One-based score ticks; independent direct source transcription used only as factual comparison.
 masmudi:{dum:[1,3,9],tak:[7,13,15],ornaments:[[2,4,12],[6,10]]},
 wahda:{dum:[1,9],tak:[4,7,13],ornaments:[[2,6,14],[3,10]]},
};
const hidden=[{name:'wind',id:'masmudi',bpm:84,extra:[4,12]},{name:'shade',id:'wahda',bpm:93,extra:[6,14,16]},
 {name:'court',id:'masmudi',bpm:93,extra:[8,14]},{name:'archive',id:'wahda',bpm:84,extra:[2,10,12]}];
function original(id){const set=witnesses[id];return Array.from({length:16},(_,i)=>set.dum.includes(i+1)?'dum':set.tak.includes(i+1)?'tak':'');}
function combinations(a,n,k=0){return n?a.slice(k).flatMap((x,i)=>combinations(a,n-1,k+i+1).map(xs=>[x,...xs])):[[]];}
function modelProof(M){
 const out={};
 for(const [id,b] of Object.entries(witnesses)){
  const p=M.PATTERNS[id],v=original(id),other=id==='wahda'?'masmudi':'wahda';assert.deepEqual(M.skeleton(p),v);
  const available=v.flatMap((s,i)=>s===''?[i]:[]);let varied=0;
  for(let m=0;m<=4;m++)for(const used of combinations(available,m)){
   const n=v.slice();used.forEach(i=>n[i]='ornament');const outcome=M.grade(p,n,id,true);
   assert.equal(outcome.pass,m<=3,[id,m,used]);assert.equal(M.grade(p,n,other,true).pass,false);
   assert.equal(M.grade(p,n,id,false).pass,m===0);if(m<=3)varied++;
  }
  let sameCountWrong=0;
  for(const [key,xs] of [['dum',b.dum],['tak',b.tak]])for(const move of xs)for(const to of available){
   const n=v.slice();n[move-1]='';n[to]=key;
   assert.equal(n.filter(Boolean).length,v.filter(Boolean).length);
   assert.equal(M.grade(p,n,id,true).pass,false);sameCountWrong++;
  }
  const swapped=v.map(x=>x==='dum'?'tak':x==='tak'?'dum':x);assert.equal(M.grade(p,swapped,id).pass,false);
  assert.deepEqual(M.grade(p,v,other).issues,[{type:'identity'}]);assert.equal(M.grade(p,v.concat(''),id).pass,false);
  assert.equal(M.transport(v.map((x,i)=>i===1?'sample':x),84),null);
  assert.equal(M.transport(v,58),null);assert.equal(M.transport(v,84,0),null);
  out[id]={validOrnamentSets:varied,sameCountWrong,sourceSlots:b};
 }
 const forms=M.FORMS.map(f=>({id:f.id,tempo:f.tempo,style:f.p,
  hits:M.projected(M.PATTERNS[f.p],f.add).filter(Boolean).length,add:f.add.map(i=>i+1)}));
 assert.equal(M.FORMS.length,4);
 for(const bpm of [84,93]){
  const sameTempo=forms.filter(f=>f.tempo===bpm);
  assert.deepEqual(sameTempo.map(f=>f.style).sort(),['masmudi','wahda']);
  assert.deepEqual(sameTempo.map(f=>f.hits),[8,8]);
  for(const list of sameTempo){assert.equal(new Set(list.add).size,list.add.length);assert.ok(list.add.every(i=>original(list.style)[i-1]===''));}
  const a=M.transport(original('masmudi'),bpm,3,{count:0}),b=M.transport(original('wahda'),bpm,3,{count:0});
  near(a.duration,b.duration,1e-12);near(16*a.step,480/bpm,1e-12);
  assert.notDeepEqual(a.events.map(x=>[x.when,x.mark]),b.events.map(x=>[x.when,x.mark]));
  for(const plan of [a,b])for(const e of plan.events)near(e.when,(e.cycle*16+e.i)*30/bpm,1e-12);
 }
 const orders=new Set();
 for(let i=0;i<4;i++)for(let j=0;j<3;j++)for(let k=0;k<2;k++){
  const a=[(i+.5)/4,(j+.5)/3,(k+.5)/2],r=M.orderTrials(()=>a.shift());
  assert.deepEqual(r.slice().sort(),[0,1,2,3]);orders.add(r.join(','));
 }
 assert.equal(orders.size,24);
 assert.equal(M.transport(Array(16),84),null);
 return {out,hiddenForms:forms,orderPermutations:orders.size,sparseTransportAccepted:false};
}
const server=createServer(async(req,res)=>{
 if(['/favicon.ico','/assets/overtone.svg'].includes(req.url))return void res.writeHead(204).end();
 if(!allowed.has(req.url))return void res.writeHead(404).end();
 try{const body=await readFile(join(root,req.url));res.writeHead(200,{'content-type':{'.css':'text/css','.js':'text/javascript','.html':'text/html'}[extname(req.url)]+'; charset=utf-8'}).end(body);}catch(e){res.end(String(e));}
});
async function scene(cx,origin,{quiet=false}={}){
 const p=await cx.newPage();p.setDefaultTimeout(11000);const errors=[],requests=[];
 p.on('pageerror',e=>errors.push(String(e)));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();requests.push(u.origin);return r.abort();});
 await p.addInitScript(noAudio=>{
  window.ev={osc:[],trusted:[]};
  window.addEventListener('pointerup',e=>{if(e.target.id==='iq-canvas')ev.trusted.push([e.isTrusted,e.pointerType]);},true);
  if(noAudio){HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;return;}
  const old=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop,buffer=AudioBufferSourceNode.prototype.start,bufferStop=AudioBufferSourceNode.prototype.stop,ref=new WeakMap();
  const log=(node,t,kind)=>{if(node.context instanceof AudioContext){const r={kind,t};ev.osc.push(r);ref.set(node,r);}};
  OscillatorNode.prototype.start=function(t){log(this,t,'osc');return old.apply(this,arguments);};
  AudioBufferSourceNode.prototype.start=function(t){log(this,t,'noise');return buffer.apply(this,arguments);};
  OscillatorNode.prototype.stop=function(t){const n=ref.get(this);if(n&&n.off===undefined)n.off=t;return stop.apply(this,arguments);};
  AudioBufferSourceNode.prototype.stop=function(t){const n=ref.get(this);if(n&&n.off===undefined)n.off=t;return bufferStop.apply(this,arguments);};
 },quiet);
 await p.goto(origin+room);await $(p,'slot').locator('option').nth(15).waitFor({state:'attached'});
 return {p,errors,requests};
}
async function readySnap(p){
 await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 const d=await p.evaluate(()=>({pix:document.querySelector('#iq-canvas').toDataURL(),title:document.querySelector('#iq-title').textContent,
  desc:document.querySelector('#iq-info').textContent,draft:document.querySelector('#iq-text').textContent,quiet:document.querySelector('#iq-study-text').textContent,
  feedback:document.querySelector('#iq-errors').textContent}));
 d.pix=createHash('sha256').update(d.pix).digest('hex');return d;
}
async function set(p,i,kind){await $(p,'slot').selectOption(String(i));await $(p,kind?'place-'+kind:'clear-slot').press('Enter');}
async function enter(p,id,extras=[]){
 await $(p,'reset').press('Enter');const seq=original(id);for(let i=0;i<16;i++)if(seq[i])await set(p,i,seq[i]);
 for(const i of extras)await set(p,i-1,'ornament');await $(p,'choice').selectOption(id);
}
async function grade(p,yes,kind){await $(p,'grade').press('Enter');assert.equal(await $(p,'result').getAttribute('data-pass'),String(yes));if(kind)assert.equal(await $(p,'result').getAttribute('data-mode'),kind);}
async function projectedHit(p,type,i=0){
 const c=$(p,'canvas');await c.scrollIntoViewIfNeeded();
 const xy=await p.evaluate(async({type,i})=>{
  const {courtLayout}=await import('/src/iqa-cycle-courtyard-scene.js'),r=document.querySelector('#iq-canvas').getBoundingClientRect(),g=courtLayout(r.width,r.height);
  const q=type==='slot'?g.points[i]:type==='dum'?{x:g.cx,y:g.cy}:{x:g.cx,y:g.cy-g.dy*.85};return{x:r.x+q.x,y:r.y+q.y};
 },{type,i});await p.touchscreen.tap(xy.x,xy.y);
}
async function mobile(browser,origin){
 const ctx=await browser.newContext({viewport:{width:320,height:720},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 const {p,errors,requests}=await scene(ctx,origin);
 try{
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);assert.equal(await $(p,'transfer').isDisabled(),true);
  assert.deepEqual(await p.evaluate(()=>ev.osc),[]);
  await projectedHit(p,'slot',2);await projectedHit(p,'dum');assert.match(await $(p,'position').textContent(),/第 3 格 · dum/);
  await projectedHit(p,'slot',6);await projectedHit(p,'tak');assert.match(await $(p,'position').textContent(),/第 7 格 · tak/);
  await enter(p,'masmudi');await $(p,'choice').selectOption('wahda');await grade(p,false,'draft-input');assert.ok(await $(p,'transfer').isDisabled());
  await $(p,'choice').selectOption('masmudi');await grade(p,true,'draft-input');await $(p,'transfer').press('Enter');
  const pre=await readySnap(p);assert.match(pre.title,/独立试奏 1$/);assert.doesNotMatch(pre.title+' '+pre.desc,/Masmudi Kabir|Wahda Kabira|مصمودي|وحدة/g);assert.equal(pre.quiet,'');assert.equal(pre.feedback,'');
  await $(p,'reference').click();await p.waitForFunction(()=>ev.osc.length>0);
  await p.waitForTimeout(1750);assert.deepEqual(await readySnap(p),pre);
  const events=await p.evaluate(()=>ev.osc);const groups=Array.from(new Set(events.map(x=>x.t))).sort((a,b)=>a-b),t0=groups[0];
  const tempo=Number(pre.desc.match(/(\d+) BPM/)?.[1]),actual=groups.map(t=>Math.round((t-t0)*tempo/30));
  const recorded=hidden.filter(r=>r.bpm===tempo).find(r=>{
   const on=original(r.id).flatMap((x,i)=>x||r.extra.includes(i+1)?[i]:[]);
   return JSON.stringify(actual)===JSON.stringify([0,2,...[0,1,2].flatMap(c=>on.map(i=>4+c*16+i))]);
  });
  assert.ok(recorded,JSON.stringify({tempo,actual}));const id=recorded.id,details=witnesses[id];
  await $(p,'stop').press('Enter');assert.equal(await $(p,'stop').isDisabled(),true);assert.equal(await p.evaluate(()=>document.activeElement.id),'iq-reference');
  const sameCountFree=original(id).findIndex((x,i)=>!x&&!details.ornaments[0].includes(i+1));
  await enter(p,id,details.ornaments[0]);await set(p,details.tak[0]-1,'');await set(p,sameCountFree,'tak');await grade(p,false,'draft-input');
  assert.match(await $(p,'errors').textContent(),/2 个主击或留白/);assert.doesNotMatch(await $(p,'errors').textContent(),/第 \d+ 格/);
  await enter(p,id,details.ornaments[0]);await grade(p,true,'draft-input');
  await enter(p,id,details.ornaments[1]);await grade(p,true,'draft-input');
  let naturalReference=false;
  if(process.env.QA_COMPLETE_REFERENCE==='1'){
   await $(p,'reference').press('Enter');await p.waitForFunction(()=>document.querySelector('#iq-audio').textContent==='独立试奏 播放结束。',null,{timeout:23000});
   await grade(p,true,'played-reference');naturalReference=true;
  }
  assert.ok((await p.evaluate(()=>ev.trusted)).every(r=>r[0]&&r[1]==='touch'));
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  if(out){await mkdir(out,{recursive:true});await p.screenshot({path:join(out,'iqa-blind-mobile.png'),fullPage:true});}
  return {trustedProjectedActions:(await p.evaluate(()=>ev.trusted)).length,blindCanvasUnchanged:true,publicPreGrade:'no reference positions or identity',identifiedByExactOscillatorTiming:{name:recorded.name,tempo,actual},naturalReference,wrongSameCountRejected:true,twoDifferentDecoratedAnswers:true};
 }finally{await ctx.close();}
}
async function native(browser,origin){
 const ctx=await browser.newContext({viewport:{width:320,height:680},reducedMotion:'reduce'});
 const {p,errors,requests}=await scene(ctx,origin,{quiet:true});
 try{
  assert.ok(await $(p,'fallback').isVisible());assert.equal(await $(p,'canvas').isVisible(),false);
  await $(p,'reference').press('Enter');await p.waitForFunction(()=>document.querySelector('#iq-audio').textContent.includes('声音不可用'));
  await $(p,'muted').press('Space');await $(p,'reference').press('Enter');assert.match(await $(p,'audio').textContent(),/未启用声音/);
  for(let round=0;round<2;round++){
   assert.equal(await $(p,'study-text').textContent(),'');const summary=$(p,'study').locator('summary');await summary.press('Enter');
   await $(p,'study-text').locator('p').waitFor({state:'visible'});const plain=await $(p,'study-text').textContent(),id=plain.includes('Wahda Kabira')?'wahda':'masmudi';
   if(!round)assert.equal(id,'masmudi');
   for(const k of ['dum','tak'])assert.deepEqual(Array.from(plain.matchAll(new RegExp('(?:^|[^0-9])(\\d+) '+k,'g')),m=>Number(m[1])),witnesses[id][k]);
   await summary.press('Enter');await p.waitForFunction(()=>document.querySelector('#iq-study-text').textContent==='');
   await enter(p,id,witnesses[id].ornaments[0]);await grade(p,true,'notation');
   if(!round)await $(p,'transfer').press('Enter');
  }
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);return {noCanvas:true,noAudio:true,sourceOnlyOnOptIn:true,readingsRemovedOnClose:true,notationReceiptPreserved:true};
 }finally{await ctx.close();}
}
async function pcm(p){
 return p.evaluate(async()=>{
  const M=await import('/src/iqa-cycle-courtyard-model.js'),A=await import('/src/iqa-cycle-courtyard-audio.js');
  const sr=48000,offset=.057;
  async function render(plan){const ctx=new OfflineAudioContext(1,Math.ceil(sr*(offset+plan.duration+.12)),sr);
   const graph=A.renderIqa(ctx,plan,offset);const buff=await ctx.startRendering();graph.dispose();return buff.getChannelData(0);}
  function window(w,a,b){const lo=Math.ceil(a*sr),hi=Math.min(w.length,Math.ceil(b*sr));let q=0,max=0;for(let i=lo;i<hi;i++){q+=w[i]*w[i];max=Math.max(max,Math.abs(w[i]));}return{rms:Math.sqrt(q/(hi-lo)),max};}
  function spectral(w,count=8192){
   const N=count,lo=Math.round(offset*sr),re=new Float64Array(N),im=new Float64Array(N);
   for(let i=0,j=0;i<N;i++){
    re[j]=(w[lo+i]??0)*Math.min(1,i/100);let bit=N>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;
   }
   for(let n=2;n<=N;n*=2){
    for(let start=0;start<N;start+=n)for(let k=0;k<n/2;k++){
     const a=start+k,b=a+n/2,theta=-2*Math.PI*k/n,co=Math.cos(theta),si=Math.sin(theta),x=re[b]*co-im[b]*si,y=re[b]*si+im[b]*co;
     re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y;
    }
   }
   let energy=0,moment=0,low=0,high=0,pk={hz:0,p:0};
   for(let i=1;i<=N/2;i++){
    const hz=i*sr/N,p=re[i]*re[i]+im[i]*im[i];energy+=p;moment+=hz*p;
    if(hz<250)low+=p;if(hz>1800)high+=p;if(p>pk.p)pk={hz,p};
   }
   return {centroid:moment/energy,low:low/energy,high:high/energy,peak:pk.hz};
  }
  const marks={};
  for(const k of ['dum','tak','ornament']){
   const w=await render({duration:.42,events:[{mark:k,when:0}]});
   marks[k]={early:window(w,offset+.003,offset+.055),whole:window(w,offset,offset+.16),late:window(w,offset+.065,offset+.135),
    after:window(w,offset+.155,offset+.40),spectrum:spectral(w)};
  }
  const results=[];
  for(const f of M.FORMS){
   const seq=M.projected(M.PATTERNS[f.p],f.add),plan=M.transport(seq,f.tempo,3,{count:4}),w=await render(plan),click=plan.events.filter(e=>e.mark==='click');
   const expected=plan.events.filter(e=>e.mark!=='click');
   const heard=[];let quiet=0,unplanned=0;
   for(let cycle=0;cycle<3;cycle++){
    const found=[];
    for(let i=0;i<16;i++){
     const t=offset+(4+cycle*16+i)*plan.step,z=window(w,t+.002,t+.064);
     if(z.max>1e-6)found.push(i+1);else quiet++;
     if(seq[i]===''&&window(w,t,t+plan.step).max!==0)unplanned++;
    }
    heard.push(found);
   }
   results.push({id:f.id,p:f.p,tempo:f.tempo,period:16*plan.step,click:click.map(e=>e.when),expectedHits:expected.length,perCycle:heard,quiet,unplanned});
  }
  return {sampleRate:sr,marks,results};
 });
}
const serial=(k,v)=>typeof v==='number'&&v!==0?Number(v.toPrecision(10)):v;
(async()=>{
 const M=await import(pathToFileURL(join(root,stem+'-model.js')).href);const report={model:modelProof(M)};
 if(process.env.QA_MODEL_ONLY!=='1'){
  let api;try{api=require('playwright');}catch{api=require('playwright-core');}
  server.listen(0,'127.0.0.1');await once(server,'listening');const origin=`http://127.0.0.1:${server.address().port}`;
  let browser;
  try{
   browser=await api.chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
   const audioTest=async()=>{const cx=await browser.newContext();try{const p=await cx.newPage();await p.goto(origin+room);return await pcm(p);}finally{await cx.close();}};
   [report.mobile,report.native,report.pcm]=await Promise.all([mobile(browser,origin),native(browser,origin),audioTest()]);
   const marks=report.pcm.marks;assert.ok(marks.dum.spectrum.low>.82);assert.ok(marks.tak.spectrum.high>.15);assert.ok(marks.dum.spectrum.centroid<marks.tak.spectrum.centroid*.25);
   assert.ok(marks.tak.late.max===0&&marks.dum.late.max>.001);assert.ok(marks.ornament.early.rms<marks.tak.early.rms*.60&&marks.ornament.early.rms<marks.dum.early.rms*.60);
   assert.ok(Object.values(marks).every(o=>o.after.max===0));
   report.pcm.ornamentDarkness=marks.ornament.spectrum.centroid<marks.tak.spectrum.centroid?'darker-than-tak':'not-darker-than-tak; softer-only';
   for(const test of report.pcm.results){
    const model=report.model.hiddenForms.find(n=>n.id===test.id),base=original(test.p),expected=base.flatMap((v,i)=>v||model.add.includes(i+1)?[i+1]:[]);
    assert.deepEqual(test.perCycle,[expected,expected,expected]);assert.equal(test.expectedHits,24);assert.equal(test.quiet,24);assert.equal(test.unplanned,0);
   }
  }finally{await browser?.close();if(server.listening)await new Promise(done=>server.close(done));}
 }
 const summary=JSON.stringify(report,serial,2)+'\n';if(out){await mkdir(out,{recursive:true});await writeFile(join(out,'M180-iqa-independent.json'),summary);}process.stdout.write(summary);
})().catch(e=>{console.error(e);process.exitCode=1;});
