// Original miniatures, not a copied score or general counterpoint qualification.
// Timothy Nord, Ithaca Theory: octave exchange, thirds/sixths and fifths/fourths:
// https://musictech.ithaca.edu/MusicTech/ICTheory/OnlineText/Form/Unit%20I/InvCpt/DblCpt.html
// Lee Rothfarb, UCSB Music 103: weak-step P5 and preparation/downward resolution
// of the ORIGINAL lower voice for an accented P5 exposed as a derived P4:
// https://rothfarb.faculty.music.ucsb.edu/courses/103/invertible-cpt.html
// This two-line exercise accepts one held-bass weak upper neighbor or a prepared
// tied upper resolution. It does not purport to encode either source's full rules.
const freeze = value => {
  if (value && typeof value==='object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);Object.freeze(value);
  }
  return value;
};
const NAMES=['C','C♯','D','E♭','E','F','F♯','G','G♯','A','B♭','B'];
const INTERVALS=['P1','m2','M2','m3','M3','P4','A4/d5','P5','m6','M6','m7','M7','P8'];
const CONS=new Set([3,4,7,8,9]);
const MOVES=new Set([0,1,2,3,4,5,7]);
const pc=n=>((n%12)+12)%12;
export const noteName=m=>NAMES[pc(m)]+(Math.floor(m/12)-1);
export const midiHz=m=>440*2**((m-69)/12);
export const PLACEMENTS = freeze([
  {id:'lower-up',line:'a',delta:12,label:'A 轨上移一组八度'},
  {id:'upper-down',line:'b',delta:-12,label:'B 轨下移一组八度'},
  {id:'lower-down',line:'a',delta:-12,label:'A 轨下移一组八度'},
  {id:'upper-up',line:'b',delta:12,label:'B 轨上移一组八度'},
]);
export const EVIDENCE=freeze(['audio-comparison','notated']);
const exchangeWays=new Set(['lower-up','upper-down']);
const VERSE=freeze(['original','exchanged']);
const LINES=freeze(['both','a','b']);
function make(id,title,key,meter,stepMs,range,scale,upper,start,witnessKind) {
  const ticks=meter*4;
  return {
    id,title,key,meter,barCount:2,tickCount:ticks,stepMs,durationMs:ticks*stepMs,seconds:ticks*stepMs/1000,
    range,witnessKind,placements:PLACEMENTS,
    allowedPitches:Array.from({length:range[1]-range[0]+1},(_,i)=>range[0]+i).filter(m=>scale.includes(pc(m))),
    upper:upper.map(([at,end,midi],i)=>({id:'b'+i,at,end,length:end-at,midi,note:noteName(midi)})),
    lowerSlots:start.map((at,i)=>{
      const end=start[i+1]??ticks;return {id:'a'+i,at,end,length:end-at};
    }),
  };
}
export const CASES=freeze({
  guide:make('guide','穹顶的两条线','F 大调音列',4,250,[53,65],[0,2,4,5,7,9,10],
    [[0,4,64],[4,8,65],[8,12,64],[12,16,65]],[0,1,2,4,6,8,10,12,14],'weak-neighbor'),
  transfer:make('transfer','换拍折返','E 自然小调音列',3,300,[52,64],[0,2,4,6,7,9,11],
    [[0,2,64],[2,4,66],[4,6,59],[6,10,62],[10,12,64]],[0,2,4,6,7,10],'tied-resolution'),
});
function resolve(which) {
  if (which==='guide'||which===CASES.guide) return CASES.guide;
  if (which==='transfer'||which===CASES.transfer) return CASES.transfer;
  throw new TypeError('Unknown original octave-exchange exercise');
}
export const publicMeta=which=>resolve(which);
export function newDraft(which) {
  const c=resolve(which);
  return freeze({caseId:c.id,lower:c.lowerSlots.map(()=>({midi:null,tieOut:false})),placement:null,witnessTick:null});
}
export const clear=which=>newDraft(which);
const shape=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&
  keys.every(k=>Object.hasOwn(v,k));
