import { HISTORICAL_PHRASE_SCORE_LEDGER } from './historical-phrase-score-ledger.js';

const PPQ=384;
const STAFFS=Object.freeze(['right','left']);
const SCOPES=Object.freeze(['all',...STAFFS]);
const LICENSE='https://www.mutopiaproject.org/legal.html';
const signText=(parts)=>Object.freeze(parts.map(Object.freeze));
const exactKeys=(object,keys)=>!!object&&(Object.getPrototypeOf(object)===Object.prototype||Object.getPrototypeOf(object)===null)
  && Reflect.ownKeys(object).length===keys.length&&keys.every((key)=>Object.hasOwn(object,key));
const inRange=(number,lo,hi)=>Number.isInteger(number)&&number>=lo&&number<=hi;
const immutableOptions=(pairs)=>signText(pairs.map(([id,label])=>({id,label})));

function study(values) {
  const {anchorPositions,source,markers,claims,witness,quartersPerBar,quarterMs,measureCount,...copy}=values;
  const durationTicks=(1+measureCount*quartersPerBar)*PPQ;
  return Object.freeze({
    ...copy, quartersPerBar, quarterMs, measureCount, ppq:PPQ, durationTicks, durationMs:durationTicks*quarterMs/PPQ,
    source:Object.freeze({...source,licenseUrl:LICENSE}),
    anchors:signText(anchorPositions.map(([measure,quarter])=>({
      id:'m'+measure+'q'+quarter,
      measure,quarter,label:'第 '+measure+' 小节 · 第 '+quarter+' 个四分音符位置',
      tick:(1+(measure-1)*quartersPerBar+quarter-1)*PPQ,
    }))),
    markerSlots:immutableOptions(markers),
    claims:immutableOptions(claims),
    witnessKinds:signText(witness.map(([id,label,values,first,last])=>({id,label,values,fields:Object.freeze([first,last])}))),
  });
}

