import { openAcademySave } from './academy-save.js';
import { ACADEMY_STUDY_DISTRICTS, createAcademyStudyMatcher } from './academy-study-filter-model.js';
import { createAcademyStudyReturnPolicy } from './academy-study-return-model.js';
import { searchMatchedAnnex } from './atlas-attached-practices.js';
import { SoundEngine } from './audio.js';
import { CAMPAIGN, createCampaign, labNavigation, lessonBanner } from './campaign.js';
import { CAMPAIGN_LESSONS, initCampaign, restoreFinaleSections } from './campaign-model.js';
import { createEar } from './ear.js';
import { createFinale } from './finale.js';
import { FIELD_STUDIES } from './field-studies.js';
import { GRADUATE_AWARDS } from './graduate-courses.js';
import { restoreGraduate } from './graduate-model.js';
import { createGraduate, GRADUATE } from './graduate.js';
import { createLibrary } from './library.js';
import { createHarmony, createPitch } from './melodic.js';
import { LESSONS, PIANO_KEYS, rhythmFromPreset } from './music.js';
import { createPhysics } from './physics.js';
import { createRhythm } from './rhythm.js';
import { createStudio, initStudio } from './studio.js';
import { escapeHtml, icon, iconButton, LABS } from './ui.js';
import { createCounterpoint, createFormWorkshop, createOrchestration } from './workshops.js';

const LEVEL_XP = 150;
const screens = { ...LABS, campaign: CAMPAIGN, graduate: GRADUATE };
const screenIcon = (id) => ({ campaign: 'route', graduate: 'graduation' })[id] ?? id;
const curriculum = {
  rhythm: LESSONS.flatMap((lesson, index) => lesson.labels.map((label, task) => ({
    key: `rhythm-${index}-${task}`, title: `${lesson.title} · ${label}`, xp: task === 2 ? 80 : 10,
  }))),
  pitch: [{ key: 'pitch-echo', title: 'Echo the phrase', xp: 60 }, { key: 'pitch-compose', title: 'Write a melody', xp: 45 }],
  harmony: [
    ...['C minor', 'G dominant seventh', 'F major first inversion', 'B diminished']
      .map((title, index) => ({ key: `harmony-${index}`, title: 'Build ' + title, xp: 30 })),
    { key: 'harmony-compose', title: 'Customize a progression', xp: 45 },
    { key: 'counterpoint-consonance', title: 'Resolve the consonance study', xp: 55 },
    { key: 'counterpoint-motion', title: 'Complete the counterpoint cadence', xp: 75 },
  ],
  physics: ['Double the pitch', 'Hear five beats', 'Find the third mode']
    .map((title, index) => ({ key: `physics-${index}`, title, xp: 40 })),
  ear: [
    ...['Intervals', 'Chords', 'Timbre', 'Rhythm'].map((title) => ({ key: `ear-${title}`, title: title + ' listening challenge', xp: 80 })),
    ...['Missing fundamental', 'Auditory masking'].map((title) => ({ key: `perception-${title}`, title, xp: 40 })),
  ],
  library: [
    ...Array.from({ length: 6 }, (_, index) => ({ key: `notation-${index}`, title: 'Staff exercise ' + (index + 1), xp: 15 })),
    ...['clave', 'aksak', 'form'].map((id, index) => ({ key: `library-listen-${id}`, title: ['Son clave', 'Aksak meter', 'Ternary form'][index], xp: 15 })),
    { key: 'library-expression', title: 'Shape the phrase', xp: 50 },
    { key: 'form-ternary', title: 'Build ternary form', xp: 55 },
    { key: 'form-rondo', title: 'Build a five-part rondo', xp: 75 },
  ],
  studio: [
    { key: 'studio-export', title: 'Export a mix', xp: 100 },
    { key: 'studio-balance', title: 'Place a part in stereo', xp: 55 },
    { key: 'orchestration-registers', title: 'Set playable registers', xp: 55 },
    { key: 'orchestration-balance', title: 'Balance the ensemble', xp: 75 },
    { key: 'campaign-finale', title: 'Submit a final composition', xp: 200 },
  ],
  graduate: GRADUATE_AWARDS,
};
const awards = Object.values(curriculum).flat();
const awardMap = new Map(awards.map((award) => [award.key, award]));
const own = (object, key) => Object.hasOwn(object, key);

