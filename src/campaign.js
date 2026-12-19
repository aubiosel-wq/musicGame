import { CAMPAIGN_LESSONS, campaignProgress, CHAPTERS, FINALE, lessonComplete, lessonHref } from './campaign-model.js';
import { hero, icon, LABS } from './ui.js';

export const CAMPAIGN = { name: 'Campaign', color: '#dcfc70', hue: 0, description: 'Build your first beat, write for an ensemble, and finish with an original score.' };
const chaptersByLesson = new Map(CHAPTERS.flatMap((chapter, index) => chapter.lessons.map((lesson) => [lesson.id, { ...chapter, index }])));
const labTabs = {
  harmony: [['', 'Chord Builder'], ['counterpoint', 'Counterpoint']],
  library: [['', 'Musicianship'], ['form', 'Form Workshop']],
  studio: [['', 'Loop Studio'], ['orchestration', 'Orchestration'], ['finale', 'Final Composition']],
};

export function labNavigation(lab, activity) {
  const tabs = labTabs[lab];
  if (!tabs) return '';
  const current = tabs.some(([key]) => key === activity) ? activity : '';
  return `<nav class="lab-tabs" aria-label="${LABS[lab].name} activities">
    ${tabs.map(([id, name]) => `<a href="#${lab}${id ? '/' + id : ''}" ${id === current ? 'aria-current="page"' : ''}>${name}</a>`).join('')}
    <a class="back-to-campaign" href="#campaign">${icon('route', 16)} Campaign map</a>
  </nav>`;
}

export function lessonBanner(lesson, rewarded) {
  if (!lesson || lesson === FINALE) return '';
  const chapter = chaptersByLesson.get(lesson.id);
  const done = lessonComplete(lesson, rewarded);
  const { next, graduated } = campaignProgress(rewarded);
  return `<section class="campaign-coach" aria-label="Campaign goals">
    <div class="coach-title"><span class="coach-icon">${icon(done ? 'check' : 'flag', 19)}</span>
      <div><a class="coach-crumb" href="#campaign">${chapter.title} ${icon('chevron', 11)}</a><h2>${lesson.title}</h2></div>
    </div>
    <p>${lesson.guide}</p>
    <ul class="coach-objectives">${lesson.goals.map(([key, title]) => `<li class="${rewarded(key) ? 'done' : ''}">
      ${rewarded(key) ? icon('check', 14) : '<i aria-hidden="true"></i>'}${title}${rewarded(key) ? '<span class="sr-only"> complete</span>' : ''}
    </li>`).join('')}</ul>
    ${done ? `<a class="button primary coach-next" href="${lessonHref(next)}">${graduated ? 'Open final score' : 'Next campaign lesson'} ${icon('arrow', 16)}</a>` : ''}
  </section>`;
}

// A still of the hall's spatial landmarks, not a rhythm pattern.
const rehearsalTicket = () => `<a id="campaign-rehearsal-ticket" class="campaign-ticket" href="./concert-hall.html">
  <svg class="campaign-ticket-art" viewBox="0 0 100 56" width="100" height="56" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="ticket-hall-wall" x2=".19" y2="1" gradientUnits="objectBoundingBox">
        <stop stop-color="#101724"/><stop offset=".58" stop-color="#242635"/><stop offset="1" stop-color="#543c38"/>
      </linearGradient>
      <linearGradient id="ticket-hall-bronze" x2="1" y2=".9" gradientUnits="objectBoundingBox">
        <stop stop-color="#755343"/><stop offset=".49" stop-color="#e9c391"/><stop offset="1" stop-color="#755343"/>
      </linearGradient>
    </defs>
    <rect width="100" height="56" rx="5" fill="url(#ticket-hall-wall)"/>
    <path d="M3 53V24C3 12 18 6 50 5c32 1 47 7 47 19v29h-5V24C92 14 76 9 50 8 24 9 8 14 8 24v29z" fill="url(#ticket-hall-bronze)"/>
    <path d="M8 31v-8C8 14 24 9 50 8c26 1 42 6 42 15v8h-5v-8C87 17 74 12 50 11 26 12 13 17 13 23v8z" fill="#3b3136"/>
    <path d="M23 16h54v21H23z" fill="#553d42"/>
    <path d="M24 17v20m5-20v20m6-20v20m4-20v20m5-20v20m6-20v20m5-20v20m5-20v20m5-20v20m5-20v20m6-20v20" stroke="#b7917f" stroke-opacity=".45" fill="none"/>
    <path d="M14 39h72l6 8H8z" fill="#825d53" stroke="#a18466" stroke-width=".65"/>
    <path d="M8 45h84v3H8z" fill="#362c32"/>
    <path d="M13 47h74" stroke="#d5aa71" stroke-dasharray="1 4" stroke-linecap="round"/>
    <path d="M39 55l8-10h6l8 10z" fill="#302c35"/>
    <path d="M43 51c0-1.5 3.1-2.5 7-2.5s7 1 7 2.5v1.7c0 1.5-3.1 2.5-7 2.5s-7-1-7-2.5z" fill="#59434b" stroke="#9b7867" stroke-width=".52"/>
    <ellipse cx="50" cy="50.8" rx="7" ry="2.1" fill="#766064"/>
    <path d="M25 39.5c0-1.7 4.5-3 10-3s10 1.3 10 3v1.6c0 1.9-4.5 3.1-10 3.1s-10-1.2-10-3.1z" fill="#486354" stroke="#92b68a" stroke-width=".6"/>
    <ellipse cx="35" cy="39" rx="9.8" ry="2.1" fill="#547665"/>
    <path d="M29 38v-6h12v6m-11-4h10m-8-2v2m3-2v2m3-2v2" stroke="#e2c895" stroke-width="1.1" fill="none"/>
    <path d="M57 39.5c0-1.7 4.5-3 10-3s10 1.3 10 3v1.6c0 1.9-4.5 3.1-10 3.1s-10-1.2-10-3.1z" fill="#53466e" stroke="#b6a1d1" stroke-width=".6"/>
    <ellipse cx="67" cy="39" rx="9.8" ry="2.1" fill="#72628d"/>
    <path d="M63 38v-8h8v8m-4-8v2" stroke="#dfbf96" stroke-width=".85" fill="none"/>
    <circle cx="67" cy="34" r="2.65" fill="#cdb7eb" stroke="#775e92" stroke-width=".65"/>
  </svg>
  <span class="campaign-ticket-copy"><strong>Rehearsal Hall</strong><small>3:2 rhythm <span aria-hidden="true">·</span> <span lang="zh-Hans">合奏排练厅</span></small></span>
  ${icon('arrow', 16)}
</a>`;

