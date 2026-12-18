export const PARTS = Object.freeze({
  clarinet: Object.freeze({ name: 'B♭ 单簧管', down: 2, notation: '实际音比记谱低大二度', color: '#91e3d0' }),
  horn: Object.freeze({ name: 'F 圆号', down: 7, notation: '实际音比记谱低纯五度', color: '#ffcc9c' }),
});
export const PART_IDS = Object.freeze(Object.keys(PARTS));
export const TOTAL = 16;
export const LOW = 55;
export const HIGH = 84;
export const LENGTHS = Object.freeze([1, 2, 3, 4]);
const NAMES = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const CHROMA = { C:0,D:2,E:4,F:5,G:7,A:9,B:11 };
export const pitchName = (pitch) => NAMES[(pitch + 12) % 12] + (Math.floor(pitch / 12) - 1);
export const sounding = (part, written) => written - PARTS[part].down;
export const written = (part, concert) => concert + PARTS[part].down;
export const hz = (pitch) => 440 * 2 ** ((pitch - 69) / 12);

export function parsePitch(value) {
  const match = /^([A-Ga-g])([#♯b♭]?)([0-8])$/.exec(String(value).trim());
  if (!match) return null;
  const letter = match[1].toUpperCase(), accidental = match[2], octave = Number(match[3]);
  const sharp = accidental === '♯' || accidental === '#';
  const pitch = (octave + 1) * 12 + CHROMA[letter] + (accidental ? (sharp ? 1 : -1) : 0);
  return pitch >= LOW && pitch <= HIGH ?
    { pitch, spelling: letter + (accidental ? (sharp ? '♯' : '♭') : '') + octave } : null;
}
const score = (name, key, bpm, clarinet, horn) => Object.freeze({
  name, key, bpm, parts: Object.freeze({
    clarinet: Object.freeze(clarinet.map(([at,pitch,length])=>Object.freeze({at,pitch,length}))),
    horn: Object.freeze(horn.map(([at,pitch,length])=>Object.freeze({at,pitch,length}))),
  }),
});
export const COACH = score('清晨校音', 'C 大调', 96,
  [[0,60,2],[2,64,2],[4,67,3],[7,65,1],[8,64,2],[12,60,4]],
  [[0,48,4],[4,55,4],[8,52,3],[11,50,1],[12,48,4]]);
export const TRANSFERS = Object.freeze([
  score('降 E 排练', 'E♭ 大调', 104,
    [[0,63,3],[3,67,1],[4,70,2],[6,65,2],[9,67,3],[12,63,4]],
    [[0,51,4],[4,58,2],[6,55,2],[8,56,3],[11,55,1],[12,51,4]]),
  score('高音声部接力', 'D 大调', 110,
    [[0,74,2],[2,73,1],[3,71,1],[4,69,4],[8,66,2],[11,69,1],[12,74,4]],
    [[0,50,3],[3,54,1],[4,57,4],[8,59,2],[10,57,2],[12,50,4]]),
  score('降 B 力度练习', 'B♭ 大调', 89,
    [[0,58,2],[2,63,2],[5,65,3],[8,67,2],[10,65,2],[12,62,2],[14,58,2]],
    [[0,53,4],[4,55,4],[8,51,2],[10,53,2],[12,58,4]]),
]);

export function putNote(notes, note) {
  const {at, pitch, length, spelling} = note;
  const parsed = parsePitch(spelling ?? pitchName(pitch));
  if (!Number.isInteger(at) || at < 0 || at >= TOTAL) return { notes, error: '起音在谱面之外。' };
  if (!parsed || parsed.pitch !== pitch) return { notes, error: '请输入 G3–C6 的音高，如 F#4。' };
  if (!LENGTHS.includes(length) || at + length > TOTAL) return { notes, error: '时值跨出了两小节。' };
  const rest = notes.filter((v) => v.at !== at);
  if (rest.some((v) => v.at < at + length && at < v.at + v.length)) return { notes, error: '同一声部的音符不能重叠。' };
  return { notes: [...rest,{at,pitch,length,spelling:parsed.spelling}].sort((a,b)=>a.at-b.at), error: '' };
}

export function correctPart(work, part) {
  return work.parts[part].map((note)=>({ ...note, pitch: written(part,note.pitch) }));
}

export function gradeScore(work, response) {
  const parts = Object.fromEntries(PART_IDS.map((part)=>{
    const expected=new Map(work.parts[part].map((note)=>[note.at,note]));
    const actual=new Map(response[part].map((note)=>[note.at,note]));
    const rows=[...new Set([...expected.keys(),...actual.keys()])].sort((a,b)=>a-b).map((at)=>{
      const target=expected.get(at)??null, player=actual.get(at)??null;
      return {at, target, player, onset:!!target&&!!player,
        pitch:!!target&&!!player&&target.pitch===sounding(part,player.pitch),
        rhythm:!!target&&!!player&&target.length===player.length};
    });
    const count=(field)=>rows.filter((row)=>row[field]).length;
    const onset=count('onset'),pitch=count('pitch'),rhythm=count('rhythm');
    const total=work.parts[part].length, extra=response[part].length-onset;
    return [part,{rows,onset,pitch,rhythm,total,extra,passed:pitch===total&&rhythm===total&&!extra}];
  }));
  return { parts, passed:PART_IDS.every((part)=>parts[part].passed) };
}
export function audioScore(work, response = null, focus = 'both') {
  const pulse = 30 / work.bpm;
  const events = PART_IDS.filter((part)=>focus==='both'||part===focus).flatMap((part)=>
    (response ? response[part] : work.parts[part]).map(({at,pitch,length})=>{
      const concert = response ? sounding(part,pitch) : pitch;
      return { part, at, length, when: at*pulse, lengthSec:length*pulse, pitch:concert, frequency:hz(concert) };
    })).sort((a,b)=>a.at-b.at);
  return {events,pulse,duration:TOTAL*pulse+.14};
}

export const guidance = (work, part, {coached, shown, submitted}) =>
  submitted || (coached && shown) ? correctPart(work,part) : [];
export const position = (at) => '第 '+(Math.floor(at/8)+1)+' 小节，第 '+(Math.floor(at%8/2)+1)+' 拍'+(at%2?'后半':'');
