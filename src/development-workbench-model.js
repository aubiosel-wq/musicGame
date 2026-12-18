export const BARS=6, MIN=53,MAX=82;
const pcs=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const noteName=(n)=>Number.isInteger(n)?pcs[((n%12)+12)%12]+(Math.floor(n/12)-1):'无音';
const maker=(id,title,key,tonic,meter,ticks,bpm,motif)=>Object.freeze({id,title,key,tonic,meter,ticks,bpm,
  motif:Object.freeze(motif.map(([at,pitch,len])=>Object.freeze({at,pitch,len}))),
});
export const CASES=Object.freeze({
  guided:maker('guided','玻璃回廊','C 大调',60,'4/4',8,96,[[0,60,1],[2,64,1],[3,67,2],[6,64,1]]),
  transfer:maker('transfer','山脊投影','D 大调',62,'3/4',6,112,[[0,66,1],[1,69,2],[3,67,1],[5,62,1]]),
});
export const LABELS=Object.freeze(['原动机','移位','截取','扩大起','扩大续','回声收束']);
export const TRANSPOSE=Object.freeze([5,7]);
export const FRAGMENT_SHIFT=Object.freeze([-5,0,5,7]);
export const STRETCH_SHIFT=Object.freeze([-5,0,5]);
const pitchOK=(p)=>Number.isInteger(p)&&p>=MIN&&p<=MAX;
const byTime=(a,b)=>a.at-b.at||a.pitch-b.pitch;
const stepsOf=(a)=>a.map((n,i)=>i?n.pitch-a[i-1].pitch:0).slice(1);
const arraySame=(a,b)=>a.length===b.length&&a.every((n,i)=>n===b[i]);
const overlaps=(a,b)=>a.at<b.at+b.len&&b.at<a.at+a.len;
const sameGrid=(a,b,offset)=>a.length===b.length&&a.every((n,i)=>n.at===b[i].at+offset&&n.len===b[i].len);

