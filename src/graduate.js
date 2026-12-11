import { audioTime } from './audio.js';
import {
  arrangementAudio, gridAudio, hasArrangementAudio, listeningAudio, optionAudio, pitchAudio, processingAudio, timingAudio, writingAudio,
} from './graduate-audio.js';
import { GRADUATE_MISSIONS, GRADUATE_TRACKS } from './graduate-courses.js';
import {
  createGraduateSession, evaluateGraduate, graduateHref, graduateProgress, graduateRoute, graduateSessionHref, graduateSessionRoute,
  graduateStars, initGraduateMission, nextGraduate, nextGraduateSession, pulses,
} from './graduate-model.js';
import {
  actionButton, arrangePanel, dialFigure, dialLabel, dialPanel, earPanel, rhythmPanel, tapPanel, timecode, wheelPanel, writingPanel,
} from './graduate-panels.js';
import { icon, hero } from './ui.js';

export const GRADUATE = { name: '研究生研修', color: '#c8abff', hue: 149 };
const typeNames = { grid: '节奏编程', arrange: '组合工作台', wheel: '音高几何', dial: '参数实验', ear: 'ABX 听辨', tap: '实时击拍', write: '音符写作' };
const typeIcons = { grid: 'grid', arrange: 'layers', wheel: 'circle', dial: 'studio', ear: 'headphones', tap: 'timer', write: 'pitch' };

function stars(value) {
  return '<span class="grad-stars" aria-label="' + value + ' 星"><b>' + '★'.repeat(value) +
    '</b><i aria-hidden="true">' + '★'.repeat(3 - value) + '</i></span>';
}

function trackSummary(track, records) {
  return track.missions.reduce((count, { id }) => count + Number(Boolean(records[id])), 0);
}

function trackMap(records) {
  return GRADUATE_TRACKS.map((track) => {
    const complete = trackSummary(track, records);
    return '<a class="grad-track-card panel" href="' + graduateHref(track) + '" style="--track:' + track.color + '">' +
      '<div class="grad-track-top"><span class="grad-track-icon">' + icon(track.icon, 20) + '</span><small>' + complete + '/' +
      track.missions.length + '</small></div><h3>' + track.title + '</h3><p>' +
      track.missions.slice(0, 2).map(({ concept }) => concept.split(' · ')[0]).join(' · ') + '</p>' +
      '<div class="grad-track-bottom"><span class="grad-track-meter" aria-hidden="true">' +
      track.missions.map(({ id }) => '<i class="' + (records[id] ? 'done' : '') + '"></i>').join('') +
      '</span>' + icon('arrow', 16) + '</div></a>';
  }).join('');
}

function references(track) {
  return '<details class="grad-references"><summary>课程参考与覆盖范围</summary><p>沿着课程地图可练到同类培养方向的代表性技能。' +
    '各院校的研究专题与专修要求不同。关卡使用原创、合成或明确标注的模拟材料。</p><ul>' +
    [...new Map((track ? [track] : GRADUATE_TRACKS).flatMap(({ sources }) => sources)).entries()].map(([label, href]) =>
      '<li><a href="' + href + '" target="_blank" rel="noreferrer">' + label + ' ' + icon('upRight', 12) + '</a></li>').join('') +
    '</ul></details>';
}

function hud({ completed, stars: earned }) {
  const total = GRADUATE_MISSIONS.length;
  return '<div class="grad-dashboard"><div><span>' + icon('check', 16) + ' 已通关</span><strong>' + completed +
    '<small> / ' + total + '</small></strong></div><div><span>' + icon('zap', 16) + ' 星级</span><strong>' + earned +
    '<small> / ' + total * 3 + '</small></strong></div></div>';
}

