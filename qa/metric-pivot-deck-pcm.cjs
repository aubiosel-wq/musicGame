'use strict';

// Independent score and full-band 48 kHz PCM witness. A coincident attack at
// the seam alone is not a correct transition; both interval trains matter.
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const playwright = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
assert.ok(['chromium','webkit'].includes(engine));
const root = resolve(process.env.QA_STATIC_DIR || resolve(__dirname,'..'));
const origin = 'http://metric-pivot-deck-pcm.test/';
const files = new Set(['metric-pivot-deck-model.js','metric-pivot-deck-audio.js']);
const rows = [
  {id:'guide',oldBpm:90,base:[0,32000,64000],seam:96000,length:244000,rightPivot:'triplet-quarter',rightBpm:135,
    pivots:{quarter:[32000,64000], 'triplet-quarter':[53333,74667], 'dotted-quarter':[0,48000]},
    bpms:{60:[144000,192000,240000],90:[128000,160000,192000],135:[117333,138667,160000]}},
  {id:'transfer',oldBpm:144,base:[0,20000,40000,60000,80000,100000],seam:120000,length:214000,rightPivot:'dotted-quarter',rightBpm:96,
    pivots:{quarter:[80000,100000], 'triplet-quarter':[93333,106667], 'dotted-quarter':[60000,90000]},
    bpms:{96:[150000,180000,210000],144:[140000,160000,180000],216:[133333,146667,160000]}},
];

