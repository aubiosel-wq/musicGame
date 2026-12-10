import { renderWav } from './audio.js';
import {
  campaignProgress, COUNTERPOINT_STUDIES, FORM_STUDIES, lessonHref,
  orchestrationIssues, reviewFinale, RHYTHM_PROFILES,
} from './campaign-model.js';
import { downloadFile } from './download.js';
import { createScorePlayer, planComposition, scheduleScore } from './score-audio.js';
import { createCompositionEditor } from './score-editor.js';
import { encodeMidi, musicXml } from './score-export.js';
import { arrangedScore, sectionFromLines, soundingParts } from './score-model.js';
import { sheetPdf } from './score-pdf.js';
import { escapeHtml, hero, icon, panelHeading, segments, selectControl } from './ui.js';
import { editEnsemble, ensembleEditor, formBoard, playButton } from './writing-ui.js';

const requirements = [
  ['Counterpoint', 'Write at least three notes per voice in each theme. Use consonances and contrary motion, and avoid parallel fifths and octaves.'],
  ['Orchestration', 'Choose three distinct instruments, keep the pitches in range, and let the melody lead by at least 12 level points.'],
  ['Musical Form', 'Use a returning A theme. Give each contrasting theme a different melodic contour or rhythm.'],
];
const formats = {
  wav: ['WAV', 'Stereo audio'],
  mid: ['MIDI', 'Three instrument tracks'],
  pdf: ['PDF', 'Printable sheet music'],
  musicxml: ['MusicXML', 'Editable sheet music'],
};

