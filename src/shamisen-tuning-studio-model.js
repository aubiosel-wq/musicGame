// Three-string tuning lesson: original equal-tempered reference samples,
// not a prescription for absolute tuning, string tension or real timbre.
export const AXES=Object.freeze(['middle','upper','probe']);
export const STRINGS=Object.freeze(['one','two','three']);
const MIDDLE=Object.freeze(['home','up-half','up-whole']);
const UPPER=Object.freeze(['home','down-half','down-whole']);
const NAMES=Object.freeze(['一の糸','二の糸','三の糸']);
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  for(const child of Object.values(x))freeze(child);
  Object.freeze(x);
 }
 return x;
};
const n=(midi,note)=>({midi,note});
const rows=freeze([
 {
  id:'guide',title:'引导工单 · 二上り',key:'本课参考：一の糸 C4',
  task:'先听本調子。保留一の糸，把弦组调成二上り，再选只需比较哪一条弦，就能把指定调弦与本調子区分开。',
  targetName:'二上り（にあがり）',
  fixed:n(60,'C4'),middle:[n(65,'F4'),n(66,'F♯4'),n(67,'G4')],
  upper:[n(72,'C5'),n(71,'B4'),n(70,'B♭4')],
  solution:{middle:'up-whole',upper:'home',probe:'two'},
  windows:[[80,480],[560,960],[1040,1440]],durationMs:1560,
 },
 {
  id:'transfer',title:'迁移工单 · 三下り',key:'本课参考：一の糸 D4',
  task:'一の糸换成固定的 D4。先对照这一套本調子，再调成三下り。最后选仅靠哪一条弦的前后对照，就能区分这两种调弦。',
  targetName:'三下り（さんさがり）',
  fixed:n(62,'D4'),middle:[n(67,'G4'),n(68,'G♯4'),n(69,'A4')],
  upper:[n(74,'D5'),n(73,'C♯5'),n(72,'C5')],
  solution:{middle:'home',upper:'down-whole',probe:'three'},
  windows:[[80,520],[600,1040],[1120,1560]],durationMs:1680,
 },
]);
const opt=(id,label)=>({id,label});
const choicesFor=r=>({
 middle:MIDDLE.map((id,i)=>opt(id,['保留','升半音','升全音'][i]+' · '+r.middle[i].note)),
 upper:UPPER.map((id,i)=>opt(id,['保留','降半音','降全音'][i]+' · '+r.upper[i].note)),
 probe:STRINGS.map((id,i)=>opt(id,'只比'+NAMES[i])),
});
export const CASES=freeze(rows.map(r=>({
 id:r.id,title:r.title,key:r.key,task:r.task,fixed:r.fixed,
 referenceName:'本調子（ほんちょうし）',targetName:r.targetName,choices:choicesFor(r),
})));
export const getCase=id=>CASES.find(c=>c.id===id)??null;
export const emptyDraft=()=>({middle:null,upper:null,probe:null});

