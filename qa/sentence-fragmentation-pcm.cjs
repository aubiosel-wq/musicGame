'use strict';

// Native 48 kHz OfflineAudioContext. The independent witness only imports the
// lesson modules as the system under test, never to derive its expected score.
const A = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
const type = { chromium, webkit }[engine];
A.ok(type, 'Choose Chromium or WebKit with QA_BROWSER');
const root = path.resolve(process.env.QA_STATIC_DIR || path.join(__dirname, '..'));
const names = new Set(['sentence-fragmentation-model.js', 'sentence-fragmentation-audio.js']);
const local = 'http://sentence-audio.test/';

const guideBars = [[72,76,79],[72,79,76],[72,76,79],[72,79,76],null,null,[67,74,71],[72]];
const transferBars = [[65,69,60],[65,72,69],[65,69,60],[65,72,69],null,null,[67,70,72],[65]];
const scores = {
  guide: { bpm:120, beat:0.5, offsets:[0,1,2.5], lengths:[.75,1,1.25], last:3.5,
    barNotes:guideBars, expected:{
      anchors:[[],[]],derived:[[74,78,81],[62,66,69]],
      foil:[[74,69,78],[62,57,66]],whole:[[74,78,81],[74,81,78]]
    }, right:'head' },
  transfer: { bpm:150, beat:0.4, offsets:[0,.75,2], lengths:[.5,.9,1.5], last:3.45,
    barNotes:transferBars, expected:{
      anchors:[[],[]],derived:[[72,79,76],[60,67,64]],
      foil:[[72,76,79],[60,64,67]],whole:[[72,76,67],[72,79,76]]
    }, right:'tail' }
};

