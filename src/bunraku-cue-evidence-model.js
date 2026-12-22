// These are original non-imitative timing markers and a dry cue, not excerpts
// or transcriptions of Gidayū, shamisen playing, or actual narration.
export const RATE=48000;
export const CUE_FRAMES=19200;
export const AXES=Object.freeze(['role','placement','provenance']);
export const SCOPES=Object.freeze(['all','narrator','cue']);
const freeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  for(const item of Object.values(value))freeze(item);
  Object.freeze(value);
 }
 return value;
};
const window=(id,startFrame,endFrame)=>({id,startFrame,endFrame});
const option=(id,label)=>({id,label});
const roles=[
 option('before-narration','段首：太夫开口前，先有器乐'),
 option('carry-story','场面衔接：承接前文，转入后文'),
 option('before-character','等第一个人物出现，才把此前器乐算成段首前奏'),
];
const provenance=[
 option('documented-role','资料明确列出这个舞台角色的称呼；不据此认定片段'),
 option('role-only','只能确认这里的舞台作用；具体曲节名未证'),
 option('recording-identified','档案旁注出现术语，足以给这一段录音定名'),
];
const books=freeze([
 {
  id:'guide',title:'引导场 · 段首与首位人物不是同一条线',
  task:'工单要在一段开头，用单独器乐引进太夫的第一段叙述。叙述可以先交代景物，人物稍后才出现。资料卡明确描述的是这个舞台角色，不是这段示意音的来源。',
  durationFrames:124800,characterFrame:110400,previousStaleEndFrame:null,
  narratorWindows:[window('opening',52800,67200)],
  cueWindows:[window('a',24000,43200),window('b',72000,91200)],
  role:'before-narration',claim:'documented-role',
  roleOrder:[0,1,2],cueOrder:[0,1],claimOrder:[0,1,2],
 },
 {
  id:'transfer',title:'迁移场 · 旧提示单遇上更长的叙述',
  task:'这不是整段的第一次叙述。前场延长后，把器乐提示放进两段叙述之间，交接到下一场；工单没有提供这段示意声的具名谱件。档案柜中的同类记录不能代替这份工单的证据。',
  durationFrames:153600,characterFrame:null,previousStaleEndFrame:46080,
  narratorWindows:[window('previous',28800,55680),window('next',124800,144000)],
  cueWindows:[window('a',48000,67200),window('b',105600,124800)],
  role:'carry-story',claim:'role-only',
  roleOrder:[1,2,0],cueOrder:[1,0],claimOrder:[2,1,0],
 },
]);
const book=id=>books.find(row=>row.id===id)??null;
export const CASES=freeze(books.map(c=>({
 id:c.id,title:c.title,task:c.task,durationFrames:c.durationFrames,
 narratorWindows:c.narratorWindows,characterFrame:c.characterFrame,
 previousStaleEndFrame:c.previousStaleEndFrame,cueWindows:c.cueWindows,
 choices:{
  role:c.roleOrder.map(i=>roles[i]),
  placement:c.cueOrder.map(i=>{
   const w=c.cueWindows[i];
   return option(w.id,'提示 '+w.id.toUpperCase()+'：'+w.startFrame/48+'–'+w.endFrame/48+' 毫秒');
  }),
  provenance:c.claimOrder.map(i=>provenance[i]),
 },
})));
export const getCase=id=>CASES.find(c=>c.id===id)??null;
export const emptyDraft=()=>({role:null,placement:null,provenance:null});
function valid(id,draft){
 const c=getCase(id);
 return Boolean(c&&draft&&typeof draft==='object'&&!Array.isArray(draft)&&
  Object.keys(draft).length===AXES.length&&AXES.every(axis=>Object.hasOwn(draft,axis)&&
   c.choices[axis].some(choice=>choice.id===draft[axis])));
}
// Frame spans are half-open. Touching a boundary is allowed; sharing any
// frame is overlap. This is a software editing check, not an ear test.
export const overlapFrames=(a,b)=>Math.max(0,
 Math.min(a.endFrame,b.endFrame)-Math.max(a.startFrame,b.startFrame));
