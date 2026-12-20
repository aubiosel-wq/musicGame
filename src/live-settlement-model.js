// Fictional live-event exercise, not a settlement rule for any real show.
// Berklee curricular context for ticketing/event settlements only:
// https://college.berklee.edu/concerts-and-touring
// https://college.berklee.edu/academics/undergraduate/majors/bachelor-music-music-businessmanagement
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const stations = freeze([
  {id:'foyer',label:'场馆前厅',next:['ticket','door','claims','close']},
  {id:'ticket',label:'票务清算台',next:['foyer']},
  {id:'door',label:'入场核验台',next:['foyer']},
  {id:'claims',label:'费用证据台',next:['foyer']},
  {id:'close',label:'演出结算台',next:['foyer']},
]);
const lanes = freeze([
  {id:'face',label:'票面收入',station:'ticket'},
  {id:'refund',label:'票面退款',station:'ticket'},
  {id:'fees',label:'独立平台费用',station:'ticket'},
  {id:'comp',label:'赠票签发',station:'door'},
  {id:'admissions',label:'实到扫描',station:'door'},
  {id:'eligible',label:'可扣费用',station:'claims'},
  {id:'hold',label:'待证夹层',station:'claims'},
  {id:'excluded',label:'非本场，不纳入',station:'claims'},
]);
const branchOptions = freeze([
  {id:'guarantee',label:'保底分支'}, {id:'split',label:'分成分支'},
]);
const policy = freeze({
  permittedExpenseTypes:['stage','crew'],
  necessaryApprovals:['producer','artist'],
  platformFee:'extra-buyer-fee-retained-by-platform',
  ties:'guarantee',
  branchFormula:'max-guarantee-or-floored-positive-net-share',
});
const source = {
  guide:{show:'WILLOW-01',title:'导练 · 柳厅晚场',face:[2500,3000],refundQty:5,fees:14000,
    comp:8,scans:[34,18,6],stage:35000,crew:12500,other:9100,guarantee:60000,bps:6500},
  transfer:{show:'CEDAR-02',title:'迁移 · 雪松厅午场',face:[2200,3200],refundQty:10,fees:12600,
    comp:10,scans:[21,16,7],stage:42000,crew:8000,other:11300,guarantee:65000,bps:7000},
};
function makeStudy(id,v) {
  const ticket=(id,label,description,more)=>({id,source:'ticket',label,description,showId:v.show,...more});
  const door=(id,label,description,more)=>({id,source:'door',label,description,showId:v.show,...more});
  const claim=(id,label,description,costType,amountCents,showId,approvals)=>
    ({id,source:'claims',kind:'expense',label,description,costType,amountCents,showId,approvals});
  const records=[
    ticket('front-sales','前区售票批次','前区售票账：票面金额，不含额外的平台费。',
      {kind:'sale',quantity:40,unitCents:v.face[0],amountCents:40*v.face[0]}),
    ticket('balcony-sales','侧区售票批次','侧区售票账：票面金额，不含额外的平台费。',
      {kind:'sale',quantity:20,unitCents:v.face[1],amountCents:20*v.face[1]}),
    ticket('front-refund','前区退款凭据','已经完成的退票，关联前区原售票批次；只退票面。',
      {kind:'refund',purchaseId:'front-sales',quantity:v.refundQty,unitCents:v.face[0],amountCents:v.refundQty*v.face[0]}),
    ticket('platform-fees','平台费单列记录','购票者在票面外另付并由平台留存；本练习结算不把它再从票面扣除。',
      {kind:'separateFee',amountCents:v.fees}),
    door('comp-issued','零票面赠票簿','这是签发数量，不是销售额，也不表示已到场。',
      {kind:'issued',quantity:v.comp,amountCents:0}),
    door('door-scan','去重入场扫描簿','两区有效付费票与持赠票的到场记录，均不同于签发数。',
      {kind:'scan',frontScans:v.scans[0],balconyScans:v.scans[1],compScans:v.scans[2]}),
    claim('stage-approved','本场舞台执行申请','双方均已签；凭单的演出编号也必须匹配。',
      'stage',v.stage,v.show,['producer','artist']),
    claim('crew-approved','本场票务人手申请','双方均已签；凭单的演出编号也必须匹配。',
      'crew',v.crew,v.show,['producer','artist']),
    claim('pending-claim','等额人手追加申请','仅主办方签字；没有艺人方确认。本场支出申请尚待补证。',
      'crew',v.crew,v.show,['producer']),
    claim('other-event','另一场的舞台执行申请','双方都已签，但票据明确归属另一场演出。',
      'stage',v.other,id==='guide'?'CEDAR-02':'WILLOW-01',['producer','artist']),
  ];
  // New room layout may reorder presentation; fact identifiers are never reused as amounts.
  const order=id==='guide'?records:[2,4,9,1,8,5,3,6,0,7].map(i=>records[i]);
  return freeze({id,title:v.title,showId:v.show,stations,lanes,branchOptions,policy,records:order,
    ratioBps:v.bps,guaranteeCents:v.guarantee,unitLabel:'练习分'});
}
const studies=freeze(Object.fromEntries(Object.entries(source).map(([id,v])=>[id,makeStudy(id,v)])));
export const getStudy=id=>typeof id==='string'&&Object.hasOwn(studies,id)?studies[id]:null;
const branded=new WeakSet();
function draft(d){freeze(d);branded.add(d);return d;}
export const emptyDraft=id=>getStudy(id)?draft({caseId:id,station:'foyer',collected:[],lanes:{},branch:null}):null;
const owned=(id,d)=>branded.has(d)&&d.caseId===id;
const specs={
  enter:['type','station'],collect:['type','recordId'],post:['type','recordId','lane'],
  clear:['type','recordId'],chooseBranch:['type','value'],
};
function exactAction(a) {
  if(!a||typeof a!=='object'||(Object.getPrototypeOf(a)!==Object.prototype&&Object.getPrototypeOf(a)!==null)
    ||typeof a.type!=='string'||!Object.hasOwn(specs,a.type))return false;
  const keys=specs[a.type];
  return Reflect.ownKeys(a).length===keys.length&&keys.every(k=>Object.hasOwn(a,k));
}
export function update(id,d,a) {
  const s=getStudy(id);
  if(!s||!owned(id,d)||!exactAction(a))return null;
  if(a.type==='enter'){
    if(a.station===d.station)return d;
    const next=s.stations.find(x=>x.id===d.station).next;
    return next.includes(a.station)?draft({...d,station:a.station}):null;
  }
  if(a.type==='chooseBranch'){
    if(d.station!=='close'||(a.value!==null&&!s.branchOptions.some(x=>x.id===a.value)))return null;
    return a.value===d.branch?d:draft({...d,branch:a.value});
  }
  const r=s.records.find(x=>x.id===a.recordId);
  if(!r)return null;
  if(a.type==='collect'){
    if(r.source!==d.station)return null;
    return d.collected.includes(r.id)?d:draft({...d,collected:[...d.collected,r.id]});
  }
  if(!d.collected.includes(r.id))return null;
  if(a.type==='post'){
    const target=s.lanes.find(x=>x.id===a.lane);
    if(!target||target.station!==d.station)return null;
    return d.lanes[r.id]===target.id?d:draft({...d,lanes:{...d.lanes,[r.id]:target.id}});
  }
  const existing=d.lanes[r.id];
  if(!existing)return d;
  if(s.lanes.find(x=>x.id===existing).station!==d.station)return null;
  const assigned={...d.lanes};delete assigned[r.id];
  return draft({...d,lanes:assigned});
}
export function settleContract(netCents,ratioBps,guaranteeCents) {
  if(!Number.isSafeInteger(netCents)||!Number.isSafeInteger(ratioBps)||!Number.isSafeInteger(guaranteeCents)
    ||ratioBps<0||ratioBps>10000||guaranteeCents<0)return null;
  const shareCents=Number(BigInt(Math.max(0,netCents))*BigInt(ratioBps)/10000n);
  const branch=shareCents>guaranteeCents?'split':'guarantee';
  return freeze({shareCents,guaranteeCents,branch,payoutCents:Math.max(shareCents,guaranteeCents)});
}
function compute(s,posting) {
  const rows=lane=>s.records.filter(r=>posting[r.id]===lane);
  const sum=(lane,key)=>rows(lane).reduce((total,r)=>total+(r[key]??0),0);
  const faceCents=sum('face','amountCents'),refundCents=sum('refund','amountCents');
  const feesCents=sum('fees','amountCents'),costCents=sum('eligible','amountCents');
  const holdCents=sum('hold','amountCents'),excludedCents=sum('excluded','amountCents');
  const netCents=faceCents-refundCents-costCents;
  const {shareCents,guaranteeCents,payoutCents}=settleContract(netCents,s.ratioBps,s.guaranteeCents);
  const paidIssued=sum('face','quantity'),refunded=sum('refund','quantity');
  const compIssued=sum('comp','quantity');
  const paidScans=sum('admissions','frontScans')+sum('admissions','balconyScans');
  const compScans=sum('admissions','compScans'),admitted=paidScans+compScans;
  return freeze({faceCents,refundCents,feesCents,costCents,holdCents,excludedCents,netCents,shareCents,
    guaranteeCents,payoutCents,paidIssued,refunded,paidOutstanding:paidIssued-refunded,compIssued,
    paidScans,compScans,admitted,postedCount:Object.keys(posting).length});
}
export function preview(id,d){
  const s=getStudy(id);
  return s&&owned(id,d)?compute(s,d.lanes):null;
}
function classified(s,r) {
  if(r.kind==='sale')return 'face';
  if(r.kind==='refund')return 'refund';
  if(r.kind==='separateFee')return 'fees';
  if(r.kind==='issued')return 'comp';
  if(r.kind==='scan')return 'admissions';
  if(r.showId!==s.showId||!s.policy.permittedExpenseTypes.includes(r.costType))return 'excluded';
  return s.policy.necessaryApprovals.every(v=>r.approvals.includes(v))?'eligible':'hold';
}
export function grade(id,d) {
  const s=getStudy(id);
  if(!s||!owned(id,d)||d.station!=='close')return null;
  const canonical=Object.fromEntries(s.records.map(r=>[r.id,classified(s,r)]));
  const expected=compute(s,canonical),observed=compute(s,d.lanes);
  const expectedBranch=settleContract(expected.netCents,s.ratioBps,s.guaranteeCents).branch;
  const incompleteRecordIds=s.records.filter(r=>!Object.hasOwn(d.lanes,r.id)).map(r=>r.id);
  const wrongRecordIds=s.records.filter(r=>Object.hasOwn(d.lanes,r.id)&&d.lanes[r.id]!==canonical[r.id]).map(r=>r.id);
  const complete=incompleteRecordIds.length===0&&d.branch!==null;
  const routingCorrect=incompleteRecordIds.length===0&&wrongRecordIds.length===0;
  const branchCorrect=d.branch===expectedBranch;
  return freeze({complete,routingCorrect,branchCorrect,wrongRecordIds,incompleteRecordIds,observed,
    passed:complete&&routingCorrect&&branchCorrect});
}
