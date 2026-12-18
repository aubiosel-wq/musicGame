const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',src=path.resolve(__dirname,'../src');
const names=['foreground-reduction-desk-model.js','foreground-reduction-desk-audio.js'];
const fixture={
 guide:{sourceCount:35,duration:8,badFrame:'f2',decoy:'i5',goodOn:3.0,decoyOn:8/3,decoyEnd:17/6,trueHz:164.81377845643496,
  pairs:[['u1','b1'],['u7','b4'],['u9','b5'],['u13','b6'],['u16','b7']],late:'u15',expectedSilence:[2.38,2.61]},
 transfer:{sourceCount:33,duration:7.5,badFrame:'f5',decoy:'i10',goodOn:65/12,decoyOn:5.0,decoyEnd:125/24,trueHz:97.99885899543733,
  pairs:[['u1','b1'],['u5','b2'],['u7','b3'],['u10','b4'],['u13','b5']],late:'u11',expectedSilence:[4.82,4.96]},
};
(async()=>{
 const b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
 const reports=[];
 try{
  for(const [id,f] of Object.entries(fixture)){
   const p=await b.newPage();
   try{
    await p.route('http://foreground.test/**',async r=>{
     const n=new URL(r.request().url()).pathname.slice(1);
     if(!n)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Foreground native proof</title>'});
     if(names.includes(n))return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(src,n),'utf8')});
     return r.abort();
    });
    await p.goto('http://foreground.test/');
    const out=await p.evaluate(async ({id,f})=>{
     const {CASES,newDraft,put,auditionPlan,grade}=await import('/foreground-reduction-desk-model.js');
     const {renderForeground}=await import('/foreground-reduction-desk-audio.js');
     const c=CASES[id];let valid=newDraft(c);
     for(const [i,[u,l]] of f.pairs.entries()){
      valid=put(c,valid,{frame:'f'+(i+1),lane:'upper',sourceId:u});
      valid=put(c,valid,{frame:'f'+(i+1),lane:'bass',sourceId:l});
     }
     const wrong=put(c,valid,{frame:f.badFrame,lane:'bass',sourceId:f.decoy});
     const late=put(c,valid,{frame:'f4',lane:'upper',sourceId:f.late});
     const plan=(d,mode,voice='all')=>auditionPlan(c,d,{mode,voice});
     const wet=plan(valid,'source'),good=plan(valid,'draft'),bad=plan(wrong,'draft'),cue=plan(late,'draft');
     const trueBass=plan(valid,'draft','bass'),wrongBass=plan(wrong,'draft','bass'),wrongInner=plan(wrong,'draft','inner');
     const recorded=trueBass.events.find(e=>e.id===f.pairs[Number(f.badFrame.slice(1))-1][1]);
     const decoy=wrongInner.events.find(e=>e.id===f.decoy);
     if(!recorded||!decoy)throw Error('No actual signed support or actual inner event');
     const O=window.OfflineAudioContext||window.webkitOfflineAudioContext, sr=48000;
     async function pcm(source){const ctx=new O(2,Math.round(f.duration*sr)+256,sr);renderForeground(ctx,source,0);return (await ctx.startRendering()).getChannelData(0);}
     function peak(a,t0,t1){let value=0;for(let i=Math.ceil(t0*sr);i<Math.floor(t1*sr);i++)value=Math.max(value,Math.abs(a[i]));return value;}
     const whole=await pcm(wet), g=await pcm(trueBass), wg=await pcm(wrongBass), wi=await pcm(wrongInner);
     const result={
      id,duration:good.seconds,sourceCount:wet.events.length,draftCount:good.events.length,badCount:bad.events.length,lateCount:cue.events.length,
      trueOn:recorded.start,trueHz:recorded.hz,decoyOn:decoy.start,decoyEnd:decoy.end,decoyVoice:decoy.voice,
      goodEarly:peak(g,f.decoyOn+.028,f.decoyEnd-.028),badBassEarly:peak(wg,f.decoyOn+.028,f.decoyEnd-.028),
      badInnerEarly:peak(wi,f.decoyOn+.028,f.decoyEnd-.028),goodBassOn:peak(g,f.goodOn+.032,f.goodOn+.18),
      badBassOn:peak(wg,f.goodOn+.032,f.goodOn+.18),sourceRest:peak(whole,...f.expectedSilence),
      correct:grade(c,valid).pass,foil:grade(c,wrong).pass,late:grade(c,late).pass,
      exactOtherVoice:!bad.events.some(e=>e.voice==='bass'&&e.id===f.decoy)
     };
     return result;
    },{id,f});
    assert.equal(out.duration,f.duration);assert.equal(out.sourceCount,f.sourceCount);
    for(const k of ['draftCount','badCount','lateCount'])assert.equal(out[k],10);
    for(const [k,v] of [['trueOn',f.goodOn],['trueHz',f.trueHz],['decoyOn',f.decoyOn],['decoyEnd',f.decoyEnd]])assert.ok(Math.abs(out[k]-v)<1e-9);
    assert.equal(out.decoyVoice,'inner');assert.ok(out.exactOtherVoice);
    for(const k of ['goodEarly','badBassEarly','badBassOn','sourceRest'])assert.equal(out[k],0,k);
    assert.ok(out.goodBassOn>.02&&out.badInnerEarly>.01);
    assert.equal(out.correct,true);assert.equal(out.foil,false);assert.equal(out.late,false);
    reports.push(out);
   }finally{await p.close();}
  }
  console.log(JSON.stringify({engine,version:b.version(),reports}));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
