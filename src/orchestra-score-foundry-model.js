import { BARS, BAR, END, BRIEFS, leadReference } from './large-form-rehearsal-model.js';
import { FAMILIES, LEAD_IDS, MOTIONS, ORCHESTRA_FRAME, ORCHESTRA_SEATS, SUPPORT_IDS } from './orchestra-score-foundry-frames.js';

const f=Object.freeze;
const asObjects=(items)=>f(items.map(f));
const HARMONY=BRIEFS.guide.harmony;
const LEAD=asObjects(leadReference(BRIEFS.guide).map(({t,d,pitch,bar},i)=>({
  sourceId:'lead-'+(i+1),startTick:t,endTick:t+d,concertMidi:pitch,bar,
})));
const SEATS=f(Object.fromEntries(ORCHESTRA_SEATS.map((seat)=>[seat.id,seat])));
const REHEARSALS=asObjects(['A','B','C','D'].map((label,i)=>({label,measure:1+4*i,tick:32*i})));
const TEMPOS=asObjects([{tick:0,measure:1,bpm:104},{tick:64,measure:9,bpm:116}]);
const WINDOWS=asObjects([
  {id:'horn',label:'F 调圆号 · 第 6 小节',startTick:40,endTick:48},
  {id:'reentry',label:'小号候场和进入 · 第 12 至 13 小节',startTick:88,endTick:104},
]);
const PITCH_RANGE=f([32,88]);
const WRITTEN=asObjects([
  {id:'horn-a',partId:'P09',label:'圆号 1 · 第 6 小节起点',startTick:40,durationTicks:4,targetConcertMidi:57},
  {id:'horn-b',partId:'P09',label:'圆号 1 · 第 6 小节后半',startTick:44,durationTicks:4,targetConcertMidi:60},
  {id:'trumpet-a',partId:'P12',label:'小号 2 · 第 13 小节第 1 拍',startTick:96,durationTicks:2,targetConcertMidi:67},
  {id:'trumpet-b',partId:'P12',label:'小号 2 · 第 13 小节第 2 拍',startTick:98,durationTicks:2,targetConcertMidi:64},
  {id:'bass-final',partId:'P23',label:'低音提琴 · 第 16 小节终点',startTick:120,durationTicks:8,targetConcertMidi:36},
]);
const CUE_ASK=f({
  partId:'P12',label:'小号 2 · 静默提示谱记',startOptions:f([88,90,92,94,96,98]),
  durationTicks:3, pitchRange:PITCH_RANGE, restBars:f([5,12]),
});
const WRITTEN_KEYS=f(WRITTEN.map(({id})=>id));
const SEGMENT_FIELDS=f(['lead','support','motion']);
const SUPPORT_FAMILIES=f(Object.keys(SUPPORT_IDS));
const CUE_KEYS=f(['sourcePartId','startTick','writtenMidi']);
const DRAFT_KEYS=f(['segments','written','cue']);
const LABELS=f({woodwinds:'木管',brass:'铜管',percussion:'打击乐',strings:'弦乐',held:'延续',pulse:'脉冲'});

const exists=(partId)=>typeof partId==='string'&&Object.hasOwn(SEATS,partId);
const whole=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const exact=(o,keys)=>!!o&&(Object.getPrototypeOf(o)===Object.prototype||Object.getPrototypeOf(o)===null)
  && Reflect.ownKeys(o).length===keys.length&&keys.every((key)=>Object.hasOwn(o,key));
const pitchOK=(value)=>whole(value,...PITCH_RANGE);
const noteChoice=(value)=>value===null||pitchOK(value);

export function tickToMs(tick) {
  if (!Number.isFinite(tick)||tick<0||tick>END) return null;
  const [opening,later]=TEMPOS;
  return Math.min(tick,later.tick)*30000/opening.bpm+Math.max(0,tick-later.tick)*30000/later.bpm;
}