export function createCampaign(app) {
  function chapterCard(chapter, index, next) {
    const complete = chapter.lessons.filter((lesson) => lessonComplete(lesson, app.hasAward)).length;
    return `<section class="panel chapter-card" style="--chapter-accent:${chapter.color}" aria-labelledby="chapter-${index}">
      <div class="chapter-meta"><span>CHAPTER 0${index + 1} <i></i> ${chapter.level.toUpperCase()}</span><b>${complete}/${chapter.lessons.length}</b></div>
      <h3 id="chapter-${index}">${chapter.title}</h3><p>${chapter.description}</p>
      <div class="chapter-meter" aria-hidden="true">${chapter.lessons.map((_, mark) => `<span class="${mark < complete ? 'earned' : ''}"></span>`).join('')}</div>
      <ol class="chapter-lessons">${chapter.lessons.map((lesson) => {
        const done = lessonComplete(lesson, app.hasAward);
        const active = lesson === next;
        return `<li><a href="${lessonHref(lesson)}" class="chapter-lesson ${active ? 'recommended' : ''}">
          <span class="chapter-lab-icon">${icon(lesson.lab, 18)}</span>
          <span class="chapter-lesson-name"><strong>${lesson.title}</strong><small>${LABS[lesson.lab].name}${active ? ' · Up next' : ''}</small></span>
          <span class="chapter-status ${done ? 'done' : ''}">${icon(done ? 'check' : 'chevron', 15)}${done ? '<span class="sr-only"> Complete</span>' : ''}</span>
        </a></li>`;
      }).join('')}</ol>
    </section>`;
  }

  function view() {
    const { next, completed, remaining, graduated } = campaignProgress(app.hasAward);
    const total = CAMPAIGN_LESSONS.length;
    const percent = Math.round(completed * 100 / total);
    const stage = chaptersByLesson.get(next.id)?.title ?? 'Final Composition';
    return `${hero('route', {
      ...CAMPAIGN,
      module: graduated ? 'Campaign Complete' : 'Beginner to Advanced',
      heroClass: 'campaign-hero',
      actions: `<a class="button primary campaign-start" href="${lessonHref(next)}">
        ${icon(graduated ? 'trophy' : 'play', 17)} ${graduated ? 'Open your composition' : completed ? 'Continue campaign' : 'Start campaign'} ${icon('arrow', 17)}
      </a><span class="campaign-next-title">${graduated ? 'Final Composition' : next.title}</span>
      ${rehearsalTicket()}
      <a class="button grad-campaign-entry" href="#graduate" lang="zh-CN">${icon('graduation', 16)} 研究生研修 ${icon('arrow', 15)}</a>`,
      aside: `<div class="hero-record">
        <div class="hero-record-label">${icon('route', 15)} CAMPAIGN PROGRESS</div>
        <strong>${percent}<span>%</span></strong>
        <div class="xp-track" aria-hidden="true"><i style="width:${percent}%"></i></div>
        <p>${completed} of ${total} lessons complete</p>
        <small>${graduated ? 'Original score submitted' : stage}</small>
      </div>`,
    })}
    <div class="campaign-heading"><div><h2>Campaign Map</h2><p>Follow the recommended route or replay any lesson.</p></div>
      <span>${icon('book', 16)} 3 chapters · 7 labs</span>
    </div>
    <div class="campaign-chapters">${CHAPTERS.map((chapter, index) => chapterCard(chapter, index, next)).join('')}</div>
    <section class="panel finale-card" aria-labelledby="finale-card-title">
      <span class="finale-medal">${icon('trophy', 28)}</span>
      <div><div class="theory-label">CAPSTONE</div><h2 id="finale-card-title">Final Composition</h2>
        <p>Write two independent voices, give them an ensemble, and bring a theme back after contrasting music.</p></div>
      <a class="button ${remaining ? '' : 'primary'}" href="${lessonHref(FINALE)}">
        ${icon(remaining ? 'flag' : 'play', 17)} ${graduated ? 'Open composition' : remaining ? 'Preview challenge' : 'Compose your score'} ${icon('arrow', 16)}
      </a>
      <div class="finale-lock">${icon(graduated ? 'check' : remaining ? 'lock' : 'check', 15)}
        ${graduated ? 'Score submitted' : remaining ? `Submission opens after ${remaining} more ${remaining === 1 ? 'lesson' : 'lessons'}` : 'Submission unlocked'}</div>
    </section>`;
  }

  return { view };
}
