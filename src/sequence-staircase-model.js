// These two motifs are original, bounded examples. A tonal copy moves a
// fixed number of staff steps within the current key; a real copy preserves
// the chromatic shift, while this specific exercise also checks spelling.
export const SAMPLE_RATE = 48000;
export const TOTAL_FRAMES = 48000;
export const NOTE_EDGE_FRAMES = 240;
export const NOTE_AMPLITUDE = .18;
export const RULES = Object.freeze(['tonal','real']);
const KINDS = Object.freeze(['source','tonal','real','draft']);

const LETTERS = 'CDEFGAB';
const naturalSemitones = Object.freeze([0,2,4,5,7,9,11]);
const alterations = Object.freeze({'':0,'#':1,b:-1});
const glyphs = Object.freeze({'':'','#':'♯',b:'♭'});
const notes = new Map();

function getNote(id) {
  if (notes.has(id)) return notes.get(id);
  const match = /^([A-G])([#b]?)([0-8])$/.exec(id);
  if (!match) throw new RangeError('Invalid written pitch: ' + id);
  const [,letter,accidental,octave] = match;
  const letterIndex = LETTERS.indexOf(letter);
  const midi = 12 * (Number(octave) + 1) + naturalSemitones[letterIndex] + alterations[accidental];
  const result = Object.freeze({id, label: letter + glyphs[accidental] + octave, midi, letter, accidental, octave: Number(octave)});
  notes.set(id,result);
  return result;
}

function moveLetter(note,degreeSteps) {
  const position = note.octave * LETTERS.length + LETTERS.indexOf(note.letter) + degreeSteps;
  const octave = Math.floor(position / LETTERS.length);
  const letter = LETTERS[position % LETTERS.length];
  return {octave,letter};
}

function define({id,key,keySignature,sourceIds,degreeSteps,choiceIds,frames,wantedRule}) {
  const source = Object.freeze(sourceIds.map(getNote));
  const positions = source.map(note => moveLetter(note,degreeSteps));
  const tonal = Object.freeze(positions.map(({letter,octave}) => getNote(letter + (keySignature[letter] ?? '') + octave)));
  const semitones = tonal[0].midi - source[0].midi;
  const real = Object.freeze(positions.map(({letter,octave},index) => {
    const wantedMidi = source[index].midi + semitones;
    const natural = getNote(letter + octave);
    const alteration = wantedMidi - natural.midi;
    const symbol = Object.keys(alterations).find(key => alterations[key] === alteration);
    if (symbol === undefined) throw new RangeError('Exercise pitch requires unsupported accidental');
    return getNote(letter + symbol + octave);
  }));
  const choices = Object.freeze(choiceIds.map(ids => Object.freeze(ids.map(getNote))));
  if (frames[0] !== 0 || frames.at(-1) !== TOTAL_FRAMES || frames.length !== source.length + 1 ||
      frames.slice(1).some((end,i) => end - frames[i] <= 2 * NOTE_EDGE_FRAMES) ||
      choices.some((bank,slot) => !bank.includes(tonal[slot+1]) || !bank.includes(real[slot+1])))
    throw new RangeError('Exercise needs matching draft choices and note windows');
  return Object.freeze({id,key,source,anchor:tonal[0],choices,frames:Object.freeze(frames),
    wantedRule,direction:degreeSteps > 0 ? 'up' : 'down',semitones,diatonicSteps:degreeSteps,tonal,real});
}

export const CASES = Object.freeze({
  guide: define({
    id:'guide', key:'C major', keySignature:{}, sourceIds:['C4','D4','E4'], degreeSteps:2,
    choiceIds:[['F4','F#4','Gb4'],['G4','G#4','Ab4']], frames:[0,12000,30000,48000], wantedRule:'tonal',
  }),
  transfer: define({
    id:'transfer', key:'F major', keySignature:{B:'b'}, sourceIds:['F4','A4','G4'], degreeSteps:-2,
    choiceIds:[['F4','F#4','Gb4'],['Eb4','E4','Fb4']], frames:[0,14400,26400,48000], wantedRule:'real',
  }),
});

const draftOwners = new WeakMap();
const issuedPreviews = new WeakSet();
const getCase = id => typeof id === 'string' && Object.hasOwn(CASES,id) ? CASES[id] : null;

function newDraft(item,rule,noteIds) {
  const draft = Object.freeze({rule,noteIds:Object.freeze(noteIds)});
  draftOwners.set(draft,item);
  return draft;
}
export function makeDraft(caseId) {
  const item = getCase(caseId);
  return item ? newDraft(item,null,[null,null]) : null;
}
export function setRule(draft,rule) {
  const item = draftOwners.get(draft);
  if (!item) return null;
  if ((rule !== null && !RULES.includes(rule)) || rule === draft.rule) return draft;
  return newDraft(item,rule,draft.noteIds);
}
export function setNote(draft,index,noteId) {
  const item = draftOwners.get(draft);
  if (!item) return null;
  if (index !== 0 && index !== 1) return draft;
  if ((noteId !== null && !item.choices[index].some(note => note.id === noteId)) ||
      draft.noteIds[index] === noteId) return draft;
  const noteIds = [...draft.noteIds];
  noteIds[index] = noteId;
  return newDraft(item,draft.rule,noteIds);
}
export function gradeDraft(caseId,draft) {
  const item = getCase(caseId);
  if (!item || draftOwners.get(draft) !== item) return null;
  const wanted = item[item.wantedRule];
  const rule = draft.rule === item.wantedRule;
  const notes = Object.freeze(draft.noteIds.map((id,index) => {
    const picked = item.choices[index].find(note => note.id === id);
    const required = wanted[index+1];
    return Object.freeze({pitch:picked?.midi === required.midi,spelling:picked?.id === required.id});
  }));
  return Object.freeze({rule,notes,passed:rule && notes.every(note => note.pitch && note.spelling)});
}
export function makePreview(caseId,draft,options = {}) {
  const item = getCase(caseId);
  if (!item || draftOwners.get(draft) !== item || !options || typeof options !== 'object') return null;
  const kind = options.kind === undefined ? 'draft' : options.kind;
  if (!KINDS.includes(kind)) return null;
  let notes;
  if (kind === 'draft') {
    const moved = draft.noteIds.map((id,index) => item.choices[index].find(note => note.id === id));
    if (!moved.every(Boolean)) return null;
    // Hearing the physical edits does not make the proposed rule true, and
    // comparing two spellings of the same MIDI pitch gives identical sound.
    notes = Object.freeze([item.anchor,...moved]);
  } else {
    notes = item[kind];
  }
  const plan = Object.freeze({caseId,kind,notes,frames:item.frames,sampleRate:SAMPLE_RATE,totalFrames:TOTAL_FRAMES});
  issuedPreviews.add(plan);
  return plan;
}
export function isSequenceStaircasePreview(plan) {
  return issuedPreviews.has(plan);
}
