const freeze=o=>Object.freeze(o);
const rows=(...arr)=>freeze(arr.map(([id,name,A,B])=>freeze({id,name,A:freeze(A),B:freeze(B)})));
const measure=(assigned,observed,hits)=>({assigned,observed,hits,missing:assigned-observed,rate:hits/observed,low:hits/assigned,high:(hits+assigned-observed)/assigned});
const fixedSet=literal=>freeze(literal);

export const CASES=freeze({
  guide: freeze({
    id:'guide', title:'节拍提示试验', dispatch:'模拟 A / B · 节拍提示',
    task:'在这一批虚构试次里，细分提示组（A）与无细分提示组（B）谁更常找对下一处强拍？编辑比较方式，交一份能复核的简报。',
    provenance:'两组由到场时段分配；受过节奏训练的试次在 B 组更多。没有真实参与者。表中是创建者手填的确定性计数：共 80 次模拟试次，全部有结果，不含日志、身份或采集记录。',
    metric:'在给定旋律上标记指定强拍，命中计 1 次；每行含总分配数、已记录数和命中数。',
    labels:fixedSet(['A · 细分提示','B · 无细分提示']),
    rows:rows(['early','初学',[30,30,12],[10,10,3]],['trained','有训练',[10,10,9],[30,30,24]]),
    views:fixedSet(['aggregate','strata','weighted']),
    coach:'先看全体，再分别看两层。最后把两组改用同一套层权重；总表和分层表并不矛盾，它们回答的是不同问题。',
    stimulus:'同一条原创单音旋律。A 加入很轻的八分细分提示；B 只保留四分点击。此例不是数据来源，不用听也能分析。',
    tempo:104
  }),
  transfer: freeze({
    id:'transfer', title:'终止预听试验', dispatch:'模拟 A / B · 终止辨听',
    task:'另一项虚构试听有漏记。预听组（A）在已记录试次中的比率能不能代表所有已分配试次？提交能复核的结论。',
    provenance:'由游戏作者另行手填 120 次模拟分配；设定中先随机分配 A / B，再发生漏记。此表不含任何真实听众、联系方式或日志；漏记结果未知。',
    metric:'判断旋律在最后一音是否落到主音，答对计 1 次；未记录不等于答错，也不算答对。',
    labels:fixedSet(['A · 先听终止','B · 无预听']),
    rows:rows(['mono','单声道',[24,20,14],[24,18,9]],['stereo','双声道',[36,15,12],[36,30,24]]),
    views:fixedSet(['aggregate','strata','missing','bounds']),
    coach:'工作台不预选证据。交接前请看清报表的分母，并保留对漏记结果的判断范围。',
    stimulus:'原创短调性片段，两组要听辨的目标完全相同。A 先听两音终止作为参照；B 在同一时间段保持安静。示例不产生试次，也不是结论证据。',
    tempo:88
  })
});

export const VIEWS=freeze({
  aggregate:freeze({title:'总体已记录',short:'已记录',unit:'命中 / 已记录'}),
  strata:freeze({title:'按层拆开',short:'分层',unit:'各层命中 / 已记录'}),
  weighted:freeze({title:'同权重比较',short:'同权重',unit:'用共同人群构成重新求比率'}),
  missing:freeze({title:'已分配与漏记',short:'漏记',unit:'漏记 / 已分配'}),
  bounds:freeze({title:'全部分配边界',short:'边界',unit:'最低与最高可能命中 / 已分配'})
});

export function summarize(room){
  const layers=room.rows.map(({id,name,A,B})=>({id,name,A:measure(...A),B:measure(...B)}));
  const total={};
  for(const arm of ['A','B']) {
    const counts=['assigned','observed','hits'].map(key=>layers.reduce((a,row)=>a+row[arm][key],0));
    total[arm]=measure(...counts);
  }
  return {layers,total};
}

export function compare(room,view,weight=.5) {
  const {layers,total}=summarize(room);
  if(!room.views.includes(view))return null;
  const pair=(A,B)=>[{id:'A',label:room.labels[0],value:A},{id:'B',label:room.labels[1],value:B}];
  if(view==='aggregate'){
    return {values:pair(total.A.rate,total.B.rate),note:'只对有记录的试次计算。差值的方向固定为 A − B。',diff:total.A.rate-total.B.rate};
  }
  if(view==='strata'){
    return {values:layers.flatMap(({name,A,B})=>pair(A.rate,B.rate).map(e=>({...e,label:name+' · '+e.id}))),note:'分母分别是各组在这一层实际已记录的试次数。'};
  }
  if(view==='weighted'){
    if(![.25,.5,.75].includes(weight))return null;
    const ratio=id=>weight*layers[0][id].rate+(1-weight)*layers[1][id].rate;
    const A=ratio('A'),B=ratio('B');
    return {values:pair(A,B),note:'两组都以「初学 '+weight*100+'%、有训练 '+(1-weight)*100+'%」重算。这不是原样本总体，也不是因果估计。',diff:A-B};
  }
  if(view==='missing'){
    return {values:pair(total.A.missing/total.A.assigned,total.B.missing/total.B.assigned),note:'漏记是未知，不是错误。点击原始计数表可复核分母。'};
  }
  return {values:[
    ...pair(total.A.low,total.B.low).map(e=>({...e,label:e.id+' · 最低'})),
    ...pair(total.A.high,total.B.high).map(e=>({...e,label:e.id+' · 最高'}))
  ], note:'在所有未知结果各为 0 或 1 的设定下，A−B 的下界取 A 最低减 B 最高，上界取 A 最高减 B 最低。不是统计置信区间。',
  low:total.A.low-total.B.high,high:total.A.high-total.B.low};
}

