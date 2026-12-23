import assert from 'node:assert/strict';
import test from 'node:test';
import {WINDOW_CASES, analyzeWindow, gradeWindow} from '../src/spectrum-window-model.js';

const expected = [
  {id:'guide', n:64, rate:1024, signal:[{bin:8.5,amp:.5}], calibration:{bin:8,amp:.5}, probe:[4,13]},
  {id:'transfer', n:96, rate:1536, signal:[{bin:13,amp:.5},{bin:15,amp:.5}], calibration:{bin:13,amp:.5}, probe:[13,14,15]},
];
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 8e-13, `${msg}: ${a} vs ${b}`);

// Independent analytic oracle: the rectangular kernel is a finite geometric
// series. Hann multiplies by three exponential components, hence shifts the
// kernel by +/- one bin. No direct DFT loops or product constants are reused.
function expSum(n, offset) {
  if (Number.isInteger(offset)) return [offset % n === 0 ? n : 0, 0];
  const axis = Math.PI * offset / n;
  const amp = Math.sin(Math.PI * offset) / Math.sin(axis), phase = (n-1)*axis;
  return [amp*Math.cos(phase), amp*Math.sin(phase)];
}

function analyticBin(record, window, scale, source, k) {
  let re=0, im=0;
  const x = source === 'signal' ? record.signal : [record.calibration];
  const offsets = window === 'rect' ? [[0,1]] : [[0,.5],[-1,-.25],[1,-.25]];
  for (const t of x) for (const sign of [-1,1]) for (const [shift, gain] of offsets) {
    const [a,b] = expSum(record.n, sign*t.bin-k+shift);
    re += .5*t.amp*gain*a;
    im += .5*t.amp*gain*b;
  }
  const divisor = window === 'hann' && scale === 'coherent' ? .5*record.n : record.n;
  return (k===0 || k===record.n/2 ? 1 : 2) * Math.hypot(re,im) / divisor;
}

test('the fixed records freeze their original authored clocks, tones, reference and named probe bins', () => {
  assert.deepEqual(WINDOW_CASES, expected);
  assert.ok(Object.isFrozen(WINDOW_CASES));
  for (const entry of WINDOW_CASES) {
    for (const value of [entry, entry.signal, ...entry.signal, entry.calibration, entry.probe])
      assert.ok(Object.isFrozen(value));
  }
});

test('all original and reference spectra agree bin-by-bin with an independent geometric-series oracle', () => {
  let checked = 0;
  for (const c of expected) for (const window of ['rect','hann']) for (const scale of ['raw','coherent'])
    for (const source of ['signal','calibration']) {
      const {bins,sum,step} = analyzeWindow(c.id,window,scale,source);
      assert.equal(bins.length, c.n/2+1); // Includes DC and Nyquist; no padded or hidden bins.
      assert.equal(step, 16);
      near(sum, window==='hann' ? c.n/2 : c.n, 'window coefficient sum');
      for (const [k,value] of bins.entries()) {
        near(value, analyticBin(c,window,scale,source,k), [c.id,window,scale,source,k].join('/'));
        checked++;
      }
    }
  assert.equal(checked, 656);
});

test('a single off-bin tone leaks into remote bins; taper reduces them without adding or recovering tones', () => {
  const rect = analyzeWindow('guide','rect','coherent').bins;
  const hann = analyzeWindow('guide','hann','coherent').bins;
  for (const k of [4,13]) assert.ok(rect[k] > .025 && hann[k] < .002 && rect[k] > 15*hann[k]);
  for (const k of [8,9]) assert.ok(rect[k] > .3 && hann[k] > .4 && hann[k] < .45);
  assert.ok(hann[8] < .5, 'corrected on-bin scaling is not exact off-bin amplitude recovery');
});

