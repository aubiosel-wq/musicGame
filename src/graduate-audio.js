import { click, drum, tone } from './audio.js';
import { groupStarts, pulses } from './graduate-model.js';

const dbGain = (db) => 10 ** (db / 20);

function voice(context, bus, time, sound, step, beat, accent) {
  const weight = accent ? 1 : .77;
  switch (sound) {
    case 'kick': return drum(context, bus, time, 0, .6 * weight);
    case 'hat': return drum(context, bus, time, 2, .95 * weight);
    case 'clap': return drum(context, bus, time, 3, .64 * weight);
    case 'rim': return tone(context, bus, time, 97, { wave: 'triangle', level: .24, attack: .002, duration: .09 });
    case 'click': return click(context, bus, time, accent, .125);
    case 'bass': return tone(context, bus, time, [36, 43, 34, 36][step % 4], { duration: beat * .78, level: .3, sustain: .45 });
    case 'groove': return [0, .28, .5, .78].forEach((offset) => drum(context, bus, time + offset * beat, offset === 0 ? 0 : 2, .52));
    case 'high': return [75, 81, 82, 87].forEach((pitch, index) => tone(context, bus, time + .21 * index * beat, pitch, { wave: 'sawtooth', level: .057, duration: .12 }));
  }
}

export function gridAudio(mission, state, reference) {
  const { groups, beat, voices } = mission;
  const length = pulses(groups);
  const accents = groupStarts(groups);
  return {
    duration: beat * length * 2, step: beat, count: length,
    play(context, bus, start) {
      for (let cycle = 0; cycle < 2; cycle++) voices.forEach(({ sound, goal }, row) => {
        const steps = reference ? goal : state.pattern[row];
        steps.forEach((step) => voice(context, bus, start + (length * cycle + step) * beat, sound, step, beat, accents.includes(step)));
      });
    },
  };
}

export function timingAudio(mission) {
  const { groups, accents, beat } = mission;
  const length = pulses(groups);
  return {
    duration: length * 3 * beat, step: beat, count: length,
    play(context, bus, start) {
      for (let step = 0; step < length * 3; step++) {
        const strong = accents.includes(step % length);
        click(context, bus, start + step * beat, strong, step < length ? (strong ? .23 : .11) : .083);
      }
    },
  };
}

const level = (notes) => .21 / Math.sqrt(notes.length || 1);

function chord(context, bus, time, notes, length, wave = 'triangle') {
  for (const pitch of notes) tone(context, bus, time, pitch, {
    duration: length, level: level(notes) * (wave === 'sawtooth' ? .62 : 1), wave, sustain: .58,
  });
}

function melody(context, bus, time, notes, length, wave = 'triangle', pace, connected = false) {
  notes.forEach((pitch, index) => {
    if (pitch === null) return;
    const offset = pace?.[index] ?? index / notes.length;
    const nextOffset = pace?.[index + 1] ?? (index + 1) / notes.length;
    const noteDuration = (nextOffset - offset) * length;
    tone(context, bus, time + offset * length, pitch, {
      duration: noteDuration * (connected ? 1.02 : .84), level: wave === 'sawtooth' ? .093 : .21, wave,
      sustain: connected ? .72 : .36, attack: .009,
    });
  });
}

function playOption(context, bus, time, option, length, wave) {
  if (option?.melody) melody(context, bus, time, option.melody, length, wave, option.pace, option.legato);
  if (option?.notes) chord(context, bus, time, option.notes, length * .82, wave);
}

export function optionAudio(mission, row, option) {
  const { beat = .75, waves = [] } = mission;
  return {
    duration: beat,
    play(context, bus, start) { playOption(context, bus, start, option, beat, waves[row]); },
  };
}