const spot=(c,t)=>t===null||Number.isInteger(t)&&t>=0&&t<c.tickCount;
const pitch=(c,m)=>m===null||c.allowedPitches.includes(m);
const placement=v=>v===null||PLACEMENTS.some(p=>p.id===v);
function valid(c,d) {
  return Boolean(shape(d,['caseId','lower','placement','witnessTick'])&&d.caseId===c.id&&
    Array.isArray(d.lower)&&d.lower.length===c.lowerSlots.length&&c.lowerSlots.every((_,i)=>{
      const n=d.lower[i];
      return shape(n,['midi','tieOut'])&&pitch(c,n.midi)&&typeof n.tieOut==='boolean';
    })&&placement(d.placement)&&spot(c,d.witnessTick));
}
export function put(which,draft,action) {
  const c=resolve(which),d=valid(c,draft)?draft:newDraft(c);
  if (!action) return d;
  if (action.kind==='placement'&&placement(action.placement)) {
    return action.placement===d.placement?d:freeze({...d,placement:action.placement});
  }
  if (action.kind==='witness'&&spot(c,action.tick)) {
    return action.tick===d.witnessTick?d:freeze({...d,witnessTick:action.tick});
  }
  if (!Number.isInteger(action.slot)||action.slot<0||action.slot>=c.lowerSlots.length) return d;
  const current=d.lower[action.slot];
  let next=null;
  if (action.kind==='pitch'&&pitch(c,action.midi)&&action.midi!==current.midi)
    next={...current,midi:action.midi};
  if (action.kind==='tie'&&typeof action.tieOut==='boolean'&&action.slot+1<c.lowerSlots.length&&
      action.tieOut!==current.tieOut)
    next={...current,tieOut:action.tieOut};
  if (!next) return d;
  const lower=d.lower.slice();lower[action.slot]=next;
  return freeze({...d,lower});
}

function makeVisual(c,d,edition) {
  const move=edition==='exchanged'?PLACEMENTS.find(p=>p.id===d.placement):null;
  const changes=exchangeWays.has(move?.id);
  const rows=(line,notes)=>notes.map(n=>{
    const midi=n.midi===null?null:n.midi+(move?.line===line?move.delta:0);
    return {...n,line,role:(line==='a')!==changes?'lower':'upper',midi,note:midi===null?null:noteName(midi)};
  });
  return {
    a:rows('a',c.lowerSlots.map((n,i)=>({...n,...d.lower[i]}))),
    b:rows('b',c.upper.map(n=>({...n,tieOut:false}))),
  };
}
export function draftScore(which,draft,{edition='original'}={}) {
  const c=resolve(which);
  if (!VERSE.includes(edition)) throw new TypeError('Unknown local arrangement');
  const d=valid(c,draft)?draft:newDraft(c);
  return freeze(makeVisual(c,d,edition));
}
const canTie=(a,b)=>Boolean(a&&b&&a.tieOut&&a.midi!==null&&a.midi===b.midi&&a.end===b.at);
function merge(c,rows) {
  const events=[];
  for(const [i,n] of rows.entries()){
    if (n.midi===null) continue;
    const last=events.at(-1),prev=rows[i-1];
    if (last&&canTie(prev,n)) {
      last.end=n.end;last.segments.push(n.id);
    } else {
      events.push({id:n.id,line:n.line,role:n.role,midi:n.midi,at:n.at,end:n.end,segments:[n.id]});
    }
  }
  return events.map(({end:endTick,...e})=>({...e,endTick,note:noteName(e.midi),hz:midiHz(e.midi),length:endTick-e.at,
    startMs:e.at*c.stepMs,endMs:endTick*c.stepMs,start:e.at*c.stepMs/1000,end:endTick*c.stepMs/1000,gain:e.line==='a'?.085:.095}));
}
function scheduled(c,d,edition) {
  const score=makeVisual(c,d,edition);
  return {score,a:merge(c,score.a),b:merge(c,score.b)};
}
export function auditionPlan(which,draft=null,{edition='original',part='both'}={}) {
  const c=resolve(which);
  if (!VERSE.includes(edition)||!LINES.includes(part)) throw new TypeError('Unknown local playback arrangement or line');
  const d=valid(c,draft)?draft:newDraft(c),plan=scheduled(c,d,edition);
  const events=(part==='both'?[...plan.a,...plan.b]:plan[part]).sort((a,b)=>a.at-b.at||a.line.localeCompare(b.line,'en'));
  return freeze({caseId:c.id,edition,part,stepMs:c.stepMs,durationMs:c.durationMs,seconds:c.seconds,events});
}

