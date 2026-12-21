'use strict';

// Independent pitch, onset and spelling oracle for two authored motifs.
// Fixed MIDI/score literals below do not derive from production cases or grade.
const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const {resolve} = require('node:path');
const playwright = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
assert.ok(['chromium','webkit'].includes(engine));
const root = resolve(process.env.QA_STATIC_DIR || resolve(__dirname,'..'));
const origin = 'http://sequence-staircase-pcm.test';
const modules = new Set(['/sequence-staircase-model.js','/sequence-staircase-audio.js']);
const rows = [
  {id:'guide',key:'C major',source:['C4','D4','E4'],tonal:['E4','F4','G4'],
    real:['E4','F#4','G#4'],sourceMidi:[60,62,64],tonalMidi:[64,65,67],realMidi:[64,66,68],
    frames:[0,12000,30000,48000],targetRule:'tonal',signedInterval:4,
    enharmonic:['Gb4','Ab4'],alternativePitch:[64,66,68]},
  {id:'transfer',key:'F major',source:['F4','A4','G4'],tonal:['D4','F4','E4'],
    real:['D4','F#4','E4'],sourceMidi:[65,69,67],tonalMidi:[62,65,64],realMidi:[62,66,64],
    frames:[0,14400,26400,48000],targetRule:'real',signedInterval:-3,
    enharmonic:['Gb4','Fb4'],alternativePitch:[62,66,64]},
];

