const freeze=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
const own=(o,k)=>Object.hasOwn(o,k);
const option=(id,label)=>({id,label});
const joinOptions=[option('continuous','保持一次起音'),option('restart','到接缝时重新起音')];
const source={url:'https://college.berklee.edu/courses/film-405',
  degreeGrid:'https://college.berklee.edu/sites/default/files/2026-05/2026f-film-and-media-scoring-degree-grid.pdf#page=1'};
const asset=(id,label,frames)=>({id,label,frames});
const cue=(id,label,shot,sourceFrame,midi)=>({id,label,shot,sourceFrame,midi,lengthFrames:3});
const point=(shot,sourceFrame)=>({shot,sourceFrame});
function reel(assets,spans){
  let at=0;
  const shots=spans.map(([id,sourceFrom,sourceTo])=>{
    const a=assets.find(x=>x.id===id);
    if(!a||!Number.isSafeInteger(sourceFrom)||!Number.isSafeInteger(sourceTo)||sourceFrom<0||sourceTo<=sourceFrom||sourceTo>a.frames)throw Error('Invalid teaching edit');
    const endFrame=at+sourceTo-sourceFrom,row={id,label:a.label,sourceFrom,sourceTo,atFrame:at,endFrame};
    at=endFrame;
    return row;
  });
  return {shots,totalFrames:at};
}
function build(id,title,brief,fps,assets,oldSpans,newSpans,cues,pad){
  const original=reel(assets,oldSpans),revised=reel(assets,newSpans);
  const restartFrame=revised.shots.find(shot=>shot.id==='b').atFrame;
  return {id,title,brief,fps,samplesPerFrame:48000/fps,original,revised,cues,bed:{...pad,restartFrame},joinOptions,source};
}
const cases=freeze({
  guide:build('guide','导练 · 插入一段画面','沿相同的源镜头和源帧重新贴放音乐命中。新增画面没有自带命中，底音按工单保持同一次起音。',24,
    [asset('a','站台',48),asset('b','门灯',48),asset('c','回望',24),asset('x','新增过场',12)],
    [['a',0,48],['b',0,48],['c',0,24]],[['a',0,48],['x',0,12],['b',0,48],['c',0,24]],
    [cue('a','站台命中','a',24,72),cue('b','门灯命中','b',14,76),cue('c','回望命中','c',10,79)],
    {midi:45,start:point('a',36),end:point('b',36)}),
  transfer:build('transfer','迁移 · 剪去镜头头部','删去的源帧要明确撤下命中，不能吸到新镜头第一帧。遗留的音乐仍用同一源镜头坐标。',30,
    [asset('a','屋檐',48),asset('b','舷窗',42),asset('c','远灯',42)],
    [['a',0,48],['b',0,42],['c',0,42]],[['a',0,48],['b',12,42],['c',0,42]],
    [cue('a','屋檐命中','a',24,69),cue('b','舷窗前一击','b',6,72),cue('c','舷窗后一击','b',22,76),cue('d','远灯命中','c',12,81)],
    {midi:48,start:point('a',36),end:point('b',32)})
});
export const getStudy=id=>typeof id==='string'&&own(cases,id)?cases[id]:null;
const getCut=(s,cut)=>cut==='original'||cut==='revised'?s?.[cut]??null:null;
const part=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<max;
export function sourceToProject(id,cut,shot,local){
  const row=getCut(getStudy(id),cut)?.shots.find(r=>r.id===shot&&Number.isSafeInteger(local)&&local>=r.sourceFrom&&local<r.sourceTo);
  return row?row.atFrame+local-row.sourceFrom:null;
}
export function projectToSource(id,cut,frame){
  const r=getCut(getStudy(id),cut);
  if(!r||!part(frame,r.totalFrames))return null;
  const row=r.shots.find(x=>frame>=x.atFrame&&frame<x.endFrame);
  return freeze({shot:row.id,sourceFrame:row.sourceFrom+frame-row.atFrame});
}
export function frameToSample(id,cut,frame){
  const s=getStudy(id),r=getCut(s,cut);
  return r&&part(frame,r.totalFrames)?frame*s.samplesPerFrame:null;
}
export function sampleToFrame(id,cut,sample){
  const s=getStudy(id),r=getCut(s,cut);
  return r&&part(sample,r.totalFrames*s.samplesPerFrame)?Math.floor(sample/s.samplesPerFrame):null;
}
const exact=(o,keys)=>o!==null&&typeof o==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(o))&&
  Reflect.ownKeys(o).length===keys.length&&keys.every(k=>own(Object.getOwnPropertyDescriptor(o,k)??{},'value'));