const STUDY=f({
  id:'tidetower',title:'潮塔 · 交响总谱工房', meter:'4/4',concertKey:'C 大调',bars:BARS,ticks:END,barTicks:BAR,ticksPerQuarter:2,
  durationMs:tickToMs(END),rehearsals:REHEARSALS,tempos:TEMPOS,windows:WINDOWS,roster:ORCHESTRA_SEATS,
  source:f({title:'潮塔',credit:'MusicGame 原创音符与和声骨架',path:'src/large-form-rehearsal-model.js',
    sha256:'52fe32f2cd4e8f69d15379f9aefa2eb659e130b9d223d78b8499e17761e0e749',leadCount:LEAD.length,
    note:'保留每个原作旋律音的音高、格位和时值。排演采用本案两个新速度；不是实际乐团的演出。'}),
  briefs:f({
    route:'四段各写一个主奏、一种不同于主奏家族的支撑和实际节奏；全段至少两次跨家族交接、两种支撑家族，并实际用过延续及脉冲。木管收尾时请用延续伴奏。',
    written:'根据本案实音写 F 调圆号、B♭ 小号和低音提琴的实际谱音。小号 2 在第 5 到 12 小节不发声，提示谱记写在第 13 小节进入之前。',
    evidence:'软件只验本案所写的谱、发声和分谱一致性，不评真实试排、演奏习惯或管弦乐的审美。',
  }),
  leadOptions:asObjects(LEAD_IDS.map((id)=>({id,label:SEATS[id].name}))),
  supportOptions:asObjects(SUPPORT_FAMILIES.map((id)=>({id,label:LABELS[id]}))),
  motionOptions:asObjects(MOTIONS.map((id)=>({id,label:LABELS[id]}))),
  writtenSlots:WRITTEN,cue:CUE_ASK,pitchRange:PITCH_RANGE,
  harmony:f(HARMONY.map(({key,root,pcs})=>f({key,root,pcs}))),
});

export function getStudy() { return STUDY; }

const segmentOption=(field,value)=>value===null||(field==='lead'?LEAD_IDS:field==='support'?SUPPORT_FAMILIES:MOTIONS).includes(value);

function validCue(cue) {
  return cue===null||(exact(cue,CUE_KEYS)&&exists(cue.sourcePartId)
    && CUE_ASK.startOptions.includes(cue.startTick)&&pitchOK(cue.writtenMidi));
}

function validDraft(draft) {
  if (!exact(draft,DRAFT_KEYS)||!Array.isArray(draft.segments)||draft.segments.length!==4||Reflect.ownKeys(draft.segments).length!==5) return false;
  if (![0,1,2,3].every((i)=>Object.hasOwn(draft.segments,i)&&exact(draft.segments[i],SEGMENT_FIELDS)
      && SEGMENT_FIELDS.every((field)=>segmentOption(field,draft.segments[i][field])))) return false;
  return exact(draft.written,WRITTEN_KEYS)&&WRITTEN_KEYS.every((id)=>noteChoice(draft.written[id]))&&validCue(draft.cue);
}

function freezeDraft(segments,written,cue) {
  return f({segments:asObjects(segments.map((x)=>({...x}))),written:f({...written}),cue:cue===null?null:f({...cue})});
}

export function emptyDraft() {
  return freezeDraft(Array.from({length:4},()=>({lead:null,support:null,motion:null})),
    Object.fromEntries(WRITTEN_KEYS.map((id)=>[id,null])),null);
}

