'use strict';

// Native 48 kHz OfflineAudioContext with an independent per-sample oracle.
// The module supplies only the plan/audio under test. The witness supplies
// literal voicings, launch frame, phase reset, attack and release contracts.
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
const type = {chromium,webkit}[engine];
assert.ok(type, 'QA_BROWSER must be chromium or webkit');
const root = path.resolve(process.env.QA_STATIC_DIR || path.join(__dirname,'..'));
const local = 'http://diminished-route-native.test/';
const names = new Set(['diminished-voice-route-model.js','diminished-voice-route-audio.js']);
const witness = {
  guide: {bpm:100,join:57600,center:[51,57,66,72],common:[52,55,67,72],applied:[52,55,67,71]},
  transfer: {bpm:125,join:46080,center:[56,62,71,77],common:[57,60,72,77],applied:[57,60,72,76]}
};
const voices = ['low','lower','upper','high'];
(async()=>{
  const browser = await type.launch({executablePath:process.env.BROWSER_EXECUTABLE || undefined,
    ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  try {
    const context = await browser.newContext({serviceWorkers:'block'});
    try {
      const p = await context.newPage(), outside=[];
      await context.route('**/*',async r=>{
        if (!r.request().url().startsWith(local)) {
          outside.push(r.request().url()); return r.abort();
        }
        const name = new URL(r.request().url()).pathname.slice(1);
        if (!name) return r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Seam witness</title>'});
        if (!names.has(name)) return r.abort();
        return r.fulfill({status:200,contentType:'text/javascript',body:await readFile(path.join(root,'src',name))});
      });
      assert.equal((await p.goto(local)).status(),200);
      const proof = await p.evaluate(async ({witness,voices})=>{
        const model = await import('/diminished-voice-route-model.js');
        const audio = await import('/diminished-voice-route-audio.js');
        const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
        const rate = 48000, lead = 2048, tail = 2048;
        const gains = [.105,.08,.082,.095], attack = 576, release = 1056;
        const demand = (test,why)=>{if(!test) throw Error(why);};
        const findMax = (a,b,index=0,end=a.length)=>{
          let max=0,at=-1;
          for(let i=index;i<end;i++){
            const diff = Math.abs(a[i] - (b ? b[i] : 0));
            demand(Number.isFinite(diff),'non-finite or missing sample at '+i);
            if(diff>max){max=diff;at=i;}
          }
          return {max,at};
        };
        function close(label,a,b,start=0,end=a.length,limit=1.5e-7,source=null){
          const {max,at}=findMax(a,b,start,end);
          if (max>limit) {
            const first=Math.max(0,at-3),last=Math.min(a.length,at+4);
            throw Error(label+' residual '+max+' exceeds '+limit+' at frame '+at+
              ', native='+JSON.stringify([...a.slice(first,last)])+
              ', expected='+JSON.stringify(b?[...b.slice(first,last)]:[]) +
              (source ? ', kernel='+JSON.stringify([...source.slice(first,last)]) : ''));
          }
          return max;
        }
        function oracle(row,mode){
          const {join,center}=row, last = mode === 'center' ? join : join * 2;
          // Topology is defined in this test: 4 center attacks, 3 (held)
          // or 4 (reattacked) destination attacks. Movement always attacks.
          const expected = new Float32Array(last);
          const route = mode === 'applied' ? row.applied : row.common;
          for(let i=0;i<4;i++){
            const held = mode==='held' && i===3;
            const notes = [{pitch:center[i],start:0,end:held?last:join,phaseOrigin:join}];
            if(mode!=='center' && !held)notes.push({pitch:route[i],start:join,end:last,phaseOrigin:join});
            for(const {pitch,start,end,phaseOrigin} of notes){
              const omega=2*Math.PI*(440*2**((pitch-69)/12))/rate;
              for(let frame=start;frame<end;frame++){
                const gate = Math.min(1,(frame-start)/attack,end>join ? (end-1-frame)/release : 1);
                expected[frame] += gains[i] * gate * Math.sin(omega*(frame-phaseOrigin));
              }
            }
          }
          return expected;
        }
        async function capture(plan,frames,label){
          demand(plan,label+' missing plan');
          const ctx = new Offline(1,lead+frames+tail,rate);
          demand(ctx.sampleRate===rate,label+' OfflineAudioContext sample rate mismatch');
          const s = audio.scheduleDiminished(ctx,plan,lead/rate,ctx.destination);
          const direct = s?.buffer?.getChannelData(0);
          demand(direct?.length===frames,label+' hardware-independent generated buffer length observed '+direct?.length+' wanted '+frames);
          const rendered = await ctx.startRendering();
          demand(rendered.sampleRate===rate && rendered.length===lead+frames+tail,label+' wrong native output clock');
          const outside=rendered.getChannelData(0);
          close(label+' signal before launch',outside,null,0,lead,1e-8);
          close(label+' signal after authored endpoint',outside,null,lead+frames,outside.length,1e-8);
          const wave=outside.subarray(lead,lead+frames);
          close(label+' native-to-generated match',wave,direct,0,frames,1.5e-7,direct);
          return {wave,direct};
        }
        function form(caseId,contextId,notes,continuity){
          let d = model.createDiminishedDraft(caseId,contextId);
          for (let i=0;i<4;i++) d=model.updateDiminishedDraft(d,{field:'pitch',voice:voices[i],value:String(notes[i])});
          return model.updateDiminishedDraft(d,{field:'continuity',voice:'high',value:continuity});
        }
        const records=[];
        for (const [caseId,row] of Object.entries(witness)){
          const {join}=row, length = join*2;
          const make=(context,mode,d)=>model.getDiminishedPlan(caseId,context,mode,d);
          const held=form(caseId,'common',row.common,'hold');
          const reAttack=form(caseId,'common',row.common,'attack');
          const applied=form(caseId,'applied',row.applied,'attack');
          const pitchFoil=form(caseId,'applied',row.common,'attack');
          const impossible=form(caseId,'applied',row.applied,'hold');
          demand(model.gradeDiminishedDraft(held)?.pass===true,caseId+' held common route must pass');
          demand(model.gradeDiminishedDraft(applied)?.pass===true,caseId+' applied route must pass');
          demand(model.gradeDiminishedDraft(reAttack)?.pass===false,caseId+' same pitches with reattack must not pass');
          demand(model.gradeDiminishedDraft(pitchFoil)?.pass===false,caseId+' unchanged center tone in applied context is wrong');
          demand(model.gradeDiminishedDraft(impossible)?.pass===false && !make('applied','draft',impossible),
            caseId+' a changed MIDI pitch cannot be a held sound');

          const lanePlans = {
            centerA:[make('common','center'), 'center'],
            centerB:[make('applied','center'), 'center'],
            heldRef:[make('common','reference'), 'held'],
            appliedRef:[make('applied','reference'), 'applied'],
            heldDraft:[make('common','draft',held), 'held'],
            appliedDraft:[make('applied','draft',applied), 'applied'],
            reAttack:[make('common','draft',reAttack), 'reattack']
          };
          const waves={}, peakError={};
          let exactFrames=0;
          for (const [lane,[plan,mode]] of Object.entries(lanePlans)) {
            const frames=mode==='center'?join:length;
            const name=caseId+'/'+lane;
            const lastMs=frames*1000/rate, hingeMs=join*1000/rate;
            const route=mode==='applied'?row.applied:row.common;
            const expectedEvents=voices.flatMap((voice,i)=>{
              const held=mode==='held'&&i===3;
              const incoming={voice,midi:row.center[i],startMs:0,endMs:held?lastMs:hingeMs};
              return mode==='center'||held ? [incoming] :
                [incoming,{voice,midi:route[i],startMs:hingeMs,endMs:lastMs}];
            });
            demand(plan?.bpm===row.bpm && plan.centerMs===hingeMs && plan.durationMs===lastMs,
              name+' plan timestamp/identity disagrees with literal fixture');
            demand(JSON.stringify(plan.events)===JSON.stringify(expectedEvents),
              name+' note topology differs: '+JSON.stringify(plan.events));
            const {wave,direct}=await capture(plan,frames,name);
            waves[lane]=wave;
            const expected=oracle(row,mode);
            peakError[lane]=close(name+' literal pitch, phase and boundary oracle',wave,expected,0,frames,1.5e-7,direct);
            exactFrames+=frames;
          }
          const shared=waves.centerA;
          for(const lane of ['centerB','heldRef','appliedRef','heldDraft','appliedDraft','reAttack'])
            close(caseId+' center pre-join must be byte-identical: '+lane,waves[lane],shared,0,join,0);
          close(caseId+' held reference and prepared draft match',waves.heldRef,waves.heldDraft,0,length,0);
          close(caseId+' applied reference and prepared draft match',waves.appliedRef,waves.appliedDraft,0,length,0);
          close(caseId+' reattack has same settled note, not altered pitch',waves.heldRef,waves.reAttack,join+attack,length,0);
          const seam=findMax(waves.heldRef,waves.reAttack,join,join+attack);
          demand(seam.max>.06 && seam.at>=join && seam.at<join+attack,caseId+' same pitch reattack inaudible at seam '+JSON.stringify(seam));
          demand(findMax(waves.heldRef,waves.appliedRef,join+attack,length).max>.12,caseId+' changing context did not produce its different destination');
          records.push({caseId,bpm:row.bpm,joinFrame:join,neutralPrefixExact:true,
            commonVoiceHeldAndReattackDifferAt:{peak:seam.max,frame:seam.at},
            wrongDestinationRejected:true,noChangingPitchHold:true,exactFrames,peakError});
        }
        return records;
      },{witness,voices});
      assert.equal(proof.length,2);
      assert.deepEqual(outside,[]);
      console.log(JSON.stringify({engine,version:browser.version(),sampleRate:48000,
        source:process.env.QA_STATIC_DIR?'build':'source',proof}));
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
