import { tone } from './audio.js';
import {
  COUNTERPOINT_STUDIES, counterpointIssues, FORM_STUDIES, matchesForm,
  ORCHESTRA_EXAMPLE, ORCHESTRATION_STUDIES, orchestrationIssues,
} from './campaign-model.js';
import { createScorePlayer, formPlan, planScore } from './score-audio.js';
import { hero, icon, panelHeading, segments } from './ui.js';
import { editEnsemble, ensembleEditor, formBoard, issueList, playButton, voiceBoard } from './writing-ui.js';

const duet = [{ instrument: 'Flute', octave: 0, level: 78 }, { instrument: 'Cello', octave: 0, level: 66 }];
const trio = [...duet.slice(0, 1), { instrument: 'Clarinet', octave: 0, level: 61 }, { instrument: 'Cello', octave: 0, level: 46 }];
const counterpointSource = 'https://viva.pressbooks.pub/openmusictheory/chapter/first-species-counterpoint/';
const orchestrationSource = 'https://www.mcgill.ca/mpcl/files/mpcl/soden_2020_phdthesis.pdf#page=34';
const formSources = {
  ternary: 'https://viva.pressbooks.pub/openmusictheory/chapter/ternary-form/',
  rondo: 'https://viva.pressbooks.pub/openmusictheory/chapter/rondo/',
};

function exerciseTabs(app, action, exercises, active, label, awardPrefix) {
  return segments(action, Object.entries(exercises).map(([key, { title }]) => (
    [key, title + (app.hasAward(awardPrefix + key) ? ' ✓' : '')]
  )), active, label);
}

function feedbackCard(title, instructions, action, button, report, success, labelFor) {
  return `<section class="panel writing-feedback">
    <div class="theory-label">${icon('flag', 15)} PRACTICE BRIEF</div>
    <h2>${title}</h2><p>${instructions}</p>
    <button class="button primary full" type="button" data-action="${action}">${icon('check', 16)} ${button}</button>
    <div class="exercise-feedback" aria-live="polite">
      ${report === null ? '' : report.length ? issueList(report, labelFor) : `<div class="writing-success">${icon('check', 17)} ${success}</div>`}
    </div>
  </section>`;
}

function theoryCard(iconName, title, text, source, label) {
  return `<section class="panel theory-panel writing-theory">
    <div class="theory-label">${icon(iconName, 15)} LISTEN FOR</div>
    <h2>${title}</h2><p>${text}</p>
    <a class="source-link" href="${source}" target="_blank" rel="noreferrer">${label} ${icon('upRight', 12)}</a>
  </section>`;
}

