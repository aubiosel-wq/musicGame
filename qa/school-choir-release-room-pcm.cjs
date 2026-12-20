'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44922),origin='http://127.0.0.1:'+port;
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok)break;if(i>=100)throw Error('local server missing');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage({serviceWorkers:'block'}),offsite=[],errors=[];
  p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const q=r.request();
   if(new URL(q.url()).origin===origin&&q.method()==='GET')return r.continue();offsite.push(q.url());return r.abort();
  });await p.goto(origin+'/');
  const rows=await p.evaluate(async()=>{
   const M=await import('/src/school-choir-release-room-model.js'),T=await import('/src/school-choir-release-room-audio.js');
   const sr=48000,f=ms=>Math.round((ms+100)*48);
   async function render(p){
    const ledger=[],native=new OfflineAudioContext(2,f(p.durationMs+40),sr);
    class Tested {
     state='running';currentTime=0;sampleRate=sr;destination=native.destination;
     addEventListener(){}
     createGain(){return native.createGain();}
     createStereoPanner(){return native.createStereoPanner();}
     createBuffer(...a){return native.createBuffer(...a);}
     createOscillator(){return this.wrap(native.createOscillator(),'tone');}
     createBufferSource(){return this.wrap(native.createBufferSource(),'marker');}
     wrap(o,kind){const start=o.start.bind(o),stop=o.stop.bind(o),probe={kind};
      if(o.context!==native)throw Error('Unexpected native context');
      o.start=t=>{probe.start=Math.round(t*sr);probe.hz=o.frequency?.value??null;probe.frames=o.buffer?.length??null;ledger.push(probe);return start(t);};
      o.stop=t=>{probe.end=Math.round(t*sr);return stop(t);};return o;}
    }
    if(!await T.createChoirReleaseTransport({audio:()=>Tested}).start(p))throw Error('Expected an actual audio schedule');
    const pcm=await native.startRendering();
    if(pcm.sampleRate!==sr||ledger.length!==p.events.length||!ledger.every((x,i)=>{
     const e=p.events[i];return x.start===f(e.startMs)&&x.end===f(e.endMs)&&(e.hz===null?x.kind==='marker'&&x.frames===864:
      x.kind==='tone'&&Math.abs(x.hz-e.hz)<.002);
    }))throw Error('Bad native ledger');
    return [pcm.getChannelData(0).slice(),pcm.getChannelData(1).slice()];
   }
   function plan(id,c,r,s){const d=M.startingDraft(id),change=c===null?d:M.update(id,d,{type:'section',section:id==='guide'?'a':'b',closureTick:c,releaseTick:r});
    return M.auditionPlan(id,change,{version:'draft',scope:s});}
   function measure([a,b],fun){
    let peak=0;for(let c=0;c<2;c++)for(let i=f(a);i<f(b);i++)peak=Math.max(peak,Math.abs(fun(c,i)));
    return peak;
   }
   const compare=(a,b,window)=>measure(window,(ch,i)=>a[ch][i]-b[ch][i]);
   const area=(a,w)=>measure(w,(ch,i)=>a[ch][i]);
   const gs=await render(plan('guide',null,null,'a-next')),gf=await render(plan('guide',46,48,'a-next'));
   const tw=await render(plan('transfer',null,null,'b-next')),tr=await render(plan('transfer',47,48,'b-next'));
   const gb=await render(plan('guide',46,48,'b'));
   const gOnly=await render(plan('guide',46,48,'a'));
   const tOnly=await render(plan('transfer',47,48,'b'));
   return {
    earlyGuideTone:area(gs,[1770,1810]),extendedGuideTone:area(gf,[1770,1810]),unchangedGuideMarker:compare(gs,gf,[1922,1936]),
    guidePreFixUnchanged:compare(gs,gf,[50,1680]),unchangedGuideNext:compare(gs,gf,[2090,2230]),
    originalWrongTransferMarker:compare(tw,tr,[2252,2267]),shiftedTransferMarker:compare(tw,tr,[2162,2177]),
    followingCueAloneUnchanged:compare(tw,tr,[2280,2410]),realFollowingCuePeak:area(tr,[2290,2410]),
    noCueOnScopedSections:[area(gOnly,[2090,2230]),area(gb,[2090,2230]),area(tOnly,[2290,2410])],
    originalMarkerNotNoiseOutside:area(tw,[2273,2280]),nativeSampleRate:sr
   };
  });
  for(const key of ['earlyGuideTone','unchangedGuideMarker','guidePreFixUnchanged','unchangedGuideNext','followingCueAloneUnchanged'])A.equal(rows[key],0,key);
  for(const key of ['extendedGuideTone','originalWrongTransferMarker','shiftedTransferMarker','realFollowingCuePeak'])A.ok(rows[key]>.015,key+': '+rows[key]);
  A.deepEqual(rows.noCueOnScopedSections,[0,0,0]);A.deepEqual(errors,[]);A.deepEqual(offsite,[]);
  console.log(JSON.stringify({engine,version:browser.version(),rows,softwareOnly:true}));
 }finally{await browser?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