export function update(draft,action) {
  if (!validDraft(draft)) return null;
  const {type,index,field,value,id,sourcePartId,startTick,writtenMidi}=action??{};
  if (type==='segment'&&exact(action,['type','index','field','value'])
      && whole(index,0,3)&&SEGMENT_FIELDS.includes(field)&&segmentOption(field,value)) {
    if (draft.segments[index][field]===value) return draft;
    const segments=draft.segments.map((row,i)=>i===index?{...row,[field]:value}:row);
    // A retained wrong source can be inspected/rejected and must never be silently corrected.
    return freezeDraft(segments,draft.written,draft.cue);
  }
  if (type==='written'&&exact(action,['type','id','value'])&&WRITTEN_KEYS.includes(id)&&noteChoice(value)) {
    return draft.written[id]===value?draft:freezeDraft(draft.segments,{...draft.written,[id]:value},draft.cue);
  }
  if (type==='cue') {
    if (value===null&&exact(action,['type','value'])) return draft.cue===null?draft:freezeDraft(draft.segments,draft.written,null);
    const cue={sourcePartId,startTick,writtenMidi};
    if (!exact(action,['type',...CUE_KEYS])||!validCue(cue)) return draft;
    if (draft.cue&&CUE_KEYS.every((key)=>draft.cue[key]===cue[key])) return draft;
    return freezeDraft(draft.segments,draft.written,cue);
  }
  return draft;
}

const SHARP_STEPS=f(['C','C','D','D','E','F','F','G','G','A','A','B']);
const ALTER=f([0,1,0,1,0,0,1,0,1,0,1,0]);
const pc=(midi)=>((midi%12)+12)%12;
const offset=(seat)=>seat.transpose.chromatic+12*seat.transpose.octaveChange;
const writtenPitch=(midi)=>f({midi,step:SHARP_STEPS[pc(midi)],alter:ALTER[pc(midi)],octave:Math.floor(midi/12)-1});

function pitched(partId,id,role,startTick,durationTicks,concertMidi,sourceId=null,dynamic=1) {
  const seat=SEATS[partId];
  return f({
    id,partId,role,kind:'pitched',startTick,endTick:startTick+durationTicks,durationTicks,
    concertMidi,written:writtenPitch(concertMidi-offset(seat)),sourceId,gain:seat.gain*dynamic,pan:seat.pan,
  });
}

function unpitched(id,startTick,durationTicks) {
  const partId='P18',seat=SEATS[partId];
  return f({id,partId,role:'color',kind:'unpitched',startTick,endTick:startTick+durationTicks,durationTicks,
    concertMidi:null,written:null,sourceId:null,soundKey:'suspended-cymbal',gain:seat.gain,pan:seat.pan});
}

// The supplied orchestral frame uses designated chord slots/octaves. Entered MIDI
// is never sent here or optionally repaired into an instrument's exercise range.
function fitPart(partId,chromClass,center) {
  const [lo,hi]=SEATS[partId].range;
  const fittedRanks=Array.from({length:hi-lo+1},(_,i)=>lo+i).filter((midi)=>midi%12===chromClass);
  return fittedRanks.sort((a,b)=>Math.abs(a-center)-Math.abs(b-center)||a-b)[0];
}

function cuesFor(draft) {
  if (draft.cue===null) return [];
  const {sourcePartId,startTick,writtenMidi}=draft.cue,partId='P12';
  return [f({
    id:'P12-cue',partId,kind:'cue',role:'entry-cue',silent:true,sourcePartId,sourceId:null,
    sourceLabel:SEATS[sourcePartId].name,startTick,endTick:startTick+CUE_ASK.durationTicks,durationTicks:CUE_ASK.durationTicks,
    concertMidi:writtenMidi+offset(SEATS[partId]),written:writtenPitch(writtenMidi),
  })];
}

const sortEvents=(a,b)=>a.startTick-b.startTick || a.partId.localeCompare(b.partId) || a.endTick-b.endTick
  || a.id.localeCompare(b.id);

