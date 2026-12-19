// Independent signed timing checks on the production renderer, never vocal samples.
'use strict';
const A=require('node:assert/strict'),{readFileSync}=require('node:fs'),{join}=require('node:path'),PW=require('playwright');
const engine=process.env.QA_BROWSER||'chromium',host='http://lied-underlay-fixture.test';
const allow=['german-lied-underlay-model.js','german-lied-underlay-audio.js','cadence-workshop-audio.js'];
(async()=>{
 const browser=await PW[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
 const p=await browser.newPage(),outside=[];
 try{
  await p.route('**/*',r=>{
   const u=new URL(r.request().url()),filename=u.pathname.slice(1);
   if(u.origin!==host||(!allow.includes(filename)&&filename!=='')){outside.push(r.request().url());return r.abort();}
   return r.fulfill(filename?{contentType:'text/javascript',body:readFileSync(join(__dirname,'../src',filename),'utf8')}:
    {contentType:'text/html',body:'<!doctype html><title>Lied fixed-track timing witness</title>'});
  });
  await p.goto(host+'/');
  const m=await p.evaluate(async()=>{
   const {emptyDraft,update,auditionPlan}=await import('/german-lied-underlay-model.js');
   const {renderLied}=await import('/german-lied-underlay-audio.js');
   const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext,sr=48000,origin=.08;
   const at=(tick,ms)=>Math.round((origin+tick*ms/1000)*sr);
   const guide=emptyDraft('guide'),transfer=emptyDraft('transfer');
   const plan=(id,d,mode='reference')=>auditionPlan(id,d,{mode});
   const mark=update('transfer',transfer,{kind:'underlay',index:4,value:'heute-1'});
   const added=update('transfer',mark,{kind:'stress',index:0,value:{syllableId:'musik-1',slotId:'n1'}});
   async function render(take){
    const ctx=new Offline(2,Math.ceil((origin+take.seconds+.04)*sr),sr);
    renderLied(ctx,take,origin);
    const b=await ctx.startRendering();
    return [b.getChannelData(0),b.getChannelData(1)];
   }
   const g=plan('guide',guide),t=plan('transfer',transfer),tCue=plan('transfer',added,'annotation');
   const gp=await render(g),tp=await render(t),cp=await render(tCue);
   function peak(ch,first,last){let v=0;for(let i=first;i<last;i++)v=Math.max(v,Math.abs(ch[i]));return v;}
   function rms(ch,center,ms){let v=0,n=Math.round(ms/1000*sr/2);for(let i=center-n;i<center+n;i++)v+=ch[i]**2;return Math.sqrt(v/(2*n));}
   const repeat=at(6,216),join=at(8,285),cueEnd=at(8.35,285),fifty=Math.round(sr*.05);
   const stress=at(3,285),stressEnd=at(3.35,285);
   let outsideCue=0,underlayCue=0,stressCue=0;
   for(let c=0;c<2;c++)for(let i=0;i<tp[c].length;i++){
    const delta=Math.abs(tp[c][i]-cp[c][i]);
    if(i>=join-128&&i<cueEnd+128)underlayCue=Math.max(underlayCue,delta);
    else if(i>=stress-128&&i<stressEnd+128)stressCue=Math.max(stressCue,delta);
    else outsideCue=Math.max(outsideCue,delta);
   }
   const anchors=t.events.map(e=>[e.from,e.to,e.midi]);
   return {guideAnchors:g.events.map(e=>[e.from,e.to,e.midi]),
    guidePre:peak(gp[1],0,at(2,216)-128),
    reattack:[repeat-fifty,repeat,repeat+fifty].map(center=>rms(gp[1],center,6)),
    transferAnchors:anchors,carry:[join-fifty,join,join+fifty].map(center=>rms(tp[1],center,10)),
    underlayCue,stressCue,outsideCue,markerSignature:tCue.events.filter(e=>e.line==='mark').map(e=>[e.from,e.midi]),
    referenceSerializedUnchanged:JSON.stringify(t)===JSON.stringify(plan('transfer',added))};
  });
  A.deepEqual(m.guideAnchors,[[2,4,69],[4,6,74],[6,8,74],[8,14,66]]);
  A.equal(m.guidePre,0);
  A.ok(m.reattack[0]>.03&&m.reattack[2]>.03&&m.reattack[1]<Math.min(m.reattack[0],m.reattack[2])*.25,JSON.stringify(m));
  A.deepEqual(m.transferAnchors,[[0,3,65],[3,4,67],[4,6,69],[6,9,67],[9,11,65]]);
  A.ok(m.carry.every(x=>x>.023)&&Math.max(...m.carry)<Math.min(...m.carry)*1.22,JSON.stringify(m));
  A.deepEqual(m.markerSignature,[[3,91],[8,88]]);
  A.ok(m.underlayCue>.03&&m.stressCue>.035&&m.outsideCue<1e-6&&m.referenceSerializedUnchanged,JSON.stringify(m));
  A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:browser.version(),sampleRate:48000,timingOnly:true,...m}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