export function arrangementAudio(mission, state, mode) {
  const { beat = .76, lead, waves = [], slots, backing = [], backingMelody, stack, tie } = mission;
  if (mode === 'reference') {
    const notes = Array.isArray(mission.reference) ? mission.reference : lead;
    const duration = beat * notes.length / (notes.length <= 4 && beat < .7 ? 1 : 3);
    return { duration, play: (context, bus, start) => melody(context, bus, start, notes, duration) };
  }
  const intro = !mission.reference || Array.isArray(mission.reference) ? lead : null;
  const leadLength = intro?.length ? beat * Math.max(1, intro.length / 3) : 0;
  const duration = stack ? beat : slots.length * beat + leadLength;
  return {
    duration, step: stack ? duration : beat, count: slots.length, offset: leadLength,
    play(context, bus, start) {
      if (intro?.length) {
        if (backing.length === slots.length + 1) chord(context, bus, start, backing[0], leadLength * .92, 'sine');
        melody(context, bus, start, intro, leadLength, 'triangle', mission.leadPace);
      }
      if (backingMelody) melody(context, bus, start, backingMelody, duration, 'sine');
      const selected = slots.map(({ options }, index) => options[state.slots[index]]);
      selected.forEach((option, index) => {
        const time = start + leadLength + (stack ? 0 : index * beat);
        const pad = backing[index + (intro && backing.length === slots.length + 1 ? 1 : 0)];
        if (pad?.length) chord(context, bus, time, pad, beat * .93, 'sine');
        if (tie && option?.notes?.length === 1) {
          const pitch = option.notes[0];
          if (selected[index - 1]?.notes?.[0] === pitch) return;
          let end = index + 1;
          while (selected[end]?.notes?.[0] === pitch) end++;
          chord(context, bus, time, option.notes, (end - index) * beat * .97, waves[index]);
        } else {
          playOption(context, bus, time, option, beat, waves[index]);
        }
      });
    },
  };
}

export function pitchAudio(values) {
  const pitches = [...values].sort((a, b) => a - b).map((pitch) => 60 + pitch);
  return {
    duration: pitches.length * .19 + .7,
    play(context, bus, start) {
      melody(context, bus, start, pitches, pitches.length * .19);
      chord(context, bus, start + pitches.length * .19, pitches, .62, 'sine');
    },
  };
}

export function writingAudio(mission, state, reference) {
  const { given, beat, exercise } = mission;
  const duration = given.length * beat;
  const isSpecies = exercise === 'species';
  return {
    duration, step: beat, count: given.length,
    play(context, bus, start) {
      if (reference || isSpecies) {
        given.forEach((note, index) => {
          if (isSpecies && index % 2) return;
          chord(context, bus, start + index * beat, [note], beat * (isSpecies && index < given.length - 1 ? 1.94 : .91), 'sine');
        });
      }
      if (!reference) melody(context, bus, start, state.line, duration);
    },
  };
}

export function listeningAudio({ example, correct }, sample) {
  const side = sample === 'X' ? correct : Number(sample === 'B');
  const notes = side ? example.b : example.a;
  const pacing = [example.a, example.b].map((phrase, i) =>
    example.pace?.[i] ?? phrase.map((_, index) => index * .34));
  const offsets = pacing[side];
  const audibleDuration = offsets.at(-1) + .4;
  // A, B and X share the same visible playback window. Preserve musical timing
  // but do not expose note onsets or reveal the answer through the stop button.
  const duration = Math.max(...pacing.map((times) => times.at(-1))) + .52;
  return {
    duration,
    play(context, bus, start) {
      if (example.pedal) chord(context, bus, start, example.pedal, audibleDuration, 'sine');
      if (sample === 'X' && example.mask) tone(context, bus, start, example.mask, {
        wave: 'sawtooth', duration: audibleDuration, level: .135, attack: .1, sustain: .75,
      });
      notes.forEach((pitch, index) => tone(context, bus, start + offsets[index], pitch + (sample === 'X' ? example.transpose ?? 0 : 0), {
        wave: sample === 'X' ? example.color ?? 'triangle' : 'triangle',
        level: .18, duration: ((offsets[index + 1] ?? audibleDuration) - offsets[index]) * .86, sustain: .47,
      }));
    },
  };
}

function filtered(context, bus, start, cutoff) {
  const filter = context.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = cutoff;
  filter.Q.value = Math.SQRT1_2;
  filter.connect(bus);
  tone(context, filter, start, 0, { hz: 45, wave: 'sine', level: .38, duration: 2.4, sustain: .85 });
  [220, 277, 330, 220].forEach((hz, index) => tone(context, filter, start + index * .48, 0, { hz, wave: 'sine', level: .18, duration: .47, sustain: .66 }));
}

function compressor(context, bus, start, threshold, ratio) {
  const node = context.createDynamicsCompressor();
  node.threshold.value = threshold;
  node.ratio.value = ratio;
  node.knee.value = 0;
  node.attack.value = .005;
  node.release.value = .16;
  const makeUp = context.createGain();
  makeUp.gain.value = .55;
  node.connect(makeUp).connect(bus);
  [-24, -20, -4, -18, -4, -24].forEach((gain, index) => tone(context, node, start + index * .43, [52, 55, 60, 59, 64, 60][index], {
    level: dbGain(gain), duration: .32, sustain: .78,
  }));
}

