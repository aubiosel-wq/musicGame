import { drum, renderWav, tone } from './audio.js';
import { chordNotes, KEY_NAMES, melodySlot, METERS, progressionFor, progressionName, secondsPerBeat, stepDuration } from './music.js';
import { escapeHtml, hero, icon, panelHeading, selectControl } from './ui.js';

const BARS = 4;
export const STRIPS = [
  { name: 'Drums', color: '#dcfc70', icon: 'rhythm', level: 0.84, pan: 0 },
  { name: 'Bass', color: '#a9a0f5', icon: 'waveform', level: 0.69, pan: 0 },
  { name: 'Chords', color: '#82c8f8', icon: 'harmony', level: 0.55, pan: -12 },
  { name: 'Lead', color: '#f4ae80', icon: 'pitch', level: 0.52, pan: 20 },
];

const leadSteps = [0, 1, 2, 1];
const WAVES = { Warm: 'triangle', Soft: 'sine', Bright: 'sawtooth' };
const freshMix = () => STRIPS.map(({ level, pan }) => ({ level, pan, mute: false, solo: false }));
const levelText = (value) => value > 0 ? `${Math.round(20 * Math.log10(value))} dB` : '−∞ dB';
const panText = (value) => value === 0 ? 'Center' : `${Math.abs(value)} ${value < 0 ? 'L' : 'R'}`;

export const initStudio = () => ({
  name: 'Untitled Session', master: 0.8, timbre: 'Warm', mix: freshMix(),
  clips: [[true, true, true, true], [true, true, true, true], [true, true, true, true], [false, true, true, true]],
});

function applyMix(context, nodes, session, smooth = true) {
  const solo = session.mix.some((strip) => strip.solo);
  function set(parameter, value) {
    if (smooth) parameter.setTargetAtTime(value, context.currentTime, 0.022);
    else parameter.value = value;
  }
  set(nodes.master.gain, session.master);
  nodes.tracks.forEach((track, index) => {
    const strip = session.mix[index];
    set(track.gain.gain, strip.mute || (solo && !strip.solo) ? 0 : strip.level);
    set(track.pan.pan, strip.pan / 100);
  });
}

function mixer(context, bus, session, meter = false) {
  const master = context.createGain();
  const tracks = STRIPS.map(() => {
    const gain = context.createGain();
    const pan = context.createStereoPanner();
    gain.connect(pan).connect(master);
    return { gain, pan };
  });
  const analyser = meter ? context.createAnalyser() : null;
  if (analyser) {
    analyser.fftSize = 256;
    master.connect(analyser).connect(bus);
  } else master.connect(bus);
  const nodes = { master, tracks, analyser };
  applyMix(context, nodes, session, false);
  return nodes;
}

function scheduleStep(context, nodes, time, index, session, source) {
  const { rhythm, chords, melody, reference } = source;
  const meter = METERS[rhythm.meter];
  const length = meter.beats * meter.divisions;
  const bar = Math.floor(index / length) % BARS;
  const step = index % length;
  const enabled = (track) => session.clips[track][bar];
  const destination = (track) => nodes.tracks[track].gain;
  const { root: chordRoot, quality, inversion } = chords[bar];
  const chord = chordNotes(chordRoot + 60, quality, inversion);
  const beat = secondsPerBeat(rhythm.bpm);

  if (enabled(0)) rhythm.hits.forEach((hits, track) => {
    if (!rhythm.mutes[track] && hits.includes(step)) drum(context, destination(0), time, track, 0.78);
  });
  if (enabled(1) && step % meter.divisions === 0) {
    const bass = 36 + chordRoot + (step === 0 ? 0 : 7);
    tone(context, destination(1), time, bass, { wave: 'triangle', level: 0.26, duration: beat * 0.73, reference });
  }
  if (enabled(2) && step === 0) chord.forEach((note) => {
    tone(context, destination(2), time, note, {
      wave: WAVES[session.timbre], level: 0.105, attack: 0.035, duration: beat * meter.beats * 0.83, sustain: 0.64, reference,
    });
  });
  if (enabled(3)) {
    const slot = melodySlot(index % (BARS * length), meter);
    if (melody.length > 0 && slot >= 0) {
      const note = melody[slot % melody.length];
      if (note !== null) tone(context, destination(3), time, note, { wave: 'triangle', level: 0.24, duration: beat * 0.32, reference, sustain: 0.44 });
    } else if (!melody.length && (step === 0 || step % meter.divisions === meter.divisions - 1)) {
      const degree = leadSteps[Math.floor(step / meter.divisions) % leadSteps.length] % chord.length;
      tone(context, destination(3), time, chord[degree] + 12, { wave: 'sine', level: 0.23, duration: beat * 0.53, reference });
    }
  }
  return stepDuration(step, rhythm);
}