function validate(id,draft,ready){
 const row=rows.find(r=>r.id===id);
 if(!row||!draft||typeof draft!=='object'||Array.isArray(draft)||
   Object.keys(draft).length!==AXES.length||!AXES.every(k=>Object.hasOwn(draft,k))||
   !MIDDLE.includes(draft.middle)||!UPPER.includes(draft.upper)||
   (!STRINGS.includes(draft.probe)&&(ready||draft.probe!==null)))return null;
 return row;
}
function pitches(r,draft){
 return [r.fixed,r.middle[MIDDLE.indexOf(draft.middle)],r.upper[UPPER.indexOf(draft.upper)]];
}
export function grade(id,draft){
 const row=validate(id,draft,true);
 if(!row)return freeze({ready:false,passed:false,axes:{middle:false,upper:false,probe:false},feedback:{}});
 const axes=Object.fromEntries(AXES.map(k=>[k,draft[k]===row.solution[k]]));
 const [,selectedMiddle,selectedUpper]=pitches(row,draft);
 const [,expectedMiddle,expectedUpper]=pitches(row,row.solution);
 const chosenIndex=STRINGS.indexOf(draft.probe),correctIndex=STRINGS.indexOf(row.solution.probe);
 const [base,target]=[pitches(row,{middle:'home',upper:'home'}),pitches(row,row.solution)];
 const name=NAMES[chosenIndex],now=base[chosenIndex].note;
 return freeze({ready:true,passed:AXES.every(k=>axes[k]),axes,feedback:{
  middle:'二の糸写成 '+selectedMiddle.note+'。'+(axes.middle?'符合这张工单。':'指定调弦要求 '+expectedMiddle.note+'。'),
  upper:'三の糸写成 '+selectedUpper.note+'。'+(axes.upper?'符合这张工单。':'指定调弦要求 '+expectedUpper.note+'。'),
  probe:axes.probe?'本調子到指定调弦，'+name+'从 '+now+' 变为 '+target[chosenIndex].note+'，单比这一弦就能区分。':
   name+'在本調子和指定调弦中都是 '+now+'，单凭它不能区分，应比较'+NAMES[correctIndex]+'。'
 }});
}

function planFor(row,pitch){
 const notes=pitch.map((tone,i)=>({string:STRINGS[i],...tone}));
 const events=notes.map((note,i)=>({...note,startMs:row.windows[i][0],endMs:row.windows[i][1]}));
 const intervals=[notes[1].midi-notes[0].midi,notes[2].midi-notes[1].midi];
 return freeze({id:row.id,durationMs:row.durationMs,events,notes,intervals});
}
export function makeReferencePlan(id){
 const row=rows.find(r=>r.id===id);
 return row?planFor(row,pitches(row,{middle:'home',upper:'home'})):null;
}
export function makePlan(id,draft){
 const row=validate(id,draft,false);
 return row?planFor(row,pitches(row,draft)):null;
}

const shapes=freeze([
 {amp:.22,decay:.265,partials:[1,.34,.18,.07]},
 {amp:.20,decay:.235,partials:[1,.39,.17,.08]},
 {amp:.19,decay:.205,partials:[1,.42,.14,.06]},
]);
export function renderPcm(plan,sampleRate=48000,scope='all'){
 if(!Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>192000||
   !(scope==='all'||STRINGS.includes(scope)))throw new RangeError('Unsupported shamisen audition settings');
 if(plan===null)return new Float32Array(0);
 const row=plan&&rows.find(r=>r.id===plan.id);
 if(!row||plan.durationMs!==row.durationMs||!Array.isArray(plan.events)||plan.events.length!==STRINGS.length)
  throw new TypeError('Invalid shamisen audition plan');
 const notes=[[row.fixed],row.middle,row.upper],frame=ms=>Math.round(ms*sampleRate/1000);
 const out=new Float32Array(frame(row.durationMs));
 const attack=frame(8),release=frame(52);
 for(const [index,string] of STRINGS.entries()){
  const e=plan.events[index],[lo,hi]=row.windows[index];
  if(!e||e.string!==string||e.startMs!==lo||e.endMs!==hi||
    !notes[index].some(n=>n.midi===e.midi&&n.note===e.note))throw new TypeError('Invalid shamisen audition string');
  if(scope!=='all'&&scope!==string)continue;
  const {amp,decay,partials}=shapes[index],first=frame(lo),end=frame(hi);
  const angular=2*Math.PI*440*2**((e.midi-69)/12);
  for(let i=first;i<end;i++){
   const k=i-first,t=k/sampleRate,phase=angular*t;
   const gate=Math.max(0,Math.min(1,k/attack,(end-1-i)/release));
   if(gate===0)continue; // Leave exact positive silence at authored endpoints.
   let sum=0;
   for(let j=0;j<partials.length;j++)sum+=partials[j]*Math.sin((j+1)*phase);
   out[i]=amp*gate*Math.exp(-t/decay)*sum;
  }
 }
 return out;
}
