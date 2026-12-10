import { click, tone } from './audio.js';
import { CHORDS, chordNotes, INTERVALS } from './music.js';
import { hero, icon, panelHeading, segments } from './ui.js';

const QUIZZES = {
  Intervals: {
    question: 'How far apart are the two notes?',
    answers: [2, 3, 4, 7, 12],
    labels: (interval) => INTERVALS[interval],
    explain: (interval) => `${INTERVALS[interval]} spans ${interval} semitones. Listen to the same pair to connect the distance with its sound.`,
  },
  Chords: {
    question: 'Which chord quality did you hear?',
    answers: ['Major', 'Minor', 'Diminished', 'Suspended 4th', 'Dominant 7th'],
    labels: (answer) => answer,
    explain: (answer) => `${answer} uses the semitone offsets ${CHORDS[answer].join(', ')} from the root. Listen again and compare the colour of the stacked notes.`,
  },
  Timbre: {
    question: 'Which waveform matches this tone?',
    answers: ['sine', 'triangle', 'square', 'sawtooth'],
    labels: (answer) => answer[0].toUpperCase() + answer.slice(1),
    explain: (answer) => ({
      sine: 'A sine contains only the fundamental. This makes it the smoothest of these shapes.',
      triangle: 'A triangle contains odd harmonics that drop off quickly, so it sounds softer than a square.',
      square: 'A square contains strong odd harmonics. That gives it a hollow, buzzy quality.',
      sawtooth: 'A sawtooth contains both even and odd harmonics. Listen for its bright edge.',
    })[answer],
  },
  Rhythm: {
    question: 'How is the beat divided?',
    answers: ['Quarter notes', 'Straight eighths', 'Swung eighths', 'Triplets'],
    labels: (answer) => answer,
    explain: (answer) => ({
      'Quarter notes': 'One hit lands on each beat.',
      'Straight eighths': 'Each beat splits into two equal parts.',
      'Swung eighths': 'Each beat splits into a long first part and a short second part.',
      Triplets: 'Each beat splits into three equal parts.',
    })[answer],
  },
};

const PERCEPTION = {
  'Missing fundamental': {
    explanation: 'The ear can infer a low pitch from the spacing of higher harmonics. Compare a 110 Hz tone with a stack of overtones spaced 110 Hz apart.',
    first: 'Reference tone',
    second: 'Overtones only',
    question: 'What pitch can the overtone stack suggest?',
    answers: ['110 Hz', '220 Hz', '440 Hz'],
    correct: '110 Hz',
    feedback: 'The overtones are spaced 110 Hz apart, so their combined waveform repeats 110 times per second.',
  },
  'Auditory masking': {
    explanation: 'A louder sound can make a nearby frequency harder to hear. Listen for a quiet 880 Hz note on its own, then against a lower, louder tone.',
    first: 'Quiet tone alone',
    second: 'Add a masker',
    question: 'What changes when the masker plays?',
    answers: ['The tone becomes harder to hear', 'The tone moves up an octave', 'The tone starts playing later'],
    correct: 'The tone becomes harder to hear',
    feedback: 'The quiet tone keeps the same frequency and timing. The louder nearby tone makes it harder to detect.',
  },
};

