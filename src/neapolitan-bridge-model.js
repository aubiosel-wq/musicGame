// Exact, bounded teaching material, not an automatic harmonizer.
// SATB voice order is the low rail through the high rail on the bridge.
export const AXES=Object.freeze(['structure','seat','path']);
export const VOICES=Object.freeze(['bass','tenor','alto','soprano']);
const STAGE_IDS=Object.freeze(['opening','arrangement','approach','dominant','tonic']);
const AMPS=Object.freeze([.108,.086,.087,.105]);
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  for(const y of Object.values(x))freeze(y);
  Object.freeze(x);
 }
 return x;
};
const n=(midi,note)=>({midi,note});
const cases=freeze([
 {
  id:'guide',title:'引导工单 · C 小调',key:'C 小调',
  task:'在收束前摆入那不勒斯六和弦。工单要求最低轨从下属音走向属音，高声部直接落到导音，不经主音停留。',
  spellings:['D♭ · F · A♭','D · F · A♭'],
  edges:[0,480,1200,1680,2160,2880],
  opening:[n(48,'C3'),n(55,'G3'),n(63,'E♭4'),n(72,'C5')],
  third:n(41,'F2'),flatRoot:n(37,'D♭2'),naturalRoot:n(38,'D2'),
  fifth:n(56,'A♭3'),upperThird:n(65,'F4'),flatUpper:n(73,'D♭5'),naturalUpper:n(74,'D5'),
  cadential:[n(43,'G2'),n(55,'G3'),n(63,'E♭4'),n(72,'C5')],
  dominant:[n(43,'G2'),n(55,'G3'),n(62,'D4'),n(71,'B4')],
  tonic:[n(48,'C3'),n(55,'G3'),n(63,'E♭4'),n(72,'C5')],
  route:'direct',
 },
 {
  id:'transfer',title:'迁移工单 · A 小调',key:'A 小调',
  task:'换调后仍需写入那不勒斯六和弦。这次属低音到位时，高声部先到主音；低音保持，两个上声部落入属和弦后再归主。',
  spellings:['B♭ · D · F','B · D · F'],
  edges:[0,520,1220,1660,2220,3040],
  opening:[n(45,'A2'),n(52,'E3'),n(60,'C4'),n(69,'A4')],
  third:n(38,'D2'),flatRoot:n(46,'B♭2'),naturalRoot:n(47,'B2'),
  fifth:n(53,'F3'),upperThird:n(62,'D4'),flatUpper:n(70,'B♭4'),naturalUpper:n(71,'B4'),
  cadential:[n(40,'E2'),n(52,'E3'),n(60,'C4'),n(69,'A4')],
  dominant:[n(40,'E2'),n(52,'E3'),n(59,'B3'),n(68,'G♯4')],
  tonic:[n(45,'A2'),n(52,'E3'),n(60,'C4'),n(69,'A4')],
  route:'six-four',
 }
]);
const opt=(id,label)=>({id,label});
const choicesFor=c=>({
 structure:[opt('flat-major',c.spellings[0]),opt('diatonic',c.spellings[1])],
 seat:[opt('third','三音放在最低轨'),opt('root','根音放在最低轨')],
 path:[opt('direct','高声部直达导音'),opt('six-four','高声部先经主音'),opt('held','高声部把原音多留一格')],
});
export const CASES=freeze(cases.map(c=>({id:c.id,title:c.title,key:c.key,task:c.task,choices:choicesFor(c)})));
export const getCase=id=>CASES.find(c=>c.id===id)??null;
export const emptyDraft=()=>({structure:null,seat:null,path:null});
function checked(id,draft){
 const row=getCase(id);
 if(!row||!draft||typeof draft!=='object'||Array.isArray(draft)||
    Object.keys(draft).length!==AXES.length||
    !AXES.every(axis=>Object.hasOwn(draft,axis)&&row.choices[axis].some(x=>x.id===draft[axis])))return null;
 return cases.find(c=>c.id===id);
}

