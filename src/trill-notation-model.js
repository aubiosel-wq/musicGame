// Two authored realization contracts; not a rule for historical trill starts.
export const TRILL_SAMPLE_RATE = 48000;

function workOrder(id, principal, marked, unmarked, start, slot, slots, cueMidi) {
  const cue = Object.freeze({midi:cueMidi, at:slot * slots, length:9600});
  return Object.freeze({id, principal, marked, unmarked, slot, slots, cue, start});
}

export const TRILL_CASES = Object.freeze([
  workOrder('guide', 76, 78, 77, 'upper', 4800, 6, 79),
  workOrder('transfer', 71, 72, 73, 'principal', 3840, 8, 74),
]);

const choices = {
  upper:['written','unmarked'], start:['upper','principal'], tail:['short','fit','late'],
};
const fields = Object.keys(choices);
const caseById = new Map(TRILL_CASES.map(entry => [entry.id, entry]));
const noGrade = Object.freeze({upper:false, start:false, tail:false, passed:false});
const tailSlots = {short:-2, fit:0, late:2};

function readDraft(draft) {
  if (!draft || typeof draft !== 'object' || Object.getPrototypeOf(draft) !== Object.prototype ||
      Reflect.ownKeys(draft).length !== fields.length) return null;
  const read = {};
  for (const key of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(draft, key);
    if (!descriptor || !Object.hasOwn(descriptor,'value') || !choices[key].includes(descriptor.value)) return null;
    read[key] = descriptor.value;
  }
  return read;
}

export function gradeTrill(id, draft) {
  const entry = caseById.get(id), read = readDraft(draft);
  if (!entry || !read) return noGrade;
  const upper = read.upper === 'written', start = read.start === entry.start, tail = read.tail === 'fit';
  return Object.freeze({upper, start, tail, passed:upper && start && tail});
}

export function trillPlan(id, draft) {
  const entry = caseById.get(id), read = readDraft(draft);
  if (!entry || !read) return null;
  const upper = read.upper === 'written' ? entry.marked : entry.unmarked;
  const pitches = read.start === 'upper' ? [upper, entry.principal] : [entry.principal, upper];
  const events = Array.from({length:entry.slots + tailSlots[read.tail]}, (_, index) => Object.freeze({
    midi:pitches[index % 2], at:index * entry.slot, length:entry.slot, track:'trill',
  }));
  // A foil may overrun the cue but must neither displace nor rewrite it.
  events.push(Object.freeze({...entry.cue, track:'cue'}));
  // Keep both when they share a frame; the trill is listed first on that frame.
  events.sort((a,b) => a.at - b.at);
  const frames = Math.max(...events.map(({at,length}) => at + length));
  return Object.freeze({events:Object.freeze(events), frames});
}
