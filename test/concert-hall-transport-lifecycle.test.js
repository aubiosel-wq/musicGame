import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as beat from '../src/concert-hall-model.js';
import * as poly from '../src/concert-hall-poly.js';
import * as mix from '../src/concert-hall-audition-mix.js';
import * as polyFeedback from '../src/concert-hall-recovery.js';
import * as conductFeedback from '../src/concert-hall-conduct-recovery.js';

// Execute the unchanged controller body through its actual control listeners.
// The fake clock, visibility, and output graph are deterministic; browser
// lifecycle testing is separate, including any device interruption behavior.
const body = readFileSync(new URL('../src/concert-hall-game.js', import.meta.url), 'utf8')
  .replace(/^import [^\n]+;\n/gm, '');

function fixture(drawValues=[.5/6,4.5/6]) {
  const contexts = [], frames = new Map(), waits = [], marks = [], draws = [];
  const elements = new Map();
  let frameId = 0, clock, calibrationHooks, calibrationBusy = false;
  class Target {
    handlers = new Map();
    addEventListener(type, fn) {
      if (!this.handlers.has(type)) this.handlers.set(type, []);
      this.handlers.get(type).push(fn);
    }
    emit(type, data = {}) {
      return Promise.all((this.handlers.get(type) ?? []).map(fn =>
        fn({ target: this, preventDefault() {}, ...data })));
    }
  }
  const document = new Target(), window = new Target();
  class Element extends Target {
    constructor(id) { super(); this.id = id; }
    dataset = {};
    disabled = false;
    hidden = false;
    checked = false;
    textContent = '';
    value = '';
    attrs = {};
    contains(other) { return this === other || other?.container === this; }
    setAttribute(name, value) { this.attrs[name] = value; }
    focus() { document.activeElement = this; }
    scrollIntoView() {}
    replaceChildren(...els) { this.children = els; }
  }
  const el = (label) => {
    const id = 'hall-' + label;
    if (!elements.has(id)) elements.set(id, new Element(id));
    return elements.get(id);
  };
  const tabs = Object.fromEntries(['listen', 'poly-guided', 'poly-transfer', 'guided', 'transfer'].map(mode => {
    const tab = new Element(mode);
    tab.dataset.mode = mode;
    tab.disabled = mode.endsWith('transfer');
    return [mode, tab];
  }));
  const pads = ['a','b','both'].map(voice => {
    const pad = new Element(voice);
    pad.dataset.pad = voice;
    pad.container = el('poly-controls');
    return pad;
  });
  el('poly-start').container = el('poly-controls');
  for (const id of ['start','tap']) el(id).container = el('conduct-controls');
  el('audition-scope').querySelectorAll = () => ['a','b','mix'].map(voice => {
    const radio = el('voice-' + voice); radio.value = voice; return radio;
  });
  el('poly-focus').value = 'both';
  document.body = new Element('body');
  document.activeElement = document.body;
  document.hidden = false;
  document.querySelector = () => new Element('canvas');
  document.getElementById = id => el(id.slice(5));
  document.createElement = tag => new Element(tag);
  document.querySelectorAll = selector => selector === '[data-mode]' ? Object.values(tabs) : pads;

  const param = () => ({ value: 0, cancelScheduledValues() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {},
    setTargetAtTime() {}, linearRampToValueAtTime() {} });
  class AudioContext extends Target {
    constructor() { super(); contexts.push(this); clock = this; }
    state = 'suspended';
    currentTime = .1;
    resumes = [];
    gains = [];
    oscillators = [];
    destination = {};
    resume() {
      return new Promise((resolve, reject) => this.resumes.push({ resolve, reject }));
    }
    createGain() {
      const g = { gain: param(), path: [], disconnects: 0,
        connect(n) { this.path.push(n); return n; },
        disconnect() { this.path = []; this.disconnects++; },
      };
      this.gains.push(g);
      return g;
    }
    createOscillator() {
      const oscillator = { frequency: { value: 0 }, stops: [],
        connect(n) { return n; }, disconnect() {}, addEventListener() {},
        start(time) { this.at = time; }, stop(...args) { this.stops.push(args); },
      };
      this.oscillators.push(oscillator);
      return oscillator;
    }
    async change(state) { this.state = state; await this.emit('statechange'); }
    async settle(index, error = null, { state = 'running' } = {}) {
      const request = this.resumes[index];
      if (!request) return;
      if (error) request.reject(error);
      else { this.state = state; request.resolve(); }
    }
  }
  window.AudioContext = AudioContext;
  vm.runInNewContext(body, {
    ...beat, ...poly, ...mix, ...polyFeedback, ...conductFeedback, document, window,
    sampleConductingTransfer: () => beat.sampleConductingTransfer(() => {
      const value=drawValues[draws.length];draws.push(value);return value;
    }),
    matchMedia: () => new Target(),
    localStorage: { getItem: () => null },
    mountConcertHall: () => ({ render() {}, dispose() {} }),
    mountTimingCalibration: (_, hooks) => {
      calibrationHooks = hooks;
      return { cancel() { calibrationBusy = false; }, busy: () => calibrationBusy, profile: () => null };
    },
    createAudioEventClock: () => ({
      markResume() { marks.push(clock.currentTime); },
      read(event) { return { seconds: event?.clock ?? clock.currentTime, source: 'output' }; },
    }),
    correctedTaps: taps => taps,
    requestAnimationFrame: fn => { frames.set(++frameId, fn); return frameId; },
    cancelAnimationFrame: id => frames.delete(id),
    setTimeout: fn => (waits.push(fn), waits.length),
  }, { filename: 'concert-hall-game.js' });
  return { el, tabs, pads, document, window, contexts, frames, waits, marks, draws,
    choose: mode => tabs[mode].emit('click'),
    click: id => el(id).emit('click'),
    startCalibration() { calibrationHooks.onStart(); calibrationBusy = true; return calibrationHooks.ensureAudio(); },
    cancelCalibration() { calibrationBusy = false; },
    pump(at) {
      clock.currentTime = at;
      for (const [id,fn] of [...frames]) { frames.delete(id); fn(); }
    },
    async keypad(at, target = document.body, code = 'Space') {
      await document.emit('keydown', { target, clock: at, code, repeat: false });
    },
  };
}

