// Two original wordless proxy phrases. No Noh score, recorded gesture, chant, percussion
// pattern, instrumental timbre, staging, tuning, or repertoire is reproduced.
export const SOURCES=Object.freeze({
  japanArtsRhythm:'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc29/kiku/genre/nougaku/index.html',
  nationalNohTheatre:'https://www2.ntj.jac.go.jp/unesco/noh/jp/stage/performance2.html',
  hayashiContext:'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc9/kouzou/musical/hayashi01.html',
  geidai2026:'https://admissions.geidai.ac.jp/wp/wp-content/uploads/2025/10/98cc95c9df9c6ad026d6fb1fdd626bb5.pdf#page=40',
});
export const SCOPE=Object.freeze([
  '国立能乐堂教学区分随拍的拍子合与不受拍点约束的拍子不合。本题用同一段的局部时钟变化解释“随参照”与“保留发音时刻”，不辨认真实演出。',
  '保持自己的发音时刻不是随机，也不代表节奏错误。拍号、非等时结点与声音同存是控制实验，不是演出总谱或鼓谱；虚拟八个区间里也只有一些位置发出敲击声。',
  '合成有色短音不含人声或词句；无真实能管、鼓、掛け声、流派、地谣、剧目或学校练习的模拟及认可。不能发声时，只读取匿名时间证据，不说进行了实际听辨。',
]);
const freeze=Object.freeze;
const CASE_DATA={"guide":{"base":[0,80,161,239,313,399,476,559,640],"probe":[0,80,180,275,315,372,445,559,640],"q":[1,2.5,3,4,5,5.5,7],"pit":[247,277,263,233,247,220,233],"dur":[18,15,21,16,14,19,15],"knock":[0,2,3,5,7],"knockHz":[136,148,132,154,140],"following":"A"},"transfer":{"base":[0,72,148,225,304,387,466,546,625],"probe":[0,72,128,193,307,418,498,546,625],"q":[1,2.5,3.25,4,5,5.5,7],"pit":[293,270,254,281,244,259,227],"dur":[17,20,16,18,16,17,19],"knock":[0,1,3,5,7],"knockHz":[152,129,162,135,150],"following":"B"}};
const takes=freeze(['A','B']), phases=freeze(['before','probe']);
const voices=freeze(['pulse','token']);
const MIN_CUE_SHIFT=18, WITNESS_TOLERANCE=9; // centiseconds, exercise thresholds only
const PULSE_LENGTH=11;
export const ROUNDS=freeze({
  guide:freeze({id:'guide',kind:'guide'}),
  transfer:freeze({id:'transfer',kind:'transfer'}),
});
function evidenceFor(round){
  if(round!==ROUNDS.guide&&round!==ROUNDS.transfer)throw new RangeError('Choose an original Noh relationship mock');
  return CASE_DATA[round.id];
}
function interpolate(knots,q){
  const left=Math.floor(q);
  return knots[left]+(knots[Math.ceil(q)]-knots[left])*(q-left);
}
function selectedOptions(options){
  const {take='A',voice=null}=options;
  if(!takes.includes(take)||(voice!==null&&!voices.includes(voice)))throw new RangeError('Choose an anonymous take or audible layer');
  return {take,voice};
}
export function publicMeta(round){
  const r=evidenceFor(round);
  return freeze({seconds:r.base.at(-1)/100,takes,phases,tokenCount:r.q.length});
}
export function candidateActions(round){
  const pub=publicMeta(round);
  return freeze({
    takes:pub.takes,phases:pub.phases,
    tokens:freeze(Array.from({length:pub.tokenCount},(_,i)=>i+1)),
    times:freeze(Array.from({length:Math.round(pub.seconds*20)+1},(_,i)=>i/20)),
  });
}
export const draft=()=>({followingTake:null,moved:null,held:null});
function tone(voice,kind,id,cs,lengthCs,hz,level){
  return {voice,kind,id,start:cs/100,end:(cs+lengthCs)/100,duration:lengthCs/100,hz,level};
}
function render(round,phase,options){
  const r=evidenceFor(round),{take,voice}=selectedOptions(options);
  const beat=phase==='probe'?r.probe:r.base;
  const tokenClock=phase==='probe'&&take===r.following?r.probe:r.base;
  const events=[];
  if(voice!=='token')for(const [i,k] of r.knock.entries()){
    events.push(tone('pulse','knock',i+1,beat[k],PULSE_LENGTH,r.knockHz[i],.12));
  }
  if(voice!=='pulse')for(const [i,q] of r.q.entries()){
    events.push(tone('token','token',i+1,interpolate(tokenClock,q),r.dur[i],r.pit[i],.14));
  }
  events.sort((a,b)=>a.start-b.start||(a.voice===b.voice?a.id-b.id:a.voice==='pulse'?-1:1));
  return {seconds:r.base.at(-1)/100,events};
}
export function baselinePlan(round,opts={}){
  return render(round,'before',opts);
}
export function changedPlan(round,opts={}){
  return render(round,'probe',opts);
}
function inspect(round){
  const r=evidenceFor(round);
  return r.q.map((q,i)=>{
    const before=interpolate(r.base,q),after=interpolate(r.probe,q),delta=after-before;
    const adjacent=[...new Set([Math.floor(q),Math.ceil(q)])];
    const pulses=adjacent.filter(k=>r.knock.includes(k)&&Math.abs(r.probe[k]-r.base[k])>=MIN_CUE_SHIFT)
      .map(k=>({pulse:r.knock.indexOf(k)+1,before:r.base[k]/100,after:r.probe[k]/100}));
    return {i:i+1,before,after,delta,pulses,qualifies:Math.abs(delta)>=MIN_CUE_SHIFT&&pulses.length>0};
  });
}
function witness(record,requiredTake,timing,qualifiers,round){
  if(!record||record.take!==requiredTake||!Number.isInteger(record.token)||!Number.isFinite(record.observedAt)||
     record.observedAt<0||record.observedAt>=publicMeta(round).seconds)return false;
  const q=qualifiers.find(x=>x.i===record.token);
  return q?.qualifies===true&&Math.abs(record.observedAt*100-q[timing])<=WITNESS_TOLERANCE+1e-10;
}
export function grade(round,fill){
  const r=evidenceFor(round),q=inspect(round);
  const following=r.following,staying=takes.find(t=>t!==following);
  const checks={
    claim:fill?.followingTake===following,
    moved:witness(fill?.moved,following,'after',q,round),
    held:witness(fill?.held,staying,'before',q,round),
  };
  const issues=Object.entries(checks).flatMap(([key,ok])=>ok?[]:[{claim:'choose-following-take',moved:'need-truly-moved-witness',held:'need-local-still-witness'}[key]]);
  return {pass:Object.values(checks).every(Boolean),checks,issues};
}
const raw=p=>({
  pulse:p.events.filter(e=>e.voice==='pulse').map(e=>({id:e.id,at:e.start})),
  tokens:p.events.filter(e=>e.voice==='token').map(e=>({id:e.id,at:e.start})),
});
// An explicit parallel text-reading route. It is evidence, not a score or a hearing claim.
export function textEvidence(round){
  return {
    seconds:publicMeta(round).seconds,
    takes:takes.map(take=>({take,before:raw(baselinePlan(round,{take})),probe:raw(changedPlan(round,{take}))})),
  };
}
// Disclosure for the post-submission receipt only, not for pre-grade projections.
export function reviewEvidence(round){
  const r=evidenceFor(round);
  return {
    followingTake:r.following, heldTake:takes.find(t=>t!==r.following),
    movementMinimum:MIN_CUE_SHIFT/100, tolerance:WITNESS_TOLERANCE/100,
    witnesses:inspect(round).filter(x=>x.qualifies).map(x=>({
      token:x.i, before:x.before/100, movedAt:x.after/100, heldAt:x.before/100,
      delta:x.delta/100,audiblePulses:x.pulses,
    })),
  };
}
