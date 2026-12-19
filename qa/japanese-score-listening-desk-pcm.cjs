'use strict';
const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium', port=Number(process.env.QA_PORT||6589), base='http://127.0.0.1:'+port;
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),env:{...process.env,PORT:String(port)},stdio:'ignore'});
 let browser;
 try{
  for(let i=0;i<140;i++){
   if(await fetch(base+'/').then(r=>r.ok).catch(()=>false))break;
   if(i===139)throw Error('Local fixture server unavailable');
   await new Promise(r=>setTimeout(r,50));
  }
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const page=await browser.newPage(), bad=[];
  page.on('pageerror',e=>bad.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  await page.goto(base+'/japanese-score-listening-desk.html');
  const results=await page.evaluate(async()=>{
   const m=await import('/src/japanese-score-listening-desk-model.js'), a=await import('/src/japanese-score-listening-desk-audio.js');
   const rate=48000, render=async(plan,events=plan.events)=>{
    const c=new OfflineAudioContext(2,Math.ceil((plan.durationMs+60)*rate/1000),rate);
    a.renderJapaneseScoreDesk(c,{...plan,events}); const f=await c.startRendering();
    return [f.getChannelData(0),f.getChannelData(1)];
   };
   function range(x,start,end){
    const p=start*48,q=end*48;
    return x.map(ch=>{let peak=0,energy=0;for(let i=p;i<q;i++){peak=Math.max(peak,Math.abs(ch[i]));energy+=ch[i]**2;}return {peak,rms:Math.sqrt(energy/(q-p))};});
   }
   function maxAbs(parts, sign){
    let max=0;
    for(let c=0;c<2;c++)for(let i=0;i<parts[0][c].length;i++){
     let sample=0;for(let j=0;j<parts.length;j++)sample+=parts[j][c][i]*sign[j];
     max=Math.max(max,Math.abs(sample));
    }
    return max;
   }
   const out=[];
   for(const [id,target] of [['guide',[1950,2070]],['transfer',[2050,2190]]]){
    let d=m.emptyDraft(id);
    const ts=m.getStudy(id).targetSeats;
    for(const [slot,value] of Object.entries(ts))d=m.update(id,d,{kind:'seat',slot,value});
    const ap=m.auditionPlan(id,d,'a-full'),bp=m.auditionPlan(id,d,'b-full'),cp=m.auditionPlan(id,d,'b-without-bed');
    const aPluck=ap.events.filter(e=>e.stem==='pluck'),bPluck=bp.events.filter(e=>e.stem==='pluck');
    const bed=bp.events.filter(e=>e.stem==='bed'),line=bp.events.filter(e=>e.stem==='line');
    const [A,B,C,P,H,L]=await Promise.all([render(ap),render(bp),render(cp),render(bp,bPluck),render(bp,bed),render(bp,line)]);
    const flipped=m.update(id,d,{kind:'seat',slot:'line',value:Object.values(ts).find(v=>v!==ts.line)});
    const rev=m.auditionPlan(id,flipped,'b-full');
    const revL=await render(rev,rev.events.filter(e=>e.stem==='line'));
    out.push({id,scopes:[ap,bp,cp].map(t=>t.events.length),A:range(A,...target),B:range(B,...target),C:range(C,...target),
     samePluck:maxAbs([A,P],[1,-1]),onlyBedDelta:maxAbs([B,C,H],[1,-1,-1]),
     line:range(L,...target).map(v=>v.rms),reversedLine:range(revL,...target).map(v=>v.rms),
     literalMatchedPluck:id==='transfer'?aPluck.find(e=>e.atMs===1995):null});
   }
   return out;
  });
  assert.deepEqual(bad,[]);
  const [guide,transfer]=results,pair=(q,k)=>q[k].map(a=>a.peak);
  assert.deepEqual(guide.scopes,[5,15,9]);assert.deepEqual(transfer.scopes,[5,19,10]);
  assert.deepEqual(pair(guide,'A'),[0,0]);
  assert.ok(pair(transfer,'A').every(v=>v>.025),'matched pluck still heard by itself');
  for(const q of results){
   assert.equal(q.samePluck,0);assert.ok(q.onlyBedDelta<1e-6,'B-minus removes only bed');
   assert.ok(pair(q,'B').every(v=>v>.04));assert.ok(pair(q,'C').every(v=>v>.015),'control stays audible');
   assert.ok((q.line[0]-q.line[1])*(q.reversedLine[0]-q.reversedLine[1])<-.000015,'seat alters actual stereo');
  }
  assert.deepEqual(transfer.literalMatchedPluck,{id:'p3',stem:'pluck',midi:63,atMs:1995,durationMs:265,gain:.132,pan:0});
  console.log(JSON.stringify({engine,version:browser.version(),rate:48000,results,externalAudioTested:false,physicalAcceptance:false}));
 }finally{
  if(browser)await browser.close();
  if(server.exitCode===null){server.kill();await once(server,'exit');}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
