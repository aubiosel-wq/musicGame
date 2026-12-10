import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initCampaign, restoreFinaleSections } from '../src/campaign-model.js';
import { planComposition } from '../src/score-audio.js';
import { encodeMidi, musicXml } from '../src/score-export.js';
import { arrangedScore, noteIssue, soundingParts } from '../src/score-model.js';
import { measureTokens, sheetPages } from '../src/score-notation.js';

test('draft migration preserves pitches, rests and irregular timing', () => {
  const defaults = initCampaign().finale.sections;
  const saved = { A: { lower: [60, 64, 65, 62], upper: [72, null, 69, 71], rhythm: 'lilt' } };
  const restored = restoreFinaleSections(saved, defaults);
  assert.deepEqual(restored.A.notes.filter(({ voice }) => voice === 'upper').map(({ midi, start, length }) => [midi, start, length]), [
    [72, 0, 2], [69, 4, 4], [71, 8, 8],
  ]);
  assert.deepEqual(restoreFinaleSections(restored, defaults), restored);
});

test('edited notes can meet or overlap across voices, and stay within a measure', () => {
  const section = { notes: [{ id: 1, voice: 'upper', midi: 72, start: 2, length: 3 }] };
  const draft = { id: 2, voice: 'upper', midi: 76, start: 5, length: 3 };
  assert.equal(noteIssue(section, draft), '');
  assert.match(noteIssue(section, { ...draft, start: 4 }), /already has/);
  assert.equal(noteIssue(section, { ...draft, voice: 'lower', start: 4 }), '');
  assert.match(noteIssue(section, { ...draft, start: 14 }), /inside/);
  assert.equal(noteIssue(section, { ...draft, id: 1, start: 3 }), '');
});

const fixture = () => {
  const { ensemble } = initCampaign().finale;
  ensemble[0].octave = 1;
  const section = { notes: [
    { id: 1, voice: 'upper', midi: 61, start: 3, length: 5 },
    { id: 2, voice: 'lower', midi: 60, start: 0, length: 7 },
    { id: 3, voice: 'upper', midi: 60, start: 8, length: 4 },
  ] };
  return { section, score: arrangedScore(['A', '', 'A'], { A: section }, ensemble) };
};

test('independent note timing reaches the sound plan and its playhead', () => {
  const { section, score } = fixture();
  const sound = planComposition(score, 120);
  assert.equal(sound.duration, 6);
  assert.deepEqual(soundingParts(section).map((part) => part[3]), [61, 60, 48]);
  const attacks = sound.events.filter(({ id, part }) => id === 1 && part === 0);
  assert.deepEqual(attacks.map(({ time, duration, midi }) => [time, duration, midi]), [[.375, .625, 73], [4.375, .625, 73]]);
  assert.equal(sound.frames[7].ids.includes(1), true);
  assert.equal(sound.frames[8].ids.includes(1), false);
  assert.ok(sound.frames.slice(16, 32).every(({ ids }) => !ids.length));
});

test('notation represents an off-beat duration with ties, full bars, and accidentals', () => {
  const notes = fixture().score.measures[0].events.filter(({ part }) => part === 0);
  const tokens = measureTokens(notes);
  assert.equal(tokens.reduce((sum, { length }) => sum + length, 0), 16);
  assert.deepEqual(tokens.filter(({ note }) => note?.id === 1).map(({ length, tieStart, tieStop, accidental }) => (
    [length, tieStart, tieStop, accidental]
  )), [[1, true, false, 'sharp'], [4, false, true, undefined]]);
  assert.equal(tokens.find(({ note }) => note?.id === 3).accidental, 'natural');
  const xml = musicXml(fixture().score, 'A & B', 120);
  assert.match(xml, /<divisions>4<\/divisions>/);
  assert.match(xml, /<rest measure="yes"\/>\s*<duration>16<\/duration>/);
  assert.match(xml, /<tie type="start"\/>/);
  assert.match(xml, /<tied type="stop"\/>/);
  assert.match(xml, /A &amp; B/);
  assert.match(xml, /<midi-program>74<\/midi-program>/);
  const pages = sheetPages(fixture().score, 'A & B', 120);
  assert.equal(pages.length, 1);
  assert.match(pages[0], /Concert pitch/);
});

test('MIDI uses format 1 and writes note length, tempo and repeated sections at the correct ticks', async () => {
  const midi = Buffer.from(await encodeMidi(fixture().score, 'Test', 120).arrayBuffer());
  assert.equal(midi.toString('ascii', 0, 4), 'MThd');
  assert.equal(midi.readUInt16BE(8), 1);
  assert.equal(midi.readUInt16BE(10), 4);
  assert.equal(midi.readUInt16BE(12), 480);
  assert.ok(midi.includes(Buffer.from([0xff, 0x51, 3, 7, 0xa1, 0x20])));
  const attacks = [];
  for (let offset = 14, track = 0; offset < midi.length; track++) {
    assert.equal(midi.toString('ascii', offset, offset + 4), 'MTrk');
    const end = offset + 8 + midi.readUInt32BE(offset + 4);
    offset += 8;
    let time = 0;
    function variable() {
      let value = 0;
      let byte;
      do { byte = midi[offset++]; value = (value << 7) | (byte & 127); } while (byte & 128);
      return value;
    }
    while (offset < end) {
      time += variable();
      const status = midi[offset++];
      if (status === 255) {
        offset++;
        const length = variable();
        offset += length;
      } else if ((status & 240) === 192) offset++;
      else {
        const pitch = midi[offset++];
        offset++;
        if (track === 1 && pitch === 73 && (status === 144 || status === 128)) attacks.push([time, status]);
      }
    }
    assert.equal(time, 5760);
  }
  assert.deepEqual(attacks, [[360, 144], [960, 128], [4200, 144], [4800, 128]]);
});
