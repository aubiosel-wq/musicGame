const F=Object.freeze;
export const SOUND_SPEED=343;
export const WALLS=F(['west','east','near','far']);
export const WALL_INFO=F({west:'左墙',east:'右墙',near:'后墙',far:'前墙'});
export const TREATMENTS=F({
 hard:F({name:'硬面',reflection:.82,cost:0}),
 panel:F({name:'轻处理',reflection:.45,cost:1}),
 felt:F({name:'重处理',reflection:.19,cost:2})
});
const P=(x,z)=>F({x,z});
const seats=(a)=>F(a.map(([x,z])=>P(x,z)));
export const LABS=F({
 guide:F({id:'guide',title:'松影监听台',tag:'STUDIO A / 松木色',width:6,depth:6.2,source:P(1.2,2),seats:seats([[2.7,2],[1.2,3.5],[2.1,3.2],[3.3,2]]),
   original:0,earlyMs:8,earlyLimit:.18,wetLimit:.285,wetFloor:.10,budget:3,natural:'石色侧墙较近，先看哪一条反射最早；再决定是否沿等距线移座和给哪些墙加处理。'}),
 transfer:F({id:'transfer',title:'海港监听台',tag:'STUDIO B / 石青色',width:7.8,depth:4.6,source:P(5.9,3.5),seats:seats([[4.4,3.5],[5.9,2],[5,2.3],[4,3.5]]),
   original:0,earlyMs:7,earlyLimit:.20,wetLimit:.34,wetFloor:.12,budget:3,natural:'新的短墙位置和声源坐标改变了路径。不要照搬上间房的墙面方案；以本房基准直达时间为准。'})
});
export const startDraft=lab=>({seat:lab.original,wall:Object.fromEntries(WALLS.map(side=>[side,'hard']))});
const lengths=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const ratioDb=(ratio)=>20*Math.log10(ratio);
const mirrored=(p,side,lab)=>side==='west'?P(-p.x,p.z):side==='east'?P(2*lab.width-p.x,p.z):side==='near'?P(p.x,-p.z):P(p.x,2*lab.depth-p.z);
function wallPoint(a,b,side,lab){
 const axis=side==='west'||side==='east'?'x':'z',edge=side==='east'?lab.width:side==='far'?lab.depth:0;
 const t=(edge-a[axis])/(b[axis]-a[axis]);
 return P(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t);
}
const valid=(lab,d)=>d&&Number.isInteger(d.seat)&&d.seat>=0&&d.seat<lab.seats.length&&d.wall&&WALLS.every(w=>Object.hasOwn(TREATMENTS,d.wall[w]));
export function calculate(lab,draft){
  if(!valid(lab,draft))return null;
  const origin=lab.source,seat=lab.seats[draft.seat],range=lengths(origin,seat),arrival=range/SOUND_SPEED,dry=.23/range;
  const direct={id:'direct',range,arrival,gain:dry,relative:1,delay:0,origin,seat};
  const echoes=WALLS.map(id=>{
    const image=mirrored(origin,id,lab),touch=wallPoint(seat,image,id,lab),rangeImage=lengths(image,seat);
    const config=TREATMENTS[draft.wall[id]],when=rangeImage/SOUND_SPEED;
    return {id,range:rangeImage,arrival:when,delay:when-arrival,touch,origin,seat,relative:config.reflection*range/rangeImage,gain:.23*config.reflection/rangeImage};
  }).sort((a,b)=>a.arrival-b.arrival||WALLS.indexOf(a.id)-WALLS.indexOf(b.id));
  const early=echoes.filter(e=>e.delay<=lab.earlyMs/1000+1e-12),maxEarly=Math.max(0,...early.map(e=>e.relative));
  const wet=Math.hypot(...echoes.map(e=>e.relative));
  // Coherent single-frequency sum can differ from the isolated-path energy ratio.
  // This uses an in-phase dry reference at the listener, no microphone response.
  const response=[300,500,800].map(hz=>{
    const [real,imag]=echoes.reduce(([r,i],e)=>{
      const phase=-2*Math.PI*hz*e.delay;return [r+e.relative*Math.cos(phase),i+e.relative*Math.sin(phase)];
    },[1,0]);
    return {hz,db:ratioDb(Math.hypot(real,imag))};
  });
  const budget=WALLS.reduce((sum,w)=>sum+TREATMENTS[draft.wall[w]].cost,0);
  return {direct,echoes,maxEarly,wet,budget,response};
}
export function grade(lab,draft){
  const stats=calculate(lab,draft);
  if(!stats)return {pass:false,rules:[]};
  const baseline=calculate(lab,startDraft(lab)),t=stats.direct.arrival-baseline.direct.arrival;
  const rules=[
    ['direct','保留基准直达','直达首到与基准差不超过 0.08 毫秒；墙面处理不改变直达声路径。',Math.abs(t)<=.00008],
    ['early','控制早到路径','相对直达的最强早到反射不得超过工单的上限。',stats.maxEarly<=lab.earlyLimit],
    ['wet','直达与反射平衡','保留适量反射，按四条孤立路径的能量和检查，不把相长相消当成能量减少。',stats.wet>=lab.wetFloor&&stats.wet<=lab.wetLimit],
    ['budget','处理预算','轻处理花 1 点、重处理花 2 点；不无限加材料。',stats.budget<=lab.budget]
  ].map(([id,title,detail,pass])=>({id,title,detail,pass}));
  return {pass:rules.every(r=>r.pass),rules,stats};
}
export function listenPlan(lab,draft,mode='mix',slow=false){
  const stats=calculate(lab,draft);
  if(!stats||!['direct','wet','mix'].includes(mode))return null;
  const scale=slow?8:1,paths=[...(mode==='wet'?[]:[stats.direct]),...(mode==='direct'?[]:stats.echoes)];
  const times=[0,.45,.90];
  return {scale,mode,events:times.flatMap((on,repetition)=>paths.map(p=>({id:p.id,at:on+scale*p.arrival,gain:p.gain,
    pan:p.id==='west'?-.44:p.id==='east'?.44:p.id==='near'?-.16:p.id==='far'?.16:0,repetition}))),
    duration:times.at(-1)+Math.max(...paths.map(p=>p.arrival))*scale+.14+(.02*scale)};
}
