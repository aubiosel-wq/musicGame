export const PARTS={
  flute:{name:'长笛',short:'Fl.',clef:'treble',color:'#8fe1d6',partials:[1,.11,.034]},
  clarinet:{name:'单簧管',short:'Cl.',clef:'treble',color:'#efbf93',partials:[1,.045,.32,.02,.13]},
  cello:{name:'大提琴',short:'Vc.',clef:'bass',color:'#ccb8ef',partials:[1,.3,.19,.13]},
};
export const IDS=Object.keys(PARTS);
export const METERS={
  four:{label:'4/4',bar:8,first:4,last:4,sub:2},
  three:{label:'3/4',bar:6,first:3,last:4,sub:2},
  compound:{label:'6/8',bar:6,first:6,last:8,sub:3},
};
const line=(events)=>events.map(([at,dur,midi,tie=false])=>({at,dur,midi,tie}));
export const CASES=[
  {id:'coach',name:'长笛的跨小节延音',meter:'four',target:'flute',cursor:6,step:.31,parts:{
    flute:line([[0,2,67],[6,2,67],[8,2,67,true],[12,2,69],[14,2,67]]),
    clarinet:line([[0,4,64],[4,4,65],[8,2,64],[12,4,65]]),
    cello:line([[0,4,48],[4,4,50],[10,2,52],[12,4,53]]),
  }},
  {id:'waltz',name:'大提琴在三拍中重进',meter:'three',target:'cello',cursor:3,step:.28,parts:{
    flute:line([[0,2,72],[2,4,71],[6,2,71,true],[8,2,69],[10,2,69]]),
    clarinet:line([[0,4,64],[4,2,67],[6,2,67,true],[8,2,65],[10,2,64]]),
    cello:line([[0,2,48],[2,4,55],[6,2,55,true],[10,2,57]]),
  }},
  {id:'compound',name:'单簧管的复拍入口',meter:'compound',target:'clarinet',cursor:5,step:.25,parts:{
    flute:line([[0,3,67],[3,3,69],[6,3,69,true],[9,3,67]]),
    clarinet:line([[0,3,60],[3,3,62],[6,2,62,true],[9,3,64]]),
    cello:line([[0,3,48],[3,3,53],[6,2,53,true],[8,1,55],[9,3,48]]),
  }},
];
export const meter=c=>METERS[c.meter];
export const slots=c=>meter(c).bar*2;
export const hz=n=>440*2**((n-69)/12);
const NAMES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const pitchName=m=>NAMES[m%12]+(Math.floor(m/12)-1);
export function beatAt(c,i){
  const m=meter(c),inside=i%m.bar,bar=Math.floor(i/m.bar)+1,beat=Math.floor(inside/m.sub)+1,sub=inside%m.sub;
  return '第 '+bar+' 小节'+(m.sub===3?'第 '+beat+' 大拍第 '+(sub+1)+' 个八分':'第 '+beat+' 拍'+(sub?'后半拍':'起点'));
}
export function expected(c){
  return {part:c.target,tick:c.parts[c.target].find(n=>!n.tie&&n.at>c.cursor)?.at??null};
}
export function kindAt(c,part,tick){
  const n=c.parts[part]?.find(n=>n.at<=tick&&tick<n.at+n.dur);
  if(!n)return 'rest';
  if(n.at===tick)return n.tie?'tie':'attack';
  return 'sustain';
}
export function diagnose(c,part,tick){
  const target=expected(c),kind=kindAt(c,part,tick);
  if(!IDS.includes(part)||!Number.isInteger(tick)||tick<0||tick>=slots(c))return {pass:false,reason:'missing',target,kind};
  if(tick<=c.cursor)return {pass:false,reason:'not-after',target,kind};
  if(part!==target.part)return {pass:false,reason:kind==='attack'?'other-attack':'other-staff',target,kind};
  if(kind==='tie')return {pass:false,reason:'tie',target,kind};
  if(kind==='sustain')return {pass:false,reason:'sustain',target,kind};
  if(kind==='rest')return {pass:false,reason:'rest',target,kind};
  if(tick!==target.tick)return {pass:false,reason:'too-late',target,kind};
  return {pass:true,reason:'first-attack',target,kind};
}
export function sounding(c,selected='all'){
  const out=[];
  for(const part of IDS){
    if(selected!=='all'&&selected!==part)continue;
    let prev=null;
    for(const n of c.parts[part]){
      if(n.tie){
        if(!prev||prev.tick+prev.length!==n.at||prev.midi!==n.midi)throw Error('Invalid tie for '+part);
        prev.length+=n.dur;
      }else{
        prev={part,tick:n.at,length:n.dur,midi:n.midi};out.push(prev);
      }
    }
  }
  return out.sort((a,b)=>a.tick-b.tick||IDS.indexOf(a.part)-IDS.indexOf(b.part))
    .map(n=>({...n,at:n.tick*c.step,dur:n.length*c.step,hz:hz(n.midi)}));
}
export function notationEvents(c,part){
  const out=[],m=meter(c);let cursor=0;
  function fill(stop){
    while(cursor<stop){
      const endBar=(Math.floor(cursor/m.bar)+1)*m.bar, gap=Math.min(stop,endBar)-cursor;
      let dur=1;
      if(cursor%m.bar===0&&gap===m.bar)dur=m.bar;
      else if(m.sub===3&&cursor%m.sub===0&&gap>=3)dur=3;
      else if(m.sub===2&&cursor%4===0&&gap>=4)dur=4;
      else if(m.sub===2&&cursor%2===0&&gap>=2)dur=2;
      out.push({at:cursor,dur,rest:true,full:dur===m.bar&&cursor%m.bar===0});cursor+=dur;
    }
  }
  for(const note of c.parts[part]){fill(note.at);out.push({...note});cursor=note.at+note.dur;}
  fill(slots(c));return out;
}
export function textPart(c,part){
  return notationEvents(c,part).map(e=>beatAt(c,e.at)+'：'+(e.rest?'休止，'+e.dur+' 个八分。':
    pitchName(e.midi)+'，'+e.dur+' 个八分'+(e.tie?'，延音线延续，不重新起音。':'。')));
}
