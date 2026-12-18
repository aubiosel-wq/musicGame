const F=Object.freeze;
export const PALETTES=F({
  glass:F({name:'玻璃 · 悬音 + 击色',root:12,low:false,wave:'sine',patterns:F([0,7,12,7])}),
  weave:F({name:'纱弦 · 悬音 + 断奏',root:7,low:false,wave:'triangle',patterns:F([0,5,9,12])}),
  dusk:F({name:'暮色 · 加低音层',root:0,low:true,wave:'triangle',patterns:F([0,7,9,5])}),
  lift:F({name:'晨升 · 加低音层',root:4,low:true,wave:'sine',patterns:F([0,5,7,12])})
});
const cue=(start,end,hit,fade,palette)=>F({start,end,hit,fade,palette});
export const ROOMS=F({
  guide:F({
    id:'guide',title:'寒夜寄信',place:'天文台 / 原创板绘',
    tempo:108,meter:4,ticks:32,root:60,visual:'observatory',
    beats:F([0,4,8,12,16,20,24,28,32]),
    events:F([F({tick:4.30,title:'琥珀传输灯亮',caption:'传输灯亮'}),F({tick:26.22,title:'顶盖开启，星图升起',caption:'星图浮现'})]),
    dialogue:F({start:12.45,end:18.45,lines:F(['「寄吗？」','「现在寄。」'])}),
    brief:'在传输灯亮、星图升起时各放一个清楚的声音标记。字幕对话期间总音乐干声须为零。第一段不可有低音层；第二段需要低音层。',
    options:F([cue(0,12,6,0,'dusk'),cue(18,32,24,0,'glass')]),
  }),
  transfer:F({
    id:'transfer',title:'晨雾渡台',place:'水上枢纽 / 原创板绘',
    tempo:124,meter:3,ticks:36,root:65,visual:'quay',
    beats:F([0,3,6,9,12,15,18,21,24,27,30,33,36]),
    events:F([F({tick:3.16,title:'甲板的航标翻面',caption:'航标翻面'}),F({tick:27.70,title:'渡台的灯线接通',caption:'灯线接通'})]),
    dialogue:F({start:11.25,end:19.50,lines:F(['「能走？」','「等灯。」'])}),
    brief:'新分镜、三拍网格。两处动作各有一个声音标记；所有音乐须让出字幕对话。第一段需要低音层保持轻微底部运动，第二段不得有低音层。',
    options:F([cue(0,12,5,0,'weave'),cue(18,36,24,0,'dusk')]),
  })
});
export const stepSeconds=room=>30/room.tempo;
export const seconds=(room,tick)=>tick*stepSeconds(room);
export const stamp=(room,tick)=>seconds(room,tick).toFixed(2)+' s';
export const draftFor=room=>room.options.map(c=>({...c}));
export function guidedVersion(room,variant){
  if(room.id!=='guide')return null;
  if(variant==='wide')return [cue(0,12,4,2,'glass'),cue(20,32,26,2,'dusk')];
  if(variant==='tight')return [cue(0,8,4,1,'weave'),cue(24,32,26,1,'lift')];
  return null;
}
export function shotAt(room,tick){
  return tick<room.events[0].tick?0:tick<room.dialogue.start?1:tick<room.dialogue.end?2:tick<room.events[1].tick?3:4;
}
const edits=(room,draft)=>Array.isArray(draft)&&draft.length===2&&draft.every(c=>
  c&&['start','end','hit','fade'].every(k=>Number.isInteger(c[k])&&c[k]>=0&&c[k]<=room.ticks)&&c.fade<=2&&Object.hasOwn(PALETTES,c.palette));
function gridPos(room,n){return Number.isFinite(n)&&room.beats.includes(n);}
export function renderPlan(room,draft){
  if(!edits(room,draft))return null;
  const tickSeconds=stepSeconds(room),events=[],parts=[];
  for(const [i,c] of draft.entries()){
    const palette=PALETTES[c.palette],base=room.root+palette.root;
    const add=(role,midi,begin,end,volume,wave=palette.wave,pan=0)=>{
      const from=Math.max(c.start,begin),to=Math.min(c.end,end);
      if(to<=from)return;
      events.push({i,role,midi,wave,pan,begin:from,end:to,at:from*tickSeconds,duration:(to-from)*tickSeconds,volume});
    };
    if(c.end<=c.start)continue;
    // Exactly one continuous bed event per cue. Rhythm accents are subordinate to its shared fade.
    add('bed',base-7,c.start,c.end,.103,'sine',i===0?-.23:.23);
    if(palette.low)add('low',room.root-24,c.start,c.end,.102,'triangle',i===0?-.08:.08);
    for(let tick=c.start;tick<c.end;tick+=2){
      const pitch=palette.patterns[((tick-c.start)/2)%palette.patterns.length];
      add('pattern',base+pitch,tick,tick+.81,.085,palette.wave,i===0?.33:-.33);
    }
    if(c.hit>=c.start&&c.hit+.48<=c.end){
      add('hit',base+12,c.hit,c.hit+.48,.146,'sine',0);
      add('hit-overtone',base+24,c.hit,c.hit+.37,.056,'triangle',0);
    }
    parts.push({i,start:c.start,end:c.end,fade:c.fade,palette:c.palette});
  }
  events.sort((a,b)=>a.begin-b.begin);
  return {events,parts,tickSeconds,duration:seconds(room,room.ticks)};
}
export function evaluate(room,draft){
  const plan=renderPlan(room,draft);
  if(!plan)return {pass:false,rules:[]};
  const reqLow=room.id==='guide'?[false,true]:[true,false];
  const distance=room.events.map((e,i)=>draft[i].hit-e.tick);
  const hit=distance.every((d,i)=>{
    const c=draft[i],t=c.hit+.22,fade=c.fade||.03;
    const audible=Math.min((t-c.start)/fade,(c.end-t)/fade,1)>=.35;
    return Math.abs(d)<=.36&&audible&&plan.events.some(e=>e.role==='hit'&&e.i===i);
  });
  const silence=plan.events.every(e=>e.end<=room.dialogue.start||e.begin>=room.dialogue.end);
  const cut=draft[0].end<=draft[1].start&&draft.every(c=>
    gridPos(room,c.start)&&gridPos(room,c.end)&&[1,2].includes(c.fade)&&c.end-c.start>=4+2*c.fade);
  const arrange=reqLow.every((low,i)=>plan.events.some(e=>e.i===i&&e.role==='bed')&&plan.events.some(e=>e.i===i&&e.role==='low')===low);
  const rules=[
    ['spot','画面命中','每个动作都有在该段内实际播放的声音标记；按半拍网格对齐，和原始动作差不得超过 0.36 格。',hit],
    ['silence','对话干声留空','包括持续层、淡化尾端和声音标记在内，对话窗内不能有音乐。',silence],
    ['boundary','合法段落转场','进、出都落在本片的音乐边界，首尾各淡入/淡出至少 1 格；两段不叠，并留足可听主体。',cut],
    ['arrange','交付编制','检查两个段落有无低音层，符合本次影片给出的限制；不为音色美感定分。',arrange]
  ].map(([id,name,detail,pass])=>({id,name,detail,pass}));
  return {pass:rules.every(r=>r.pass),rules,distance};
}
