// Authored eight-bar examples. Neither faster surface rhythm nor a changed
// chord is used as a proxy for the length of a grouping or for its source.
const freeze = (x) => {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) {
    Object.values(x).forEach(freeze);
    Object.freeze(x);
  }
  return x;
};
const spans = freeze([
  {id:'split',label:'两个一小节单元'},
  {id:'whole',label:'一个两小节原型'},
]);
const names = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const sentenceNoteName = (midi) => names[midi%12]+(Math.floor(midi/12)-1);

const scores = freeze({
  guide: {
    title:'铜轨 · C 大调',key:'C 大调',bpm:120,
    brief:'开头一个两小节基本乐思出现两次。续部改用两个独立的一小节单元，各自保留基本乐思第 1 小节的音程轮廓（允许整体移位）。结尾两小节已经写好。',
    source:'head',order:['foil','head','tail'],
    labels:{foil:'甲片',head:'乙片',tail:'丙片'},
    onsets:[0,1,2.5], lengths:[.75,1,1.25],
    basic:[[72,76,79],[72,79,76]],
    foil:[0,-5,4], bridge:[74,62], wholeTranspose:2,
    closing:[67,74,71], final:[72,3.5],
    chords:[[48,60,64],[48,60,67],[48,60,64],[48,60,67],
      [50,57,66],[50,57,66],[43,59,62],[48,60,64]],
  },
  transfer: {
    title:'石轨 · F 大调',key:'F 大调',bpm:150,
    brief:'同是一个两小节基本乐思出现两次，但这次取基本乐思的第 2 小节。让两个一小节单元分别保留这段音程轮廓，不去改末尾两小节。',
    source:'tail',order:['head','foil','tail'],
    labels:{head:'丁片',foil:'戊片',tail:'己片'},
    onsets:[0,.75,2], lengths:[.5,.9,1.5],
    basic:[[65,69,60],[65,72,69]],
    foil:[0,4,7], bridge:[72,60], wholeTranspose:7,
    closing:[67,70,72], final:[65,3.45],
    chords:[[53,57,60],[53,60,69],[53,57,60],[53,60,69],
      [48,55,64],[48,55,64],[48,58,64],[53,57,60]],
  },
});
const relatives = (pitches) => pitches.map((midi) => midi-pitches[0]);
const templates = (s) => ({head:relatives(s.basic[0]),tail:relatives(s.basic[1]),foil:s.foil});
const notation = (s, pitches) => pitches.map((midi,i) =>
  ({beat:s.onsets[i],beats:s.lengths[i],midi}));
const described = (id, s) => ({
  id,title:s.title,brief:s.brief,key:s.key,bpm:s.bpm,
  opening:[0,1,0,1].map((j,i)=>({bar:i+1,notes:notation(s,s.basic[j])})),
  cadence:[{bar:7,notes:notation(s,s.closing)},{bar:8,notes:[{midi:s.final[0],beat:0,beats:s.final[1]}]}],
  cards:s.order.map((part)=>({id:part,label:s.labels[part],
    detail:templates(s)[part].map((d)=>d>0?'+'+d:String(d)).join(' / ')+' 半音（相对首音）',
    intervals:templates(s)[part],
  })),
  spans,
});
const cases = freeze(Object.fromEntries(Object.entries(scores).map(([id,s])=>[id,described(id,s)])));
const draftOwners = new WeakSet();
const makeDraft = (x) => { const d=freeze(x); draftOwners.add(d); return d; };
const same = (a,b) => a.length===b.length && a.every((x,i)=>x===b[i]);

export function getSentenceCase(id) {
  return typeof id==='string' && Object.hasOwn(cases,id) ? cases[id] : null;
}
export function createSentenceDraft(id) {
  return getSentenceCase(id) ? makeDraft({caseId:id,span:null,bar5:null,bar6:null}) : null;
}
export function updateSentenceDraft(draft,{field,value}={}) {
  if(!draftOwners.has(draft))return null;
  const options = field==='span' ? spans
    : (field==='bar5'||field==='bar6') ? getSentenceCase(draft.caseId).cards : null;
  if (!options || (value!==null && !options.some((o)=>o.id===value)) || draft[field]===value) return draft;
  return makeDraft({...draft,[field]:value});
}
const writtenBars = (s,d) => {
  if (d.span==='whole') return s.basic.map((pitches)=>pitches.map((midi)=>midi+s.wholeTranspose));
  const opts=templates(s);
  return [d.bar5,d.bar6].map((pick,i)=>pick ? opts[pick].map((n)=>s.bridge[i]+n) : null);
};
export function gradeSentenceDraft(draft) {
  if(!draftOwners.has(draft))return null;
  const s=scores[draft.caseId], span=draft.span==='split';
  const [first,second]=writtenBars(s,draft);
  const target=templates(s)[s.source];
  const bar5=!!first && same(relatives(first),target);
  const bar6=!!second && same(relatives(second),target);
  const complete=draft.span==='whole' || (span&&!!first&&!!second);
  return freeze({complete,pass:complete&&span&&bar5&&bar6,span,bar5,bar6});
}
export function sentencePlan(caseId,mode,draft) {
  if(!getSentenceCase(caseId) || !['anchors','reference','draft'].includes(mode))return null;
  const s=scores[caseId], beatSeconds=60/s.bpm;
  if (mode==='draft' && (!draftOwners.has(draft)||draft.caseId!==caseId||!gradeSentenceDraft(draft).complete))return null;
  const bars = mode==='anchors' ? [null,null]
    : writtenBars(s,mode==='reference' ? {span:'split',bar5:s.source,bar6:s.source} : draft);
  const melody=[...s.basic,...s.basic,...bars,s.closing,[s.final[0]]];
  const events=[];
  const event=(bar,role,midi,beat,beats)=>{
    const at=(4*(bar-1)+beat)*beatSeconds;
    events.push({role,bar,midi,at,duration:beats*beatSeconds});
  };
  melody.forEach((pitches,i)=>{
    if(!pitches)return; // Anchor-only playback cannot reveal even harmonic ticks of the answer area.
    const bar=i+1;
    pitches.forEach((midi,k)=>event(bar,'melody',midi,bar===8?0:s.onsets[k],bar===8?s.final[1]:s.lengths[k]));
    const [bass,...tones]=s.chords[i];
    event(bar,'bass',bass,0,3.60);
    for(const midi of tones)event(bar,'harmony',midi,0,3.52);
  });
  return freeze({caseId,mode,bpm:s.bpm,beatSeconds,duration:32*beatSeconds,
    spans:mode==='anchors' ? [] : mode==='draft'&&draft.span==='whole' ? [[5,6]] : [[5],[6]],events});
}
