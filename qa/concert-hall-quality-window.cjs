'use strict';
const MIN_GAPS=20, COVERAGE=.80;
const clean=n=>Number.isFinite(n)?Number(n.toFixed(3)):null;
function hallWindow({callbacksMs,durationMs,observedMs,issue=null,raw=false}){
 if(!Number.isFinite(durationMs)||durationMs<=0||!Array.isArray(callbacksMs)||callbacksMs.length>4096)throw new TypeError('invalid Hall frame window');
 const inWindow=[],gaps=[];
 let prior=null,badClock=false;
 for(const n of callbacksMs){
  if(!Number.isFinite(n)){badClock=true;prior=null;continue;}
  if(n<0||n>durationMs){prior=null;continue;}
  if(inWindow.length&&n<inWindow.at(-1))badClock=true;
  inWindow.push(n);
  if(prior!==null&&n>prior)gaps.push(n-prior);
  prior=n;
 }
 const first=inWindow[0],last=inWindow.at(-1);
 const covered=first===undefined||badClock?null:last-first;
 const coverage=covered===null?null:covered/durationMs;
 const ordered=gaps.toSorted((a,b)=>a-b);
 const rank=p=>clean(ordered[Math.ceil(p*ordered.length)-1]);
 const reason=issue||(badClock?'nonmonotonic-frame-clock':
  !Number.isFinite(observedMs)||observedMs+.5<durationMs?'window-not-completed':
  !inWindow.length?'no-in-window-callbacks':!ordered.length?'no-positive-adjacent-gaps':
  ordered.length<MIN_GAPS?'fewer-than-20-positive-gaps':coverage<COVERAGE?'coverage-below-0.80':null);
 return {status:reason?(inWindow.length?'sparse':'unobserved'):'measured',reason,durationMs,observedMs:clean(observedMs),
  callbackCount:callbacksMs.length,inWindowCount:inWindow.length,gapCount:gaps.length,
  firstMs:clean(first),lastMs:clean(last),uncoveredHeadMs:clean(first),uncoveredTailMs:last===undefined?null:clean(durationMs-last),
  coverageMs:clean(covered),coverage:coverage===null?null:Number(coverage.toFixed(6)),
  gapP50Ms:badClock?null:rank(.50),gapP95Ms:reason?null:rank(.95),maxGapMs:badClock?null:clean(ordered.at(-1)),
  ...(raw?{relativeGapsMs:gaps.map(clean)}:{})};
}
module.exports={hallWindow,MIN_GAPS,COVERAGE};
