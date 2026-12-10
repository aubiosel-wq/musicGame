import { audioTime, click, drum, tone } from './audio.js';
import {
  challengeOffsets, clamp, LESSONS, METERS, nearestTap, PRESETS, rhythmFromPreset,
  secondsPerBeat, stepDuration, TRACKS,
} from './music.js';
import { hero, icon, iconButton, panelHeading, segments, selectControl } from './ui.js';

const lessonKey = (lesson, task) => `rhythm-${lesson}-${task}`;
const C = 100;
function point(index, count, radius) {
  const angle = index / count * Math.PI * 2 - Math.PI / 2;
  return [C + radius * Math.cos(angle), C + radius * Math.sin(angle)];
}

export function createRhythm(app) {
  const rhythm = app.prefs.rhythm;
  let stopClock = null;
  let playMode = null;
  let intent = 0;
  let playhead = -1;
  let challenge = null;

  function objective(task) {
    app.award(lessonKey(rhythm.lesson, task));
  }

  function transport() {
    const playing = playMode === 'loop';
    const simple = METERS[rhythm.meter].divisions % 2 === 0;
    return `<div class="transport">
      <div class="transport-play">
        <button type="button" class="button primary play-button" data-action="rhythm-play" aria-keyshortcuts="Space">
          ${icon(playing ? 'stop' : 'play', 18)} ${playing ? 'Stop' : 'Play'}
        </button>
        ${iconButton('rhythm-stop', 'stop', 'Stop and rewind')}
      </div>
      <span class="transport-separator"></span>
      <div class="tempo-control" aria-label="Tempo controls">
        ${iconButton('tempo-nudge', 'minus', 'Decrease tempo', '', 'data-value="-1"')}
        <label><input type="number" data-action="rhythm-tempo" min="40" max="240" step="1" value="${rhythm.bpm}" aria-label="Tempo in beats per minute"><span>BPM</span></label>
        ${iconButton('tempo-nudge', 'plus', 'Increase tempo', '', 'data-value="1"')}
      </div>
      ${selectControl('rhythm-meter', 'Time signature', Object.keys(METERS).map((meter) => [meter, meter]), rhythm.meter, 'meter-select')}
      ${iconButton('rhythm-metronome', 'metro', 'Metronome', 'metronome-button', `aria-pressed="${rhythm.metronome}"`)}
      <label class="swing-control" title="${simple ? 'Delay the second step of each pair' : 'Swing is available in simple meter'}">
        <span>Swing</span>
        <input data-action="rhythm-swing" type="range" min="50" max="74" value="${rhythm.swing}" aria-label="Swing percent" ${simple ? '' : 'disabled'}>
        <output id="swing-value">${simple ? rhythm.swing + '%' : '—'}</output>
      </label>
    </div>`;
  }

  function matrix() {
    const { beats, divisions } = METERS[rhythm.meter];
    const columns = beats * divisions;
    return `<div class="sequence-scroll" tabindex="0" aria-label="Drum sequencer grid">
      <div class="sequence" style="--beats:${beats};--division:${divisions};--columns:${columns}">
        <div class="beat-labels"><span class="sequence-track-label">TRACK</span>
          ${Array.from({ length: beats }, (_, beat) => `<span class="beat-label" data-beat="${beat}"><b>${String(beat + 1).padStart(2, '0')}</b><i></i></span>`).join('')}
        </div>
        ${TRACKS.map((track, row) => `<div class="track-row ${rhythm.mutes[row] ? 'track-muted' : ''}" style="--track:${track.color}">
          <button type="button" class="track-name" data-action="rhythm-audition" data-value="${row}" aria-label="Preview ${track.name}" title="Preview ${track.name}">
            <span>${icon(track.icon, 17)}</span>${track.name}
          </button>
          ${iconButton('rhythm-mute', rhythm.mutes[row] ? 'muted' : 'volume', `Mute ${track.name}`, 'track-speaker', `data-value="${row}" aria-pressed="${rhythm.mutes[row]}"`)}
          ${Array.from({ length: columns }, (_, step) => {
            const active = rhythm.hits[row].includes(step);
            return `<button type="button" class="step ${step % divisions === 0 ? 'downbeat' : ''}"
              data-action="rhythm-step" data-value="${row}:${step}" data-step="${step}"
              aria-label="${track.name}, step ${step + 1}" aria-pressed="${active}"><span></span></button>`;
          }).join('')}
        </div>`).join('')}
      </div>
    </div>`;
  }

  function sequencer() {
    const choices = Object.entries(PRESETS).map(([id, preset]) => [id, preset.name]);
    if (rhythm.preset === 'custom') choices.unshift(['custom', 'Custom Pattern']);
    return `<section class="panel sequencer-panel">
      ${panelHeading('grid', 'Step Sequencer', 'Program a groove one step at a time.',
        selectControl('rhythm-preset', 'Drum pattern', choices, rhythm.preset, 'preset-select'))}
      ${transport()}
      ${matrix()}
      <div class="panel-footer sequence-footer">
        <span>${icon('info', 15)} Click any step to toggle a hit.</span>
        <button type="button" class="text-button" data-action="rhythm-clear">${icon('reset', 14)} Clear grid</button>
      </div>
    </section>`;
  }

  function lessonCard() {
    const lesson = LESSONS[rhythm.lesson];
    const completed = lesson.labels.map((_, task) => app.hasAward(lessonKey(rhythm.lesson, task)));
    return `<section class="panel lesson-panel">
      <div class="lesson-head">
        <span class="lesson-icon">${icon('book', 19)}</span>
        ${selectControl('rhythm-lesson', 'Choose rhythm lesson', LESSONS.map((entry, index) => [index, `Lesson ${index + 1} of ${LESSONS.length}`]), rhythm.lesson, 'lesson-select')}
      </div>
      <div class="lesson-progress" aria-label="Rhythm lesson selection">
        ${LESSONS.map((entry, index) => `<button type="button" class="${index === rhythm.lesson ? 'current' : ''} ${app.hasAward(lessonKey(index, 2)) ? 'passed' : ''}" data-action="rhythm-lesson-button" data-value="${index}" aria-label="Lesson ${index + 1}, ${entry.title}" ${index === rhythm.lesson ? 'aria-current="step"' : ''}></button>`).join('')}
      </div>
      <h2>${lesson.title}</h2>
      <p class="lesson-description">${lesson.description}</p>
      <ul class="objectives">
        ${lesson.labels.map((label, index) => `<li class="${completed[index] ? 'done' : ''}">
          <span class="objective-dot">${completed[index] ? icon('check', 12) : ''}</span>${label}</li>`).join('')}
      </ul>
      <button type="button" class="button primary challenge-button" data-action="rhythm-challenge">
        ${icon('flag', 16)} <span>${completed[2] ? 'Replay Challenge' : 'Start Challenge'}</span> ${icon('arrow', 17)}
      </button>
      <div class="lesson-reward">${icon('zap', 13)} ${completed[2] ? 'Challenge completed' : 'Earn 80 XP for completing the challenge'}</div>
    </section>`;
  }

  function beatGrid() {
    const { beats, divisions } = METERS[rhythm.meter];
    return `<div class="visual-beats" style="--beats:${beats};--division:${divisions}">
      ${Array.from({ length: beats }, (_, beat) => `<div class="visual-beat" data-beat="${beat}">
        <span><strong>${String(beat + 1).padStart(2, '0')}</strong> Beat</span>
        <div class="visual-subdivisions">${Array.from({ length: divisions }, (_, part) => {
          const step = beat * divisions + part;
          const active = rhythm.hits[0].includes(step);
          return `<i class="${active ? 'has-hit' : ''}" data-step="${step}" title="Step ${step + 1}${active ? ', kick hit' : ''}"></i>`;
        }).join('')}</div>
      </div>`).join('')}
    </div>`;
  }

  function beatCircle() {
    const { beats, divisions } = METERS[rhythm.meter];
    const poly = rhythm.lesson === 3;
    const steps = poly ? 6 : beats * divisions;
    const rings = poly ? [{ radius: 80, intervals: 2, color: 'var(--accent)' }, { radius: 56, intervals: 3, color: '#bca5fc' }]
      : [{ radius: 80, intervals: beats, color: 'var(--accent)' }];
    const dots = rings.map(({ radius, intervals, color }) => {
      const polygon = Array.from({ length: intervals }, (_, index) => point(index, intervals, radius).join(',')).join(' ');
      return `<circle cx="100" cy="100" r="${radius}" class="beat-ring"/>
        <polygon points="${polygon}" fill="none" stroke="${color}" opacity=".36"/>
        ${Array.from({ length: steps }, (_, step) => {
          const [x, y] = point(step, steps, radius);
          const marked = step % (steps / intervals) === 0;
          return `<circle cx="${x}" cy="${y}" r="${marked ? 5.5 : 3}" fill="${marked ? color : '#52545e'}" data-step="${step}" class="orbit-point"/>`;
        }).join('')}`;
    }).join('');
    return `<div class="visual-orbit" data-poly="${poly}">
      <svg viewBox="0 0 200 200" role="img" aria-label="${poly ? 'Two and three evenly spaced points on concentric circles' : `${beats} beats around a circle`}">
        ${dots}
        <text x="100" y="105" text-anchor="middle">${poly ? '3:2' : rhythm.meter}</text>
      </svg>
      <div>
        <p>${poly ? 'The two layers share one full cycle. Watch their hits meet at the top of the circle.' : 'Each full rotation is one bar. The accented points mark the beats, and the smaller points divide them evenly.'}</p>
        ${poly ? `<button class="button" type="button" data-action="rhythm-poly">${icon(playMode === 'poly' ? 'stop' : 'play', 16)} ${playMode === 'poly' ? 'Stop overlay' : 'Play 3:2 overlay'}</button>` : ''}
      </div>
    </div>`;
  }

  function visualizer() {
    const mode = rhythm.visual;
    return `<section class="panel visualizer-panel">
      ${panelHeading('waveform', 'Beat Visualizer', 'See how each bar is divided.',
        segments('rhythm-visual', [['grid', 'Grid'], ['circle', 'Circle']], mode, 'Beat visualization'))}
      ${mode === 'grid' ? beatGrid() : beatCircle()}
      <div class="visual-meta">
        <span><i></i> ${rhythm.lesson === 3 && mode === 'circle' ? 'Two pulses' : mode === 'circle' ? 'Beat' : 'Kick hit'}</span>
        <span>${rhythm.lesson === 3 && mode === 'circle' ? '<i class="three-pulses"></i> Three pulses' : `${secondsPerBeat(rhythm.bpm).toFixed(2)} s / beat`}</span>
      </div>
    </section>`;
  }

  function theoryCard() {
    const lesson = LESSONS[rhythm.lesson];
    const { beats, divisions, pulse } = METERS[rhythm.meter];
    const equation = rhythm.lesson === 3 ? '3 hits : 2 hits' : rhythm.lesson === 2 ? `${rhythm.swing}% : ${100 - rhythm.swing}%` : `${beats} beats × ${divisions} steps`;
    return `<section class="panel theory-panel">
      <div class="theory-label">${icon('layers', 15)} THEORY IN MOTION</div>
      <h2>${lesson.note}</h2>
      <p>${lesson.theory}</p>
      <div class="equation">${equation}</div>
      <div class="subtle-text">${rhythm.lesson === 3 ? 'One shared cycle' : rhythm.lesson === 2 ? 'First step : second step' : `${beats * divisions} steps per bar · ${pulse} pulse`}</div>
    </section>`;
  }

  function view() {
    return `${hero('rhythm')}
      <div class="lab-layout rhythm-layout">
        <div class="lab-main">${sequencer()}${visualizer()}</div>
        <aside class="lab-aside">${lessonCard()}${theoryCard()}</aside>
      </div>`;
  }

  function drawStep(index) {
    playhead = index;
    const view = document.querySelector('#main-view');
    view.querySelectorAll('.is-playing-step').forEach((node) => node.classList.remove('is-playing-step'));
    if (index < 0) return;
    view.querySelectorAll(`[data-step="${index}"]`).forEach((node) => {
      const overlay = node.closest('[data-poly="true"]');
      if ((playMode === 'poly') === Boolean(overlay)) node.classList.add('is-playing-step');
    });
    if (playMode === 'loop') {
      const beat = Math.floor(index / METERS[rhythm.meter].divisions);
      view.querySelectorAll(`[data-beat="${beat}"]`).forEach((node) => node.classList.add('is-playing-step'));
    }
  }

  function stop() {
    intent++;
    if (stopClock) stopClock();
    stopClock = null;
    playMode = null;
    drawStep(-1);
  }

  async function play(mode) {
    const wasPlaying = mode === playMode;
    stop();
    if (wasPlaying) {
      app.refresh();
      return;
    }
    const request = intent;
    const context = await app.sound.ready();
    if (request !== intent || !app.isLab('rhythm')) return;
    app.sound.stopPreview();
    playMode = mode;
    if (mode === 'loop') {
      const meter = METERS[rhythm.meter];
      const steps = meter.beats * meter.divisions;
      stopClock = app.sound.clock(context, (audio, bus, at, index) => {
        const step = index % steps;
        rhythm.hits.forEach((row, track) => {
          if (!rhythm.mutes[track] && row.includes(step)) drum(audio, bus, at, track, step % meter.divisions ? 0.83 : 1);
        });
        if (rhythm.metronome && step % meter.divisions === 0) click(audio, bus, at, step === 0);
        return stepDuration(step, rhythm);
      }, (index) => drawStep(index % steps));
      objective(0);
    } else {
      stopClock = app.sound.clock(context, (audio, bus, at, index) => {
        if (index % 3 === 0) drum(audio, bus, at, 0, 0.75);
        if (index % 2 === 0) tone(audio, bus, at, 84, { wave: 'sine', level: 0.28, duration: 0.13 });
        return secondsPerBeat(rhythm.bpm) / 3;
      }, (index) => drawStep(index % 6));
      objective(1);
    }
    app.refresh();
  }

  const challengeBody = () => {
    const lesson = LESSONS[rhythm.lesson];
    if (challenge.result) {
      const { score, count, passed } = challenge.result;
      return `<div class="result-card">
        <span class="result-medal">${icon(passed ? 'trophy' : 'timer', 27)}</span>
        <strong>${score}%</strong><span>Timing score · ${count} / 8 hits</span>
      </div>
      <p>${passed ? 'You matched the rhythm. Play it again to tighten your timing.' : 'Listen through the count-in and tap with the guide. Aim for at least six hits and a score of 65%.'}</p>
      <div class="dialog-actions">
        <button class="button" type="button" data-action="challenge-begin">${icon('reset', 16)} Try again</button>
        ${passed && rhythm.lesson < LESSONS.length - 1
          ? `<button class="button primary" type="button" data-action="challenge-next">Next lesson ${icon('arrow', 16)}</button>`
          : '<button class="button primary" type="button" data-action="close-dialog">Back to lab</button>'}
      </div>`;
    }
    return `<p>Listen to the reference beat, then tap along with the higher clicks. The round starts after a four-beat count-in.</p>
      <div class="timing-card">
        <div class="timing-top"><span>${lesson.bpm} BPM</span><span id="timing-state">Ready when you are</span></div>
        <div class="timing-lane" aria-hidden="true">${Array.from({ length: 8 }, (_, index) => `<i data-target="${index}"></i>`).join('')}</div>
        <div class="timing-feedback" id="timing-feedback" aria-live="polite">Press <kbd>Space</kbd> or use the tap pad</div>
      </div>
      <div class="dialog-actions">
        ${challenge.running
          ? `<button class="button primary tap-pad" type="button" data-action="challenge-tap">${icon('zap', 17)} Tap beat</button>`
          : `<button class="button primary" type="button" data-action="challenge-begin">${icon('play', 17)} Begin round</button>`}
      </div>`;
  };

  function openChallenge() {
    stop();
    app.refresh();
    challenge = { running: false, result: null, frame: 0 };
    app.dialog(LESSONS[rhythm.lesson].challenge, challengeBody(), {
      label: 'Timing challenge',
      onClose: () => {
        if (challenge) cancelAnimationFrame(challenge.frame);
        challenge = null;
        app.sound.stopPreview();
        if (app.isLab('rhythm')) app.refresh();
      },
    });
  }

  async function beginChallenge() {
    const round = challenge;
    if (!round || round.running) return;
    round.running = true;
    round.result = null;
    round.hits = Array(8).fill(null);
    round.extras = 0;
    app.updateDialog(challengeBody());
    const lesson = LESSONS[rhythm.lesson];
    const offsets = challengeOffsets(lesson);
    const beat = secondsPerBeat(lesson.bpm);
    const countIn = 4 * beat;
    const duration = offsets.at(-1) + countIn + beat;
    const intro = await app.sound.preview((context, bus, start) => {
      for (let index = 0; index < 4; index++) click(context, bus, start + index * beat, false);
      if (lesson.cycle === 2) {
        for (let offset = 0; offset <= offsets.at(-1); offset += beat) drum(context, bus, start + countIn + offset, 0, 0.47);
      }
      offsets.forEach((offset, index) => click(context, bus, start + countIn + offset, true, index % 2 ? 0.2 : 0.28));
    }, duration, () => challenge === round);
    if (challenge !== round) return;
    const start = intro + countIn;
    round.targets = offsets.map((offset) => start + offset);
    const context = app.sound.context;
    const head = document.querySelector('#timing-state');
    const targetDots = [...document.querySelectorAll('[data-target]')];
    const render = () => {
      const now = audioTime(context);
      if (now > round.targets.at(-1) + lesson.limit + 0.18) {
        const count = round.hits.filter((hit) => hit !== null).length;
        const accuracy = round.hits.reduce((total, hit) => total + (hit?.score ?? 0), 0) / 8;
        const score = Math.max(0, Math.round(accuracy - round.extras * 4));
        round.running = false;
        round.result = { count, score, passed: score >= 65 && count >= 6 };
        if (round.result.passed) objective(2);
        app.updateDialog(challengeBody());
        return;
      }
      const message = now < start ? `Count-in · ${clamp(Math.floor((now - intro) / beat) + 1, 1, 4)}` : 'Follow the pulse';
      if (head.textContent !== message) head.textContent = message;
      targetDots.forEach((dot, index) => {
        dot.classList.toggle('target-now', Math.abs(now - round.targets[index]) <= lesson.limit);
        dot.classList.toggle('target-hit', round.hits[index] !== null);
        dot.classList.toggle('target-miss', now > round.targets[index] + lesson.limit && round.hits[index] === null);
      });
      round.frame = requestAnimationFrame(render);
    };
    render();
  }

  function tap() {
    if (!challenge?.running || !challenge.targets) return;
    const feedback = document.querySelector('#timing-feedback');
    const limit = LESSONS[rhythm.lesson].limit;
    const now = audioTime(app.sound.context);
    if (now < challenge.targets[0] - limit) return;
    const hit = nearestTap(now, challenge.targets, challenge.hits, limit);
    if (hit) {
      challenge.hits[hit.index] = hit;
      const offset = Math.round(Math.abs(hit.error) * 1000);
      feedback.textContent = offset <= 45 ? `On the beat · ${offset} ms` : `${offset} ms ${hit.error < 0 ? 'early' : 'late'}`;
    } else {
      challenge.extras++;
      feedback.textContent = 'Outside the timing window';
    }
  }

  function changeLesson(value) {
    stop();
    rhythm.lesson = Number(value);
    if (rhythm.lesson === 3) rhythm.visual = 'circle';
    app.commit();
    app.refresh();
  }

  function tempo(value, field) {
    rhythm.bpm = clamp(Math.round(Number(value)) || rhythm.bpm, 40, 240);
    app.commit();
    if (field) {
      field.value = rhythm.bpm;
      const duration = document.querySelector('.visual-meta span:last-child');
      if (duration && !duration.querySelector('i')) duration.textContent = `${secondsPerBeat(rhythm.bpm).toFixed(2)} s / beat`;
    } else app.refresh();
  }

  function toggleStep(value) {
    const [row, step] = value.split(':').map(Number);
    const hits = rhythm.hits[row];
    const index = hits.indexOf(step);
    if (index < 0) {
      hits.push(step);
      if (!rhythm.mutes[row] && !playMode) app.run(app.sound.oneShot((context, bus, time) => drum(context, bus, time, row)));
    } else hits.splice(index, 1);
    rhythm.preset = 'custom';
    if (rhythm.lesson === 0) objective(1);
    app.commit();
    app.refresh();
  }

  function action(name, value, element, event) {
    switch (name) {
      case 'rhythm-play': return play('loop');
      case 'rhythm-poly': return play('poly');
      case 'rhythm-stop': stop(); return app.refresh();
      case 'tempo-nudge': return tempo(rhythm.bpm + Number(value) * (event.shiftKey ? 5 : 1));
      case 'rhythm-tempo': return tempo(value, element);
      case 'rhythm-step': return toggleStep(value);
      case 'rhythm-audition': return app.sound.oneShot((context, bus, time) => drum(context, bus, time, Number(value)));
      case 'rhythm-mute': rhythm.mutes[value] = !rhythm.mutes[value]; break;
      case 'rhythm-metronome': rhythm.metronome = !rhythm.metronome; break;
      case 'rhythm-clear':
        rhythm.hits = TRACKS.map(() => []);
        rhythm.preset = 'custom';
        app.notify('Drum grid cleared');
        break;
      case 'rhythm-preset':
        if (value === 'custom') return;
        stop();
        Object.assign(rhythm, rhythmFromPreset(value));
        break;
      case 'rhythm-meter':
        stop();
        rhythm.meter = value;
        rhythm.preset = 'custom';
        if (rhythm.lesson === 1) objective(1);
        break;
      case 'rhythm-swing':
        rhythm.swing = Number(value);
        document.querySelector('#swing-value').textContent = value + '%';
        if (event.type === 'input') return;
        if (rhythm.lesson === 2) objective(1);
        break;
      case 'rhythm-lesson':
      case 'rhythm-lesson-button': return changeLesson(value);
      case 'rhythm-visual':
        if (playMode === 'poly' && value === 'grid') stop();
        rhythm.visual = value;
        break;
      case 'rhythm-challenge': return openChallenge();
      case 'challenge-begin': return beginChallenge();
      case 'challenge-tap': return tap();
      case 'challenge-next': app.closeDialog(); return changeLesson(Math.min(rhythm.lesson + 1, LESSONS.length - 1));
      default: return;
    }
    app.commit();
    app.refresh();
  }

  return {
    view, action, stop,
    enter: (activity) => { if (activity === 'beat') rhythm.lesson = 0; },
    afterRender: () => drawStep(playhead),
    space: () => challenge ? (challenge.running ? tap() : beginChallenge()) : play('loop'),
  };
}
