'use strict';

// Native offline Web Audio witness. Pitch, physical route, attack times and
// the expected samples are authored independently of the lesson API.
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const playwright = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
assert.ok(['chromium','webkit'].includes(engine));
const root = resolve(process.env.QA_STATIC_DIR || resolve(__dirname,'..'));
const origin = 'http://harp-string-sweep-pcm.test/';
const modules = new Set(['harp-string-sweep-model.js','harp-string-sweep-audio.js','harp-pedal-banks-model.js']);
const fixture = {
  guide:{
    strings:['C4','D4','E4','F4','G4','A4','B4'], pitches:[60,63,63,66,66,69,72],
    pedal:[0,1,-1,1,-1,0,1], wrongLetter:'D', wrong:[60,62,63,66,66,69,72],
    pcs:[0,3,6,9], dedup:[0,1,3,5], start:80, step:95, width:68, total:780,
  },
  transfer:{
    strings:['B4','A4','G4','F4','E4','D4','C4'], pitches:[70,70,67,64,64,61,61],
    pedal:[1,-1,0,-1,0,1,-1], wrongLetter:'A', wrong:[70,69,67,64,64,61,61],
    pcs:[1,4,7,10], dedup:[0,2,3,5], start:110, step:120, width:84, total:1010,
  },
};