const STUDIES=Object.freeze([
  study({
    id:'guide',title:'贝多芬 · f 小调第一钢琴奏鸣曲 Allegro',key:'f 小调',
    description:'从弱起至第 9 小节，找开头乐组临近换句时的和声落点。先选实际起音，再用外声部，或后随的双手休止与新弱起来作证。不要把更早的一次属和声或紧接的休止本身当作同一个起音。',
    quartersPerBar:4,quarterMs:360,measureCount:9,
    anchorPositions:[[3,1],[4,4],[5,1],[7,4],[8,2],[8,3],[8,4],[9,1]],
    markers:[['closure','开头乐组的和声落点']],
    claims:[
      ['dominant-half-close','落在属和弦的半终止'],['tonic-authentic-close','落到主和弦的正格终止'],['no-local-close','这段未出现局部收束'],
    ],
    witness:[
      ['outer','写该落点的左右手外声部','midi','左手最低新起音','右手最高新起音'],
      ['rest','定位沉默和新弱起','anchor','立即随后的双手休止','下一枚真实起音'],
    ],
    source:{
      composer:'Ludwig van Beethoven',work:'Piano Sonata, Op. 2 No. 1, I. Allegro',excerpt:'弱起及第 1–9 小节，首遍',
      edition:'Breitkopf & Härtel (1862–1865)，由 Stelios Samelis 据此录谱',
      mutopiaId:'Mutopia-2008/01/07-1211',rights:'Public Domain',
      recordUrl:'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1211',
      scoreUrl:'https://www.mutopiaproject.org/ftp/BeethovenLv/O2/LVB_Sonate_02no1_1/LVB_Sonate_02no1_1-a4.pdf#page=1',
      rawSourceUrl:'https://www.mutopiaproject.org/ftp/BeethovenLv/O2/LVB_Sonate_02no1_1/LVB_Sonate_02no1_1.ly',
      midiUrl:'https://www.mutopiaproject.org/ftp/BeethovenLv/O2/LVB_Sonate_02no1_1/LVB_Sonate_02no1_1.mid',
      catalogueUrl:'https://beethovensources.org/works/4/piano-sonata-op-2-no-1', archivalEditionUrl:'https://beethovensources.org/original-editions/2/trois-sonates-pour-le-clavecin-ou-piano-forte-op-2',
      scoreSha256:'c27b92fce9408c552df05e7cdd6bbcd925ce05350d91b43c36442ad171684df4',
      sourceSha256:'fad9232fd714001284a40aa69daf3323c898fb5f72b2fa4ec801e0ca5fd50893',
      midiSha256:'db70c788926524fb75fec6586903ae07e23166c11ac55e0106d97ba80675f75a',
      meterNote:'作品目录列 Allegro 为 2/2；本站所用 Mutopia 数字谱与 MIDI 写作 4/4。这里用四分音符坐标定位，不推断首版的指挥拍或历史速度。',
      renderNote:'据这份数字谱的音符事件合成；不重现演奏或把表情、踏板和延长记号变成历史实测时长。',
    },
  }),
  study({
    id:'transfer',title:'肖邦 · A 大调第 7 号前奏曲',key:'A 大调',
    description:'从弱起至第 16 小节，在前后两个大乐句各标出末尾稳定延续的和声，不选最早出现同低音的位置。比较同一家族的和声如何用不同的上方音或新写低音呈现。这里不强制所有分析体系给这两个终点贴同一种终止标签。',
    quartersPerBar:3,quarterMs:480,measureCount:16,
    anchorPositions:[[4,1],[7,1],[7,2],[8,1],[9,1],[12,1],[14,1],[15,1],[15,2],[16,1]],
    markers:[['middle','前半句持续的落点'],['end','后半句持续的落点']],
    claims:[
      ['same-tonic-family','两个落点属同一主和声家族'],['first-dominant-then-tonic','先属和声，再主和声'],['both-dominant-family','两个落点都属属和声家族'],
    ],
    witness:[
      ['upper','比较两个落点的右手最高新起音','midi','前半句右手最高新起音','后半句右手最高新起音'],
      ['lower','比较两个落点的左手最低新起音','midi','前半句左手最低新起音','后半句左手最低新起音'],
    ],
    source:{
      composer:'Frédéric Chopin',work:'Prelude in A major, Op. 28 No. 7',excerpt:'弱起及第 1–16 小节',
      edition:'Edition Peters，由 Magnus Lewis-Smith 据此录谱',
      mutopiaId:'Mutopia-2015/01/17-470',rights:'Public Domain',
      recordUrl:'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=470',
      scoreUrl:'https://www.mutopiaproject.org/ftp/ChopinFF/O28/Chop-28-7/Chop-28-7-a4.pdf#page=1',
      rawSourceUrl:'https://www.mutopiaproject.org/ftp/ChopinFF/O28/Chop-28-7/Chop-28-7-lys.zip',
      midiUrl:'https://www.mutopiaproject.org/ftp/ChopinFF/O28/Chop-28-7/Chop-28-7.mid',
      catalogueUrl:'https://chopin.nifc.pl/en/chopin/kompozycja/200_prelude-in-a-major/',
      archivalEditionUrl:'https://chopin.nifc.pl/en/chopin/pierwodruk/542_24-preludes-pour-le-piano-op-28',
      scoreSha256:'98b1359e63ccd4740fa6fc22ef8c802189b01f11b9625bd39aecc8472a9e28a6',
      sourceSha256:'6e061dd3af2f17398c33d9d8eb657e65dca88ba0acae6592aa5cc2928b3f21ce',
      midiSha256:'6eed7f2185afd852f01d695e50db84cdb4c8742de1a26294dc3202569346ef36',
      meterNote:'所用数字谱写 3/4，采用四分音符坐标。此处的低音比较指新写按键，不是有踏板时最低可以听见的音。',
      renderNote:'按乐谱 MIDI 音符事件作干声合成；不加入演奏者、踏板延音、装饰性表情或速度处理。延音线导出的连续事件仍连续，不重奏。',
    },
  }),
]);

