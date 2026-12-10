import { click, drum, tone } from './audio.js';
import { noteName, secondsPerBeat } from './music.js';
import { hero, icon, panelHeading, segments, selectControl, staff } from './ui.js';

const SCORE = [
  { note: 64, ask: 'Which note sits on the bottom line of the treble staff?', choices: ['C4', 'E4', 'G4', 'F4'], answer: 'E4', hint: 'Read the lines from bottom to top: E, G, B, D, F.' },
  { note: 69, ask: 'Which pitch is shown in the second space?', choices: ['A4', 'C5', 'G4', 'A5'], answer: 'A4', hint: 'Read the spaces from bottom to top: F, A, C, E.' },
  { note: 60, ask: 'Which note is on the ledger line below the staff?', choices: ['B3', 'D4', 'C4', 'E4'], answer: 'C4', hint: 'Middle C is one ledger line below the treble staff.' },
  { note: 67, duration: 2, ask: 'How many quarter-note beats does this note last?', choices: ['Half a beat', 'One beat', 'Two beats', 'Four beats'], answer: 'Two beats', hint: 'A half note has an open notehead and a stem.' },
  { note: 72, duration: 1.5, ask: 'How long is this dotted quarter note?', choices: ['One beat', 'One and a half beats', 'Two beats', 'Three beats'], answer: 'One and a half beats', hint: 'A dot adds half the original note value.' },
  { note: 74, duration: 0.5, ask: 'How long is this single eighth note?', choices: ['Half a beat', 'One beat', 'Two beats', 'Four beats'], answer: 'Half a beat', hint: 'A single eighth note has one flag on the stem.' },
];
const DEMO_MELODY = [60, 64, 67, 69, 67, 64, 62, 60];
const EXAMPLES = {
  clave: {
    title: 'Son Clave', tag: 'AFRO-CUBAN RHYTHM',
    note: 'Son clave organizes a two-bar cycle. In 3–2 orientation, the first bar has three strikes and the second has two. Swap the bars to hear 2–3.',
    url: 'https://musictheory.pugetsound.edu/mt21c/ThreeTwoClave.html', source: 'University of Puget Sound · The 3–2 Son Clave',
  },
  aksak: {
    title: 'Aksak Meter', tag: 'BALKAN ADDITIVE RHYTHM',
    note: 'Some Balkan dance rhythms group short and long beats. Here seven eighth notes are grouped 2 + 2 + 3. Move the long beat to the front and listen for the change in momentum.',
    url: 'https://mtosmt.org/issues/mto.20.26.1/mto.20.26.1.clayton.html', source: 'Music Theory Online · Non-isochronous meter',
  },
  form: {
    title: 'Ternary Form', tag: 'MUSICAL FORM',
    note: 'An opening idea returns after a contrasting middle. Listen for how the same opening melody feels when it comes back.',
    url: 'https://viva.pressbooks.pub/openmusictheory/chapter/ternary-form/', source: 'Open Music Theory · Ternary Form',
  },
};

