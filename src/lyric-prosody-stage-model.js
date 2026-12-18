const freeze = Object.freeze;
const list = v => freeze(v.map(x => Array.isArray(x) ? freeze(x) : x));
export const VERSIONS = freeze(['a', 'b']);
export const TICKS = 16;
function score(pitches, lengths) {
  let at = 0;
  return freeze(pitches.map((pitch, i) => {
    const length = lengths[i], note = freeze({ at, length, pitch });
    at += length;
    return note;
  }));
}
const commission = ({ notes, syllables, lexical, readings, ...rest }) => freeze({
  ...rest, notes, syllables:freeze(syllables), lexical:list(lexical),
  readings:freeze(Object.fromEntries(VERSIONS.map((id, i) => [id, freeze(readings[i])]))),
});
export const CASES = freeze({
  guide:commission({
    title:'蓝灯过港', text:'Blue lanterns cross the harbor.', tempo:90, register:'G 大调音列',
    notes:score([67,69,71,69,67,66,64,67,64,66,67], [2,1,1,2,1,1,1,1,1,2,2]),
    syllables:['Blue','lan-','terns','cross','the','har-','bor'],
    lexical:[[1,2],[5,6]],
    readings:[
      { focus:0, context:'Does the story follow the blue lanterns or the red ones?', note:'对照颜色：蓝灯，不是红灯。' },
      { focus:5, context:'Do they cross the harbor or the square?', note:'对照地点：港口，不是广场。' },
    ],
  }),
  transfer:commission({
    title:'寂静雷声', text:'We carried quiet thunder.', tempo:111, register:'D 小调音列',
    notes:score([62,65,67,69,70,69,67,65,69,65,62], [1,2,1,1,2,1,1,1,1,2,2]),
    syllables:['We','car-','ried','qui-','et','thun-','der'],
    lexical:[[1,2],[3,4],[5,6]],
    readings:[
      { focus:3, context:'Was that thunder quiet or loud?', note:'对照轻重：低声的雷，不是轰响的雷。' },
      { focus:5, context:'Were you carrying a bell sound or thunder?', note:'对照对象：雷声，不是钟声。' },
    ],
  }),
});
export const tickSeconds = score => 30 / score.tempo;
export const noteName = midi => ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][midi%12] + (Math.floor(midi/12)-1);

export function toggleBoundary(brief, source, index) {
  if (!Number.isInteger(index) || index < 1 || index >= brief.notes.length) return source;
  return source.includes(index) ? source.filter(n=>n!==index) : [...source,index].sort((a,b)=>a-b);
}
export function underlay(brief, starts) {
  if (!Array.isArray(starts) || starts[0]!==0 || [...starts].some((n,i)=>
    !Number.isInteger(n) || n<0 || n>=brief.notes.length || (i>0 && n<=starts[i-1]))) return [];
  return starts.map((noteIndex,i)=>{
    const next = starts[i+1]??brief.notes.length, notes = brief.notes.slice(noteIndex,next);
    const at = notes[0].at, last = notes.at(-1);
    return { index:i, noteIndex, notes, at, length:last.at+last.length-at, syllable:brief.syllables[i]??null };
  });
}
export function assess(brief, id, starts) {
  if (!brief.readings[id] || !VERSIONS.includes(id)) return {pass:false, checks:[]};
  const groups = underlay(brief,starts);
  const targetIndex = brief.readings[id].focus, rivalIndex = brief.readings[id==='a'?'b':'a'].focus;
  const count = groups.length === brief.syllables.length;
  const space = count && groups.every(g=>g.notes.length<=3);
  const word = count && brief.lexical.every(([strong,weak])=>groups[strong].length>=groups[weak].length);
  const focus = count && groups[targetIndex].notes.length>=2 &&
    groups[targetIndex].length>=groups[rivalIndex].length+2 &&
    groups.every(g=>g.length<=groups[targetIndex].length);
  const checks = [
    {id:'text',pass:count,label:'每个音节有一个起点'},
    {id:'span',pass:space,label:'一个音节占连续 1–3 个音'},
    {id:'word',pass:word,label:'每个多音节词的标定首音节不比后音节短'},
    {id:'focus',pass:focus,label:'本次焦点占至少两个音、不短于其他音节，并比对照音节至少长两个八分单位'},
  ];
  return {pass:checks.every(c=>c.pass), checks};
}
export function makeAudioPlan(brief, starts=null) {
  const step=tickSeconds(brief);
  const groups=underlay(brief, starts ?? brief.notes.map((_,i)=>i));
  return {
    duration:TICKS*step, step,
    voices:groups.map(g=>({index:g.index,at:g.at*step,length:g.length*step,
      notes:g.notes.map(n=>({at:n.at*step,pitch:n.pitch}))})),
  };
}
