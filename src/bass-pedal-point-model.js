// M345: original held-low-voice drills. Admit only written pitch-class
// membership and actual continuity across these three fixed harmonic spans.
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const source=freeze({
  title:'Music Theory for the 21st-Century Classroom · Pedal Point',
  url:'https://musictheory.pugetsound.edu/mt21c/PedalPoint.html',
  note:'参考教材中固定声部穿过变化和声的关系；两段和声与合成声音为本练习原创，不是教材转录或历史演奏。这里要求持续而不是重击，不据此否定其他语境中的重复固定音。',
});
const takes=freeze([{id:'a',label:'版本甲'},{id:'b',label:'版本乙'}]);
const relationOptions=freeze([
  {id:'member',label:'低音是本段上方和声的成员'},
  {id:'foreign',label:'低音不是本段上方和声的成员'},
]);
const basisOptions=freeze([
  {id:'held-through-foreign',label:'同一个低音不重起，穿过不含它的中间和声'},
  {id:'same-pitch-only',label:'只要三段低音音高相同，就可判定为持续'},
  {id:'chord-tone-throughout',label:'低音必须一直是各段上方和声的成员'},
]);
const leadMs=80, tailMs=100, sampleRate=48000, samplesPerMs=48;
const upper=freeze({gain:.045,attackMs:8,releaseMs:32});
const pedal=freeze({gain:.16,attackMs:14,releaseMs:34});
const spanIds=freeze([0,1,2]);
function makeStudy(id,title,brief,spanMs,pedalPitch,chords){
  const spans=chords.map(([chord,pitches],id)=>{
    const atMs=leadMs+id*spanMs,endMs=atMs+spanMs;
    return {id,label:['第一段','第二段','第三段'][id],chord,pitches,atMs,endMs};
  });
  return {id,title,brief,spanMs,leadMs,pedalPitch,spans,takes,relationOptions,basisOptions,source};
}
const studies=freeze({
  guide:makeStudy('guide','导练 · 三块和声桥板',
    '先看三段上方和声，再比较甲乙的低音。同一音高可以跨过两处接缝，也可以在接缝重新起音；逐段判断该低音是否已经包含在上方和声。',
    560,48,[['C',[60,64,67]],['G7',[59,62,65,67]],['F',[60,65,69]]]),
  transfer:makeStudy('transfer','迁移 · 更低一层的桥索',
    '新的低音音区、和声与时钟仍分成三段。分清低音是否持续与它何时是和声成员，不能凭版本顺序、最低音名或重新起音来改写上方和声。',
    460,40,[['E',[64,68,71]],['B7',[63,66,69,71]],['C♯m',[61,64,68]]]),
});
const continuousTake=freeze({guide:'a',transfer:'b'});
const isOwn=(object,key)=>Object.hasOwn(object,key);
const isOwnData=(object,key)=>isOwn(Object.getOwnPropertyDescriptor(object,key)??{},'value');
const exact=(object,keys)=>object!==null&&typeof object==='object'&&
  (Object.getPrototypeOf(object)===null||Object.getPrototypeOf(object)===Object.prototype)&&
  Reflect.ownKeys(object).length===keys.length&&keys.every(key=>isOwnData(object,key));
const hasOption=(options,value)=>options.some(row=>row.id===value);
const selected=(options,value)=>value===null||hasOption(options,value);
const draftFields=['caseId','take','relations','basis'];
function validRelations(study,relations){
  return Array.isArray(relations)&&Object.getPrototypeOf(relations)===Array.prototype&&relations.length===3&&
    Reflect.ownKeys(relations).length===4&&spanIds.every(i=>
      isOwnData(relations,String(i))&&selected(study.relationOptions,relations[i]));
}
function validDraft(study,draft){
  return study&&exact(draft,draftFields)&&draft.caseId===study.id&&
    selected(study.takes,draft.take)&&validRelations(study,draft.relations)&&selected(study.basisOptions,draft.basis);
}
export const getStudy=id=>typeof id==='string'&&isOwn(studies,id)?studies[id]:null;
export function emptyDraft(id){
  return getStudy(id)?freeze({caseId:id,take:null,relations:[null,null,null],basis:null}):null;
}
export function update(id,draft,action){
  const study=getStudy(id);
  if(!validDraft(study,draft))return null;
  if(exact(action,['type','index','value'])&&action.type==='relation'&&
     spanIds.includes(action.index)&&selected(study.relationOptions,action.value)){
    const relations=[...draft.relations];
    relations[action.index]=action.value;
    return freeze({...draft,relations});
  }
  if(!exact(action,['type','value']))return null;
  const {type,value}=action;
  if((type==='take'&&selected(study.takes,value))||(type==='basis'&&selected(study.basisOptions,value)))
    return freeze({...draft,relations:[...draft.relations],[type]:value});
  return null;
}
function pedalWindows(study,take){
  if(take==='upper')return [];
  const spans=study.spans;
  if(take===continuousTake[study.id])return [{id:'pedal-sustain',span:null,atMs:spans[0].atMs,endMs:spans.at(-1).endMs}];
  return spans.map(s=>({id:'pedal-'+s.id,span:s.id,atMs:s.atMs,endMs:s.endMs}));
}
const pitchClass=pitch=>pitch%12;
export function grade(id,draft){
  const study=getStudy(id);
  if(!validDraft(study,draft))return null;
  const complete=draft.take!==null&&draft.relations.every(value=>value!==null)&&draft.basis!==null;
  const allowedRelations=study.spans.map(span=>span.pitches.some(p=>pitchClass(p)===pitchClass(study.pedalPitch))?'member':'foreign');
  const membership=allowedRelations.map((key,i)=>draft.relations[i]===key);
  const windows=draft.take===null?[]:pedalWindows(study,draft.take);
  const middle=study.spans[1];
  const continuity=windows.some(w=>w.atMs<middle.atMs&&w.endMs>middle.endMs);
  const basis=draft.basis==='held-through-foreign';
  return freeze({complete,continuity,membership,basis,
    passed:complete&&continuity&&membership.every(Boolean)&&basis});
}
function event(id,role,span,pitch,atMs,endMs,voice){
  return {id,role,span,pitch,atMs,endMs,startSample:atMs*samplesPerMs,endSample:endMs*samplesPerMs,
    hz:440*2**((pitch-69)/12),...voice,wave:'sine'};
}
export function auditionPlan(id,source){
  const study=getStudy(id);
  if(!study||!['upper','a','b'].includes(source))return null;
  const events=study.spans.flatMap(s=>s.pitches.map(pitch=>
    event('upper-'+s.id+'-'+pitch,'upper',s.id,pitch,s.atMs,s.endMs,upper)));
  for(const w of pedalWindows(study,source)){
    events.push(event(w.id,'pedal',w.span,study.pedalPitch,w.atMs,w.endMs,pedal));
  }
  events.sort((a,b)=>a.atMs-b.atMs||a.pitch-b.pitch);
  const durationMs=study.spans.at(-1).endMs+tailMs;
  return freeze({caseId:id,source,spanMs:study.spanMs,sampleRate,durationMs,durationSamples:durationMs*samplesPerMs,events});
}