const modes = [['listen','listen'],['poly-guided','poly-start'],['guided','start']];
const noResult = f => {
  assert.equal(f.el('feedback').hidden, true);
  assert.equal(f.el('poly-recovery').hidden, true);
  assert.equal(f.el('conduct-recovery').hidden, true);
};
const delayed = async () => new Promise(resolve => setImmediate(resolve));
async function unlockConduct(f) {
  await f.choose('guided');
  const pending = f.click('start'), [audio] = f.contexts;
  await audio.settle(0);
  await pending;
  const origin = audio.oscillators[0].at, guide = beat.roundPlan({ ...beat.CONDUCTING.guided, coached:true });
  for (const clock of guide.targets) await f.keypad(origin + clock, f.el('tap'));
  f.pump(origin + guide.duration + .001);
  assert.equal(f.tabs.transfer.disabled, false);
  assert.match(f.el('results-title').textContent, /已通过/);
  return audio;
}

test('pending explicit play can be toggled off for audience, poly, and conducting; a late resolve cannot schedule', async () => {
  for (const [mode, btn] of modes) {
    const f = fixture();
    await f.choose(mode);
    const pending = f.click(btn), [audio] = f.contexts;
    assert.ok(audio);
    assert.match(f.el(btn).textContent, /取消/);
    await f.click(btn);
    assert.doesNotMatch(f.el(btn).textContent, /取消|停止/);
    await audio.settle(0);
    await pending;
    assert.equal(audio.oscillators.length, 0, mode);
    assert.equal(f.frames.size, 0, mode);
    noResult(f);
  }
});

test('native visibility/pagehide while awaiting audio invalidates stale resume without completing a grade', async () => {
  for (const lifecycle of ['visibility','pagehide']) {
    const f = fixture();
    await f.choose('guided');
    const pending = f.click('start'), [audio] = f.contexts;
    if (lifecycle === 'visibility') {
      f.document.hidden = true;
      await f.document.emit('visibilitychange');
      f.document.hidden = false;
      await f.document.emit('visibilitychange');
    } else {
      await f.window.emit('pagehide');
      await f.window.emit('pageshow', { persisted: true });
    }
    await audio.settle(0);
    await pending;
    assert.equal(audio.oscillators.length, 0, lifecycle);
    assert.equal(f.frames.size, 0);
    assert.doesNotMatch(f.el('start').textContent, /取消|停止/);
    noResult(f);
  }
});

