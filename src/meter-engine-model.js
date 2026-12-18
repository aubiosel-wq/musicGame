// Two equal spans of six subdivisions. All timings are original examples.
export const SIZE=12, BAR=6;
const caseOf=(id,title,tick,notes,reference)=>Object.freeze({
  id,title,tick,reference,notes:Object.freeze(notes.map(([at,len,pitch])=>Object.freeze({at,len,pitch}))),
});
export const GUIDE=caseOf('guide','同一动机，两种落脚',.247,[
  [0,1,64],[1,2,67],[3,1,62],[4,1,65],[5,2,69],[7,1,65],[8,2,67],[10,1,62],[11,1,64],
],null);
export const TRANSFERS=Object.freeze([
  caseOf('transfer-north','北线 · 新动机',.205,[
    [0,1,60],[2,2,65],[4,1,63],[5,1,67],[6,1,62],[7,2,68],[9,2,65],[11,1,60],
  ],'triple'),
  caseOf('transfer-east','东线 · 新动机',.289,[
    [0,2,69],[2,1,64],[3,1,65],[4,1,62],[5,2,67],[7,1,64],[8,2,69],[10,1,65],
  ],'duple'),
]);
export const METERS=Object.freeze({
  triple:Object.freeze({label:'3/4 · 每小节 2 + 2 + 2',count:3,unit:2}),
  duple:Object.freeze({label:'6/8 · 每小节 3 + 3',count:2,unit:3}),
});

export function pulsePositions(meter){
  if(!Object.hasOwn(METERS,meter))return [];
  return Array.from({length:SIZE/METERS[meter].unit},(_,i)=>i*METERS[meter].unit);
}
const sorted=(entries)=>[...new Set(entries)].filter((n)=>Number.isInteger(n)&&n>=0&&n<SIZE).sort((a,b)=>a-b);

export function classifyRhythm(notes,beats){
  const followed=sorted(beats);
  return notes.map(({at,len})=>{
    if(followed.includes(at))return {at,kind:'beat'};
    // A fresh attack inside a subdivision is not sufficient. This lesson
    // only scores sustained syncopation: the written release must be strictly
    // after the following metric beat, not exactly on it.
    const crossed=followed.find((beat)=>at<beat&&beat<at+len);
    return crossed===undefined?{at,kind:'offbeat'}:{at,kind:'sync',crossed};
  });
}
const compare=(wrote,target)=>{
  const chosen=sorted(wrote),needed=sorted(target);
  return {
    correct:chosen.filter((n)=>needed.includes(n)),
    missing:needed.filter((n)=>!chosen.includes(n)),
    extra:chosen.filter((n)=>!needed.includes(n)),
  };
};
export function evaluateMeter(phrase,meter,beats,marks){
  const target=pulsePositions(meter),classification=classifyRhythm(phrase.notes,target);
  const group=compare(beats,target),sync=compare(marks,classification.filter(({kind})=>kind==='sync').map(({at})=>at));
  return {group,sync,classification,passed:target.length>0&&![group,sync].some(({missing,extra})=>missing.length||extra.length)};
}

// Engrave the same attacks for both reference tracks. Split sounds/rests
// into standard durations and tie only a note genuinely crossing a barline.
export function notatedBars(phrase){
  return Array.from({length:SIZE/BAR},(_,bar)=>{
    const from=bar*BAR,to=from+BAR,fragments=[];
    for(let at=from;at<to;){
      const note=phrase.notes.find((n)=>at>=n.at&&at<n.at+n.len);
      if(!note){fragments.push({at,len:1,kind:'rest'});at++;continue;}
      const len=Math.min(note.at+note.len,to)-at;
      fragments.push({at,len,kind:'note',tieIn:note.at<at,tieOut:note.at+note.len>to});at+=len;
    }
    return fragments;
  });
}

export function audioPlan(phrase,{mode='dry',meter,beats=[],cycles=2}={}){
  const ref=mode==='reference'?pulsePositions(meter):mode==='draft'?sorted(beats):[];
  const duration=SIZE*phrase.tick*cycles;
  const events=Array.from({length:cycles},(_,i)=>{
    const offset=i*SIZE,time=(at)=>(at+offset)*phrase.tick;
    const motif=phrase.notes.map(({at,len,pitch})=>({at,kind:'motif',when:time(at),length:len*phrase.tick,pitch}));
    const clicks=Array.from({length:SIZE},(_,at)=>{
      if(mode==='dry'||mode==='accent')return null;
      const kind=ref.includes(at)?at%BAR===0?'downbeat':'beat':'subdivision';
      return {at,kind,when:time(at),length:phrase.tick*.32};
    }).filter(Boolean);
    const offbeatAccent=mode==='accent'?[{at:7,kind:'accent',when:time(7),length:phrase.tick*.42}]:[];
    return [...motif,...clicks,...offbeatAccent].sort((a,b)=>a.when-b.when);
  }).flat();
  return {duration:duration+.12,events};
}