(async()=>{
  const browser = await type.launch({
    executablePath: process.env.BROWSER_EXECUTABLE || undefined,
    ...(engine === 'chromium' ? {args:['--disable-dev-shm-usage']} : {})
  });
  try {
    const page = await browser.newPage();
    try {
      await page.route(local + '**', async r => {
        const id = new URL(r.request().url()).pathname.slice(1);
        if (!id) return r.fulfill({status:200, contentType:'text/html', body:'<!doctype html><title>Phrase timing witness</title>'});
        if (names.has(id)) return r.fulfill({status:200, contentType:'text/javascript',
          body:await readFile(path.join(root, 'src', id))});
        return r.abort();
      });
      A.equal((await page.goto(local)).status(), 200);
      const proof = await page.evaluate(async entries => {
        const model = await import('/sentence-fragmentation-model.js');
        const audio = await import('/sentence-fragmentation-audio.js');
        const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        const rate=48000, lead=1920, tail=2048;
        const demand=(ok,m)=>{if(!ok)throw Error(m);};
        const equal=(x,y,m)=>demand(JSON.stringify(x)===JSON.stringify(y),m+' observed '+JSON.stringify(x)+' expected '+JSON.stringify(y));
        const close=(x,y,t,m)=>demand(Number.isFinite(x)&&Math.abs(x-y)<=t,m+' observed '+x+' expected '+y);
        const frames=t=>Math.round(t*rate);
        function peak(x,from=0,to=x.length){
          let out=0;
          for(let i=from;i<to;i++)out=Math.max(out,Math.abs(x[i]));
          return out;
        }
        function residual(a,b,l,r) {
          let out=0;
          for(let i=l;i<r;i++)out=Math.max(out,Math.abs(a[i]-b[i]));
          return out;
        }
        async function pcm(plan,total){
          const ctx=new Offline(1,lead+total+tail,rate);
          const source=audio.scheduleSentence(ctx,plan,lead/rate);
          const samples=(await ctx.startRendering()).getChannelData(0);
          close(peak(samples,0,lead),0,1e-8,'signal preceding the scheduled phrase');
          close(peak(samples,lead+total),0,1e-8,'signal extending past the scheduled phrase');
          return {wave:samples.subarray(lead,lead+total),source};
        }
        const results=[];
        for(const [id,score] of Object.entries(entries)){
          const {bpm,beat,offsets,lengths,last,barNotes,expected,right} = score;
          const blank=model.createSentenceDraft(id);
          function draft(span,a,b){
            return [['span',span],['bar5',a],['bar6',b]].reduce(
              (d,[field,value])=>model.updateSentenceDraft(d,{field,value}),blank);
          }
          const choices={
            anchors:blank, derived:draft('split',right,right),
            foil:draft('split','foil','foil'), whole:draft('whole',right,right)
          };
          demand(model.gradeSentenceDraft(choices.derived).pass,id+' derived answer must pass');
          demand(!model.gradeSentenceDraft(choices.foil).pass,id+' equal-count foil must lose');
          demand(!model.gradeSentenceDraft(choices.whole).pass,id+' whole basic idea must lose with derived fragments parked');
          const total=frames(32*beat), cutA=frames(16*beat), cutB=frames(24*beat);
          const raw={}, records=[];
          let totalCompared=0;
          for(const [lane,d] of Object.entries(choices)){
            const plan=model.sentencePlan(id,lane==='anchors'?'anchors':'draft',d);
            equal([plan.caseId,plan.bpm],[id,bpm],id+' identity/tempo');
            equal(plan.spans,lane==='anchors'?[]:lane==='whole'?[[5,6]]:[[5],[6]],id+'/'+lane+' unit spans');
            close(plan.duration,32*beat,1e-8,id+' plan clock');
            const witness=barNotes.map((row,i)=>i===4||i===5?expected[lane][i-4]:row).flatMap((notes,i)=>
              notes.map((midi,j)=>({bar:i+1,midi,s:frames((4*i+(i===7?0:offsets[j]))*beat),
                n:frames((i===7?last:lengths[j])*beat)})));
            const actual=plan.events.filter(e=>e.role==='melody');
            equal(actual.map(e=>({bar:e.bar,midi:e.midi,s:frames(e.at),n:frames(e.duration)})),witness,id+'/'+lane+' exact melody plan');
            let maxError=0, measured=0, quiet=0, lastFrame=0, quietFrame=-1;
            const witnessRest=(samples,s,e)=>{
              for(let i=s;i<e;i++)if(Math.abs(samples[i])>quiet){quiet=Math.abs(samples[i]);quietFrame=i;}
            };
            const mixed=await pcm({...plan,events:actual},total);
            const wave=raw[lane]=mixed.wave;
            for(const row of witness){
              const {s,n,midi}=row, end=s+n;
              const hertz=440*2**((midi-69)/12), edge=frames(.05);
              demand(s>=lastFrame && n>2*edge,id+'/'+lane+' bad literal witness input');
              witnessRest(wave,lastFrame,s);
              // Exclude shaped edges; this literal template independently
              // verifies pitch, gain and the phase anchored to every onset.
              for(let i=s+edge;i<end-edge;i++){
                const want=.18*Math.sin((2*Math.PI*hertz/rate)*(i-s));
                const error=Math.abs(wave[i]-want);
                demand(Number.isFinite(error),id+'/'+lane+' not finite');
                if(error>maxError)maxError=error;
                measured++;
              }
              demand(peak(wave,s+edge,end-edge)>.17,id+'/'+lane+' missing audible note at m'+row.bar);
              lastFrame=end;
            }
            witnessRest(wave,lastFrame,total);
            if(quiet>1e-8){
              const direct=mixed.source.buffer.getChannelData(0);
              const from=Math.max(0,quietFrame-4),to=Math.min(total,quietFrame+5);
              throw Error(id+'/'+lane+' native signal in composed rest at phrase sample '+quietFrame
                +' (peak '+quiet+', direct '+direct[quietFrame]+', max stable error '+maxError+')'
                +' native='+JSON.stringify([...wave.slice(from,to)])
                +' direct='+JSON.stringify([...direct.slice(from,to)]));
            }
            close(maxError,0,3e-7,id+'/'+lane+' divergent note frequency, gain or onset');
            totalCompared+=measured;
            records.push({lane,eventCount:witness.length,interiorSamples:measured,maxError,quiet});
            if(lane==='anchors') {
              const {wave:full}=await pcm(plan,total);
              close(peak(full,cutA,cutB),0,1e-8,id+' neutral anchors have audible clues in editable bars');
              demand(peak(full,0,cutA)>.15&&peak(full,cutB,total)>.15,id+' neutral completed phrase anchors did not play');
            }
          }
          for(const lane of ['anchors','foil','whole']){
            close(residual(raw.derived,raw[lane],0,cutA),0,1e-8,id+' opening modified by '+lane);
            close(residual(raw.derived,raw[lane],cutB,total),0,1e-8,id+' cadence modified by '+lane);
            demand(residual(raw.derived,raw[lane],cutA,cutB)>.12,id+' continuation was not audible for '+lane);
          }
          const before=records.find(r=>r.lane==='derived').eventCount;
          equal(records.filter(r=>r.lane==='foil'||r.lane==='whole').map(r=>r.eventCount),[before,before],
            id+' comparison must not turn into merely counting notes');
          results.push({id,bpm,totalFrames:total,windowFrames:[cutA,cutB],totalCompared,records,
            unchangedOpeningAndCadence:true,neutralAnchorsSilent:true,sameCountFoils:true});
        }
        return results;
      }, scores);
      A.equal(proof.length, 2);
      console.log(JSON.stringify({engine,version:browser.version(),sampleRate:48000,
        source:process.env.QA_STATIC_DIR?'build':'source',proof}));
    } finally { await page.close(); }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