function load(raw) {
  const defaults = {
    muted: false,
    earned: [],
    rhythm: { ...rhythmFromPreset('foundation'), mutes: [false, false, false, false], metronome: false, lesson: 0, visual: 'grid' },
    pitch: { root: 0, scale: 'Major', reference: 440, melody: [] },
    harmony: { root: 0, quality: 'Major', inversion: 0, progression: 'pop', custom: [] },
    physics: { mode: 'Waveform', wave: 'sine', hz: 220, amplitude: 0.78, detune: 4, harmonic: 1 },
    ear: { category: 'Intervals', experiment: 'Missing fundamental' },
    library: { dynamics: 'Steady', articulation: 'Legato', tempo: 96, example: 'clave', alternate: false },
    studio: initStudio(),
    campaign: initCampaign(),
    graduate: restoreGraduate(),
  };
  try {
    const saved = JSON.parse(raw);
    if (!saved) return defaults;
    for (const key of Object.keys(LABS)) {
      if (saved[key] && typeof saved[key] === 'object') Object.assign(defaults[key], saved[key]);
    }
    if (saved.campaign) {
      const sections = restoreFinaleSections(saved.campaign.finale?.sections, defaults.campaign.finale.sections);
      for (const key of Object.keys(defaults.campaign)) Object.assign(defaults.campaign[key], saved.campaign[key]);
      defaults.campaign.finale.sections = sections;
    }
    defaults.muted = saved.muted === true;
    defaults.graduate = restoreGraduate(saved.graduate);
    defaults.earned = Array.isArray(saved.earned) ? [...new Set(saved.earned.filter((key) => awardMap.has(key)))] : [];
  } catch {
    // Invalid saved data still permits a full play session.
  }
  return defaults;
}

const academySave = openAcademySave(() => localStorage);
const prefs = load(academySave.initialRaw);
const sound = new SoundEngine();
sound.setMuted(prefs.muted);
const sidebar = document.querySelector('#sidebar');
const matchStudies = createAcademyStudyMatcher(FIELD_STUDIES);
const studyReturnPolicy = createAcademyStudyReturnPolicy(FIELD_STUDIES, matchStudies);
const sidebarControls = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled)';
const topbar = document.querySelector('#topbar');
const saveStatus = document.querySelector('#academy-save-status');
const main = document.querySelector('#main-view');
const dialogElement = document.querySelector('#dialog');
const shell = document.querySelector('.app-shell');
const skipLink = document.querySelector('.skip-link');
const narrowDrawer = matchMedia('(max-width: 740px)');
const toast = document.querySelector('#toast');
let { route, lesson, graduateActivity } = getLocation();
let toastTimer;
let handleClose;
let restoreDialogFocus;
let drawerOpen = false;
let studyFilterComposing = false;

function getLocation() {
  const [page, activity, mission] = location.hash.slice(1).split('/');
  const route = own(screens, page) ? page : 'campaign';
  const lesson = CAMPAIGN_LESSONS.find((item) => item.lab === route && item.id === activity);
  const graduateActivity = route === 'graduate' ? [activity, mission].filter(Boolean).join('/') : undefined;
  return { route, lesson, graduateActivity };
}

function store() {
  const result = academySave.save(prefs);
  const conflict = result === 'conflict';
  const unavailable = result === 'unavailable';
  const message = conflict
    ? 'This tab stopped saving because the Academy save changed elsewhere. Keep a copy of unsaved edits before reloading. The Local save download does not include those edits.'
    : unavailable
      ? 'This tab could not save locally. Keep a copy of unsaved edits before leaving.'
      : '';
  saveStatus.toggleAttribute('data-save-conflict', conflict);
  saveStatus.toggleAttribute('data-save-unavailable', unavailable);
  if (saveStatus.textContent !== message) saveStatus.textContent = message;
}

function notify(message) {
  toast.innerHTML = `<span class="toast-icon">${icon('info', 16)}</span><span>${escapeHtml(message)}</span>`;
  toast.classList.add('shown');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('shown'), 3300);
}

function run(work) {
  Promise.resolve(work).catch((error) => {
    console.error(error);
    notify(error instanceof Error ? error.message : 'This action could not be completed.');
  });
}

const xpTotal = () => prefs.earned.reduce((sum, key) => sum + awardMap.get(key).xp, 0);
const hasAward = (key) => prefs.earned.includes(key);

function award(key) {
  if (hasAward(key)) return false;
  const item = awardMap.get(key);
  if (!item) return false;
  prefs.earned.push(key);
  store();
  renderChrome();
  notify(`+${item.xp} XP · ${item.title}`);
  return true;
}