function buildEvents(draft) {
  const events=[];
  for(const note of LEAD) {
    const {lead}=draft.segments[Math.floor(note.bar/4)];
    if (lead!==null)events.push(pitched(lead,note.sourceId,'lead',note.startTick,note.endTick-note.startTick,note.concertMidi,note.sourceId,1.15));
  }
  for(const row of ORCHESTRA_FRAME)for(const bar of row.bars) {
    const {partId,degree,center,offset:at,length}=row;
    const note=fitPart(partId,HARMONY[bar].pcs[degree],center);
    events.push(pitched(partId,'frame-'+partId+'-'+bar,'frame',bar*BAR+at,length,note,null,.51));
  }
  for(const bar of [3,7,11,14,15])events.push(pitched('P17','timp-'+bar,'accent',bar*BAR+(bar===15?4:0),2,bar===15?48:43,null,.72));
  for(const bar of [7,15])events.push(unpitched('cym-'+bar,bar*BAR+6,2));
  for(const [bar,{root,pcs}] of HARMONY.entries()) {
    const then=bar*BAR;
    events.push(pitched('P22','root-'+bar,'root',then,BAR,root,'root-'+(bar+1),.62));
    const {support,motion}=draft.segments[Math.floor(bar/4)];
    if (motion!==null&&bar<15) {
      const shape=motion==='held'?[[0,6]]:[[0,2],[3,1],[5,1]];
      for(const [i,[at,len]] of shape.entries())events.push(
        pitched('P23','bass-'+bar+'-'+i,'bass-shadow',then+at,len,root-12,null,.53));
    }
    if (motion===null||support===null) continue;
    const active=motion==='held'?[[0,6]]:[[0,2],[3,1],[5,1]];
    for(const [voice,partId] of SUPPORT_IDS[support].entries()) {
      const destination=fitPart(partId,pcs[voice+1],voice===0?55:69);
      for(const [i,[at,len]] of active.entries())events.push(
        pitched(partId,'support-'+partId+'-'+bar+'-'+i,'support',then+at,len,destination,null,.59));
    }
  }
  for(const spec of WRITTEN) {
    const midi=draft.written[spec.id];
    if (midi===null) continue;
    events.push(pitched(spec.partId,spec.id,'written',spec.startTick,spec.durationTicks,
      midi+offset(SEATS[spec.partId]),null,.67));
  }
  return events.sort(sortEvents);
}

export function scorePlan(draft) {
  if (!validDraft(draft)) return null;
  const events=buildEvents(draft),cues=cuesFor(draft);
  const parts=asObjects(ORCHESTRA_SEATS.map((seat)=>({
    ...seat,events:f(events.filter((event)=>event.partId===seat.id)),cues:f(cues.filter((cue)=>cue.partId===seat.id)),
  })));
  return f({id:STUDY.id,title:STUDY.title,ticks:END,barTicks:BAR,ticksPerQuarter:2,measures:BARS,
    meter:STUDY.meter,rehearsals:REHEARSALS,tempos:TEMPOS,source:STUDY.source,parts});
}

export function auditionPlan(draft,scope='all',window=null) {
  if (!validDraft(draft)||(scope!=='all'&&!FAMILIES.includes(scope)&&!exists(scope))) return null;
  const section=window===null?null:WINDOWS.find(({id})=>id===window);
  if (window!==null&&!section) return null;
  const startTick=section?.startTick??0,endTick=section?.endTick??END;
  const anchor=tickToMs(startTick);
  const events=asObjects(buildEvents(draft).filter((event)=>(scope==='all'||scope===event.partId||scope===SEATS[event.partId].family)
    &&event.startTick<endTick&&startTick<event.endTick).map((event)=>{
    const start=Math.max(startTick,event.startTick),stop=Math.min(endTick,event.endTick);
    return {...event,startTick:start-startTick,endTick:stop-startTick,durationTicks:stop-start,
      sourceStartTick:event.startTick,sourceEndTick:event.endTick,localStartTick:start-startTick,localEndTick:stop-startTick,
      atMs:tickToMs(start)-anchor,durationMs:tickToMs(stop)-tickToMs(start),continuesAtStart:event.startTick<startTick,
      continuesAtEnd:event.endTick>endTick,
    };
  }));
  return f({id:STUDY.id,scope,window,startTick,endTick,durationMs:tickToMs(endTick)-anchor,events});
}