const cueOK=(s,v)=>v===null||v==='drop'||part(v,s.revised.totalFrames);
const startOK=(s,v)=>v===null||part(v,s.revised.totalFrames);
const endOK=(s,v)=>v===null||Number.isSafeInteger(v)&&v>=1&&v<=s.revised.totalFrames;
const joinOK=(s,v)=>v===null||s.joinOptions.some(x=>x.id===v);
export function emptyDraft(id){
  const s=getStudy(id);
  return s?freeze({caseId:id,cues:Object.fromEntries(s.cues.map(({id})=>[id,null])),bedStart:null,bedEnd:null,bedJoin:null}):null;
}
function valid(s,d){
  return s&&exact(d,['caseId','cues','bedStart','bedEnd','bedJoin'])&&d.caseId===s.id&&
    exact(d.cues,s.cues.map(x=>x.id))&&Object.values(d.cues).every(v=>cueOK(s,v))&&
    startOK(s,d.bedStart)&&endOK(s,d.bedEnd)&&joinOK(s,d.bedJoin);
}
export function update(id,d,a){
  const s=getStudy(id);
  if(!valid(s,d))return null;
  if(exact(a,['type','cue','value'])&&a.type==='cue'&&typeof a.cue==='string'&&own(d.cues,a.cue)&&cueOK(s,a.value))
    return freeze({...d,cues:{...d.cues,[a.cue]:a.value===0?0:a.value}});
  if(exact(a,['type','value'])){
    const checks={bedStart:startOK,bedEnd:endOK,bedJoin:joinOK};
    if(typeof a.type==='string'&&own(checks,a.type)&&checks[a.type](s,a.value))return freeze({...d,[a.type]:a.value===0?0:a.value});
  }
  return null;
}
function sourcePoint(s,cut,p){
  return sourceToProject(s.id,cut,p.shot,p.sourceFrame);
}
function raw(s,d,cut){
  const original=cut==='original',r=getCut(s,cut);
  const hits=s.cues.flatMap(c=>{
    const f=original?sourcePoint(s,cut,c):d.cues[c.id];
    return part(f,r.totalFrames)?[{id:c.id,voice:'hit',midi:c.midi,startFrame:f,endFrame:Math.min(r.totalFrames,f+c.lengthFrames)}]:[];
  });
  const [start,end]=original?[sourcePoint(s,cut,s.bed.start),sourcePoint(s,cut,s.bed.end)]:[d.bedStart,d.bedEnd];
  const join=original?'continuous':d.bedJoin,at=s.bed.restartFrame;
  const chunk=(id,startFrame,endFrame)=>({id,voice:'bed',midi:s.bed.midi,startFrame,endFrame});
  const bed=!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=end||join===null?[]:
    join==='continuous'?[chunk('bed-a',start,end)]:start<at&&at<end?[chunk('bed-a',start,at),chunk('bed-b',at,end)]:[];
  return {hits,bed};
}
export function grade(id,d){
  const s=getStudy(id);
  if(!valid(s,d))return null;
  const expected=s.cues.map(c=>[c.id,sourcePoint(s,'revised',c)]);
  const cueResults=Object.fromEntries(expected.map(([k,f])=>[k,f===null?d.cues[k]==='drop':d.cues[k]===f]));
  const cuePositions=expected.filter(([,f])=>f!==null).every(([k])=>cueResults[k]);
  const removed=expected.filter(([,f])=>f===null).every(([k])=>cueResults[k]);
  const complete=[...Object.values(d.cues),d.bedStart,d.bedEnd,d.bedJoin].every(v=>v!==null);
  const bedPlacement=d.bedStart===sourcePoint(s,'revised',s.bed.start)&&d.bedEnd===sourcePoint(s,'revised',s.bed.end);
  const bedContinuity=raw(s,d,'revised').bed.length===1;
  return freeze({complete,cueResults,cuePositions,removed,bedPlacement,bedContinuity,
    passed:complete&&cuePositions&&removed&&bedPlacement&&bedContinuity});
}
export function auditionPlan(id,d,cut='revised',scope='mix'){
  const s=getStudy(id),r=getCut(s,cut);
  if(!r||!['mix','cues','bed'].includes(scope)||(cut==='revised'&&!valid(s,d)))return null;
  const {hits,bed}=raw(s,d,cut),totalFrames=r.totalFrames,samplesPerFrame=s.samplesPerFrame,fps=s.fps;
  const events=[...(scope==='bed'?[]:hits),...(scope==='cues'?[]:bed)]
    .sort((a,b)=>a.startFrame-b.startFrame||a.id.localeCompare(b.id)).map(e=>{
      const startSample=e.startFrame*samplesPerFrame,endSample=e.endFrame*samplesPerFrame;
      const startMs=startSample/48,endMs=endSample/48,span=(endSample-startSample)/48,hit=e.voice==='hit';
      const attackMs=Math.min(hit?8:32,span/2),releaseMs=Math.min(hit?28:45,span-attackMs);
      return {...e,hz:440*2**((e.midi-69)/12),startSample,endSample,startMs,endMs,
        gain:hit ? .12 : .06,attackMs,releaseMs,wave:'sine'};
    });
  return freeze({caseId:s.id,cut,scope,fps,totalFrames,samplesPerFrame,durationMs:totalFrames*samplesPerFrame/48,
    durationSamples:totalFrames*samplesPerFrame,events});
}