const rubric=Object.freeze({
  guide:Object.freeze({closure:'m8q2',claim:'dominant-half-close',rest:'m8q3',pickup:'m8q4'}),
  transfer:Object.freeze({middle:'m8q1',end:'m16q1',claim:'same-tonic-family'}),
});

const NOTE_SOURCES=Object.freeze(Object.fromEntries(STUDIES.map(({id})=>[id,signText(STAFFS.flatMap((staff)=>
  HISTORICAL_PHRASE_SCORE_LEDGER[id][staff].map(([sourceStartTick,sourceEndTick,midi],i)=>({
    id:staff+'-'+(i+1),staff,midi,sourceStartTick,sourceEndTick,
  }))).sort((u,v)=>u.sourceStartTick-v.sourceStartTick
    || STAFFS.indexOf(u.staff)-STAFFS.indexOf(v.staff)||u.midi-v.midi||u.sourceEndTick-v.sourceEndTick))])));

export function getStudy(id) {
  return STUDIES.find((spec)=>spec.id===id)??null;
}

const getAnchor=(spec,id)=>spec.anchors.find((entry)=>entry.id===id)??null;
const hasOption=(options,value)=>options.some(({id})=>id===value);
const markerKeys=(spec)=>spec.markerSlots.map(({id})=>id);

function validWitness(spec,witness) {
  if (witness===null) return true;
  if (!exactKeys(witness,['kind','values'])) return false;
  const kind=spec.witnessKinds.find(({id})=>id===witness.kind);
  const {values}=witness;
  return !!kind&&Array.isArray(values)&&values.length===2&&Reflect.ownKeys(values).length===3
    && [0,1].every((i)=>Object.hasOwn(values,i)&&(kind.values==='midi'
      ? inRange(values[i],0,127):getAnchor(spec,values[i])!==null));
}

function goodDraft(spec,draft) {
  const keys=markerKeys(spec);
  return exactKeys(draft,['markers','claim','witness'])
    && exactKeys(draft.markers,keys)
    && keys.every((key)=>draft.markers[key]===null||getAnchor(spec,draft.markers[key])!==null)
    && (draft.claim===null||hasOption(spec.claims,draft.claim))
    && validWitness(spec,draft.witness);
}

function frozenDraft(markers,claim,witness) {
  return Object.freeze({markers:Object.freeze({...markers}),claim,
    witness:witness===null?null:Object.freeze({kind:witness.kind,values:Object.freeze([...witness.values])})});
}

export function emptyDraft(id) {
  const spec=getStudy(id);
  return spec?frozenDraft(Object.fromEntries(markerKeys(spec).map((key)=>[key,null])),null,null):null;
}

export function update(id,draft,action) {
  const spec=getStudy(id);
  if (!spec||!goodDraft(spec,draft)) return null;
  const {type,slot,value,kind,values}=action??{};
  if (type==='marker'&&exactKeys(action,['type','slot','value'])
      && markerKeys(spec).includes(slot)&&(value===null||getAnchor(spec,value))) {
    if (draft.markers[slot]===value) return draft;
    // Moving a location invalidates the prior concrete evidence selection.
    return frozenDraft({...draft.markers,[slot]:value},draft.claim,null);
  }
  if (type==='claim'&&exactKeys(action,['type','value'])&&(value===null||hasOption(spec.claims,value))) {
    return draft.claim===value?draft:frozenDraft(draft.markers,value,draft.witness);
  }
  if (type==='witness') {
    if (value===null&&exactKeys(action,['type','value'])) return draft.witness===null?draft:frozenDraft(draft.markers,draft.claim,null);
    const witness={kind,values};
    if (!exactKeys(action,['type','kind','values'])||!validWitness(spec,witness)) return draft;
    if (draft.witness?.kind===kind&&values.every((entry,i)=>entry===draft.witness.values[i])) return draft;
    return frozenDraft(draft.markers,draft.claim,witness);
  }
  return draft;
}

