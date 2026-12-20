// Original paired planing exercise for the non-functional harmony strand of
// Berklee CM-311. The bounded ear/score exercise does not infer harmonic function
// or reproduce the repertoire discussed by Hutchinson:
// https://musictheory.pugetsound.edu/mt21c/Impressionism.html
const TAKES = Object.freeze(['strict', 'scale']);
const EDITABLE_VOICES = Object.freeze(['low', 'middle']);
const VOICES = Object.freeze(['low', 'middle', 'top']);
const SCOPES = Object.freeze(['all', ...VOICES, 'pedal']);
const PITCH_RANGE = Object.freeze([42, 86]);
const MODES = Object.freeze({
  low: Object.freeze({ instrument: 'warm', gain: 0.14, pan: -0.23 }),
  middle: Object.freeze({ instrument: 'air', gain: 0.13, pan: 0.10 }),
  top: Object.freeze({ instrument: 'edge', gain: 0.12, pan: 0.23 }),
  pedal: Object.freeze({ instrument: 'floor', gain: 0.071, pan: 0 }),
});

function makeStudy(config) {
  const { anchor,pitchClasses,name,topOptions,ranges,startTicks,lengthTicks,...rest } = config;
  return Object.freeze({
    ...rest,
    tickCount: 2 * config.barTicks,
    startTicks: Object.freeze(startTicks),
    lengthTicks: Object.freeze(lengthTicks),
    anchor: Object.freeze(anchor),
    scale: Object.freeze({name,pitchClasses:Object.freeze(pitchClasses)}),
    topOptions: Object.freeze(topOptions),
    ranges: Object.freeze(Object.fromEntries(VOICES.map((p)=>[p,Object.freeze(ranges[p])]))),
    pitchRange: PITCH_RANGE,
    maxScaleStep: 2,
    brief: '先写两版共用的上声部。A 让下、中声部与上声部移动相同的半音数，B 让各声部在指定音阶中移动相同的级数。同一个低音与时间表保持不变。'
  });
}

const STUDIES = Object.freeze([
  makeStudy({
    id:'guide', title:'两组同向的和弦', meter:'4/4', barTicks:8, tickMs:220,
    startTicks:[0,3,8,11], lengthTicks:[2,3,2,4],
    anchor:[60,64,67], pedalMidi:43, name:'C 大调音阶', pitchClasses:[0,2,4,5,7,9,11],
    topOptions:[67,69,71,72,74], direction:'up',
    ranges:{low:[55,72], middle:[59,78], top:[67,74]},
  }),
  makeStudy({
    id:'transfer', title:'回程变换音阶', meter:'3/4', barTicks:6, tickMs:265,
    startTicks:[0,2,6,9], lengthTicks:[2,3,2,3],
    anchor:[53,60,68], pedalMidi:39, name:'F 多利亚音阶', pitchClasses:[5,7,8,10,0,2,3],
    topOptions:[68,67,65,63,62], direction:'down',
    ranges:{low:[43,59], middle:[50,68], top:[62,68]},
  }),
]);

const inRange = (number, min, max) => Number.isInteger(number) && number >= min && number <= max;

function exactKeys(object, keys) {
  if (!object || (Object.getPrototypeOf(object)!==Object.prototype && Object.getPrototypeOf(object)!==null)) return false;
  return Reflect.ownKeys(object).length===keys.length && keys.every((key)=>Object.hasOwn(object,key));
}

export function getStudy(id) {
  return STUDIES.find((study)=>study.id===id)??null;
}

const triple = () => [null,null,null];
const blankTake = () => ({low:triple(),middle:triple()});
const editableIndex = (i) => inRange(i,1,3);
const editablePitch = (midi) => midi===null || inRange(midi,...PITCH_RANGE);

function validTriple(values) {
  return Array.isArray(values) && values.length===3 && Reflect.ownKeys(values).length===4
    && [0,1,2].every((i)=>Object.hasOwn(values,i) && editablePitch(values[i]));
}

function validWitness(value) {
  return value===null || (exactKeys(value,['index','voice','delta']) && editableIndex(value.index)
    && EDITABLE_VOICES.includes(value.voice) && inRange(value.delta,-12,12));
}

function validDraft(draft) {
  return exactKeys(draft,['top','strict','scale','witness']) && validTriple(draft.top)
    && TAKES.every((take)=>exactKeys(draft[take],EDITABLE_VOICES) && EDITABLE_VOICES.every((voice)=>validTriple(draft[take][voice])))
    && validWitness(draft.witness);
}

function freezeDraft(draft) {
  const part = (take) => Object.freeze(Object.fromEntries(EDITABLE_VOICES.map((voice)=>[voice,Object.freeze([...draft[take][voice]])])));
  return Object.freeze({
    top:Object.freeze([...draft.top]),
    strict:part('strict'), scale:part('scale'),
    witness:draft.witness===null?null:Object.freeze({...draft.witness}),
  });
}

export function emptyDraft(id) {
  return getStudy(id)?freezeDraft({top:triple(),strict:blankTake(),scale:blankTake(),witness:null}):null;
}

function replaceAt(values,index,value) {
  return values.map((previous,i)=>i===index-1?value:previous);
}

