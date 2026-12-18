const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const noteName=(pitch)=>Number.isInteger(pitch)?names[((pitch%12)+12)%12]+(Math.floor(pitch/12)-1):'未写';
export const SUPPORT_RANGE=Object.freeze([34,63]);
const player=(id,name,abbr,range,color,write=0)=>Object.freeze({id,name,abbr,range:Object.freeze(range),color,write});
export const SCENARIOS=Object.freeze({
  guided:Object.freeze({id:'guided',title:'侧光三重奏',beat:.61,needThird:false,needBassoon:false,players:Object.freeze([
    player('flute','长笛','长笛',[60,91],'#acd9dc'),
    player('clarinet','B♭ 单簧管','单簧管',[50,84],'#c6b8ee',2),
    player('cello','大提琴','大提琴',[36,76],'#f2b998'),
  ])}),
  transfer:Object.freeze({id:'transfer',title:'暮色三重奏',beat:.61,needThird:true,needBassoon:true,players:Object.freeze([
    player('oboe','双簧管','双簧管',[58,89],'#f0cc98'),
    player('viola','中提琴','中提琴',[48,76],'#d1bbe9'),
    player('bassoon','大管','大管',[34,67],'#b1e0cb'),
  ])}),
});
export const PHRASES=Object.freeze([Object.freeze({name:'前句 A',start:0,end:8}),Object.freeze({name:'后句 B',start:8,end:16})]);
export const HARMONY=Object.freeze([
  Object.freeze({label:'C · I',pcs:Object.freeze([0,4,7])}),
  Object.freeze({label:'F · IV',pcs:Object.freeze([5,9,0])}),
  Object.freeze({label:'G · V',pcs:Object.freeze([7,11,2])}),
  Object.freeze({label:'C · I',pcs:Object.freeze([0,4,7])}),
]);
export const ORIGINAL=Object.freeze([
  [0,64,.75],[1,67,.5],[1.5,69,.5],[2,67,1.5],
  [4,65,1.5],[5.5,69,.5],[6,72,1.75],
  [8,71,.75],[9,74,.5],[9.5,71,.5],[10,67,1.5],
  [12,64,.75],[13,67,.75],[14,72,1.75],
].map(([at,pitch,len],i)=>Object.freeze({i,at,pitch,len,span:at<8?0:1})));
export const SUPPORT_SLOTS=Object.freeze(Array.from({length:8},(_,i)=>Object.freeze({
  i,bar:Math.floor(i/2),beat:i%2===0?1:3,at:Math.floor(i/2)*4+(i%2===0?0:2),len:.78,
})));
export const blankArrangement=()=>({
  spans:PHRASES.map(()=>({owners:[],octaves:0})),
  support:SUPPORT_SLOTS.map(()=>({player:'',pitch:null})),
});
export const SCORE_REFERENCE='score-reference';
export function writtenPitch(player,pitch){return pitch+player.write;}
const pc=(pitch)=>((pitch%12)+12)%12;
const soundKey=({at,pitch,len})=>[at,pitch,len].join('/');
const validNote=(pitch)=>Number.isInteger(pitch)&&pitch>=0&&pitch<=127;
export function compareMelody(expected,actual){
  const original=new Map(expected.map(note=>[soundKey(note),note])),actualCount=new Map();
  for(const item of actual){
    const key=soundKey(item);
    actualCount.set(key,(actualCount.get(key)??0)+1);
  }
  const missing=[],duplicates=[];
  for(const [key,note] of original){
    const count=actualCount.get(key)??0;
    if(!count)missing.push(note.i);
    else if(count>1)duplicates.push({i:note.i,count:count-1});
  }
  const altered=actual.filter(note=>!original.has(soundKey(note))).map(note=>({i:note.i,pitch:note.pitch,at:note.at,len:note.len}));
  return {missing,duplicates,altered,matched:expected.length-missing.length,exact:!missing.length&&!duplicates.length&&!altered.length};
}
export function realizedEvents(scenario,draft){
  const known=new Set(scenario.players.map(player=>player.id));
  const melody=ORIGINAL.flatMap(note=>{
    const {owners=[],octaves=0}=draft.spans[note.span]??{};
    return [...new Set(owners)].filter(owner=>known.has(owner)).map(owner=>({...note,kind:'melody',player:owner,pitch:note.pitch+octaves*12}));
  });
  const support=SUPPORT_SLOTS.flatMap(slot=>{
    const choice=draft.support[slot.i];
    if(!choice||!known.has(choice.player)||!validNote(choice.pitch))return [];
    return [{...slot,kind:'support',player:choice.player,pitch:choice.pitch}];
  });
  return {melody,support};
}
const collide=(a,b)=>Math.max(a.at,b.at)<Math.min(a.at+a.len,b.at+b.len)-1e-8;
export function assessArrangement(scenario,draft){
  const instruments=new Map(scenario.players.map(player=>[player.id,player]));
  const {melody,support}=realizedEvents(scenario,draft),contour=compareMelody(ORIGINAL,melody);
  const exactlyOne=draft.spans.map(x=>Array.isArray(x.owners)&&x.owners.length===1&&instruments.has(x.owners[0]));
  const handoff=exactlyOne.every(Boolean)&&draft.spans[0].owners[0]!==draft.spans[1].owners[0];
  const outOfRange=[...melody,...support].filter(note=>{
    const [lo,hi]=instruments.get(note.player).range;
    return !validNote(note.pitch)||note.pitch<lo||note.pitch>hi||(note.kind==='support'&&(note.pitch<SUPPORT_RANGE[0]||note.pitch>SUPPORT_RANGE[1]));
  });
  const rows=SUPPORT_SLOTS.map(slot=>{
    const note=support.find(n=>n.i===slot.i),raw=draft.support[slot.i];
    if(!note)return {slot:slot.i,issue:raw?.player||raw?.pitch!==null&&raw?.pitch!==undefined?'incomplete':null};
    const [root,third,fifth]=HARMONY[slot.bar].pcs;
    const harmony=[root,third,fifth].includes(pc(note.pitch));
    const below=ORIGINAL.filter(m=>collide(m,note)).every(m=>m.pitch-note.pitch>=3);
    const busy=melody.some(m=>m.player===note.player&&collide(m,note));
    return {slot:slot.i,note,harmony,below,busy,third:pc(note.pitch)===third};
  });
  const overlaps=rows.filter(row=>row.busy).map(row=>row.slot);
  const poorSupport=rows.filter(row=>row.issue||(row.note&&(!row.harmony||!row.below))).map(row=>row.slot);
  const anchor=rows.filter((row,i)=>i%2===0&&row.note).length;
  const inner=rows.filter((row,i)=>i%2===1&&row.note).length;
  const leaps=[];
  for(const player of instruments.keys()){
    const line=support.filter(note=>note.player===player);
    for(const [i,note] of line.entries()){
      if(i===0)continue;
      const before=line[i-1];
      if(note.at-before.at<=2&&Math.abs(note.pitch-before.pitch)>12)leaps.push({from:before.i,to:note.i,player});
    }
  }
  const meetsThird=!scenario.needThird||rows.some(row=>row.third&&row.harmony&&row.below&&!row.busy);
  const meetsBassoon=!scenario.needBassoon||rows.some((row,i)=>i%2===0&&row.note?.player==='bassoon');
  return {contour,exactlyOne,handoff,outOfRange,rows,overlaps,poorSupport,anchor,inner,leaps,meetsThird,meetsBassoon,
    passed:contour.exact&&handoff&&!outOfRange.length&&!overlaps.length&&!poorSupport.length&&!leaps.length&&anchor===4&&inner>=2&&meetsThird&&meetsBassoon};
}
export function arrangementPlan(scenario,draft,mode){
  const {melody,support}=realizedEvents(scenario,draft),beat=scenario.beat;
  const layers=mode==='reference'?ORIGINAL.map(note=>({...note,player:SCORE_REFERENCE,kind:'melody'})):
    mode==='melody'?melody:mode==='support'?support:[...melody,...support];
  return {beat,duration:16*beat+.16,events:layers.filter(note=>validNote(note.pitch))
    .map(note=>({...note,seconds:note.at*beat,length:note.len*beat})).sort((a,b)=>a.seconds-b.seconds)};
}
