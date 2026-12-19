// Authored double-sided, left-bound comparison: no physical printing or binding test.
// MOLA Guidelines for Music Preparation PDF pp.6–7 (printed pp.3–4):
// https://mola-inc.s3.eu-west-1.amazonaws.com/files/mola3/MOLA-Guidelines-for-Music-Preparation.pdf#page=6
// Original note, tie, cue, tempo and time-limit fixtures stay in the M219 source.
import {
  getStudy as sourceStudy,
  auditionPlan as sourceAudition,
  grade as sourceGrade,
  secondsAtTick
} from './part-page-turn-studio-model.js';

const CASES = Object.freeze({
  guide:{sourceId:'transfer',title:'先决定封面，再翻谱',breaks:[4,8]},
  transfer:{sourceId:'guide',title:'保住跨页连音与提前提示',breaks:[3,7]},
});
const LAYOUTS = [
  {id:1,label:'音乐从右侧第 1 页开始',coverBeforeMusic:false,side:'right'},
  {id:2,label:'先放封页，音乐从左侧第 2 页开始',coverBeforeMusic:true,side:'left'}
];
const DECISIONS = [
  {id:'flip',label:'需要用手翻页'},
  {id:'facing',label:'对开已显示，提前阅读'}
];
const EPS_MS = 1e-6;
const exists = (id) => id === 'guide' || id === 'transfer';
const validLayout = (firstMusicPage) => firstMusicPage === 1 || firstMusicPage === 2;
const validDecision = (decision) => decision === 'flip' || decision === 'facing';
const validIndex = (index) => index === 0 || index === 1;
const ms = (s) => s === null ? null : 1000*s;
const clean = (time) => Math.abs(time) <= EPS_MS ? 0 : time;

function sourceSpec(id) {
  if (!exists(id)) return null;
  const {sourceId,title,breaks} = CASES[id];
  const source = sourceStudy(sourceId);
  const edges = breaks.map((afterMeasure,index) => {
    const b = source.boundaries.find((p) => p.afterMeasure === afterMeasure);
    return {index,afterMeasure,boundaryTick:b.tick,releaseTick:b.restStartTick,nextCueTick:b.nextCueTick,
      nextCueId:b.nextCueId,nextNoteTick:b.restEndTick,boundarySplitsTie:b.boundarySplitsTie};
  });
  return {id,sourceId,title,breaks:[...breaks],source,edges};
}

function oldGrade(study, ticks) {
  return sourceGrade(study.sourceId,{study:study.sourceId,
    turns:study.breaks.map((afterMeasure,i) => ({afterMeasure,tick:ticks[i] ?? null}))});
}

export function getStudy(id) {
  const study = sourceSpec(id);
  if (!study) return null;
  const {source} = study;
  return {...study,
    pages:oldGrade(study,[]).pages.map((page,index) => ({index,...page})),
    layouts:LAYOUTS.map((layout) => ({...layout})),
    decisions:DECISIONS.map((decision) => ({...decision})),
    tickSlots:source.turnSlots.map((slot) => ({...slot})),
    doubleSided:true,leftBound:true,coverIsNonMusic:true,virtualOnly:true,
    readAheadRequired:ms(source.settleSeconds),readAheadRequiredMs:ms(source.settleSeconds),
  };
}

function bookGeometry(first) {
  if (!validLayout(first)) return null;
  const musicPages = [first,first+1,first+2];
  const spread = (physical) => {
    const left = physical%2 === 0 ? physical : physical-1;
    return [left,left+1].filter((p) => musicPages.includes(p));
  };
  return {
    firstMusicPage:first,coverBeforeMusic:first===2,musicPages,initialVisible:spread(first),
    edges:musicPages.slice(0,2).map((fromPage,index) => {
      const toPage = fromPage+1;
      return {index,fromPage,toPage,fromMusicIndex:index,toMusicIndex:index+1,
        expectedDecision:fromPage%2===0 ? 'facing' : 'flip',
        visibleBefore:spread(fromPage),visibleAfter:spread(toPage)};
    })
  };
}

export function layoutPlan(id, firstMusicPage) {
  const study = sourceSpec(id);
  const book = bookGeometry(firstMusicPage);
  return study && book ? {id,...book} : null;
}

export function emptyDraft(id) {
  return exists(id) ? {study:id,firstMusicPage:null,
    edges:[{decision:null,tick:null},{decision:null,tick:null}]} : null;
}

function validTick(study,tick) {
  return Number.isInteger(tick) && tick >= 0 && tick < study.source.totalTicks;
}

function readDraft(study,draft) {
  const state = emptyDraft(study.id);
  if (draft?.study !== study.id) return state;
  if (validLayout(draft.firstMusicPage)) state.firstMusicPage = draft.firstMusicPage;
  if (!Array.isArray(draft.edges) || draft.edges.length !== 2) return state;
  state.edges = Array.from({length:2},(_,i) => {
    const e = draft.edges[i];
    return {decision:validDecision(e?.decision) ? e.decision : null,tick:validTick(study,e?.tick) ? e.tick : null};
  });
  return state;
}

export function update(id,draft,action) {
  const study = sourceSpec(id);
  if (!study) return null;
  const state = readDraft(study,draft);
  const {kind,index,value} = action ?? {};
  if (kind === 'layout' && (value === null || validLayout(value))) {
    state.firstMusicPage = value;
  } else if (validIndex(index)) {
    if (kind === 'decision' && (value===null || validDecision(value))) {
      state.edges[index].decision = value;
      if (value !== 'flip') state.edges[index].tick = null;
    } else if (kind === 'turn' && (value===null || (state.edges[index].decision==='flip' && validTick(study,value)))) {
      state.edges[index].tick = value;
    }
  }
  return state;
}

