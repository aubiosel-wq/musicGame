// Independent signed time/PCM checks for the original score, not a motor/device test.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{readFileSync}=require('node:fs'),{join}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',host='http://page-turn-clock.test';
const allowed=['part-page-turn-studio-model.js','part-page-turn-studio-audio.js','cadence-workshop-audio.js'];
(async()=>{
 const b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
 const p=await b.newPage();const outside=[];
 try{
  await p.route('**/*',r=>{
   const u=new URL(r.request().url()),n=u.pathname.slice(1);
   if(u.origin!==host||n&&!allowed.includes(n)){outside.push(u.href);return r.abort();}
   return r.fulfill(n?{contentType:'text/javascript',body:readFileSync(join(__dirname,'../src',n),'utf8')}:
    {contentType:'text/html',body:'<!doctype html><title>Page turn score timing audit</title>'});
  });
  await p.goto(host+'/');
  const m=await p.evaluate(async()=>{
   const {emptyDraft,update,grade,secondsAtTick,auditionPlan,rehearsalPlan}=await import('/part-page-turn-studio-model.js');
   const {renderPageTurnPart}=await import('/part-page-turn-studio-audio.js');
   const sr=48000,origin=.1,Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
   function write(id,fields){return fields.reduce((d,[kind,index,value])=>update(id,d,{kind,index,value}),emptyDraft(id));}
   const good=write('guide',[['break',0,4],['turn',0,31],['break',1,8],['turn',1,61]]);
   const late=update('guide',good,{kind:'turn',index:0,value:32});
   const tie=write('guide',[['break',0,4],['turn',0,31],['break',1,7],['turn',1,56]]);
   const printed=write('guide',[['break',0,3],['turn',0,21],['break',1,9],['turn',1,70]]);
   const slow=write('transfer',[['break',0,5],['turn',0,28],['break',1,8],['turn',1,46]]);
   const fast=write('transfer',[['break',0,4],['turn',0,22],['break',1,8],['turn',1,46]]);
   const missedCue=update('transfer',slow,{kind:'turn',index:1,value:48});
   const src=auditionPlan('guide'),g=rehearsalPlan('guide',good),bad=rehearsalPlan('guide',tie),transfer=auditionPlan('transfer');
   const eq=(a,b)=>JSON.stringify(a.events)===JSON.stringify(b.events)&&a.durationMs===b.durationMs;
   async function pcm(plan,partOnly=false){
    const ctx=new Offline(2,Math.ceil((plan.durationMs/1000+origin+.025)*sr),sr);
    renderPageTurnPart(ctx,partOnly?{...plan,events:plan.events.filter(e=>e.voice==='part')}:plan,origin);
    const out=await ctx.startRendering();
    return [out.getChannelData(0),out.getChannelData(1)];
   }
   const a=await pcm(src),z=await pcm(bad),h=await pcm(src,true);
   let delta=0;for(let c=0;c<2;c++)for(let i=0;i<a[c].length;i++)delta=Math.max(delta,Math.abs(a[c][i]-z[c][i]));
   function rms(ch,sec){let v=0;const mid=Math.round((origin+sec)*sr),pad=240;for(let i=mid-pad;i<mid+pad;i++)v+=ch[i]**2;return Math.sqrt(v/(2*pad));}
   const pivot=17.5;
   return {good:grade('guide',good),late:grade('guide',late),tie:grade('guide',tie),printed:grade('guide',printed),
    slow:grade('transfer',slow),fast:grade('transfer',fast),missedCue:grade('transfer',missedCue),guideSame:eq(src,g)&&eq(src,bad),transferSame:eq(transfer,rehearsalPlan('transfer',fast)),
    equalPcm:delta,midTie:[pivot-.05,pivot,pivot+.05].map(t=>rms(h[1],t)),
    transferHold:transfer.events.filter(e=>e.voice==='part'&&e.midi===74&&Math.abs(e.atMs-8035.714285714286)<1e-5).map(e=>[e.atMs,e.durationMs]),
    rawTieNotes:src.events.filter(e=>e.voice==='part'&&e.atMs<18125&&e.atMs+e.durationMs>16875).map(e=>[e.atMs,e.durationMs,e.midi]),
    restSeconds:[secondsAtTick('transfer',26)-secondsAtTick('transfer',22),secondsAtTick('transfer',32)-secondsAtTick('transfer',28)]};
  });
  A.ok(m.good.pass&&m.slow.pass&&m.guideSame&&m.transferSame,JSON.stringify(m));
  A.equal(m.good.turns[0].readySeconds,m.good.turns[0].nextCueSeconds);
  A.ok(m.late.pageLayoutPass&&!m.late.turns[0].endsBeforeCue);
  A.ok(!m.tie.turns[1].turnClearOfSound&&m.tie.turns[1].boundarySplitsTie);
  A.ok(!m.printed.pageLayoutPass&&m.printed.turnTimingPass);
  A.ok(m.fast.pageLayoutPass&&!m.fast.turns[0].endsBeforeCue);
  A.ok(m.missedCue.pageLayoutPass&&!m.missedCue.turns[1].endsBeforeCue);
  A.ok(Math.abs(m.restSeconds[0]-5/6)<1e-8&&Math.abs(m.restSeconds[1]-95/84)<1e-8);
  A.deepEqual(m.rawTieNotes,[[16875,1250,65]]);
  A.equal(m.transferHold.length,1);A.ok(Math.abs(m.transferHold[0][1]-1071.42857142857)<1e-6);
  A.ok(m.midTie.every(x=>x>.02)&&Math.max(...m.midTie)/Math.min(...m.midTie)<1.30);
  A.ok(m.equalPcm<1e-7);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),sameMusicDespiteUnsafeTurn:true,sampleRate:48000,scope:'software timing only',...m}));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
