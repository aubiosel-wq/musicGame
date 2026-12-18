const S=(...rows)=>Object.freeze(rows.map(([at,len,pitch,voice='lead'])=>Object.freeze({at,len,pitch,voice})));
const groups=(...rows)=>Object.freeze(rows.map(row=>Object.freeze(row)));
const PC=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const noteName=n=>PC[n%12]+(Math.floor(n/12)-1);
export const noteHz=n=>440*2**((n-69)/12);
const base=(x)=>Object.freeze(x);
export const LESSONS=Object.freeze({
 guide:base({id:'guide',name:'灯厅的回声',code:'LANTERN / 01',key:'G 大调',tonic:67,bpm:90,beats:14,
  rule:'先听四音原型。原顺序的半音间隔完全保留；重进的首音已给为 D5，只填之后三音。',
  cadence:'IV → V → I',
  template:S([2,.73,67],[3,.73,69],[4,.73,71],[5,.73,74]),
  anchor:S([8,.64,74])[0],reverse:false,
  // The target beats and pitches never enter the target-gap reference playback plan.
  gap:Object.freeze([9,12]),slots:groups([9,.73],[10,.73],[11,.73]),
  opening:S([0,1.20,67],[1.5,.35,71]),
  tail:S([12,.70,79],[13,.75,74]),
  backing:S([0,1.44,43,'bass'],[0,1.39,55,'pad'],[0,1.39,59,'pad'],[0,1.39,62,'pad'],
    [2,1.55,43,'bass'],[4,1.10,50,'bass'],[6,1.40,48,'bass'],[6,1.32,60,'pad'],[6,1.32,64,'pad'],[6,1.32,67,'pad'],
    [7.5,.39,50,'bass'],[7.5,.38,54,'pad'],[7.5,.38,57,'pad'],
    [12,1.70,43,'bass'],[12,1.62,55,'pad'],[12,1.62,59,'pad'],[12,1.62,62,'pad'])}),
 transfer:base({id:'transfer',name:'潮廊的折返',code:'TIDELINE / 02',key:'F 大调',tonic:65,bpm:106,beats:14,
  rule:'先听新的四音原型。把四个音倒过来读（第四、第三、第二、第一），再整体移到给出的 G5 开头。保持倒序后每一步的半音距离，只填之后三音。',
  cadence:'V⁶₅ → ii⁶ → V⁷ → I',
  template:S([2.25,.57,60],[3,.85,65],[4.25,.58,62],[5.25,.62,67]),
  anchor:S([8,.69,79])[0],reverse:true,
  gap:Object.freeze([9,12]),slots:groups([9,.65],[10.08,.73],[11.28,.47]),
  opening:S([0,.77,65],[1,.48,69],[1.63,.47,70]),
  tail:S([12,.69,69],[13,.72,65]),
  backing:S([0,1.62,41,'bass'],[0,1.59,53,'pad'],[0,1.59,57,'pad'],[0,1.59,60,'pad'],
    [2.25,1.35,50,'bass'],[4.25,1.45,46,'bass'],
    [6,.60,52,'bass'],[6,.58,55,'pad'],[6,.58,58,'pad'],[6,.58,60,'pad'],
    [6.68,.59,46,'bass'],[6.68,.55,55,'pad'],[6.68,.55,58,'pad'],[6.68,.55,62,'pad'],
    [7.38,.48,48,'bass'],[7.38,.48,52,'pad'],[7.38,.48,55,'pad'],[7.38,.48,58,'pad'],
    [12,1.69,41,'bass'],[12,1.62,53,'pad'],[12,1.62,57,'pad'],[12,1.62,60,'pad'])})
});
export const INPUTS=Object.freeze(Array.from({length:24},(_,i)=>60+i));
const allowed=m=>Number.isInteger(m)&&INPUTS.includes(m);
export function transformed(lesson){
 const original=lesson.template.map(n=>n.pitch);
 const shape=lesson.reverse?original.reverse():original;
 const delta=lesson.anchor.pitch-shape[0];
 const pitches=shape.map(p=>p+delta);
 return {delta,pitches,source:shape,intervals:shape.slice(1).map((p,i)=>p-shape[i]),answer:pitches.slice(1)};
}
export function gradeContinuation(lesson,response){
 const target=transformed(lesson).answer;
 const positions=target.map((n,i)=>({i,entered:allowed(response?.[i])?response[i]:null,target:n,pass:n===response?.[i]}));
 return {positions,complete:positions.every(x=>x.entered!==null),correct:positions.filter(x=>x.pass).length,pass:positions.every(x=>x.pass)};
}
export function cuePlayback(lesson){
 // Intentionally no inaudible, zero-gain, MIDI-only, or visual target event is serialized into the audition.
 return {kind:'cue',beats:lesson.beats,bpm:lesson.bpm,
  events:[...lesson.opening,...lesson.template,...lesson.backing,lesson.anchor,...lesson.tail].sort((a,b)=>a.at-b.at)};
}
export function recoveryPlayback(lesson,pitches){
 const clean=pitches.map(p=>allowed(p)?p:null);
 const fill=lesson.slots.flatMap(([at,len],i)=>clean[i]===null?[]:[{at,len,pitch:clean[i],voice:'lead'}]);
 return {kind:'review',beats:lesson.beats,bpm:lesson.bpm,events:[...cuePlayback(lesson).events,...fill].sort((a,b)=>a.at-b.at)};
}
export function motifPlayback(lesson){
 const origin=lesson.template[0].at;
 return {kind:'motif',bpm:lesson.bpm,beats:lesson.template.at(-1).at+lesson.template.at(-1).len-origin+.21,
  events:lesson.template.map(n=>({...n,at:n.at-origin}))};
}
export function tonicPlayback(lesson){
 return {kind:'tonic',beats:1.65,bpm:lesson.bpm,events:[{at:0,len:1.39,pitch:lesson.tonic,voice:'lead'}]};
}