export function createLibrary(app) {
  const config = app.prefs.library;
  let mode = 'notation';
  let question = 0;
  let choice = null;
  let shapeFeedback = '';
  let activePart = -1;
  let timers = [];
  let playbackIntent = 0;
  const currentScore = () => SCORE[question];

  function notation() {
    const entry = currentScore();
    return `<section class="panel quiz-panel">
      ${panelHeading('book', 'Read the Staff', 'Identify pitches and durations in standard notation.',
        `<button class="button" type="button" data-action="library-play-note">${icon('play', 16)} Hear note</button>`)}
      <div class="staff-exercise">
        <span>EXERCISE ${question + 1} OF ${SCORE.length}</span>
        ${staff([entry.note], -1, false, [entry.duration])}
      </div>
      <h3 class="quiz-question">${entry.ask}</h3>
      <div class="answer-grid">
        ${entry.choices.map((answer, index) => `<button type="button" class="answer ${choice === answer ? answer === entry.answer ? 'correct' : 'incorrect' : ''}"
           data-action="library-answer" data-value="${index}"><small>${'ABCD'[index]}</small>${answer}</button>`).join('')}
      </div>
      <div class="quiz-feedback" aria-live="polite"><p>${choice === null ? 'Use the lines and spaces as a reference.' : entry.hint}</p>
        <button class="button" type="button" data-action="library-next" ${choice === entry.answer ? '' : 'disabled'}>${question === SCORE.length - 1 ? 'Return to first exercise' : 'Next exercise'} ${icon('arrow', 15)}</button>
      </div>
    </section>`;
  }

  function velocity(index) {
    if (config.dynamics === 'Crescendo') return 0.22 + index * 0.106;
    if (config.dynamics === 'Diminuendo') return 0.96 - index * 0.106;
    return 0.64;
  }

  function performanceView() {
    return `<section class="panel">
      ${panelHeading('pitch', 'Shape the Phrase', 'Play the same melody at different speeds, dynamics, and articulations.',
        `<button class="button primary" type="button" data-action="library-perform">${icon('play', 17)} Play phrase</button>`)}
      <div class="lab-controls">
        <label>DYNAMICS${selectControl('library-dynamics', 'Dynamic contour', ['Steady', 'Crescendo', 'Diminuendo'].map((entry) => [entry, entry]), config.dynamics)}</label>
        <label>ARTICULATION${selectControl('library-articulation', 'Articulation', ['Legato', 'Detached', 'Staccato'].map((entry) => [entry, entry]), config.articulation)}</label>
        <label>TEMPO${selectControl('library-tempo', 'Performance tempo', [[64, '64 BPM · Slow'], [96, '96 BPM · Moderate'], [132, '132 BPM · Fast']], config.tempo)}</label>
      </div>
      <div class="staff-wrap performance-staff">${staff(DEMO_MELODY, activePart)}</div>
      <div class="performance-velocity" aria-label="Relative loudness of each note">
        ${DEMO_MELODY.map((midi, index) => `<div data-performance-note="${index}" class="${activePart === index ? 'sounding' : ''}"><i style="--height:${velocity(index) * 75}%"></i><span>${noteName(midi, false)}</span></div>`).join('')}
      </div>
      <div class="panel-footer"><span>${icon('info', 15)} Higher bars represent stronger attacks.</span><span>${config.articulation}</span></div>
    </section>`;
  }

  function contextPattern() {
    if (config.example === 'clave') {
      const first = { label: '3-side', length: 8, hits: [0, 3, 6] };
      const second = { label: '2-side', length: 8, hits: [2, 4] };
      return config.alternate ? [second, first] : [first, second];
    }
    if (config.example === 'aksak') {
      return (config.alternate ? [3, 2, 2] : [2, 2, 3]).map((length) => ({ label: length + ' eighths', length, hits: [0] }));
    }
    const form = config.alternate ? ['A', 'B', 'B'] : ['A', 'B', 'A'];
    return form.map((section) => ({ label: 'Section ' + section, length: 4, section, hits: [0, 1, 2, 3] }));
  }

  function contextView() {
    const example = EXAMPLES[config.example];
    let offset = 0;
    return `<section class="panel">
      ${panelHeading('library', 'Traditions & Form', 'Hear how musicians organize time and musical ideas.',
        `<button class="button primary" type="button" data-action="library-context-play">${icon('play', 17)} Play example</button>`)}
      <div class="lab-controls">${segments('library-example', Object.entries(EXAMPLES).map(([key, value]) => [key, value.title]), config.example, 'Music example')}</div>
      <div class="context-copy"><div class="theory-label">${example.tag}</div><h3>${example.title}</h3><p>${example.note}</p></div>
      <div class="context-pattern">
        ${contextPattern().map(({ label, hits, length, section }) => {
          const start = offset;
          offset += length;
          return `<div class="context-group" style="--weight:${length};--length:${length}"><strong>${label}</strong><div>
            ${Array.from({ length }, (_, step) => `<i data-context-step="${start + step}" class="${hits.includes(step) ? 'hit' : ''} ${activePart === start + step ? 'sounding' : ''}">${section ? noteName((section === 'A' ? [60, 64, 67, 60] : [65, 69, 74, 72])[step], false) : ''}</i>`).join('')}
          </div></div>`;
        }).join('')}
      </div>
      <div class="panel-footer"><button class="button" type="button" data-action="library-context-toggle" aria-pressed="${config.alternate}">
        ${icon('reset', 16)} ${config.example === 'form' ? config.alternate ? 'Restore A–B–A' : 'End with B' : config.example === 'clave' ? 'Swap the bars' : 'Move the long beat'}
      </button><a class="source-link" href="${example.url}" target="_blank" rel="noreferrer">${example.source} ${icon('upRight', 13)}</a></div>
    </section>`;
  }

  function view() {
    const guide = {
      notation: ['Pitch on the page', 'Each line and space shows a letter name. The clef tells you which name belongs to each position. Noteheads, stems, and flags show duration.'],
      performance: ['Expression', 'Tempo changes the space between notes. Articulation changes how much of that space each note fills. Dynamics shape loudness across a phrase.'],
      context: ['Patterns across traditions', 'Listen for the pattern before counting it. Then follow the highlighted cells and see which parts repeat or shift.'],
    }[mode];
    return `${hero('library')}<div class="lab-layout">
      <div class="lab-main">${{ notation, performance: performanceView, context: contextView }[mode]()}</div>
      <aside class="lab-aside">
        <section class="panel experiment-panel"><div class="theory-label">${icon('book', 15)} MUSICIANSHIP SKILLS</div>
          <h2>${guide[0]}</h2><p>${guide[1]}</p>
          ${segments('library-mode', [['notation', 'Read'], ['performance', 'Perform'], ['context', 'Explore']], mode, 'Musicianship mode')}
        </section>
        ${mode === 'performance' ? `<section class="panel experiment-panel">
          <div class="theory-label">${icon('flag', 15)} PERFORMANCE CHALLENGE</div><h2>Make it grow</h2>
          <p>Shape a connected phrase that gradually gets louder. Use the dynamics and articulation controls.</p>
          <div class="experiment-status" aria-live="polite">${shapeFeedback || 'Earn 50 XP for shaping the phrase.'}</div>
          <button class="button primary full" type="button" data-action="library-shape-check">${icon('check', 16)} Check performance</button>
        </section>` : ''}
        ${mode === 'notation' ? `<section class="panel theory-panel"><div class="theory-label">${icon('layers', 15)} QUICK REFERENCE</div>
          <h2>Treble staff</h2><div class="reference-pair"><span>Lines</span><strong>E G B D F</strong></div>
          <div class="reference-pair"><span>Spaces</span><strong>F A C E</strong></div>
          <p>Both sequences run from the bottom of the staff to the top.</p></section>` : ''}
      </aside>
    </div>`;
  }

  function stop() {
    playbackIntent++;
    timers.forEach(clearTimeout);
    timers = [];
    activePart = -1;
    app.sound.stopPreview();
  }

  async function perform(contextMode = false) {
    stop();
    const version = playbackIntent;
    const pattern = contextMode ? contextPattern() : null;
    const gap = contextMode ? config.example === 'form' ? 0.36 : 0.3 : secondsPerBeat(config.tempo);
    const total = contextMode ? pattern.reduce((sum, group) => sum + group.length, 0) : DEMO_MELODY.length;
    const start = await app.sound.preview((context, bus, at) => {
      if (!contextMode) {
        const length = { Legato: 0.99, Detached: 0.65, Staccato: 0.28 }[config.articulation];
        DEMO_MELODY.forEach((midi, index) => tone(context, bus, at + gap * index, midi, {
          level: 0.24 * velocity(index), duration: gap * length, sustain: 0.86,
        }));
      } else {
        let position = 0;
        pattern.forEach((group) => {
          group.hits.forEach((hit) => {
            const time = at + (position + hit) * gap;
            if (group.section) tone(context, bus, time, (group.section === 'A' ? [60, 64, 67, 60] : [65, 69, 74, 72])[hit], { duration: 0.31 });
            else if (config.example === 'clave') click(context, bus, time, true, 0.25);
            else drum(context, bus, time, 0, 0.72);
          });
          if (!group.section) for (let index = 0; index < group.length; index++) drum(context, bus, at + (position + index) * gap, 2, 0.43);
          position += group.length;
        });
      }
    }, total * gap + 0.15, () => app.isLab('library') && version === playbackIntent);
    if (start === undefined) return;
    if (contextMode) app.award(`library-listen-${config.example}`);
    timers = Array.from({ length: total + 1 }, (_, index) => setTimeout(() => {
      activePart = index === total ? -1 : index;
      document.querySelectorAll('[data-note-index], [data-performance-note], [data-context-step]').forEach((element) => {
        const slot = Number(element.dataset.noteIndex ?? element.dataset.performanceNote ?? element.dataset.contextStep);
        element.classList.toggle('sounding', slot === activePart);
      });
    }, (start - app.sound.context.currentTime + 0.02 + gap * index) * 1000));
  }

  function action(name, value) {
    switch (name) {
      case 'library-mode': stop(); mode = value; break;
      case 'library-play-note': return app.sound.oneShot((context, bus, time) => {
        const entry = currentScore();
        tone(context, bus, time, entry.note, { duration: (entry.duration ?? 1) * 0.54 });
      });
      case 'library-answer': {
        const entry = currentScore();
        choice = entry.choices[Number(value)];
        if (choice === entry.answer) app.award(`notation-${question}`);
        break;
      }
      case 'library-next': question = (question + 1) % SCORE.length; choice = null; break;
      case 'library-perform': return perform();
      case 'library-dynamics': stop(); config.dynamics = value; shapeFeedback = ''; break;
      case 'library-articulation': stop(); config.articulation = value; shapeFeedback = ''; break;
      case 'library-tempo': stop(); config.tempo = Number(value); break;
      case 'library-context-play': return perform(true);
      case 'library-example': stop(); config.example = value; config.alternate = false; break;
      case 'library-context-toggle': stop(); config.alternate = !config.alternate; break;
      case 'library-shape-check':
        if (config.dynamics === 'Crescendo' && config.articulation === 'Legato') {
          shapeFeedback = 'Correct. Compare it with steady dynamics to hear the difference.';
          app.award('library-expression');
        } else shapeFeedback = 'Choose a gradual increase in loudness and let the notes connect.';
        break;
      default: return;
    }
    app.commit();
    app.refresh();
  }

  return {
    view, action, stop,
    enter: (activity) => {
      if (activity !== 'reading') return;
      const next = [0, 1, 2, 3].find((index) => !app.hasAward(`notation-${index}`));
      mode = 'notation';
      question = next ?? 0;
      choice = null;
    },
  };
}
