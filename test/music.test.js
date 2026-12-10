import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeWav } from '../src/audio.js';
import {
  challengeOffsets, chordNames, chordNotes, frequency, harmonics, LESSONS, melodySlot,
  METERS, nearestTap, progressionFor, rhythmFromPreset, secondsPerBeat, stepDuration,
} from '../src/music.js';

test('swing redistributes a beat without changing the bar length', () => {
  for (const [meter, { beats, divisions }] of Object.entries(METERS)) {
    const rhythm = { bpm: 110, meter, swing: 66 };
    let duration = 0;
    for (let index = 0; index < beats * divisions; index++) duration += stepDuration(index, rhythm);
    assert.ok(Math.abs(duration - beats * secondsPerBeat(rhythm.bpm)) < 1e-10);
    const first = stepDuration(0, rhythm);
    const second = stepDuration(1, rhythm);
    assert.equal(first > second, divisions !== 3);
  }
});

test('editing a rhythm does not mutate the preset', () => {
  const rhythm = rhythmFromPreset('foundation');
  rhythm.hits[0].push(2);
  assert.equal(rhythmFromPreset('foundation').hits[0].includes(2), false);
});

test('polyrhythm target times stay evenly spaced and an occupied target cannot score twice', () => {
  const lesson = LESSONS[3];
  const targets = challengeOffsets(lesson);
  const distance = secondsPerBeat(lesson.bpm) * 2 / 3;
  targets.slice(1).forEach((target, index) => assert.ok(Math.abs(target - targets[index] - distance) < 1e-10));
  const hits = Array(targets.length).fill(null);
  hits[1] = nearestTap(targets[1] + 0.045, targets, hits, lesson.limit);
  assert.equal(hits[1].index, 1);
  assert.equal(nearestTap(targets[1] + 0.045, targets, hits, lesson.limit), null);
});

test('frequency ratios and chord inversions preserve octaves and chord tones', () => {
  assert.equal(frequency(69), 440);
  assert.equal(frequency(81), 880);
  assert.deepEqual(chordNotes(60, 'Major', 1), [64, 67, 72]);
  assert.deepEqual(chordNotes(60, 'Dominant 7th', 3), [70, 72, 76, 79]);
  assert.deepEqual(chordNames(0, 'Minor', 1), ['E♭', 'G', 'C']);
  assert.deepEqual(chordNames(6, 'Major'), ['F♯', 'A♯', 'C♯']);
  assert.deepEqual(harmonics('square', 4), [1, 0, 1 / 3, 0]);
});

test('custom chord voicings and melody subdivisions feed the arrangement', () => {
  const custom = [[0, 'Major', 0], [5, 'Minor', 1], [7, 'Dominant 7th', 0], [0, 'Major', 0]];
  const chords = progressionFor({ root: 4, progression: 'custom', custom });
  assert.deepEqual(chords[1], { root: 5, quality: 'Minor', inversion: 1, degree: '' });
  assert.equal(progressionFor({ root: 4, progression: 'pop' })[1].root, 11);
  assert.deepEqual(Array.from({ length: 4 }, (_, index) => melodySlot(index, METERS['4/4'])), [0, -1, 1, -1]);
  assert.deepEqual(Array.from({ length: 3 }, (_, index) => melodySlot(index, METERS['6/8'])), [0, 1, 2]);
});

test('WAV export writes a stereo PCM header and interleaves signed samples', async () => {
  const data = [Float32Array.from([-1, 0.5]), Float32Array.from([1, 0])];
  const wav = encodeWav({ numberOfChannels: 2, sampleRate: 44100, length: 2, getChannelData: (channel) => data[channel] });
  const bytes = Buffer.from(await wav.arrayBuffer());
  assert.equal(wav.type, 'audio/wav');
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.readUInt16LE(22), 2);
  assert.equal(bytes.readUInt32LE(24), 44100);
  assert.equal(bytes.readUInt32LE(40), 8);
  assert.deepEqual([44, 46, 48, 50].map((offset) => bytes.readInt16LE(offset)), [-32768, 32767, 16384, 0]);
});
