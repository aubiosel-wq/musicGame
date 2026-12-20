// Original two-bar exercise; no historical score/recording is reproduced.
export const TICK_MS = 31.25;
export const SCOPES = Object.freeze(['all', 'self', 'flute', 'principal', 'guides']);
const STATIONS = Object.freeze(['flute', 'principal']);
const BAR = 24;
const AT = Object.freeze([0, 8, 12, 16, 20]);
const rowKeys = ['anchor', 'headGate', 'runGate', 'shift'];
const items = {
  guide: {
    title:'开场二席', written:[[65,65,65,65,65], [67,69,67,65,64]],
    bars:[
      {flute:[[75,75,75,75,75], [2,3,3,3,3], .16],
       principal:[[64,67,68,67,66], [6,2,2,2,2], .062]},
      {flute:[[76,79,80,79,78], [2,3,3,3,3], .062],
       principal:[[65,67,65,63,62], [6,2,2,2,2], .16]},
    ],
  },
  transfer: {
    title:'换席再练', written:[[71,69,71,72,69], [67,67,69,67,65]],
    bars:[
      {flute:[[76,79,80,79,78], [6,2,2,2,2], .105],
       principal:[[69,67,69,70,67], [4,1,1,1,1], .105]},
      {flute:[[77,77,79,77,75], [6,3,3,3,3], .086],
       principal:[[64,67,68,67,66], [2,3,3,3,3], .17]},
    ],
  },
};
const mus = Object.freeze({
  self:Object.freeze({pan:0,wave:'triangle'}),
  flute:Object.freeze({pan:-.28,wave:'sine'}),
  principal:Object.freeze({pan:.28,wave:'triangle'}),
});
const range = (n, low, high) => Number.isInteger(n) && low <= n && n <= high;
const item = id => typeof id === 'string' && Object.hasOwn(items, id) ? items[id] : null;
const exact = (row, keys) => row !== null && typeof row === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(row)) &&
  Reflect.ownKeys(row).length === keys.length && keys.every(k => Object.hasOwn(row, k));
const orBlank = (value, predicate) => value === null || predicate(value);
const validRow = row => exact(row, rowKeys) &&
  orBlank(row.anchor, v=>STATIONS.includes(v)) &&
  orBlank(row.headGate, v=>range(v,1,7)) &&
  orBlank(row.runGate, v=>range(v,1,3)) &&
  orBlank(row.shift, v=>range(v,-1,1));
const valid = (id, draft) => item(id) !== null && Array.isArray(draft) && draft.length === 2 &&
  Reflect.ownKeys(draft).length === 3 && Object.hasOwn(draft, 0) && Object.hasOwn(draft, 1) &&
  validRow(draft[0]) && validRow(draft[1]);
const pack = rows => Object.freeze(rows.map(row=>Object.freeze(
  Object.fromEntries(rowKeys.map(k=>[k,row[k]])))));
const totalMs = 2 * BAR * TICK_MS;

export function getStudy(id) {
  const source = item(id);
  if (!source) return null;
  return Object.freeze({
    id, title:source.title, meter:'3/8', tickMs:TICK_MS, barTicks:BAR, durationMs:totalMs,
    startTicks:AT, written:Object.freeze(source.written.map(notes=>Object.freeze(notes.slice()))),
    scopes:SCOPES,
  });
}

export function emptyDraft(id) {
  return item(id) ? pack(Array.from({length:2},()=>Object.fromEntries(rowKeys.map(k=>[k,null])))) : null;
}

export function update(id, draft, action) {
  if (!valid(id,draft) || !exact(action,['bar','field','value']) ||
      !range(action.bar,0,1) || !rowKeys.includes(action.field)) return null;
  const rows = draft.map((row,i)=>i === action.bar ? {...row,[action.field]:action.value} : row);
  return valid(id,rows) ? pack(rows) : null;
}

function note(bar, slot, role, midi, startTick, length, gain) {
  const endTick = startTick + length;
  return Object.freeze({
    bar,slot,role,midi,hz:440 * 2 ** ((midi-69)/12),startTick,endTick,
    startMs:startTick*TICK_MS,endMs:endTick*TICK_MS,durationMs:length*TICK_MS,
    gain,...mus[role],
  });
}

function reference(source, bar, role) {
  const [pitches, lengths, gain] = source.bars[bar][role];
  return pitches.map((midi,slot)=>note(bar,slot,role,midi,bar*BAR+AT[slot],lengths[slot],gain));
}

function samePhrase(notes, written, bar) {
  return notes.length === written.length && notes.every((event,i)=>{
    const onScore = event.startTick === bar*BAR+AT[i];
    const interval = i === 0 || event.midi-notes[i-1].midi === written[i]-written[i-1];
    return onScore && interval;
  });
}

function uniqueReference(source, bar) {
  const possibilities = STATIONS.map(role=>reference(source,bar,role))
    .filter(events=>samePhrase(events,source.written[bar],bar));
  return possibilities.length === 1 ? possibilities[0] : null;
}

export function grade(id, draft) {
  if (!valid(id,draft)) return null;
  const source=item(id);
  const rows=draft.map((row,bar)=>{
    // Resolve by the common written contour and actual scheduled entry grid,
    // not by loudness, proximity, instrument name, or a duplicated leader table.
    const heard=uniqueReference(source,bar);
    const lengths=heard?.map(event=>event.endTick-event.startTick);
    const checks={
      anchor:heard !== null && row.anchor === heard[0].role,
      head:heard !== null && row.headGate !== null && Math.abs(row.headGate-lengths[0])<=1,
      run:heard !== null && lengths.slice(1).every(n=>row.runGate===n),
      phase:row.shift === 0,
      complete:rowKeys.every(k=>row[k] !== null),
    };
    return Object.freeze({...checks,passed:Object.values(checks).every(Boolean)});
  });
  return Object.freeze({rows:Object.freeze(rows),passed:rows.every(r=>r.passed)});
}

export function auditionPlan(id, draft, scope='all') {
  if (!valid(id,draft) || !SCOPES.includes(scope)) return null;
  const source=item(id), events=[];
  for (const [bar,row] of draft.entries()) {
    for (const role of STATIONS) {
      if (scope==='all' || scope==='guides' || scope===role) events.push(...reference(source,bar,role));
    }
    if (scope!=='self' && scope!=='all') continue;
    for (const [slot,written] of source.written[bar].entries()) {
      const length=slot===0?row.headGate:row.runGate;
      const shift=slot===0?0:row.shift;
      if (length===null || shift===null) continue;
      events.push(note(bar,slot,'self',written-2,bar*BAR+AT[slot]+shift,length,.108));
    }
  }
  events.sort((a,b)=>a.startTick-b.startTick || (a.role < b.role ? -1 : a.role > b.role ? 1 : 0));
  return Object.freeze({id,scope,durationMs:totalMs,events:Object.freeze(events)});
}