(async()=>{
  const browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE || undefined,
    ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  try {
    const context=await browser.newContext({serviceWorkers:'block'});
    const errors=[];
    await context.route('**/*',async route=>{
      const req=route.request();
      if(!req.url().startsWith(origin)||req.method()!=='GET'){
        errors.push('external request '+req.url()); return route.abort();
      }
      const name=new URL(req.url()).pathname.slice(1);
      if(!name) return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Sweep PCM witness</title>'});
      if(!modules.has(name)) { errors.push('unknown module '+name); return route.abort(); }
      return route.fulfill({status:200,contentType:'text/javascript',body:await readFile(resolve(root,'src',name))});
    });
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    assert.equal((await page.goto(origin)).status(),200);
    const results=await page.evaluate(async rows=>{
      const m=await import('/harp-string-sweep-model.js');
      const audio=await import('/harp-string-sweep-audio.js');
      const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
      const rate=48000, lead=1423, tail=1103, tol=1.5e-7;
      const letters='CDEFGAB';
      const eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
      const fail=(ok,msg)=>{if(!ok) throw Error(msg);};
      const pcset=seq=>[...new Set(seq.map(x=>x%12))].sort((a,b)=>a-b);
      const compare=(label,actual,expected,from=0,to=actual.length,limit=tol)=>{
        let max=0;
        for(let i=from;i<to;i++){
          const d=Math.abs(actual[i]-(expected?expected[i]:0));
          if(!Number.isFinite(d)||d>limit) throw Error(label+' mismatch at frame '+i+' difference '+d);
          max=Math.max(max,d);
        }
        return max;
      };
      const witness=(row,events)=>{
        const samples=new Float32Array(row.total*48);
        for(const event of events){
          const first=event.startMs*48, size=(event.endMs-event.startMs)*48;
          for(let j=0;j<size;j++){
            const t=j/48000, phase=880*Math.PI*2**((event.midi-69)/12)*t;
            const env=.15*Math.min(1,j/192,(size-1-j)/768)*Math.exp(-13.5*t);
            samples[first+j]=env*(.72*Math.sin(phase)+.20*Math.sin(phase*2)+.08*Math.sin(phase*3));
          }
        }
        return samples;
      };
      const report=[];
      for(const [id,row] of Object.entries(rows)){
        const canonical=row.strings.map((stringId,i)=>({stringId,midi:row.pitches[i],startMs:row.start+row.step*i,
          endMs:row.start+row.step*i+row.width}));
        const dedup=row.dedup.map(i=>canonical[i]);
        const wrongPitch=canonical.map((e,i)=>({...e,midi:row.wrong[i]}));
        const wrongOrder=canonical.map((e,i)=>({...e,stringId:row.strings[6-i],midi:row.pitches[6-i]}));
        const draft=(settings,order)=>{
          let d=m.makeDraft(id);
          for(let i=0;i<7;i++)d=m.setPedal(id,d,letters[i],settings[i]);
          for(const stringId of order)d=m.appendString(id,d,stringId);
          return d;
        };
        const empty=m.makeDraft(id);
        const proper=draft(row.pedal,row.strings);
        const missed=draft(row.pedal,dedup.map(e=>e.stringId));
        const backwards=draft(row.pedal,[...row.strings].reverse());
        const badP=row.pedal.map((v,i)=>letters[i]===row.wrongLetter?0:v);
        const mistuned=draft(badP,row.strings);
        const accept=m.gradeDraft(id,proper), noDuplicates=m.gradeDraft(id,missed);
        const reverse=m.gradeDraft(id,backwards), extra=m.gradeDraft(id,mistuned);
        fail(accept.pass&&accept.pitchSetMatch&&accept.exactPhysicalCoverage&&accept.orderMatch,id+' exact authored sweep');
        fail(noDuplicates.pitchSetMatch&&!noDuplicates.exactPhysicalCoverage&&!noDuplicates.pass,id+' dedup scoring not independent');
        fail(reverse.pitchSetMatch&&reverse.exactPhysicalCoverage&&!reverse.orderMatch&&!reverse.pass,id+' reverse scoring not independent');
        fail(!extra.pitchSetMatch&&extra.exactPhysicalCoverage&&extra.orderMatch&&!extra.pass,id+' wrong pedal scoring not independent');
        fail(eq(pcset(dedup.map(e=>e.midi)),row.pcs)&&!eq(pcset(row.wrong),row.pcs),id+' literal pitch sets');
        const p=(kind,d=empty)=>m.makePreview(id,d,{kind});
        fail(p('draft')===null,id+' empty draft must not schedule');
        const trials=[
          ['target',p('target'),canonical],['draft',p('draft',proper),canonical],
          ['dedup',p('dedup'),dedup],['wrong-pedal',p('wrong-pedal'),wrongPitch],
          ['wrong-order',p('wrong-order'),wrongOrder],['wrong-pedal-draft',p('draft',mistuned),wrongPitch],
          ['reverse-draft',p('draft',backwards),wrongOrder],
        ];
        const rendered={}; let bodySamples=0, silenceSamples=0, maxError=0;
        for(const [name,plan,expected] of trials){
          const label=id+'/'+name;
          fail(plan?.durationMs===row.total&&Array.isArray(plan.events)&&plan.events.length===expected.length,label+' plan shape');
          fail(eq(plan.events.map(e=>[e.stringId,e.midi,e.startMs,e.endMs]),
            expected.map(e=>[e.stringId,e.midi,e.startMs,e.endMs])),label+' MIDI, windows or string identity');
          const wanted=witness(row,expected);
          const ctx=new Offline(1,lead+wanted.length+tail,rate);
          const scheduled=audio.scheduleSweepPreview(ctx,ctx.destination,plan,lead/rate);
          fail(scheduled.source?.buffer?.length===wanted.length&&scheduled.source.buffer.sampleRate===rate&&
            Math.abs(scheduled.endTime-(lead+wanted.length)/rate)<1e-9,label+' exact buffer and transport end');
          const result=await ctx.startRendering();
          fail(result.sampleRate===rate&&result.length===lead+wanted.length+tail,label+' native sample clock');
          const out=result.getChannelData(0);
          compare(label+' preguard',out,null,0,lead,0);
          compare(label+' postguard',out,null,lead+wanted.length,out.length,0);
          const whole=out.subarray(lead,lead+wanted.length);
          maxError=Math.max(maxError,compare(label+' exact signal',whole,wanted));
          let boundary=0;
          for(const e of expected){
            compare(label+' unstruck gap',whole,null,boundary,48*e.startMs,0);
            silenceSamples+=48*e.startMs-boundary;
            boundary=48*e.endMs;
            fail(whole.subarray(e.startMs*48,boundary).some(x=>Math.abs(x)>.025),label+' no attack '+e.stringId);
          }
          compare(label+' final gap',whole,null,boundary,whole.length,0);
          silenceSamples+=whole.length-boundary+lead+tail;
          bodySamples+=whole.length;
          rendered[name]=whole;
        }
        compare(id+' target/draft',rendered.target,rendered.draft,0,rendered.target.length,0);
        compare(id+' wrong pedal and draft',rendered['wrong-pedal'],rendered['wrong-pedal-draft'],0,rendered.target.length,0);
        compare(id+' wrong order and draft',rendered['wrong-order'],rendered['reverse-draft'],0,rendered.target.length,0);
        const repeated=[];
        for(let i=1;i<canonical.length;i++){
          const a=canonical[i-1],b=canonical[i];
          if(a.midi!==b.midi)continue;
          fail(a.stringId!==b.stringId&&a.endMs<b.startMs,id+' collapse of equal-pitch identities');
          const wave=e=>rendered.target.subarray(e.startMs*48,e.endMs*48);
          compare(id+' same MIDI distinct strike bodies',wave(a),wave(b),0,wave(a).length,0);
          compare(id+' omitted duplicate window',rendered.dedup,null,b.startMs*48,b.endMs*48,0);
          repeated.push([a.stringId,b.stringId,a.midi,a.startMs,b.startMs]);
        }
        fail(repeated.length=== (id==='guide'?2:3),id+' adjacent equal pitch count');
        report.push({case:id,plans:trials.length,bodySamples,silenceSamples,maxError,repeated,
          sevenPhysicalStrikes:canonical.length,dedupPhysicalStrikes:dedup.length,dedupSamePitchSet:true,
          wrongOrderRejected:true,wrongPedalRejected:true});
      }
      return report;
    },fixture);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,sampleRate:48000,results}));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
