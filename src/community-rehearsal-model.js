const freeze=Object.freeze;
const decision=(id,label)=>freeze({id,label});
const pulse=(tick,role,group=null)=>freeze({tick,role,group});
const caseOf=(v)=>freeze({...v,choices:freeze(v.choices),guide:freeze(v.guide)});
export const CASES=freeze({
 library:caseOf({
  id:'library',label:'图书馆共奏',meter:4,bpm:104,bars:3,barrier:'一位合作者看不到远处口令；活动可以共奏，但本人拒绝录制。',
  goal:'同一拍号同一小节进入，且在指定休止段保持静默。',access:'entry-board',voice:'co-leads',consent:'no-record',targetGroup:'together',
  choices:[decision('speak-louder','加大远处口令音量'),decision('entry-board','在参与者身边放入拍指示'),decision('remove-entry','取消共同入拍要求')],
  guide:[pulse(1,'count'),pulse(5,'entry','together'),pulse(8,'cut'),pulse(11,'entry','together')],
 }),
 atrium:caseOf({
  id:'atrium',label:'连廊轮奏',meter:3,bpm:132,bars:4,barrier:'合作者希望避免扬声器的重复倒数；公开直播意向尚未收到回复。',
  goal:'保持三拍轮换，给第二组留下可独立辨认的接棒位置。',access:'cue-lamp',voice:'participants',consent:'hold',targetGroup:'second',
  choices:[decision('skip-loop','去掉轮换间的接棒'),decision('cue-lamp','用近距离灯牌指示同一拍点'),decision('more-count','增加远处扩音倒数')],
  guide:[pulse(1,'count'),pulse(3,'entry','first'),pulse(6,'cut'),pulse(7,'entry','second'),pulse(10,'entry','second')],
 }),
});
export const ROLES=freeze([decision('staff','场地方单方决定'),decision('co-leads','合作者与共带领者确认'),decision('participants','两组参与者共同确认')]);
export const CONSENTS=freeze([decision('publish','默认允许公开'),decision('no-record','线下练习、不录制'),decision('hold','公开计划待明确答复，仍可本地模拟')]);
export const EVENT_LABEL=freeze({count:'预备',entry:'入拍',cut:'收住'});
const GROUP_LABEL=freeze({together:'共同入拍',first:'第一组入拍',second:'第二组接棒'});
export const cueName=event=>GROUP_LABEL[event.group]??EVENT_LABEL[event.role];
export const PADS=freeze(['choice','voice','consent']);

export function evaluate(c,plan,mark){
 const timing=Number.isInteger(mark)&&c.guide.some(x=>x.role==='entry'&&x.group===c.targetGroup&&x.tick===mark);
 const goal=plan.cue===c.access&&timing;
 return freeze({bridge:goal,timing,authority:plan.authority===c.voice,hold:plan.consent===c.consent,
  accepted:goal&&plan.authority===c.voice&&plan.consent===c.consent});
}

export function schedulePlan(c,kind='audible'){
 if(!['audible','visual'].includes(kind))throw new TypeError('invalid cue channel');
 const step=60/c.bpm;
 return freeze({duration:c.meter*c.bars*step, events:freeze(c.guide.map(({tick,role,group})=>freeze({
  tick,role,group,at:tick*step,
  frequency:role==='entry'?(group==='second'?880:660):role==='cut'?330:440,
  gate:role==='entry'?.12:.075, gain:kind==='audible'?.085:0,
 })))});
}
