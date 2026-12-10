import { audioTime, tone } from './audio.js';
import { INSTRUMENTS, PARTS, partsFor, RHYTHM_PROFILES } from './campaign-model.js';
import { secondsPerBeat } from './music.js';
import { BAR_TICKS, TICKS_PER_BEAT } from './score-model.js';

const waveCache = new WeakMap();
const rest = { upper: [null, null, null, null], lower: [null, null, null, null], rhythm: 'even' };

function instrumentWave(context, name) {
  if (!waveCache.has(context)) waveCache.set(context, new Map());
  const cache = waveCache.get(context);
  if (!cache.has(name)) {
    const coefficients = Float32Array.from([0, ...INSTRUMENTS[name].harmonics]);
    cache.set(name, context.createPeriodicWave(new Float32Array(coefficients.length), coefficients));
  }
  return cache.get(name);
}

export function planScore(sections, ensemble, bpm, solo = -1) {
  const beat = secondsPerBeat(bpm);
  const frames = [];
  let duration = 0;
  for (const { slot, theme, parts, rhythm } of sections) {
    parts[0].forEach((_, index) => {
      const length = beat * (rhythm?.[index] ?? 1);
      const notes = [];
      parts.forEach((line, part) => {
        if (line[index] == null || (solo !== -1 && part !== solo)) return;
        const { instrument, level, octave } = ensemble[part];
        notes.push({ midi: line[index] + octave * 12, instrument, level, part });
      });
      frames.push({ time: duration, length, slot, theme, beat: index, notes });
      duration += length;
    });
  }
  return { frames, duration };
}

export function formPlan(layout, sections, ensemble, bpm, solo = -1) {
  return planScore(layout.map((theme, slot) => {
    const section = sections[theme] ?? rest;
    return { slot, theme, parts: partsFor(section), rhythm: RHYTHM_PROFILES[section.rhythm].beats };
  }), ensemble, bpm, solo);
}

export function planComposition(score, bpm, solo = -1) {
  const seconds = secondsPerBeat(bpm) / TICKS_PER_BEAT;
  const frames = [];
  const events = [];
  for (const { slot, theme, events: written } of score.measures) {
    const offset = slot * BAR_TICKS;
    const audible = written.filter(({ part }) => solo === -1 || solo === part);
    audible.forEach((note) => events.push({ ...note, time: (offset + note.start) * seconds, duration: note.length * seconds }));
    for (let tick = 0; tick < BAR_TICKS; tick++) {
      const notes = audible.filter(({ start, length }) => start <= tick && tick < start + length);
      frames.push({ time: (offset + tick) * seconds, slot, theme, tick, ids: notes.map(({ id }) => id) });
    }
  }
  return { events, frames, duration: score.ticks * seconds };
}

export function scheduleScore(context, bus, start, plan) {
  const channels = PARTS.map(({ pan }) => {
    const channel = context.createStereoPanner();
    channel.pan.value = pan;
    channel.connect(bus);
    return channel;
  });
  const events = plan.events ?? plan.frames.flatMap((frame) => frame.notes.map((note) => ({ ...note, time: frame.time, duration: frame.length })));
  events.forEach(({ midi, instrument, level, part, time, duration }) => {
    const sound = INSTRUMENTS[instrument];
    const attack = Math.min(sound.attack, duration * .25);
    tone(context, channels[part], start + time, midi, {
      wave: instrumentWave(context, instrument),
      attack,
      duration: plan.events ? duration - attack : duration * .9,
      sustain: sound.sustain,
      level: .25 * level / 100,
    });
  });
}

export function createScorePlayer(app) {
  let frameId;
  let request = 0;
  let current = null;
  let playing = '';

  function paint() {
    document.querySelectorAll('[data-score-slot]').forEach((element) => {
      element.classList.toggle('sounding', current?.slot === Number(element.dataset.scoreSlot));
    });
    document.querySelectorAll('[data-score-beat]').forEach((element) => {
      const theme = element.closest('[data-score-theme]')?.dataset.scoreTheme;
      element.classList.toggle('sounding', current?.beat === Number(element.dataset.scoreBeat) && (theme === undefined || theme === current.theme));
    });
    document.querySelectorAll('[data-playing-theme]').forEach((element) => {
      element.classList.toggle('sounding', current?.theme === element.dataset.playingTheme);
    });
    document.querySelectorAll('[data-compose-theme]').forEach((editor) => {
      const active = current?.tick !== undefined && current.theme === editor.dataset.composeTheme;
      editor.classList.toggle('is-playing', active);
      editor.style.setProperty('--play-ratio', active ? current.tick / BAR_TICKS : 0);
      const cursor = editor.querySelector('[data-score-cursor]');
      if (cursor) cursor.setAttribute('transform', active ? `translate(${current.tick * Number(cursor.dataset.scoreCursor)} 0)` : '');
      editor.querySelectorAll('[data-editor-note]').forEach((note) => {
        note.classList.toggle('is-sounding', active && current.ids.includes(Number(note.dataset.editorNote)));
      });
    });
  }

  function stop() {
    request++;
    cancelAnimationFrame(frameId);
    if (playing) app.sound.stopPreview();
    current = null;
    playing = '';
    paint();
  }

  async function play(mode, plan, onFinish, onSection) {
    const previous = playing;
    stop();
    if (previous === mode) {
      app.refresh();
      return;
    }
    const pending = request;
    playing = mode;
    app.refresh();
    try {
      const start = await app.sound.preview(
        (context, bus, time) => scheduleScore(context, bus, time, plan),
        plan.duration,
        () => request === pending,
      );
      if (start === undefined || request !== pending) return;
      let index = 0;
      const tick = () => {
        const time = audioTime(app.sound.context) - start;
        if (time >= plan.duration) {
          stop();
          onFinish?.();
          app.refresh();
          return;
        }
        if (plan.frames[index]?.time <= time) {
          while (plan.frames[index + 1]?.time <= time) index++;
          const previous = current?.slot;
          current = plan.frames[index++];
          if (current.slot === previous || !onSection?.(current)) paint();
        }
        frameId = requestAnimationFrame(tick);
      };
      tick();
    } catch (error) {
      if (request === pending) {
        stop();
        app.refresh();
      }
      throw error;
    }
  }

  return { play, stop, paint, active: (mode) => mode === playing };
}