test('each observed non-running native transition disconnects formal and audience output before clock advances', async () => {
  for (const [mode, btn] of modes) for (const state of ['suspended','interrupted','closed']) {
    const f = fixture();
    await f.choose(mode);
    const pending = f.click(btn), [audio] = f.contexts;
    await audio.settle(0);
    await pending;
    const master = audio.gains[0], before = audio.oscillators.length;
    assert.ok(before > 0);
    assert.deepEqual(master.path, [audio.destination]);
    const unrelated = f.el('mute');
    unrelated.focus();
    await audio.change(state);
    assert.equal(master.path.length, 0, mode + ' ' + state);
    assert.ok(audio.oscillators.every(source => source.stops.at(-1).length === 0 || source.stops.at(-1)[0] <= audio.currentTime));
    assert.equal(f.frames.size, 0);
    assert.equal(f.document.activeElement, unrelated);
    assert.equal(f.el('tap').disabled, true);
    assert.ok(f.pads.every(pad => pad.disabled));
    if (state !== 'closed') await audio.change('running');
    assert.equal(audio.oscillators.length, before);
    assert.equal(master.path.length, 0);
    assert.equal(f.frames.size, 0);
    noResult(f);
  }
});

test('a queued scoring frame cannot award a result after the clock is already interrupted', async () => {
  const f = fixture();
  await f.choose('guided');
  const pending = f.click('start'), [audio] = f.contexts;
  await audio.settle(0);
  await pending;
  const plan = beat.roundPlan({ ...beat.CONDUCTING.guided, coached: true });
  const origin = audio.oscillators[0].at;
  for (const clock of plan.targets) await f.keypad(origin + clock, f.el('tap'));
  audio.state = 'interrupted'; // State visible before queued statechange delivery.
  f.pump(origin + plan.duration);
  assert.equal(audio.gains[0].path.length, 0);
  assert.equal(f.tabs.transfer.disabled, true);
  assert.equal(f.frames.size, 0);
  assert.equal(f.document.activeElement, f.el('start'), 'only owned practice focus returns to Start');
  noResult(f);
});

test('a stale resume or rejection from a different mode cannot change an already running replacement', async () => {
  for (const reject of [false,true]) {
    const f = fixture();
    await f.choose('listen');
    const older = f.click('listen'), [audio] = f.contexts;
    await f.choose('guided');
    const newer = f.click('start');
    if (audio.resumes.length > 1) {
      await audio.settle(1);
      await newer;
      f.pump(.26);
      const oldMarks = f.marks.length, oldCount = audio.oscillators.length, status = f.el('status').textContent;
      await audio.settle(0, reject ? new Error('stale native failure') : null);
      await older;
      assert.equal(f.marks.length, oldMarks, 'stale completion cannot remark the live output clock');
      assert.equal(audio.oscillators.length, oldCount);
      assert.equal(f.el('status').textContent, status);
    } else {
      // A shared native request may settle only once. It still owns exactly
      // one valid active replacement, not the superseded audience graph.
      await audio.settle(0);
      await Promise.all([older,newer]);
      await delayed();
    }
    assert.equal(audio.oscillators.length, 30, 'only the authorized 7/8 guide played');
    assert.match(f.el('start').textContent, /停止/);
    noResult(f);
  }
});

test('only an explicit audible transfer draws; cancellation and native resume do not', async () => {
  const f = fixture(), audio = await unlockConduct(f);
  await audio.change('suspended');
  assert.match(f.el('results-title').textContent, /已通过/, 'idle interruption does not erase old result');
  await f.choose('transfer');
  const prepared = f.click('start');
  const cancelled = f.click('start');
  await audio.settle(1);
  await audio.settle(2); // Old regression may have queued another native resume.
  await Promise.all([prepared, cancelled]);
  assert.equal(audio.oscillators.length, 30, 'cancel pending first transfer without scheduling');
  assert.deepEqual(f.draws, []);
  await f.click('start');
  assert.equal(audio.oscillators.length, 54);
  assert.ok(Math.abs(audio.oscillators[32].at - audio.oscillators[30].at - .28) < 1e-8);
  await audio.change('suspended');
  noResult(f);
  await audio.change('running');
  assert.equal(audio.oscillators.length, 54, 'native resume is not explicit play');
  assert.deepEqual(f.draws, [.5/6]);
  await f.click('start');
  assert.equal(audio.oscillators.length, 78);
  assert.ok(Math.abs(audio.oscillators[56].at - audio.oscillators[54].at - .32) < 1e-8);
  assert.deepEqual(f.draws, [.5/6,4.5/6]);
  assert.equal(f.tabs.transfer.disabled, false);
});