function overview(progress) {
  const stat = graduateProgress(progress.records);
  const next = nextGraduate(progress);
  return hero('graduation', {
    ...GRADUATE,
    module: 'OVERTONE · GRADUATE STUDIES',
    description: '从听辨一条声部，到为短片配乐、设计实验和交付作品。',
    heroClass: 'grad-hero',
    actions: '<div class="grad-hero-actions">' + (next ?
      '<a href="' + graduateHref(next.track, next.mission) + '" class="button primary">' + icon('play', 17) +
        (progress.last ? '继续研修' : '开始第一关') + ' ' + icon('arrow', 16) + '</a><span>' + next.mission.title + '</span>' :
      '<a href="#studio/finale" class="button primary">' + icon('trophy', 17) + '进入终章作曲</a>') + '</div>',
    aside: hud(stat),
  }) + '<a class="grad-capstone grad-session-card panel" href="' + graduateSessionHref() +
  '"><span class="grad-track-icon">' + icon('zap', 22) + '</span><span><strong>跨专业试演</strong>' +
  '<small>连续完成四种任务，优先练习尚未掌握的技能。</small></span>' + icon('arrow', 19) + '</a>' +
  '<div class="grad-section-head"><h2>研修路线</h2><span>' + GRADUATE_TRACKS.length + ' 个方向 · ' +
  GRADUATE_MISSIONS.length + ' 个可玩任务</span></div><div class="grad-track-grid">' + trackMap(progress.records) +
  '</div><a class="grad-capstone panel" href="#studio/finale"><span class="grad-track-icon">' + icon('trophy', 23) + '</span>' +
  '<span><strong>终章作曲工作室</strong><small>把声部、配器与曲式合进一份作品。导出 WAV、MIDI、PDF 或 MusicXML。</small></span>' +
  icon('arrow', 19) + '</a>' + references();
}

function sessionPage(session) {
  const upcoming = nextGraduateSession(session);
  const completed = !!session && !upcoming;
  const names = ['听觉与节奏', '写作与分析', '制作与技术', '研究与实践'];
  const stages = names.map((name, index) => {
    const id = session?.queue[index];
    const { track, mission } = graduateSessionRoute(session, id);
    const label = mission?.title ?? name;
    const score = id ? session.scores[id] : 0;
    return '<li class="panel"><span class="grad-mission-icon">' + icon(typeIcons[mission?.type] ?? 'flag', 20) +
      '</span><div><small>' + (mission ? name : '第 ' + (index + 1) + ' 关') + '</small><h2>' + label +
      '</h2></div>' + (score ? stars(score) : (mission ? '<span>' + track.title + '</span>' : '')) + '</li>';
  }).join('');
  return '<nav class="grad-breadcrumb" aria-label="研修导航"><a href="#graduate">' + icon('route', 16) +
    '研修路线</a>' + icon('chevron', 13) + '<span>跨专业试演</span></nav><header class="grad-track-header"><span class="grad-track-icon">' +
    icon('zap', 30) + '</span><div><h1>跨专业试演</h1><p>' + (completed ? '试演完成 · ' + graduateProgress(session.scores).stars +
      ' / 12 星' : '听、写、调、判断。连续完成四关。') + '</p></div></header>' +
    '<ol class="grad-track-missions grad-session-stages">' + stages + '</ol><div class="grad-submit grad-session-actions">' +
    (upcoming ? '<a class="button primary" href="' + graduateSessionHref(upcoming) + '">' + icon('play', 16) + '继续试演</a>' :
      actionButton('grad-session-start', 'start', completed ? '开始新一轮' : '开始试演', '', 'play', 'primary')) +
    (completed ? '<a class="button" href="#studio/finale">' + icon('trophy', 16) + '进入终章作曲工作室</a>' : '') + '</div>';
}

