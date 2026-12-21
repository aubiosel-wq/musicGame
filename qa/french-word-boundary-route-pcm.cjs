const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',root=path.resolve(__dirname,'../src');
const names=['french-word-boundary-route-model.js','french-word-boundary-route-audio.js'];
const witness={
 guide:{ok:'a',quiet:'b',placed:708,late:744,protected:[33792,37440],start:33984,end:36864,touch:[37440,38592],length:64800},
 transfer:{ok:'b',quiet:'a',placed:631,late:663,protected:[30096,33600],start:30288,end:33168,touch:[33600,34704],length:67200}
};
(async()=>{
 const b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{executablePath:process.env.BROWSER_EXECUTABLE||undefined});
 const rows=[];
 try{
  for(const [id,w] of Object.entries(witness)){
   const p=await b.newPage();
   try{
    await p.route('http://boundary.test/**',async r=>{
     const f=new URL(r.request().url()).pathname.slice(1);
     if(!f)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Exact original boundary witness</title>'});
     if(names.includes(f))return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(root,f),'utf8')});
     return r.abort();
    });
    await p.goto('http://boundary.test/');
    const out=await p.evaluate(async ({id,w})=>{
     const {CASES,newDraft,put,grade,auditionPlan}=await import('/french-word-boundary-route-model.js');
     const {renderFrenchBoundary}=await import('/french-word-boundary-route-audio.js');
     const c=CASES[id],O=window.OfflineAudioContext||window.webkitOfflineAudioContext,sr=48000;
     const a=put(c,newDraft(c),{kind:'decision',lane:w.quiet,decision:'no-link'});
     const good=put(c,a,{kind:'place',lane:w.ok,startMs:w.placed});
     const late=put(c,a,{kind:'place',lane:w.ok,startMs:w.late});
     const broken=put(c,put(c,newDraft(c),{kind:'decision',lane:w.ok,decision:'no-link'}),
      {kind:'place',lane:w.quiet,startMs:w.placed});
     const plan=(mode,d,lane,part)=>auditionPlan(c,d,{mode,lane,part});
     const bridge=plan('draft',good,w.ok,'bridge');
     const lateClip=plan('draft',late,w.ok,'bridge');
     const wrong=plan('draft',broken,w.quiet,'bridge');
     async function pcm(p){
      const ctx=new O(1,w.length+256,sr);
      renderFrenchBoundary(ctx,p,0);
      return (await ctx.startRendering()).getChannelData(0);
     }
     function peak(p,start=0,end=p.length){let v=0;for(let i=start;i<end;i++)v=Math.max(v,Math.abs(p[i]));return v;}
     function dist(x,y){let v=0;for(let i=0;i<x.length;i++)v=Math.max(v,Math.abs(x[i]-y[i]));return v;}
     const G=await pcm(bridge),L=await pcm(lateClip),W=await pcm(wrong);
     const rest=await pcm(plan('draft',good,w.quiet,'all'));
     const fixed=await pcm(plan('reference',good,w.ok,'vowel')),fixedWrong=await pcm(plan('draft',late,w.ok,'vowel'));
     const keys=await pcm(plan('bare',good,w.ok,'piano')),keysLate=await pcm(plan('draft',late,w.ok,'piano'));
     const D=grade(c,late),F=grade(c,broken);
     const strip=x=>x.events.map(({lane,...n})=>n);
     return {id,guidePass:grade(c,good).pass,lateRejected:!D.pass&&!D.checks.uncoveredVowel,
      wrongSameCount:!F.pass&&F.checks.count&&!F.checks.blockedSilence,bridgeCount:bridge.events.length,
      wrongCount:wrong.events.length,pre:peak(G,0,w.start),post:peak(G,w.end),marker:peak(G,w.start,w.end),
      lateOverlap:peak(L,w.touch[0],w.touch[1]),quietNoLink:peak(rest,w.protected[0],w.protected[1]),
      sameMovedPlan:JSON.stringify(strip(bridge))===JSON.stringify(strip(wrong)),
      movedIdentical:dist(G,W),lockedVowels:dist(fixed,fixedWrong),lockedPiano:dist(keys,keysLate)};
    },{id,w});
    assert.ok(out.guidePass&&out.lateRejected&&out.wrongSameCount);
    assert.equal(out.bridgeCount,1);assert.equal(out.wrongCount,1);
    for(const k of ['pre','post','quietNoLink'])assert.equal(out[k],0,k);
    assert.equal(out.sameMovedPlan,true);
    for(const k of ['movedIdentical','lockedVowels','lockedPiano'])assert.ok(out[k]<=5e-8,JSON.stringify(out));
    assert.ok(out.marker>.015&&out.lateOverlap>.015);
    rows.push(out);
   }finally{await p.close();}
  }
  console.log(JSON.stringify({engine,version:b.version(),rows}));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
