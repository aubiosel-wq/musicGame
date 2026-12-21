import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createResponseDesignDraft, getResponseDesignEvents, gradeResponseDesign,
  renderResponseDesign, RESPONSE_DESIGN_CASES, RESPONSE_DESIGN_CELL_OPTIONS, RESPONSE_DESIGN_MODES,
} from '../src/response-design-model.js';

const attack = 'attack', hold = 'hold', rest = 'rest';
const guide = [attack, rest, attack, hold];
const transfer = [attack, hold, rest, attack, hold, hold, rest, rest];
const guideFoil = [attack, attack, rest, hold];
const transferFoil = [attack, attack, rest, attack, hold, hold, rest, rest];
const modeChoices = [null, 'pads', 'keys', 'dual', 'timed', 'auto', 'toString', '__proto__', {}, 0];

test('open each fictional lesson with independent blank route and rhythm drafts', () => {
  assert.deepEqual(Object.keys(RESPONSE_DESIGN_CASES), ['guide', 'transfer']);
  assert.deepEqual(RESPONSE_DESIGN_CELL_OPTIONS, [attack, hold, rest]);
  assert.deepEqual(RESPONSE_DESIGN_MODES.map(mode => mode.id), ['pads', 'keys', 'dual', 'timed', 'auto']);
  for (const [id, expected] of Object.entries({guide, transfer})) {
    const a = createResponseDesignDraft(id), b = createResponseDesignDraft(id);
    assert.deepEqual(a, {routes: [null, null], steps: Array(expected.length).fill(null)});
    assert.deepEqual(RESPONSE_DESIGN_CASES[id].score, expected);
    a.routes[0] = 'auto'; a.steps[0] = attack;
    assert.equal(b.routes[0], null);
    assert.equal(b.steps[0], null);
    assert.throws(() => { RESPONSE_DESIGN_CASES[id].score[0] = hold; }, TypeError);
    assert.throws(() => { RESPONSE_DESIGN_CASES[id].stations[0].requires.push('authored'); }, TypeError);
  }
  assert.throws(() => createResponseDesignDraft('prototype'), RangeError);
});

test('routing independently checks target access, authored response and both assigned stations', () => {
  const cases = [
    {id: 'guide', expected: guide, allowed: [['pads', 'dual', 'auto'], ['keys', 'dual', 'auto']], total: 4},
    {id: 'transfer', expected: transfer, allowed: [['pads', 'keys', 'dual', 'auto'], ['keys', 'dual', 'auto']], total: 6},
  ];
  for (const {id, expected, allowed, total} of cases) {
    let passed = 0;
    for (const a of modeChoices) for (const b of modeChoices) {
      const choices = [a, b];
      const access = [allowed[0].includes(a), allowed[1].includes(b)];
      const authorship = [a, b].map(c => ['pads', 'keys', 'dual', 'timed'].includes(c));
      const routes = access.map((value, index) => value && authorship[index]);
      const correct = routes.every(Boolean);
      assert.deepEqual(gradeResponseDesign(id, {routes: choices, steps: expected}),
        {access, authorship, routes, rhythm: true, passed: correct});
      passed += correct;
    }
    assert.equal(passed, total);
  }
  // A route can be operable yet destroy the independent assessment, or be
  // independent but add a motor/audio demand that the outcome doesn't need.
  assert.deepEqual(gradeResponseDesign('guide', {routes: ['auto', 'timed'], steps: guide}), {
    access: [true, false], authorship: [false, true], routes: [false, false],
    rhythm: true, passed: false,
  });
});

test('the editor independently rejects same-count and same-occupancy foils across every draft', () => {
  for (const [id, expected, foil] of [['guide', guide, guideFoil], ['transfer', transfer, transferFoil]]) {
    const tokens = [null, attack, hold, rest];
    let passed = 0;
    for (let value = 0; value < 4 ** expected.length; value++) {
      const steps = expected.map((_, index) => tokens[Math.floor(value / (4 ** index)) % 4]);
      const match = expected.every((cell, index) => cell === steps[index]);
      const result = gradeResponseDesign(id, {routes: ['dual','keys'], steps});
      assert.equal(result.rhythm, match);
      assert.equal(result.passed, match);
      passed += result.passed;
    }
    assert.equal(passed, 1);
    assert.equal(foil.filter(cell => cell === attack).length, id === 'guide' ? 2 : 3);
    assert.deepEqual(gradeResponseDesign(id, {routes: ['dual','keys'], steps: foil}), {
      access: [true, true], authorship: [true, true], routes: [true, true],
      rhythm: false, passed: false,
    });
  }
  assert.deepEqual(transferFoil.map(cell => cell !== rest), transfer.map(cell => cell !== rest));
});