export function createFinale(app) {
  const campaign = app.prefs.campaign;
  const draft = campaign.finale;
  const player = createScorePlayer(app);
  let theme = 'A';
  const editor = createCompositionEditor(app, { section: () => draft.sections[theme], theme: () => theme, changed: updateDraft });
  let review = draft.submitted ? reviewFinale(draft) : null;
  let listened = draft.submitted;
  let lastExport = null;
  let exporting = '';
  let revision = 0;
  const themeKeys = () => [...new Set(FORM_STUDIES[draft.form].pattern)];
  const layout = () => draft.layouts[draft.form];
  const writtenParts = () => themeKeys().map((key) => soundingParts(draft.sections[key]));
  const arrangement = (chosen) => arrangedScore(chosen, draft.sections, draft.ensemble);
  const score = (chosen, solo = -1) => planComposition(arrangement(chosen), draft.bpm, solo);
  const audible = () => layout().some((key) => draft.sections[key]?.notes.length);

  function play(chosen) {
    if (chosen) return player.play('theme-' + chosen, score([chosen]));
    if (!audible()) return;
    return player.play('composition', score(layout()), () => { listened = true; }, (frame) => {
      if (!frame.theme || frame.theme === theme) return false;
      theme = frame.theme;
      app.refresh();
      return true;
    });
  }

  function timeline() {
    return `<section class="panel writing-panel finale-timeline">
      ${panelHeading('layers', 'Score Structure', 'Choose a form and decide when each theme returns.',
        playButton('finale-play', 'Play composition', player.active('composition'), undefined, 'button primary'))}
      <div class="session-controls score-details">
        <label><span>Title</span><input type="text" data-action="finale-title" aria-label="Composition title" maxlength="56" value="${escapeHtml(draft.title)}"></label>
        ${selectControl('finale-form', 'Composition form', Object.entries(FORM_STUDIES).map(([key, item]) => [key, item.title]), draft.form)}
        ${selectControl('finale-tempo', 'Composition tempo', [64, 76, 88, 100, 112, 124, 136].map((bpm) => [bpm, bpm + ' BPM']), draft.bpm)}
      </div>
      ${formBoard(layout(), themeKeys(), 'finale-slot', 'finale-play-theme', player)}
    </section>`;
  }

  function writeTheme() {
    return `<section class="panel writing-panel composition-workbench">
      ${panelHeading('harmony', 'Score Editor', 'Write both voices on a sixteenth-note grid. Each repeat uses the same theme.',
        playButton('finale-play-theme', 'Play theme ' + theme, player.active('theme-' + theme), theme))}
      <div class="lab-controls finale-note-controls">
        ${segments('finale-theme', themeKeys().map((key) => [key, 'Theme ' + key]), theme, 'Select theme to edit')}
      </div>
      ${editor.view()}
      ${theme === 'A' && app.hasAward('counterpoint-consonance') ? `<div class="panel-footer writing-controls">
        <button type="button" class="text-button" data-action="finale-import-voices">${icon('layers', 16)} Use my consonance study for A</button>
      </div>` : ''}
    </section>`;
  }

  function arrange() {
    const issues = review ? orchestrationIssues(writtenParts(), draft.ensemble) : [];
    return `<section class="panel writing-panel">
      ${panelHeading('studio', 'Score the Ensemble', 'Assign an instrument to each voice and to the bass that supports them.')}
      ${ensembleEditor(draft.ensemble, writtenParts(), 'finale', player, issues)}
      ${app.hasAward('orchestration-balance') ? `<div class="panel-footer writing-controls">
        <button type="button" class="text-button" data-action="finale-import-ensemble">${icon('layers', 16)} Use my ensemble study</button>
      </div>` : ''}
    </section>`;
  }

  function jury() {
    const progress = campaignProgress(app.hasAward);
    const passes = review?.filter((row) => !row.issues.length).length ?? 0;
    const canSubmit = !draft.submitted && progress.remaining === 0 && passes === requirements.length && listened;
    return `<section class="panel writing-feedback finale-review">
      <div class="theory-label">${icon('trophy', 16)} COMPOSITION REVIEW</div>
      <h2>${draft.submitted ? 'Score submitted' : 'Your brief'}</h2>
      <p>${draft.submitted ? 'Your composition is recorded as complete. You can play it again or export a recording.' : 'Write a short piece and review it against all three skills.'}</p>
      <div class="rubric" aria-live="polite">${requirements.map(([title, prompt], index) => {
        const result = review?.[index];
        return `<div class="rubric-item ${result && !result.issues.length ? 'passed' : ''}">
          <h3>${icon(result ? result.issues.length ? 'info' : 'check' : 'circle', 15)} ${title}</h3>
          <p>${result ? result.issues[0] ?? result.success : prompt}</p>
          ${result?.issues.length > 1 ? `<details><summary>${result.issues.length - 1} more ${result.issues.length === 2 ? 'revision' : 'revisions'}</summary>
            <ul>${result.issues.slice(1).map((issue) => `<li>${escapeHtml(issue)}</li>`).join('')}</ul></details>` : ''}
        </div>`;
      }).join('')}</div>
      <div class="finale-prerequisites">${progress.remaining
        ? `<span>${icon('lock', 15)} Submission opens after ${progress.remaining} more ${progress.remaining === 1 ? 'lesson' : 'lessons'}.</span>
          <a class="source-link" href="${lessonHref(progress.next)}">Continue campaign ${icon('arrow', 14)}</a>`
        : `<span>${icon(listened ? 'check' : 'headphones', 15)} ${listened ? 'Full score auditioned' : 'Listen through the full score before submitting.'}</span>`}
      </div>
      <button type="button" class="button primary full" data-action="finale-review">${icon('check', 16)} Review composition</button>
      <button type="button" class="button full finale-submit" data-action="finale-submit" ${canSubmit ? '' : 'disabled'}>
        ${icon('trophy', 16)} ${draft.submitted ? 'Composition submitted' : 'Submit composition'}
      </button>
    </section>`;
  }

  function exportCard() {
    const ready = audible();
    return `<section class="panel experiment-panel export-score-panel">
      <div class="theory-label">${icon('download', 15)} EXPORT</div><h2>Take your score with you</h2>
      <div class="score-exports">${Object.entries(formats).map(([extension, [name, description]]) => `
        <button type="button" class="button" data-action="finale-export" data-value="${extension}" aria-label="Export ${name}" ${exporting || !ready ? 'disabled' : ''}>
          <span><strong>${exporting === extension ? 'Rendering…' : name}</strong><small>${description}</small></span>${icon('download', 16)}
        </button>`).join('')}</div>
      ${lastExport ? `<p class="export-status" role="status">${formats[lastExport.format][0]} ready${lastExport.duration ? ' · ' + lastExport.duration.toFixed(2) + ' s' : ''}</p>
        <a class="source-link" href="${lastExport.url}" download="${escapeHtml(lastExport.filename)}">Download last export ${icon('download', 13)}</a>` : ''}
    </section>`;
  }

  function view() {
    return `${hero('studio', {
      name: 'Final Composition', module: 'Campaign Capstone',
      description: 'Write independent voices, choose their instruments, and make a theme worth returning to.',
    })}<div class="lab-layout">
      <div class="lab-main">${timeline()}${writeTheme()}${arrange()}</div>
      <aside class="lab-aside">${jury()}${exportCard()}</aside>
    </div>`;
  }

  function updateDraft() {
    revision++;
    player.stop();
    draft.submitted = false;
    review = null;
    listened = false;
    if (lastExport) URL.revokeObjectURL(lastExport.url);
    lastExport = null;
    app.commit();
    app.refresh();
  }

  async function exportScore(format) {
    if (exporting || !formats[format] || !audible()) return;
    const current = revision;
    const title = draft.title;
    const bpm = draft.bpm;
    const composed = arrangement(layout());
    exporting = format;
    app.refresh();
    try {
      let result;
      if (format === 'wav') {
        const plan = planComposition(composed, bpm);
        result = await renderWav(plan.duration + .35, title, (context, bus) => scheduleScore(context, bus, .02, plan));
      } else {
        const blob = format === 'mid' ? encodeMidi(composed, title, bpm)
          : format === 'pdf' ? await sheetPdf(composed, title, bpm)
          : new Blob([musicXml(composed, title, bpm)], { type: 'application/vnd.recordare.musicxml+xml' });
        result = downloadFile(blob, title, format);
      }
      if (current === revision) {
        if (lastExport) URL.revokeObjectURL(lastExport.url);
        lastExport = { ...result, format };
      } else {
        setTimeout(() => URL.revokeObjectURL(result.url), 1500);
      }
      app.notify(formats[format][0] + ' export ready');
    } finally {
      exporting = '';
      if (app.isActivity('finale')) app.refresh();
    }
  }

  function action(name, value, element, event) {
    if (name.startsWith('score-')) return editor.action(name, value, element);
    switch (name) {
      case 'finale-play': return play();
      case 'finale-play-theme': return play(value);
      case 'finale-solo': return player.play('solo-' + value, score(layout(), Number(value)));
      case 'finale-title':
        draft.title = value.trim() || 'Untitled composition';
        element.value = draft.title;
        return app.commit();
      case 'finale-theme': theme = value; return app.refresh();
      case 'finale-form':
        draft.form = value;
        if (!themeKeys().includes(theme)) theme = 'A';
        break;
      case 'finale-tempo': draft.bpm = Number(value); break;
      case 'finale-slot': layout()[Number(element.dataset.value)] = value; break;
      case 'finale-instrument':
      case 'finale-level':
      case 'finale-octave':
        if (!editEnsemble(draft.ensemble, name.slice('finale-'.length), value, element, event)) return;
        break;
      case 'finale-import-voices':
        return editor.replaceNotes(sectionFromLines(COUNTERPOINT_STUDIES.consonance.lower, campaign.counterpoint.consonance, RHYTHM_PROFILES.even.beats).notes);
      case 'finale-import-ensemble': draft.ensemble = structuredClone(campaign.orchestration.balance); break;
      case 'finale-review': review = reviewFinale(draft); return app.refresh();
      case 'finale-submit':
        if (!listened || campaignProgress(app.hasAward).remaining) return;
        review = reviewFinale(draft);
        if (review.every(({ issues }) => issues.length === 0)) {
          draft.submitted = true;
          app.commit();
          if (!app.award('campaign-finale')) app.notify('Revised composition submitted');
        }
        return app.refresh();
      case 'finale-export': return exportScore(value);
      default: return;
    }
    updateDraft();
  }

  return { view, action, space: () => play(), stop: player.stop, afterRender: () => { editor.afterRender(); player.paint(); } };
}
