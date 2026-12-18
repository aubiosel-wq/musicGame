export const MIN_BPM=54,MAX_BPM=136,BEATS=18;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const PHRASES=Object.freeze(['第一乐句','第二乐句','第三乐句']);
const make=(id,title,knots,targets)=>Object.freeze({id,title,
  knots:Object.freeze(knots.map(([beat,bpm])=>Object.freeze({beat,bpm}))),
  targets:Object.freeze(targets.map((beat,index)=>Object.freeze({beat,title:PHRASES[index]}))),
});
export const REHEARSALS=Object.freeze({
  guided:make('guided','入场航道 · 引导演练',[[0,78],[8,121],[13,105],[18,86]],[5,10,15]),
  transfer:make('transfer','陌生场次 · 重听伴奏',[[0,111],[6,68],[13,125],[18,96]],[4,11,16]),
});

// Interpolate *seconds per beat*, not BPM, with a half cosine on every
// interval. The resulting period is bounded and C1 across tempo knots.
// Integrating period gives the analytic, strictly increasing beat-to-time map.
export function makeTempoMap(knots){
  if(!Array.isArray(knots)||knots.length<2||knots[0]?.beat!==0||
    knots.some((pt,i)=>!Number.isFinite(pt?.beat)||pt.beat>BEATS||!Number.isFinite(pt?.bpm)||pt.bpm<MIN_BPM||pt.bpm>MAX_BPM||
      (i>0&&pt.beat<=knots[i-1].beat)))throw new RangeError('tempo knots must be ordered and bounded');
  let elapsed=0;
  const chart=knots.slice(1).map(({beat,bpm},i)=>{
    const from=knots[i].beat,len=beat-from,a=60/knots[i].bpm,b=60/bpm;
    const mean=(a+b)/2,half=(a-b)/2,first=elapsed;
    elapsed+=len*mean;
    return {from,to:beat,len,mean,half,first,last:elapsed};
  });
  const end=chart.at(-1).to;
  function timeAt(beat){
    if(!Number.isFinite(beat))return NaN;
    const at=clamp(beat,0,end),s=chart.find(({to})=>at<=to);
    const phase=(at-s.from)/s.len;
    return s.first+s.len*(s.mean*phase+s.half*Math.sin(Math.PI*phase)/Math.PI);
  }
  function periodAt(beat){
    if(!Number.isFinite(beat))return NaN;
    const at=clamp(beat,0,end),s=chart.find(({to})=>at<=to);
    const phase=(at-s.from)/s.len;
    return s.mean+s.half*Math.cos(Math.PI*phase);
  }
  function beatAt(seconds){
    if(!Number.isFinite(seconds))return NaN;
    if(seconds<=0)return 0;
    if(seconds>=elapsed)return end;
    const s=chart.find(({last})=>seconds<=last);
    let lo=s.from,hi=s.to;
    // A fixed 40-step bracket over this lesson's maximum 18-beat domain
    // resolves far below both browser timer precision and one sample.
    for(let i=0;i<40;i++){
      const mid=(lo+hi)/2;
      if(timeAt(mid)<seconds)lo=mid;else hi=mid;
    }
    return (lo+hi)/2;
  }
  return {timeAt,periodAt,beatAt,bpmAt:(beat)=>60/periodAt(beat),end,duration:elapsed};
}
export const makeRehearsal=(id)=>{
  const scenario=REHEARSALS[id];
  if(!scenario)throw new RangeError('unregistered tempo rehearsal');
  const map=makeTempoMap(scenario.knots);
  const targetTimes=scenario.targets.map((target)=>{
    const period=map.periodAt(target.beat);
    return {...target,seconds:map.timeAt(target.beat),window:Math.min(.165,period*.23),capture:Math.min(.32,period*.43)};
  });
  return {scenario,map,targetTimes};
};

export function tempoAudioPlan(rehearsal) {
  const {map,targetTimes}=rehearsal,events=[];
  const add=(beat,kind,note,length)=>{
    const at=map.timeAt(beat);
    events.push({beat,kind,note,at,length});
  };
  const response=[57,59,60,64,62,59,55,57];
  for(let beat=0;beat<map.end;beat++){
    add(beat,beat<2?'count':(beat-2)%4===0?'downbeat':'pulse',0,.095);
    if(beat>=2){
      if((beat-2)%2===0)add(beat,'bass',[45,43,48,47][Math.floor((beat-2)/2)%4],map.periodAt(beat)*.64);
      if((beat-2)%4!==3)add(beat+.5,'pad',response[(beat-2)%8],map.periodAt(beat+.5)*.32);
    }
  }
  for(const {beat} of targetTimes){
    add(beat-1,'cue',74,map.periodAt(beat-1)*.26);
    add(beat-.5,'cue',81,map.periodAt(beat-.5)*.28);
  }
  return {events:events.sort((a,b)=>a.at-b.at),duration:map.duration};
}

export function gradeEntries(rehearsal,entries){
  const {targetTimes,map}=rehearsal;
  const occupied=targetTimes.map(()=>[]),extras=[];
  const ordered=entries.map((value,index)=>({seconds:value,index})).filter(({seconds})=>Number.isFinite(seconds)).sort((a,b)=>a.seconds-b.seconds||a.index-b.index);
  for(const event of ordered){
    let best=-1,distance=Infinity;
    for(const [i,target] of targetTimes.entries()){
      const d=Math.abs(event.seconds-target.seconds);
      if(d<=target.capture+1e-8&&d<distance){distance=d;best=i;}
    }
    if(best<0){extras.push({...event,reason:'outside',beat:map.beatAt(event.seconds)});continue;}
    if(occupied[best].length)extras.push({...event,reason:'duplicate',beat:targetTimes[best].beat});
    else occupied[best].push(event);
  }
  const phrases=targetTimes.map(({title,beat,seconds,window},i)=>{
    const entry=occupied[i][0];
    if(!entry)return {title,beat,state:'missed',offsetMs:null};
    const delta=entry.seconds-seconds;
    return {title,beat,state:delta< -window-1e-8?'early':delta>window+1e-8?'late':'on-time',offsetMs:Math.round(delta*1000)};
  });
  const count=(state)=>phrases.filter(p=>p.state===state).length;
  const onTime=count('on-time'),missed=count('missed');
  return {phrases,onTime,early:count('early'),late:count('late'),missed,extras,accepted:phrases.length-missed,
    passed:onTime===phrases.length&&!extras.length};
}
