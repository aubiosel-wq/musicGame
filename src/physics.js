import { clamp, harmonics, waveSample } from './music.js';
import { hero, icon, panelHeading, segments } from './ui.js';

const MODES = ['Waveform', 'Beating', 'Standing wave'];
const WAVES = [['sine', 'Sine'], ['triangle', 'Triangle'], ['square', 'Square'], ['sawtooth', 'Sawtooth']];
const TASKS = [
  { title: 'Double the pitch', hint: 'Set the waveform fundamental one octave above 220 Hz.', check: (s) => s.mode === 'Waveform' && s.hz === 440 },
  { title: 'Hear five beats', hint: 'Make two sine tones beat five times a second.', check: (s) => s.mode === 'Beating' && s.detune === 5 },
  { title: 'Find the third mode', hint: 'Give a fixed string three vibrating sections between its nodes.', check: (s) => s.mode === 'Standing wave' && s.harmonic === 3 },
];

function slider(key, name, value, min, max, step, display) {
  const attributes = `data-action="physics-range" data-value="${key}" min="${min}" max="${max}" step="${step}" value="${value}"`;
  return `<div class="lab-slider">
    <span>${name} ${key === 'hz' ? `<span class="frequency-field"><input type="number" ${attributes} data-live aria-label="Frequency in hertz"> Hz</span>`
      : `<output data-physics-value="${key}">${display}</output>`}</span>
    <input type="range" ${attributes} aria-label="${name}">
  </div>`;
}