function visibleStudy() {
  return sidebar.querySelector('#field-study-nav a[data-study-id]:not([hidden])');
}

function revealSidebarControl(control) {
  // Scroll the sidebar, not the document or the currently open lab.
  const navigation = control.closest('.navigation');
  const viewport = navigation.getBoundingClientRect();
  const margin = 5;
  const form = control.closest('#academy-study-filter');
  const group = form?.getBoundingClientRect();
  // On short viewports the whole filter may not fit. Keep the actual
  // control in view instead of scrolling it out to show the status line.
  const bounds = group && group.height <= viewport.height - 2 * margin
    ? group : control.getBoundingClientRect();
  if (bounds.top < viewport.top + margin) navigation.scrollTop += bounds.top - viewport.top - margin;
  else if (bounds.bottom > viewport.bottom - margin) navigation.scrollTop += bounds.bottom - viewport.bottom + margin;
}

function focusSidebarControl(control) {
  if (!control) return;
  revealSidebarControl(control);
  control.focus({ preventScroll: true });
}

function followsLinkInSameTab(event, link) {
  const target = link.getAttribute('target') || document.querySelector('base[target]')?.getAttribute('target') || '_self';
  return event.isTrusted && !event.defaultPrevented && event.button === 0 &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
    target.toLowerCase() === '_self' && !link.hasAttribute('download');
}

function replaceStudyReturnState(nextState) {
  if (nextState === undefined) return;
  try {
    // Same history entry and address only; failure must not interfere with the link.
    history.replaceState(nextState, '');
  } catch {
    // Some browser contexts restrict History state writes.
  }
}

function clearStudyReturn() {
  replaceStudyReturnState(studyReturnPolicy.clear(history.state));
}