test('foreign lesson, malformed route slots and incomplete/sparse grids never pass', () => {
  for (const bad of ['', null, {}, 'constructor', '__proto__']) {
    assert.deepEqual(gradeResponseDesign(bad, {routes: ['dual','dual'], steps: guide}),
      {access:[false,false],authorship:[false,false],routes:[false,false],rhythm:false,passed:false});
  }
  for (const slots of [null, 'dual', [], ['dual'], ['dual','dual','dual'], Array(2)]) {
    assert.equal(gradeResponseDesign('guide', {routes: slots, steps: guide}).passed, false);
    assert.equal(gradeResponseDesign('guide', {routes: slots, steps: guide}).rhythm, true);
  }
  for (const steps of [null, {}, [], transfer, ['attack', 'rest', 'attack', 'skip'], Array(4)]) {
    assert.equal(gradeResponseDesign('guide', {routes: ['pads','keys'], steps}).rhythm, false);
    assert.throws(() => getResponseDesignEvents('guide', steps), TypeError);
  }
});

const note = (onsetMs, durationMs, midi) => ({onsetMs,durationMs,midi,gain:.18});
test('compiled events preserve written rests, exact half-open holds and audible same-pitch reattacks', () => {
  assert.deepEqual(getResponseDesignEvents('guide', guide), [note(0,250,60), note(500,500,60)]);
  assert.deepEqual(getResponseDesignEvents('guide', guideFoil), [note(0,250,60), note(250,250,60)]);
  assert.deepEqual(getResponseDesignEvents('transfer', transfer), [note(0,360,67), note(540,540,67)]);
  assert.deepEqual(getResponseDesignEvents('transfer', transferFoil), [note(0,180,67), note(180,180,67), note(540,540,67)]);
  assert.deepEqual(getResponseDesignEvents('guide', [hold,null,attack,null]), [note(500,250,60)]);
  assert.deepEqual(getResponseDesignEvents('transfer', [hold,hold,rest,null,hold,rest,null,hold]), []);
  assert.deepEqual(getResponseDesignEvents('guide', [null,attack,null,hold]), [note(250,250,60)]);
  assert.throws(() => getResponseDesignEvents('no-such-case', guide), RangeError);
});

function context(rate) {
  return {
    sampleRate: rate,
    createBuffer(channels, length, sampleRate) {
      assert.equal(channels, 1); assert.equal(sampleRate, rate);
      const channel = new Float32Array(length);
      return {length, sampleRate, numberOfChannels: channels,
        getChannelData: index => { assert.equal(index, 0); return channel; }};
    },
  };
}

test('PCM separately corroborates score, same-occupancy reattack and silent blanks at two native rates', () => {
  const examples = [
    {id:'guide', steps:guide, milliseconds:1000, freq:261.6255653005986, played:[[0,250],[500,1000]]},
    {id:'guide', steps:guideFoil, milliseconds:1000, freq:261.6255653005986, played:[[0,250],[250,500]]},
    {id:'guide', steps:[hold,null,attack,null], milliseconds:1000, freq:261.6255653005986, played:[[500,750]]},
    {id:'transfer', steps:transfer, milliseconds:1440, freq:391.99543598174927, played:[[0,360],[540,1080]]},
    {id:'transfer', steps:transferFoil, milliseconds:1440, freq:391.99543598174927, played:[[0,180],[180,360],[540,1080]]},
    {id:'transfer', steps:Array(8).fill(null), milliseconds:1440, freq:391.99543598174927, played:[]},
  ];
  let compared = 0;
  for (const rate of [44100, 48000]) {
    for (const example of examples) {
      const frame = milliseconds => Math.round(milliseconds * rate / 1000);
      const pcm = renderResponseDesign(context(rate), example.id, example.steps).getChannelData(0);
      assert.equal(pcm.length, frame(example.milliseconds));
      const hints = example.played.map(([start, end]) => [frame(start), frame(end)]);
      let noteIndex = 0, maxError = 0;
      for (let index = 0; index < pcm.length; index++) {
        while (hints[noteIndex]?.[1] <= index) noteIndex++;
        const next = hints[noteIndex];
        if (!next || index < next[0]) assert.equal(pcm[index], 0);
        else {
          const offset = index - next[0], inMs = offset / rate;
          const tail = (next[1] - 1 - index) / rate;
          const envelope = Math.min(1, inMs / (frame(8) / rate), tail / (frame(16) / rate));
          const oracle = .18 * envelope * Math.sin(2 * Math.PI * (example.freq * inMs));
          maxError = Math.max(maxError, Math.abs(oracle - pcm[index]));
        }
        compared++;
      }
      assert.ok(maxError < 1e-8, 'max PCM residual at ' + rate + ' Hz: ' + maxError);
    }
    const held = renderResponseDesign(context(rate), 'transfer', transfer).getChannelData(0);
    const split = renderResponseDesign(context(rate), 'transfer', transferFoil).getChannelData(0);
    const edge = Math.round(rate * .18);
    assert.equal(split[edge], 0);
    assert.ok(Math.abs(held[edge]) > .02, 'the held note must not be gated at the cell boundary');
  }
  assert.equal(compared, 674172);
});
