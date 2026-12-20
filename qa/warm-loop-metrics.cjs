'use strict';
const {hallWindow,MIN_GAPS,COVERAGE}=require('./concert-hall-quality-window.cjs');
const MIN_PAIRS=20;
const budgets=Object.freeze({commitMs:80,canvasMs:100,startMs:250,resultMs:120,recoveryMs:120,stopMs:100});
const valid=(x)=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const rounded=(x)=>typeof x==='number'&&Number.isFinite(x)?Number(x.toFixed(3)):null;
function rank(input,p){
 const xs=input.toSorted((a,b)=>a-b);
 return xs.length?xs[Math.ceil(p*xs.length)-1]:null;
}

function series(input,minimum=MIN_PAIRS){
 if(!Array.isArray(input)||input.length>100||minimum<MIN_PAIRS)throw Error('invalid warm trial series');
 const eligible=input.filter(valid),ready=eligible.length>=minimum;
 return {expected:input.length,eligible:eligible.length,missing:input.length-eligible.length,
  p50Ms:rounded(rank(eligible,.5)),p95Ms:ready?rounded(rank(eligible,.95)):null,
  maxMs:rounded(eligible.length?Math.max(...eligible):null),reason:ready?null:eligible.length?'fewer-than-20-independent-contexts':'not-observed'};
}

function pairedEnvelope(rows,keys=Object.keys(budgets)){
 if(!Array.isArray(rows)||rows.length>60||rows.some((r)=>!Number.isInteger(r?.pair)||r.pair<1))throw Error('invalid pair ledger');
 if(new Set(rows.map(r=>r.pair)).size!==rows.length)throw Error('non-independent repeated pair id');
 const regressions={},quantity={};
 for(const key of keys){
  if(!Object.hasOwn(budgets,key))throw Error('unknown warm metric');
  const pairs=rows.map(({base,candidate})=>base?.status==='ok'&&candidate?.status==='ok'&&valid(base.metrics?.[key])&&valid(candidate.metrics?.[key])
   ?[base.metrics[key],candidate.metrics[key]]:null);
  const left=series(pairs.map(x=>x?.[0])),right=series(pairs.map(x=>x?.[1]));
  const comparable=left.p95Ms!==null&&right.p95Ms!==null;
  const regression=comparable?right.p95Ms>left.p95Ms+15&&right.p95Ms>left.p95Ms*1.2:null;
  const budget=comparable?right.p95Ms<=budgets[key]:null;
  quantity[key]={base:left,candidate:right,pairedEligible:left.eligible,pairedMissing:left.missing,
   occurrencesWithCandidateSlower:pairs.filter(p=>p&&p[1]>p[0]).length,
   pairedMedianDeltaMs:rounded(rank(pairs.filter(Boolean).map(p=>p[1]-p[0]),.5)),
   budgetMs:budgets[key],candidateWithinBudget:budget,regressionWarning:regression};
  if(regression||budget===false)regressions[key]=regression&&budget===false?'budget-and-relative-regression':regression?'relative-regression':'over-budget';
 }
 return {minimumIndependentPairs:MIN_PAIRS,failedFunctionalPairs:rows.filter(({base,candidate})=>base?.status==='failed'||candidate?.status==='failed').length,
  metrics:quantity,regressions};
}

function frameDiagnostic(data){
 const actual=hallWindow({callbacksMs:data.callbacksMs,durationMs:data.durationMs,observedMs:data.observedMs,issue:data.issue??null});
 const cadence=hallWindow({callbacksMs:data.drawTimesMs??[],durationMs:data.durationMs,observedMs:data.observedMs,issue:data.issue??null});
 const firstDraw=valid(data.firstDraw)&&data.firstDraw<=data.durationMs?data.firstDraw:null;
 const lastDraw=valid(data.lastDraw)&&data.lastDraw<=data.durationMs?data.lastDraw:null;
 return {...actual,drawCadence:cadence,drawCount:Number.isSafeInteger(data.drawCount)&&data.drawCount>=0?data.drawCount:null,
  firstDrawMs:rounded(firstDraw),lastDrawMs:rounded(lastDraw),
  backingChanged:typeof data.changed==='boolean'?data.changed:null};
}

function frameDecision(stage,control){
 const comparable=stage?.status==='measured'&&control?.status==='measured'&&control.backingChanged===true&&
  control.drawCadence?.status==='measured'&&valid(control.drawCadence.gapP50Ms)&&
  control.drawCadence.gapP50Ms>=12&&control.drawCadence.gapP50Ms<=20;
 if(!comparable)return {comparable:false,reason:'stage-or-control-not-eligible',budgetPass:null};
 if(stage.backingChanged!==true||stage.drawCount<1)return {comparable:true,reason:'backing-draw-change-not-witnessed',budgetPass:false};
 if(stage.drawCadence?.status!=='measured')return {comparable:false,reason:'actual-draw-cadence-not-eligible',budgetPass:null};
 return {comparable:true,reason:null,budgetPass:stage.drawCadence.gapP95Ms<=34&&stage.drawCadence.maxGapMs<=120};
}

module.exports={MIN_PAIRS,MIN_GAPS,COVERAGE,budgets,series,pairedEnvelope,frameDiagnostic,frameDecision};
