const KEYS={
  C:{name:'C 大调',notes:['C','D','E','F','G','A','B'],midi:48},
  G:{name:'G 大调',notes:['G','A','B','C','D','E','F♯'],midi:43},
  D:{name:'D 大调',notes:['D','E','F♯','G','A','B','C♯'],midi:50},
  F:{name:'F 大调',notes:['F','G','A','B♭','C','D','E'],midi:41},
  Bb:{name:'B♭ 大调',notes:['B♭','C','D','E♭','F','G','A'],midi:46},
};
const ROMAN=['I','ii','iii','IV','V','vi','vii°'];
const SUFFIX=['','m','m','','','m','dim'];
const SCALE=[0,2,4,5,7,9,11];
const DURATIONS=[.62,.62,.69,.84,.69,.69,.77,.92,.69,.77,1.23];
const pc=n=>((n%12)+12)%12;
export const hz=midi=>440*2**((midi-69)/12);
export const CASES=[
  {id:'coach',home:'C',destination:'G',aModulates:false,beat:1,seed:0},
  {id:'ridge',home:'G',destination:'D',aModulates:true,beat:.93,seed:1},
  {id:'shore',home:'Bb',destination:'F',aModulates:false,beat:1.06,seed:2},
  {id:'canal',home:'F',destination:'C',aModulates:true,beat:1.02,seed:3},
];
export const keyName=key=>KEYS[key].name;
function narrow(midi,low){
  while(midi<low)midi+=12;
  while(midi>=low+12)midi-=12;
  return midi;
}
export function chord(key,degree,seventh=false){
  if(!KEYS[key]||!Number.isInteger(degree)||degree<0||degree>6||seventh&&degree!==4)return null;
  const {notes,midi}=KEYS[key], indices=seventh?[0,2,4,6]:[0,2,4];
  const tones=indices.map(n=>notes[(degree+n)%7]);
  const root=narrow(midi+SCALE[degree],41);
  const pitches=indices.map(n=>pc(midi+SCALE[(degree+n)%7]));
  return {id:tones[0]+(seventh?'7':SUFFIX[degree]),roman:ROMAN[degree]+(seventh?'⁷':''),
    tones,root,pitches,signature:tones.join('~')};
}
const diatonic=key=>ROMAN.map((_,i)=>chord(key,i));
export const pivotOptions=c=>diatonic(c.home).flatMap(old=>{
  const next=diatonic(c.destination).find(x=>x.signature===old.signature);
  return next?[{old,next}]:[];
});
export function palette(c){
  const entries=[...diatonic(c.home),...diatonic(c.destination),
    chord(c.home,4,true),chord(c.destination,4,true)];
  return [...new Map(entries.map(t=>[t.id,t])).values()].sort((a,b)=>a.id.localeCompare(b.id,'en'));
}
export function gradeRoute(c,ids){
  const piv=pivotOptions(c).find(x=>x.old.id===ids[0]);
  const prep=[chord(c.destination,1),chord(c.destination,3)].find(x=>x.id===ids[1]);
  const dom=chord(c.destination,4,true), ton=chord(c.destination,0);
  const checks=[Boolean(piv),Boolean(prep),ids[2]===dom.id,ids[3]===ton.id];
  return {checks,passed:checks.every(Boolean),piv,prep,dom,ton};
}
function candidates(p,low,high){
  return Array.from({length:high-low+1},(_,i)=>low+i).filter(m=>pc(m)===p);
}
function tuples(values,ranges){
  const values2=values.map((p,i)=>candidates(p,...ranges[i]));
  const out=[];
  for(const t of values2[0])for(const a of values2[1])for(const s of values2[2])if(t<a&&a<s&&s-t<=19)out.push([t,a,s]);
  return out;
}
// Root-position bass, complete chord, compact upper three voices. Chord-tone order favors a semitone
// in the motif at each V7→I; not a full species/SATB rule engine.
export function voicing(t,{beforeTonic=false,afterDominant=false,topPc,prior}={}){
  if(!t)return [];
  const [r,third,fifth,seventh]=t.pitches;
  const choices=seventh!=null?
    [[fifth,seventh,third],[seventh,fifth,third],[third,fifth,seventh],[fifth,third,seventh]]:
    [[third,fifth,r],[fifth,third,r],[r,third,fifth],[third,r,fifth],[r,fifth,third],[fifth,r,third]];
  const wantTop=topPc??(beforeTonic?third:afterDominant?r:fifth);
  let selected=null,best=Infinity;
  for(const [shape,order] of choices.entries()){
    for(const row of tuples(order,[[52,62],[55,67],[59,76]])){
      const movement=prior?.length===4?row.reduce((n,p,i)=>n+Math.abs(p-prior[i+1]),0):Math.abs(row[2]-67);
      const score=(pc(row[2])===wantTop?0:50)+movement+shape*.12;
      if(score<best){selected=row;best=score;}
    }
  }
  return [t.root,...selected];
}
function program(c,programmed,mode){
  const a=c.home,b=c.destination;
  const routeChords=palette(c),find=id=>routeChords.find(t=>t.id===id);
  const pivotSeed=pivotOptions(c).find(x=>x.next.roman===(c.seed%2?'ii':'IV'))??pivotOptions(c)[0];
  const route=programmed?Array.from({length:4},(_,i)=>find(programmed[i])):[
    pivotSeed.old,chord(b,c.seed%2?3:1),chord(b,4,true),chord(b,0),
  ];
  const ending=mode==='brief'?a:b;
  // Both blind versions share the local application; only the final three events differentiate them.
  const progression=[chord(a,0),chord(a,3),chord(a,4,true),chord(a,0),...route];
  if(!programmed)progression.push(chord(ending,3),chord(ending,4,true),chord(ending,0));
  const duration=c.beat;
  let time=0,prior;
  return progression.map((symbol,i)=>{
    const tonic=i===3||i===10||(i===7&&symbol?.id===chord(b,0).id);
    const upcoming=progression[i+1];
    const dominant=Boolean(symbol&&symbol.pitches.length===4&&upcoming&&pc(symbol.root+5)===pc(upcoming.root));
    const pitches=voicing(symbol,{beforeTonic:dominant,afterDominant:tonic,prior});
    prior=pitches;
    const event={at:time,dur:DURATIONS[i]*duration,pitches,slot:i-4,region:i<4?'home':i===4?'junction':'new',id:symbol?.id??''};
    time+=event.dur;
    return event;
  });
}
export const buildDraft=(c,ids)=>program(c,ids,'established');
export function ears(c,side){
  const modulates=(side==='A')===c.aModulates;
  return program(c,null,modulates?'established':'brief');
}
export function gradeEars(c,side,lastKey){
  const expectedSide=c.aModulates?'A':'B';
  const expectedKey=side===expectedSide?c.destination:c.home;
  const extent=side===expectedSide;
  const tonic=lastKey===expectedKey;
  return {extent,tonic,passed:extent&&tonic,expectedSide,expectedKey};
}
export const newKeyOptions=c=>[c.home,c.destination];
export const keyReference=(c,k)=>newKeyOptions(c).includes(k)?narrow(KEYS[k].midi,60):null;
