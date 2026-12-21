const freeze=Object.freeze;
export const STATES=freeze({calm:'平静',tension:'紧张'});
export const LAYERS=freeze([
  freeze({id:'pulse',title:'脉冲',color:'#f3cd91'}),
  freeze({id:'bass',title:'低音',color:'#b2e0cb'}),
  freeze({id:'bells',title:'钟音',color:'#a8d8fb'}),
  freeze({id:'edge',title:'纹理',color:'#e5afd4'}),
]);
export const ZONES=freeze([
  freeze({id:'outlook',title:'观景台',state:'calm',color:'#a8dad1',x:-5.25,z:7}),
  freeze({id:'bridge',title:'险桥',state:'tension',color:'#f2bd99',x:0,z:10.8}),
  freeze({id:'shelter',title:'避风室',state:'calm',color:'#bfc7f1',x:5.25,z:7}),
]);
export const BRIEFS=freeze({
  guided:freeze({name:'山道折返',tempo:108,initial:'calm',seq:freeze(['tension','calm','tension']),fade:freeze([.5,1]),
    section:freeze({calm:'A',tension:'B'}), chord:freeze({A:freeze([50,53]), B:freeze([46,45])}),
    body:'任务：从平静观景台起步，依次进入紧张、平静、紧张。保留共同脉冲，平静区听钟音、紧张区听纹理；平静用 A，紧张用 B。交接是半拍至一拍。'}),
  transfer:freeze({name:'夜行逆序',tempo:116,initial:'tension',seq:freeze(['calm','tension','calm']),fade:freeze([1,2]),
    section:freeze({calm:'B',tension:'A'}), chord:freeze({A:freeze([45,48]), B:freeze([53,55])}),
    body:'任务：从险桥出发，依次进入平静、紧张、平静。新的任务单把 A 分配给紧张、B 分配给平静；交接留一至两拍。仍需让两类织体可分辨。'}),
});
export const COMMITMENT_CASES=freeze({
  cancel:freeze({id:'commitment-cancel-v1',challenge:'cancel',name:'交接复核 · 撤销未提交请求',tempo:100,initial:'calm',
    fade:freeze([.5,1]),section:freeze({calm:'A',tension:'B'}),chord:freeze({A:freeze([50,53]),B:freeze([46,45])}),
    body:'平静 A 用钟音，紧张 B 用纹理，共用脉冲；交接留半拍至一拍。先从观景台请求险桥，在提交前改回观景台。要等到原定小节响起，再核对险桥没有接入。'}),
  lock:freeze({id:'commitment-lock-v1',challenge:'lock',name:'交接复核 · 已提交不能改写',tempo:96,initial:'tension',
    fade:freeze([.5,1]),section:freeze({calm:'A',tension:'B'}),chord:freeze({A:freeze([50,53]),B:freeze([46,45])}),
    body:'仍用平静 A 的钟音和紧张 B 的纹理，共用脉冲，交接留半拍至一拍。自险桥请求观景台，再在提交前改选避风室。一旦避风室已提交、尚未响起，立即请求回险桥；核对先后两个转场。'}),
});
export const COMMITMENT_LOOKAHEAD=.90;
const ORIGIN_OBSERVATION=.12;
export const MODE_LABELS=freeze({full:'完整任务',vertical:'只比较叠层',horizontal:'只比较换段'});
export const beat=({tempo})=>60/tempo;
export const hz=(midi)=>440*2**((midi-69)/12);
export const emptyPolicy=()=>({
  calm:{section:'A',layers:{pulse:true,bass:true,bells:false,edge:false}},
  tension:{section:'A',layers:{pulse:true,bass:true,bells:false,edge:false}},
  fade:0,
});
export const demoPolicy=()=>({
  calm:{section:'A',layers:{pulse:true,bass:true,bells:true,edge:false}},
  tension:{section:'B',layers:{pulse:true,bass:true,bells:false,edge:true}},
  fade:1,
});
export const snapshotPolicy=({calm,tension,fade})=>({
  calm:{section:calm.section,layers:{...calm.layers}},tension:{section:tension.section,layers:{...tension.layers}},fade,
});

