'use strict';

// Browser-native OfflineAudioContext at 48k, checked against fixed examples
// independent of the implementation's event extraction and PCM renderer.
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {resolve}=require('node:path');
const playwright=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
assert.ok(['chromium','webkit'].includes(engine));
const origin='http://response-design-pcm.test';
const modulePath='/src/response-design-model.js';
const root=resolve(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
const policy={pads:{touch:true,keys:false,silent:true,manual:true},keys:{touch:false,keys:true,silent:true,manual:true},
  dual:{touch:true,keys:true,silent:true,manual:true},timed:{touch:false,keys:false,silent:false,manual:true},
  auto:{touch:true,keys:true,silent:true,manual:false}};
const fixtures=[
  {id:'guide',midi:60,hold:250,duration:1000,station:['touch','keys'], plans:[
    {label:'intact-onsets-and-ends',draft:['attack','rest','attack','hold'],runs:[[0,250],[500,1000]]},
    {label:'same-attack-count-misplaced',draft:['attack','hold','rest','attack'],runs:[[0,500],[750,1000]]},
    {label:'same-specific-attack-count-orphan',draft:['attack','attack','rest','hold'],runs:[[0,250],[250,500]]},
    {label:'blank-ends-held-note',draft:['attack','hold',null,'hold'],runs:[[0,500]]},
    {label:'no-implicit-onset',draft:['hold',null,'rest','hold'],runs:[]},
  ]},
  {id:'transfer',midi:67,hold:180,duration:1440,station:['silent','keys'],plans:[
    {label:'intact-holds',draft:['attack','hold','rest','attack','hold','hold','rest','rest'],runs:[[0,360],[540,1080]]},
    {label:'same-occupancy-reattack',draft:['attack','attack','rest','attack','hold','hold','rest','rest'],runs:[[0,180],[180,360],[540,1080]]},
    {label:'last-hold-to-restart',draft:['attack','hold','rest','attack','hold','attack','rest','rest'],runs:[[0,360],[540,900],[900,1080]]},
    {label:'blank-vs-rest',draft:[null,'hold','rest','attack',null,'hold','rest','attack'],runs:[[540,720],[1260,1440]]},
    {label:'silent-draft',draft:[null,null,null,null,null,null,null,null],runs:[]},
  ]},
];

(async()=>{
  const browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
    ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  try{
    const errors=[],context=await browser.newContext({serviceWorkers:'block'});
    await context.route('**/*',async route=>{
      const req=route.request(), u=new URL(req.url());
      if(req.method()!=='GET'||u.origin!==origin||u.search||(u.pathname!=='/'&&u.pathname!==modulePath)){
        errors.push(req.method()+' '+u.href);return route.abort();
      }
      if(u.pathname==='/')return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Native rhythm PCM witness</title>'});
      return route.fulfill({status:200,contentType:'text/javascript',body:await readFile(resolve(root,'.'+modulePath))});
    });
    const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
    assert.equal((await page.goto(origin)).status(),200);
    const results=await page.evaluate(async({fixtures,modulePath,policy})=>{
      const M=await import(modulePath);
      const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
      const rate=48000,lead=691,tail=1417;
      const need=(b,label)=>{if(!b)throw Error(label);};
      const same=(a,b,label)=>need(JSON.stringify(a)===JSON.stringify(b),label+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
      const f=ms=>ms*48;
      const options=Object.keys(policy);
      const out=[];
      for(const item of fixtures){
        const c=M.RESPONSE_DESIGN_CASES[item.id];
        same([c.id,c.midi,c.stepMs,c.score],[item.id,item.midi,item.hold,item.plans[0].draft],item.id+' fixture drift');
        const blank=M.createResponseDesignDraft(c.id);
        same(blank.routes,[null,null],item.id+' auto routing');
        same(blank.steps,c.score.map(()=>null),item.id+' initial answer leak');
        let draftChecks=0;
        for(const a of options)for(const b of options)for(const [i,p] of item.plans.entries()){
          const routes=[a,b];
          const access=item.station.map((required,j)=>policy[routes[j]][required]);
          const authorship=routes.map(r=>policy[r].manual);
          const supported=authorship.map((auth,j)=>auth&&access[j]);
          const rhythm=i===0;
          const g=M.gradeResponseDesign(c.id,{routes,steps:p.draft});
          same([g.access,g.authorship,g.routes,g.rhythm,g.passed],
            [access,authorship,supported,rhythm,supported.every(Boolean)&&rhythm],
            item.id+'/'+p.label+'/'+routes.join('+'));
          draftChecks++;
        }
        const pcmByPlan=[];
        const durationFrames=f(item.duration);
        let maxSampleError=0,insideSilence=0,peak=0;
        const witnesses=[];
        for(const p of item.plans){
          const label=item.id+'/'+p.label;
          const ctx=new Offline(1,lead+durationFrames+tail,rate);
          const expectedEvents=p.runs.map(([start,end])=>[start,end-start,item.midi,.18]);
          const actual=M.getResponseDesignEvents(item.id,p.draft).map(e=>[e.onsetMs,e.durationMs,e.midi,e.gain]);
          same(actual,expectedEvents,label+' wrong actual onset/offset');
          const b=M.renderResponseDesign(ctx,item.id,p.draft);
          same([b.numberOfChannels,b.sampleRate,b.length],[1,rate,durationFrames],label+' wrong buffer shape');
          const source=ctx.createBufferSource();source.buffer=b;source.connect(ctx.destination);
          source.start(lead/rate);
          const rendered=await ctx.startRendering();
          const full=rendered.getChannelData(0), pcm=full.subarray(lead,lead+durationFrames);
          same([rendered.numberOfChannels,rendered.sampleRate,rendered.length],[1,rate,lead+durationFrames+tail],label+' wrong native render shape');
          need(full.subarray(0,lead).every(x=>x===0)&&full.subarray(lead+durationFrames).every(x=>x===0),
            label+' native scheduler leaked in exact guards');
          const expected=p.runs.map(pair=>pair.map(f));
          let silent=0, localPeak=0;
          for(let k=0;k<pcm.length;k++){
            const span=expected.find(([a,b])=>k>=a&&k<b);
            if(!span){
              need(pcm[k]===0,label+' phantom note at frame '+k);
              silent++;
              continue;
            }
            const phase=k-span[0];
            const envelope=Math.min(1,phase/384,(span[1]-1-k)/768);
            const wanted=.18*envelope*Math.sin(2*Math.PI*440*2**((item.midi-69)/12)*phase/rate);
            const error=Math.abs(wanted-pcm[k]);
            need(Number.isFinite(error)&&error<=4e-8,label+' wrong PCM at frame '+k+' with residual '+error);
            maxSampleError=Math.max(maxSampleError,error);
            localPeak=Math.max(localPeak,Math.abs(pcm[k]));
          }
          need(p.runs.length ? localPeak>.17 : localPeak===0,label+' wrong activity peak');
          insideSilence+=silent;peak=Math.max(peak,localPeak);
          pcmByPlan.push(pcm);witnesses.push([p.label,actual,silent]);
        }
        const [correct,foil]=pcmByPlan;
        const step=item.hold;
        if(item.id==='guide'){
          need(witnesses[0][1].length===witnesses[1][1].length,'guide lost equal attack count');
          need(correct.subarray(f(500),f(750)).some(x=>Math.abs(x)>.1)
            && foil.subarray(f(500),f(750)).every(x=>x===0),'same-count misplaced onset did not move energy');
        }else{
          const edge=f(step);
          need(item.plans[0].draft.map(x=>x!=='rest').join()===item.plans[1].draft.map(x=>x!=='rest').join(),
            'held-out foil lost identical occupied cells');
          const center=correct.subarray(edge-24,edge+24);
          const restart=foil.subarray(edge-24,edge+24);
          const rms=x=>Math.sqrt(x.reduce((s,n)=>s+n*n,0)/x.length);
          need(rms(center)>.07&&rms(restart)<.012&&foil[edge-1]===0&&foil[edge]===0,
            'reattack did not create independent edge envelope');
          need(correct.subarray(f(540),f(1080)).every((x,i)=>x===foil[f(540)+i]),
            'altering early reattack also changed later event');
        }
        out.push({case:item.id,plans:item.plans.length,draftChecks,bodySamples:item.plans.length*durationFrames,
          exactGuardSamples:item.plans.length*(lead+tail),insideSilence,peak,maxSampleError,witnesses});
      }
      return out;
    },{fixtures,modulePath,policy});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,sampleRate:48000,results}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
