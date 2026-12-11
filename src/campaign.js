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