// Earliest future global bar; nextUnscheduled already accounts for Web Audio lookahead.
export function quantizedBar(anchor, now, barLength, nextUnscheduled=0){
  return Math.max(0,nextUnscheduled,Math.floor((now-anchor)/barLength+1e-9)+1);
}
export const barTime=(anchor,index,barLength)=>anchor+index*barLength;
const requestMark=(row)=>row?freeze({...row}):null;
const sameRequest=(a,b)=>Boolean(a&&b&&a.bar===b.bar&&a.zone===b.zone&&a.state===b.state&&a.at===b.at);
const actionsOf=(trace)=>(trace?.requests??[]).filter(({kind})=>kind==='queued'||kind==='cancelled');
const validChallenge=(brief)=>brief===COMMITMENT_CASES.cancel||brief===COMMITMENT_CASES.lock;

// Pure disposition. A committed bar is the immutable result of a previous tick,
// never an argument to replace: only the next unscheduled request can change.
export function planCommitmentRequest({place,now,anchor,barLength,next,currentState,pending,committed,limit}){
  const fields={zone:place.id,state:place.state,at:now,
    committed:requestMark(committed),superseded:requestMark(pending)};
  if(place.state===currentState){
    const action=freeze({...fields,kind:pending?'cancelled':'same',bar:pending?.bar??null,replacing:false});
    return {action,pending:null};
  }
  const bar=quantizedBar(anchor,now+.018,barLength,Math.max(1,next));
  if(bar>=limit)return {action:freeze({...fields,kind:'complete',bar:null,replacing:false,superseded:null}),pending};
  const requested=requestMark({bar,zone:place.id,state:place.state,at:barTime(anchor,bar,barLength)});
  return {action:freeze({...fields,kind:'queued',bar,replacing:Boolean(pending)}),pending:requested};
}

// Readiness means elapsed material exists, not that any challenge rule passed.
// Using AudioContext time mirrors when a scheduled bar has started rather than
// assuming the browser displayed every frame or anyone heard the sound.
export function commitmentReady(trace){
  if(!validChallenge(trace?.brief)||trace.mode!=='full'||!Number.isFinite(trace.through)||!Number.isFinite(trace.anchor))return false;
  const actions=actionsOf(trace);
  if(actions.length<(trace.brief.challenge==='cancel'?2:3)||!actions.every(({bar})=>Number.isInteger(bar)&&bar>0))return false;
  const target=Math.max(...actions.map(({bar})=>bar));
  const observed=trace.bars?.find(({bar})=>bar===target);
  return Boolean(observed&&trace.through>=observed.at+ORIGIN_OBSERVATION);
}

