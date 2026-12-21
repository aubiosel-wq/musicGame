'use strict';
// Original bounded dry-bus calibration through actual browser OfflineAudioContext;
// the authored sample is independent of physical sticks, technique, or latency.
const assert = require('node:assert/strict');
const { readFile, realpath } = require('node:fs/promises');
const { resolve } = require('node:path');
const pw = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const built = Boolean(process.env.QA_STATIC_DIR);
const origin = 'http://snare-grace-oracle.test';
const paths = ['/src/snare-grace-model.js', '/src/snare-grace-audio.js'];
const fixtures = [
  {id:'guide',tempo:120,duration:1500,flam:[455,477,500],drag:[955,977,1000],
    valid:{flam:['','soft-L','accent-R'],drag:['soft-R','soft-R','accent-L']}},
  {id:'transfer',tempo:100,duration:1800,flam:[552,576,600],drag:[1152,1176,1200],
    valid:{flam:['','soft-R','accent-L'],drag:['soft-L','soft-L','accent-R']}},
];

(async()=>{
  assert.ok(['chromium','webkit'].includes(engine));
  const root = await realpath(process.env.QA_STATIC_DIR || resolve(__dirname,'..'));
  const browser = await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
    ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  try {
    const errors=[], context=await browser.newContext({serviceWorkers:'block'});
    await context.route('**/*',async route=>{
      const req=route.request(), url=new URL(req.url());
      if(req.method()!=='GET'||url.origin!==origin||url.search||!['/',...paths].includes(url.pathname)){
        errors.push(req.method()+' '+url.href); return route.abort();
      }
      if(url.pathname==='/')return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Dry snare oracle</title>'});
      return route.fulfill({status:200,contentType:'text/javascript',body:await readFile(resolve(root,'.'+url.pathname))});
    });
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    assert.equal((await page.goto(origin)).status(),200);
    const results=await page.evaluate(async({paths,fixtures})=>{
      const [model,audio]=await Promise.all(paths.map(p=>import(p)));
      const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
      const rate=48000, strikeFrames=960, before=557, after=1613, ids=['flam','drag'];
      const need=(ok,label)=>{if(!ok)throw Error(label);};
      const eq=(a,b,label)=>need(JSON.stringify(a)===JSON.stringify(b),label+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
      need(Offline,'native OfflineAudioContext absent');
      // Integer arbitrary-precision reference for the independently specified
      // 32-bit dropout-free impulse. No application PCM enters the oracle.
      let seed=0x4d595df4n;
      const impulse=Float64Array.from({length:strikeFrames},(_,i)=>{
        seed=(1664525n*seed+1013904223n)%4294967296n;
        const noise=Number(seed)/2147483648-1, t=i/rate;
        return (1-i/strikeFrames)**2*(.70*noise+.18*Math.sin(Math.PI*422*t)+.12*Math.sin(Math.PI*698*t));
      });
      const expected=(f,choices)=>({
        durationMs:f.duration,
        events:ids.flatMap(lineId=>choices[lineId].flatMap((value,slot)=>{
          if(!value)return [];
          const [dynamic,hand]=value.split('-');
          return [{lineId,slot,atMs:f[lineId][slot],hand,dynamic}];
        })),
      });
      const safeEdit=(base,line,slot,newValue)=>({...base,[line]:base[line].map((v,i)=>i===slot?newValue:v)});
      const results=[];
      for(const f of fixtures){
        const spec=model.SNARE_GRACE_CASES.find(c=>c.id===f.id);
        eq([spec.tempoBpm,spec.durationMs], [f.tempo,f.duration],f.id+' independent case');
        eq(spec.lines.map(x=>[x.id,x.mainHand,x.slotsMs]),
          ids.map(id=>[id,f.valid[id][2].slice(-1),f[id]]),f.id+' scheduled roles');
        const flip=f.valid.flam[1].endsWith('L')?'R':'L', hit=f.valid.flam[1];
        const variants=[
          ['correct',f.valid],
          ['early-flam',{...f.valid,flam:[hit,'',f.valid.flam[2]]}],
          ['wrong-hand',safeEdit(f.valid,'flam',1,'soft-'+flip)],
          ['accented-grace',safeEdit(f.valid,'flam',1,'accent-'+hit.slice(-1))],
          ['no-second-drag',safeEdit(f.valid,'drag',1,'')],
          ['blank',{flam:['','',''],drag:['','','']}],
        ];
        const records=new Map();
        let total=0,countGuards=0,attacks=0,maxError=0,exactInternalSilence=0;
        for(const [name,choices] of variants){
          const label=f.id+'/'+name, plan=expected(f,choices);
          const got=model.snareGracePlan(f.id,choices);
          // Independent plan key check cannot pass just from the same
          // waveform: e.g. plain opposite-hand evidence is inaudible in this model.
          eq(got.durationMs,plan.durationMs,label+' duration');
          eq(got.events.map(x=>[x.lineId,x.slot,x.atMs,x.hand,x.dynamic]),
            plan.events.map(x=>[x.lineId,x.slot,x.atMs,x.hand,x.dynamic]),label+' actual draft event identities');
          const frames=plan.durationMs*48;
          const reference=new Float64Array(frames), mask=new Uint8Array(frames);
          for(const hit of plan.events){
            const first=hit.atMs*48, level=hit.dynamic==='accent'?.64:.22;
            need(mask[first]===0&&mask[first+strikeFrames-1]===0,label+' authored attacks overlap');
            for(let i=0;i<strikeFrames;i++){reference[first+i]+=level*impulse[i];mask[first+i]=1;}
            need(reference[first]!==0,label+' authored strike begins silently');
            attacks++;
          }
          const raw=audio.renderSnareGracePCM(got);
          need(raw instanceof Float32Array&&raw.length===frames,label+' raw mono shape');
          const checks=name==='correct'?[1,.375]:[1];
          for(const outputGain of checks){
            const ctx=new Offline(1,before+frames+after,rate);
            const tap=ctx.createGain();tap.connect(ctx.destination);
            const playback=audio.playSnareGrace(ctx,got,
              outputGain===1?{when:before/rate}:{when:before/rate,gain:outputGain,destination:tap});
            const source=playback?.source;
            need(typeof playback.stop==='function'&&source?.buffer,label+' did not use source-backed playback');
            eq([source.buffer.numberOfChannels,source.buffer.sampleRate,source.buffer.length],[1,rate,frames],label+' native input shape');
            const input=source.buffer.getChannelData(0);
            const rendered=await ctx.startRendering(), full=rendered.getChannelData(0);
            eq([rendered.numberOfChannels,rendered.sampleRate,rendered.length],[1,rate,frames+before+after],label+' native output shape');
            need(full.subarray(0,before).every(x=>x===0)&&full.subarray(before+frames).every(x=>x===0),label+' exact outer guards leaked');
            const body=full.subarray(before,before+frames);
            for(let i=0;i<frames;i++){
              const delta=Math.max(Math.abs(input[i]-reference[i]),Math.abs(raw[i]-reference[i]),Math.abs(body[i]-outputGain*reference[i]));
              need(Number.isFinite(delta)&&delta<=6e-8,label+' sample '+i+': '+delta);
              if(mask[i]===0) {
                need(input[i]===0&&raw[i]===0&&body[i]===0,label+' internal silence leaked at '+i);
                exactInternalSilence++;
              }
              maxError=Math.max(maxError,delta);
            }
            if(outputGain===1)records.set(name,body);
            total+=frames;countGuards+=before+after;
          }
        }
        const sameHandAudio=records.get('correct').every((v,i)=>v===records.get('wrong-hand')[i]);
        need(sameHandAudio,f.id+' identical hand timbre changed');
        for(const foil of ['early-flam','accented-grace','no-second-drag']){
          const difference=records.get(foil).some((v,i)=>Math.abs(v-records.get('correct')[i])>.035);
          need(difference,f.id+' lost audible '+foil+' foil');
        }
        results.push({case:f.id,plans:variants.length,nativeRenders:variants.length+1,attacks,
          samples:total,exactGuardSamples:countGuards,exactInternalSilence,maxError,sameHandAudio});
      }
      return results;
    },{paths,fixtures});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built,sampleRate:48000,results}));
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