export function update(id,draft,action) {
  if (!getStudy(id) || !validDraft(draft)) return null;
  const {type,index,value,voice,take} = action??{};
  if (type==='top' && exactKeys(action,['type','index','value']) && editableIndex(index) && editablePitch(value)) {
    if (draft.top[index-1]===value) return draft;
    return freezeDraft({...draft,top:replaceAt(draft.top,index,value),witness:null});
  }
  if (type==='voice' && exactKeys(action,['type','take','voice','index','value']) && editableIndex(index)
      && TAKES.includes(take) && EDITABLE_VOICES.includes(voice) && editablePitch(value)) {
    if (draft[take][voice][index-1]===value) return draft;
    const part = {...draft[take],[voice]:replaceAt(draft[take][voice],index,value)};
    return freezeDraft({...draft,[take]:part,witness:null});
  }
  if (type==='witness') {
    if (value===null && exactKeys(action,['type','value'])) return draft.witness===null?draft:freezeDraft({...draft,witness:null});
    if (!exactKeys(action,['type','index','voice','value'])) return draft;
    const witness={index,voice,delta:value};
    if (!validWitness(witness)) return draft;
    if (exactKeys(draft.witness,['index','voice','delta']) && Object.keys(witness).every((k)=>draft.witness[k]===witness[k])) return draft;
    return freezeDraft({...draft,witness});
  }
  return draft;
}

function voicesAt(study,draft,take,index) {
  return index===0?study.anchor:[draft[take].low[index-1], draft[take].middle[index-1], draft.top[index-1]];
}

function event(study,take,voice,index,midi,startTick,length) {
  return Object.freeze({
    id:voice==='pedal'?'pedal':voice+'-'+index,
    take, voice, index, midi, startTick, endTick:startTick+length, atMs:startTick*study.tickMs,
    durationMs:length*study.tickMs, ...MODES[voice],
  });
}

export function auditionPlan(id,draft,take,scope='all') {
  const study=getStudy(id);
  if (!study || !validDraft(draft) || !TAKES.includes(take) || !SCOPES.includes(scope)) return null;
  const events=[];
  if (scope==='all' || scope==='pedal') events.push(event(study,take,'pedal',null,study.pedalMidi,0,study.tickCount));
  if (scope!=='pedal') for (const [index,tick] of study.startTicks.entries()) {
    const written=voicesAt(study,draft,take,index);
    for (const [j,voice] of VOICES.entries()) {
      if ((scope==='all' || scope===voice) && written[j]!==null) {
        events.push(event(study,take,voice,index,written[j],tick,study.lengthTicks[index]));
      }
    }
  }
  return Object.freeze({id,take,scope,tickMs:study.tickMs,tickCount:study.tickCount,
    durationMs:study.tickCount*study.tickMs,events:Object.freeze(events)});
}

// Absolute scale-step coordinate in a labeled collection, retaining octaves.
// An out-of-collection pitch has no degree and is not silently rounded.
function degree(study,midi) {
  if (midi===null) return null;
  const root=study.scale.pitchClasses[0];
  const octave=Math.floor((midi-root)/12);
  const pc=midi%12;
  const k=study.scale.pitchClasses.indexOf(pc);
  return k<0?null:octave*7+k;
}

function deltas(from,to) {
  return from.map((start,i)=>start===null||to[i]===null?null:to[i]-start);
}

function sameDisplacement(steps) {
  return steps[2]!==null && steps.every((v)=>v===steps[2]);
}

export function grade(id,draft) {
  const study=getStudy(id);
  if (!study || !validDraft(draft)) return null;
  const anchorDegrees=study.anchor.map((pitch)=>degree(study,pitch));
  const stops=study.startTicks.map((_,index)=>{
    const a=voicesAt(study,draft,'strict',index),b=voicesAt(study,draft,'scale',index);
    const semitones=deltas(study.anchor,a),scaleSteps=deltas(anchorDegrees,b.map((pitch)=>degree(study,pitch)));
    const complete=a.every((p)=>p!==null)&&b.every((p)=>p!==null);
    const order=complete && [a,b].every(([x,y,z])=>x<y&&y<z);
    const range=[a,b].every((pitches)=>VOICES.every((p,j)=>pitches[j]!==null&&inRange(pitches[j],...study.ranges[p])));
    return Object.freeze({index,complete,order,range,strictMotion:sameDisplacement(semitones),
      scaleMotion:sameDisplacement(scaleSteps),semitones:Object.freeze(semitones),scaleSteps:Object.freeze(scaleSteps)});
  });
  const complete=stops.every((s)=>s.complete),order=stops.every((s)=>s.order),range=stops.every((s)=>s.range);
  const strictMotion=stops.every((s)=>s.strictMotion),scaleMotion=stops.every((s)=>s.scaleMotion);
  const topPitches=[study.anchor[2],...draft.top];
  const topDegrees=topPitches.map((midi)=>degree(study,midi));
  const direction=study.direction==='up'?1:-1;
  const path=topDegrees.every((x)=>x!==null) && topPitches.every((p)=>study.topOptions.includes(p))
    && topDegrees.slice(1).every((x,j)=>inRange(direction*(x-topDegrees[j]),1,study.maxScaleStep));
  const selected=draft.witness;
  const a=selected?draft.strict[selected.voice][selected.index-1]:null;
  const b=selected?draft.scale[selected.voice][selected.index-1]:null;
  const witness=a!==null&&b!==null&&a!==b&&a-b===selected.delta;
  return Object.freeze({id,complete,path,range,order,strictMotion,scaleMotion,witness,stops:Object.freeze(stops),
    passed:complete && path && range && order && strictMotion && scaleMotion && witness});
}
