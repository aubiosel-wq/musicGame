// Original teaching mocks only. No Japanese score, recording, voicing, or tuning is transcribed.
export const SOURCES = Object.freeze({
  kangen: 'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/en/category/kangen/na1.html',
  hichiriki: 'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/en/category/gakki/ka2.html',
  sho: 'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/en/category/gakki/ka3.html',
  shogaContext: 'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/en/category/butai/column.html',
  forms: 'https://www.kunaicho.go.jp/en/learn/culture/gagaku.html',
  university: 'https://www.geidai.ac.jp/english/music/traditional-japanese-music',
});
export const SCOPE = Object.freeze([
  '这里只讨论日本艺术文化振兴会教材所描述的唐乐管絃相关语境。管絃、舞乐、歌谣不能互换；高丽乐的编制和实践也不由本室推断。',
  '管絃教材所列合奏含三类管乐、两类弦乐、三类打击；此房只抽取三种管乐功能，不模拟整套编制或实际座位。',
  '教材说明许多曲例由横笛开头，篳篥稍后承担主旋律，龙笛可有不同装饰，笙在唐乐能呈多音层；这不是每首曲子或所有雅乐的固定时间表。',
  '本站的假想入口、换气空窗、音高、三音持续层和空间混合均为原创合成演示；不是笙实际合竹（aitake）、原调律、唱歌（shōga）、曲目、指法或真实音色。没有用真实人的呼吸或演奏评分。',
]);
const freeze = Object.freeze;
export const STATIONS = freeze(['A','B','C']);
export const VOICES = freeze(['flute','reed','cluster']);
export const ROLES = freeze({
  opening: freeze({ label:'先奏并在后来保留的龙笛功能', voice:'flute' }),
  joining: freeze({ label:'后来加入、与先奏线相关但不重合的篳篥功能', voice:'reed' }),
  sustaining: freeze({ label:'两线旁边继续的笙式持续多音功能', voice:'cluster' }),
});
const levelFor = freeze({ flute:.13, reed:.13, cluster:.041 });
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
const round = (id,ticks,step) => freeze({ id, kind:id, ticks, step });
export const ROUNDS = freeze({ guide:round('guide',18,.44), transfer:round('transfer',20,.39) });
const stands = (flute,reed,cluster) => freeze({ flute,reed,cluster });
const spec = (map,flute,reed,clusterStart,tones,breath) => freeze({
  map, flute:freeze(flute.map(freeze)), reed:freeze(reed.map(freeze)),
  clusterStart, tones:freeze(tones), breath:freeze(breath),
});
const data = new Map([
  [ROUNDS.guide, spec(stands('A','C','B'),
    [[0,1.5,74],[1.5,3,76],[3,4.5,72],[4.5,6,74],[6,7.5,76],[7.5,8.5,77],[8.5,10,76],
     [10,11,74],[11,12.5,72],[12.5,14,74],[14,16,72],[16,18,71]],
    [[6,7.5,64],[7.5,9,65],[9,10.5,64],[11.5,12.5,62],[12.5,14,64],[14,15,62],[15,16,60]],
    3,[188.6,278.2,421.3],[10.5,11.5])],
  [ROUNDS.transfer, spec(stands('B','A','C'),
    [[0,2,79],[2,3.5,77],[3.5,5,81],[5,6.5,77],[6.5,8,74],[8,9,76],[9,10,77],
     [10,11.5,76],[11.5,13.5,74],[13.5,14.5,76],[14.5,16,74],[16,17,72],[17,18.5,74],[18.5,20,72]],
    [[9,10.5,65],[10.5,12,64],[12,13,62],[14.5,15.5,64],[15.5,16.5,62],[16.5,17.5,60],[17.5,18,62]],
    4.5,[211.5,304.6,498.7],[13,14.5])],
]);
const recipe = r => {
  if (!data.has(r)) throw new RangeError('Select an original listening mock');
  return data.get(r);
};
const ENTRY_MARGIN = .25, BREATH_EDGE = .20;
// Blind rendering has no program, register, note count, named identity, window, or per-station energy data.
export function blindMeta(round) {
  recipe(round);
  return freeze({ ticks:round.ticks, step:round.step, seconds:round.step*round.ticks, stations:STATIONS });
}
export const emptyDraft = () => ({ opening:null,joining:null,sustaining:null,entryTick:null,breathTick:null });
export function candidateTicks(round, subdivisions=2) {
  recipe(round);
  if (subdivisions!==1&&subdivisions!==2) throw new RangeError('Use the whole- or half-tick ruler');
  return freeze(Array.from({length:round.ticks*subdivisions},(_,i)=>i/subdivisions));
}
function rulerValue(t, round) { return Number.isFinite(t) && t >= 0 && t < round.ticks; }
function authoredEvents(round, reedDelta = 0) {
  const r=recipe(round), events=[];
  const event = (voice,at,to,frequency) => ({
    voice, station:r.map[voice], kind:'tone', at,to,start:at*round.step,end:to*round.step,hz:frequency,level:levelFor[voice],
  });
  for(const [at,to,midi] of r.flute)events.push(event('flute',at,to,hz(midi)));
  for(const [at,to,midi] of r.reed)events.push(event('reed',at+reedDelta,to+reedDelta,hz(midi)));
  for(const f of r.tones)events.push(event('cluster',r.clusterStart,round.ticks,f));
  return events.sort((a,b)=>a.at-b.at || VOICES.indexOf(a.voice)-VOICES.indexOf(b.voice) || a.hz-b.hz);
}
function packagePlan(round, events, options={}) {
  const { voices=VOICES, stations=STATIONS, focus=null } = options;
  if (!Array.isArray(voices) || !voices.length || voices.some(v=>!VOICES.includes(v)) ||
      !Array.isArray(stations) || !stations.length || stations.some(s=>!STATIONS.includes(s)) ||
      (focus!==null&&!STATIONS.includes(focus))) throw new RangeError('Choose a listening station or part');
  const selected = events.filter(e=>voices.includes(e.voice)&&stations.includes(e.station));
  // Mild mono-friendly emphasis, not pan, never changed timing or added clicks.
  return { seconds:round.ticks*round.step, step:round.step,
    events:focus===null?selected:selected.map(e=>({...e,level:e.level*(e.station===focus?1.38:.84)})) };
}
export function referencePlan(round, options={}) {
  return packagePlan(round, authoredEvents(round), options);
}
// Model only the timing hypothesis of the entire related reed line. Out of bounds is not a truncated 'example'.
// Changing stations or annotating a breath is evidence work, not a rewrite of the historical score.
export function comparisonPlan(round, draft, options={}) {
  const r=recipe(round), t=draft?.entryTick;
  if (!rulerValue(t,round)) return null;
  const delta=t-r.reed[0][0];
  if (r.reed[0][0]+delta<0 || r.reed[r.reed.length-1][1]+delta>round.ticks) return null;
  return packagePlan(round,authoredEvents(round,delta),options);
}
export function grade(round, draft) {
  const r=recipe(round), d=draft??{};
  const roles = Object.fromEntries(Object.entries(ROLES).map(([key,value])=>[key,d[key]===r.map[value.voice]]));
  const entry = rulerValue(d.entryTick,round) && Math.abs(d.entryTick-r.reed[0][0])<=ENTRY_MARGIN;
  // The whole prescribed gap is reed-only silence, while the other voices are active.
  // Exclude release and restart margins rather than claiming a user's millisecond performance.
  const breath = rulerValue(d.breathTick,round) && d.breathTick>=r.breath[0]+BREATH_EDGE && d.breathTick<=r.breath[1]-BREATH_EDGE;
  const checks={roles:Object.values(roles).every(Boolean),entry,breath};
  const issues=[];
  if(!checks.roles)issues.push('station-roles');
  if(!entry)issues.push('entry-window');
  if(!breath)issues.push('interior-reed-gap');
  return {pass:Object.values(checks).every(Boolean),checks,roles,issues};
}
// Separately invited transcript, intended for evidence reading, not an equivalent claim of hearing.
// Multiple pitches are intentionally summarized as a count; none of the frequencies is a historical recipe.
export function textEvidence(round) {
  const events=authoredEvents(round);
  return {
    ...blindMeta(round),
    stations: STATIONS.map(station=>{
      const groups=new Map();
      for(const e of events)if(e.station===station){
        const key=e.at+'|'+e.to;
        if(!groups.has(key))groups.set(key,{at:e.at,to:e.to,pitches:0});
        groups.get(key).pitches++;
      }
      return {station, intervals:[...groups.values()]};
    }),
  };
}
// Explicit post-submission evidence. Do not bind these fields to the initial or unfinished stage.
export function reviewEvidence(round) {
  const r=recipe(round), entryTick=r.reed[0][0];
  return {
    roles:Object.fromEntries(Object.entries(ROLES).map(([key,value])=>[key,r.map[value.voice]])),
    entryTick, entryWindow:[entryTick-ENTRY_MARGIN,entryTick+ENTRY_MARGIN],
    breath:[...r.breath], breathInterior:[r.breath[0]+BREATH_EDGE,r.breath[1]-BREATH_EDGE],
    sustained:[r.clusterStart,round.ticks],
  };
}
