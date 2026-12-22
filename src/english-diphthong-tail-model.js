// An original lyric-diction exercise, not pronunciation or vocal-physiology
// assessment. Cambridge pronunciation labels are US speech labels; the spacing
// of note and vowel cues below belongs only to these two authored tasks.
export const ENGLISH_DIPHTHONG_RATE=48000;
const glideFrames=1920;
const IDs=['early','tail-a','tail-b','late'];
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    for(const child of Object.values(value))freeze(child);
    Object.freeze(value);
  }
  return value;
};
export const ENGLISH_DIPHTHONG_DIRECTIONS=freeze([
  {id:'nucleus-offglide',label:'主元音 → 尾滑音'},
  {id:'offglide-nucleus',label:'尾滑音 → 主元音'},
]);
export const ENGLISH_DIPHTHONG_CONNECTIONS=freeze([
  {id:'continuous',label:'保持发声，不重新起音'},
  {id:'reattack',label:'切开，重新起音'},
]);

function createCase(id,title,word,ipa,roles,notes,starts){
  return {id,title,word,ipa,notes,
    vowels:roles.map((symbol,i)=>({id:i===0?'nucleus':'offglide',ipa:symbol})),
    glideFrames,frames:notes.at(-1).end+4800,
    tailWindow:{start:starts[1],end:starts[2]},
    tails:starts.map((start,i)=>({id:IDs[i],start,label:(start/ENGLISH_DIPHTHONG_RATE).toFixed(3)+' 秒切入'}))};
}
export const ENGLISH_DIPHTHONG_CASES=freeze({
  guide:createCase('guide','引导 · 单音里的元音收尾','high','/aɪ/',['a','ɪ'],
    [{midi:65,start:4800,end:52800}],[28800,43200,45600,50400]),
  transfer:createCase('transfer','迁移 · 两个谱音仍是同一音节','go','/oʊ/',['o','ʊ'],
    [{midi:67,start:4800,end:28800},{midi:69,start:28800,end:62400}],
    [21600,52800,55200,60000]),
});

function resolve(work){
  const c=typeof work==='string'&&Object.hasOwn(ENGLISH_DIPHTHONG_CASES,work)?ENGLISH_DIPHTHONG_CASES[work]:work;
  if(c!==ENGLISH_DIPHTHONG_CASES.guide&&c!==ENGLISH_DIPHTHONG_CASES.transfer)throw new RangeError('Unknown English diphthong task');
  return c;
}
const reference=freeze({tail:'tail-a',direction:'nucleus-offglide',connection:'continuous'});
export const blankEnglishDiphthongDraft=()=>({tail:null,direction:null,connection:null});
function lookup(c,draft){
  return {
    tail:c.tails.find(t=>t.id===draft?.tail)??null,
    direction:ENGLISH_DIPHTHONG_DIRECTIONS.find(t=>t.id===draft?.direction)??null,
    connection:ENGLISH_DIPHTHONG_CONNECTIONS.find(t=>t.id===draft?.connection)??null,
  };
}
export function writeEnglishDiphthongDraft(work,draft,field,id){
  const c=resolve(work),key=lookup(c,draft);
  const valid={tail:key.tail?.id??null,direction:key.direction?.id??null,connection:key.connection?.id??null};
  const options=field==='tail'?c.tails:field==='direction'?ENGLISH_DIPHTHONG_DIRECTIONS:
    field==='connection'?ENGLISH_DIPHTHONG_CONNECTIONS:null;
  if(!options||id!==null&&!options.some(option=>option.id===id))return valid;
  return {...valid,[field]:id};
}
const transitionFor=(c,tail)=>tail?{start:tail.start,end:tail.start+c.glideFrames}:null;
export function gradeEnglishDiphthongDraft(work,draft){
  const c=resolve(work),{tail,direction:selectedDirection,connection}=lookup(c,draft);
  const transition=transitionFor(c,tail),finalNote=c.notes.at(-1);
  // Authored inclusive start window, with the entire 40 ms color transition
  // inside the final written note. Nothing is inferred from word spelling.
  const timing=Boolean(transition&&transition.start>=c.tailWindow.start&&transition.start<=c.tailWindow.end&&
    transition.start>=finalNote.start&&transition.end<=finalNote.end);
  const direction=selectedDirection?.id==='nucleus-offglide';
  const continuous=connection?.id==='continuous';
  return {timing,direction,continuous,accepted:timing&&direction&&continuous,
    complete:Boolean(tail&&selectedDirection&&connection),transition};
}
export function englishDiphthongAudioPlan(work,draft,kind='draft'){
  const c=resolve(work);
  if(kind!=='draft'&&kind!=='reference')throw new RangeError('Unknown English diphthong preview');
  const {tail,direction,connection}=lookup(c,kind==='reference'?reference:draft);
  const transition=transitionFor(c,tail),reverse=direction?.id==='offglide-nucleus';
  const glide=transition&&direction?{
    ...transition,from:reverse?'offglide':'nucleus',to:reverse?'nucleus':'offglide',
  }:null;
  // Pitch onset data is immutable as notation. Rearticulation, if requested,
  // is extra performance-envelope metadata, not a new written pitch.
  return {rate:ENGLISH_DIPHTHONG_RATE,frames:c.frames,notes:c.notes.map(n=>({...n})),glide,
    reattackAt:tail&&connection?.id==='reattack'?tail.start:null};
}