export function createPhysics(app) {
  const settings = app.prefs.physics;
  let playing = false;
  let frame;
  let lastFrame = 0;
  let intent = 0;
  let task = 0;
  let feedback = '';

  function plotPath(phase = 0, lower = false) {
    const parts = [];
    for (let index = 0; index <= 480; index++) {
      const x = index / 480;
      let sample;
      if (settings.mode === 'Beating') {
        sample = Math.abs(Math.cos(Math.PI * settings.detune * x + phase));
        if (lower) sample = -sample;
      } else if (settings.mode === 'Standing wave') {
        sample = Math.sin(settings.harmonic * Math.PI * x) * Math.cos(phase);
      } else {
        sample = waveSample(settings.wave, x * settings.hz * 0.012 + phase);
      }
      parts.push(`${index === 0 ? 'M' : 'L'}${(x * 700).toFixed(2)} ${(100 - sample * 88 * settings.amplitude).toFixed(2)}`);
    }
    return parts.join('');
  }

  function plot() {
    return `<div class="scope">
      <div class="scope-label"><i></i><span>${settings.mode === 'Beating' ? 'AMPLITUDE ENVELOPE' : settings.mode === 'Standing wave' ? 'FIXED-STRING MODEL' : 'OSCILLOSCOPE MODEL'}</span><b id="scope-hz">${scopeFrequency()}</b></div>
      <svg viewBox="0 0 700 200" preserveAspectRatio="none" role="img" aria-label="${settings.mode} diagram">
        <path class="scope-baseline" d="M0 100H700"/>
        <path class="scope-wave" id="scope-wave" d="${plotPath()}"/>
        ${settings.mode === 'Beating' ? `<path class="scope-wave second-wave" id="second-wave" d="${plotPath(0, true)}"/>` : ''}
        ${settings.mode === 'Standing wave' ? `<g class="scope-nodes" id="scope-nodes">${nodeDots()}</g>` : ''}
      </svg>
      <div class="scope-axis">${(settings.mode === 'Standing wave' ? ['0', 'L / 4', 'L / 2', '3L / 4', 'L'] : settings.mode === 'Beating' ? ['0 s', '0.25 s', '0.50 s', '0.75 s', '1 s'] : ['0 ms', '3 ms', '6 ms', '9 ms', '12 ms']).map((tick) => '<span>' + tick + '</span>').join('')}</div>
    </div>`;
  }

  function nodeDots() {
    return Array.from({ length: settings.harmonic + 1 }, (_, index) => `<circle cx="${index / settings.harmonic * 700}" cy="100" r="4"/>`).join('');
  }

  function scopeFrequency() {
    if (settings.mode === 'Beating') return `${settings.hz} Hz + ${settings.hz + settings.detune} Hz`;
    if (settings.mode === 'Standing wave') return `${settings.harmonic * settings.hz} Hz`;
    return `${settings.hz} Hz`;
  }

  function columns() {
    const values = settings.mode === 'Beating' ? [1, 1] : settings.mode === 'Standing wave'
      ? Array.from({ length: 8 }, (_, index) => Number(index + 1 === settings.harmonic))
      : harmonics(settings.wave, 8);
    return values.map((amount, index) => {
      const hz = settings.mode === 'Beating' ? settings.hz + settings.detune * index : settings.hz * (index + 1);
      return `<div class="spectrum-column" title="${hz} Hz · ${Math.round(amount * 100)}%" aria-label="${hz} hertz at ${Math.round(amount * 100)} percent">
        <div class="spectrum-well"><i style="--height:${amount * 100}%"></i></div>
        <b>${settings.mode === 'Beating' ? hz + ' Hz' : 'H' + (index + 1)}</b>
      </div>`;
    }).join('');
  }

  function spectrum() {
    const description = settings.mode === 'Beating' ? 'Two nearby frequencies produce a rise and fall in loudness.'
      : 'H1 is the fundamental. The bars show the relative strength of its whole-number multiples.';
    return `<section class="panel">
      ${panelHeading('waveform', 'Frequency Spectrum', description)}
      <div class="spectrum-bars" id="spectrum-bars">${columns()}</div>
    </section>`;
  }

  function note() {
    if (settings.mode === 'Beating') {
      return ['Interference', 'Nearby frequencies drift in and out of phase. In phase, the waves add. Out of phase, they partially cancel.', `Δf = ${settings.detune} Hz`, 'The envelope shows one second of beating.'];
    }
    if (settings.mode === 'Standing wave') {
      return ['Nodes & resonance', 'Both ends of the string are fixed. Dots mark the nodes, which stay still as the sections between them vibrate.', `fₙ = n × f₁ = ${settings.hz * settings.harmonic} Hz`, 'The string moves in slow motion for visibility.'];
    }
    return ['Frequency & pitch', 'Frequency is how many cycles a wave completes per second. Doubling it raises the pitch one octave. Amplitude changes the size of the wave.', `T = 1/f ≈ ${(1000 / settings.hz).toFixed(2)} ms`, 'T is the duration of one cycle.'];
  }

  function view() {
    const challenge = TASKS[task];
    const [title, description, equation, caption] = note();
    const standing = settings.mode === 'Standing wave';
    const beating = settings.mode === 'Beating';
    return `${hero('physics')}<div class="lab-layout">
      <div class="lab-main">
        <section class="panel">
          ${panelHeading('physics', 'Signal Generator', 'Tune the signal and watch its shape change.',
            `<button class="button primary" type="button" data-action="physics-play">${icon(playing ? 'stop' : 'play', 17)} ${playing ? 'Stop tone' : 'Play tone'}</button>`)}
          <div class="lab-controls physics-modes">
            ${segments('physics-mode', MODES.map((mode) => [mode, mode]), settings.mode, 'Signal experiment')}
            ${settings.mode === 'Waveform' ? segments('physics-wave', WAVES, settings.wave, 'Wave shape') : ''}
          </div>
          ${plot()}
          <div class="slider-grid">
            ${slider('hz', beating ? 'First frequency' : 'Fundamental', settings.hz, 55, 880, 1, settings.hz + ' Hz')}
            ${slider('amplitude', 'Amplitude', settings.amplitude, 0.05, 1, 0.01, Math.round(settings.amplitude * 100) + '%')}
            ${standing ? slider('harmonic', 'Harmonic', settings.harmonic, 1, 6, 1, 'n = ' + settings.harmonic) : ''}
            ${beating ? slider('detune', 'Frequency difference', settings.detune, 1, 15, 1, settings.detune + ' Hz') : ''}
          </div>
        </section>
        ${spectrum()}
      </div>
      <aside class="lab-aside">
        <section class="panel experiment-panel"><div class="theory-label">${icon('layers', 15)} THEORY IN MOTION</div>
          <h2>${title}</h2><p>${description}</p><div class="equation" id="physics-equation">${equation}</div><p>${caption}</p>
          ${standing ? '<a class="source-link" href="https://phys.libretexts.org/Bookshelves/University_Physics/University_Physics_(OpenStax)/Book%3A_University_Physics_I_-_Mechanics_Sound_Oscillations_and_Waves_(OpenStax)/16%3A_Waves/16.07%3A_Standing_Waves_and_Resonance" target="_blank" rel="noreferrer">OpenStax · Standing waves</a>' : ''}
        </section>
        <section class="panel experiment-panel">
          <div class="theory-label">${icon('flag', 15)} SIGNAL CHALLENGE</div><h2>${challenge.title}</h2><p>${challenge.hint}</p>
          ${segments('physics-task', TASKS.map((_, index) => [String(index), index + 1]), String(task), 'Choose signal challenge')}
          <div class="experiment-status" aria-live="polite">${feedback || '40 XP per experiment'}</div>
          <button class="button primary full" type="button" data-action="physics-check">${icon('check', 16)} Check signal</button>
        </section>
      </aside>
    </div>`;
  }

  function draw(phase = 0) {
    document.querySelector('#scope-wave')?.setAttribute('d', plotPath(phase));
    if (settings.mode === 'Beating') document.querySelector('#second-wave')?.setAttribute('d', plotPath(phase, true));
  }

  function animate(time) {
    frame = requestAnimationFrame(animate);
    if (time - lastFrame < 30) return;
    lastFrame = time;
    const phase = settings.mode === 'Waveform' ? -time / 1800 : -time / 510;
    draw(phase);
  }

  function stop() {
    intent++;
    playing = false;
    cancelAnimationFrame(frame);
    app.sound.stopOscillator();
  }

  async function play() {
    if (playing) {
      stop();
      app.refresh();
      return;
    }
    const version = ++intent;
    const started = await app.sound.startOscillator(settings, () => app.isLab('physics') && version === intent);
    if (!started) return;
    playing = true;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) frame = requestAnimationFrame(animate);
    app.refresh();
  }

  function action(name, value, element, event) {
    switch (name) {
      case 'physics-play': return play();
      case 'physics-mode': settings.mode = value; break;
      case 'physics-wave': settings.wave = value; break;
      case 'physics-range': {
        const key = element.dataset.value;
        const numeric = Number(value);
        const min = Number(element.min);
        const max = Number(element.max);
        if (event.type === 'input' && element.type === 'number' && (numeric < min || numeric > max || !Number.isInteger(numeric))) return;
        settings[key] = value === '' ? settings[key] : clamp(numeric, min, max);
        if (key === 'hz') settings[key] = Math.round(settings[key]);
        const readout = document.querySelector(`[data-physics-value="${key}"]`);
        if (readout) readout.textContent = key === 'amplitude' ? Math.round(settings[key] * 100) + '%' : key === 'harmonic' ? 'n = ' + settings[key] : settings[key] + ' Hz';
        document.querySelectorAll(`[data-action="physics-range"][data-value="${key}"]`).forEach((input) => {
          if (input !== element || event.type === 'change') input.value = settings[key];
        });
        document.querySelector('#scope-hz').textContent = scopeFrequency();
        document.querySelector('#spectrum-bars').innerHTML = columns();
        document.querySelector('#physics-equation').textContent = note()[2];
        const nodes = document.querySelector('#scope-nodes');
        if (nodes) nodes.innerHTML = nodeDots();
        draw();
        app.sound.updateOscillator(settings);
        if (event.type === 'change') app.commit();
        return;
      }
      case 'physics-task': task = Number(value); feedback = ''; break;
      case 'physics-check': {
        const success = TASKS[task].check(settings);
        feedback = success ? 'Correct. Play the tone to hear your result.' : 'Adjust the signal to match the target, then check again.';
        if (success) app.award(`physics-${task}`);
        break;
      }
      default: return;
    }
    app.sound.updateOscillator(settings);
    app.commit();
    app.refresh();
  }

  return {
    view, action, stop, space: play,
    enter: (activity) => {
      if (activity !== 'octave') return;
      settings.mode = 'Waveform';
      task = 0;
      feedback = '';
    },
  };
}