export function createCounterpoint(app) {
  const saved = app.prefs.campaign.counterpoint;
  const player = createScorePlayer(app);
  let study = 'consonance';
  let report = null;
  const current = () => COUNTERPOINT_STUDIES[study];

  function play(key = 'both') {
    const solo = { upper: 0, lower: 1 }[key] ?? -1;
    return player.play(key, planScore([{ slot: 0, parts: [saved[study], current().lower] }], duet, 98, solo));
  }

  function view() {
    const task = current();
    return `${hero('harmony', {
      name: 'Counterpoint', module: 'Advanced Writing',
      description: 'Write two lines that sound clear together and still have a melody of their own.',
    })}<div class="lab-layout">
      <div class="lab-main"><section class="panel writing-panel">
        ${panelHeading('harmony', 'Voice Workbench', 'Change the upper notes and watch their path against the fixed lower line.')}
        <div class="lab-controls">${exerciseTabs(app, 'counterpoint-study', COUNTERPOINT_STUDIES, study, 'Counterpoint studies', 'counterpoint-')}</div>
        ${voiceBoard(task.lower, saved[study], { action: 'counterpoint-note', issues: report ?? [] })}
        <div class="panel-footer writing-controls">
          ${playButton('counterpoint-play', 'Play both voices', player.active('both'), 'both', 'button primary')}
          ${playButton('counterpoint-play', 'Upper only', player.active('upper'), 'upper')}
          ${playButton('counterpoint-play', 'Lower only', player.active('lower'), 'lower')}
        </div>
      </section></div>
      <aside class="lab-aside">
        ${feedbackCard(task.title, task.prompt, 'counterpoint-check', 'Check voices', report,
          study === 'consonance' ? 'Consonance study complete. Try Motion & Cadence next.' : 'Motion & Cadence complete.', (index) => 'Beat ' + (index + 1))}
        ${theoryCard('layers', 'Independent motion',
          'When voices move in opposite directions, you hear contrary motion. This note-against-note study uses consonances and asks you to hear where the two lines move together or apart.',
          counterpointSource, 'Open Music Theory · First species')}
      </aside>
    </div>`;
  }

  function action(name, value, element) {
    switch (name) {
      case 'counterpoint-play': return play(value);
      case 'counterpoint-study':
        player.stop();
        study = value;
        report = null;
        break;
      case 'counterpoint-note': {
        player.stop();
        const index = Number(element.dataset.value.split(':')[1]);
        const note = value === '' ? null : Number(value);
        saved[study][index] = note;
        report = null;
        app.commit();
        if (note !== null) app.run(app.sound.oneShot((context, bus, time) => tone(context, bus, time, note)));
        break;
      }
      case 'counterpoint-check':
        report = counterpointIssues(current().lower, saved[study], current().rules);
        if (!report.length) app.award('counterpoint-' + study);
        break;
      default: return;
    }
    app.refresh();
  }

  return {
    view, action, space: () => play(), stop: player.stop, afterRender: player.paint,
    enter: () => { study = app.hasAward('counterpoint-consonance') && !app.hasAward('counterpoint-motion') ? 'motion' : 'consonance'; report = null; },
  };
}

export function createOrchestration(app) {
  const saved = app.prefs.campaign.orchestration;
  const player = createScorePlayer(app);
  let study = 'registers';
  let report = null;
  const parts = () => saved[study];

  function play(mode = 'ensemble', solo = -1) {
    return player.play(mode, planScore([{ slot: 0, parts: ORCHESTRA_EXAMPLE }], parts(), 112, solo));
  }

  function view() {
    const task = ORCHESTRATION_STUDIES[study];
    return `${hero('studio', {
      name: 'Orchestration', module: 'Advanced Writing',
      description: 'Give each line a timbre and a register, then balance the parts so the melody comes through.',
    })}<div class="lab-layout">
      <div class="lab-main"><section class="panel writing-panel">
        ${panelHeading('studio', 'Ensemble Desk', 'Assign a synthesized instrument to each line of the score.')}
        <div class="lab-controls">${exerciseTabs(app, 'orchestra-study', ORCHESTRATION_STUDIES, study, 'Orchestration studies', 'orchestration-')}</div>
        ${ensembleEditor(parts(), [ORCHESTRA_EXAMPLE], 'orchestra', player, report ?? [])}
        <div class="ensemble-pulse" aria-hidden="true">${ORCHESTRA_EXAMPLE[0].map((_, index) => `<span data-score-beat="${index}">${index + 1}</span>`).join('')}</div>
        <div class="panel-footer writing-controls">
          ${playButton('orchestra-play', 'Play ensemble', player.active('ensemble'), undefined, 'button primary')}
          ${study === 'balance' && app.hasAward('orchestration-registers') ? `<button type="button" class="button" data-action="orchestra-copy">${icon('layers', 16)} Copy my registers</button>` : ''}
        </div>
      </section></div>
      <aside class="lab-aside">
        ${feedbackCard(task.title, task.prompt, 'orchestra-check', 'Check orchestration', report,
          study === 'registers' ? 'Registers complete. Try Ensemble Balance next.' : 'Ensemble Balance complete.')}
        ${theoryCard('waveform', 'Register and color',
          'The same pitch has a different color on each instrument. Use Solo to hear the effect of a register or timbre change, then listen for the melody in the full ensemble.',
          orchestrationSource, 'McGill University · Orchestral combinations')}
      </aside>
    </div>`;
  }

  function action(name, value, element, event) {
    switch (name) {
      case 'orchestra-play': return play();
      case 'orchestra-solo': return play('solo-' + value, Number(value));
      case 'orchestra-study': player.stop(); study = value; report = null; break;
      case 'orchestra-copy':
        player.stop();
        saved.balance = structuredClone(saved.registers);
        report = null;
        app.commit();
        break;
      case 'orchestra-instrument':
      case 'orchestra-octave':
      case 'orchestra-level':
        if (!editEnsemble(parts(), name.slice('orchestra-'.length), value, element, event)) return;
        player.stop();
        report = null;
        app.commit();
        break;
      case 'orchestra-check':
        report = orchestrationIssues([ORCHESTRA_EXAMPLE], parts(), study === 'balance');
        if (!report.length) app.award('orchestration-' + study);
        break;
      default: return;
    }
    app.refresh();
  }

  return {
    view, action, space: () => play(), stop: player.stop, afterRender: player.paint,
    enter: () => { study = app.hasAward('orchestration-registers') && !app.hasAward('orchestration-balance') ? 'balance' : 'registers'; report = null; },
  };
}

