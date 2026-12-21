'use strict';

// Native browser rendering at 48 kHz, with literal harp strings and an
// independent MIDI, gate, clock and PCM witness. No hardware/timbre claim.
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const playwright = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
assert.ok(['chromium', 'webkit'].includes(engine), 'Unsupported browser');
const root = resolve(process.env.QA_STATIC_DIR || resolve(__dirname, '..'));
const local = 'http://harp-pedal-banks-native.test/';
const available = new Set(['harp-pedal-banks-model.js', 'harp-pedal-banks-audio.js']);
const fixture = {
  guide: { natural: 'C', alternative: 'D', pitches: [60, 73], other: 62,
    durationMs: 900, together: [70, 800], separate: [[70, 380], [425, 800]] },
  transfer: { natural: 'F', alternative: 'G', pitches: [65, 78], other: 67,
    durationMs: 1040, together: [95, 925], separate: [[95, 460], [505, 925]] },
};
(async () => {
  const browser = await playwright[engine].launch({ executablePath:process.env.BROWSER_EXECUTABLE || undefined,
    ...(engine === 'chromium' ? { args:['--disable-dev-shm-usage'] } : {}) });
  try {
    const context = await browser.newContext({ serviceWorkers:'block' });
    const outside = [];
    await context.route('**/*', async route => {
      const url = route.request().url();
      if (!url.startsWith(local)) { outside.push(url); return route.abort(); }
      const name = new URL(url).pathname.slice(1);
      if (!name) return route.fulfill({ status:200, contentType:'text/html', body:'<!doctype html><title>Independent harp PCM witness</title>' });
      if (!available.has(name)) return route.abort();
      return route.fulfill({ status:200, contentType:'text/javascript', body:await readFile(resolve(root, 'src', name)) });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    assert.equal((await page.goto(local)).status(), 200);
    const results = await page.evaluate(async literal => {
      const model = await import('/harp-pedal-banks-model.js');
      const audio = await import('/harp-pedal-banks-audio.js');
      const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
      const rate = 48000, lead = 2048, tail = 1024, tolerance = 1.5e-7;
      const fail = (test, why) => { if (!test) throw Error(why); };
      const check = (label, actual, expected, start, end, delta) => {
        let max = 0, at = -1;
        for (let i = start; i < end; i++) {
          const value = Math.abs(actual[i] - (expected ? expected[i] : 0));
          fail(Number.isFinite(value), label + ': invalid sample ' + i);
          if (value > max) { max = value; at = i; }
        }
        if (max > delta) throw Error(label + ': delta ' + max + ' at ' + at + ', actual=' + actual[at] +
          ', expected=' + (expected ? expected[at] : 0));
        return max;
      };
      const answer = (row, midi, slots) => {
        const data = new Float32Array(row.durationMs * 48);
        const gates = slots === 'separate' ? row.separate : [row.together, row.together];
        for (let slot = 0; slot < 2; slot++) {
          const [begin, end] = gates[slot].map(ms => ms * 48);
          const omega = 2 * Math.PI * 440 * (2 ** ((midi[slot] - 69) / 12)) / 48000;
          const gain = slot === 0 ? .145 : .118;
          for (let k = begin; k < end; k++) {
            const i = k - begin, phase = i * omega;
            // Recompute finite draft, not a copy of the app's internal buffer.
            const partials = Math.sin(phase) * .74 + Math.sin(2 * phase) * .19 + Math.sin(3 * phase) * .07;
            const env = Math.min(1, i / 288, (end - 1 - k) / 1536) * Math.exp(-i / 10000);
            data[k] += gain * env * partials;
          }
        }
        return data;
      };
      const report = [];
      for (const [id, row] of Object.entries(literal)) {
        const {natural, alternative, pitches:[lo,hi], other} = row;
        const empty = model.makeDraft(id);
        const set = (draft,letter,position) => model.setPedal(id,draft,letter,position);
        const select = (d,lower,upper) =>
          model.setString(id,model.setString(id,d,'lower',lower+'4'),'upper',upper+'5');
        const prepared = set(set(empty,natural,0),alternative,-1);
        const chosen = select(prepared,natural,alternative);
        const foilDraft = select(set(prepared,natural,1),natural,natural);
        const wrongString = select(prepared,natural,natural);
        const get = (draft,kind,letter) => model.makePreview(id,draft,{kind,letter});
        fail(!get(empty,'draft'),id+' incomplete draft is not playable');
        fail(!get(empty,'pedal',natural),id+' unknown pedal is not playable');
        const plans = [
          ['target', get(empty,'target'), [lo,hi], 'together'],
          ['foil', get(empty,'foil'), [lo+1,hi], 'together'],
          ['draft', get(chosen,'draft'), [lo,hi], 'together'],
          ['same-letter-foil-draft', get(foilDraft,'draft'), [lo+1,hi], 'together'],
          ['wrong-string-draft', get(wrongString,'draft'), [lo,lo+12], 'together'],
          ...[-1,0,1].map(p => ['linked-'+natural+'/'+p,get(set(empty,natural,p),'pedal',natural),
            [lo+p,lo+12+p],'separate']),
          ...[-1,0,1].map(p => ['linked-'+alternative+'/'+p,get(set(empty,alternative,p),'pedal',alternative),
            [other+p,other+12+p],'separate']),
        ];
        let pcm = 0, silence = 0, maxError = 0;
        const waves = {};
        for (const [name,plan,midi,slots] of plans) {
          const label = id + '/' + name;
          fail(plan?.durationMs === row.durationMs && plan.events.length === 2,label+' plan timing/event count');
          const gates = slots === 'separate' ? row.separate : [row.together,row.together];
          for (let index=0; index<2; index++) {
            const ev = plan.events[index], want = gates[index];
            fail(ev.midi===midi[index] && ev.startMs===want[0] && ev.endMs===want[1] &&
              ev.slot===(index===0?'lower':'upper'),label+' event '+index+' differs: '+JSON.stringify(ev));
          }
          const ideal = answer(row,midi,slots);
          const ctx = new Offline(1,lead+ideal.length+tail,rate);
          const native = audio.scheduleHarpPreview(ctx,ctx.destination,plan,lead/rate);
          fail(native?.source?.buffer?.sampleRate===rate && native.source.buffer.length===ideal.length &&
            Math.abs(native.endTime-(lead+ideal.length)/rate)<1e-9,label+' broken buffer or transport end');
          const result = await ctx.startRendering();
          fail(result.sampleRate===rate && result.length===lead+ideal.length+tail,label+' wrong native sample clock');
          const all = result.getChannelData(0);
          check(label+' pre-roll',all,null,0,lead,1e-9);
          check(label+' post-roll',all,null,lead+ideal.length,all.length,1e-9);
          const body = all.subarray(lead,lead+ideal.length);
          maxError = Math.max(maxError,check(label+' pitch, timing, and partials',body,ideal,0,ideal.length,tolerance));
          if (slots === 'separate') {
            const [left,right] = [row.separate[0][1]*48,row.separate[1][0]*48];
            check(label+' unplayed gap',body,null,left,right,1e-9);
            silence += right-left;
          }
          pcm += ideal.length;
          silence += lead+tail;
          waves[name] = body;
        }
        check(id+' different written strings, same target pitches',waves.target,waves.draft,0,waves.target.length,0);
        check(id+' explicit same-letter sharp draft agrees with foil',waves.foil,waves['same-letter-foil-draft'],0,waves.target.length,0);
        const witness = waves.foil.some((sample,i) => Math.abs(sample-waves.target[i]) > .015);
        fail(witness,id+' foil must be audibly distinct in rendered signal');
        report.push({ case:id, plans:plans.length, pcmSamples:pcm, separateAndExternalSilentSamples:silence,maxError,
          targetMidi:[lo,hi],foilMidi:[lo+1,hi],targetAndCorrectDraftIdentical:true });
      }
      return report;
    }, fixture);
    assert.deepEqual(errors, []);
    assert.deepEqual(outside, []);
    console.log(JSON.stringify({ engine, version:browser.version(), built:!!process.env.QA_STATIC_DIR, sampleRate:48000, results }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