test('pending blind mute draws nothing and leaves a truthful inactive transport', async () => {
  for (const realChange of [true, false]) {
    const f = fixture(), audio = await unlockConduct(f);
    await audio.change('suspended');
    await f.choose('transfer');
    const pending = f.click('start');
    assert.match(f.el('start').textContent, /取消/);
    f.el('mute').checked = true;
    if (realChange) {
      await f.el('mute').emit('change');
      assert.equal(f.el('start').textContent, '开始指挥', 'native mute cancels immediately');
    }
    await audio.settle(1);
    await pending;
    assert.equal(f.el('start').textContent, '开始指挥');
    assert.equal(audio.oscillators.length, 30);
    assert.equal(f.frames.size, 0);
    assert.match(f.el('status').textContent, /静音/);
    assert.deepEqual(f.draws, []);
    assert.equal(f.tabs.transfer.disabled, false);
    noResult(f);

    f.el('mute').checked = false;
    await f.el('mute').emit('change');
    await f.click('start');
    assert.equal(audio.oscillators.length, 54);
    assert.ok(Math.abs(audio.oscillators[32].at - audio.oscillators[30].at - .28) < 1e-8);
    assert.deepEqual(f.draws, [.5/6]);
  }
});

test('current calibration marks resume, but stale calibration cannot mark a replacement or canceled clock', async () => {
  for (const cancelled of [false, true]) {
    const f = fixture();
    const measurement = f.startCalibration(), [audio] = f.contexts;
    if (cancelled) f.cancelCalibration();
    await audio.settle(0);
    await measurement;
    assert.equal(f.marks.length, cancelled ? 0 : 1);
  }
  const f = fixture();
  await f.choose('guided');
  const calibration = f.startCalibration(), [audio] = f.contexts;
  const start = f.click('start');
  await audio.settle(1);
  await start;
  const before = f.marks.length;
  assert.equal(audio.oscillators.length, 30);
  await audio.settle(0);
  await calibration;
  assert.equal(f.marks.length, before);
  assert.equal(audio.oscillators.length, 30);
  assert.match(f.el('start').textContent, /停止/);
  noResult(f);
});

test('explicit retry after terminal close creates a fresh graph; late events on the old context are ignored', async () => {
  const f = fixture();
  await f.choose('guided');
  const start = f.click('start'), [old] = f.contexts;
  await old.settle(0);
  await start;
  assert.equal(old.oscillators.length, 30);
  await old.change('closed');
  assert.equal(old.gains[0].path.length, 0);
  assert.equal(f.contexts.length, 1, 'terminal state alone must not create a new device transport');
  assert.equal(f.frames.size, 0);
  noResult(f);

  const retry = f.click('start');
  assert.equal(f.contexts.length, 2, 'one explicit new request owns a fresh context');
  const replacement = f.contexts[1];
  await replacement.settle(0);
  await retry;
  assert.equal(replacement.oscillators.length, 30);
  assert.equal(old.oscillators.length, 30);
  assert.deepEqual(replacement.gains[0].path, [replacement.destination]);
  await old.emit('statechange');
  assert.deepEqual(replacement.gains[0].path, [replacement.destination]);
  assert.equal(replacement.oscillators.length, 30);
  assert.match(f.el('start').textContent, /停止/);
  noResult(f);
});

test('only the focused conducting Space release is owned; replacement and blur discard it', async () => {
  const f=fixture(),audio=await unlockConduct(f);
  const focus=f.el('tap'),outer=f.el('listen');
  const release=async(target,code='Space')=>{
    let calls=0;
    await f.document.emit('keyup',{target,code,preventDefault(){calls++;}});
    return calls;
  };
  await f.choose('guided');await f.click('start');
  const at=audio.oscillators.at(-30).at;
  assert.equal(await release(focus),0,'an unowned release does not suppress activation');
  await f.keypad(at,focus);
  assert.equal(await release(focus,'Enter'),0,'other keys retain native behavior');
  assert.equal(await release(focus),1,'a handled Space release must not generate a duplicate click');
  assert.equal(await release(focus),0,'ownership is consumed only once');
  await f.keypad(at,focus);
  assert.equal(await release(outer),0,'an unrelated button must keep its native click');
  assert.equal(await release(focus),0,'ownership is discarded when the focus is elsewhere');
  await f.keypad(at,focus);await f.window.emit('blur');
  assert.equal(await release(focus),0);
  await f.keypad(at,focus);await f.click('start');await f.click('start');
  assert.equal(await release(focus),0,'the new round cannot inherit earlier key ownership');
  await f.click('start');
});