function installStudyFilter() {
  const form = sidebar.querySelector('#academy-study-filter');
  const query = form.querySelector('#academy-study-filter-query');
  const clear = form.querySelector('#academy-study-filter-clear');
  const district = form.querySelector('#academy-study-filter-district');
  const status = form.querySelector('#academy-study-filter-status');
  const districtHelp = form.querySelector('#academy-study-filter-district-help');
  const directory = sidebar.querySelector('#field-study-nav');
  const entries = [...directory.querySelectorAll('a[data-study-id]')];
  let previousQuery;
  let previousDistrict;
  let enterPending = false;
  let imeEnter = false;
  let displayedElective;

  function filter({ invalidateReturn = true } = {}) {
    // A select change must not accidentally commit in-progress IME text.
    const phrase = studyFilterComposing ? previousQuery ?? '' : query.value;
    if (phrase === previousQuery && district.value === previousDistrict) return;
    if (invalidateReturn && previousQuery !== undefined) clearStudyReturn();
    previousQuery = phrase;
    previousDistrict = district.value;
    const { active, ids } = matchStudies(previousQuery, previousDistrict);
    const elective = searchMatchedAnnex(phrase);
    if (displayedElective) displayedElective.hidden = true;
    displayedElective = undefined;
    for (const entry of entries) {
      const hide = active && !ids.has(entry.dataset.studyId);
      if (entry.hidden !== hide) entry.hidden = hide;
      if (!hide && elective?.roomId === entry.dataset.studyId) {
        displayedElective = entry.querySelector('[data-study-elective]');
        if (!displayedElective) {
          displayedElective = document.createElement('small');
          displayedElective.dataset.studyElective = '';
          entry.querySelector('span[lang]').append(displayedElective);
        }
        // A room can match multiple exact annex phrases; refresh the caption
        // even when the prior result used the same existing room node.
        displayedElective.textContent = '室内选练：' + elective.title;
        displayedElective.hidden = false;
      }
    }
    form.toggleAttribute('data-filter-active', active);
    clear.hidden = !previousQuery;
    const message = ids.size ? `${ids.size} of ${entries.length} field studies` : 'No field studies found.';
    if (status.textContent !== message) status.textContent = message;
    districtHelp.hidden = previousDistrict === 'all' || ids.size !== 0;
    if (form.contains(document.activeElement)) revealSidebarControl(document.activeElement);
  }

  form.addEventListener('focusin', ({ target }) => {
    revealSidebarControl(target);
    // A native Tab scroll may happen after focusin. Recheck visibility after
    // that browser work, without moving focus or touching the page scroller.
    requestAnimationFrame(() => {
      if (document.activeElement === target) revealSidebarControl(target);
    });
  });
  district.addEventListener('change', () => filter());
  query.addEventListener('input', (event) => {
    if (!studyFilterComposing && !event.isComposing) filter();
  });
  query.addEventListener('compositionstart', () => { studyFilterComposing = true; });
  query.addEventListener('compositionend', () => {
    studyFilterComposing = false;
    filter();
  });
  query.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    if (studyFilterComposing || event.isComposing || event.keyCode === 229) {
      imeEnter = true;
      return;
    }
    event.preventDefault();
    if (!event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey && !imeEnter) enterPending = true;
  });
  query.addEventListener('keyup', (event) => {
    if (event.key !== 'Enter') return;
    const shouldFocus = enterPending && !imeEnter && !studyFilterComposing && !event.isComposing;
    enterPending = imeEnter = false;
    // Wait until release so key-repeat cannot activate the newly focused link.
    if (shouldFocus) {
      event.preventDefault();
      focusSidebarControl(visibleStudy());
    }
  });
  query.addEventListener('blur', () => { enterPending = imeEnter = false; });
  form.addEventListener('submit', (event) => {
    // A platform may fire a submit from an on-screen keyboard without a key event.
    event.preventDefault();
    if (document.activeElement !== district && !studyFilterComposing && !imeEnter && !enterPending) focusSidebarControl(visibleStudy());
  });
  clear.addEventListener('click', () => {
    query.value = '';
    focusSidebarControl(query);
    filter();
  });
  directory.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-study-id]');
    if (!link || link.hidden || sidebar.inert || !followsLinkInSameTab(event, link)) return;
    replaceStudyReturnState(studyReturnPolicy.capture(history.state, {
      academyHref: location.href,
      destinationHref: link.href,
      studyId: link.dataset.studyId,
      query: previousQuery,
      district: previousDistrict,
    }));
  });

  window.addEventListener('pageshow', (event) => {
    if (!event.isTrusted) return;
    const navigationType = performance.getEntriesByType('navigation')[0]?.type;
    if (!event.persisted && navigationType !== 'back_forward') {
      clearStudyReturn();
      return;
    }
    const academyHref = location.href;
    if (!studyReturnPolicy.restore(history.state, academyHref)) return;

    // Let the browser finish restoring persisted form/scroll state first.
    // Do not take focus from someone who has already started interacting.
    const guard = new AbortController();
    let interacted = false;
    const cancel = input => { if (input.isTrusted) interacted = true; };
    for (const type of ['pointerdown', 'keydown', 'click', 'input', 'change']) {
      document.addEventListener(type, cancel, { capture: true, signal: guard.signal });
    }
    setTimeout(() => {
      guard.abort();
      if (interacted || location.href !== academyHref) return;
      const restored = studyReturnPolicy.restore(history.state, academyHref);
      if (!restored) return;
      const link = entries.find(entry => entry.dataset.studyId === restored.studyId);
      if (!link) return;
      studyFilterComposing = false;
      query.value = restored.query;
      district.value = restored.district;
      filter({ invalidateReturn: false });
      if (link.hidden) return;
      if (narrowDrawer.matches && !drawerOpen) setDrawer(true, false);
      focusSidebarControl(link);
      requestAnimationFrame(() => {
        if (document.activeElement === link) revealSidebarControl(link);
      });
    }, 0);
  });
  filter();
}

