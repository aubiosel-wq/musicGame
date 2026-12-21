'use strict';

// Fixed external oracle: sample-point ambiguity, phase at the band edge, and
// actual 48 kHz mono monitor buffers through the browser's OfflineAudioContext.
const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const {resolve} = require('node:path');
const pw = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
assert.ok(['chromium','webkit'].includes(engine));
const root = resolve(process.env.QA_STATIC_DIR || resolve(__dirname,'..'));
const origin = 'http://sample-fold-pcm.test';
const path = '/src/sample-fold-model.js';
const fixtures = [
  {id:'guide',high:700,base:1000,alias:300,frequencies:[300,500,700],clocks:[1100,1400,1800],
    plans:[['source',null,700],['base',null,300],['proposed',1100,400],
      ['proposed',1400,700],['proposed',1800,700]]},
  {id:'transfer',high:950,base:1200,alias:250,frequencies:[250,600,950],clocks:[1500,1900,2400],
    plans:[['source',null,950],['base',null,250],['proposed',1500,550],
      ['proposed',1900,950],['proposed',2400,950]]},
];
(async()=>{
  const browser = await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
    ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  try {
    const errors = [], context = await browser.newContext({serviceWorkers:'block'});
    await context.route('**/*',async route=>{
      const req=route.request(), u=new URL(req.url());
      if(req.method()!=='GET'||u.origin!==origin||u.search||!['/',path].includes(u.pathname)){
        errors.push(req.method()+' '+u.href); return route.abort();
      }
      if(u.pathname==='/')return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Sample monitor oracle</title>'});
      return route.fulfill({status:200,contentType:'text/javascript',body:await readFile(resolve(root,'.'+path))});
    });
    const page = await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    assert.equal((await page.goto(origin)).status(),200);
    const results = await page.evaluate(async({path,fixtures})=>{
      const M=await import(path), Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
      const rate=48000, frames=24000, lead=631, tail=1439, ramp=720;
      const need=(ok,label)=>{if(!ok)throw Error(label);};
      const eq=(a,b,label)=>need(JSON.stringify(a)===JSON.stringify(b),label+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
      const wave=(hz,t,phase=0)=>Math.cos(2*Math.PI*hz*t+phase);
      const out=[];
      for(const f of fixtures){
        const item=M.SAMPLE_FOLD_CASES[f.id];
        eq([item.inputHz,item.baseClockHz,item.frequencyChoices,item.clockChoices],
          [f.high,f.base,f.frequencies,f.clocks],f.id+' contract drift');
        eq(M.createSampleFoldDraft(),{frequencyHz:null,clockHz:null},f.id+' initial draft');
        let drafts=0, highAliasResidual=0;
        for(const frequencyHz of [null,...f.frequencies])for(const clockHz of [null,...f.clocks]){
          const frequency=frequencyHz===f.alias, clock=clockHz===f.clocks[2];
          const actual=M.gradeSampleFold(f.id,{frequencyHz,clockHz});
          eq([actual.frequency,actual.clock,actual.passed],[frequency,clock,frequency&&clock],
            f.id+' independent draft '+JSON.stringify([frequencyHz,clockHz]));
          drafts++;
        }
        const compareAt=clock=>[f.high,f.alias].map(hz=>M.getSampleFoldSamples(f.id,clock,hz,17));
        const [oldHigh,oldLow]=compareAt(f.base), [fastHigh,fastLow]=compareAt(f.clocks[2]);
        for(const [clock,lists] of [[f.base,[oldHigh,oldLow]],[f.clocks[2],[fastHigh,fastLow]]]){
          for(const [j,group] of lists.entries()){
            need(group.length===17,f.id+' missing actual sample points');
            for(const [i,sample] of group.entries()){
              const t=i/clock;
              need(sample.index===i&&Math.abs(sample.timeMs-1e3*t)<1e-11
                &&Math.abs(sample.value-wave(j?f.alias:f.high,t))<5e-13,f.id+' wrong sample '+clock+'/'+i);
            }
          }
        }
        for(let i=0;i<oldHigh.length;i++){
          const delta=Math.abs(oldHigh[i].value-oldLow[i].value);
          highAliasResidual=Math.max(delta,highAliasResidual);
        }
        need(highAliasResidual<5e-13&&Math.abs(wave(f.high,.5/f.base)-wave(f.alias,.5/f.base))>.8,
          f.id+' old sample equality incorrectly identifies continuous source');
        need(fastHigh.some((x,i)=>Math.abs(x.value-fastLow[i].value)>.3),f.id+' repaired clock still aliases the original pair');
        const phase=Math.PI/3, eqClock=f.clocks[1], fastClock=f.clocks[2];
        for(let i=0;i<17;i++)need(Math.abs(wave(f.high,i/eqClock,phase)-wave(f.high,i/eqClock,-phase))<5e-13,
          f.id+' exact half-clock should erase sign of phase in this witness');
        need(Math.abs(wave(f.high,1/fastClock,phase)-wave(f.high,1/fastClock,-phase))>.5,
          f.id+' strict higher clock must distinguish phase witness');
        const renderedPlans=[];
        let maxSampleError=0;
        for(const [kind,clock,hz] of f.plans){
          const label=f.id+'/'+kind+'/'+clock, opts=clock===null?[]:[clock];
          need(M.getSampleFoldMonitorHz(f.id,kind,...opts)===hz,label+' wrong analytic monitor');
          const ctx=new Offline(1,lead+frames+tail,rate);
          const buffer=M.renderSampleFold(ctx,f.id,kind,...opts);
          eq([buffer.numberOfChannels,buffer.sampleRate,buffer.length],[1,rate,frames],label+' buffer shape');
          const source=ctx.createBufferSource();source.buffer=buffer;source.connect(ctx.destination);
          source.start(lead/rate);
          const rendered=await ctx.startRendering(), full=rendered.getChannelData(0), body=full.subarray(lead,lead+frames);
          eq([rendered.numberOfChannels,rendered.sampleRate,rendered.length],[1,rate,lead+frames+tail],label+' native render shape');
          need(full.subarray(0,lead).every(x=>x===0)&&full.subarray(lead+frames).every(x=>x===0),label+' exact guards leaked');
          let real=0, imag=0;
          for(let i=0;i<frames;i++){
            const e=Math.min(1,i/ramp,(frames-1-i)/ramp);
            const delta=Math.abs(body[i]-.18*e*wave(hz,i/rate));
            need(Number.isFinite(delta)&&delta<=4e-8,label+' wrong sample '+i+': '+delta);
            maxSampleError=Math.max(maxSampleError,delta);
            if(i>=4800&&i<14400){
              real+=body[i]*wave(hz,i/rate);
              imag+=body[i]*Math.sin(2*Math.PI*hz*i/rate);
            }
          }
          need(Math.abs(real-864)<.0001&&Math.abs(imag)<.0001,label+' wrong recovered full-cycle core frequency');
          renderedPlans.push(body);
        }
        need(renderedPlans[0].every((x,i)=>x===renderedPlans[3][i]&&x===renderedPlans[4][i]),
          f.id+' cosine audio alone should not certify equal-boundary clock');
        need(renderedPlans[1].some((x,i)=>Math.abs(x-renderedPlans[0][i])>.2),f.id+' base preview indistinguishable from high reference');
        out.push({case:f.id,plans:f.plans.length,frequencyHz:f.plans.map(p=>p[2]),drafts,
          bodySamples:f.plans.length*frames,exactGuardSamples:f.plans.length*(lead+tail),
          sampledPoints:4*17,edgePhasePairs:17,maxSampleError,highAliasResidual});
      }
      return out;
    },{path,fixtures});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,sampleRate:48000,results}));
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
