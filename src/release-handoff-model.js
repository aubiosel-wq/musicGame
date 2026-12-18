// All schedules, credits, personnel, and materials here are fictional.
const T=(id,name,ports,need=[],start=0)=>({id,name,ports,need,start});
const lane=(resource,work,cost)=>({resource,work,cost});
export const LANES={desk:'交付台（内勤）',studio:'主棚（工程师）',reserve:'批准的备用棚'};
const common=(cost, held)=>[
 T('ingest','验收轨道与交接清单',{desk:lane('desk',1,cost[0])}),
 T('credits','校对贡献者署名',{desk:lane('desk',1,cost[1])},[],held?1:0),
 T('mix','冻结批准的混音版',{studio:lane('studio',1,cost[2])},['ingest']),
 T('master','生成并核对立体声母带',{studio:lane('studio',1,cost[3]),...(held?{reserve:lane('reserve',1,cost[3]+10)}:{})},['mix']),
 T('stems','输出分组轨并核对汇总',{studio:lane('studio',1,cost[4]),reserve:lane('reserve',1,cost[4]+9)},['mix']),
 ...(held?[T('proof','校读无障碍曲目与版本说明',{desk:lane('desk',1,cost[5])},['master','credits'])]:[]),
 T('pack','封存模拟交付清单',{desk:lane('desk',1,cost[6])},held?['proof','stems']:['credits','master','stems'])
];
export const ROLES={writer:'词曲作者',performer:'演奏者',mix:'混音师',mastering:'母带工程师',editor:'曲目元数据校读'};
export const SLOTS=8;
export const CASES=Object.freeze({
 guide:{code:'01 / WARM GLASS',name:'暖玻璃 · EP 练习交接',deadline:7,budget:96,
  tasks:common([9,8,23,17,12,0,7],false),outage:{lane:'studio',start:3,end:4,target:'stems'},
  version:'WG-R2',versions:['WG-R1','WG-R2','WG-sketch'],contributors:[{id:'n',name:'南岐',role:'writer'},{id:'x',name:'许鸣',role:'performer'},{id:'r',name:'任霄',role:'mix'}]},
 transfer:{code:'02 / NORTHERN AIR',name:'北境气流 · 扩展版交接',deadline:8,budget:112,
  tasks:common([10,9,26,19,14,9,7],true),outage:{lane:'studio',start:2,end:3,target:'master'},
  version:'NA-C4',versions:['NA-C3','NA-C4','NA-demo'],contributors:[{id:'z',name:'周潮',role:'performer'},{id:'f',name:'傅尹',role:'mastering'},{id:'b',name:'白溪',role:'editor'}]}
});
export const timeLabel=i=>!Number.isInteger(i)?'未排':i===8?'第 4 天收工':'第 '+(Math.floor(i/2)+1)+' 天 '+(i%2===0?'上午':'下午');
export const freshPlan=c=>({tasks:Object.fromEntries(c.tasks.map(t=>[t.id,{at:null,lane:Object.keys(t.ports)[0]}])),
 backup:{at:null,lane:Object.keys(c.tasks.find(t=>t.id===c.outage.target).ports)[0]},credits:Object.fromEntries(c.contributors.map(p=>[p.id,''])),
 sources:{master:'',stems:''}});
const task=(c,id)=>c.tasks.find(t=>t.id===id);
const overlap=(a,b)=>a.at<b.to&&b.at<a.to;
function rows(c,p,stress){
 return c.tasks.flatMap(t=>{
  const v=stress&&t.id===c.outage.target?p.backup:p.tasks[t.id],lane=t.ports[v?.lane];
  return Number.isInteger(v?.at)&&lane?[{id:t.id,at:v.at,to:v.at+lane.work,lane:lane.resource,cost:lane.cost,need:[...t.need]}]:[];
 });
}
function evaluate(c,p,stress){
 const table=rows(c,p,stress),problems=[],get=id=>table.find(r=>r.id===id);
 for(const t of c.tasks){
  const a=get(t.id);
  if(!a){problems.push({code:'missing',ids:[t.id]});continue;}
  if(a.at<t.start||a.at<0||a.to>SLOTS)problems.push({code:'staffed-window',ids:[t.id]});
  for(const id of t.need){
   const previous=get(id);
   if(!previous||previous.to>a.at)problems.push({code:'dependency',ids:[t.id,id]});
  }
 }
 for(let i=0;i<table.length;i++)for(let j=i+1;j<table.length;j++){
  const a=table[i],b=table[j];if(a.lane===b.lane&&overlap(a,b))problems.push({code:'overlap',ids:[a.id,b.id]});
 }
 if(stress)for(const a of table)if(a.lane===c.outage.lane&&overlap(a,{at:c.outage.start,to:c.outage.end}))problems.push({code:'outage',ids:[a.id]});
 const ready=get('pack')?.to??null,spend=table.reduce((n,r)=>n+r.cost,0);
 if(ready!==null&&ready>c.deadline)problems.push({code:'deadline',ids:['pack']});
 if(spend>c.budget)problems.push({code:'budget',ids:[]});
 return{stress,table,problems,ready,spend,margin:ready===null?null:c.deadline-ready,pass:!problems.length};
}
export function auditHandoff(c,p){
 const base=evaluate(c,p,false),stress=evaluate(c,p,true),credit=c.contributors.map(x=>p.credits[x.id]===x.role);
 const source={master:p.sources.master===c.version,stems:p.sources.stems===c.version};
 const pass=base.pass&&stress.pass&&credit.every(Boolean)&&source.master&&source.stems;
 return{base,stress,credit,source,pass};
}
export function exportPractice(c,p){
 const r=auditHandoff(c,p);if(!r.pass)return null;
 return{schema:'overtone.practice.release-handoff.1',simulation:true,releaseAuthorized:false,commission:c.name,
  timebase:{unit:'fictional-half-day',phaseOrigin:0,calendarAnchor:null,intervals:'start-inclusive/end-exclusive'},budgetUnit:'fictional-credit',
  roles:c.contributors.map(x=>({printedName:x.name,role:ROLES[p.credits[x.id]]})),
  delivery:[{kind:'stereo-master',ref:p.sources.master+'.master (mock reference)'},{kind:'stems',ref:p.sources.stems+'.stems (mock reference)'}],
  baseline:r.base.table,contingency:{outage:{...c.outage},rescheduled:c.outage.target,plan:r.stress.table},
  checks:{baselineCredits:r.base.spend,contingencyCredits:r.stress.spend,baselineMargin:r.base.margin,contingencyMargin:r.stress.margin,budget:c.budget,cutoff:c.deadline},
  note:'Local simulated handoff only. No real asset, payment, work order, authority, contract, copyright decision, or release.'};
}
export const taskName=(c,id)=>task(c,id)?.name||id;
export const issueNames={missing:'未排任务',dependency:'前置未完成',overlap:'同组排班冲突','staffed-window':'不在获批工作窗',outage:'故障窗内安排了该棚',deadline:'超出交付时限',budget:'超过模拟预算'};