export function evaluateCommitment(trace){
  const {brief,policy,log,bars,anchor,mode}=trace;
  if(!validChallenge(brief))return {passed:false,checks:[{id:'challenge',pass:false,label:'此回执不属于交接复核工单。'}]};
  const checks=evaluateTravel(brief,policy,log,anchor,mode).checks.filter(({id})=>['vertical','horizontal','fade','mode'].includes(id));
  const add=(id,pass,label,detail='')=>checks.push({id,pass:Boolean(pass),label,detail});
  const actions=actionsOf(trace),[first,second,third]=actions;
  const from=(place)=>ZONES.find((zone)=>zone.id===place);
  const is=(action,kind,place)=>Boolean(action&&action.kind===kind&&action.zone===place&&action.state===from(place).state);
  const barStart=(bar)=>barTime(anchor,bar,4*beat(brief));
  const planned=(action)=>action?{bar:action.bar,zone:action.zone,state:action.state,at:barStart(action.bar)}:null;
  const validMoment=(at)=>Number.isFinite(at)&&Number.isFinite(trace.through)&&at<=trace.through;
  const before=(a,b)=>Boolean(a&&b&&validMoment(a.at)&&validMoment(b.at)&&a.at<=b.at);
  const target=(index)=>bars?.find(({bar})=>bar===index);
  const did=(row,action)=>Boolean(row&&action&&row.bar===action.bar&&row.zone===action.zone&&row.state===action.state&&
    row.section===brief.section[action.state]&&row.at===barStart(action.bar));
  const elapsed=(bar)=>Boolean(Number.isInteger(bar)&&bar>0&&target(bar)&&
    target(bar).at===barStart(bar)&&trace.through>=barStart(bar)+ORIGIN_OBSERVATION);
  if(brief.challenge==='cancel'){
    add('uncommitted',actions.length===2&&is(first,'queued','bridge')&&!first.committed&&!first.replacing&&
      is(second,'cancelled','outlook')&&before(first,second)&&!second.committed&&second.bar===first.bar&&
      second.at<barStart(first.bar)&&sameRequest(second.superseded,planned(first)),
      '险桥请求在提交前被撤回','未提交的请求可以清除；已经排进 Web Audio 的小节不能撤回。');
    add('witness',elapsed(first?.bar)&&log.length===0&&target(first?.bar)?.zone==='outlook'&&
      target(first?.bar)?.state==='calm'&&target(first?.bar)?.section===brief.section.calm,
      '到达原定小节，平静段仍在原位','需要播放到原定边界后；请求消失本身不是播放证据。');
  }else{
    add('replacement',actions.length===3&&is(first,'queued','outlook')&&!first.committed&&!first.replacing&&
      is(second,'queued','shelter')&&second.replacing&&!second.committed&&before(first,second)&&
      second.bar===first.bar&&second.at<barStart(first.bar)&&sameRequest(second.superseded,planned(first)),
      '未提交的观景台被同一小节的避风室请求替换');
    add('locked',is(second,'queued','shelter')&&is(third,'queued','bridge')&&before(second,third)&&
      sameRequest(third.committed,planned(second))&&third.at<barStart(second.bar)&&
      Number.isFinite(third.committed?.scheduledAt)&&third.committed.scheduledAt<=third.at&&
      third.bar===second.bar+1&&!third.replacing,
      '避风室已经提交，险桥只能排到下一小节','以已排程、尚未响起的交接为依据；不能用已经到站的请求冒充。');
    add('witness',elapsed(third?.bar)&&log.length===2&&did(log[0],second)&&did(log[1],third)&&
      target(second?.bar)?.zone==='shelter'&&target(third?.bar)?.zone==='bridge',
      '已播放的小节确为先避风室、后险桥，且没有播放观景台');
  }
  return {passed:checks.every(({pass})=>pass),checks};
}
export function profile(policy,state,mode,initial){
  if(mode==='vertical')return {section:policy[initial].section,layers:{...policy[state].layers}};
  if(mode==='horizontal')return {section:policy[state].section,layers:{...policy[initial].layers}};
  return {section:policy[state].section,layers:{...policy[state].layers}};
}
export function barPlan(brief,section,sectionBar) {
  const root=brief.chord[section][sectionBar%brief.chord[section].length];
  const upper=section===brief.section.tension&&sectionBar%2===1?[0,3,6,10]:[0,3,7,12];
  return {
    pulse:[0,1,2,3].map((at,i)=>({at,note:i===0?40:43,dur:.115})),
    bass:[{at:0,note:root-12,dur:1.72},{at:2,note:root-5,dur:1.72}],
    bells:[.5,1.5,2.5,3.5].map((at,i)=>({at,note:root+12+upper[i],dur:.43})),
    edge:[0,.75,1.5,2,2.75,3.5].map((at,i)=>({at,note:root+7+upper[(i*3)%4],dur:.29})),
  };
}
export function evaluateTravel(brief,policy,log,anchor,mode='full'){
  const checks=[];
  const add=(id,pass,label,detail='')=>checks.push({id,pass,label,detail});
  const {calm,tension}=policy;
  add('vertical',Boolean(calm.layers.pulse&&tension.layers.pulse&&calm.layers.bells&&!calm.layers.edge&&tension.layers.edge),
    '共同脉冲保持，平静有钟音、没有紧张纹理，紧张有纹理',
    '低音可自行安排；紧张区的钟音可保留。');
  add('horizontal',calm.section===brief.section.calm&&tension.section===brief.section.tension,
    '两个状态使用任务单指定的不同段落',
    '预期平静 '+brief.section.calm+'；紧张 '+brief.section.tension+'。');
  add('fade',Number.isFinite(policy.fade)&&policy.fade>=brief.fade[0]&&policy.fade<=brief.fade[1],
    '过渡交接在任务拍数范围内','目标 '+brief.fade[0]+'–'+brief.fade[1]+' 拍。');
  const order=log.map((e)=>e.state);
  add('sequence',Array.isArray(brief.seq)&&order.length===brief.seq.length&&order.every((state,i)=>state===brief.seq[i]),
    '已提交的地点状态按任务顺序发生',
    '听到的顺序：'+(order.map((state)=>STATES[state]).join(' → ')||'尚无过渡')+'。');
  const eachAtBar=log.length>0&&log.every(({bar,at},i)=>
    Number.isInteger(bar)&&bar>=1&&(i===0||bar>log[i-1].bar)&&Math.abs(at-barTime(anchor,bar,4*beat(brief)))<=1e-6);
  add('clock',eachAtBar,'确实在共用时钟的小节边界交接');
  add('mode',mode==='full','评分来自完整任务，不是对照试听');
  return {passed:checks.every(({pass})=>pass),checks};
}
