// Verify actual 48 kHz stereo output, not room measurements, a recital grade or hardware latency.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6473),root=process.env.QA_TREE||resolve(__dirname,'..'),origin='http://127.0.0.1:'+port;
(async()=>{
 const s=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});let b;
 try{
  A.ok(await Promise.race([once(s.stdout,'data').then(([x])=>String(x).includes(origin)),once(s,'exit').then(()=>false)]));
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
  const p=await b.newPage();await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await p.goto(origin+'/interpretation-rehearsal-pair.html');
  const proof=await p.evaluate(async()=>{
   const m=await import('/src/interpretation-rehearsal-pair-model.js'),{renderInterpretationRehearsal:render}=await import('/src/interpretation-rehearsal-pair-audio.js');
   const sr=48000,at=.084,frame=ms=>Math.round((at+ms/1000)*sr),ok=(k,s)=>{if(!k)throw Error(s);};
   const cases={
    guide:{nTiming:'n3',nAccent:'n4',nGate:'n5',dry:[25,70,250],hall:[45,70,110],limit:130,masked:210,quiet:[1640,1760],lastDelay:190,factor:.16},
    transfer:{nTiming:'x2',nAccent:'x4',nGate:'x5',dry:[-25,60,165],hall:[-45,60,75],limit:85,masked:190,quiet:[1410,1500],lastDelay:125,factor:.18}
   };
   function energy(a,from,to){
    let sum=0;for(const ch of a)for(let i=frame(from);i<frame(to);i++)sum+=ch[i]*ch[i];
    return Math.sqrt(sum/Math.max(1,frame(to)-frame(from)));
   }
   function align(a,b,from,to,offset){
    let aa=0,ab=0,bb=0;
    for(let i=frame(from);i<frame(to);i++){
     const x=a[0][i], y=b[0][i+Math.round(offset*sr/1000)];aa+=x*x;ab+=x*y;bb+=y*y;
    }
    return {rho:ab/Math.sqrt(aa*bb),gain:ab/aa};
   }
   async function renderScope(plan,accept,total){
    const ctx=new OfflineAudioContext(2,frame(total+120),sr);render(ctx,{...plan,events:plan.events.filter(accept)},at);
    const cmp=await ctx.startRendering();
    ok(cmp.sampleRate===sr&&cmp.numberOfChannels===2,'actual native stereo frames');
    return [cmp.getChannelData(0),cmp.getChannelData(1)];
   }
   const receipt={};
   const pan=(across,c)=>c?Math.sin((across+1)*Math.PI/4):Math.cos((across+1)*Math.PI/4);
   async function reconstruction(plan,whole,duration,taps){
    const direct=plan.events.filter(e=>e.voice==='direct');
    const separated=await Promise.all(direct.map(e=>renderScope(plan,x=>x.id===e.id,duration)));
    let diff=0;
    for(let c=0;c<2;c++)for(let i=frame(0);i<frame(duration);i++){
     let expected=0;
     for(const [j,n]of direct.entries()){
      const x=separated[j][c],from=n.part==='upper'?-.26:.23,to=n.part==='upper'?.18:-.12;
      expected+=x[i];for(const [ms,f] of taps){const y=i-Math.round(ms*sr/1000);if(y>=0)expected+=x[y]*f*pan(to,c)/pan(from,c);}
     }
     diff=Math.max(diff,Math.abs(expected-whole[c][i]));
    }
    return diff;
   }
   for(const [id,c]of Object.entries(cases)){
    let draft=m.emptyDraft(id);
    for(const station of ['dry','hall'])for(const [i,[kind,note]]of Object.entries([['timing',c.nTiming],['accent',c.nAccent],['gate',c.nGate]]))draft=m.update(id,draft,{station,kind,note,value:c[station][i]});
    const plan=(station,scope='full',d=draft)=>m.auditionPlan(id,station,d,{scope});
    const replace=(station,kind,note,value)=>m.update(id,draft,{station,kind,note,value});
    const dry=plan('dry'),neutralAccent=plan('dry','control'),hall=plan('hall'),neutralGate=plan('hall','control');
    const masked=plan('hall','full',replace('hall','gate',c.nGate,c.masked)),border=plan('hall','full',replace('hall','gate',c.nGate,c.limit));
    const laterShift=plan('hall','full',replace('hall','timing',c.nTiming,c.hall[0]+(id==='guide'?-20:20)));
    const duration=Math.max(...[dry,hall,neutralGate,masked,border].map(p=>p.durationMs));
    const direct=id=>e=>e.noteId===id&&e.voice==='direct',target=e=>e.noteId===c.nGate,latest=e=>target(e)&&e.delayMs===c.lastDelay;
    const [d0,d1,h1,h0,hMasked,maskedDry,hBorder,maskLate,shifted,validTiming,maskDirect,wholeHall,wholeControl,wholeMasked,controlDirect]=await Promise.all([
     [dry,direct(c.nAccent)],[neutralAccent,direct(c.nAccent)],[hall,target],[neutralGate,target],
     [masked,target],[masked,direct(c.nGate)],[border,target],[masked,latest],
     [laterShift,direct(c.nTiming)],[hall,direct(c.nTiming)],[masked,direct(c.nGate)],[hall,()=>true],[neutralGate,()=>true],[masked,()=>true],[neutralGate,direct(c.nGate)]
    ].map(([p,f])=>renderScope(p,f,duration)));
    const [q0,q1]=c.quiet,read=x=>energy(x,q0+5,q1-5);
    const quiet=read(h1),control=read(h0),blocked=read(hMasked),dryFoil=read(maskedDry),boundary=read(hBorder);
    const isMask=masked.events.find(direct(c.nGate)),touch=border.events.find(latest);
    ok(touch.atMs+touch.durationMs===q0,'exact gate and reflection meet signed quiet boundary');
    ok(quiet<=1e-7&&boundary<=1e-7&&energy(hBorder,q0,q0+1)<=1e-7&&dryFoil<=1e-7&&control>.002&&blocked>.002,'dry-only gap and reflected tail must disagree on real PCM plus exact first quiet samples');
    ok(read(wholeHall)<=1e-7&&read(wholeControl)>.002&&read(wholeMasked)>.002,'proof holds for the played full room mix, not just a solo probe');
    ok(read(controlDirect)<=1e-7&&energy(controlDirect,q0,q0+1)<=1e-7,'unmodified gate in the control is clean at the exact dry boundary');
    const reconstructedError=await reconstruction(hall,wholeHall,duration,id==='guide'?[[65,.32],[190,.16]]:[[48,.30],[125,.18]]);
    ok(reconstructedError<2e-5,'full native output equals independent signed delayed decomposition');
    const reflected=align(maskDirect,maskLate,isMask.atMs+9,isMask.atMs+65,c.lastDelay);
    const amp=energy(maskLate,isMask.atMs+c.lastDelay+9,isMask.atMs+c.lastDelay+65)/energy(maskDirect,isMask.atMs+9,isMask.atMs+65);
    ok(reflected.rho>.9999&&Math.abs(amp-c.factor)<.00001,'native reflection is a delayed scaled copy, not another attack');
    const accent=dry.events.find(direct(c.nAccent)),reference=neutralAccent.events.find(direct(c.nAccent));
    const gainDelta=energy(d0,accent.atMs+10,accent.atMs+85)/energy(d1,accent.atMs+10,accent.atMs+85);
    ok(Math.abs(gainDelta-accent.gain/reference.gain)<.00001&&Math.abs(gainDelta-1)>.04,'only authored accent actually changes native level');
    const current=hall.events.find(direct(c.nTiming)).atMs,other=laterShift.events.find(direct(c.nTiming)).atMs;
    const lo=Math.min(current,other)+4,hi=Math.max(current,other)-3;
    const timing=[energy(validTiming,lo,hi),energy(shifted,lo,hi)];
    ok(Math.max(...timing)>.003&&Math.min(...timing)<=1e-7,'local timing change shifts real onset');
    receipt[id]={sampleRate:sr,quietWindowMs:c.quiet,fullQuietRms:quiet,neutralGateRms:control,maskedDryRms:dryFoil,maskedWetRms:blocked,boundaryRms:boundary,wholeHallQuietRms:read(wholeHall),wholeControlQuietRms:read(wholeControl),wholeMaskedRms:read(wholeMasked),controlDirectRms:read(controlDirect),
     reconstructedError,delayMs:c.lastDelay,reflectionRho:reflected.rho,reflectionRelativeGain:amp,accentGainRatio:gainDelta,timingWitnessRms:timing,
     targetEndsAtQuietBoundary:touch.atMs+touch.durationMs};
   }
   return receipt;
  });
  console.log(JSON.stringify({engine,version:b.version(),proof,realRoomOrHardwareAssessed:false}));
 }finally{if(b)await b.close();if(s.exitCode===null){s.kill();await once(s,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
