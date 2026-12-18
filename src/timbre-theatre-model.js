// The unpitched upper partials of the bell are illustrative synthesis, not measured instruments.
export const SOURCES=Object.freeze({
  pluck:{name:'拨弦',trait:'短而清晰的起音，随后迅速衰减',color:'#edb883',shape:'菱形',attack:.006,sustain:.08,release:.075,
    partials:[[1,.9,1],[2,.32,.60],[3,.20,.43],[4,.095,.27]]},
  reed:{name:'簧鸣',trait:'圆滑起音，音量保持得更久',color:'#83e3d3',shape:'圆形',attack:.051,sustain:.78,release:.09,
    partials:[[1,.69,1],[3,.36,1],[5,.17,.9],[7,.044,.69]]},
  bell:{name:'金属钟',trait:'硬起音和带有金属感的非整数倍泛音',color:'#d6c1fa',shape:'三角形',attack:.004,sustain:.17,release:.15,
    partials:[[1,.78,1],[2.73,.39,.64],[4.08,.26,.47],[5.41,.085,.35]]},
});
export const IDS=Object.keys(SOURCES);
export const CASES=[
  {id:'coach',name:'追光排练',motif:[0,4,7],roots:[60,62,59,60],carriers:['pluck','reed','bell','reed'],seats:['pluck','reed','bell'],contrast:'bell',contrastMidi:65,rate:1},
  {id:'night',name:'夜线合奏',motif:[0,-2,3],roots:[65,67,62,65],carriers:['bell','pluck','bell','reed'],seats:['reed','bell','pluck'],contrast:'reed',contrastMidi:69,rate:.92},
  {id:'glass',name:'玻璃回廊',motif:[0,3,2],roots:[62,66,63,62],carriers:['reed','bell','pluck','bell'],seats:['bell','pluck','reed'],contrast:'pluck',contrastMidi:62,rate:1.05},
  {id:'roof',name:'天台回声',motif:[0,-3,-5],roots:[67,64,69,65],carriers:['pluck','reed','reed','bell'],seats:['bell','reed','pluck'],contrast:'bell',contrastMidi:67,rate:.97},
];
export const PANS=[-.68,0,.68];
export const attackPattern=[0,.37,.88];
const durations=[.27,.37,.52];
const counters=[
  {starts:[.13,.62,1.12,1.51], offsets:[-5,-8,-3,-5], lengths:[.32,.26,.29,.34]},
  {starts:[.09,.52,1.15,1.56], offsets:[7,12,8,10], lengths:[.31,.4,.33,.28]},
  {starts:[.18,.56,1.18,1.63], offsets:[-3,-7,-8,-5], lengths:[.20,.35,.23,.20]},
  {starts:[.12,.62,1.21,1.59], offsets:[5,8,7,12], lengths:[.34,.25,.26,.22]},
];
const modifiers=[1,.92,1.045,1.02];
export const phraseDuration=c=>2.06*c.rate;
export const hz=m=>440*2**((m-69)/12);
export const seatOf=(c,id)=>c.seats.indexOf(id);
export function otherSource(c,i){
  const from=c.carriers[i];
  return IDS[(IDS.indexOf(from)+1+(i%2))%IDS.length];
}
export function referenceMotif(c){
  return c.motif.map((offset,i)=>({at:attackPattern[i]*c.rate,dur:durations[i]*c.rate,midi:c.roots[0]+offset,source:'neutral',pan:0,line:'motif',phrase:0}));
}
export const stampContour=c=>c.motif.map((x,i)=>{
  if(i===0)return '起点';
  const d=x-c.motif[i-1];
  return (d>0?'升 ':'降 ')+Math.abs(d)+' 半音';
}).join(' → ');
export const contrastSample=c=>[{at:0,dur:.69,midi:c.contrastMidi,source:c.contrast,pan:0,line:'sample',phrase:0}];
export const sourceSample=source=>IDS.includes(source)?[{at:0,dur:.69,midi:65,source,pan:0,line:'sample',phrase:0}]:[];
export function mix(c,{isolated='all',phrase=null,mono=true}={}){
  if(phrase!=null&&(!Number.isInteger(phrase)||phrase<0||phrase>=c.roots.length))return [];
  const events=[];
  for(const [i,root] of c.roots.entries()){
    if(phrase!=null&&i!==phrase)continue;
    const at=phrase==null?i*phraseDuration(c):0, speed=c.rate;
    const seatSource=c.carriers[i], second=otherSource(c,i), pattern=counters[i];
    const add=(source,line,index,start,dur,midi)=>{
      if(isolated!=='all'&&isolated!==line&&isolated!==source)return;
      events.push({at:at+start*speed,dur:dur*speed,midi,source,pan:mono?0:PANS[seatOf(c,source)],line,phrase:i,velocity:modifiers[index]});
    };
    c.motif.forEach((offset,j)=>add(seatSource,'motif',j,attackPattern[j],durations[j],root+offset));
    pattern.offsets.forEach((offset,j)=>add(second,'counter',j,pattern.starts[j],pattern.lengths[j],root+offset));
  }
  return events.sort((a,b)=>a.at-b.at);
}
export function evaluate(c,answers,sampleAnswer){
  const checks=c.carriers.map((id,i)=>answers[i]===id);
  return {checks,sample:sampleAnswer===c.contrast,score:checks.filter(Boolean).length,passed:checks.every(Boolean)&&sampleAnswer===c.contrast};
}
const NEUTRAL={attack:.016,sustain:.67,release:.075,partials:[[1,1,1],[2,.13,1]]};
export function planTone(note){
  const model=SOURCES[note.source]??NEUTRAL,frequency=hz(note.midi),peak=.115*(note.velocity??1);
  return model.partials.map(([ratio,weight,length])=>{
    const attack=Math.min(note.dur*.5,model.attack);
    const settle=Math.max(attack+.025,note.dur*length*.8);
    return {frequency:frequency*ratio,peak:peak*weight,attack,settle,
      hold:Math.min(peak*weight,peak*weight*model.sustain*length),end:settle+model.release*length};
  });
}
