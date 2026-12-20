import assert from 'node:assert/strict';
import test from 'node:test';
import { renderFrenchWeakE, createFrenchWeakEAudio } from '../src/french-weak-e-audio.js';

function contextFixture(state = 'running') {
  const oscillators = [], gains = [], listeners = new Map();
  const param = () => ({ calls: [], setValueAtTime(...a) { this.calls.push(['set', ...a]); }, linearRampToValueAtTime(...a) { this.calls.push(['ramp', ...a]); } });
  const node = () => ({ connects: 0, disconnects: 0, connect(other) { this.connects++; return other; }, disconnect() { this.disconnects++; } });
  return {
    state, currentTime: 0, destination: node(), oscillators, gains, listeners,
    createGain() { const n = { ...node(), gain: param() }; gains.push(n); return n; },
    createOscillator() {
      const n = { ...node(), frequency: param(), starts: [], stops: [], start(t) { this.starts.push(t); }, stop(t) { this.stops.push(t); } };
      oscillators.push(n); return n;
    },
    addEventListener(key, cb) { listeners.set(key, cb); },
  };
}
function plan() {
  return {
    durationMs: 2480,
    events: [
      { role: 'voice', wave: 'sine', startMs: 310, endMs: 930, hz: 466.16, gain: .095, attackMs: 7, releaseMs: 18, steps: [{ atMs: 310, hz: 466.16 }, { atMs: 620, hz: 440 }] },
      { role: 'marker', wave: 'sine', startMs: 1550, endMs: 1574, hz: 1050, gain: .044, attackMs: 3, releaseMs: 7, steps: [] },
      { role: 'piano', wave: 'triangle', startMs: 1860, endMs: 2480, hz: 293.66, gain: .071, attackMs: 5, releaseMs: 24, steps: [] },
    ],
  };
}
test('one carrier and one envelope span an internal pitch step; neutral marker and piano remain independent', () => {
  const ctx = contextFixture(), origin = .1;
  const gate = renderFrenchWeakE(ctx, plan(), origin);
  const at = ms => origin + ms / 1000;
  assert.equal(gate.seconds, 2.48);
  assert.deepEqual(ctx.oscillators.map(n => n.starts), [[at(310)], [at(1550)], [at(1860)]]);
  assert.deepEqual(ctx.oscillators.map(n => n.stops), [[at(930)], [at(1574)], [at(2480)]]);
  assert.deepEqual(ctx.oscillators[0].frequency.calls, [['set', 466.16, at(310)], ['set', 440, at(620)]]);
  assert.deepEqual(ctx.gains[1].gain.calls, [['set', 0, at(310)], ['ramp', .095, at(317)], ['set', .095, at(912)], ['ramp', 0, at(930)]]);
  gate.release(true); gate.release(true);
  assert.deepEqual(ctx.oscillators.map(n => n.stops.length), [2, 2, 2]);
  assert.deepEqual(ctx.gains.map(n => n.disconnects), [1, 1, 1, 1]);
});
test('reject malformed carrier or envelope atomically before any native graph is connected', () => {
  const foils = [
    p => { p.events[0].steps[1].atMs = 930; },
    p => { p.events[0].steps[0].hz = 440; },
    p => { p.events[1].steps = p.events[0].steps; },
    p => { p.events[1].releaseMs = 25; },
    p => { p.events[2].endMs = 2481; },
    p => { p.events.push(...Array.from({ length: 4 }, () => ({ ...p.events[0] }))); },
  ];
  for (const foil of foils) {
    const ctx = contextFixture(), p = plan();
    foil(p);
    assert.throws(() => renderFrenchWeakE(ctx, p, .1), RangeError);
    assert.equal(ctx.oscillators.length + ctx.gains.length, 0);
  }
});
test('suspended playback is canceled exactly once without awarding completion; stop vetoes pending resume', async () => {
  const ctx = contextFixture(), decisions = [];
  const shell = createFrenchWeakEAudio(() => ctx);
  assert.equal(await shell.play(plan(), x => decisions.push(x)), true);
  ctx.state = 'suspended';
  ctx.listeners.get('statechange')();
  ctx.listeners.get('statechange')();
  assert.deepEqual(decisions, [{ completed: false }]);
  let resume;
  ctx.resume = () => new Promise(resolve => { resume = resolve; });
  const change = shell.play(plan(), x => decisions.push(x));
  shell.stop();
  ctx.state = 'running'; resume();
  assert.equal(await change, false);
  assert.equal(ctx.oscillators.length, 3);
  assert.equal(decisions.length, 1);
});
