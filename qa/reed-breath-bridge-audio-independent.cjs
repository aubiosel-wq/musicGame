// QA-only dependency: Playwright (or playwright-core + BROWSER_EXECUTABLE).
// Optional QA_SOURCE_ROOT=<checkout/dist>, QA_MODEL_ONLY=1, QA_CAPTURE_DIR=<private out>.
const assert=require('node:assert/strict');
const {readFile,mkdir,writeFile}=require('node:fs/promises');
const {resolve,join}=require('node:path'),{pathToFileURL}=require('node:url');
const {createServer}=require('node:http'),{once}=require('node:events');
const root=resolve(process.env.QA_SOURCE_ROOT||resolve(__dirname,'..'));
const output=process.env.QA_CAPTURE_DIR&&resolve(process.env.QA_CAPTURE_DIR);
const source='/src/reed-breath-bridge-';
const own={
 guide:{valid:[[6,23],[9,26]],alternative:[[9,25],[6,27]],mutual:[[6,23],[6,26]],hole:[6,8],alternateWindows:[[1,6,8,65],[0,9,11,64]],counts:[7,6]},
 transfer:{valid:[[3,14,32],[6,12,34]],alternative:[[10,21,34],[8,19,36]],mutual:[[3,14,32],[6,14,34]],hole:[14,16],alternateWindows:[[1,3,5,67],[0,6,8,70]],counts:[476,6]},
};
const pureHz=m=>440*Math.exp(Math.log(2)*(m-69)/12);
const near=(a,b,t,msg)=>assert.ok(Math.abs(a-b)<=t,`${msg||'Expected approximate'}: ${a} vs ${b} ±${t}`);
const serial=(k,v)=>typeof v==='number'&&v!==0?Number(v.toPrecision(10)):v;
function combos(values,n,from=0){
 if(n===0)return [[]];
 return values.slice(from).flatMap((v,i)=>combos(values,n-1,from+i+1).map(t=>[v,...t]));
}
function inPair(a,t){return a.includes(t)||a.includes(t-1);}
function oracle(r,j,d){
 const [a,b,need,limit]=r.phrases[j],ticks=Array.from({length:b-a},(_,t)=>a+t);
 if(d.some(g=>g.length!==need||g.some(n=>n<=a||n+2>=b)||g.some((n,i)=>i>0&&n-g[i-1]<=2)))return false;
 if(ticks.some(t=>inPair(d[0],t)&&inPair(d[1],t)))return false;
 return d.every((g,i)=>!r.protectedTicks[i].some(t=>inPair(g,t))&&
  !ticks.map(t=>inPair(g,t)?'0':'1').join('').split('0').some(run=>run.length>limit));
}
function draftWith(r,base,j,a,b){
 return base.map((old,i)=>[...old.filter(t=>t<r.phrases[j][0]||t>=r.phrases[j][1]),...(i?b:a)].sort((x,y)=>x-y));
}
function crosscheckModel(M){
 const out={};
 for(const [id,d] of Object.entries(own)){
  const r=M.ROUNDS[id],legal=[];let considered=0;
  assert.equal(M.BREATH,2);
  for(const [j,[a,b,k]] of r.phrases.entries()){
   const options=combos(Array.from({length:b-a-3},(_,t)=>a+1+t),k);let pass=0;
   for(const x of options)for(const y of options){
    const plan=draftWith(r,d.valid,j,x,y);const mathematical=oracle(r,j,[x,y]);
    assert.equal(M.assess(r,plan).pass,mathematical,JSON.stringify({id,j,x,y}));
    pass+=Number(mathematical);considered++;
   }
   legal.push(pass);
  }
  assert.deepEqual(legal,d.counts);
  for(const plan of [d.valid,d.alternative])assert.equal(M.assess(r,plan).pass,true);
  assert.notDeepEqual(d.valid,d.alternative);
  assert.deepEqual(M.assess(r,d.mutual).issues.map(x=>[x.code,x.t]),Array.from({length:2},(_,i)=>['hole',d.hole[0]+i]));
  const swapped=M.assess(r,[d.valid[1],d.valid[0]]);
  assert.equal(swapped.pass,false);assert.ok(swapped.issues.some(x=>x.code==='exposed'));
  assert.ok(!swapped.issues.some(x=>x.code==='hole'));
  assert.ok(M.assess(r,[[...d.valid[0],r.shared[0]],d.valid[1]]).issues.some(x=>x.code==='slot'));
  assert.ok(M.assess(r,[[d.valid[0][0],...d.valid[0]],d.valid[1]]).issues.some(x=>x.code==='self-gap'));
  for(const draft of [d.valid,d.alternative,d.mutual])for(const solo of [null,0,1]){
   const sc=M.schedule(r,draft,solo);
   for(let t=0;t<r.end;t++){
    const midi=r.pitches.find(([a,b])=>a<=t&&t<b)?.[2]??null;
    for(let i=0;i<2;i++){
     const at=sc.segments.filter(n=>n.i===i&&n.from<=t&&t<n.to);
     const number=(midi!==null&&!inPair(draft[i],t)&&(solo===null||solo===i))?1:0;
     assert.equal(at.length,number);if(number)assert.equal(at[0].midi,midi);
    }
   }
   for(const n of sc.segments){
    near(n.when,n.from*r.step,1e-10);near(n.stop,n.to*r.step,1e-10);
    assert.equal(sc.segments.some(m=>m.i===n.i&&m.from===n.to&&m.midi===n.midi),false);
   }
  }
  out[id]={considered,perPhrasePass:legal,wholeScorePass:legal.reduce((a,b)=>a*b,1),examples:[d.valid,d.alternative],mutual:d.mutual,swappedProtectedExposures:swapped.issues.filter(x=>x.code==='exposed').length};
 }
 return out;
}
const minimal=`<!doctype html><meta charset=utf-8><title>Reed bridge audio QA</title><button id=go>Start</button><button id=stop>Stop</button><script type=module>
 import {reedBridgeAudio} from '/src/reed-breath-bridge-audio.js';
 window.gesture={trusted:false,status:'idle',ended:0};
 const sound=reedBridgeAudio();
 document.querySelector('#go').onclick=async(e)=>{
  const g=window.gesture;g.trusted=e.isTrusted;g.status='starting';
  const plan={duration:.30,step:.30,segments:[{i:0,midi:60,from:0,to:1,when:0,stop:.30}]};
  try{g.receipt=await sound.play(plan,()=>{g.ended++;g.status='ended';});if(g.receipt)g.status='playing';}
  catch(e){g.status='failed';g.error=String(e);}
 };
 document.querySelector('#stop').onclick=()=>{sound.stop();window.gesture.status='stopped';};
</script>`;
async function browserProof(){
 let pw;try{pw=require('playwright');}catch{pw=require('playwright-core');}
 const server=createServer(async(req,res)=>{
  try{
   if(req.url==='/')return void res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(minimal);
   if(req.url==='/favicon.ico')return void res.writeHead(204).end();
   if(![source+'model.js',source+'audio.js'].includes(req.url))return void res.writeHead(404).end();
   const body=await readFile(join(root,req.url));res.writeHead(200,{'content-type':'text/javascript; charset=utf-8'}).end(body);
  }catch(e){res.writeHead(500).end(String(e));}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');const origin=`http://127.0.0.1:${server.address().port}`;
 let browser;
 try{
  browser=await pw.chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const page=await browser.newPage(),errors=[],foreign=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',request=>{const o=new URL(request.request().url()).origin;if(o===origin)return request.continue();foreign.push(o);return request.abort();});
  await page.addInitScript(()=>{const start=OscillatorNode.prototype.start;window.live=[];OscillatorNode.prototype.start=function(t){if(this.context instanceof AudioContext)live.push([this.frequency.value,t]);return start.apply(this,arguments);};});
  await page.goto(origin);await page.waitForFunction(()=>window.gesture);
  assert.deepEqual(await page.evaluate(()=>live),[]);
  await page.locator('#go').click();await page.waitForFunction(()=>gesture.status==='playing');
  const live=await page.evaluate(()=>({trusted:gesture.trusted,clock:gesture.receipt.elapsed(),starts:live}));
  assert.equal(live.trusted,true);assert.ok(live.clock>=0&&live.clock<=.30);assert.equal(live.starts.length,5);
  near(live.starts[0][0],pureHz(60),.000025);assert.equal(new Set(live.starts.map(n=>n[1])).size,1);
  await page.locator('#stop').click();await page.waitForTimeout(450);
  assert.deepEqual(await page.evaluate(()=>[gesture.status,gesture.ended]),['stopped',0]);
  await page.locator('#go').press('Enter');await page.waitForFunction(()=>gesture.status==='ended');
  assert.deepEqual(await page.evaluate(()=>[gesture.trusted,gesture.ended,gesture.receipt.elapsed()]),[true,1,.30]);
  const data=await page.evaluate(async({own})=>{
   const {ROUNDS,schedule}=await import('/src/reed-breath-bridge-model.js');
   const {renderReedPlan,reedBridgeAudio}=await import('/src/reed-breath-bridge-audio.js');
   const adjusted=.077,sr=48000;
   const hz=m=>440*Math.exp(Math.log(2)*(m-69)/12);
   function analyze(buffer,a,b){
    const l=buffer.getChannelData(0),r=buffer.getChannelData(1),lo=Math.max(0,Math.ceil(a*sr)),hi=Math.min(l.length,Math.ceil(b*sr));
    let energy=0,max=0,count=0;for(let i=lo;i<hi;i++){
     energy+=(l[i]*l[i]+r[i]*r[i])/2;max=Math.max(max,Math.abs(l[i]),Math.abs(r[i]));count++;
    }
    return {rms:Math.sqrt(energy/count),max,count};
   }
   function frequencyPower(buffer,f,a,b){
    const lo=Math.ceil(a*sr),hi=Math.ceil(b*sr),l=buffer.getChannelData(0),r=buffer.getChannelData(1);
    let re=0,im=0,sum=0;
    for(let i=lo;i<hi;i++){
     const win=.5-.5*Math.cos(2*Math.PI*(i-lo)/(hi-lo)),v=(l[i]+r[i])*.5*win,t=2*Math.PI*f*i/sr;
     re+=Math.cos(t)*v;im+=Math.sin(t)*v;sum+=win;
    }
    return 2*Math.hypot(re,im)/sum;
   }
   function diff(a,b,c=null){let max=0,energy=0;for(let ch=0;ch<2;ch++){
    const A=a.getChannelData(ch),B=b.getChannelData(ch),C=c?.getChannelData(ch);
    for(let i=0;i<A.length;i++){const d=Math.abs(A[i]-B[i]-(C?.[i]??0));max=Math.max(max,d);energy+=d*d;}
   }return{max,rms:Math.sqrt(energy/(2*a.length))};}
   async function render(plan){
    const off=new OfflineAudioContext(2,Math.ceil((adjusted+plan.duration+.13)*sr),sr),nodes=[];
    const osc=off.createOscillator.bind(off);
    off.createOscillator=()=>{const node=osc(),on=node.start.bind(node),stop=node.stop.bind(node),note={};
     node.start=t=>{Object.assign(note,{f:node.frequency.value,on:t});nodes.push(note);return on(t);};
     node.stop=t=>{note.off=t;return stop(t);};return node;};
    const graph=renderReedPlan(off,plan,adjusted);const buffer=await off.startRendering();graph.disconnect();
    return {buffer,nodes};
   }
   const all={};
   for(const [id,fixture] of Object.entries(own)){
    const r=ROUNDS[id],plan=schedule(r,fixture.valid),segment=(x,y)=>[adjusted+x*r.step,adjusted+y*r.step];
    const scrub=(f,x,y)=>analyze(f.buffer,...segment(x,y));
    const [valid,alternative,wrong,soloA,soloB]=await Promise.all([
     render(plan),render(schedule(r,fixture.alternative)),render(schedule(r,fixture.mutual)),
     render(schedule(r,fixture.valid,0)),render(schedule(r,fixture.valid,1)),
    ]);
    const solos=[soloA,soloB],soloAWithOtherChange=await render(schedule(r,fixture.mutual,0));
    const byPlan={valid,alternative,wrong,soloA,soloB};
    const originalRest=Object.fromEntries(Object.entries(byPlan).map(([k,x])=>[k,scrub(x,...r.shared)]));
    const alternateWindows=fixture.alternateWindows.map(([s,x,y,midi])=>{
     const b=solos[s].buffer,[a,bEnd]=segment(x,y),tuned=hz(midi);
     const before=frequencyPower(b,tuned,a-.11,a-.025),after=frequencyPower(b,tuned,a+.06,a+.22);
     const neighbour=Math.max(frequencyPower(b,tuned/1.059463,a+.06,a+.22),frequencyPower(b,tuned*1.059463,a+.06,a+.22));
     const trig=solos[s].nodes.filter(n=>n.on<a&&n.off>=bEnd-1e-12&&Math.abs(n.f-tuned)<.00003);
     return{s,midi,frequency:tuned,before,after,neighbour,heldNodes:trig.length,silencedOther:scrub(solos[1-s],x,y),full:scrub(valid,x,y)};
    });
    const f0=hz(r.pitches[0][2]),firstA=adjusted+.105,firstB=adjusted+r.step*.78;
    let spectral=solos.map(({buffer})=>{
     const f=frequencyPower(buffer,f0,firstA,firstB),third=frequencyPower(buffer,3*f0,firstA,firstB),fifth=frequencyPower(buffer,5*f0,firstA,firstB);
     return {fundamental:f,third:third/f,fifth:fifth/f};
    });
    const scheduled=Object.entries(byPlan).map(([label,{nodes}])=>{
     const p=label==='valid'?plan:schedule(r,label==='alternative'?fixture.alternative:label==='wrong'?fixture.mutual:fixture.valid,label==='soloA'?0:label==='soloB'?1:null);
     const original=nodes.length===5*p.segments.length&&p.segments.every((n,i)=>{
      const group=nodes.slice(i*5,(i+1)*5),f=hz(n.midi);
      return Math.abs(group[0].f-f)<.00003&&group.every(q=>Math.abs(q.on-(n.when+adjusted))<1e-11&&Math.abs(q.off-(n.stop+adjusted))<1e-11);
     });
     return {label,graphWindows:original,oscillators:nodes.length};
    });
    const initial=analyze(soloA.buffer,adjusted,adjusted+.005),sustain=analyze(soloA.buffer,adjusted+.12,adjusted+.165);
    const closing=adjusted+plan.segments[0].stop,tail=analyze(soloA.buffer,closing-.005,closing);
    all[id]={originalRest,matchedPositive:scrub(valid,...fixture.hole),falseSharedBreath:scrub(wrong,...fixture.hole),
     alternatePositive:scrub(alternative,...fixture.hole),alternateWindows,scheduled,spectral,
     stemSum:diff(valid.buffer,soloA.buffer,soloB.buffer),unchangedIsolatedS1:diff(soloA.buffer,soloAWithOtherChange.buffer),
     beforeTheScore:analyze(valid.buffer,0,adjusted),afterTheScore:analyze(valid.buffer,adjusted+plan.duration,valid.buffer.duration),
     envelope:{initial,sustain,tail}};
   }
   let allow;const pending=new Promise(r=>{allow=r;});let touched=0;
   const fake={state:'suspended',resume:async()=>{await pending;fake.state='running';},createGain(){touched++;throw Error('canceled graph must not begin');}};
   const transport=reedBridgeAudio(()=>fake);
   const stale=transport.play({duration:.3,segments:[{i:0,midi:60,when:0,stop:.3}]});transport.stop();allow();
   const canceled=await stale;
   let reject;const refused=new Promise((_,rejectIt)=>{reject=rejectIt;});
   const rejected=reedBridgeAudio(()=>({...fake,state:'suspended',resume:()=>refused}));
   const rejectedLater=rejected.play({duration:.3,segments:[{i:0,midi:60,when:0,stop:.3}]});
   rejected.stop();reject(new Error('Late denied resume'));const canceledRejection=await rejectedLater;
   return {all,pendingResumeCancellation:{canceled,canceledRejection,touched}};
  },{own});
  assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);
  assert.deepEqual(data.pendingResumeCancellation,{canceled:false,canceledRejection:false,touched:0});
  for(const [id,o] of Object.entries(data.all)){
   assert.ok(Object.values(o.originalRest).every(x=>x.max===0&&x.count>20000),id);
   assert.equal(o.falseSharedBreath.max,0);assert.ok(o.matchedPositive.rms>.022,JSON.stringify(o.matchedPositive));
   assert.ok(o.alternatePositive.rms>.022);
   assert.ok(o.alternateWindows.every(x=>x.heldNodes===1&&x.silencedOther.max===0&&x.full.rms>.022),JSON.stringify(o.alternateWindows));
   assert.ok(o.alternateWindows.every(x=>x.before>.025&&x.after>.025&&x.after>x.neighbour*2),JSON.stringify(o.alternateWindows));
   assert.ok(o.scheduled.every(s=>s.graphWindows));
   assert.ok(o.stemSum.max<.000001&&o.unchangedIsolatedS1.max<.000001);
   assert.equal(o.beforeTheScore.max,0);assert.equal(o.afterTheScore.max,0);
   assert.ok(o.envelope.initial.rms<o.envelope.sustain.rms*.20&&o.envelope.tail.rms<o.envelope.sustain.rms*.20);
   near(o.spectral[0].third,.36,.008);near(o.spectral[1].third,.235,.008);
   near(o.spectral[0].fifth,.14,.008);near(o.spectral[1].fifth,.105,.008);
  }
  return {sampleRate:48000,trustedTransport:live,pendingResumeCancellation:data.pendingResumeCancellation,pcm:data.all};
 }finally{await browser?.close();if(server.listening)await new Promise(done=>server.close(done));}
}
(async()=>{
 const M=await import(pathToFileURL(join(root,source+'model.js')).href);
 const result={model:crosscheckModel(M)};
 if(process.env.QA_MODEL_ONLY!=='1')Object.assign(result,await browserProof());
 const report=JSON.stringify(result,serial,2)+'\n';
 if(output){await mkdir(output,{recursive:true});await writeFile(join(output,'reed-breath-bridge-audio.json'),report);}
 process.stdout.write(report);
})().catch(e=>{console.error(e);process.exitCode=1;});
