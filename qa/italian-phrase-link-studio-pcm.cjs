// Actual signed 48 kHz sample windows from the new renderer; no device or pronunciation assessment.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6463),root=process.env.QA_TREE||resolve(__dirname,'..'),origin='http://127.0.0.1:'+port;
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});
 let browser;
 try{
  A.ok(await Promise.race([once(server.stdout,'data').then(([x])=>String(x).includes(origin)),once(server,'exit').then(()=>false)]));
  browser=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
  const page=await browser.newPage();
  await page.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await page.goto(origin+'/italian-phrase-link-studio.html');
  const results=await page.evaluate(async()=>{
   const m=await import('/src/italian-phrase-link-studio-model.js');
   const {renderItalianPhraseLink:render}=await import('/src/italian-phrase-link-studio-audio.js');
   const rate=48000,zero=.077,ix=ms=>Math.round((zero+ms/1000)*rate),hz=n=>440*2**((n-69)/12),ok=(v,t)=>{if(!v)throw Error(t);};
   function rms(x,a,b){let z=0;for(let i=ix(a);i<ix(b);i++)z+=x[i]**2;return Math.sqrt(z/(ix(b)-ix(a)));}
   function diff(x,y,a,b){let z=0;for(let i=ix(a);i<ix(b);i++)z=Math.max(z,Math.abs(x[i]-y[i]));return z;}
   function pairDiff(x,y,a,b){return Math.max(...x.map((left,i)=>diff(left,y[i],a,b)));}
   function power(x,a,b,f){
    let re=0,im=0;const n=ix(b)-ix(a);
    for(let j=0;j<n;j++){
     const q=x[ix(a)+j]*(.5-.5*Math.cos(2*Math.PI*j/(n-1))),t=2*Math.PI*f*j/rate;
     re+=q*Math.cos(t);im+=q*Math.sin(t);
    }
    return re*re+im*im;
   }
   const receipts={};
   for(const [id,g,total,t2,ca,cb,noise,la,preposition] of [
    ['guide',48,1536,16,14,11,22,55,58],['transfer',44,1408,20,18,14,24,56,60]
   ]){
    const assign=(d,t,token,end,onset,release='one')=>Object.entries({token,end,onset,release}).reduce((v,[kind,value])=>m.update(id,v,{kind,take:t,value}),d);
    const base=assign(assign(m.emptyDraft(id),'a','la',ca,t2),'b','a',cb,t2),plan=(t,d=base)=>m.auditionPlan(id,t,d);
    const a=plan('a'),b=plan('b'),duplicate=plan('b',assign(base,'b','a',cb-1,t2,'two')),late=plan('b',assign(base,'b','a',cb+1,t2+1));
    const otherWord=plan('b',assign(base,'b','la',cb,t2)),reference=plan('fixed');
    const marker=e=>e.voice==='context',piano=e=>e.voice==='piano',voice=e=>e.voice==='vowel'||e.voice==='release',v2=e=>e.id==='v2',any=()=>true;
    async function pcm(p,f){
     const ctx=new OfflineAudioContext(2,Math.ceil((zero+total/1000+.10)*rate),rate);
     render(ctx,{...p,events:p.events.filter(f)},zero);
     const w=await ctx.startRendering();ok(w.sampleRate===rate&&w.numberOfChannels===2,'native stereo and rate');
     return [w.getChannelData(0),w.getChannelData(1)];
    }
    const [[av],[bv],[dv],[v2b],[v2n],pa,pb,pf,[ml],[ma],allB,allWrong]=await Promise.all([
     [a,voice],[b,voice],[duplicate,voice],[b,v2],[late,v2],[a,piano],[b,piano],[reference,piano],
     [a,marker],[b,marker],[b,any],[otherWord,any]
    ].map(([p,f])=>pcm(p,f)));
    const target=t2*g,primary=target-noise,extra=primary-g;
    const closedA=rms(av,ca*g+3,primary-3),closedB=rms(bv,cb*g+3,primary-3),aStillVoiced=rms(av,cb*g+11,ca*g-9);
    const extraSound=rms(dv,extra+3,extra+noise-3),noExtra=rms(bv,extra+3,extra+noise-3);
    const onTime=rms(v2b,target+7,target+g-5),lateAbsent=rms(v2n,target+7,target+g-5),latePresent=rms(v2n,target+g+7,target+2*g-5);
    const pianoMaxDiff=Math.max(pairDiff(pa,pb,0,total),pairDiff(pa,pf,0,total));
    const exteriorMaxDiff=Math.max(pairDiff(allB,allWrong,0,2*g-1),pairDiff(allB,allWrong,3*g+1,total));
    const x=2*g+5,y=3*g-5,contextRms=[rms(ml,x,y),rms(ma,x,y)];
    const contextSelect=[power(ml,x,y,hz(la))/power(ml,x,y,hz(preposition)),power(ma,x,y,hz(preposition))/power(ma,x,y,hz(la))];
    const wrong=m.grade(id,assign(base,'b','la',ca,t2)).takes[1];
    ok(wrong.closurePass&&!wrong.contextPass&&!wrong.pass,'wrong token independent');
    ok(closedA===0&&closedB===0&&aStillVoiced>.005,'true vocal closure');
    ok(extraSound>.001&&noExtra===0,'actual extra burst');
    ok(onTime>.005&&lateAbsent===0&&latePresent>.005,'actual shifted next vowel');
    ok(pianoMaxDiff<1e-6&&exteriorMaxDiff<1e-6,'piano and timing outside token window unchanged');
    ok(contextRms.every(k=>k>.002)&&contextSelect.every(k=>k>1.2),'separate abstract context chimes');
    receipts[id]={rate,closuresMs:[primary-ca*g,primary-cb*g],closedA,closedB,aStillVoiced,extraSound,noExtra,onTime,lateAbsent,latePresent,pianoMaxDiff,exteriorMaxDiff,contextRms,contextSelect};
   }
   return receipts;
  });
  console.log(JSON.stringify({engine,version:browser.version(),results,physicalAudio:false,pronunciationAssessed:false}));
 }finally{if(browser)await browser.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