export const percentage=value=>Math.round(value*1000)/10;
const matches=(value,truth)=>typeof value==='string'&&/^-?(?:\d+(?:\.\d)?|\.\d)$/.test(value.trim())&&Math.abs(Number(value)-percentage(truth))<1e-6;
export const OPTIONS=freeze({
  guide:fixedSet([
    ['raw','只按总体已记录表给出固定排名，不说明构成'],
    ['mix','说明总体与层内比较的适用范围；不归因于细分提示'],
    ['effect','按层比较以后，即可将差异归因于细分提示'],
    ['discard','只要总体和分层方向不同，就丢弃总体表']
  ]),
  transfer:fixedSet([
    ['recorded','把已记录试次的排名推广到所有已分配试次'],
    ['zero','将漏记当作答错，再给出效果结论'],
    ['uncertain','描述已记录结果；全部分配的方向未定，不推断效果'],
    ['effect','设定中随机分配，所以漏记不影响效果结论']
  ])
});

export function evaluate(room,draft) {
  const captures=draft?.captures||{};
  const includes=(k)=>captures[k]===true;
  const raw=compare(room,'aggregate');
  const criteria={aggregate:{pass:includes('aggregate')&&matches(draft?.aggregate,raw.diff),message:'附总体已记录证据，并填写带符号的 A−B（百分点，1 位小数）。'}};
  if(room.id==='guide'){
    const weighted=compare(room,'weighted',captures.weighted);
    criteria.location={pass:includes('strata')&&weighted!==null,message:'固定分层证据，再附一份明确共同权重的比较卡。'};
    criteria.quantity={pass:weighted!==null&&matches(draft?.other,weighted.diff),message:'按已附共同权重填写 A−B，不能把原总体的差值搬过来。'};
    criteria.limit={pass:draft?.claim==='mix',message:'总体可描述这批试次，层内或共同构成可回答另一问题；差值不能归因给提示。'};
  }else{
    const {total}=summarize(room),bounds=compare(room,'bounds');
    const counts=['aAssigned','bAssigned','aMissing','bMissing'].every((k,i)=>/^\d+$/.test(String(draft?.[k]??''))&&Number(draft?.[k])===[total.A.assigned,total.B.assigned,total.A.missing,total.B.missing][i]);
    criteria.location={pass:includes('missing')&&includes('bounds')&&counts,message:'附分配与漏记表、边界景；核对 A / B 的已分配与漏记数。'};
    criteria.quantity={pass:matches(draft?.lower,bounds.low)&&matches(draft?.upper,bounds.high),message:'填写全部分配中 A−B 的最低及最高百分点。未知都设为错只能得到一个情景，不是它的全范围。'};
    criteria.limit={pass:draft?.claim==='uncertain',message:'保留已记录结果的描述，让所有分配的排名保持未定；随机设定不是漏记结果的替代品。'};
  }
  return {criteria,pass:Object.values(criteria).every(item=>item.pass)};
}

export function stimulusPlan(room,arm) {
  if(!['A','B'].includes(arm))return null;
  const beat=60/room.tempo,guide=room.id==='guide';
  const melody=guide?[62,65,67,69,67,65,62,60]:[67,65,63,66,67,70,69,67];
  const phrase=melody.map((midi,i)=>({part:'target',at:(i*.5+(guide?0:2))*beat,duration:.38*beat,midi}));
  const reference=guide
    ? Array.from({length:arm==='A'?8:4},(_,i)=>({part:'timing',at:i*beat/(arm==='A'?2:1),duration:.05,midi:i%(arm==='A'?2:1)===0?84:79}))
    : arm==='A'?[{part:'reference',at:0,duration:.65*beat,midi:66},{part:'reference',at:beat,duration:.65*beat,midi:67}]:[];
  return {events:[...phrase,...reference].sort((a,b)=>a.at-b.at),duration:(guide?4:6)*beat};
}
