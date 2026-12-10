import { tone } from './audio.js';
import {
  chordNames, chordNotes, CHORDS, FIFTH_NAMES, FIFTHS, frequency, INTERVALS, KEY_NAMES, METERS, NOTES, noteName,
  pitchClass, PROGRESSIONS, progressionFor, SCALES, secondsPerBeat,
} from './music.js';
import { hero, icon, panelHeading, piano, segments, selectControl, staff } from './ui.js';

const rootOptions = NOTES.map((name, index) => [index, name]);
const keyOptions = KEY_NAMES.map((name, index) => [index, name]);
const triadTasks = [
  { root: 0, quality: 'Minor', inversion: 0, name: 'C minor', hint: 'Use the root, a minor third, and a perfect fifth.' },
  { root: 7, quality: 'Dominant 7th', inversion: 0, name: 'G dominant seventh', hint: 'Add a minor seventh to a major triad. This chord naturally leads to C.' },
  { root: 5, quality: 'Major', inversion: 1, name: 'F major in first inversion', hint: 'Put the third of the chord in the bass.' },
  { root: 11, quality: 'Diminished', inversion: 0, name: 'B diminished', hint: 'Stack two minor thirds above B.' },
];

export function animateKey(midi) {
  const button = document.querySelector(`[data-action="piano"][data-value="${midi}"]`);
  if (!button) return;
  button.classList.remove('pressed-note');
  button.getBoundingClientRect();
  button.classList.add('pressed-note');
  setTimeout(() => button.classList.remove('pressed-note'), 320);
}