function renderChrome() {
  const xp = xpTotal();
  const level = Math.floor(xp / LEVEL_XP) + 1;
  const xpInLevel = xp % LEVEL_XP;
  const ranks = ['Apprentice', 'Beatmaker', 'Player', 'Arranger', 'Producer', 'Sound Designer'];
  const navItem = (key) => `<a class="nav-item ${route === key ? 'selected' : ''}" href="#${key}" ${route === key ? 'aria-current="page"' : ''}>
    ${icon(screenIcon(key), 18)}<span ${key === 'graduate' ? 'lang="zh-CN"' : ''}>${screens[key].name}</span>${route === key ? '<i></i>' : ''}</a>`;

  const rank = `<span class="rank-head"><span class="rank-icon">${icon('zap', 16)}</span><span><small>LEVEL ${String(level).padStart(2, '0')}</small><strong>${ranks[Math.min(level - 1, ranks.length - 1)]}</strong></span>${icon('chevron', 15)}</span>
        <span class="xp-track"><i style="width:${xpInLevel / LEVEL_XP * 100}%"></i></span>
        <span class="xp-caption"><b>${xpInLevel}</b> / ${LEVEL_XP} XP</span>`;

  if (!sidebar.querySelector('#academy-study-filter')) {
    sidebar.innerHTML = `${iconButton('nav-hide', 'x', 'Close navigation', 'drawer-close')}<a href="#campaign" class="brand" aria-label="Overtone Music Academy">
      <img src="./assets/overtone.svg" alt="" width="36" height="36">
      <div><strong>OVERTONE</strong><span>MUSIC ACADEMY</span></div>
    </a>
    <nav class="navigation" aria-label="Academy routes">
      <div class="nav-group campaign-nav">
        <button type="button" class="nav-item nav-study-find" data-action="nav-find-studies" aria-controls="academy-study-filter-query">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/></svg><span>Search 3D Field Studies</span>
        </button>
        ${navItem('campaign')}${navItem('graduate')}
        <button type="button" class="nav-item nav-study-jump" data-action="nav-jump-studies" aria-controls="field-study-nav">
          ${icon('down', 18)}<span>Jump to 3D Field Studies</span>
        </button>
      </div>
      <div class="nav-group create-group"><h2>WORKSPACE</h2>${navItem('studio')}
        <a class="nav-item" href="./portable-save.html">${icon('save', 18)}<span>Local save</span></a>
        <a class="nav-item" href="./assets/third-party-audio.html">${icon('info', 18)}<span>Audio credits</span></a>
      </div>
      <div class="nav-group">
        <h2>LEARNING LABS</h2>
        ${['rhythm', 'pitch', 'harmony', 'physics', 'ear', 'library'].map(navItem).join('')}
      </div>
      <form id="academy-study-filter" role="search" aria-labelledby="academy-study-filter-label">
        <label id="academy-study-filter-label" for="academy-study-filter-query">Find a 3D field study</label>
        <div class="academy-study-filter-controls">
          <input id="academy-study-filter-query" type="search" placeholder="Name or topic" maxlength="120" autocomplete="off" aria-controls="field-study-nav" aria-describedby="academy-study-filter-status">
          <button type="button" id="academy-study-filter-clear" hidden>Clear</button>
        </div>
        <label for="academy-study-filter-district">Field study district</label>
        <select id="academy-study-filter-district" aria-controls="field-study-nav" aria-describedby="academy-study-filter-status">
          ${ACADEMY_STUDY_DISTRICTS.map(({ id, label }) => `<option value="${escapeHtml(id)}">${escapeHtml(label)}</option>`).join('')}
        </select>
        <p id="academy-study-filter-status" role="status"></p>
        <p id="academy-study-filter-district-help" class="academy-study-filter-hint" hidden>Try clearing the search or choosing All districts.</p>
      </form>
      <div id="field-study-nav" class="nav-group study-group">
        <h2>3D FIELD STUDIES</h2>
        ${FIELD_STUDIES.map(({ id, file, title, icon: glyph }) => `<a class="nav-item" data-study-id="${escapeHtml(id)}" href="./${escapeHtml(file)}">${icon(glyph, 18)}<span lang="zh-CN">${escapeHtml(title)}</span></a>`).join('')}
      </div>
    </nav>
    <div class="sidebar-bottom">
      <button type="button" class="rank-card" data-action="open-progress" aria-label="View progress, level ${level}">
        ${rank}
      </button>
      <button type="button" class="shortcut-button" data-action="open-help">${icon('keyboard', 17)} <span>Shortcuts</span> <kbd>?</kbd></button>
    </div>`;
    installStudyFilter();
  } else {
    // Leave the filter and its links mounted: route/progress renders must not
    // reset a draft search, native text selection, focus or an IME composition.
    for (const link of sidebar.querySelectorAll('.navigation a.nav-item[href^="#"]')) {
      const selected = link.getAttribute('href') === `#${route}`;
      if (selected === link.classList.contains('selected')) continue;
      link.classList.toggle('selected', selected);
      if (selected) {
        link.setAttribute('aria-current', 'page');
        link.append(document.createElement('i'));
      } else {
        link.removeAttribute('aria-current');
        link.querySelector('i')?.remove();
      }
    }
    const rankCard = sidebar.querySelector('.rank-card');
    rankCard.setAttribute('aria-label', `View progress, level ${level}`);
    rankCard.innerHTML = rank;
  }

  topbar.innerHTML = `<div class="breadcrumbs">
      ${iconButton('nav-toggle', 'menu', 'Open navigation', 'mobile-nav-button', `aria-expanded="${drawerOpen}" aria-controls="sidebar"`)}
      <span class="crumb-home">${lesson ? screens[route].name : 'Academy'}</span>${icon('chevron', 13)}<strong>${lesson?.title ?? screens[route].name}</strong>
    </div>
    <div class="top-controls">
      <button type="button" class="top-sound" data-action="sound-toggle" aria-label="${prefs.muted ? 'Unmute sound' : 'Mute sound'}" title="${prefs.muted ? 'Unmute sound' : 'Mute sound'}">
        ${icon(prefs.muted ? 'muted' : 'volume', 17)} <span>Sound ${prefs.muted ? 'off' : 'on'}</span>
      </button>
      <span class="top-divider"></span>
      <button type="button" class="xp-chip" data-action="open-progress" title="View academy progress">${icon('zap', 15)} <span>${xp} XP</span></button>
    </div>`;
}

