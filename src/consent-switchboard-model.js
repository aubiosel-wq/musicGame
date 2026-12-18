// Fictional training policy only. No result authorizes a real recording use.
export const ROUTES=Object.freeze({
 public:{short:'公开片段',en:'EXCERPT',text:'仅公开本段书面许可覆盖的短片段。'},
 restricted:{short:'限制回放',en:'LISTEN',text:'仅授权内部小组在指定终端回放，不允许公开。'},
 archive:{short:'仅存档',en:'ARCHIVE',text:'只在封闭档案中保存，不开放常规回放。'},
 hold:{short:'暂缓隔离',en:'HOLD',text:'暂停使用，保留模拟待核查记录；不自动放行。'},
 withdraw:{short:'停止使用',en:'STOP',text:'按本模拟流程停止一切使用，通知虚构档案负责人处理。'}
});
export const FINDINGS=Object.freeze({
 scoped:'全部已确认参与者都许可此段的指定公开摘录',
 limited:'以已确认参与者中最窄的许可为准',
 embargo:'有注明期限的暂停：暂缓，不自动解封',
 overlap:'重叠发声者身份不明，不能从现有记录扩大范围',
 conflict:'适用的同级签署版本相互冲突，须确认',
 missing:'缺少本段适用的本人确认',
 withdrawn:'有本段适用的本人撤回'
});
const part=(id,label,t0,t1,people,log,possible=false)=>({id,label,t0,t1,people,log,possible});
const doc=(id,person,version,date,scope,parts,opt={})=>({id,person,version,date,scope,parts,kind:'self',...opt});
export const CASES=Object.freeze({
 guide:{
  code:'01 / LANTERN COURT', title:'灯庭花园 · 引导卷宗',asOf:'2031-04-12',
  people:{lin:'林察',bo:'柏璃',jo:'周梧',min:'米彤',an:'安杉'},desk:'值班协调员宁禾',
  parts:[
   part('G1','开场哼唱',0,10,['lin'],'仅林察一人，公开摘录请求范围就是 00–10 秒。'),
   part('G2','对坐短句',10,21,['lin','bo'],'林察与柏璃可明确辨认，13–16 秒有重叠。'),
   part('G3','排练存底',21,32,['jo'],'仅周梧演奏，记录指向保存母带。'),
   part('G4','门廊应答',32,43,['min'],'仅米彤发声；一份记录设有未来复核日期。'),
   part('G5','中场插话',43,54,['lin','an'],'林察与安杉同在，安杉在 45–51 秒有可辨发言。'),
   part('G6','尾场回声',54,65,['lin'],'林察明确可辨；58–61 秒另有弱声，无法确认是何人。',true)
  ],
  docs:[
   doc('G-08',null,4,'2031-04-10','public',['G2','G6'],{kind:'coordinator'}),
   doc('G-01','lin',2,'2031-04-04','public',['G1','G2','G5','G6']),
   doc('G-03','jo',1,'2031-04-02','archive',['G3']),
   doc('G-06','an',2,'2031-04-08','withdraw',['G5']),
   doc('G-02','bo',1,'2031-04-05','restricted',['G2']),
   doc('G-04','min',1,'2031-04-06','hold',['G4'],{until:'2031-06-15'}),
   doc('G-05','an',1,'2031-04-02','public',['G5']),
   doc('G-07','lin',1,'2031-04-02','restricted',['G1','G2','G5','G6'])
  ]
 },
 transfer:{
  code:'02 / TIDE STAIR',title:'潮阶仓室 · 独立卷宗',asOf:'2032-09-16',
  people:{yi:'益绮',fei:'费弦',nan:'南澄',ge:'葛蓁',ren:'任沙',xu:'徐瑾',ta:'谭千'},desk:'场地负责人顾沄',
  parts:[
   part('T1','木阶合声',2,13,['yi','fei'],'益绮与费弦都已确认，7–11 秒发生清晰的发声重叠。'),
   part('T2','水边谈唱',13,24,['ge'],'葛蓁明确可辨；16–19 秒隐约夹进第三人声线，来者未明。',true),
   part('T3','小段重录',24,35,['ren'],'只确认任沙。一盒两份同批次签署件，无法证明哪份作废。'),
   part('T4','唱后解说',35,47,['nan','xu'],'南澄演唱、徐瑾解释；38–42 秒为确认过的重叠。'),
   part('T5','独声引句',47,58,['ta'],'谭千独声。可把这 11 秒作为一个确切的备选公开摘录。'),
   part('T6','散场对答',58,70,['yi','ge'],'益绮与葛蓁都清楚可辨，双方记录均适用于此段。')
  ],
  docs:[
   doc('T-07','ren',2,'2032-09-11','archive',['T3']),
   doc('T-12',null,8,'2032-09-15','public',['T1','T2','T3','T4','T5','T6'],{kind:'coordinator'}),
   doc('T-02','fei',1,'2032-09-01','public',['T1']),
   doc('T-10','ta',1,'2032-09-07','public',['T5']),
   doc('T-08','ren',2,'2032-09-11','public',['T3']),
   doc('T-11','ge',3,'2032-09-14','withdraw',['T6']),
   doc('T-09','nan',2,'2032-09-12','hold',['T4'],{until:'2032-09-30'}),
   doc('T-04','fei',3,'2032-09-18','public',['T1']),
   doc('T-03','fei',2,'2032-09-08','restricted',['T1']),
   doc('T-06','xu',1,'2032-09-08','archive',['T4']),
   doc('T-01','yi',1,'2032-09-02','public',['T1','T6']),
   doc('T-05','ge',2,'2032-09-09','public',['T2','T6'])
  ]
 }
});
const unique=xs=>[...new Set(xs)].sort();
export const timestamp=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
export const clipTime=p=>timestamp(p.t0)+'–'+timestamp(p.t1);
export const byPart=(c,id)=>c.parts.find(p=>p.id===id);
export const inDossier=(c,id)=>c.docs.filter(d=>d.parts.includes(id));
export function controllingEvidence(c,p){
 const current=[],missing=[],conflict=[],withdrawn=[],embargo=[];
 for(const who of p.people){
  const active=inDossier(c,p.id).filter(d=>d.person===who&&d.kind==='self'&&d.date<=c.asOf);
  if(!active.length){missing.push(who);continue;}
  const max=Math.max(...active.map(d=>d.version)),v=active.filter(d=>d.version===max);
  current.push(...v);
  const states=unique(v.map(d=>d.scope+(d.until||'')));
  if(states.length!==1){conflict.push(who);continue;}
  if(v[0].scope==='withdraw')withdrawn.push(who);
  if(v[0].scope==='hold')embargo.push(who);
 }
 return{current,missing,conflict,withdrawn,embargo};
}
const normalOrder=['archive','restricted','public'];
export function assessable(c,id){
 const p=byPart(c,id);if(!p)throw new RangeError('unknown fictional part');
 const info=controllingEvidence(c,p),proof=unique(info.current.map(d=>d.id));
 let route='hold',finding;
 if(info.withdrawn.length){route='withdraw';finding='withdrawn';}
 else if(info.conflict.length)finding='conflict';
 else if(p.possible)finding='overlap';
 else if(info.missing.length)finding='missing';
 else if(info.embargo.length)finding='embargo';
 else {
  route=normalOrder[Math.min(...info.current.map(d=>normalOrder.indexOf(d.scope)))];
  finding=route==='public'?'scoped':'limited';
 }
 return{route,finding,proof};
}
export const blank=()=>({route:'',finding:'',proof:[]});
export function freshDesk(c){return Object.fromEntries(c.parts.map(p=>[p.id,blank()]));}
export function evaluateDesk(c,decisions){
 const rows=c.parts.map(p=>{
  const desired=assessable(c,p.id),input=decisions?.[p.id]||blank();
  const a=unique(Array.isArray(input.proof)?input.proof:[]),b=desired.proof;
  const route=input.route===desired.route,finding=input.finding===desired.finding,proof=a.length===b.length&&a.every((x,i)=>x===b[i]);
  return{id:p.id,route,finding,proof,pass:route&&finding&&proof};
 });
 return{rows,correct:rows.filter(r=>r.pass).length,pass:rows.every(r=>r.pass)};
}