function shuffled(list) {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

function makeQuiz(mode) {
  const { answers } = QUIZZES[mode];
  const selected = [...shuffled(answers), ...shuffled(answers)].slice(0, 5);
  return {
    index: 0,
    points: 0,
    finished: false,
    rounds: selected.map((answer) => ({
      answer, root: 54 + Math.floor(Math.random() * 11),
      options: shuffled([answer, ...shuffled(answers.filter((option) => option !== answer)).slice(0, 3)]),
      heard: false, choice: null, pitchMap: false,
    })),
  };
}

export function createEar(app) {
  const config = app.prefs.ear;
  let quiz = makeQuiz(config.category);
  let comparison = new Set();
  let choice = null;
  let part = 'quiz';
  let stimulusIntent = 0;
  let listenTimeout;
  let listening = false;

  function waveGlyph() {
    const pattern = [10, 20, 14, 30, 44, 29, 70, 50, 86, 60, 100, 71, 87, 46, 69, 42, 37, 22, 30, 15, 10];
    return `<div class="listen-wave ${listening ? 'listening' : ''}" aria-hidden="true">
      ${pattern.map((height, index) => `<i style="--height:${height}%;--delay:${index * 38}ms"></i>`).join('')}
    </div>`;
  }

  function quizView() {
    const category = config.category;
    const quizType = QUIZZES[category];
    const round = quiz.rounds[quiz.index];
    if (quiz.finished) {
      return `<section class="panel quiz-panel">
        ${panelHeading('trophy', 'Listening Results', category)}
        <div class="result-card"><span class="result-medal">${icon('trophy', 26)}</span><strong>${quiz.points} / 5</strong>
          <span>${quiz.points >= 4 ? 'Challenge completed' : 'A score of 4 earns the listening badge'}</span></div>
        <div class="panel-footer"><button class="button primary" type="button" data-action="ear-restart">${icon('reset', 17)} New round</button>
          <span>${quiz.points >= 4 ? '80 XP for first completion' : 'Try the examples again and listen for one detail at a time.'}</span></div>
      </section>`;
    }
    return `<section class="panel quiz-panel">
      ${panelHeading('headphones', 'Listening Challenge', 'Listen before choosing an answer.')}
      <div class="lab-controls">${segments('ear-category', Object.keys(QUIZZES).map((id) => [id, id]), category, 'Listening challenge category')}</div>
      <div class="listening-station">
        <div class="station-top"><span>QUESTION ${quiz.index + 1} / 5</span><span>${quiz.points} CORRECT</span></div>
        ${waveGlyph()}
        <button class="button primary" type="button" data-action="ear-listen">${icon('play', 18)} ${round.heard ? 'Replay example' : 'Play example'}</button>
      </div>
      <h3 class="quiz-question">${quizType.question}</h3>
      ${category === 'Intervals' && round.heard && app.isActivity('intervals') ? `<div class="ear-hint">
        <button class="text-button" type="button" data-action="ear-pitch-map" aria-expanded="${round.pitchMap}">${icon('grid', 14)}
          ${round.pitchMap ? 'Hide semitone map' : 'Show semitone map'}</button>
        ${round.pitchMap ? `<div class="ear-hint-grid" role="img" aria-label="The notes are ${round.answer} semitones apart">
          ${Array.from({ length: 13 }, (_, index) => `<span class="${index === 0 || index === round.answer ? 'sounding' : ''}">${index}</span>`).join('')}
        </div>` : ''}
      </div>` : ''}
      <div class="answer-grid">
        ${round.options.map((option, index) => `<button type="button" class="answer ${round.choice !== null && option === round.answer ? 'correct' : ''} ${round.choice === option && option !== round.answer ? 'incorrect' : ''}"
          data-action="ear-answer" data-value="${index}" ${!round.heard || round.choice !== null ? 'disabled' : ''}>
          <small>${'ABCD'[index]}</small> ${quizType.labels(option)}${round.choice !== null && option === round.answer ? icon('check', 17) : ''}
        </button>`).join('')}
      </div>
      ${round.choice !== null ? `<div class="quiz-feedback" aria-live="polite">
        <p>${quizType.explain(round.answer)}</p><button class="button" type="button" data-action="ear-next">${quiz.index === 4 ? 'See results' : 'Next question'} ${icon('arrow', 16)}</button>
      </div>` : ''}
    </section>`;
  }

  function perceptionView() {
    const experiment = PERCEPTION[config.experiment];
    const correct = choice === experiment.correct;
    return `<section class="panel quiz-panel">
      ${panelHeading('ear', 'Perception Lab', 'Compare two sounds and identify what changed.')}
      <div class="lab-controls">${segments('ear-experiment', Object.keys(PERCEPTION).map((id) => [id, id]), config.experiment, 'Perception experiment')}</div>
      <p class="perception-intro">${experiment.explanation}</p>
      <div class="comparison-grid">
        ${[experiment.first, experiment.second].map((label, index) => `<button class="compare-tile" data-action="ear-compare" data-value="${index}" type="button">
          ${icon(comparison.has(index) ? 'check' : 'play', 21)} <strong>${label}</strong><small>${comparison.has(index) ? 'Play again' : 'Listen'}</small>
        </button>`).join('')}
      </div>
      <h3 class="quiz-question">${experiment.question}</h3>
      <div class="answer-grid">${experiment.answers.map((answer, index) => `<button type="button" class="answer ${correct && choice === answer ? 'correct' : ''} ${!correct && choice === answer ? 'incorrect' : ''}"
        data-action="ear-perception-answer" data-value="${index}" ${comparison.size < 2 ? 'disabled' : ''}><small>${'ABC'[index]}</small>${answer}</button>`).join('')}</div>
      ${choice !== null ? `<div class="quiz-feedback" aria-live="polite"><p>${correct ? experiment.feedback : 'Compare the two sounds again, then choose another answer.'}</p></div>` : ''}
      <a class="source-link" href="https://ocw.mit.edu/courses/21m-380-music-and-technology-recording-techniques-and-audio-production-fall-2016/1acd46fe721d57703b4340e3d9e4874a_MIT21M_380F16_ses04_note.pdf" target="_blank" rel="noreferrer">MIT OpenCourseWare · Perception of sound</a>
    </section>`;
  }

  function view() {
    return `${hero('ear')}<div class="lab-layout">
      <div class="lab-main">${part === 'quiz' ? quizView() : perceptionView()}</div>
      <aside class="lab-aside">
        <section class="panel experiment-panel">
          <div class="theory-label">${icon('headphones', 15)} PRACTICE MODE</div>
          <h2>Choose what to hear</h2>
          <p>${part === 'quiz' ? 'Each challenge has five examples. You can replay a sound before you answer.' : 'Compare pairs of sounds to test how the same frequencies can produce different experiences.'}</p>
          ${segments('ear-part', [['quiz', 'Listening'], ['perception', 'Perception']], part, 'Ear training mode')}
        </section>
        <section class="panel theory-panel">
          <div class="theory-label">${icon('layers', 15)} LISTENING CUE</div>
          <h2>${part === 'quiz' ? config.category : config.experiment}</h2>
          <p>${part === 'perception' ? 'Compare the pitch you hear with the frequencies that actually play.' : ({
            Intervals: 'Focus on the distance between the two notes. The same interval keeps its identity when both notes move up or down.',
            Chords: 'Start with the lowest note, then listen for the third. Moving it by one semitone can change a major triad into a minor one.',
            Timbre: 'All the shapes can share the same pitch. Higher harmonics change whether the sound is smooth, hollow, or bright.',
            Rhythm: 'Follow the accented clicks. The smaller clicks tell you how each beat is split.',
          })[config.category]}</p>
        </section>
        ${part === 'quiz' && config.category === 'Intervals' ? `<section class="panel experiment-panel">
          <div class="theory-label">${icon('pitch', 15)} REFERENCE SOUNDS</div>
          <h2>Compare intervals</h2><p>Hear each distance from the same starting note. Try one, then replay the example.</p>
          <div class="reference-sounds">${QUIZZES.Intervals.answers.map((distance) => `<button class="button" type="button" data-action="ear-reference" data-value="${distance}">
            ${icon('play', 14)} ${INTERVALS[distance]} <small>${distance} st</small>
          </button>`).join('')}</div>
        </section>` : ''}
      </aside>
    </div>`;
  }

  function stop() {
    stimulusIntent++;
    clearTimeout(listenTimeout);
    listening = false;
    app.sound.stopPreview();
  }

  async function stimulus(play, duration) {
    stop();
    const intent = stimulusIntent;
    const start = await app.sound.preview(play, duration, () => app.isLab('ear') && intent === stimulusIntent);
    if (start === undefined) return false;
    listening = true;
    listenTimeout = setTimeout(() => {
      listening = false;
      document.querySelector('.listen-wave')?.classList.remove('listening');
    }, duration * 1000);
    return true;
  }

  async function listen() {
    const category = config.category;
    const round = quiz.rounds[quiz.index];
    const { root, answer } = round;
    const time = category === 'Rhythm' ? 2.6 : 1.55;
    const started = await stimulus((context, bus, at) => {
      if (category === 'Intervals') {
        soundInterval(context, bus, at, root, answer);
      } else if (category === 'Chords') {
        chordNotes(root, answer).forEach((midi) => tone(context, bus, at, midi, { duration: 1.16, level: 0.15 }));
      } else if (category === 'Timbre') {
        tone(context, bus, at, root, { wave: answer, duration: 1.2, level: 0.2 });
      } else {
        const offsets = { 'Quarter notes': [], 'Straight eighths': [0.5], 'Swung eighths': [2 / 3], Triplets: [1 / 3, 2 / 3] }[answer];
        for (let beat = 0; beat < 4; beat++) {
          click(context, bus, at + beat * 0.62, true);
          offsets.forEach((offset) => click(context, bus, at + (beat + offset) * 0.62, false, 0.16));
        }
      }
    }, time);
    if (started) {
      round.heard = true;
      app.refresh();
    }
  }

  function soundInterval(context, bus, at, root, distance) {
    [root, root + distance].forEach((midi, index) => tone(context, bus, at + index * .58, midi, { duration: .47 }));
  }

  async function compare(index) {
    const experiment = config.experiment;
    const started = await stimulus((context, bus, time) => {
      if (experiment === 'Missing fundamental') {
        if (index === 0) tone(context, bus, time, 45, { wave: 'sine', duration: 1.3, level: 0.24 });
        else [2, 3, 4, 5].forEach((harmonic) => tone(context, bus, time, 45, { hz: 110 * harmonic, wave: 'sine', duration: 1.3, level: 0.21 / Math.sqrt(harmonic) }));
      } else {
        tone(context, bus, time, 81, { wave: 'sine', duration: 1.1, level: 0.021 });
        if (index) tone(context, bus, time - 0.012, 81, { hz: 855, wave: 'sine', duration: 1.25, level: 0.33, attack: 0.024 });
      }
    }, 1.65);
    if (started) {
      comparison.add(index);
      app.refresh();
    }
  }

  function action(name, value) {
    switch (name) {
      case 'ear-listen': return listen();
      case 'ear-pitch-map': {
        const round = quiz.rounds[quiz.index];
        round.pitchMap = !round.pitchMap;
        break;
      }
      case 'ear-reference': return stimulus((context, bus, at) => soundInterval(context, bus, at, 60, Number(value)), 1.2);
      case 'ear-compare': return compare(Number(value));
      case 'ear-part': stop(); part = value; break;
      case 'ear-category': stop(); config.category = value; quiz = makeQuiz(value); break;
      case 'ear-restart': stop(); quiz = makeQuiz(config.category); break;
      case 'ear-next':
        stop();
        if (quiz.index === 4) {
          quiz.finished = true;
          if (quiz.points >= 4) app.award(`ear-${config.category}`);
        } else quiz.index++;
        break;
      case 'ear-answer': {
        const round = quiz.rounds[quiz.index];
        if (!round.heard || round.choice !== null) return;
        round.choice = round.options[Number(value)];
        if (round.choice === round.answer) quiz.points++;
        break;
      }
      case 'ear-experiment': stop(); config.experiment = value; comparison = new Set(); choice = null; break;
      case 'ear-perception-answer':
        if (comparison.size < 2) return;
        choice = PERCEPTION[config.experiment].answers[Number(value)];
        if (choice === PERCEPTION[config.experiment].correct) app.award(`perception-${config.experiment}`);
        break;
      default: return;
    }
    app.commit();
    app.refresh();
  }

  return {
    view, action, stop, space: () => part === 'quiz' && !quiz.finished ? listen() : null,
    enter: (activity) => {
      if (activity !== 'intervals') return;
      if (config.category !== 'Intervals' || (quiz.finished && !app.hasAward('ear-Intervals'))) quiz = makeQuiz('Intervals');
      part = 'quiz';
      config.category = 'Intervals';
    },
  };
}
