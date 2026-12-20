// Optional French weak-e study. Original music and neutral model cues, not pronunciation.
const TARGETS = Object.freeze(['brume','ending']);
const SCOPES = Object.freeze(['mix','score','voice','piano','marks']);
const NO_STEPS = Object.freeze([]);
const F = Object.freeze;
const VOICE = F({wave:'sine',gain:.095,attackMs:7,releaseMs:18});
const PIANO = F({wave:'triangle',gain:.071,attackMs:5,releaseMs:24});
const MARK = F({wave:'sine',gain:.044,attackMs:3,releaseMs:7});
const MARK_HZ = 1050;
const MARK_MS = 24;
const freq = midi => 440*2**((midi-69)/12);

function make(id,title,text,meter,tickMs,answerTick,words,notes,underlay,piano) {
  return F({
    id,title,text,meter,tickMs,answerTick,durationMs:(answerTick+2)*tickMs,
    targets:F(words.map(([word,context],i)=>F({id:TARGETS[i],word,context}))),
    notes:F(notes.map(([atTick,endTick,midi,syllabic='entry',target=null],i)=>F({
      id:'n'+(i+1),atTick,endTick,midi,syllabic,target,lyric:underlay[i],
    }))),
    piano:F(piano.map(([startTick,endTick,midi],i)=>F({id:'piano-'+(i+1),startTick,endTick,midi}))),
  });
}
const STUDIES = F({
  guide:make('guide','诗行和谱面','La brume se lève.','4/4',230,8,
    [['brume','before-consonant'],['lève','line-final']],
    [
      [0,1,62],[1,3,65],[3,4,64,'entry','brume'],
      [4,5,62],[5,7,65],[7,8,62,'entry','ending'],
    ],
    ['La','bru','me','se','lè','ve'],
    [[0,2,50],[4,6,57],[8,9,50],[8,10,57]],
  ),
  transfer:make('transfer','换句读谱','La brume avance.','3/4',310,6,
    [['brume','before-vowel'],['avance','line-final']],
    [
      [0,1,67],[1,2,70],[2,3,69,'continue'],
      [3,4,67],[4,5,69],[5,6,67,'entry','ending'],
    ],
    ['La','bru','bru','a','van','ce'],
    [[0,2,55],[3,5,62],[6,7,55],[6,8,62]],
  ),
});
const item = id => typeof id==='string' && Object.hasOwn(STUDIES,id) ? STUDIES[id] : null;
const exact = (v,keys) => v!==null && typeof v==='object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length===keys.length && keys.every(k=>Object.hasOwn(v,k));
const verseOK = v => v===null || typeof v==='boolean';
const anchorOK = (s,v) => v===null || v==='none' || s.notes.some(n=>n.id===v);
const valid = (s,d) => s!==null && exact(d,['verse','anchors']) &&
  exact(d.verse,TARGETS) && exact(d.anchors,TARGETS) &&
  TARGETS.every(t=>verseOK(d.verse[t]) && anchorOK(s,d.anchors[t]));
const copy = values => F(Object.fromEntries(TARGETS.map(target=>[target,values[target]])));
const freezeDraft = d => F({verse:copy(d.verse),anchors:copy(d.anchors)});

export function getStudy(id) {
  const s=item(id);
  if(!s)return null;
  const {title,text,meter,tickMs,answerTick,durationMs}=s;
  return F({
    id,title,text,meter,tickMs,answerTick,durationMs,
    targets:F(s.targets.map(({id,word})=>F({id,word}))),
    notes:F(s.notes.map(({id,atTick,endTick,midi,syllabic,lyric})=>F({id,atTick,endTick,midi,syllabic,lyric}))),
  });
}

export function emptyDraft(id) {
  if(!item(id))return null;
  const blank=Object.fromEntries(TARGETS.map(t=>[t,null]));
  return freezeDraft({verse:blank,anchors:blank});
}

export function update(id,draft,action) {
  const s=item(id);
  if(!valid(s,draft)||!exact(action,['type','target','value'])||!TARGETS.includes(action.target))return null;
  const {type,target,value}=action;
  if(type==='verse'&&verseOK(value))return freezeDraft({...draft,verse:{...draft.verse,[target]:value}});
  if(type==='anchor'&&anchorOK(s,value))return freezeDraft({...draft,anchors:{...draft.anchors,[target]:value}});
  return null;
}
function expectAnchor(s,id) {
  const rows=s.notes.filter(n=>n.target===id && n.syllabic==='entry');
  return rows.length===0?'none':rows.length===1?rows[0].id:null;
}

export function grade(id,draft) {
  const s=item(id);
  if(!valid(s,draft))return null;
  const targets=F(Object.fromEntries(s.targets.map(({id,context})=>{
    const expected=expectAnchor(s,id);
    const axes={
      complete:draft.verse[id]!==null && draft.anchors[id]!==null,
      // Only the two authored poem contexts, not a general test of spoken French.
      verse:draft.verse[id]===(context==='before-consonant'),
      score:expected!==null && draft.anchors[id]===expected,
    };
    return [id,F({...axes,passed:Object.values(axes).every(Boolean)})];
  })));
  const every=k=>TARGETS.every(id=>targets[id][k]);
  return F({complete:every('complete'),verse:every('verse'),score:every('score'),targets,passed:every('passed')});
}

function event(id,role,startTick,startMs,endMs,midi,hz,amp,steps=NO_STEPS) {
  return {id,role,startTick,startMs,endMs,durationMs:endMs-startMs,midi,hz,...amp,steps};
}
function voiceEvents(s) {
  const groups=[];
  for(const note of s.notes) {
    if(note.syllabic==='entry')groups.push([note]);
    else groups.at(-1).push(note);
  }
  return groups.map(group=>{
    const first=group[0], end=group.at(-1).endTick, tickMs=s.tickMs;
    const steps=F(group.map(n=>F({note:n.id,atTick:n.atTick,atMs:n.atTick*tickMs,midi:n.midi,hz:freq(n.midi)})));
    return F(event('voice-'+first.id,'voice',first.atTick,first.atTick*tickMs,end*tickMs,
      first.midi,steps[0].hz,VOICE,steps));
  });
}
function pianoEvents(s) {
  return s.piano.map(n=>F(event(n.id,'piano',n.startTick,n.startTick*s.tickMs,n.endTick*s.tickMs,n.midi,freq(n.midi),PIANO)));
}
function markers(s,draft) {
  return TARGETS.flatMap(target=>{
    const note=s.notes.find(n=>n.id===draft.anchors[target]);
    if(!note)return [];
    const startMs=note.atTick*s.tickMs;
    return [F({...event('marker-'+target,'marker',note.atTick,startMs,startMs+MARK_MS,null,MARK_HZ,MARK),target,note:note.id})];
  });
}

export function auditionPlan(id,draft,options={scope:'mix'}) {
  const s=item(id);
  if(!valid(s,draft)||!exact(options,['scope'])||!SCOPES.includes(options.scope))return null;
  const {scope}=options;
  const events=[
    ...(['mix','score','voice'].includes(scope)?voiceEvents(s):[]),
    ...(['mix','score','piano'].includes(scope)?pianoEvents(s):[]),
    ...(['mix','marks'].includes(scope)?markers(s,draft):[]),
  ].sort((a,b)=>a.startMs-b.startMs||(a.id<b.id?-1:a.id>b.id?1:0));
  return F({id,scope,durationMs:s.durationMs,events:F(events)});
}