(async()=>{
  const browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
    ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{} )});
  try {
    const context=await browser.newContext({serviceWorkers:'block'}), problems=[];
    await context.route('**/*',async route=>{
      const req=route.request(), path=new URL(req.url()).pathname.slice(1);
      if (!req.url().startsWith(origin)||req.method()!=='GET') {
        problems.push('Unexpected request '+req.method()+' '+req.url()); return route.abort();
      }
      if (!path) return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Metric pivot PCM witness</title>'});
      if (!files.has(path)) { problems.push('Unexpected module '+path); return route.abort(); }
      return route.fulfill({status:200,contentType:'text/javascript',body:await readFile(resolve(root,'src',path))});
    });
    const page=await context.newPage(); page.on('pageerror',e=>problems.push(e.message));
    assert.equal((await page.goto(origin)).status(),200);
    const results=await page.evaluate(async rows=>{
      const M=await import('/metric-pivot-deck-model.js');
      const A=await import('/metric-pivot-deck-audio.js');
      const C=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
      const rate=48000,lead=937,tail=1251,pulse=2400,tolerance=1.3e-7;
      const need=(condition,message)=>{if(!condition)throw Error(message);};
      const eq=(actual,expected,message)=>need(JSON.stringify(actual)===JSON.stringify(expected),
        message+': '+JSON.stringify(actual)+' != '+JSON.stringify(expected));
      const build=(row,pivot,bpm)=>{
        const collect=(rail,frequency,amplitude,frames)=>frames.map(frame=>({rail,frame,frequency,amplitude,frames:pulse}));
        return [
          ...collect('old',210,.11,row.base),
          ...collect('pivot',540,.15,[...row.pivots[pivot],row.seam]),
          ...collect('new',770,.14,bpm===null?[]:[row.seam,...row.bpms[bpm]])
        ].sort((a,b)=>a.frame-b.frame);
      };
      const ideal=(length,events)=>{
        const out=new Float64Array(length);
        for (const e of events) {
          for (let x=1;x<pulse-1;x++){
            const ramp=x<240?x/240:x<=2039?1:(2399-x)/360;
            out[e.frame+x]+=Math.sin(x/rate*e.frequency*2*Math.PI)*e.amplitude*ramp;
          }
        }
        return Float32Array.from(out);
      };
      const compare=(actual,expected,tol,label)=>{
        let error=0;
        for(let i=0;i<actual.length;i++){
          const d=Math.abs(actual[i]-(expected?.[i]??0));
          need(Number.isFinite(d)&&d<=tol,label+' sample '+i+' diff '+d);
          error=Math.max(error,d);
        }
        return error;
      };
      const answerFor=(row,pivot,bpm)=>{
        const draft=M.setBpm(M.setPivot(M.makeDraft(row.id),pivot),bpm);
        const {pivot:p,bpm:b,passed}=M.gradeDraft(row.id,draft);
        const matchPivot=pivot===row.rightPivot,matchBpm=bpm===row.rightBpm;
        eq([p,b,passed],[matchPivot,matchBpm,matchPivot&&matchBpm],row.id+' independent grade '+pivot+'/'+bpm);
        return draft;
      };
      const report=[];
      for(const row of rows) {
        const blank=M.makeDraft(row.id);
        eq(blank,{pivot:null,bpm:null},row.id+' clean work order');
        eq([M.CASES[row.id].oldBpm,M.CASES[row.id].seamFrame],[row.oldBpm,row.seam],row.id+' locked source metadata');
        need(M.makePreview(row.id,blank,{kind:'draft'})===null,row.id+' blank draft currently sounds a guessed answer');
        const variants=[{kind:'source',pivot:row.rightPivot,bpm:null,draft:blank}];
        const sourcePlan=M.makePreview(row.id,blank,{kind:'source'});
        for(const pivot of Object.keys(row.pivots))for(const bpm of Object.keys(row.bpms).map(Number))
          variants.push({kind:'draft',pivot,bpm,draft:answerFor(row,pivot,bpm)});
        for(const v of variants.slice(1))eq(M.makePreview(row.id,v.draft,{kind:'source'}),sourcePlan,
          row.id+' editing the candidate changes original source evidence');
        let maxError=0, peak=0, overlap=0, silentFrames=0, bodySamples=0;
        const witness={};
        for(const v of variants){
          const tag=[row.id,v.kind,v.pivot,v.bpm].join('/');
          const plan=M.makePreview(row.id,v.draft,{kind:v.kind});
          const events=build(row,v.pivot,v.bpm);
          const length=events.at(-1).frame+4000;
          need(length<=row.length,tag+' out of chart bounds');
          bodySamples+=length;
          eq([plan.caseId,plan.kind,plan.sampleRate,plan.totalFrames,plan.seamFrame],
            [row.id,v.kind,rate,length,row.seam],tag+' plan header');
          eq(plan.events.map(e=>[e.rail,e.frame,e.frequency,e.amplitude,e.frames]),
            events.map(e=>[e.rail,e.frame,e.frequency,e.amplitude,e.frames]),tag+' overlap-aware event rail order');
          const off=new C(1,lead+length+tail,rate);
          const native=A.createMetricPivotBuffer(off,plan);
          eq([native.sampleRate,native.numberOfChannels,native.length],[rate,1,length],tag+' raw buffer shape');
          const {source,endTime}=A.scheduleMetricPivotPreview(off,off.destination,plan,lead/rate);
          eq([source.buffer.sampleRate,source.buffer.numberOfChannels,source.buffer.length],[rate,1,length],tag+' scheduled shape');
          need(Math.abs(endTime-(lead+length)/rate)<1e-9,tag+' wrong scheduled end');
          const rendered=await off.startRendering();
          eq([rendered.sampleRate,rendered.numberOfChannels,rendered.length],[rate,1,lead+length+tail],tag+' result shape');
          const pcm=rendered.getChannelData(0), actual=pcm.subarray(lead,lead+length);
          compare(pcm.subarray(0,lead),null,0,tag+' lead guard');
          compare(pcm.subarray(lead+length),null,0,tag+' tail guard');
          maxError=Math.max(maxError,compare(actual,ideal(length,events),tolerance,tag));
          const active=new Uint8Array(length);
          for(const e of events)for(let n=e.frame;n<e.frame+pulse;n++)active[n]++;
          let sounding=0;
          for(let i=0;i<actual.length;i++){
            peak=Math.max(peak,Math.abs(actual[i]));
            if (!active[i]) {
              need(actual[i]===0,tag+' unnotated sound at '+i); silentFrames++;
            } else if (active[i]>1) overlap++;
            if (Math.abs(actual[i])>.04) sounding++;
          }
          need(sounding>700,tag+' silent/attenuated render');
          const wKey=v.kind==='source'?'source':v.pivot+'/'+v.bpm;
          witness[wKey]=actual;
        }
        const prefix=row.rightPivot+'/'+row.rightBpm;
        const otherPivot='quarter',otherBpm=row.oldBpm;
        need(otherPivot!==row.rightPivot&&otherBpm!==row.rightBpm,row.id+' fixture foils do not differ');
        const correct=witness[prefix],wrongPivot=witness[otherPivot+'/'+row.rightBpm],wrongBpm=witness[row.rightPivot+'/'+otherBpm];
        const seamRange=[row.seam,row.seam+pulse];
        // Every draft hits the seam twice, so a local coincidence cannot pass.
        compare(correct.subarray(...seamRange),wrongPivot.subarray(...seamRange),0,row.id+' same seam despite wrong pivot');
        compare(correct.subarray(...seamRange),wrongBpm.subarray(...seamRange),0,row.id+' same seam despite wrong BPM');
        compare(correct.subarray(row.seam),wrongPivot.subarray(row.seam),0,row.id+' same BPM means outgoing-pivot-only error');
        compare(correct.subarray(0,row.seam),wrongBpm.subarray(0,row.seam),0,row.id+' same pivot means incoming-BPM-only error');
        compare(correct.subarray(0,row.seam),witness.source.subarray(0,row.seam),0,row.id+' source/correct draft carry same pivot before seam');
        need(correct.subarray(0,row.seam).some((x,i)=>Math.abs(x-wrongPivot[i])>.08),row.id+' wrong pivot not audible');
        need(correct.subarray(row.seam+pulse).some((x,i)=>Math.abs(x-wrongBpm[row.seam+pulse+i])>.08),row.id+' wrong BPM not audible');
        compare(witness.source.subarray(row.seam+pulse),null,0,row.id+' source has no incoming quarter train');
        const span=[...row.pivots[row.rightPivot],row.seam,...row.bpms[row.rightBpm]];
        const intervals=span.slice(1).map((x,i)=>x-span[i]);
        need(Math.max(...intervals)-Math.min(...intervals)<=1,row.id+' correct time-unit continuity outside frame rounding');
        need(peak>.18&&peak<.31,row.id+' wrong overlap headroom '+peak);
        report.push({case:row.id,plans:variants.length,bodySamples,guardSamples:variants.length*(lead+tail),
          seam:row.seam,continuousIntervals:intervals,exactSilentFrames:silentFrames,overlappingFrames:overlap,maxError,peak,
          independentGradeAxes:true,identicalSeamAcrossFoils:true});
      }
      return report;
    },rows);
    assert.deepEqual(problems,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,sampleRate:48000,results}));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