function trackPage(track, records) {
  const complete = trackSummary(track, records);
  const recommended = track.missions.find(({ id }) => !records[id]);
  return '<nav class="grad-breadcrumb" aria-label="研修导航"><a href="#graduate">' + icon('route', 16) +
    '研修路线</a> ' + icon('chevron', 13) + ' <span>' + track.title + '</span></nav>' +
    '<header class="grad-track-header"><span class="grad-track-icon">' + icon(track.icon, 34) + '</span><div><h1>' + track.title +
    '</h1><p>' + complete + ' / ' + track.missions.length + ' 关已通关</p></div></header>' +
    '<ol class="grad-track-missions">' + track.missions.map((mission) => '<li><a class="panel" href="' +
      graduateHref(track, mission) + '"><span class="grad-mission-icon">' + icon(typeIcons[mission.type], 21) +
      '</span><div><h2>' + mission.title + '</h2><p>' + mission.concept + '</p></div><span class="grad-mission-status">' +
      (records[mission.id] ? stars(records[mission.id]) : recommended === mission ? '推荐下一关' : typeNames[mission.type]) +
      '</span>' + icon('chevron', 16) + '</a></li>').join('') + '</ol>' + references(track);
}

function renderFeedback(mission, state) {
  const result = state.result;
  if (!result) return '';
  const gradedStars = graduateStars(result, state);
  const skillCheck = result.checks?.map(({ label, pass, note }) => '<span class="' + (pass ? 'hit' : 'miss') + '">' +
    icon(pass ? 'check' : 'x', 14) + label + (note ? ' · ' + note : '') + '</span>').join('') ?? '';
  const clockCheck = result.hits?.map((error, index) => '<span class="' + (error === null ? 'miss' : 'hit') +
    '">第 ' + (index + 1) + ' 击 ' + (error === null ? '漏拍' : (error > 0 ? '+' : '') + error + ' ms') + '</span>').join('') ?? '';
  const listening = result.total ? '<p>听辨命中 ' + result.correct + ' / ' + result.total + '。</p>' : '';
  return '<div class="grad-feedback ' + (result.passed ? 'success' : 'partial') + '" role="status"><div><strong>' +
    (result.passed ? icon('check', 18) + ' 任务完成' : icon('info', 18) + ' 再调整一下') + '</strong>' +
    (result.passed ? stars(gradedStars) : '') + '</div>' +
    (skillCheck || clockCheck ? '<div class="grad-checks">' + skillCheck + clockCheck + '</div>' : '') +
    (result.hits ? '<p>平均绝对误差 ' + (result.average === null ? '—' : result.average + ' ms') + ' · 多击 ' + result.extra + ' 次</p>' : '') +
    listening + (result.passed ? '<p>' + mission.takeaway + '</p>' : '') + '</div>';
}

function controlsFor(mission, state, track, session) {
  const at = track.missions.indexOf(mission);
  const next = track.missions[at + 1];
  const pending = nextGraduateSession(session);
  if (state.result?.passed) return '<div class="grad-submit">' +
    '<a class="button primary" href="' + (session ? graduateSessionHref(pending) : graduateHref(track, next)) + '">' +
    (session ? (pending ? '试演下一关' : '查看试演成绩') : (next ? '下一关 · ' + next.title : '返回路线')) + ' ' + icon('arrow', 17) + '</a>' +
    actionButton('grad-reset', 'reset', '重新挑战', '', 'reset') + '</div>';
  const manual = mission.type !== 'tap' && mission.type !== 'ear';
  const incomplete = mission.type === 'arrange' && state.slots.includes(null);
  return '<div class="grad-submit">' +
    (manual ? actionButton('grad-submit', 'submit', state.result ? '重新检验' : '检验任务', incomplete ? 'disabled' : '', 'flag', 'primary') : '') +
    (state.result && !manual ? actionButton('grad-reset', 'reset', '再来一轮', '', 'reset', 'primary') : '') +
    '</div>';
}

