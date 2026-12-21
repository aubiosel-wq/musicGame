'use strict';

// Native browser witness. All source/tap times, gains, and terminal windows
// below are independent authored-case literals, not imports from the model.
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const playwright = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
assert.ok(['chromium', 'webkit'].includes(engine), 'Unsupported browser');
const root = resolve(process.env.QA_STATIC_DIR || resolve(__dirname, '..'));
const origin = 'http://impulse-overlap-native.test/';
const modules = new Set(['impulse-overlap-bench-model.js','impulse-overlap-bench-audio.js']);
const literal = {
  guide: { length:660, input:[[80,1],[200,.5]], early:[120,.5], late:[300,.25], foil:[90,240],
    together:200, empty:260, total:1 },
  transfer: { length:700, input:[[90,1],[250,-.5]], early:[160,.5], late:[270,-.25], foil:[130,220],
    together:250, empty:304, total:0 },
};
(async () => {
  const browser = await playwright[engine].launch({ executablePath:process.env.BROWSER_EXECUTABLE || undefined,
    ...(engine === 'chromium' ? { args:['--disable-dev-shm-usage'] } : {}) });
  try {
    const context = await browser.newContext({ serviceWorkers:'block' });
    const unexpected=[], errors=[];
    await context.route('**/*', async route => {
      const url = route.request().url();
      if (!url.startsWith(origin) || route.request().method()!=='GET') {
        unexpected.push(url); return route.abort();
      }
      const name = new URL(url).pathname.slice(1);
      if (!name) return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Offline PCM impulse witness</title>'});
      if (!modules.has(name)) { unexpected.push(url); return route.abort(); }
      return route.fulfill({status:200,contentType:'text/javascript',body:await readFile(resolve(root,'src',name))});
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    assert.equal((await page.goto(origin)).status(), 200);
    const results = await page.evaluate(async definition => {
      const model = await import('/impulse-overlap-bench-model.js');
      const audio = await import('/impulse-overlap-bench-audio.js');
      const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
      const rate=48000, lead=1423, tail=1301, tickN=1536, tolerance=1e-7;
      const fail = (ok, msg) => { if (!ok) throw Error(msg); };
      const compare = (label, actual, reference, begin=0, end=actual.length, limit=tolerance) => {
        let max=0, worst=-1;
        for (let i=begin;i<end;i++) {
          const delta=Math.abs(actual[i]-(reference?.[i]??0));
          fail(Number.isFinite(delta),label+' non-finite sample '+i);
          if(delta>max){max=delta;worst=i;}
        }
        fail(max<=limit,label+' max delta '+max+' at '+worst+' ('+actual[worst]+' vs '+reference?.[worst]+')');
        return max;
      };
      const tick = j => {
        const x = j / 48000;
        return .3 * (.78*Math.sin(1440*Math.PI*x) + .22*Math.sin(3060*Math.PI*x)) *
          Math.min(1,j/72,(1535-j)/336) * Math.exp(-105*x);
      };
      const authored = (inputs,taps) => {
        const groups = new Map();
        for(const [[at,iGain],s] of inputs) for(const [[offset,tGain],t] of taps) {
          const time=at+offset;
          let row=groups.get(time);
          if(!row) { row={at:time,gain:0,parts:[]}; groups.set(time,row); }
          const gain=iGain*tGain;
          row.gain+=gain;
          row.parts.push({source:s,tap:t,sourceAt:at,delay:offset,sourceGain:iGain,tapGain:tGain,gain});
        }
        return [...groups.values()].sort((a,b)=>a.at-b.at);
      };
      const ideal = (row, arrivals) => {
        const dst = new Float32Array(row.length*48);
        for(const {at,gain} of arrivals) for(let j=0;j<tickN;j++) dst[48*at+j]+=gain*tick(j);
        return dst;
      };
      const partsKey = row => row.parts.map(({source,tap,sourceAt,delay,sourceGain,tapGain,gain})=>
        [source,tap,sourceAt,delay,sourceGain,tapGain,gain]).sort((a,b)=>a.join().localeCompare(b.join()));
      const witness = (label,actual,expected) => {
        fail(actual?.length===expected.length,label+' arrival count '+actual?.length+'/'+expected.length);
        for(let i=0;i<expected.length;i++){
          const want=expected[i], get=actual[i];
          fail(get.at===want.at && get.gain===want.gain,label+' incorrect arrival '+JSON.stringify(get));
          fail(JSON.stringify(partsKey(get))===JSON.stringify(partsKey(want)),label+' bad provenance '+JSON.stringify(get));
        }
      };
      const out=[];
      for (const [id,row] of Object.entries(definition)) {
        const init = model.makeDraft(id);
        const delays = (a,b) => model.setDelay(id,model.setDelay(id,init,'r1',a),'r2',b);
        let correct=delays(row.early[0],row.late[0]);
        fail(!model.gradeDraft(id,correct).pass,id+' exact timings must still need the player prediction');
        correct=model.setPrediction(id,correct,row.total);
        const wrongTime=model.setPrediction(id,delays(...row.foil),row.total);
        const wrongGain=model.setPrediction(id,delays(row.early[0],row.late[0]),id==='guide'?0:1);
        fail(model.gradeDraft(id,correct).pass && !model.gradeDraft(id,wrongTime).pass && !model.gradeDraft(id,wrongGain).pass,
          id+' grade must distinguish time, coefficient and signed polarity');
        const input=row.input.map((v,i)=>[v,'p'+(i+1)]);
        const direct=[[0,1],'direct'];
        const taps=[direct,[row.early,'r1'],[row.late,'r2']];
        const foilTaps=[direct,[[row.foil[0],row.early[1]],'r1'],[[row.foil[1],row.late[1]],'r2']];
        const dry=authored(input,[direct]);
        const room=authored(input.slice(0,1),taps);
        const wet=authored(input,taps);
        const second=authored(input.slice(1),taps);
        const foil=authored(input,foilTaps);
        fail(wet.reduce((n,x)=>n+x.parts.length,0)===foil.reduce((n,x)=>n+x.parts.length,0),
          id+' delay foil must retain authored operation count');
        const preview=(kind,draft=init)=>model.makePreview(id,draft,{kind});
        fail(!preview('draft'),id+' cannot arm draft with unassigned taps');
        const witnessPlan=preview('witness');
        const secondBranchPlan={...witnessPlan,arrivals:witnessPlan.arrivals.flatMap(a=>{
          const parts=a.parts.filter(p=>p.source==='p2');
          return parts.length ? [{...a,parts,gain:parts.reduce((sum,p)=>sum+p.gain,0)}] : [];
        })};
        const cases=[
          ['dry',preview('dry'),dry],
          ['first-source-room',preview('room'),room],
          ['combined',witnessPlan,wet],
          ['second-source-room',secondBranchPlan,second],
          ['foil',preview('foil'),foil],
          ['matching-draft',preview('draft',correct),wet],
          ['wrong-times-as-draft',preview('draft',wrongTime),foil],
          ['wrong-prediction-is-not-audio',preview('draft',wrongGain),wet],
        ];
        witness(id+' exact model draft',model.traceDraft(id,correct),wet);
        const collision=wet.find(e=>e.at===row.together);
        fail(collision?.parts.length===2 && collision.gain===row.total &&
          !wet.some(e=>e.at===row.empty),id+' independent collision and empty references');
        const buffers={}; let bodySamples=0, guardSamples=0, maxError=0;
        for(const [label,plan,arrivals] of cases){
          const prefix=id+'/'+label;
          fail(plan?.durationMs===row.length,prefix+' wrong plan duration');
          witness(prefix,plan.arrivals,arrivals);
          const expected=ideal(row,arrivals);
          const ctx=new Offline(1,lead+expected.length+tail,rate);
          const native=audio.scheduleImpulsePreview(ctx,ctx.destination,plan,lead/rate);
          fail(native?.source?.buffer?.sampleRate===rate &&
            native.source.buffer.length===expected.length &&
            Math.abs(native.endTime-(lead+expected.length)/rate)<1e-9,prefix+' wrong native buffer / end clock');
          const rendered=await ctx.startRendering();
          fail(rendered.sampleRate===rate && rendered.length===lead+expected.length+tail,prefix+' wrong context shape');
          const samples=rendered.getChannelData(0);
          compare(prefix+' native prefix',samples,null,0,lead,0);
          compare(prefix+' native suffix',samples,null,lead+expected.length,samples.length,0);
          const body=samples.subarray(lead,lead+expected.length);
          maxError=Math.max(maxError,compare(prefix+' signed waveform',body,expected));
          bodySamples+=body.length; guardSamples+=lead+tail;
          buffers[label]=body;
        }
        const begin=48*row.together, end=begin+tickN;
        const waveform=buffers.combined;
        const branchA=buffers['first-source-room'];
        const branchB=buffers['second-source-room'];
        const sum=new Float32Array(waveform.length);
        for(let i=0;i<sum.length;i++) sum[i]=branchA[i]+branchB[i];
        compare(id+' native two source branch sum across full rendered body',waveform,sum);
        compare(id+' second-input direct leg at collision',branchB,buffers.dry,begin,end,0);
        fail(branchA.subarray(begin,end).some(x=>Math.abs(x)>.025) &&
          branchB.subarray(begin,end).some(x=>Math.abs(x)>.025),id+' both components must individually sound');
        compare(id+' late non-arrival window',waveform,null,48*row.empty,48*row.empty+tickN,0);
        fail(!wet.some(e=>e.at===38),id+' UI comparison window should have zero contributions');
        compare(id+' UI early comparison window',waveform,null,38*48,38*48+tickN,0);
        if(row.total===0) compare(id+' true signed cancellation',waveform,null,begin,end,0);
        else fail(waveform.subarray(begin,end).some(x=>Math.abs(x)>.1),id+' constructive window must sound');
        compare(id+' reference equals successful draft',buffers['matching-draft'],waveform,0,waveform.length,0);
        compare(id+' prediction cannot modify samples',buffers['wrong-prediction-is-not-audio'],waveform,0,waveform.length,0);
        compare(id+' foil equals wrong-times draft',buffers['wrong-times-as-draft'],buffers.foil,0,waveform.length,0);
        fail(buffers.foil.some((v,i)=>Math.abs(v-waveform[i])>.02),id+' foil must alter emitted samples');
        out.push({case:id,plans:cases.length,pcmSamples:bodySamples,nativeGuardSamples:guardSamples,maxError,
          collisionMs:row.together,collisionGain:row.total,collisionContributions:2,
          emptyMs:[38,row.empty],emptyContributions:0,renderedSourceBranchSum:true});
      }
      return out;
    },literal);
    assert.deepEqual(errors,[]);
    assert.deepEqual(unexpected,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,sampleRate:48000,results}));
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