(async()=>{
  const browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
    ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{} )});
  try{
    const context=await browser.newContext({serviceWorkers:'block'});
    const errors=[];
    await context.route('**/*',async route=>{
      const req=route.request(), url=new URL(req.url());
      if(url.origin!==origin||req.method()!=='GET'||url.search||
        (url.pathname!=='/'&&!modules.has(url.pathname))){
        errors.push('unexpected request '+req.method()+' '+url.href);
        return route.abort();
      }
      if(url.pathname==='/')return route.fulfill({
        status:200,contentType:'text/html',body:'<!doctype html><title>Sequence staircase PCM witness</title>',
      });
      return route.fulfill({status:200,contentType:'text/javascript',
        body:await readFile(resolve(root,'src',url.pathname.slice(1)))});
    });
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    assert.equal((await page.goto(origin)).status(),200);
    const results=await page.evaluate(async rows=>{
      const M=await import('/sequence-staircase-model.js'), A=await import('/sequence-staircase-audio.js');
      const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
      const rate=48000, frames=48000, before=937, after=1251, tau=2*Math.PI;
      const need=(value,message)=>{if(!value)throw Error(message);};
      const same=(a,b,label)=>need(JSON.stringify(a)===JSON.stringify(b),label+': '+JSON.stringify(a));
      const freq=midi=>440*2**((midi-69)/12);
      const scoring=g=>[g.rule,...g.notes.flatMap(x=>[x.pitch,x.spelling]),g.passed];
      const output=[];
      for(const row of rows){
        const id=row.id, c=M.CASES[id], blank=M.makeDraft(id);
        same([c.key,c.source.map(x=>x.id),c.anchor.id,c.frames,c.wantedRule,c.semitones],
          [row.key,row.source,row.tonal[0],row.frames,row.targetRule,row.signedInterval],
          id+' authored card differs from oracle');
        need(M.makePreview(id,blank,{kind:'draft'})===null,id+' blank rendered as complete draft');
        const target=row[row.targetRule], otherRule=row.targetRule==='tonal'?'real':'tonal',
          other=row[otherRule], mk=(rule,ids)=>M.setNote(M.setNote(M.setRule(blank,rule),0,ids[1]),1,ids[2]);
        same(scoring(M.gradeDraft(id,mk(otherRule,target))),[false,true,true,true,true,false],id+' correct pitches/spelling did not isolate wrong rail');
        same(scoring(M.gradeDraft(id,mk(row.targetRule,other))),
          id==='guide'?[true,false,false,false,false,false]:[true,false,false,true,true,false],
          id+' anchor-matching foil conflated rail and note scores');
        same(scoring(M.gradeDraft(id,mk(row.targetRule,target))),[true,true,true,true,true,true],id+' correct solution');
        if(id==='transfer')same(scoring(M.gradeDraft(id,mk(row.targetRule,[target[0],...row.enharmonic]))),
          [true,true,false,true,false,false],id+' equal MIDI gave spelling credit');
        const specs=[
          ['source','source',blank,row.sourceMidi],
          ['tonal-reference','tonal',blank,row.tonalMidi],
          ['real-reference','real',blank,row.realMidi],
          ['correct-notes-incorrect-rail','draft',mk(otherRule,target),row[row.targetRule+'Midi']],
          ['target-rail-opposite-notes','draft',mk(row.targetRule,other),row[otherRule+'Midi']],
          ['all-correct','draft',mk(row.targetRule,target),row[row.targetRule+'Midi']],
          ['enharmonic-pitch-draft','draft',mk(row.targetRule,[target[0],...row.enharmonic]),row.alternativePitch],
        ];
        let max=0,peak=0;
        const waves={};
        for(const [name,kind,draft,notes] of specs){
          const label=id+'/'+name, plan=M.makePreview(id,draft,{kind});
          need(plan!==null,label+' missing plan');
          const ctx=new Offline(1,before+frames+after,rate);
          const {source,endTime}=A.scheduleSequenceStaircasePreview(ctx,ctx.destination,plan,before/rate);
          same([source.buffer.numberOfChannels,source.buffer.length,source.buffer.sampleRate],[1,frames,rate],label+' wrong scheduled buffer shape');
          need(Math.abs(endTime-(before+frames)/rate)<1e-9,label+' wrong endpoint');
          const rendered=await ctx.startRendering();
          same([rendered.numberOfChannels,rendered.length,rendered.sampleRate],[1,before+frames+after,rate],label+' wrong native PCM shape');
          const pcm=rendered.getChannelData(0),body=pcm.subarray(before,before+frames);
          for(let i=0;i<before;i++)need(pcm[i]===0,label+' nonzero prefix at '+i);
          for(let i=before+frames;i<pcm.length;i++)need(pcm[i]===0,label+' nonzero suffix at '+i);
          for(let note=0;note<3;note++){
            const start=row.frames[note],end=row.frames[note+1],dur=end-start,step=tau*freq(notes[note])/rate;
            need(body[start]===0&&body[end-1]===0,label+' note edge is not silent '+note);
            for(let j=0;j<dur;j++){
              const y=.18*Math.sin(step*j)*Math.min(1,j/240,(dur-1-j)/240);
              const delta=Math.abs(y-body[start+j]);
              if(!Number.isFinite(delta)||delta>6e-8)
                throw Error(label+' frame '+(start+j)+', MIDI '+notes[note]+': '+body[start+j]+' != '+y+' (delta '+delta+')');
              max=Math.max(max,delta);peak=Math.max(peak,Math.abs(body[start+j]));
            }
          }
          waves[name]=body;
        }
        const equal=(a,b)=>need(waves[a].every((x,i)=>x===waves[b][i]),id+' unexpected audible change '+a+'/'+b);
        equal('all-correct','correct-notes-incorrect-rail');
        equal(row.targetRule+'-reference','all-correct');
        equal(otherRule+'-reference','target-rail-opposite-notes');
        equal('real-reference','enharmonic-pitch-draft');
        const tonal=waves['tonal-reference'],real=waves['real-reference'];
        need(tonal.subarray(0,row.frames[1]).every((x,i)=>x===real[i]),id+' fixed anchor disagrees between routes');
        for(let note=1;note<3;note++){
          const a=row.frames[note],b=row.frames[note+1];
          const hasChange=tonal.subarray(a,b).some((x,i)=>Math.abs(x-real[a+i])>1e-4);
          need(hasChange===(row.tonalMidi[note]!==row.realMidi[note]),id+' wrong audible foil at note '+note);
        }
        need(peak>.17&&peak<=.180001,id+' unexpected gain/normalization');
        output.push({case:id,plans:specs.length,frames:specs.length*frames,exactSilentGuards:specs.length*(before+after),
          noteFrames:row.frames,sourceMidi:row.sourceMidi,tonalMidi:row.tonalMidi,realMidi:row.realMidi,sameAnchor:true,
          scoringIndependentOfAudition:true,enharmonicAudioIdentity:true,peak,maxSampleError:max});
      }
      return output;
    },rows);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,sampleRate:48000,results}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