export function valid(room,event){
  return Boolean(event&&pitchOK(event.pitch)&&Number.isInteger(event.at)&&event.at>=room.ticks&&Number.isInteger(event.len)&&event.len>=1&&event.len<=8&&
    event.at+event.len<=BARS*room.ticks);
}
export function toolEvents(room,{tool,bar,step=0,shift=0}){
  if(!Number.isInteger(bar)||bar<1||bar>=BARS||!Number.isInteger(step)||step<0||step>=room.ticks||
    !Number.isInteger(shift)||Math.abs(shift)>12)return [];
  const dest=bar*room.ticks+step,source=room.motif;
  if(tool==='copy'||tool==='double'){
    const mag=tool==='double'?2:1;
    return source.map(n=>({at:dest+n.at*mag,pitch:n.pitch+shift,len:n.len*mag}));
  }
  const section=tool==='head'?source.slice(0,3):tool==='tail'?source.slice(1):tool==='echo'?source.slice(-2):[];
  return section.map((n,i)=>({at:dest+i,pitch:n.pitch+shift,len:1}));
}
export function writeBatch(room,draft,events,{replace=false}={}){
  if(!events.length||events.some(e=>!valid(room,e)))return null;
  const fresh=events.map(e=>({...e}));
  const previous=replace?draft.filter(n=>!fresh.some(e=>e.at===n.at)):draft;
  const all=[...previous,...fresh].sort(byTime);
  if(all.some((e,i)=>i&&overlaps(e,all[i-1])))return null;
  return all;
}
export function measureView(room,draft,bar){
  const from=bar*room.ticks,to=from+room.ticks;
  return [...room.motif,...draft].filter(note=>note.at<to&&note.at+note.len>from).map(note=>{
    const start=Math.max(from,note.at),end=Math.min(to,note.at+note.len);
    return {...note,step:start-from,duration:end-start,tieIn:note.at<from,tieOut:note.at+note.len>to};
  }).sort(byTime);
}
export function gradeDevelopment(room,draft){
  const m=room.ticks,source=room.motif,events=draft.slice().sort(byTime);
  const ranged=events.every(n=>valid(room,n));
  const monophonic=events.every((n,i)=>!i||!overlaps(n,events[i-1]));
  const bar=(i)=>events.filter(n=>n.at>=i*m&&n.at<(i+1)*m);
  const sequence=bar(1),fragment=bar(2),aug=[...bar(3),...bar(4)],coda=bar(5);
  const seqRhythm=sameGrid(sequence,source,m);
  const seqShift=sequence.length===4?sequence[0].pitch-source[0].pitch:null;
  const seqPitches=TRANSPOSE.includes(seqShift)&&arraySame(stepsOf(sequence),stepsOf(source));
  const fragmentRhythm=fragment.length===3&&fragment.every((n,i)=>n.len===1&&n.at===fragment[0].at+i)&&(fragment[2].at+1<=3*m);
  const match=fragment.length===3?[['首三音',source.slice(0,3)],['末三音',source.slice(1)]].find(([,chunk])=>
    FRAGMENT_SHIFT.includes(fragment[0].pitch-chunk[0].pitch)&&arraySame(stepsOf(fragment),stepsOf(chunk))):null;
  const fragmentPitches=Boolean(match);
  const doubled=source.map(n=>({...n,at:n.at*2,len:n.len*2}));
  const augRhythm=sameGrid(aug,doubled,3*m)&&bar(3).length>0&&bar(4).length>0;
  const augShift=aug.length===4?aug[0].pitch-source[0].pitch:null;
  const augPitches=STRETCH_SHIFT.includes(augShift)&&arraySame(stepsOf(aug),stepsOf(source));
  const codaRhythm=coda.length===4&&arraySame(coda.map(n=>n.at-5*m),[0,1,m-3,m-2])&&arraySame(coda.map(n=>n.len),[1,1,1,2]);
  const tail=coda.length>=2&&FRAGMENT_SHIFT.includes(coda[0].pitch-source[2].pitch)&&arraySame(stepsOf(coda.slice(0,2)),stepsOf(source.slice(2)));
  const resolution=coda.length===4&&coda[3].pitch%12===room.tonic%12&&coda[3].pitch-coda[2].pitch===1;
  const rows=[
    {id:'sequence',pitch:seqPitches,rhythm:seqRhythm,detail:seqPitches?'移位 '+(seqShift>0?'+':'')+seqShift+' 半音':null},
    {id:'fragment',pitch:fragmentPitches,rhythm:fragmentRhythm,detail:match?.[0]??null},
    {id:'augmentation',pitch:augPitches,rhythm:augRhythm,detail:augRhythm?'两小节，起点与时值均加倍':null},
    {id:'closure',pitch:tail&&resolution,rhythm:codaRhythm,detail:tail&&resolution?'尾部音程保留，导音上行接主音':null},
  ];
  return {rows,ranged,monophonic,notes:events.length,passed:ranged&&monophonic&&rows.every(row=>row.pitch&&row.rhythm)};
}
export function demonstration(room,{sequence=5,fragment='head',at=0,fragmentShift=0,augment=0,echo=0,tonic=room.tonic}={}){
  const end=BARS*room.ticks;
  return [
    ...toolEvents(room,{tool:'copy',bar:1,shift:sequence}),
    ...toolEvents(room,{tool:fragment,bar:2,step:at,shift:fragmentShift}),
    ...toolEvents(room,{tool:'double',bar:3,shift:augment}),
    ...toolEvents(room,{tool:'echo',bar:5,shift:echo}),
    {at:end-3,pitch:tonic-1,len:1},{at:end-2,pitch:tonic,len:2},
  ].sort(byTime);
}
export function developmentPlan(room,draft,mode='stage'){
  const m=room.ticks,unit=30/room.bpm,measure=m*unit;
  const notes=mode==='motif'?room.motif:[...room.motif,...draft].sort(byTime);
  const melody=notes.map(note=>({...note,voice:'melody',when:note.at*unit,span:note.len*unit}));
  const texture=[];
  if(mode==='stage'){
    for(let bar=0;bar<6;bar++){
      const pulse=bar*m;
      // Sparse texture: a tonic/fifth pedal and quiet beat landmarks.
      // It does not provide the answer notes or act as a harmony grader.
      texture.push({voice:'pedal',pitch:room.tonic-24+(bar===2||bar===4?7:0),at:pulse,len:m-.18,when:pulse*unit,span:(m-.18)*unit});
      for(let tick=0;tick<m;tick+=2)texture.push({voice:'tick',pitch:tick===0?90:87,at:pulse+tick,len:.22,when:(pulse+tick)*unit,span:.22*unit});
    }
  }
  return {unit,duration:(mode==='motif'?measure:6*measure)+.12,events:[...melody,...texture].sort((a,b)=>a.when-b.when)};
}