function focusDetails(element) {
  if (!element?.dataset.action) return null;
  return { action: element.dataset.action, value: element.dataset.value };
}

function restoreFocus(root, detail) {
  if (!detail) return false;
  const elements = root.querySelectorAll('[data-action]');
  const match = [...elements].find((element) => element.dataset.action === detail.action && element.dataset.value === detail.value && !element.disabled);
  if (match) match.focus({ preventScroll: true });
  return Boolean(match);
}

function refresh(keepFocus = true) {
  const active = document.activeElement;
  const previousFocus = keepFocus && main.contains(active) ? focusDetails(active) : null;
  const scrollableSelector = '.sequence-scroll, .piano-scroll, .arrangement-scroll, .score-scroll, .roll-scroll, .notation-scroll';
  const scrollPositions = new Map();
  if (keepFocus) main.querySelectorAll(scrollableSelector).forEach((content, index) => {
    scrollPositions.set(content.dataset.scrollKey ?? index, [content.scrollLeft, content.scrollTop]);
  });
  main.style.setProperty('--accent', screens[route].color);
  main.dataset.lab = route;
  main.innerHTML = activeView().view();
  main.querySelector('.hero')?.insertAdjacentHTML('afterend', labNavigation(route, lesson?.id) + lessonBanner(lesson, hasAward));
  const scrollable = main.querySelectorAll(scrollableSelector);
  scrollable.forEach((content, index) => {
    const position = scrollPositions.get(content.dataset.scrollKey ?? index);
    if (position) [content.scrollLeft, content.scrollTop] = position;
  });
  restoreFocus(main, previousFocus);
  activeView().afterRender?.();
}

function setDrawer(open, focusClose = true) {
  drawerOpen = Boolean(open && narrowDrawer.matches);
  shell.classList.toggle('drawer-open', drawerOpen);
  topbar.querySelector('[data-action="nav-toggle"]')?.setAttribute('aria-expanded', String(drawerOpen));
  for (const item of [skipLink, topbar, saveStatus, main]) if (item) item.inert = drawerOpen;
  sidebar.inert = narrowDrawer.matches && !drawerOpen;
  if (drawerOpen) {
    sidebar.setAttribute('role', 'dialog');
    sidebar.setAttribute('aria-modal', 'true');
    const navigation = sidebar.querySelector('.navigation');
    if (navigation) navigation.scrollTop = 0;
    for (const control of sidebar.querySelectorAll(sidebarControls)) {
      if (!control.hasAttribute('tabindex')) control.tabIndex = 0;
    }
    if (focusClose) sidebar.querySelector('.drawer-close')?.focus();
  } else {
    sidebar.removeAttribute('role');
    sidebar.removeAttribute('aria-modal');
  }
}

