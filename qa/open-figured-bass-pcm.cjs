'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49092);
const base='http://127.0.0.1:'+port;
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>120)throw Error('local app did not start');await new Promise(r=>setTimeout(r,40));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage();
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.goto(base);
  const receipt=await p.evaluate(async()=>{
   const {getStudy,emptyDraft,update,auditionPlan,grade}=await import('/src/open-figured-bass-model.js');
   const {renderOpenFiguredBass}=await import('/src/open-figured-bass-audio.js');
   const id='guide',hz=m=>440*2**((m-69)/12), slots=['tenor','alto','soprano'];
   const G=[[55,60,64],[55,60,67],[57,62,72],[62,65,71],[55,64,72]];
   const G2=[[52,60,67],[55,60,64],[60,62,69],[59,65,74],[60,64,67]];
   const T=[[50,58,67],[50,58,67],[57,63,69],[60,66,69],[58,67,74]];
   const make=(id,rows)=>rows.reduce((r,line,i)=>line.reduce((d,value,j)=>update(id,d,{type:'pitch',slot:i,part:slots[j],value}),r),emptyDraft(id));
   const g=make(id,G),g2=make(id,G2),cross=make(id,[[55,64,60],...G.slice(1)]),t=make('transfer',T);
   const rate=48000, origin=.100;
   async function render(id,draft,scope){
    const plan=auditionPlan(id,draft,scope);
    const ctx=new OfflineAudioContext(1,Math.round((plan.durationMs+240)*rate/1000),rate);
    const actual=[],factory=ctx.createOscillator.bind(ctx);
    ctx.createOscillator=()=>{
     const osc=factory(),start=osc.start.bind(osc),stop=osc.stop.bind(osc),freq=osc.frequency.setValueAtTime.bind(osc.frequency);
     const event={};actual.push(event);
     osc.start=time=>{start(time);event.at=Math.round(time*rate);event.type=osc.type;};
     osc.stop=time=>{stop(time);event.end=Math.round(time*rate);};
     osc.frequency.setValueAtTime=(hz,time)=>{event.hz=hz;return freq(hz,time);};
     return osc;
    };
    renderOpenFiguredBass(ctx,plan,origin);
    const buffer=await ctx.startRendering(),x=new Float32Array(buffer.length);
    buffer.copyFromChannel(x,0);
    return {x,actual,rate:buffer.sampleRate};
   }
   const captures=[];
   const sparse=update(id,emptyDraft(id),{type:'pitch',slot:2,part:'soprano',value:72});
   for(const [caseId,score,scope] of [
    [id,g,'all'],[id,cross,'all'],[id,g2,'all'],[id,g,'soprano'],[id,cross,'soprano'],
    [id,g2,'alto'],['transfer',t,'tenor'],[id,emptyDraft(id),'soprano'],
    [id,emptyDraft(id),'all'],[id,emptyDraft(id),'bass'],[id,sparse,'soprano'],
    ['transfer',emptyDraft('transfer'),'bass'],
   ])captures.push(await render(caseId,score,scope));
   const [full,foil,alternate,normalS,foilS,normalA,heldT,blankS,blankAll,onlyBass,late,otherBass]=captures;
   const diff=(x,y)=>x.reduce((d,s,i)=>Math.max(d,Math.abs(s-y[i])),0);
   const stats=(x,begin,end)=>{
    let sum=0,max=0;const from=begin*48,to=end*48;
    for(let i=from;i<to;i++){sum+=x[i]**2;max=Math.max(max,Math.abs(x[i]));}
    return {rms:Math.sqrt(sum/(to-from)),max};
   };
   const target=(x,start,end,n)=>{
    let sin=0,cos=0;for(let i=start*48;i<end*48;i++){const p=2*Math.PI*hz(n)*i/rate;sin+=x[i]*Math.sin(p);cos+=x[i]*Math.cos(p);}
    return Math.hypot(sin,cos)/((end-start)*48);
   };
   return {rate:normalS.rate,duration:[getStudy(id).durationMs,getStudy('transfer').durationMs],legal:[g,g2,cross].map(d=>grade(id,d).passed).concat(grade('transfer',t).passed),
    crossingMixResidual:diff(full.x,foil.x),independentDraftResidual:diff(full.x,alternate.x),soloResidual:diff(normalS.x,foilS.x),
    soloTarget:[target(normalS.x,155,475,64),target(normalS.x,155,475,60),target(foilS.x,155,475,60),target(foilS.x,155,475,64)],
    guideAlto:normalA.actual,transferTenor:heldT.actual,guideSoprano:normalS.actual,
    repeated:[stats(normalA.x,697,700),stats(normalA.x,717,745),stats(heldT.x,637,640),stats(heldT.x,657,685)],
    fullNodes:[full.actual.length,foil.actual.length,alternate.actual.length],blankCounts:[blankS.actual.length,blankAll.actual.length,onlyBass.actual.length],
    blankUpper:stats(blankS.x,0,5000).max,sameBass:diff(blankAll.x,onlyBass.x),
    bassNodes:[onlyBass.actual,otherBass.actual],late:[stats(late.x,0,1300).max,stats(late.x,1345,1475).rms,late.actual.length],
    exactSilence:[stats(full.x,0,100).max,stats(full.x,4900,5030).max,stats(heldT.x,3340,3470).max]};
  });
  a.equal(receipt.rate,48000);a.deepEqual(receipt.duration,[4800,3240]);a.deepEqual(receipt.legal,[true,true,false,true]);
  a.deepEqual(receipt.fullNodes,[20,20,20]);a.deepEqual(receipt.blankCounts,[0,5,5]);
  a.equal(receipt.blankUpper,0);a.ok(receipt.sameBass<2**-21);a.deepEqual(receipt.exactSilence,[0,0,0]);
  a.ok(receipt.crossingMixResidual<2**-21,JSON.stringify(receipt));
  a.ok(receipt.soloResidual>.030&&receipt.independentDraftResidual>.030,JSON.stringify(receipt));
  for(const i of [0,2]) a.ok(receipt.soloTarget[i]>.018&&receipt.soloTarget[i+1]<.006,JSON.stringify(receipt.soloTarget));
  const summary=notes=>notes.map(({at,end})=>[at,end]);
  const gc=[[4800,33600],[33600,62400],[62400,120000],[120000,148800],[148800,235200]];
  const tc=[[4800,30720],[30720,43680],[43680,82560],[82560,108480],[108480,160320]];
  a.deepEqual(summary(receipt.guideAlto),gc);a.deepEqual(summary(receipt.guideSoprano),gc);a.deepEqual(summary(receipt.transferTenor),tc);
  for(const v of [...receipt.guideAlto,...receipt.transferTenor,...receipt.guideSoprano])a.equal(v.type,'triangle');
  const midi=notes=>notes.map(x=>Math.round(69+12*Math.log2(x.hz/440)));
  a.deepEqual(midi(receipt.guideAlto),[60,60,62,65,64]);
  a.deepEqual(midi(receipt.transferTenor),[50,50,57,60,58]);
  a.deepEqual(midi(receipt.guideSoprano),[64,67,72,71,72]);
  a.deepEqual(receipt.bassNodes.map(midi),[[48,52,41,43,48],[43,46,48,50,43]]);
  a.deepEqual(receipt.bassNodes.map(summary),[gc,tc]);
  a.equal(receipt.late[0],0);a.ok(receipt.late[1]>.028);a.equal(receipt.late[2],1);
  a.equal(receipt.guideAlto[0].hz,receipt.guideAlto[1].hz);a.equal(receipt.transferTenor[0].hz,receipt.transferTenor[1].hz);
  for(const i of [0,2])a.ok(receipt.repeated[i].rms<.006&&receipt.repeated[i+1].rms>.018,JSON.stringify(receipt.repeated));
  console.log(JSON.stringify({engine,digital:true,physical:false,...receipt}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
