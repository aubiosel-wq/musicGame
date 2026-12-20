// Original schedule-only audio oracle for B-flat clarinet score reading, not acoustic validation.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5757),origin='http://127.0.0.1:'+port;
const tree=process.env.QA_TREE||path.resolve(__dirname,'..');
const spec={
 guide:{window:'m2',pass:'b',reattack:'a',rest:'c',tick:180,length:4,second:2,restSecondStart:2,restFirstEnd:1,
  written:[69,71],notes:[72,74,69,71,69,71],partStarts:[0,2,4,6,8,10],partEnds:[2,4,6,8,9,12],partTotal:2320},
 transfer:{window:'m3',pass:'c',reattack:'a',rest:'b',tick:220,length:3,second:1,restSecondStart:2,restFirstEnd:1,
  written:[71,70],notes:[71,70,72,71,71,70],partStarts:[0,2,3,4,6,7],partEnds:[1,3,4,6,7,9],partTotal:2140}
};
(async()=>{
 const child=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});let browser;
 try{
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(([code])=>{throw Error('Server stopped '+code);})]);
  browser=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const p=await browser.newPage(),outside=[],errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'
   ?r.continue():(outside.push(r.request().url()),r.abort()));
  A.equal((await p.goto(origin+'/clarinet-break-rehearsal.html')).status(),200);
  const data=await p.evaluate(async spec=>{
   const M=await import('/src/clarinet-break-rehearsal-model.js');
   const {scheduleClarinetBreak}=await import('/src/clarinet-break-rehearsal-audio.js');
   const rate=48000,root=100,lead=80,level=.103;
   const fail=(ok,msg,info)=>{if(!ok)throw Error(msg+' '+JSON.stringify(info));};
   const equal=(l,r,key)=>fail(JSON.stringify(l)===JSON.stringify(r),key,{actual:l,expected:r});
   const hz=m=>440*2**((m-69)/12),frame=ms=>Math.round((root+ms)*rate/1000);
   const draft=(id,card,window,exercise)=>{
    let d=M.emptyDraft(id);
    for(const [type,value] of [['card',card],['window',window],['exercise',exercise]])if(value!==null)d=M.update(id,d,{type,value});
    return d;
   };
   const render=async plan=>{
    const c=new OfflineAudioContext(1,frame(plan.durationMs+80),rate);
    const h=scheduleClarinetBreak(c,plan,{start:root/1000});
    fail(h&&Math.abs(h.end-h.start-plan.durationMs/1000)<1e-10,'scheduler returns common clock',h);
    const b=await c.startRendering();
    equal([b.sampleRate,b.numberOfChannels],[rate,1],'real renderer format');
    return b.getChannelData(0);
   };
   const peak=(a,l,h)=>{
    let max=0;for(let i=frame(l);i<frame(h);i++)max=Math.max(max,Math.abs(a[i]));return max;
   };
   const carrier=(a,l,h,f)=>{
    let ss=0,cc=0,sc=0,ys=0,yc=0;
    for(let i=frame(l);i<frame(h);i++){
     const phase=2*Math.PI*f*i/rate,s=Math.sin(phase),c=Math.cos(phase);
     ss+=s*s;cc+=c*c;sc+=s*c;ys+=a[i]*s;yc+=a[i]*c;
    }
    const det=ss*cc-sc*sc;
    return Math.hypot((cc*ys-sc*yc)/det,(ss*yc-sc*ys)/det);
   };
   const checkPitch=(a,l,h,w,m)=>{
    const got=carrier(a,l,h,hz(m)),wrong=carrier(a,l,h,hz(w));
    fail(Math.abs(got-level)<.0008&&wrong<.022,'written pair actually sounds a major second down',{l,h,w,m,got,wrong});
   };
   const pair=(plan,s,scale,kind)=>{
    const t=s.tick*scale,m=s.written.map(n=>n-2),seam=lead+s.second*t,end=lead+s.length*t;
    const event=(l,h,points)=>({atMs:l,endMs:h,points:points.map(([atMs,i])=>({atMs,hz:hz(m[i])})),gain:level,attackMs:16,releaseMs:36,wave:'sine'});
    equal(plan.durationMs,end+lead,'duration includes lead and fixed tail');
    if(kind==='slur')equal(plan.events,[event(lead,end,[[lead,0],[seam,1]])],'one unchanged-envelope stepped f0');
    if(kind==='reattack')equal(plan.events,[event(lead,seam,[[lead,0]]),event(seam,end,[[seam,1]])],'same exact pitch and written timings with two envelopes');
    if(kind==='rest'){
     const gapA=lead+s.restFirstEnd*t,gapB=lead+s.restSecondStart*t;
     equal(plan.events,[event(lead,gapA,[[lead,0]]),event(gapB,end,[[gapB,1]])],'actual score rest and two separate events');
     return {t,m,seam,end,gapA,gapB};
    }
    return {t,m,seam,end};
   };
   const out={};
   for(const [id,s] of Object.entries(spec)){
    const chosen=draft(id,s.pass,s.window,'as-written'), notatedReattack=draft(id,s.reattack,s.window,'as-written'),
     notatedRest=draft(id,s.rest,s.window,'as-written'), wrongIntent=draft(id,s.pass,s.window,'reattack');
    const get=(d,scope)=>M.auditionPlan(id,d,scope);
    equal(get(draft(id,s.pass,s.window,null),'practice'),null,'practice not implied from provisional draft');
    equal(get(chosen,'practice'),get(wrongIntent,'practice'),'wrong offered exercise is not different audio');
    equal(get(chosen,'part'),get(wrongIntent,'part'),'exercise does not modify source part');
    const pp=get(chosen,'part'),sourceExpected=s.notes.map((m,i)=>[lead+s.tick*s.partStarts[i],hz(m-2)]);
    equal(pp.durationMs,s.partTotal,'unchanged full part duration');
    equal(pp.events.flatMap(e=>e.points.map(p=>[p.atMs,p.hz])),sourceExpected,'all authored note clocks and real sounding carrier');
    const endings=pp.events.map(e=>e.endMs);
    equal(endings,(id==='guide'?[4,8,9,12]:[1,3,6,9]).map(t=>lead+s.tick*t),'separate rearticulation only where printed or different window');
    const v=get(chosen,'excerpt'),r=get(notatedReattack,'excerpt'),f=get(notatedRest,'excerpt'),
     vSlow=get(chosen,'practice'),rSlow=get(notatedReattack,'practice'),fSlow=get(notatedRest,'practice');
    const fastPair=pair(v,s,1,'slur'),slowPair=pair(vSlow,s,1.5,'slur');
    pair(r,s,1,'reattack');pair(rSlow,s,1.5,'reattack');
    const fastRest=pair(f,s,1,'rest'),slowRest=pair(fSlow,s,1.5,'rest');
    const rendered=[];
    // Sequential contexts deliberately avoid scheduling contention inside WPE.
    for(const plan of [v,r,f,vSlow,rSlow,fSlow,get(wrongIntent,'practice')])rendered.push(await render(plan));
    const measurements=[0,3].map((index,i)=>{
     const [correct,reattack,rest]=rendered.slice(index,index+3),p=i?slowPair:fastPair,rg=i?slowRest:fastRest;
     const {seam,end,m}=p,lo=seam-16,hi=seam-4;
     const linked=peak(correct,lo,hi),renewed=peak(reattack,lo,hi),mid=(rg.gapA+rg.gapB)/2;
     const actualRest=peak(rest,mid-30,mid+30), noRest=peak(correct,mid-30,mid+30);
     checkPitch(correct,lead+35,lead+125,s.written[0],m[0]);
     checkPitch(correct,seam+32,seam+122,s.written[1],m[1]);
     fail(linked>.099&&renewed<.051,'steady neutral slur envelope vs reattack valley',{linked,renewed,seam});
     fail(actualRest<2e-7&&noRest>.099,'programmed rest unlike actual contiguous score',{actualRest,noRest,mid});
     fail(peak(correct,end+2,end+55)<2e-7&&peak(correct,-20,76)<2e-7,'start and tail are silent',{end});
     return {seam,linked,renewed,actualRest,noRest};
    });
    let labelResidual=0;
    for(let i=0;i<rendered[3].length;i++)labelResidual=Math.max(labelResidual,Math.abs(rendered[3][i]-rendered[6][i]));
    fail(labelResidual<1e-6,'wrong label must not synthesize a different performance',labelResidual);
    out[id]={written:s.written,sounding:fastPair.m,measurements,labelResidual};
   }
   return out;
  },spec);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:browser.version(),rate:48000,idealScoreOnly:true,data}));
 }finally{await browser?.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