function drawerKeys(event) {
  if (!drawerOpen || dialogElement.open || event.altKey || event.ctrlKey || event.metaKey) return false;
  if (event.target.id === 'academy-study-filter-query' && (studyFilterComposing || event.isComposing || event.keyCode === 229)) return true;
  if (event.key === 'Escape') {
    event.preventDefault();
    setDrawer(false);
    topbar.querySelector('[data-action="nav-toggle"]')?.focus();
  } else if (event.key === 'Tab') {
    const targets = [...sidebar.querySelectorAll(sidebarControls)].filter(el => el.getClientRects().length);
    const first = targets[0], last = targets.at(-1),active = document.activeElement;
    if (!targets.includes(active) || (active === first && event.shiftKey) || (active === last && !event.shiftKey)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }
  return true;
}

function navigate() {
  const next = getLocation();
  const fromDrawer = drawerOpen;
  setDrawer(false);
  if (route === next.route && lesson === next.lesson && graduateActivity === next.graduateActivity) {
    if (fromDrawer) main.focus({ preventScroll: true });
    return;
  }
  closeDialog();
  activeView().stop?.();
  sound.stopPreview();
  ({ route, lesson, graduateActivity } = next);
  activeView().enter?.(graduateActivity ?? lesson?.id);
  document.title = `${lesson?.title ?? screens[route].name} — Overtone`;
  renderChrome();
  refresh(false);
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
}

function dialog(title, body, options = {}) {
  if (dialogElement.open) closeDialog();
  const opener = document.activeElement;
  restoreDialogFocus = { element: opener, detail: focusDetails(opener), withinLab: main.contains(opener) };
  handleClose = options.onClose;
  dialogElement.innerHTML = `<div class="dialog-heading"><div>${options.label ? `<div class="theory-label">${icon('flag', 14)} ${options.label}</div>` : ''}
    <h2 id="dialog-title">${title}</h2></div>${iconButton('close-dialog', 'x', 'Close dialog')}</div>
    <div class="dialog-body">${body}</div>`;
  dialogElement.showModal();
  const first = dialogElement.querySelector('.dialog-body button:not([disabled])') ?? dialogElement.querySelector('button');
  first?.focus({ preventScroll: true });
}

function updateDialog(body) {
  if (!dialogElement.open) return;
  const active = focusDetails(document.activeElement);
  const content = dialogElement.querySelector('.dialog-body');
  content.innerHTML = body;
  if (!restoreFocus(content, active)) content.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
}

function cleanDialog() {
  if (!restoreDialogFocus) return;
  const opener = restoreDialogFocus;
  const onClose = handleClose;
  restoreDialogFocus = null;
  handleClose = null;
  onClose?.();
  if (opener.element?.isConnected) opener.element.focus({ preventScroll: true });
  else restoreFocus(opener.withinLab ? main : document, opener.detail);
}

function closeDialog() {
  if (!dialogElement.open) return;
  dialogElement.close();
  cleanDialog();
}

function showProgress() {
  const xp = xpTotal();
  const level = Math.floor(xp / LEVEL_XP) + 1;
  dialog('Your Progress', `<div class="progress-total">
    <span class="rank-icon">${icon('trophy', 21)}</span><div><strong>Level ${level}</strong><span>${xp} XP earned</span></div>
    <b>${prefs.earned.length} / ${awards.length} activities</b>
  </div>
  <div class="progress-list">${Object.entries(curriculum).map(([key, tasks]) => {
    const complete = tasks.filter((task) => hasAward(task.key)).length;
    return `<a href="#${key}" class="progress-row" data-progress-link><span>${icon(screenIcon(key), 18)}${screens[key].name}</span>
      <span class="xp-track"><i style="width:${complete / tasks.length * 100}%"></i></span><b>${complete}/${tasks.length}</b>${icon('chevron', 14)}</a>`;
  }).join('')}</div>`, { label: 'Academy record' });
}

function showHelp() {
  dialog('Keyboard Shortcuts', `<div class="shortcut-list">
    <div><span>Play or stop the active loop or tone</span><kbd>Space</kbd></div>
    <div><span>Tap the beat in a timing challenge</span><kbd>Space</kbd></div>
    <div><span>Play white keys from C4 to E5</span><span><kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd> <kbd>G</kbd> <kbd>H</kbd> <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> <kbd>;</kbd></span></div>
    <div><span>Play black keys</span><span><kbd>W</kbd> <kbd>E</kbd> <kbd>T</kbd> <kbd>Y</kbd> <kbd>U</kbd> <kbd>O</kbd> <kbd>P</kbd></span></div>
    <div><span>Move a focused score note</span><span><kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd></span></div>
    <div><span>Resize a focused score note</span><span><kbd>Shift</kbd> + <kbd>←</kbd> / <kbd>→</kbd></span></div>
    <div><span>Show shortcuts</span><kbd>?</kbd></div>
    <div><span>Close a dialog</span><kbd>Esc</kbd></div>
  </div>`);
}

const app = {
  prefs, sound, refresh, commit: store, notify, run, award, hasAward, dialog, updateDialog, closeDialog,
  isLab: (id) => route === id,
  isActivity: (id) => lesson?.id === id,
};

const labs = {
  campaign: createCampaign(app),
  graduate: createGraduate(app),
  rhythm: createRhythm(app), pitch: createPitch(app), harmony: createHarmony(app), physics: createPhysics(app),
  ear: createEar(app), library: createLibrary(app), studio: createStudio(app),
};
const workshops = {
  counterpoint: createCounterpoint(app), orchestration: createOrchestration(app),
  form: createFormWorkshop(app), finale: createFinale(app),
};

function activeView() {
  return workshops[lesson?.id] ?? labs[route];
}

function action(name, value, element, event) {
  switch (name) {
    case 'sound-toggle':
      prefs.muted = !prefs.muted;
      sound.setMuted(prefs.muted);
      store();
      renderChrome();
      topbar.querySelector('[data-action="sound-toggle"]').focus({ preventScroll: true });
      return;
    case 'nav-toggle': return setDrawer(!drawerOpen);
    case 'nav-hide': setDrawer(false); return topbar.querySelector('[data-action="nav-toggle"]').focus();
    case 'nav-find-studies': return focusSidebarControl(sidebar.querySelector('#academy-study-filter-query'));
    case 'nav-jump-studies': {
      const studies = sidebar.querySelector('#field-study-nav');
      const firstRoom = visibleStudy();
      if (!firstRoom) return focusSidebarControl(sidebar.querySelector('#academy-study-filter-query'));
      // Scroll just the sidebar and move real focus, without changing the route.
      const navigation = studies.parentElement;
      navigation.scrollTop += studies.getBoundingClientRect().top - navigation.getBoundingClientRect().top;
      focusSidebarControl(firstRoom);
      return;
    }
    case 'open-progress': return showProgress();
    case 'open-help': return showHelp();
    case 'close-dialog': return closeDialog();
    default: return activeView().action?.(name, value, element, event);
  }
}

document.addEventListener('click', (event) => {
  if (event.target.closest('.skip-link')) {
    event.preventDefault();
    main.focus();
    return;
  }
  if (event.target.closest('[data-progress-link]')) closeDialog();
  const sidebarLink = event.target.closest('.sidebar a[href]');
  if (sidebarLink && followsLinkInSameTab(event, sidebarLink) && !sidebarLink.matches('#field-study-nav a[data-study-id]')) clearStudyReturn();
  if (sidebarLink && drawerOpen) {
    setDrawer(false);
    if (sidebarLink.getAttribute('href').startsWith('#')) main.focus({ preventScroll: true });
  }
  const element = event.target.closest('button[data-action]');
  if (element && !element.disabled) run(action(element.dataset.action, element.dataset.value, element, event));
});

for (const type of ['input', 'change']) document.addEventListener(type, (event) => {
  const element = event.target;
  if (!element.matches('input[data-action], select[data-action]')) return;
  if (type === 'input' && element.type !== 'range' && !element.hasAttribute('data-live')) return;
  run(action(element.dataset.action, element.value, element, event));
});

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || drawerKeys(event) || event.altKey || event.ctrlKey || event.metaKey || event.target.matches('input, select, textarea, [contenteditable]')) return;
  if (event.key === '?' && !dialogElement.open && !event.repeat) {
    event.preventDefault();
    showHelp();
  }
  if (event.repeat) {
    if (event.code === 'Space' && (dialogElement.open || activeView().space)) event.preventDefault();
    return;
  }
  if (dialogElement.open) {
    if (event.code === 'Space' && dialogElement.querySelector('.timing-card') && !event.target.closest('button[data-action="close-dialog"]')) {
      event.preventDefault();
      run(labs.rhythm.space());
    }
    return;
  }
  const key = event.key.toLowerCase();
  if (own(PIANO_KEYS, key) && activeView().key) {
    event.preventDefault();
    run(activeView().key(PIANO_KEYS[key]));
  } else if (event.code === 'Space' && activeView().space && !event.target.closest('button, a')) {
    event.preventDefault();
    run(activeView().space());
  }
});

dialogElement.addEventListener('close', () => { if (!dialogElement.open) cleanDialog(); });
dialogElement.addEventListener('click', (event) => {
  if (event.target !== dialogElement) return;
  const bounds = dialogElement.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeDialog();
});
window.addEventListener('hashchange', navigate);
narrowDrawer.addEventListener('change', () => {
  const wasOpen = drawerOpen;
  setDrawer(false);
  if (wasOpen) main.focus({ preventScroll: true });
});
activeView().enter?.(graduateActivity ?? lesson?.id);
renderChrome();
setDrawer(false);
refresh(false);
