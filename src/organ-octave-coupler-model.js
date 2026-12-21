// A bounded Swell example, not a specification for any installed organ.
// Address is the rank's key address. The same address on two ranks need not
// speak the same MIDI pitch; a coupler shifts the address, never the rank offset.
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
};
const range = freeze({ first: 48, last: 84 });
const leadMs = 80;
const tailMs = 80;
const ticks = 12;
const key = (id, midi, start, end) => ({ id, midi, start, end });
function study(id, title, brief, shift, tickMs, inside, edge) {
  const foot = shift > 0 ? '4′' : '16′';
  return {
    id, title, brief, shift, range,
    linkLabel: '表情键盘 → 表情键盘 ' + foot,
    rankLabel: '本分部 ' + foot + ' 管列',
    tickMs, ticks, leadMs, durationMs: leadMs + ticks * tickMs + tailMs,
    keys: [key('inside', inside, 1, 4), key('edge', edge, 6, 9)],
  };
}
const cases = freeze({
  guide: study('guide', '导练 · 高八度联键', '先比中部按键的附加声音，再断开联键核对；到高端时只问附加音是否存在，不把原 8′ 听成静音。', 12, 160, 60, 80),
  transfer: study('transfer', '迁移 · 低八度联键', '换到低八度和另一组按键。比较同一内部音由哪条路径产生，再判断低端够不到的附加音。', -12, 190, 64, 54),
});
const options = freeze({ source: ['coupler', 'rank'], probe: ['disconnect', 'keep'], edge: ['silent', 'sounds'] });
const fields = ['caseId', 'source', 'probe', 'edge'];
export const getOctaveStudy = id =>
  typeof id === 'string' && Object.hasOwn(cases, id) ? cases[id] : null;

function hasDraftShape(study, draft) {
  if (!study || !draft || typeof draft !== 'object' || Reflect.ownKeys(draft).length !== fields.length) return false;
  const proto = Object.getPrototypeOf(draft);
  if (proto !== null && proto !== Object.prototype) return false;
  if (!fields.every(field => Object.hasOwn(Object.getOwnPropertyDescriptor(draft, field) ?? {}, 'value'))) return false;
  return draft.caseId === study.id &&
    Object.keys(options).every(field => draft[field] === null || options[field].includes(draft[field]));
}
export function emptyOctaveDraft(id) {
  if (!getOctaveStudy(id)) return null;
  return freeze({ caseId: id, source: null, probe: null, edge: null });
}
export function updateOctaveDraft(id, draft, field, value) {
  if (!hasDraftShape(getOctaveStudy(id), draft) || typeof field !== 'string' || !Object.hasOwn(options, field) ||
      (value !== null && !options[field].includes(value))) return null;
  return freeze({ caseId: id, source: draft.source, probe: draft.probe, edge: draft.edge, [field]: value });
}
export function gradeOctaveDraft(id, draft) {
  if (!hasDraftShape(getOctaveStudy(id), draft)) return null;
  const complete = draft.source !== null && draft.probe !== null && draft.edge !== null;
  const source = draft.source === 'coupler';
  const probe = draft.probe === 'disconnect';
  const edge = draft.edge === 'silent';
  return freeze({ complete, source, probe, edge, passed: complete && source && probe && edge });
}

const gain = .08;
const attackMs = 20;
const releaseMs = 30;
function sound(s, k, route, rankId, address, midi) {
  return {
    keyId: k.id, route, rankId, address, midi,
    atMs: s.leadMs + s.tickMs * k.start,
    endMs: s.leadMs + s.tickMs * k.end,
    hz: 440 * 2 ** ((midi - 69) / 12), gain, attackMs, releaseMs, wave: 'sine',
  };
}

export function octaveAuditionPlan(id, draft, mode = 'mix') {
  const s = getOctaveStudy(id);
  if (!hasDraftShape(s, draft) || !['reference', 'mix', 'probe'].includes(mode)) return null;
  const route = mode === 'reference' ? 'coupler' : draft.source;
  if (route === null || (mode === 'probe' && draft.probe === null)) return null;
  const linkOff = mode === 'probe' && draft.probe === 'disconnect';
  const events = [], witnesses = [];
  for (const k of s.keys) {
    // The selected 8′ rank is present in both A/B configurations and both probes.
    events.push(sound(s, k, 'native', 's8', k.midi, k.midi));
    const midi = k.midi + s.shift;
    const address = route === 'coupler' ? midi : k.midi;
    const rankId = route === 'coupler' ? 's8' : s.shift > 0 ? 's4' : 's16';
    const reason = route === 'coupler' && linkOff ? 'disconnected' :
      address < s.range.first || address > s.range.last ? 'out-of-range' : 'speaks';
    witnesses.push({ keyId: k.id, route, rankId, address, midi, reason });
    if (reason === 'speaks') events.push(sound(s, k, route, rankId, address, midi));
  }
  // Voices are rendered neutrally; rank IDs affect the visible route, not the sound.
  return freeze({ caseId: id, mode, durationMs: s.durationMs, events, witnesses });
}