function judgeCue(draft,events) {
  const actual=cuesFor(draft)[0];
  const lead=events.find((e)=>e.role==='lead'&&e.startTick===92&&e.endTick===95);
  const source=!!actual&&!!lead&&actual.sourcePartId===lead.partId;
  const position=!!actual&&actual.startTick===92&&actual.endTick===95;
  const pitch=!!actual&&!!lead&&actual.concertMidi===lead.concertMidi;
  const real=events.filter((e)=>e.partId==='P12');
  const rest=real.every((e)=>e.endTick<=32||e.startTick>=96);
  const entry=real.length===2&&real[0].startTick===96&&real[1].startTick===98;
  return f({source,position,pitch,rest,entry});
}

export function grade(draft) {
  if (!validDraft(draft)) return null;
  const events=buildEvents(draft);
  const writtenChecks=f(Object.fromEntries(WRITTEN.map((slot)=>{
    const actual=events.find(({id})=>id===slot.id);
    return [slot.id,!!actual&&actual.partId===slot.partId&&actual.concertMidi===slot.targetConcertMidi];
  })));
  const transposition=WRITTEN.every(({id})=>writtenChecks[id]);
  const cueChecks=judgeCue(draft,events);
  const cue=Object.values(cueChecks).every(Boolean);
  const lead=events.filter(({role})=>role==='lead');
  const identity=lead.length===LEAD.length&&LEAD.every((note,i)=>note.sourceId===lead[i].sourceId
    && note.startTick===lead[i].startTick&&note.endTick===lead[i].endTick&&note.concertMidi===lead[i].concertMidi);
  const complete=draft.segments.every((row)=>SEGMENT_FIELDS.every((field)=>row[field]!==null))
    &&WRITTEN.every(({id})=>draft.written[id]!==null)&&draft.cue!==null;
  const families=draft.segments.map((seg)=>seg.lead===null?null:SEATS[seg.lead].family);
  const handoffCount=families.slice(1).filter((family,i)=>family!==null&&families[i]!==null&&family!==families[i]).length;
  const handoffs=handoffCount>=2;
  const separateSupport=draft.segments.every((row,i)=>row.support!==null&&families[i]!==null&&row.support!==families[i]);
  const supportDiversity=new Set(draft.segments.map((seg)=>seg.support).filter(Boolean)).size>=2;
  const bothMotions=MOTIONS.every((motion)=>draft.segments.some((seg)=>seg.motion===motion));
  const quietEnd=families[3]===null?false:families[3]!=='woodwinds'||draft.segments[3].motion==='held';
  const sectionContrast=separateSupport&&supportDiversity&&bothMotions&&quietEnd;
  const ranges=events.every((e)=>e.kind==='unpitched'?e.concertMidi===null
    : whole(e.concertMidi,...SEATS[e.partId].range)&&(e.partId!=='P17'||[43,48].includes(e.concertMidi)));
  const byPart=Object.fromEntries(ORCHESTRA_SEATS.map((seat)=>[seat.id,events.filter((e)=>e.partId===seat.id)]));
  const occupancy=Object.values(byPart).every((score)=>score.every((e,i)=>e.endTick>e.startTick&&e.startTick>=0&&e.endTick<=END
    &&(i===0||score[i-1].endTick<=e.startTick)));
  const roster=Object.values(byPart).every((score)=>score.length>0);
  return f({complete,identity,handoffs,handoffCount,separateSupport,supportDiversity,bothMotions,quietEnd,sectionContrast,
    ranges,occupancy,roster,writtenChecks,transposition,cueChecks,cue,
    passed:complete&&identity&&handoffs&&sectionContrast&&ranges&&occupancy&&roster&&transposition&&cue});
}