export function createPitch(app) {
  const settings = app.prefs.pitch;
  let current = 69;
  let phrase = null;
  let timeouts = [];
  let playbackIntent = 0;
  let writing = false;
  const capacity = 16;
  const getScale = () => SCALES[settings.scale];
  const scaleRoot = () => 60 + settings.root;

  function keyboardPanel() {
    const scale = getScale();
    const controls = `<div class="inline-controls">${selectControl('pitch-root', 'Scale tonic', rootOptions, settings.root)}
      ${selectControl('pitch-scale', 'Scale type', Object.keys(SCALES).map((mode) => [mode, mode]), settings.scale)}</div>`;
    return `<section class="panel">
      ${panelHeading('keyboard', 'Scale Keyboard', 'Highlighted notes belong to the selected scale.', controls)}
      ${piano({ selected: scale.map((degree) => scaleRoot() + degree), root: settings.root })}
      <div class="panel-footer keyboard-footer"><span>${icon('keyboard', 16)} Play with <kbd>A</kbd>–<kbd>J</kbd> and the keys above them</span>
      <button class="button" type="button" data-action="pitch-play-scale">${icon('play', 15)} Play scale</button></div>
    </section>`;
  }

  function scalePanel() {
    const scale = getScale();
    const tonic = scaleRoot();
    const steps = [...scale, 12];
    return `<section class="panel">
      ${panelHeading('layers', 'Semitone Map', 'Each tile is one step in twelve-tone equal temperament.')}
      <div class="semitones">
        ${Array.from({ length: 13 }, (_, offset) => `<button class="semitone ${steps.includes(offset) ? 'in-scale' : ''}" type="button" data-action="piano" data-value="${tonic + offset}" aria-label="Play ${noteName(tonic + offset)}">
          <span>${noteName(tonic + offset, false)}</span><small>${offset === 0 ? 'ROOT' : offset}</small>
        </button>`).join('')}
      </div>
      <div class="staff-wrap">${staff(steps.map((degree) => tonic + degree))}</div>
    </section>`;
  }

  function noteStats() {
    const distance = pitchClass(current - scaleRoot());
    return `<div class="note-readout"><strong>${noteName(current)}</strong><span>${frequency(current, settings.reference).toFixed(2)} Hz</span></div>
      <p class="experiment-copy">${INTERVALS[distance]} from ${NOTES[settings.root]} within the octave.</p>`;
  }

  function sketchPanel() {
    const ready = settings.melody.length;
    return `<section class="panel">
      ${panelHeading('pitch', 'Melody Sketchpad', 'Write a motif on the keyboard and hear it in the Studio lead.',
        `<button type="button" class="button ${writing ? 'primary' : ''}" data-action="pitch-write" aria-pressed="${writing}">
          ${icon(writing ? 'stop' : 'plus', 16)} ${writing ? 'Finish writing' : 'Write notes'}
        </button>`)}
      <div class="sketch-grid" aria-label="Melody events">
        ${Array.from({ length: capacity }, (_, index) => {
          const note = settings.melody[index];
          const filled = index < ready;
          return `<span data-sketch-index="${index}" class="${filled ? 'has-note' : ''}" aria-label="Step ${index + 1}${filled ? ', ' + (note === null ? 'Rest' : noteName(note)) : ', empty'}">
            <small>${String(index + 1).padStart(2, '0')}</small><b>${filled && note !== null ? noteName(note) : '–'}</b>
          </span>`;
        }).join('')}
      </div>
      <div class="panel-footer sketch-actions">
        <button class="button" type="button" data-action="pitch-play-sketch" ${ready ? '' : 'disabled'}>${icon('play', 16)} Play sketch</button>
        <button class="text-button" type="button" data-action="pitch-rest" ${writing && ready < capacity ? '' : 'disabled'}>${icon('plus', 14)} Add rest</button>
        <button class="text-button" type="button" data-action="pitch-undo" ${ready ? '' : 'disabled'}>${icon('reset', 14)} Undo last</button>
        <a class="text-button sketch-studio" href="#studio">Mix in Studio ${icon('arrow', 14)}</a>
      </div>
    </section>`;
  }

  function phrasePanel() {
    const length = phrase?.notes.length ?? 4;
    const completed = phrase?.status === 'passed';
    const failed = phrase?.status === 'failed';
    return `<section class="panel experiment-panel">
      <div class="theory-label">${icon('flag', 15)} MELODY CHALLENGE</div>
      <h2>Echo the Phrase</h2>
      <p>Listen to a short melody. Then play the same notes in order on the keyboard.</p>
      <div class="phrase-steps" aria-label="${phrase?.index ?? 0} of ${length} notes">
        ${Array.from({ length }, (_, index) => `<i class="${index < (phrase?.index ?? 0) ? 'matched' : ''} ${failed && index === phrase.index ? 'wrong' : ''}">${index + 1}</i>`).join('')}
      </div>
      <div class="experiment-status" aria-live="polite">${completed ? 'Phrase matched!' : failed ? 'That note broke the phrase. Listen and try again.' : phrase?.status === 'listen' ? 'Listen first…' : phrase ? `Your turn · Note ${phrase.index + 1} of ${length}` : 'Earn 60 XP for a correct echo.'}</div>
      <button type="button" class="button primary full" data-action="pitch-echo" ${phrase?.status === 'listen' || writing ? 'disabled' : ''}>
        ${icon('headphones', 16)} ${completed ? 'New phrase' : 'Listen to phrase'}
      </button>
    </section>`;
  }

  function view() {
    return `${hero('pitch')}<div class="lab-layout">
      <div class="lab-main">${keyboardPanel()}${sketchPanel()}${scalePanel()}</div>
      <aside class="lab-aside">
        <section class="panel experiment-panel">
          <div class="theory-label">${icon('waveform', 15)} PITCH INSPECTOR</div>
          <div id="note-stats">${noteStats()}</div>
          <div class="equation">f = f₀ × 2⁽ⁿ⁄¹²⁾</div>
          <p>Twelve equal frequency ratios make an octave. At A4, n is zero.</p>
          <div class="control-row"><span>A4 reference</span>
            ${selectControl('pitch-reference', 'A4 tuning reference', [[432, '432 Hz'], [440, '440 Hz'], [442, '442 Hz']], settings.reference)}
          </div>
        </section>
        ${phrasePanel()}
      </aside>
    </div>`;
  }

  function clearPlayback() {
    playbackIntent++;
    timeouts.forEach(clearTimeout);
    timeouts = [];
    app.sound.stopPreview();
    document.querySelectorAll('.sketch-grid .sounding, .staff-note.sounding').forEach((element) => element.classList.remove('sounding'));
  }

  async function playNotes(notes, reveal, onFinish, gap = 0.37) {
    clearPlayback();
    const intent = playbackIntent;
    const reference = settings.reference;
    const start = await app.sound.preview((context, bus, time) => {
      notes.forEach((midi, index) => {
        if (midi !== null) tone(context, bus, time + index * gap, midi, { reference, duration: gap * 0.86, sustain: 0.38 });
      });
    }, notes.length * gap + 0.2, () => app.isLab('pitch') && intent === playbackIntent);
    if (start === undefined) return;
    const mark = (index) => {
      const selector = reveal === 'sketch' ? '[data-sketch-index]' : '.staff-note';
      document.querySelectorAll(selector).forEach((note) => note.classList.toggle('sounding', Number(note.dataset.sketchIndex ?? note.dataset.noteIndex) === index));
    };
    if (reveal) notes.forEach((midi, index) => {
      timeouts.push(setTimeout(() => {
        if (midi !== null) animateKey(midi);
        mark(index);
      }, Math.max(0, (start - app.sound.context.currentTime + 0.025 + index * gap) * 1000)));
    });
    timeouts.push(setTimeout(() => {
      if (reveal) mark(-1);
      onFinish?.();
    }, (notes.length * gap + 0.1) * 1000));
  }

  function appendNote(midi) {
    if (settings.melody.length >= capacity) return;
    settings.melody.push(midi);
    if (settings.melody.length === capacity) writing = false;
    if (settings.melody.filter((note) => note !== null).length >= 4) app.award('pitch-compose');
    app.commit();
    app.refresh();
  }

  async function playKey(midi) {
    current = midi;
    if (writing) {
      appendNote(midi);
    } else if (phrase?.status === 'answer') {
      if (midi === phrase.notes[phrase.index]) {
        phrase.index++;
        if (phrase.index === phrase.notes.length) {
          phrase.status = 'passed';
          app.award('pitch-echo');
        }
      } else phrase.status = 'failed';
      app.refresh();
    } else {
      const readout = document.querySelector('#note-stats');
      if (readout) readout.innerHTML = noteStats();
    }
    animateKey(midi);
    await app.sound.oneShot((context, bus, time) => tone(context, bus, time, midi, { reference: settings.reference }));
  }

  function action(name, value) {
    switch (name) {
      case 'piano': return playKey(Number(value));
      case 'pitch-write':
        if (!writing && settings.melody.length === capacity) {
          app.notify('Sketch is full. Use Undo last to make room.');
          return;
        }
        clearPlayback();
        writing = !writing;
        if (writing) {
          phrase = null;
          app.notify('Play the keyboard to add notes to your sketch.');
        }
        return app.refresh();
      case 'pitch-rest': if (writing) appendNote(null); return;
      case 'pitch-undo':
        settings.melody.pop();
        clearPlayback();
        app.commit();
        return app.refresh();
      case 'pitch-play-sketch': {
        const { meter, bpm } = app.prefs.rhythm;
        if (phrase?.status === 'listen') phrase = null;
        writing = false;
        app.refresh();
        return playNotes([...settings.melody], 'sketch', null, secondsPerBeat(bpm) / (METERS[meter].divisions === 3 ? 3 : 2));
      }
      case 'pitch-play-scale':
        if (phrase?.status === 'listen') phrase = null;
        app.refresh();
        return playNotes([...getScale(), 12].map((degree) => scaleRoot() + degree), true);
      case 'pitch-echo': {
        const scale = getScale();
        const patterns = [[0, 2, 1, 0], [0, 2, 4, 2], [0, 3, 2, 4, 1, 0]];
        if (!phrase || phrase.status === 'passed') {
          const degrees = patterns[Math.floor(Math.random() * patterns.length)];
          phrase = { notes: degrees.map((degree) => scaleRoot() + scale[degree]), index: 0 };
        }
        phrase.status = 'listen';
        phrase.index = 0;
        app.refresh();
        const attempt = phrase;
        return playNotes(phrase.notes, false, () => {
          if (phrase === attempt) {
            attempt.status = 'answer';
            app.refresh();
          }
        });
      }
      case 'pitch-root': settings.root = Number(value); break;
      case 'pitch-scale': settings.scale = value; break;
      case 'pitch-reference': settings.reference = Number(value); break;
      default: return;
    }
    clearPlayback();
    phrase = null;
    app.commit();
    app.refresh();
  }

  return { view, action, key: playKey, stop: () => { clearPlayback(); writing = false; if (phrase?.status === 'listen') phrase = null; } };
}