test('two phase-aligned on-bin components leave a rectangular gap which periodic Hann fills locally', () => {
  const rect = analyzeWindow('transfer','rect','coherent').bins;
  const hann = analyzeWindow('transfer','hann','coherent').bins;
  for (const k of [13,15]) {
    near(rect[k], .5, 'rectangle actual source amplitude');
    near(hann[k], .5, 'Hann actual source-bin amplitude for this example');
  }
  near(rect[14], 0, 'there is no input component at the middle bin');
  near(hann[14], .5, 'two aligned neighboring Hann contributions fill the middle bin');
  for (const k of [12,16]) near(hann[k], .25, 'outer lobes are smaller, each from a single component');
});

test('the separate on-bin calibration uses Hann coherent gain, not a claim about every signal', () => {
  for (const c of expected) {
    const raw = analyzeWindow(c.id,'hann','raw','calibration');
    const corrected = analyzeWindow(c.id,'hann','coherent','calibration');
    near(raw.bins[c.calibration.bin], .25, 'dividing by N halves this calibration peak');
    near(corrected.bins[c.calibration.bin], .5, 'dividing by sum(w) recovers the calibration peak');
    assert.deepEqual(analyzeWindow(c.id,'rect','raw'),analyzeWindow(c.id,'rect','coherent'),
      'the observation traces coincide for rectangular scaling; calibration remains a separate fixed-Hann task');
    for (const entry of [raw,raw.bins,corrected,corrected.bins]) assert.ok(Object.isFrozen(entry));
  }
});

test('24 complete drafts score shape, calibration and evidence independently, with one pass per case', () => {
  const wanted = {guide:['hann','coherent','one-offgrid'],transfer:['rect','coherent','two-aligned']};
  for (const [id, answer] of Object.entries(wanted)) {
    let plans=0, passed=0;
    for (const shape of ['rect','hann']) for (const scale of ['raw','coherent'])
      for (const claim of ['one-offgrid','two-aligned','extra-tones']) {
        const inputs = [shape,scale,claim];
        const [s,c,e] = inputs.map((value,i) => value === answer[i]);
        const draft = Object.freeze({shape,scale,claim});
        const result = gradeWindow(id,draft);
        assert.deepEqual(result,{shape:s,scale:c,claim:e,passed:s&&c&&e});
        assert.ok(Object.isFrozen(result));
        plans++;
        passed += Number(result.passed);
      }
    assert.deepEqual([plans,passed],[12,1]);
  }
});

test('invalid analysis requests fail closed without coercion or returning a valid-looking zero spectrum', () => {
  for (const args of [
    ['bad','rect','raw'], ['constructor','rect','raw'], [['guide'],'rect','raw'], ['guide',['rect'],'raw'],
    ['guide','hanning','coherent'], ['guide','rect'], ['guide','hann',['raw']], ['guide','hann','raw',null],
    ['guide','hann','raw','tone'], ['guide','hann','raw',['signal']],
  ]) assert.equal(analyzeWindow(...args),null);
  assert.deepEqual(analyzeWindow('guide','hann','raw'),analyzeWindow('guide','hann','raw','signal'));
});

test('malformed or spoofed drafts are not mistaken for valid independent responses', () => {
  const draft={shape:'hann',scale:'coherent',claim:'one-offgrid'};
  const accessor={...draft};
  Object.defineProperty(accessor,'scale',{get(){throw Error('an accessor must not execute');}});
  const none={shape:false,scale:false,claim:false,passed:false};
  for (const bad of [
    undefined,null,false,'',[],{}, {shape:'hann',scale:'coherent'}, {...draft,shape:['hann']},
    {...draft,scale:'energy'}, {...draft,claim:'three'}, {...draft,newField:true}, {...draft,[Symbol('extra')]:true},
    Object.create(draft),accessor,
  ]) assert.deepEqual(gradeWindow('guide',bad),none);
  for (const bad of [null,undefined,'unknown','__proto__',['guide']]) assert.deepEqual(gradeWindow(bad,draft),none);
});