function tuning(context, bus, time, pitch) {
  const settings = { wave: 'sine', duration: 3.6, attack: .035, sustain: .85 };
  [261.63, pitch].forEach((hz) => tone(context, bus, time, 0, { ...settings, level: .062, hz }));
  [261.63 * 3, pitch * 2].forEach((hz) => tone(context, bus, time, 0, { ...settings, level: .15, hz }));
}

function repeat(context, bus, start, delay, wet) {
  const node = context.createDelay(1);
  const wetBus = context.createGain();
  node.delayTime.value = delay / 1000;
  wetBus.gain.value = wet / 100;
  node.connect(wetBus).connect(bus);
  const dryBus = context.createGain();
  dryBus.connect(bus);
  dryBus.connect(node);
  [60, 64, 67, 72].forEach((pitch, index) => tone(context, dryBus, start + index * .5, pitch, {
    level: .24, duration: .16, wave: 'triangle',
  }));
}

function balance(context, bus, start, gain, pan) {
  const background = context.createGain();
  background.gain.value = dbGain(gain);
  background.connect(bus);
  const panner = context.createStereoPanner();
  panner.pan.value = pan / 100;
  panner.connect(bus);
  [0, 1].forEach((index) => {
    chord(context, background, start + index * 1.34, [53, 60, 64, 67], 1.27, 'sawtooth');
    melody(context, panner, start + index * 1.34, index ? [69, 67, 65, 64] : [64, 65, 72, 69], 1.34);
  });
}

const dialogueTimes = [.48, 1.55, 2.78];

function duck(context, bus, start, depth, release) {
  const bed = context.createGain();
  bed.connect(bus);
  for (const offset of dialogueTimes) {
    const time = start + offset;
    bed.gain.setValueAtTime(1, time - .05);
    bed.gain.linearRampToValueAtTime(dbGain(-depth), time);
    bed.gain.setValueAtTime(dbGain(-depth), time + .26);
    bed.gain.linearRampToValueAtTime(1, time + .26 + release / 1000);
    melody(context, bus, time, [67, 69, 71], .28, 'sine');
  }
  for (let index = 0; index < 8; index++) chord(context, bed, start + index * .46, [47, 54, 62, 69], .45, 'triangle');
}

function picture(context, bus, start, first, second) {
  for (let index = 0; index < 16; index++) {
    tone(context, bus, start + index * .5, index < 12 ? 41 : 38, { duration: .48, level: .075, sustain: .7 });
  }
  tone(context, bus, start + first / 24, 49, { wave: 'sawtooth', duration: .55, level: .22 });
  chord(context, bus, start + second / 24, [48, 55, 67, 73], .97, 'triangle');
}

function phase(context, bus, start, compensation) {
  const source = context.createGain();
  for (const ms of [4, compensation]) {
    const delay = context.createDelay(.025);
    delay.delayTime.value = ms / 1000;
    const half = context.createGain();
    half.gain.value = .5;
    source.connect(delay).connect(half).connect(bus);
  }
  [48, 53, 55, 65].forEach((note, index) => {
    const time = start + index * .55;
    tone(context, source, time, note, { wave: 'sawtooth', duration: .47, level: .20, sustain: .72 });
    drum(context, source, time + .14, 2, .54);
  });
}

const processors = {
  tuning: [3.7, tuning], eq: [2.55, filtered], compress: [2.6, compressor],
  delay: [2.3, repeat], balance: [2.8, balance], duck: [3.95, duck], picture: [8.95, picture], phase: [2.3, phase],
};

export function processingAudio(mission, state, mode) {
  const processor = processors[mission.instrument];
  if (!processor) return null;
  const [duration, schedule] = processor;
  const values = mode === 'original' ? mission.controls.map(({ start }) => start) : state.values;
  return {
    duration,
    play(context, bus, start) { schedule(context, bus, start, ...values); },
  };
}

export function hasArrangementAudio(mission) {
  return Boolean(mission.lead || mission.backing || mission.backingMelody ||
    mission.slots.some(({ options }) => options.some((option) => option.notes || option.melody)));
}