export function placementEvidence(id,startFrame,endFrame){
 const c=book(id);
 if(!c||!Number.isInteger(startFrame)||!Number.isInteger(endFrame)||
  startFrame<0||endFrame>c.durationFrames||endFrame-startFrame!==CUE_FRAMES)
  return null;
 const cut=window('candidate',startFrame,endFrame),[first,next]=c.narratorWindows;
 const overlap=c.narratorWindows.map(w=>({id:w.id,frames:overlapFrames(w,cut)}));
 const fits=id==='guide'?endFrame<=first.startFrame:startFrame>=first.endFrame&&endFrame<=next.startFrame;
 return freeze({fits,overlap,beforeFirstNarration:endFrame<=first.startFrame,
  beforeCharacter:c.characterFrame===null?null:endFrame<=c.characterFrame,
  fitsStaleGap:next?startFrame>=c.previousStaleEndFrame&&endFrame<=next.startFrame:null});
}
export function grade(id,draft){
 const axes={role:false,placement:false,provenance:false};
 if(!valid(id,draft))return freeze({ready:false,passed:false,axes,feedback:{}});
 const c=book(id),w=c.cueWindows.find(w=>w.id===draft.placement);
 axes.role=draft.role===c.role;
 axes.placement=placementEvidence(id,w.startFrame,w.endFrame).fits;
 axes.provenance=draft.provenance===c.claim;
 return freeze({ready:true,passed:AXES.every(k=>axes[k]),axes,feedback:{
  role:id==='guide'?
   (axes.role?'是太夫开口前的段首器乐作用；资料的教学称呼是ソナエ。':'这张工单要求在第一段叙述以前引入，不是等第一个人物出现，也不是承接已有叙事。') :
   (axes.role?'这是承接已有叙述、转入下一场的舞台作用，可用オクリ的资料说明来对照。':'前一段叙述已经开始过；这里核对两场之间的衔接，并非段首的首次开口或人物入场。'),
  placement:id==='guide'?
   (axes.placement?'器乐提示在太夫第一次开口之前已结束。':'提示虽然赶在人物之前，却在太夫的第一段叙述之后。') :
   (axes.placement?'提示在前段叙述结束后开始，尾端正贴住下一段叙述的起点，不占用下一段。':'这个位置沿用旧交接线。前段叙述延长后，两条轨重叠了 160 毫秒。'),
  provenance:id==='guide'?
   (axes.provenance?'资料明确给这种段首作用命名；它不为合成示意音证明谱件、录音或完整曲节。':'区分资料明确说明的舞台作用和未获证据的片段身份：能给角色称呼，不能给示意音或档案片段定名。') :
   (axes.provenance?'只能确认衔接作用，不能给示意音定名。所列档案副题是愁ワリ三重，旁注的オクリ只是类别记载。':'时间线支持衔接作用，不足以确认具体曲节。所列档案副题为愁ワリ三重；不能用旁注中的オクリ重命名。'),
 }});
}
const narratorPartials=freeze([[1,1],[1.33,.22]]);
const cuePartials=freeze([[1,1],[1.58,.31],[2.46,.16]]);
const tones=freeze({
 opening:{frequency:223,gain:.075,partials:narratorPartials,riseFrames:960,fallFrames:1440},
 previous:{frequency:186,gain:.075,partials:narratorPartials,riseFrames:960,fallFrames:1440},
 next:{frequency:264,gain:.075,partials:narratorPartials,riseFrames:960,fallFrames:1440},
 cue:{frequency:410,gain:.12,partials:cuePartials,riseFrames:240,fallFrames:CUE_FRAMES},
});
const event=(track,w)=>({track,...w,...tones[track==='cue'?'cue':w.id]});
function build(c,placement){
 const events=c.narratorWindows.map(w=>event('narrator',w));
 if(placement)events.push(event('cue',c.cueWindows.find(w=>w.id===placement)));
 events.sort((a,b)=>a.startFrame-b.startFrame);
 return freeze({id:c.id,durationFrames:c.durationFrames,placement,events});
}
export function makePlan(id,draft){
 return valid(id,draft)?build(book(id),draft.placement):null;
}
export function makeReferencePlan(id){
 const c=book(id);
 return c?build(c,null):null;
}
const dry=freeze({id:'dry',durationFrames:CUE_FRAMES,placement:null,
 events:[event('cue',window('dry',0,CUE_FRAMES))]});
export const makeDryCuePlan=()=>dry;

export function renderPcm(plan,sampleRate=RATE,scope='all'){
 if(!Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>192000||!SCOPES.includes(scope))
  throw new RangeError('Unsupported Bunraku timing preview audio configuration');
 if(plan===null)return new Float32Array(0);
 const c=plan&&book(plan.id),isDry=plan?.id==='dry';
 if((!c&&!isDry)||plan.durationFrames!==(isDry?CUE_FRAMES:c.durationFrames)||
  !Array.isArray(plan.events)||plan.events.length<1||plan.events.length>(isDry?1:c.narratorWindows.length+1))
  throw new TypeError('Invalid Bunraku timing preview plan');
 const at=frame=>Math.round(frame*sampleRate/RATE);
 const out=new Float32Array(at(plan.durationFrames));
 for(const e of plan.events){
  if(!e||!['narrator','cue'].includes(e.track)||!Number.isInteger(e.startFrame)||
   !Number.isInteger(e.endFrame)||e.startFrame<0||e.endFrame<=e.startFrame||
   e.endFrame>plan.durationFrames)throw new TypeError('Invalid Bunraku timing event');
  const k=e.track==='cue'?'cue':e.id,t=Object.hasOwn(tones,k)?tones[k]:null;
  if(!t||(e.track==='cue'&&e.endFrame-e.startFrame!==CUE_FRAMES)||
   e.frequency!==t.frequency||e.gain!==t.gain||e.riseFrames!==t.riseFrames||e.fallFrames!==t.fallFrames||
   e.partials!==t.partials)throw new TypeError('Invalid Bunraku timing tone');
  if(scope!=='all'&&scope!==e.track)continue;
  const first=at(e.startFrame),span=at(e.endFrame)-first,rise=at(e.riseFrames),fall=at(e.fallFrames);
  const step=2*Math.PI*e.frequency/sampleRate;
  for(let n=0;n<span;n++){
   const envelope=Math.min(1,n/rise,(span-1-n)/fall),phase=n*step;
   let sample=0;
   for(const [factor,weight] of e.partials)sample+=weight*Math.sin(phase*factor);
   out[first+n]+=sample*e.gain*envelope;
  }
 }
 return out;
}