export function grade(id,draft){
 const c=checked(id,draft);
 if(!c)return freeze({ready:false,passed:false,axes:{structure:false,seat:false,path:false},feedback:{}});
 const flat=draft.structure==='flat-major';
 const third=draft.seat==='third';
 const axes={structure:flat,seat:third,path:draft.path===c.route};
 const chosenUpper=flat?c.flatUpper:c.naturalUpper;
 const lead=c.dominant[3].note,tonic=c.cadential[3].note,bass=c.dominant[0].note;
 const chosenBass=third?c.third:flat?c.flatRoot:c.naturalRoot;
 const routes={
  direct:chosenUpper.note+' → '+lead+'；属和弦持续越过两个时槽，并未插入四六。',
  'six-four':chosenUpper.note+' → '+tonic+' → '+lead+'；属低音 '+bass+' 保持，四六的四度与六度各自解决。',
  held:chosenUpper.note+' 延留到属低音 '+bass+' 上，到下一格才转到 '+lead+'。中途没有完成工单要求的走法。',
 };
 return freeze({ready:true,passed:AXES.every(axis=>axes[axis]),axes,feedback:{
  structure:flat?c.spellings[0]+' 是降二级大三和弦。':c.spellings[1]+' 是顺阶二级减三和弦，未降低根音。',
  seat:third?chosenBass.note+' 是所选和弦的三音；三音在最低轨，构成第一转位。':chosenBass.note+' 是所选和弦的根音；根音在最低轨，不是工单要求的第一转位。',
  path:routes[draft.path]+(axes.path?' 符合当前工单。':' 不符合当前工单。'),
 }});
}

export function makePlan(id,draft){
 const c=checked(id,draft);
 if(!c)return null;
 const flat=draft.structure==='flat-major',root=draft.seat==='root';
 const upper=flat?c.flatUpper:c.naturalUpper;
 const initial=[root?(flat?c.flatRoot:c.naturalRoot):c.third,c.fifth,c.upperThird,upper];
 const approach=draft.path==='six-four'?c.cadential:
  draft.path==='held'?[...c.dominant.slice(0,3),upper]:c.dominant;
 const stacks=[c.opening,initial,approach,c.dominant,c.tonic];
 const stages=stacks.map((notes,i)=>({
  id:STAGE_IDS[i],startMs:c.edges[i],endMs:c.edges[i+1],
  notes:notes.map((note,k)=>({voice:VOICES[k],...note})),
 }));
 const events=[];
 for(const [k,voice] of VOICES.entries()){
  let previous=null;
  for(const stage of stages){
   const {midi,note}=stage.notes[k];
   // A voice retains the same sounding event while its note is held across a stage boundary.
   if(previous&&previous.midi===midi&&previous.note===note)previous.endMs=stage.endMs;
   else{previous={voice,midi,note,startMs:stage.startMs,endMs:stage.endMs,amp:AMPS[k]};events.push(previous);}
  }
 }
 events.sort((a,b)=>a.startMs-b.startMs||VOICES.indexOf(a.voice)-VOICES.indexOf(b.voice));
 return freeze({id,durationMs:c.edges.at(-1),events,stages});
}

const MAX_DURATION_MS=3040;
export function renderPcm(plan,sampleRate=48000,voice='all'){
 if(!Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>192000||
    (voice!=='all'&&!VOICES.includes(voice)))throw new RangeError('Unsupported Neapolitan audition configuration');
 if(plan===null)return new Float32Array(0);
 if(!plan||!getCase(plan.id)||!Number.isFinite(plan.durationMs)||plan.durationMs<=0||plan.durationMs>MAX_DURATION_MS||
    !Array.isArray(plan.events)||plan.events.length<4||plan.events.length>20)throw new TypeError('Invalid Neapolitan audition plan');
 const frame=ms=>Math.round(ms*sampleRate/1000);
 const out=new Float32Array(frame(plan.durationMs));
 const rise=frame(12),fall=frame(42);
 for(const event of plan.events){
  const {voice:part,midi,startMs,endMs,amp}=event;
  if(!VOICES.includes(part)||!Number.isInteger(midi)||midi<0||midi>127||
     !Number.isFinite(startMs)||!Number.isFinite(endMs)||!(0<=startMs&&startMs<endMs&&endMs<=plan.durationMs)||
     !Number.isFinite(amp)||amp<=0||amp>.125)throw new TypeError('Invalid Neapolitan tone');
  if(voice!=='all'&&part!==voice)continue;
  const start=frame(startMs),end=frame(endMs),frequency=440*2**((midi-69)/12);
  const step=2*Math.PI*frequency/sampleRate;
  for(let i=start;i<end;i++){
   const offset=i-start,phase=offset*step;
   const envelope=Math.min(1,offset/rise,(end-1-i)/fall);
   // Original synthesized tone with gentle harmonics for audibility on a small speaker.
   out[i]+=(Math.sin(phase)+.19*Math.sin(2*phase)+.075*Math.sin(3*phase))*amp*envelope;
  }
 }
 return out;
}