function missionPage(track, mission, state, playing, records, session) {
  const views = {
    grid: () => rhythmPanel(mission, state, playing),
    arrange: () => arrangePanel(mission, state, playing, hasArrangementAudio(mission)),
    wheel: () => wheelPanel(mission, state, playing),
    dial: () => dialPanel(mission, state, playing, Boolean(processingAudio(mission, state, 'mine'))),
    ear: () => earPanel(state, playing),
    tap: () => tapPanel(mission, state, playing),
    write: () => writingPanel(mission, state, playing),
  };
  const itinerary = session ? session.queue.map((id) => graduateSessionRoute(session, id).mission) : track.missions;
  const scores = session?.scores ?? records;
  return '<nav class="grad-breadcrumb" aria-label="研修导航"><a href="#graduate">' + icon('route', 16) + '研修路线</a>' +
    icon('chevron', 13) + '<a href="' + (session ? graduateSessionHref() : graduateHref(track)) + '">' +
    (session ? '跨专业试演' : track.title) + '</a></nav>' +
    '<header class="grad-mission-header"><div><p>' + mission.concept + '</p><h1>' + mission.title + '</h1></div>' +
    '<span>' + icon(typeIcons[mission.type], 17) + ' ' + typeNames[mission.type] + '</span></header>' +
    '<div class="grad-mission-layout"><section class="grad-playfield panel" aria-label="' + typeNames[mission.type] + '">' +
    '<div class="grad-brief">' + icon('flag', 18) + '<p>' + mission.brief + '</p></div>' +
    views[mission.type]() + renderFeedback(mission, state) + controlsFor(mission, state, track, session) + '</section>' +
    '<aside class="grad-coach panel"><div class="grad-coach-title"><h2>' + (session ? '本轮试演' : track.title) + '</h2>' +
    '<span>' + (itinerary.indexOf(mission) + 1) + ' / ' + itinerary.length + '</span></div>' +
    '<ol>' + itinerary.map((item) => {
      const url = session ? graduateSessionHref(item.id) : graduateHref(track, item);
      return '<li><a href="' + url + '" ' + (item === mission ? 'aria-current="page"' : '') + '><span>' + item.title + '</span>' +
        (scores[item.id] ? stars(scores[item.id]) : icon(item === mission ? 'play' : 'chevron', 14)) + '</a></li>';
    }).join('') + '</ol><div class="grad-hint">' +
    (state.hinted ? '<p>' + mission.hint + '</p>' :
      actionButton('grad-hint', 'hint', '查看提示', 'aria-describedby="grad-hint-cost"', 'help') +
      '<small id="grad-hint-cost">使用提示会少一颗星</small>') + '</div></aside></div>';
}

