export const RIGHT=[{code:'KeyH',key:'H',midi:60,note:'C4'},{code:'KeyJ',key:'J',midi:62,note:'D4'},
  {code:'KeyK',key:'K',midi:64,note:'E4'},{code:'KeyL',key:'L',midi:65,note:'F4'},{code:'Semicolon',key:';',midi:67,note:'G4'}];
const NAMES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const nameOf=n=>NAMES[((n%12)+12)%12]+(Math.floor(n/12)-1);
export const hz=n=>440*2**((n-69)/12);
export const COUNT_IN=2;
export const EXERCISES=[
  {id:'coach',name:'第一间排练室',bpm:76,pedal:48,right:[[0,64,1],[1.5,67,1],[3,65,.5],[3.5,64,.5],[4,60,1],[5.5,62,1],[7,67,1]]},
  {id:'shift',name:'切分换位',bpm:86,pedal:50,right:[[.5,62,1],[2,65,1],[3.5,64,.5],[4,67,1],[5,65,.5],[6.5,60,1],[7.5,62,.5]]},
  {id:'arch',name:'拱廊反拍',bpm:91,pedal:55,right:[[0,65,.5],[.5,67,1],[2,64,1],[3,62,1],[4.5,60,1],[6,62,.5],[6.5,65,1],[7.5,64,.5]]},
  {id:'echo',name:'暮色回廊',bpm:82,pedal:48,right:[[0,67,.5],[1,64,1],[2.5,65,1],[3.5,67,.5],[4,64,1],[5.5,60,1],[7,62,1]]},
];
export function twoHandPlan(exercise){
  const beat=60/exercise.bpm;
  const left=Array.from({length:8},(_,i)=>({voice:'left',at:i,second:i*beat,midi:exercise.pedal,dur:1,index:i}));
  const right=exercise.right.map(([at,midi,dur],index)=>({voice:'right',at,second:at*beat,midi,dur,index}));
  return {beat,duration:beat*8,tolerance:Math.min(.125,beat*.2),left,right,
    meetings:right.flatMap((r,i)=>r.at%1===0?[{left:r.at,right:i,beat:r.at}]:[]),
    pulsePairs:[...new Set(right.filter(r=>r.at%1===.5&&r.at<7).map(r=>Math.floor(r.at)))],
  };
}
export function audition(plan,part='both'){
  const notes=part==='left'?plan.left:part==='right'?plan.right:[...plan.left,...plan.right];
  return [...notes].sort((a,b)=>a.at-b.at||Number(a.voice==='right')-Number(b.voice==='right'))
    .map(n=>({...n,length:n.dur*plan.beat*.88,frequency:hz(n.midi)}));
}
export function neutralClicks(plan){
  return Array.from({length:10},(_,i)=>{
    const count=i<COUNT_IN, at=i-COUNT_IN, accented=at%4===0;
    return {second:at*plan.beat,count,frequency:count?890:accented?736:590};
  });
}
const choose=(a,b)=>a.count>b.count||(a.count===b.count&&a.cost<b.cost)?a:b;
/** Match by time alone, monotonically, with no pitch-assisted matching. */
export function gradeHand(targets,raw,window){
  const taps=raw.filter(t=>Number.isFinite(t.second)).sort((a,b)=>a.second-b.second);
  const dp=Array.from({length:targets.length+1},()=>Array(taps.length+1));
  for(let i=targets.length;i>=0;i--)for(let j=taps.length;j>=0;j--){
    if(i===targets.length||j===taps.length){dp[i][j]={count:0,cost:0,root:null};continue;}
    let best=choose(dp[i+1][j],dp[i][j+1]);
    const err=Math.abs(taps[j].second-targets[i].second);
    if(err<=window+1e-9){
      const next=dp[i+1][j+1];
      best=choose({count:next.count+1,cost:next.cost+err,root:{i,j,next:next.root}},best);
    }
    dp[i][j]=best;
  }
  const picked=dp[0][0],details=targets.map(target=>({target,tap:null,ms:null,pitched:false}));
  for(let p=picked.root;p;p=p.next){
    const target=targets[p.i],tap=taps[p.j];
    details[p.i]={target,tap,ms:Math.round((tap.second-target.second)*1000),pitched:tap.midi===target.midi};
  }
  return {hits:picked.count,pitches:details.filter(d=>d.pitched).length,extras:taps.length-picked.count,details};
}
export function gradePerformance(plan,hands){
  const left=gradeHand(plan.left,hands.left,plan.tolerance),right=gradeHand(plan.right,hands.right,plan.tolerance);
  const efforts=plan.pulsePairs.map(i=>{
    const a=left.details[i],b=left.details[i+1];
    const spread=a.tap&&b.tap?Math.round((b.tap.second-a.tap.second-plan.beat)*1000):null;
    return {beat:i,spread,kept:spread!==null&&Math.abs(spread)<=115&&a.pitched&&b.pitched};
  });
  const entries=plan.meetings.map(({left:l,right:r,beat})=>{
    const a=left.details[l],b=right.details[r];
    const separation=a.tap&&b.tap?Math.round(Math.abs(a.tap.second-b.tap.second)*1000):null;
    return {beat,separation,together:separation!==null&&separation<=95&&a.pitched&&b.pitched};
  });
  const pulses=efforts.filter(x=>x.kept).length,together=entries.filter(x=>x.together).length;
  const passed=left.hits===plan.left.length&&left.pitches===plan.left.length&&left.extras===0&&
    right.hits===plan.right.length&&right.pitches===plan.right.length&&right.extras===0&&pulses===efforts.length&&together===entries.length;
  return {left,right,efforts,entries,pulses,together,passed};
}