const DEMOS = {
  A: { upper: [72, 76, 79, 76], lower: [60, 60, 64, 60], rhythm: 'even' },
  B: { upper: [77, 76, 74, 71], lower: [65, 64, 62, 55], rhythm: 'lilt' },
  C: { upper: [69, 72, 74, 77], lower: [57, 60, 62, 65], rhythm: 'lift' },
};

export function createFormWorkshop(app) {
  const saved = app.prefs.campaign.form;
  const player = createScorePlayer(app);
  let study = 'ternary';
  let report = null;
  const current = () => FORM_STUDIES[study];
  const play = (theme) => player.play(theme ? 'theme-' + theme : 'form', formPlan(theme ? [theme] : saved[study], DEMOS, trio, 108));

  function view() {
    const task = current();
    return `${hero('library', {
      name: 'Musical Form', module: 'Advanced Writing',
      description: 'Arrange themes into a piece you can recognize by ear. Hear what changes when the opening returns.',
    })}<div class="lab-layout">
      <div class="lab-main"><section class="panel writing-panel">
        ${panelHeading('layers', 'Form Workshop', 'Audition the themes, then choose what plays in each section.')}
        <div class="lab-controls">${exerciseTabs(app, 'form-study', FORM_STUDIES, study, 'Form studies', 'form-')}</div>
        ${formBoard(saved[study], [...new Set(task.pattern)], 'form-slot', 'form-theme', player)}
        <div class="panel-footer writing-controls">${playButton('form-play', 'Play arrangement', player.active('form'), undefined, 'button primary')}</div>
      </section></div>
      <aside class="lab-aside">
        ${feedbackCard(task.title, task.prompt, 'form-check', 'Check form', report,
          study === 'ternary' ? 'Ternary form complete. Try the five-part rondo next.' : 'Five-part rondo complete.')}
        ${theoryCard('repeat', 'Repetition and contrast',
          study === 'ternary' ? 'The middle introduces a different idea. The return of A makes the opening feel like home.' : 'A rondo alternates its refrain with episodes. The repeated A lets you hear each episode as a departure before a return.',
          formSources[study], 'Open Music Theory · ' + task.title)}
      </aside>
    </div>`;
  }

  function action(name, value, element) {
    switch (name) {
      case 'form-play': return play();
      case 'form-theme': return play(value);
      case 'form-study': player.stop(); study = value; report = null; break;
      case 'form-slot':
        player.stop();
        saved[study][Number(element.dataset.value)] = value;
        report = null;
        app.commit();
        break;
      case 'form-check':
        report = matchesForm(study, saved[study]) ? [] : [{ text: study === 'ternary'
          ? 'Put A at the beginning and end. Use B to create contrast in the middle.'
          : 'Put A in sections 1, 3, and 5. Give sections 2 and 4 different themes.' }];
        if (!report.length) app.award('form-' + study);
        break;
      default: return;
    }
    app.refresh();
  }

  return {
    view, action, space: () => play(), stop: player.stop, afterRender: player.paint,
    enter: () => { study = app.hasAward('form-ternary') && !app.hasAward('form-rondo') ? 'rondo' : 'ternary'; report = null; },
  };
}