const at=(events,t)=>events.find(n=>n.at<=t&&t<n.endTick)??null;
function analyseWindows(plan) {
  const changes=plan.score.a[0]?.role==='upper';
  const positions=[...new Set([...plan.score.a,...plan.score.b].flatMap(n=>[n.at,n.end]))].sort((a,b)=>a-b);
  return positions.slice(0,-1).map((tick,i)=>{
    const a=at(plan.a,tick),b=at(plan.b,tick);
    const signed=a&&b?(changes?a.midi-b.midi:b.midi-a.midi):null;
    const d=signed===null?null:Math.abs(signed),texture=signed!==null&&signed>0&&signed<12;
    // In a wrong crossed draft report the real sounding bass, never just its
    // nominated rail. A unison has no unique higher/lower identity.
    const ordered=a&&b&&a.midi!==b.midi;
    const lower=ordered?(a.midi<b.midi?a:b):null,upper=ordered?(lower===a?b:a):null;
    return {tick,end:positions[i+1],strong:tick%2===0,texture,semitones:d,
      interval:d===null?null:INTERVALS[d]??null,bassLine:lower?.line??null,aboveLine:upper?.line??null,
      bassMidi:lower?.midi??null,aboveMidi:upper?.midi??null,
      bassEvent:lower?.id??null,aboveEvent:upper?.id??null,upper,lower,kind:null};
  });
}
const step=delta=>Math.abs(delta)===1||Math.abs(delta)===2;
const consonant=w=>Boolean(w?.texture&&CONS.has(w.semitones));
function dissonanceKind(windows,i,score) {
  const p=windows[i-1],w=windows[i],n=windows[i+1];
  if (w.semitones!==5||!w.texture||!consonant(p)||!consonant(n)) return null;
  if (!w.strong) {
    const approaching=w.aboveMidi-p.aboveMidi,resolving=n.aboveMidi-w.aboveMidi;
    if (p.bassEvent===w.bassEvent&&w.bassEvent===n.bassEvent&&p.aboveMidi===n.aboveMidi&&step(approaching)&&
        resolving===-approaching&&w.upper.at===w.tick&&n.upper.at===n.tick)
      return 'weak-neighbor';
    return null;
  }
  const linked=current=>current.segments.length>=2&&score[current.line].some(r=>r.at===w.tick&&current.segments.includes(r.id));
  const change=n.aboveMidi-w.aboveMidi;
  return p.aboveEvent===w.aboveEvent&&w.upper.at<w.tick&&linked(w.upper)&&w.bassEvent===n.bassEvent&&
    p.bassMidi!==w.bassMidi&&n.upper.at===n.tick&&change<0&&step(change)?'tied-resolution':null;
}
function evaluate(c,d,edition) {
  const plan=scheduled(c,d,edition),windows=analyseWindows(plan);
  const checks={texture:true,ties:true,melody:true,intervals:true,perfectApproach:true},issues=[];
  const flag=(key,code,tick,line=null)=>{checks[key]=false;issues.push({code,tick,line});};
  for (const [i,n] of plan.score.a.entries()) {
    if (n.tieOut&&!canTie(n,plan.score.a[i+1])) flag('ties','broken-tie',n.at,'a');
  }
  for (const line of ['a','b']) {
    for (const [i,n] of plan[line].entries()) {
      const prev=plan[line][i-1];
      if (prev&&prev.endTick===n.at&&!MOVES.has(Math.abs(n.midi-prev.midi))) flag('melody','melodic-gap',n.at,line);
    }
  }
  for (const [i,w] of windows.entries()) {
    const p=windows[i-1];
    if (w.semitones===null) {flag('texture','unwritten-span',w.tick);continue;}
    if (!w.texture) {flag('texture','not-open-octave-order',w.tick);continue;}
    if (!CONS.has(w.semitones)) {
      const kind=edition==='exchanged'?dissonanceKind(windows,i,plan.score):null;
      if (kind) w.kind=kind;
      else flag('intervals',edition==='original'?'original-local-dissonance':
        w.semitones===5?'unhandled-fourth':'exchanged-local-dissonance',w.tick);
    }
    if (w.semitones===7&&p?.texture) {
      const lo=w.bassMidi-p.bassMidi,hi=w.aboveMidi-p.aboveMidi;
      if (lo&&hi&&Math.sign(lo)===Math.sign(hi)) flag('perfectApproach',
        p.semitones===7?'parallel-fifths':'similar-into-fifth',w.tick);
    }
  }
  return {pass:Object.values(checks).every(Boolean),checks,windows:windows.map(({upper,lower,...row})=>row),issues};
}
export function grade(which,draft,{evidence='audio-comparison'}={}) {
  if (!EVIDENCE.includes(evidence)) throw new TypeError('Unknown local evidence route');
  const c=resolve(which),integrity=valid(c,draft),d=integrity?draft:newDraft(c);
  const original=evaluate(c,d,'original'),exchanged=evaluate(c,d,'exchanged');
  const complete=integrity&&d.lower.every(n=>n.midi!==null);
  const exchange=complete&&exchangeWays.has(d.placement)&&original.checks.texture&&exchanged.checks.texture;
  const tick=d.witnessTick,kind=tick===null?null:exchanged.windows.find(n=>n.tick===tick)?.kind??null;
  const witness={tick,kind,ok:exchange&&kind===c.witnessKind,required:c.witnessKind};
  const checks={integrity,complete,exchange,witness:witness.ok};
  return freeze({pass:Object.values(checks).every(Boolean)&&original.pass&&exchanged.pass,checks,original,exchanged,witness,
    evidence,hearingVerified:false,performanceMeasured:false});
}