export function createGraduate(app) {
  const progress = app.prefs.graduate;
  let track;
  let mission;
  let inSession = false;
  let state;
  let playing;
  let frame;
  let generation = 0;
  const field = () => document.querySelector('.grad-playfield');

  function stop() {
    generation++;
    cancelAnimationFrame(frame);
    playing = null;
    app.sound.stopPreview();
  }

  function enter(activity) {
    const [path, id] = activity?.split('/') ?? [];
    inSession = path === 'session';
    ({ track, mission } = inSession ? graduateSessionRoute(progress.session, id) : graduateRoute(path, id));
    state = initGraduateMission(mission);
    if (mission && progress.last !== mission.id) {
      progress.last = mission.id;
      app.commit();
    }
  }

  function finish() {
    state.attempts++;
    state.result = evaluateGraduate(mission, state);
    const value = graduateStars(state.result, state);
    if (inSession && value > (progress.session.scores[mission.id] ?? 0)) {
      progress.session.scores[mission.id] = value;
      app.commit();
    }
    if (value > (progress.records[mission.id] ?? 0)) {
      progress.records[mission.id] = value;
      app.commit();
      app.award('grad-' + mission.id);
    }
    app.refresh();
  }

  function paint(seconds, recording) {
    const element = field();
    if (!element) return;
    if (recording.count) {
      const index = Math.floor((seconds - (recording.offset ?? 0)) / recording.step);
      element.querySelectorAll('[data-grad-step]').forEach((step) =>
        step.classList.toggle('playing', index >= 0 && +step.dataset.gradStep === index % recording.count));
    }
    if (recording.events) {
      element.querySelector('[data-grad-earlight]')?.classList.toggle('active',
        recording.events.some((offset) => seconds >= offset && seconds - offset < .14));
    }
    if (mission.type === 'tap') {
      const bar = Math.max(0, Math.floor(seconds / recording.step / recording.count));
      const message = bar ? '击拍小节 ' + Math.min(2, bar) + ' / 2 · ' + state.taps.length + ' 次' : '预备小节 · 先听';
      const label = element.querySelector('[data-grad-tap-status]');
      if (label.textContent !== message) label.textContent = message;
    }
    if (mission.instrument === 'picture') {
      const film = element.querySelector('[data-grad-film]');
      const videoTime = Math.max(0, Math.min(8, seconds));
      const zone = videoTime >= 6 ? 2 : videoTime >= 2.5 ? 1 : 0;
      film.style.setProperty('--film-progress', videoTime / 8 * 100 + '%');
      film.dataset.zone = zone;
      film.querySelector('[data-grad-clock]').textContent = timecode(Math.floor(videoTime * 24));
      film.querySelector('[data-grad-shot]').textContent = ['靠近信号站', '开门', '切到山谷'][zone];
    }
  }

  async function play(mode, recording) {
    if (!recording) return;
    if (playing?.mode === mode) {
      stop();
      app.refresh();
      return;
    }
    stop();
    const version = generation;
    playing = { mode, start: null };
    app.refresh();
    if (mode === 'timing') field()?.querySelector('[data-action="grad-tap"]')?.focus({ preventScroll: true });
    try {
      const start = await app.sound.preview(recording.play, recording.duration, () => version === generation);
      if (start === undefined || version !== generation) return;
      playing.start = start;
      const animate = () => {
        if (version !== generation) return;
        const seconds = audioTime(app.sound.context) - start;
        if (seconds >= recording.duration) {
          playing = null;
          if (mission.type === 'tap') finish();
          else {
            if (mission.type === 'ear') state.heard.add(mode);
            app.refresh();
          }
          return;
        }
        paint(seconds, recording);
        frame = requestAnimationFrame(animate);
      };
      frame = requestAnimationFrame(animate);
    } catch (error) {
      if (version === generation) {
        stop();
        app.refresh();
        throw error;
      }
    }
  }

  function playMode(mode) {
    switch (mission.type) {
      case 'grid': return play(mode, gridAudio(mission, state, mode === 'reference'));
      case 'arrange': return play(mode, arrangementAudio(mission, state, mode));
      case 'wheel': return play(mode, pitchAudio(mode === 'reference' ? mission.source : state.pitches));
      case 'dial': return play(mode, processingAudio(mission, state, mode));
      case 'write': return play(mode, writingAudio(mission, state, mode === 'reference'));
      case 'ear': {
        const round = state.rounds[state.answers.length];
        if (round && !state.reveal) return play(mode, listeningAudio(round, mode));
        return;
      }
    }
  }

  function beginTap() {
    if (playing?.mode === 'timing') {
      stop();
      state.taps = [];
      app.refresh();
    } else {
      state.taps = [];
      state.result = null;
      return play('timing', timingAudio(mission));
    }
  }

  function tap() {
    if (playing?.mode !== 'timing' || playing.start === null) return;
    const time = audioTime(app.sound.context) - playing.start;
    if (time >= mission.beat * pulses(mission.groups) - .155) state.taps.push(time);
  }

  function invalidate() {
    state.result = null;
  }

  function updateDial(control, index) {
    const showFeedback = Boolean(state.result);
    invalidate();
    state.values[index] = control.valueAsNumber;
    if (playing) {
      const active = field().querySelector('[data-action="grad-play"][aria-pressed="true"]');
      stop();
      active?.setAttribute('aria-pressed', 'false');
      if (active) {
        const label = active.textContent.replace(/^停止 · /, '');
        active.innerHTML = icon('play', 16) + label;
      }
    }
    if (showFeedback) {
      field().querySelector('.grad-feedback')?.remove();
      const submit = field().querySelector('.grad-submit');
      if (submit) submit.outerHTML = controlsFor(mission, state, track, inSession ? progress.session : null);
    }
    const label = dialLabel(mission, state.values[index], index);
    control.setAttribute('aria-valuetext', label);
    field().querySelector('[data-grad-value="' + index + '"]').textContent = label;
    field().querySelector('[data-grad-figure]').innerHTML = dialFigure(mission, state);
  }

  function action(name, value, element) {
    if (name === 'grad-session-start' && inSession && !mission && !nextGraduateSession(progress.session)) {
      progress.session = createGraduateSession(progress.records);
      app.commit();
      location.hash = graduateSessionHref(nextGraduateSession(progress.session));
      return;
    }
    if (!mission) return;
    switch (name) {
      case 'grad-play': return playMode(value);
      case 'grad-run-tap': return beginTap();
      case 'grad-tap': return tap();
      case 'grad-submit': stop(); return finish();
      case 'grad-reset': stop(); state = initGraduateMission(mission); return app.refresh();
      case 'grad-hint': state.hinted = true; return app.refresh();
      case 'grad-dial': return updateDial(element, +element.dataset.value);
      case 'grad-cell': {
        const [row, step] = value.split('-').map(Number);
        if (mission.voices[row].fixed) return;
        const rowSteps = state.pattern[row];
        state.pattern[row] = rowSteps.includes(step) ? rowSteps.filter((item) => item !== step) : [...rowSteps, step];
        stop(); invalidate(); return app.refresh();
      }
      case 'grad-slot': {
        const [row, index] = value.split('-').map(Number);
        state.slots[row] = index;
        invalidate();
        const option = mission.slots[row].options[index];
        if (option?.notes || option?.melody) return play('option-' + value, optionAudio(mission, row, option));
        stop();
        return app.refresh();
      }
      case 'grad-pitch': {
        const pitch = +value;
        const on = state.pitches.includes(pitch);
        state.pitches = on ? state.pitches.filter((item) => item !== pitch) : [...state.pitches, pitch];
        if (!on) return selectPitch(pitch);
        stop(); invalidate(); return app.refresh();
      }
      case 'grad-note': {
        const [step, note] = value.split('-').map(Number);
        return updateLine(step, state.line[step] === note ? null : note);
      }
      case 'grad-note-select': return updateLine(+element.dataset.value, value === '' ? null : +value);
      case 'grad-answer': {
        if (state.reveal || !state.heard.has('X')) return;
        stop();
        state.answers.push(+value);
        if (state.answers.length === state.rounds.length) return finish();
        state.reveal = true;
        return app.refresh();
      }
      case 'grad-ear-next':
        state.reveal = false;
        state.heard.clear();
        return app.refresh();
    }
  }

  function selectPitch(pitch) {
    invalidate();
    return play('pitch-' + pitch, pitchAudio([pitch]));
  }

  function updateLine(step, note) {
    state.line[step] = note;
    invalidate();
    if (note !== null) return play('note-' + step + '-' + note, pitchAudio([note - 60]));
    stop();
    app.refresh();
  }

  function space() {
    if (!mission) return;
    if (mission.type === 'tap') return playing ? tap() : beginTap();
    if (['grid', 'wheel', 'write'].includes(mission.type) || (mission.type === 'arrange' && hasArrangementAudio(mission)) ||
      (mission.type === 'dial' && processingAudio(mission, state, 'mine'))) return playMode('mine');
  }

  function afterRender() {
    field()?.querySelector('[data-action="grad-tap"]')?.addEventListener('keydown', (event) => {
      if (event.code !== 'Space' || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      if (!event.repeat) tap();
    });
  }

  function view() {
    return '<div class="graduate" lang="zh-CN" style="--track:' + (track?.color ?? GRADUATE.color) + '">' +
      (mission ? missionPage(track, mission, state, playing?.mode, progress.records, inSession ? progress.session : null) :
        inSession ? sessionPage(progress.session) : track ? trackPage(track, progress.records) : overview(progress)) +
      '</div>';
  }

  return { enter, view, action, stop, space, afterRender };
}