export function createHarmony(app) {
  const settings = app.prefs.harmony;
  let exercise = 0;
  let feedback = '';
  let activeSlot = -1;
  let selectedSlot = 0;
  let progressionTimers = [];
  let playbackIntent = 0;
  const currentChord = () => chordNotes(60 + settings.root, settings.quality, settings.inversion);

  function playChord(notes) {
    stop();
    const intent = playbackIntent;
    return app.sound.preview((context, bus, time) => {
      notes.forEach((midi, index) => tone(context, bus, time + index * 0.012, midi, { duration: 0.9, level: 0.16 }));
    }, 1.08, () => app.isLab('harmony') && intent === playbackIntent);
  }

  function wheel() {
    return `<div class="fifths-wheel">
      <span class="fifths-inner"><strong>${FIFTH_NAMES[FIFTHS.indexOf(settings.root)]}</strong><small>KEY CENTER</small></span>
      ${FIFTHS.map((value, index) => `<button type="button" class="fifths-note" style="--angle:${index * 30}deg" data-action="harmony-wheel"
        data-value="${value}" aria-pressed="${settings.root === value}" aria-label="Choose ${FIFTH_NAMES[index]} as the tonic">${FIFTH_NAMES[index]}</button>`).join('')}
    </div>`;
  }

  function progressionPanel() {
    const progression = progressionFor(settings);
    const presets = Object.entries(PROGRESSIONS).map(([key, group]) => [key, group.name]);
    if (settings.custom.length === 4) presets.unshift(['custom', 'Custom Progression']);
    return `<section class="panel">
      ${panelHeading('layers', 'Chord Progression', 'Select a bar to hear it or replace its chord.',
        selectControl('harmony-progression', 'Progression preset', presets, settings.progression))}
      <div class="chord-slots">
        ${progression.map(({ root, quality, degree, inversion }, index) => `<button type="button" class="chord-slot ${index === activeSlot ? 'sounding' : ''}" data-action="harmony-slot" data-value="${index}" aria-pressed="${selectedSlot === index}">
          <small>${degree || 'BAR 0' + (index + 1)}</small><strong>${KEY_NAMES[root]}${inversion ? ' / ' + chordNames(root, quality, inversion)[0] : ''}</strong><span>${quality}</span>
        </button>`).join('')}
      </div>
      <div class="panel-footer"><button class="button primary" type="button" data-action="harmony-play-progression">${icon('play', 16)} Play progression</button>
      <button class="button" type="button" data-action="harmony-insert">${icon('plus', 15)} Set bar ${selectedSlot + 1} to this chord</button>
      <a class="text-button" href="#studio">Mix in Studio ${icon('arrow', 16)}</a></div>
    </section>`;
  }

  function view() {
    const chord = currentChord();
    const names = chordNames(settings.root, settings.quality, settings.inversion);
    const noteLabels = new Map(chord.map((midi, index) => [pitchClass(midi), names[index]]));
    const intervals = CHORDS[settings.quality];
    const task = triadTasks[exercise];
    return `${hero('harmony')}<div class="lab-layout">
      <div class="lab-main">
        <section class="panel">
          ${panelHeading('harmony', 'Chord Builder', 'Choose a root, then stack intervals above it.')}
          <div class="lab-controls">
            <label>ROOT${selectControl('harmony-root', 'Chord root', keyOptions, settings.root)}</label>
            <label>QUALITY${selectControl('harmony-quality', 'Chord quality', Object.keys(CHORDS).map((type) => [type, type]), settings.quality)}</label>
            <label>BASS POSITION${selectControl('harmony-inversion', 'Chord inversion', [[0, 'Root position'], [1, 'First inversion'], [2, 'Second inversion'], [3, 'Third inversion']].slice(0, chord.length), settings.inversion)}</label>
            <button class="button primary" type="button" data-action="harmony-play">${icon('play', 16)} Play chord</button>
          </div>
          ${piano({ selected: chord, root: settings.root, noteLabels })}
          <div class="tone-chips">${names.map((name, index) => `<span>${name} ${index === 0 ? '<small>BASS</small>' : ''}</span>`).join('')}</div>
          <div class="panel-footer"><span>${icon('info', 15)} Semitones above the root</span><strong class="mono">${intervals.join(' · ')}</strong></div>
        </section>
        ${progressionPanel()}
      </div>
      <aside class="lab-aside">
        <section class="panel experiment-panel wheel-panel">
          <div class="theory-label">${icon('circle', 15)} HARMONIC GEOMETRY</div><h2>Circle of Fifths</h2>
          <p>Move clockwise by a perfect fifth, or seven semitones. Select a note to make it the tonic.</p>
          ${wheel()}
        </section>
        <section class="panel experiment-panel">
          <div class="theory-label">${icon('flag', 15)} CHORD CHALLENGE</div><h2>Build ${task.name}</h2>
          <p>${task.hint}</p>
          <div class="experiment-status" aria-live="polite">${feedback || `Chord ${exercise + 1} of ${triadTasks.length} · 30 XP`}</div>
          ${segments('harmony-task', triadTasks.map((_, index) => [String(index), index + 1]), String(exercise), 'Choose chord challenge')}
          <button class="button primary full" type="button" data-action="harmony-check">${icon('check', 16)} Check chord</button>
        </section>
      </aside>
    </div>`;
  }

  function stop() {
    playbackIntent++;
    progressionTimers.forEach(clearTimeout);
    progressionTimers = [];
    app.sound.stopPreview();
    activeSlot = -1;
    document.querySelectorAll('.chord-slot.sounding').forEach((element) => element.classList.remove('sounding'));
  }

  async function playProgression() {
    stop();
    const progression = progressionFor(settings);
    const intent = playbackIntent;
    const gap = 0.85;
    const start = await app.sound.preview((context, bus, time) => {
      progression.forEach(({ root, quality, inversion }, index) => {
        chordNotes(60 + root, quality, inversion).forEach((note) => {
          tone(context, bus, time + index * gap, note, { duration: 0.73, level: 0.14, sustain: 0.4 });
        });
      });
    }, progression.length * gap, () => app.isLab('harmony') && intent === playbackIntent);
    if (start === undefined) return;
    const setSlot = (index) => {
      activeSlot = index;
      document.querySelectorAll('.chord-slot').forEach((element, slot) => element.classList.toggle('sounding', slot === index));
    };
    progressionTimers = Array.from({ length: progression.length + 1 }, (_, index) => setTimeout(() => {
      setSlot(index < progression.length ? index : -1);
    }, (start - app.sound.context.currentTime + 0.025 + index * gap) * 1000));
  }

  function key(midi) {
    animateKey(midi);
    return app.sound.oneShot((context, bus, time) => tone(context, bus, time, midi));
  }

  function action(name, value) {
    switch (name) {
      case 'piano': return key(Number(value));
      case 'harmony-play': return playChord(currentChord());
      case 'harmony-play-progression': return playProgression();
      case 'harmony-slot': {
        selectedSlot = Number(value);
        const { root, quality, inversion } = progressionFor(settings)[selectedSlot];
        const audio = playChord(chordNotes(60 + root, quality, inversion));
        app.refresh();
        return audio;
      }
      case 'harmony-insert': {
        stop();
        const next = progressionFor(settings).map(({ root, quality, inversion }) => [root, quality, inversion]);
        next[selectedSlot] = [settings.root, settings.quality, settings.inversion];
        settings.custom = next;
        settings.progression = 'custom';
        app.award('harmony-compose');
        break;
      }
      case 'harmony-wheel':
      case 'harmony-root':
        settings.root = Number(value);
        if (name === 'harmony-wheel') app.run(playChord(currentChord()));
        break;
      case 'harmony-quality':
        settings.quality = value;
        settings.inversion = Math.min(settings.inversion, CHORDS[value].length - 1);
        break;
      case 'harmony-inversion': settings.inversion = Number(value); break;
      case 'harmony-progression': stop(); settings.progression = value; break;
      case 'harmony-task': exercise = Number(value); break;
      case 'harmony-check': {
        const task = triadTasks[exercise];
        const success = task.root === settings.root && task.quality === settings.quality && task.inversion === settings.inversion;
        if (success) app.award(`harmony-${exercise}`);
        feedback = success ? app.isActivity('voicing') && exercise === 0 && !app.hasAward('harmony-2')
          ? 'C minor is correct. Open challenge 3 to practice inversion.'
          : 'Correct. Listen for how the intervals fit together.'
          : 'Check the root, quality, and bass position against the hint.';
        app.refresh();
        return;
      }
      default: return;
    }
    feedback = '';
    app.commit();
    app.refresh();
  }

  return {
    view, action, key, stop,
    enter: (activity) => {
      if (activity !== 'voicing') return;
      exercise = app.hasAward('harmony-0') ? 2 : 0;
      feedback = '';
    },
  };
}
