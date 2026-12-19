'use strict';
// Actual native oscillator-free authored simulation; no traditional audio/date inferred from sound.
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6493),root=process.env.QA_TREE||resolve(__dirname,'..'),origin='http://127.0.0.1:'+port;
(async()=>{
 const s=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});let b;
 try{
  A.ok(await Promise.race([once(s.stdout,'data').then(([x])=>String(x).includes(origin)),once(s,'exit').then(()=>false)]));
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
  const p=await b.newPage();await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():r.abort());await p.goto(origin+'/koto-lineage-gallery.html');
  const result=await p.evaluate(async()=>{
   const m=await import('/src/koto-lineage-gallery-model.js'),{renderKotoLineageGallery:render}=await import('/src/koto-lineage-gallery-audio.js');
   const sr=48000,zero=.073,ix=ms=>Math.round((zero+ms/1000)*sr),ok=(k,s)=>{if(!k)throw Error(s);};
   const fields=['item','zone','workCredit','kotoCredit','partnerCredit','editorCredit','instrument','publication','coverage'];
   const cards=[
    ['guide',['g-1319027','record','miyagi-composer','miyagi','yoshida','none','shakuhachi','1930-12','side-one'],['g-1333952','record','miyagi-composer','miyagi','chemet','chemet','violin','1932','side-two']],
    ['transfer',['t-000000543481','score','yatsuhashi-tune','none','none','wakahara','none','1913','one-edition'],['t-024395963','record','yatsuhashi-catalogue-composer','miyagi','none','none','none','19--','one-disc']]
   ];
   async function pcm(plan,pick=()=>true){
    const ctx=new OfflineAudioContext(2,ix(2100),sr);render(ctx,{...plan,events:plan.events.filter(pick)},zero);
    const out=await ctx.startRendering();ok(out.sampleRate===sr&&out.numberOfChannels===2,'actual native stereo');
    return [out.getChannelData(0),out.getChannelData(1)];
   }
   function rms(a,l,r){let d=0;for(const x of a)for(let i=ix(l);i<ix(r);i++)d+=x[i]*x[i];return Math.sqrt(d/(ix(r)-ix(l)));}
   function maxDiff(a,b,x=0,y=2000){
    let d=0;for(let c=0;c<2;c++)for(let i=ix(x);i<ix(y);i++)d=Math.max(d,Math.abs(a[c][i]-b[c][i]));return d;
   }
   const part=n=>e=>e.part===n,identity=e=>[e.midi,e.atMs,e.durationMs],matches=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   const out={};
   for(const [id,a,b]of cards){
    let d=m.emptyDraft(id);
    for(const [board,values]of [['a',a],['b',b]])for(const [i,kind]of fields.entries())d=m.update(id,d,{board,kind,value:values[i]});
    const A=m.auditionPlan(id,d,'a'),B=m.auditionPlan(id,d,'b');
    let wrong=m.update(id,d,{board:'a',kind:'item',value:b[0]});wrong=m.update(id,wrong,{board:'b',kind:'item',value:a[0]});
    const wrongA=m.auditionPlan(id,wrong,'a'),wrongB=m.auditionPlan(id,wrong,'b');
    const [aa,bb,wa,wb]=await Promise.all([A,B,wrongA,wrongB].map(p=>pcm(p)));
    const proof={a:m.recordAudition(wrongA,true),b:m.recordAudition(wrongB,true)},g=m.grade(id,wrong,proof);
    ok(g.pairPass&&g.boards.every(o=>o.heard&&o.rolesPass&&!o.itemPass),'factually wrong ID rejected after exact sounding surface');
    ok(maxDiff(aa,wa)<1e-7&&maxDiff(bb,wb)<1e-7,'metadata-only artifact swap leaves exact native sound identical');
    if(id==='guide'){
     const [ka,kb,sa,sb]=await Promise.all([pcm(A,part('lower')),pcm(B,part('lower')),pcm(A,part('upper')),pcm(B,part('upper'))]);
     const locked=[[48,0,240],[55,320,200],[52,640,250],[57,960,210]];
     ok(matches(A.events.filter(part('lower')).map(identity),locked)&&matches(B.events.filter(part('lower')).map(identity),locked),'locked koto signature');
     ok(matches(A.events.filter(part('upper')).map(identity),B.events.filter(part('upper')).map(identity)),'unchanged partner pitch and clock');
     ok(maxDiff(ka,kb)<1e-7&&rms(sa,175,210)>.002&&rms(sb,175,210)>.002&&maxDiff(sa,sb,175,210)>.003,'only companion tonal marker changes audibly');
     ok(rms(sa,120,155)===0&&rms(sb,120,155)===0,'no partner before authored arrival, no extra tone');
     out[id]={lockedLowerDiff:maxDiff(ka,kb),changedPartnerDiff:maxDiff(sa,sb,175,210),sameWrongIdentitySound:Math.max(maxDiff(aa,wa),maxDiff(bb,wb))};
    }else{
     const cs=[55,60,58,65,62,67].map((n,i)=>[n,320*i,142]);
     ok(matches(A.events.map(identity),cs)&&matches(B.events.map(identity),cs),'six neutral section starts remain fixed');
     ok(A.events.every(e=>e.voice==='score'&&e.actor===null)&&B.events.every(e=>e.voice==='koto'&&e.actor==='miyagi'),'editor must not become imagined performer');
     const windows=cs.map(([,ms])=>[rms(aa,ms+14,ms+54),rms(bb,ms+14,ms+54)]);
     ok(windows.every(x=>x.every(y=>y>.002))&&maxDiff(aa,bb,15,60)>.003,'distinguish book marker from rostered simulated instrument');
     ok(cs.every(([,ms])=>rms(aa,ms+165,ms+190)===0&&rms(bb,ms+165,ms+190)===0),'six separated actual sonic cues');
     out[id]={sixIndependentCueWindows:windows,sameWrongIdentitySound:Math.max(maxDiff(aa,wa),maxDiff(bb,wb)),editionPerformed:false};
    }
   }
   return out;
  });
  console.log(JSON.stringify({engine,version:b.version(),result,exactModeledPracticeOnly:true}));
 }finally{if(b)await b.close();if(s.exitCode===null){s.kill();await once(s,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