export function createStudio(app) {
  const settings = app.prefs.studio;
  const { rhythm, harmony, pitch } = app.prefs;
  let nodes = null;
  let endClock = null;
  let activeBar = -1;
  let frame;
  let intent = 0;
  let exporting = false;
  let lastExport = null;
  let stereoFeedback = '';
  let heardMix = false;
  const musicalSource = () => ({ rhythm, chords: progressionFor(harmony), melody: pitch.melody, reference: pitch.reference });

  function activity(track, bar) {
    if (track === 0) {
      const meter = METERS[rhythm.meter];
      const played = new Set(rhythm.hits.filter((_, index) => !rhythm.mutes[index]).flat());
      return Array.from({ length: meter.beats * meter.divisions }, (_, index) => played.has(index) ? (index % 2 ? 40 : 88) : 0);
    }
    if (track === 1) return [46, 0, 0, 0, 64, 0, 0, 0, 82, 0, 0, 0, 65, 0, 0, 0];
    if (track === 2) return [45, 54, 55, 57, 62, 67, 64, 62, 60, 62, 56, 53, 48, 43, 38, 30];
    if (pitch.melody.length) {
      const meter = METERS[rhythm.meter];
      const length = meter.beats * meter.divisions;
      return Array.from({ length }, (_, step) => {
        const slot = melodySlot(bar * length + step, meter);
        const note = pitch.melody[slot % pitch.melody.length];
        return slot < 0 || note === null ? 0 : 24 + (note - 60) * 2.7;
      });
    }
    return [52, 0, 0, 67, 0, 0, 0, 82, 0, 0, 0, 62 + bar * 7, 0, 0, 0, 43];
  }

  function arrangement() {
    const chords = progressionFor(harmony);
    return `<section class="panel studio-arrangement">
      ${panelHeading('layers', 'Arrangement', 'Click a clip to include or silence it in that bar.',
        `<button class="button primary" type="button" data-action="studio-play" aria-keyshortcuts="Space">${icon(nodes ? 'stop' : 'play', 17)} ${nodes ? 'Stop mix' : 'Play mix'}</button>`)}
      <div class="session-controls">
        <label><span class="sr-only">Session name</span><input type="text" data-action="studio-name" maxlength="56" value="${escapeHtml(settings.name)}" aria-label="Session name"></label>
        <span class="mono">${rhythm.bpm} BPM <b>·</b> ${rhythm.meter}</span>
        <span>${harmony.progression === 'custom' ? '' : KEY_NAMES[harmony.root] + ' · '}${progressionName(harmony)}</span>
      </div>
      <div class="arrangement-scroll">
        <div class="arrangement-grid">
          <span class="arrangement-label">TRACK</span>
          ${Array.from({ length: BARS }, (_, bar) => `<span class="bar-label ${activeBar === bar ? 'sounding' : ''}" data-bar="${bar}">BAR 0${bar + 1}</span>`).join('')}
          ${STRIPS.map((track, index) => `<span class="arrangement-track" style="--track:${track.color}">${icon(track.icon, 17)} ${track.name}</span>
            ${settings.clips[index].map((enabled, bar) => {
              const chord = chords[bar];
              const name = index === 2 ? `${KEY_NAMES[chord.root]} ${chord.quality}` : index === 3 && pitch.melody.length ? 'Your melody' : track.name;
              return `<button class="clip ${activeBar === bar ? 'sounding' : ''}" type="button" data-action="studio-clip" data-value="${index}:${bar}" data-bar="${bar}"
                aria-label="${track.name} in bar ${bar + 1}" aria-pressed="${enabled}" style="--track:${track.color}">
                <span>${enabled ? name : 'Silent'}</span>
                <div aria-hidden="true">${enabled ? activity(index, bar).map((height) => `<i style="--height:${height}%"></i>`).join('') : ''}</div>
              </button>`;
            }).join('')}`).join('')}
        </div>
      </div>
      <div class="panel-footer"><a class="text-button" href="#rhythm">${icon('rhythm', 16)} Edit rhythm</a><a class="text-button" href="#harmony">${icon('harmony', 16)} Edit harmony</a><a class="text-button" href="#pitch">${icon('pitch', 16)} Edit melody</a></div>
    </section>`;
  }

  function consoleView() {
    return `<section class="panel mixer-panel">
      ${panelHeading('studio', 'Mixer', 'Set levels, stereo position, and which tracks you hear.',
        `<button class="text-button" type="button" data-action="studio-reset">${icon('reset', 15)} Reset mixer</button>`)}
      <div class="mixer-strips">${STRIPS.map((track, index) => {
        const strip = settings.mix[index];
        return `<div class="mixer-strip" style="--track:${track.color}">
          <span class="strip-title">${icon(track.icon, 16)} ${track.name}</span>
          <label>LEVEL <output data-mix-value="level:${index}">${levelText(strip.level)}</output>
            <input type="range" min="0" max="1" step=".01" value="${strip.level}" data-action="studio-fader" data-value="level:${index}" aria-label="${track.name} level">
          </label>
          <label>PAN <output data-mix-value="pan:${index}">${panText(strip.pan)}</output>
            <input type="range" min="-100" max="100" step="1" value="${strip.pan}" data-action="studio-fader" data-value="pan:${index}" aria-label="${track.name} pan">
          </label>
          <div class="strip-buttons"><button class="button" type="button" data-action="studio-mute" data-value="${index}" aria-pressed="${strip.mute}" aria-label="Mute ${track.name}">M</button>
            <button class="button" type="button" data-action="studio-solo" data-value="${index}" aria-pressed="${strip.solo}" aria-label="Solo ${track.name}">S</button></div>
        </div>`;
      }).join('')}</div>
    </section>`;
  }

  function view() {
    return `${hero('studio')}<div class="lab-layout">
      <div class="lab-main">${arrangement()}${consoleView()}</div>
      <aside class="lab-aside">
        ${app.isActivity('mix') ? `<section class="panel experiment-panel">
          <div class="theory-label">${icon('flag', 15)} STEREO CHALLENGE</div>
          <h2>Pan the lead</h2><p>Compare how a centered lead and a panned lead sit against the same drum pattern.</p>
          ${stereoFeedback ? `<p class="experiment-status" aria-live="polite">${stereoFeedback}</p>` : ''}
          <button class="button primary full" type="button" data-action="studio-check">${icon('check', 16)} Check mix</button>
        </section>` : ''}
        <section class="panel experiment-panel master-panel">
          <div class="theory-label">${icon('waveform', 15)} MASTER OUTPUT</div>
          <h2>Mix Bus</h2><p>Watch the peak level while the loop plays.</p>
          <div class="output-meter" id="output-meter" aria-hidden="true"><i></i></div>
          <div class="meter-ticks"><span>−∞</span><span>−12</span><span>−6</span><span>0 dB</span></div>
          <label class="lab-slider"><span>Master <output data-mix-value="master">${levelText(settings.master)}</output></span>
            <input type="range" min="0" max="1" step=".01" value="${settings.master}" data-action="studio-fader" data-value="master" aria-label="Master level">
          </label>
          <div class="control-row"><span>Chord timbre</span>${selectControl('studio-timbre', 'Chord timbre', Object.keys(WAVES).map((wave) => [wave, wave]), settings.timbre)}</div>
        </section>
        <section class="panel experiment-panel">
          <div class="theory-label">${icon('save', 15)} SESSION</div>
          <h2>Save your mix</h2><p>Your settings save in this browser. Export the four-bar arrangement as a stereo WAV.</p>
          <button class="button primary full" type="button" data-action="studio-export" ${exporting ? 'disabled' : ''}>
            ${icon('download', 17)} ${exporting ? 'Rendering mix…' : 'Export WAV'}
          </button>
          ${lastExport ? `<p class="export-status" role="status">${lastExport.duration.toFixed(2)} s · Stereo · 44.1 kHz</p>
            <a class="source-link" href="${lastExport.url}" download="${escapeHtml(lastExport.filename)}">Download last render ${icon('download', 13)}</a>` : ''}
        </section>
      </aside>
    </div>`;
  }

  function drawBar(index) {
    activeBar = index;
    document.querySelectorAll('[data-bar]').forEach((element) => {
      element.classList.toggle('sounding', Number(element.dataset.bar) === activeBar);
    });
  }

  function stop() {
    intent++;
    if (endClock) endClock();
    endClock = null;
    nodes = null;
    cancelAnimationFrame(frame);
    drawBar(-1);
  }

  async function play() {
    if (nodes) {
      stop();
      app.refresh();
      return;
    }
    const version = ++intent;
    const context = await app.sound.ready();
    if (!app.isLab('studio') || version !== intent) return;
    const meter = METERS[rhythm.meter];
    const steps = meter.beats * meter.divisions;
    const source = musicalSource();
    endClock = app.sound.clock(context, (audio, bus, time, index) => {
      if (!nodes) nodes = mixer(audio, bus, settings, true);
      return scheduleStep(audio, nodes, time, index, settings, source);
    }, (index) => {
      heardMix = true;
      drawBar(Math.floor(index / steps) % BARS);
    });
    const buffer = new Float32Array(nodes.analyser.fftSize);
    let peak = 0;
    const paint = () => {
      nodes.analyser.getFloatTimeDomainData(buffer);
      peak = Math.max(peak * 0.91, buffer.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0));
      const db = peak > 0 ? 20 * Math.log10(peak) : -60;
      const amount = Math.max(0, Math.min(1, (db + 60) / 60));
      document.querySelector('#output-meter')?.style.setProperty('--peak', (amount * 100).toFixed(1) + '%');
      frame = requestAnimationFrame(paint);
    };
    app.refresh();
    paint();
  }

  async function exportAudio() {
    if (exporting) return;
    exporting = true;
    app.refresh();
    try {
      const session = structuredClone(settings);
      const source = structuredClone(musicalSource());
      const beat = source.rhythm;
      const { beats, divisions } = METERS[beat.meter];
      const count = BARS * beats * divisions;
      const duration = BARS * beats * secondsPerBeat(beat.bpm) + 0.8;
      const result = await renderWav(duration, session.name, (context, bus) => {
        const mix = mixer(context, bus, session);
        let current = 0.025;
        for (let index = 0; index < count; index++) current += scheduleStep(context, mix, current, index, session, source);
      });
      if (lastExport) URL.revokeObjectURL(lastExport.url);
      lastExport = result;
      app.award('studio-export');
    } finally {
      exporting = false;
      if (app.isLab('studio')) app.refresh();
    }
  }

  function checkMix() {
    const [drums, , , lead] = settings.mix;
    const solo = settings.mix.some((track) => track.solo);
    const meter = METERS[rhythm.meter];
    const drumHits = rhythm.hits.some((row, index) => !rhythm.mutes[index] && row.some((step) => step < meter.beats * meter.divisions));
    const leadNotes = !pitch.melody.length || pitch.melody.some((note) => note !== null);
    const bothAudible = settings.master > 0 && [drums, lead].every((track) => !track.mute && track.level > 0 && (!solo || track.solo));
    const shared = settings.clips[0].some((enabled, bar) => enabled && settings.clips[3][bar]);
    if (!shared || !bothAudible || !drumHits || !leadNotes) stereoFeedback = 'Make sure Drums and Lead have notes and are both audible in at least one bar.';
    else if (Math.abs(lead.pan) < 30) stereoFeedback = 'Move the Lead pan at least 30 points left or right.';
    else if (!heardMix) stereoFeedback = 'Play the mix to hear where the lead sits.';
    else {
      stereoFeedback = 'Stereo challenge complete. You can move on to Advanced Writing.';
      app.award('studio-balance');
    }
    app.refresh();
  }

  function action(name, value, element, event) {
    switch (name) {
      case 'studio-play': return play();
      case 'studio-export': return exportAudio();
      case 'studio-check': return checkMix();
      case 'studio-name':
        settings.name = value.trim() || 'Untitled Session';
        element.value = settings.name;
        return app.commit();
      case 'studio-reset': settings.mix = freshMix(); settings.master = 0.8; break;
      case 'studio-timbre': settings.timbre = value; break;
      case 'studio-clip': {
        const [track, bar] = value.split(':').map(Number);
        settings.clips[track][bar] = !settings.clips[track][bar];
        break;
      }
      case 'studio-mute': settings.mix[value].mute = !settings.mix[value].mute; break;
      case 'studio-solo': settings.mix[value].solo = !settings.mix[value].solo; break;
      case 'studio-fader': {
        const key = element.dataset.value;
        const [parameter, index] = key.split(':');
        const numeric = Number(value);
        if (key === 'master') settings.master = numeric;
        else settings.mix[index][parameter] = numeric;
        document.querySelector(`[data-mix-value="${key}"]`).textContent = parameter === 'pan' ? panText(numeric) : levelText(numeric);
        if (nodes) applyMix(app.sound.context, nodes, settings);
        if (event.type === 'change') app.commit();
        return;
      }
      default: return;
    }
    if (nodes) applyMix(app.sound.context, nodes, settings);
    app.commit();
    app.refresh();
  }

  return {
    view, action, stop, space: play,
    enter: (activity) => { if (activity === 'mix') { heardMix = false; stereoFeedback = ''; } },
  };
}
