const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',root=path.resolve(__dirname,'../src');
const names=['balinese-three-tone-interlock-model.js','balinese-three-tone-interlock-audio.js'];
const known={
 guide:{seconds:2.88,step:.18,gate:.112,frames:138240,rest:[[69120,77760],[112320,138240]],a:[1,5,10],alt:[3,5,10],
  proposed:[[0,'L'],[1,'M'],[2,'H'],[3,'M'],[4,'L'],[5,'M'],[6,'H'],[7,'M'],[9,'L'],[10,'M'],[11,'H'],[12,'M']],cue:2,landing:12},
 transfer:{seconds:2.736,step:.152,gate:.096,frames:131328,rest:[[21888,29184],[51072,58368],[80256,87552],[94848,102144],[116736,131328]],a:[0,5,12],alt:[0,2,12],
  proposed:[[0,'M'],[1,'H'],[2,'M'],[4,'L'],[5,'M'],[6,'H'],[8,'M'],[9,'L'],[10,'H'],[12,'M'],[14,'L'],[15,'H']],cue:1,landing:15}
};
(async()=>{
 const b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
 const result=[];
 try{
  for(const [id,f] of Object.entries(known)){
   const page=await b.newPage();
   try{
    await page.route('http://interlock.test/**',async r=>{
     const file=new URL(r.request().url()).pathname.slice(1);
     if(!file)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Interlocking source evidence</title>'});
     if(names.includes(file))return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(root,file),'utf8')});
     return r.abort();
    });
    await page.goto('http://interlock.test/');
    const row=await page.evaluate(async ({id,f})=>{
     const {CASES,newDraft,put,grade,auditionPlan}=await import('/balinese-three-tone-interlock-model.js');
     const {renderInterlock}=await import('/balinese-three-tone-interlock-audio.js');
     const c=CASES[id],sr=48000,O=window.OfflineAudioContext||window.webkitOfflineAudioContext;
     function good(m){
      let d=newDraft(c);
      for(const [tick,pitch] of f.proposed)d=put(c,d,{kind:'note',voice:pitch==='L'||(pitch==='M'&&m.includes(tick))?'A':'B',tick,pitch});
      d=put(c,d,{kind:'witness',point:'cue',tick:f.cue});return put(c,d,{kind:'witness',point:'landing',tick:f.landing});
     }
     const A=good(f.a),B=good(f.alt);
     const edit=(d,voice,tick,pitch)=>put(c,d,{kind:'note',voice,tick,pitch});
     const wrongRole=edit(edit(A,'A',4,null),'B',4,'L'),collision=edit(edit(A,'A',5,null),'A',6,'M');
     const pl=(mode,d,part)=>auditionPlan(c,d,{mode,part});
     const expected=pl('reference',null,'full'),draft=pl('draft',A,'full'),other=pl('draft',B,'full'),same=pl('draft',wrongRole,'full'),bad=pl('draft',collision,'full');
     async function pcm(p){const o=new O(1,f.frames+256,sr);renderInterlock(o,p,0);return (await o.startRendering()).getChannelData(0);}
     function max(x,a=0,b=x.length){let y=0;for(let i=a;i<b;i++)y=Math.max(y,Math.abs(x[i]));return y;}
     function diff(x,y,a=0,b=x.length){let peak=0;for(let i=a;i<b;i++)peak=Math.max(peak,Math.abs(x[i]-y[i]));return peak;}
     const a=await pcm(expected),b=await pcm(draft),otherPcm=await pcm(other),samePcm=await pcm(same),badPcm=await pcm(bad);
     const lowA=await pcm(pl('reference',null,'lower')),lowB=await pcm(pl('draft',collision,'lower'));
     const aSolo=await pcm(pl('draft',A,'A')),mistSolo=await pcm(pl('draft',wrongRole,'A'));
     const onset=f.step*4,from=Math.round(5*f.step*sr),until=Math.ceil((6*f.step+f.gate)*sr)+2;
     const role=grade(c,wrongRole),fault=grade(c,collision);
     return {id,eventCount:draft.events.length,badEventCount:bad.events.length,
      referenceDelta:diff(a,b),alternateDelta:diff(b,otherPcm),sameWrongRole:diff(b,samePcm),unchangedLower:diff(lowA,lowB),
      samePitchWrongSolo:diff(aSolo,mistSolo,Math.ceil((onset+.025)*sr),Math.floor((onset+.065)*sr)),
      collisionDelta:diff(b,badPcm,from,until),outsideDelta:Math.max(diff(b,badPcm,0,from),diff(b,badPcm,until,b.length)),
      rests:f.rest.map(([l,h])=>max(b,l,h)),good:grade(c,A).pass,alternate:grade(c,B).pass,
      onlyRole:!role.pass&&!role.checks.roles&&role.checks.pitch&&role.checks.coverage&&role.checks.overlap,
      pairFault:!fault.pass&&fault.checks.count&&!fault.checks.coverage&&!fault.checks.overlap};
    },{id,f});
    assert.equal(row.eventCount,18);assert.equal(row.badEventCount,18);
    for(const k of ['referenceDelta','alternateDelta','sameWrongRole','unchangedLower','outsideDelta'])assert.ok(row[k]<8e-8,JSON.stringify(row));
    assert.ok(row.samePitchWrongSolo>.01&&row.collisionDelta>.015);
    assert.ok(row.rests.every(x=>x===0)&&row.good&&row.alternate&&row.onlyRole&&row.pairFault);
    result.push(row);
   }finally{await page.close();}
  }
  console.log(JSON.stringify({engine,version:b.version(),result}));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
