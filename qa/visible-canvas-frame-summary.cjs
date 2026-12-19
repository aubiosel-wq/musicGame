// The reported sample is invocation time relative to trusted pointerup capture.
// Queue timestamps, invalid values and out-of-window callbacks do not supply gaps.
'use strict';
const MIN_GAPS_FOR_P95=20;
const round=n=>Number.isFinite(n)?Number(n.toFixed(3)):null;
function summarizeFrameWindow(callbacksMs,windowMs){
 if(!Array.isArray(callbacksMs)||!Number.isFinite(windowMs)||windowMs<=0)throw new TypeError('Invalid frame window');
 const received=callbacksMs.filter(Number.isFinite);
 let prior=null, first=null, last=null, count=0;
 const gaps=[];
 for(const time of received){
  if(time<0||time>windowMs){prior=null;continue;}
  if(first===null)first=time;
  last=time;count++;
  if(prior!==null&&time>prior)gaps.push(time-prior);
  prior=time;
 }
 const coverage=first===null||last<first?null:last-first;
 const sorted=[...gaps].sort((a,b)=>a-b);
 const percentile=p=>round(sorted[Math.ceil(sorted.length*p)-1]);
 return {callbacksMs:received.map(round),callbackCount:received.length,
   firstCallbackMs:round(received[0]),lastCallbackMs:round(received.at(-1)),
   inWindowCount:count,firstInWindowMs:round(first),lastInWindowMs:round(last),
   coverageMs:round(coverage),coverageRatio:coverage===null?null:Number((coverage/windowMs).toFixed(6)),
   gapCount:gaps.length,p50GapMs:percentile(.50),p95GapMs:gaps.length>=MIN_GAPS_FOR_P95?percentile(.95):null,
   p95MissingReason:gaps.length>=MIN_GAPS_FOR_P95?null:gaps.length?'p95-below-minimum':'no-in-window-gaps'};
}
module.exports={summarizeFrameWindow,MIN_GAPS_FOR_P95};
