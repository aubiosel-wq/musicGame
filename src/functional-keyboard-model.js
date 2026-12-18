export const REGISTER=Object.freeze([36,59]),MAX_LEAP=12;
export const PITCH_NAMES=Object.freeze(['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']);
export const noteName=(note)=>Number.isInteger(note)?PITCH_NAMES[((note%12)+12)%12]+(Math.floor(note/12)-1):'未写';
export const pitchClass=(note)=>((note%12)+12)%12;
export const isBlack=(note)=>[1,3,6,8,10].includes(pitchClass(note));

const bar=(symbol,roman,root,down,comp,notes)=>Object.freeze({
  symbol,roman,root,down,comp:Object.freeze(comp),notes:Object.freeze(notes.map(([pitch,length])=>Object.freeze({pitch,length}))),
});
export const EXERCISES=Object.freeze({
  guided:Object.freeze({title:'白桦练习曲',tonic:'C 大调',signature:[],tempo:84,bars:Object.freeze([
    bar('C','I',0,0,[60,64,67],[[67,1],[69,.5],[67,.5],[64,2]]),
    bar('F/A','IV⁶',5,9,[60,65,69],[[65,1],[69,1],[72,2]]),
    bar('G7','V⁷',7,7,[59,62,65],[[71,1],[74,.5],[72,.5],[71,2]]),
    bar('C','I',0,0,[60,64,67],[[72,2],[67,1],[64,1]]),
  ])}),
  transfer:Object.freeze({title:'晨线小曲',tonic:'D 大调',signature:['F♯','C♯'],tempo:98,bars:Object.freeze([
    bar('D','I',2,2,[62,66,69],[[69,1],[71,.5],[73,.5],[74,2]]),
    bar('Bm','vi',11,11,[62,66,71],[[74,1],[73,1],[71,2]]),
    bar('A/C♯','V⁶',9,1,[61,64,69],[[76,1],[73,.5],[71,.5],[69,2]]),
    bar('D','I',2,2,[62,66,69],[[66,1],[69,1],[74,2]]),
  ])}),
});

const lengths=[3,3,3,2];
export const SLOTS=Object.freeze(lengths.flatMap((length,bar)=>Array.from({length},(_,i)=>Object.freeze({
  bar,type:['strong','support','pickup'][i],beat:[0,2,3][i],id:'b'+(bar+1)+'-'+[1,3,4][i],
}))));
export const blankLine=()=>SLOTS.map(()=>null);
export const playable=(value)=>Number.isInteger(value)&&value>=REGISTER[0]&&value<=REGISTER[1];
const rules={strong:'第 1 拍：根音或指定低音',support:'第 3 拍：根音或五音',pickup:'第 4 拍：可选接近音'};
export const slotRule=(type)=>rules[type];
const ids=(type)=>SLOTS.flatMap((slot,i)=>slot.type===type?[i]:[]);
const strongIds=ids('strong'),supportIds=ids('support'),pickupIds=ids('pickup');
export function suggestedClasses(exercise,slot){
  const chord=exercise.bars[slot.bar];
  if(slot.type==='strong')return [chord.down];
  if(slot.type==='support')return [chord.root,(chord.root+7)%12];
  const next=exercise.bars[slot.bar+1].down;
  return [-2,-1,1,2].map((d)=>(next+d+12)%12);
}

export function gradeBass(exercise,draft){
  const invalid=[],leaps=[];
  SLOTS.forEach((_,i)=>{if(draft[i]!==null&&draft[i]!==undefined&&!playable(draft[i]))invalid.push(i);});
  const strong=strongIds.map((i)=>playable(draft[i])&&suggestedClasses(exercise,SLOTS[i]).includes(pitchClass(draft[i])));
  const support=supportIds.map((i)=>playable(draft[i])&&suggestedClasses(exercise,SLOTS[i]).includes(pitchClass(draft[i])));
  // A gentle, nonzero step into an actually correct next anchor is a defensible
  // connection here. Non-chord approaches are allowed only in the pickup slot.
  const links=pickupIds.map((i)=>{
    const at=draft[i],next=draft[i+1],nextBar=SLOTS[i].bar+1;
    if(at===null||at===undefined)return {i,state:'unused'};
    const distance=Math.abs(next-at);
    const good=playable(at)&&strong[nextBar]&&distance>0&&distance<=2;
    return {i,state:good?'connected':'unresolved',distance:Number.isFinite(distance)?distance:null};
  });
  let before=null;
  for(const [i,pitch] of draft.slice(0,SLOTS.length).entries()){
    if(!playable(pitch))continue;
    if(before!==null&&Math.abs(pitch-draft[before])>MAX_LEAP)leaps.push({from:before,to:i});
    before=i;
  }
  const connections=links.filter(({state})=>state==='connected').length;
  return {strong,support,links,connections,invalid,leaps,
    passed:strong.every(Boolean)&&support.every(Boolean)&&connections>0&&!links.some(({state})=>state==='unresolved')&&!invalid.length&&!leaps.length};
}

export const GUIDE_SAMPLE=Object.freeze([48,43,44,45,41,42,43,50,null,48,43]);
export function accompanimentPlan(exercise,draft,{mode='together',count=0}={}){
  const beat=60/exercise.tempo,events=[];
  const push=(kind,pitch,index,length,slot=null)=>events.push({kind,pitch,at:(count+index)*beat,length:length*beat,slot});
  if(mode!=='bass'){
    for(const [i,bar] of exercise.bars.entries()){
      let cursor=i*4;
      for(const {pitch,length} of bar.notes){
        push('melody',pitch,cursor,length*.92);cursor+=length;
      }
      for(const pitch of bar.comp)for(const offset of [0,2])push('harmony',pitch,i*4+offset,1.55);
    }
  }
  if(mode!=='reference'){
    for(const [i,slot] of SLOTS.entries()){
      if(!playable(draft[i]))continue;
      const duration=slot.type==='strong'?1.78:slot.type==='pickup'?.78:playable(draft[i+1])&&SLOTS[i+1]?.type==='pickup'?.85:1.77;
      push('bass',draft[i],slot.bar*4+slot.beat,duration,i);
    }
  }
  for(let i=0;i<count;i++)events.push({kind:'count',pitch:i===0?88:84,at:i*beat,length:.073,slot:null});
  return {events:events.sort((a,b)=>a.at-b.at),duration:(count+16)*beat+.11,beat,count};
}
