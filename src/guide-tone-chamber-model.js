export const REGISTER=Object.freeze([50,74]),GAP=Object.freeze([3,12]);
const SHARP=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const FLAT=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
export const pc=(pitch)=>((pitch%12)+12)%12;
export const inRange=(pitch)=>Number.isInteger(pitch)&&pitch>=REGISTER[0]&&pitch<=REGISTER[1];
export function nameOf(pitch,flat=false){
  if(!Number.isInteger(pitch))return '未写';
  return (flat?FLAT:SHARP)[pc(pitch)]+(Math.floor(pitch/12)-1);
}
const chord=(symbol,roman,bass,third,seventh)=>Object.freeze({symbol,roman,bass,third,seventh});
const frozenPairs=(rows)=>Object.freeze(rows.map(Object.freeze));

export const GUIDE=Object.freeze({id:'guided',name:'余光 · C 大调',flat:false,beat:.63,startRole:null,chords:Object.freeze([
  chord('Dm7','ii⁷',38,5,0),chord('G7','V⁷',43,11,5),chord('Cmaj7','Imaj⁷',36,4,11),
])});
export const TRANSFER=Object.freeze({id:'transfer',name:'暮色 · E♭ 大调',flat:true,beat:.53,startRole:'seventh',chords:Object.freeze([
  chord('Fm7','ii⁷',41,8,3),chord('B♭7','V⁷',34,2,8),chord('E♭maj7','Imaj⁷',39,7,2),
])});
export const DEMOS=Object.freeze({
  guideClose:frozenPairs([[53,60],[53,59],[52,59]]),
  guideWide:frozenPairs([[53,60],[65,71],[64,71]]),
  transferA:frozenPairs([[63,68],[62,68],[50,55]]),
  transferB:frozenPairs([[63,68],[62,68],[62,67]]),
});
export const blankDraft=()=>Array.from({length:3},()=>[null,null]);

export function roleOf(chord,pitch){
  if(!inRange(pitch))return null;
  if(pc(pitch)===chord.third)return 'third';
  if(pc(pitch)===chord.seventh)return 'seventh';
  return null;
}
function pairCheck(chord,pair,startRole){
  const [low,high]=pair??[],ranged=inRange(low)&&inRange(high);
  const roles=[roleOf(chord,low),roleOf(chord,high)],shape=ranged&&low<high&&high-low>=GAP[0]&&high-low<=GAP[1];
  const distinct=Boolean(roles[0]&&roles[1]&&roles[0]!==roles[1]);
  const rootAbove=ranged&&low>chord.bass;
  const orientation=!startRole||roles[0]===startRole;
  return {ranged,shape,distinct,rootAbove,orientation,roles,ok:Boolean(ranged&&shape&&distinct&&rootAbove&&orientation)};
}
function switches(from,to){
  return from.every((role,index)=>role&&to[index]&&role!==to[index]);
}
function distances(from,to){return [Math.abs(to[0]-from[0]),Math.abs(to[1]-from[1])];}

export function candidates(room,index){
  const chord=room.chords[index],options=[];
  for(let low=REGISTER[0];low<=REGISTER[1];low++)for(let high=low+GAP[0];high<=Math.min(REGISTER[1],low+GAP[1]);high++){
    const pair=[low,high],check=pairCheck(chord,pair,index===0?room.startRole:null);
    if(check.ok)options.push({pair,roles:check.roles});
  }
  return options;
}
export function optimalPaths(room){
  let min=Infinity,paths=[];
  const columns=room.chords.map((_,index)=>candidates(room,index));
  const walk=(index,chosen,spent)=>{
    if(index===columns.length){
      if(spent<min){min=spent;paths=[];}
      if(spent===min)paths.push(chosen.map(({pair})=>pair));
      return;
    }
    if(spent>min)return;
    const current=chosen.at(-1);
    for(const option of columns[index]){
      if(current&&!switches(current.roles,option.roles))continue;
      const increment=current?distances(current.pair,option.pair).reduce((a,b)=>a+b,0):0;
      walk(index+1,[...chosen,option],spent+increment);
    }
  };
  walk(0,[],0);return {min,paths};
}
export function gradeGuides(room,draft){
  const voicings=room.chords.map((chord,i)=>pairCheck(chord,draft[i],i===0?room.startRole:null));
  const moves=voicings.slice(1).map((to,i)=>{
    const before=voicings[i],pair=draft[i],next=draft[i+1];
    if(!before.ranged||!to.ranged)return {distances:null,linked:false};
    return {distances:distances(pair,next),linked:before.ok&&to.ok&&switches(before.roles,to.roles)};
  });
  const total=moves.every(({distances})=>distances)?moves.flatMap(move=>move.distances).reduce((a,b)=>a+b,0):null;
  const min=optimalPaths(room).min;
  return {voicings,moves,total,min,passed:voicings.every(row=>row.ok)&&moves.every(move=>move.linked)&&total===min};
}
const blindKeys=['A','B'];
export function gradeHearing(listened,selected){
  if(!blindKeys.every(k=>listened.includes(k))||!blindKeys.includes(selected))return null;
  const [a,b]=[DEMOS.transferA,DEMOS.transferB].map(pairs=>gradeGuides(TRANSFER,pairs));
  const wanted=a.total<b.total?'A':'B';
  return {passed:selected===wanted};
}
export function guideTonePlan(room,draft,parts=['bass','low','high']){
  const events=[],duration=3*3*room.beat;
  for(const [i,chord] of room.chords.entries()){
    const at=i*3*room.beat;
    const rhythm=room.id==='guided'?[[0,2.68]]:[[0,1.4],[1.5,1.25]];
    if(parts.includes('bass'))for(const [offset,length] of rhythm)events.push({voice:'bass',column:i,pitch:chord.bass,at:at+offset*room.beat,len:length*room.beat});
    if(parts.includes('low')&&inRange(draft[i]?.[0]))events.push({voice:'low',column:i,pitch:draft[i][0],at,len:room.beat*2.72});
    if(parts.includes('high')&&inRange(draft[i]?.[1]))events.push({voice:'high',column:i,pitch:draft[i][1],at,len:room.beat*2.72});
  }
  return {events:events.sort((a,b)=>a.at-b.at),duration:duration+.08};
}