export function readAnchor(id,anchorId) {
  const spec=getStudy(id);
  if (!spec) return null;
  const anchor=getAnchor(spec,anchorId);
  if (!anchor) return null;
  const notes=NOTE_SOURCES[id];
  const fresh=Object.freeze(notes.filter((event)=>event.sourceStartTick===anchor.tick));
  const carried=Object.freeze(notes.filter((event)=>event.sourceStartTick<anchor.tick&&anchor.tick<event.sourceEndTick));
  return Object.freeze({anchor,fresh,carried,silent:fresh.length===0&&carried.length===0});
}

export function auditionPlan(id,scope='all',anchorId=null) {
  const spec=getStudy(id);
  if (!spec||!SCOPES.includes(scope)) return null;
  const anchor=anchorId===null?null:getAnchor(spec,anchorId);
  if (anchorId!==null&&!anchor) return null;
  const startTick=anchor===null?0:Math.max(0,anchor.tick-PPQ);
  const endTick=anchor===null?spec.durationTicks:Math.min(spec.durationTicks,anchor.tick+2*PPQ);
  const ms=(ticks)=>ticks*spec.quarterMs/PPQ;
  const notes=NOTE_SOURCES[id].filter((note)=>(scope==='all'||note.staff===scope)
    && note.sourceStartTick<endTick&&note.sourceEndTick>startTick);
  const events=signText(notes.map((note)=>{
    const start=Math.max(note.sourceStartTick,startTick)-startTick;
    const end=Math.min(note.sourceEndTick,endTick)-startTick;
    return {...note,startTick:start,endTick:end,atMs:ms(start),durationMs:ms(end-start),
      continuesAtStart:note.sourceStartTick<startTick,continuesAtEnd:note.sourceEndTick>endTick};
  }));
  return Object.freeze({id,scope,anchorId,startTick,endTick,quarterMs:spec.quarterMs,ppq:PPQ,
    durationMs:ms(endTick-startTick),events});
}

function edge(notes,staff,comparison) {
  const picks=notes.filter((note)=>note.staff===staff).map((note)=>note.midi);
  return picks.length?comparison(...picks):null;
}

function witnessed(id,witness) {
  if (witness===null) return false;
  const {kind,values}=witness;
  const unit=rubric[id];
  let expected;
  if (id==='guide') {
    if (kind==='outer') {
      const {fresh}=readAnchor(id,unit.closure);
      expected=[edge(fresh,'left',Math.min),edge(fresh,'right',Math.max)];
    } else if (kind==='rest') {
      const rest=readAnchor(id,unit.rest),pickup=readAnchor(id,unit.pickup);
      const next=NOTE_SOURCES[id].find((note)=>note.sourceStartTick>=rest.anchor.tick);
      if (!rest.silent||next?.sourceStartTick!==pickup.anchor.tick) return false;
      expected=[unit.rest,unit.pickup];
    }
  } else if (kind==='upper'||kind==='lower') {
    const get=(anchor)=>edge(readAnchor(id,anchor).fresh,kind==='upper'?'right':'left',kind==='upper'?Math.max:Math.min);
    expected=[get(unit.middle),get(unit.end)];
  }
  return !!expected&&expected.every((answer,i)=>answer!==null&&answer===values[i]);
}

export function grade(id,draft) {
  const spec=getStudy(id);
  if (!spec||!goodDraft(spec,draft)) return null;
  const keys=markerKeys(spec),unit=rubric[id];
  const markers=Object.freeze(Object.fromEntries(keys.map((slot)=>[slot,draft.markers[slot]===unit[slot]])));
  const locationPass=keys.every((slot)=>markers[slot]);
  const complete=keys.every((slot)=>draft.markers[slot]!==null)&&draft.claim!==null&&draft.witness!==null;
  const claimPass=draft.claim===unit.claim;
  const witnessPass=witnessed(id,draft.witness);
  return Object.freeze({id,complete,markers,locationPass,claimPass,witnessPass,
    passed:complete&&locationPass&&claimPass&&witnessPass});
}
