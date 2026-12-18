const notes=(raw)=>Object.freeze(raw.map(([at,dur,midi])=>Object.freeze({at,dur,midi})));
const block=(first,last,peaks,reply,release,entry)=>Object.freeze({first,last,peaks:Object.freeze(peaks),reply:Object.freeze(reply),release:Object.freeze(release),entry:Object.freeze(entry)});
const freeze=Object.freeze;
// Durations and locations are measured in eighth-note ticks; no personal or vocal data.
export const PIECES=freeze({
  guide:freeze({id:'guide',title:'留灯',key:'C 大调',meter:4,bpm:105,ticks:48,flat:false,
    overview:'两小节一弧：轻入、中段略抬、换手前放下。下层的长音与短回应不等你；不移动它们。第三句的回应就是结尾。',
    score:notes([[0,2,60],[2,2,64],[4,3,67],[7,1,69],[8,2,67],[10,3,64],
      [16,3,65],[19,1,64],[20,2,65],[22,2,69],[24,3,67],[27,2,62],
      [32,3,64],[35,1,65],[36,2,67],[38,2,64],[40,2,62],[42,4,60]]),
    phrases:freeze([block(0,5,[2,3],[13,16],[12,13],[0]),block(6,11,[8,9],[29,32],[28,29],[0,1]),block(12,17,[14,15],[46,48],[45,46],[0,1])]),
    harmony:[[0,8,48,55],[8,8,48,55],[16,8,53,60],[24,8,43,53],[32,8,48,55],[40,8,48,55]],
    response:[[13,3,55],[29,3,59],[46,2,64]]
  }),
  transfer:freeze({id:'transfer',title:'雪窗回声',key:'F 大调',meter:3,bpm:126,ticks:36,flat:true,
    overview:'这次是三拍。第一句由弱起开始；最后一弧也不能挪进长音入口。沿谱安排你的中段力度，并保留三个不移动的回应。',
    score:notes([[1,1,65],[2,2,69],[4,2,70],[6,2,72],[8,3,69],
      [12,2,67],[14,2,65],[16,2,67],[18,2,69],[20,2,64],
      [25,1,65],[26,2,67],[28,2,72],[30,1,69],[31,3,65]]),
    phrases:freeze([block(0,4,[2,3],[11,12],[10,11],[0]),block(5,9,[7,8],[22,25],[21,22],[0,1]),block(10,14,[12,13],[34,36],[33,34],[0])]),
    harmony:[[0,6,53,60],[6,6,53,60],[12,6,43,58],[18,6,48,58],[24,6,53,60],[30,6,53,60]],
    response:[[11,1,60],[22,3,67],[34,2,69]]
  })
});
export const initials=(piece)=>piece.phrases.map(()=>({entry:0,release:0,peak:-1,level:0}));
export function example(piece,style){
  if(piece.id!=='guide'||!['clear','flow'].includes(style))return null;
  return piece.phrases.map((p,i)=>({entry:style==='clear'&&i>0?1:0,release:style==='clear'?-1:0,peak:p.peaks[(i+(style==='clear'?0:1))%2],level:style==='clear'?1:2}));
}
export const tickSeconds=(piece)=>30/piece.bpm;
const toSec=(tick,piece)=>tick*tickSeconds(piece);
export const pitchName=(midi)=>['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'][midi%12]+(Math.floor(midi/12)-1);
export function beatText(tick,piece){
  const m=piece.meter*2;
  return (Math.floor(tick/m)+1)+' 小节 '+(Math.floor((tick%m)/2)+1)+' 拍'+(tick%2?'后半':'');
}
const allowed=(draft,piece)=>Array.isArray(draft)&&draft.length===piece.phrases.length&&draft.every((d,i)=>
  d&&[-1,0,1,2].includes(d.entry)&&[-2,-1,0,1].includes(d.release)&&[-1,...piece.score.slice(piece.phrases[i].first,piece.phrases[i].last+1).map((_,j)=>j+piece.phrases[i].first)].includes(d.peak)&&[0,1,2].includes(d.level));
export function plan(piece,draft,mode='combined'){
  if(!allowed(draft,piece)||!['combined','line','ensemble'].includes(mode))return null;
  const line=piece.phrases.flatMap((p,i)=>{
    const choice=draft[i];
    return piece.score.slice(p.first,p.last+1).map((n,j)=>{
      const k=p.first+j,first=k===p.first,last=k===p.last;
      const begin=n.at+(first?choice.entry:0),end=n.at+n.dur+(last?choice.release:0);
      const radius=choice.peak<0?0:Math.max(0,1-Math.abs(k-choice.peak)/2.5);
      const level=.089+(choice.level===2?.095:choice.level===1?.061:0)*radius;
      return {id:'v'+k,part:'line',midi:n.midi,begin,end,level:last?.075:level,phrase:i};
    });
  });
  const backing=[
    ...piece.harmony.flatMap(([begin,dur,low,high],i)=>[
      {id:'bass'+i,part:'low',begin,end:begin+dur,midi:low,level:.12},
      {id:'bed'+i,part:'sustain',begin,end:begin+dur,midi:high,level:.083}
    ]),
    ...piece.response.map(([begin,dur,midi],i)=>({id:'reply'+i,part:'reply',begin,end:begin+dur,midi,level:.128}))
  ];
  return {line,backing,duration:toSec(piece.ticks,piece),sec:tickSeconds(piece),events:[...(mode==='ensemble'?[]:line),...(mode==='line'?[]:backing)]
    .filter(e=>e.begin>=0&&e.end>e.begin&&e.end<=piece.ticks)
    .sort((a,b)=>a.begin-b.begin)
    .map(e=>({...e,at:toSec(e.begin,piece),dur:toSec(e.end-e.begin,piece)}))};
}
export function assess(piece,draft){
  const result=plan(piece,draft);
  if(!result)return {pass:false,rules:[],rows:[]};
  const rows=piece.phrases.map((p,i)=>{
    const s=piece.score[p.first],first=result.line[p.first],end=result.line[p.last],d=draft[i];
    return {entry:p.entry.includes(first.begin-s.at)&&first.end>first.begin,
      release:p.release.includes(end.end)&&end.end<=p.reply[0]&&end.end>end.begin,
      shape:p.peaks.includes(d.peak)&&d.level>0,
      reply:result.line.every(n=>!(n.begin<p.reply[1]&&n.end>p.reply[0])),
    };
  });
  const keys=[
    ['entry','入口与原谱','保留规定的起拍；有弹性的入口只允许从写定位置略后进入，不能跨过首音或挡住合奏。'],
    ['release','音尾仍完整','只调每句最后一音的结束，不挪它的起音；别拖进回应或提前截断收束。'],
    ['shape','力度弧线','把听觉重心放在谱上 mf 中段的候选音之一，再收回 p，不全句等强。'],
    ['reply','合奏回应留白','三个回应窗口内不排主线音。合奏底音的起音和音尾一直固定。']
  ];
  const rules=keys.map(([id,title,detail])=>({id,title,detail,pass:rows.every(e=>e[id])}));
  return {pass:rules.every(e=>e.pass),rules,rows};
}