function analyze(study,draft) {
  const input = readDraft(study,draft);
  const book = bookGeometry(input.firstMusicPage);
  const raw = oldGrade(study,input.edges.map((e) => e.tick));
  const readAheadRequiredMs = ms(study.source.settleSeconds);
  const edges = study.edges.map((edge,index) => {
    const {decision,tick} = input.edges[index];
    const geometry = book?.edges[index];
    const expectedDecision = geometry?.expectedDecision ?? null;
    const decisionPass = expectedDecision !== null && decision === expectedDecision;
    const hand = raw.turns[index];
    const cueMs = ms(hand.nextCueSeconds);
    const boundaryMs = ms(secondsAtTick(study.sourceId,edge.boundaryTick));
    const readDeadlineMs = edge.boundarySplitsTie ? Math.min(cueMs,boundaryMs) : cueMs;
    const noHandTime = decision==='facing' && tick===null;
    const handTimeMs = decision==='flip' && tick!==null ? ms(study.source.turnSeconds) : noHandTime ? 0 : null;
    const startMs = decision==='flip' ? ms(hand.turnStartSeconds) : null;
    const endMs = decision==='flip' ? ms(hand.turnEndSeconds) : null;
    let readyMs = decision==='flip' ? ms(hand.readySeconds) : null;
    let visibleSinceMs = endMs;
    let facingReadPass = false;
    if (expectedDecision==='facing' && decision==='facing') {
      // The current spread either began open or was exposed by the previous hand
      // movement. The page has to be visible long enough to read; no hand time
      // is not an assumption of no cognitive/eye preparation.
      const prevSpreads = index > 0 && book.edges[index-1].expectedDecision==='flip';
      visibleSinceMs = prevSpreads
        ? input.edges[index-1].decision==='flip' && input.edges[index-1].tick!==null
          ? ms(raw.turns[index-1].turnEndSeconds)
          : null
        : 0;
      readyMs = visibleSinceMs===null ? null : visibleSinceMs+readAheadRequiredMs;
      facingReadPass = readyMs!==null && readyMs<=readDeadlineMs+EPS_MS;
    }
    const deadline = decision==='facing' ? readDeadlineMs : cueMs;
    const marginMs = readyMs===null ? null : clean(deadline-readyMs);
    // Use the M219 *local* hand-clock proof, not its two-turn chronology or
    // turn.pass: in this spread comparison exactly one physical movement exists.
    const handClockPass = decision==='flip' && tick!==null && hand.clockPass;
    const timingPass = expectedDecision==='flip' ? handClockPass
      : expectedDecision==='facing' && noHandTime && facingReadPass;
    return {
      ...edge, ...(geometry ?? {fromPage:null,toPage:null,fromMusicIndex:index,toMusicIndex:index+1,visibleBefore:[],visibleAfter:[]}),
      decision,tick,expectedDecision,decisionPass,noHandTime,handTimeMs,handClockPass,startsAfterRelease:hand.startsAfterRelease,
      withinRest:hand.withinRest,endsBeforeCue:hand.endsBeforeCue,turnClearOfSound:hand.turnClearOfSound,
      boundaryMs,visibleSinceMs,cueMs,readDeadlineMs,readAheadRequired:readAheadRequiredMs,readAheadRequiredMs,
      startMs,endMs,readyMs,marginMs,facingReadPass,timingPass,
      pass:decisionPass && timingPass,
    };
  });
  const complete = !!book && input.edges.every(({decision,tick}) =>
    decision === 'facing' && tick===null || decision === 'flip' && tick!==null);
  const layoutPass = !!book && raw.pageLayoutPass;
  return {id:study.id,sourceId:study.sourceId,layoutPass,complete,
    pass:complete && layoutPass && edges.every((edge) => edge.pass),
    firstMusicPage:input.firstMusicPage,coverBeforeMusic:book?.coverBeforeMusic ?? null,
    musicPages:book?.musicPages ?? [],initialVisible:book?.initialVisible ?? [],
    pageCapacity:raw.pageCapacity,pages:raw.pages,edges};
}

export function grade(id,draft) {
  const study = sourceSpec(id);
  return study ? analyze(study,draft) : null;
}

// Don't even rebuild a note plan; resolve to the actual original unchanged M219 plan.
export function auditionPlan(id, _draft) {
  return exists(id) ? sourceAudition(CASES[id].sourceId) : null;
}

export function visibilityPlan(id,draft) {
  const result = grade(id,draft);
  if (!result) return null;
  return {...auditionPlan(id),study:id,firstMusicPage:result.firstMusicPage,
    musicPages:result.musicPages,initialVisible:result.initialVisible,
    windows:result.edges.map((edge) => {
      const {index,decision,expectedDecision,fromPage,toPage,fromMusicIndex,toMusicIndex,visibleBefore,visibleAfter,
        boundaryMs,startMs,endMs,readyMs,cueMs,readDeadlineMs,visibleSinceMs,readAheadRequiredMs} = edge;
      return {index,decision,expectedDecision,fromPage,toPage,fromMusicIndex,toMusicIndex,visibleBefore,visibleAfter,
        boundaryMs,startMs,endMs,readyMs,cueMs,readDeadlineMs,visibleSinceMs,readAheadRequiredMs,
        movesPaper:decision==='flip' && expectedDecision==='flip' && startMs!==null,
        usable:edge.pass};
    })};
}
