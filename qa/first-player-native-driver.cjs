'use strict';
// Estimate a host dispatch deadline from the browser's real AudioContext clock.
// The estimate never supplies timestamps to the application. The fixture still
// checks the actual trusted event's independently observed time after dispatch.
const { performance }=require('node:perf_hooks');
const sleepDefault=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const yieldDefault=()=>new Promise(resolve=>setImmediate(resolve));
const nowDefault=()=>performance.now();
const BUDGET_MS=22;
const TIMING_MARKER='FIRST_PLAYER_ROUTE_TIMING_INCONCLUSIVE_V1';
class TimingUnavailable extends Error{}

function neutralLeadMs(delay){
 if(delay.length<5||!delay.every(Number.isFinite))throw new TimingUnavailable('missing trusted neutral key probe');
 const median=delay.toSorted((a,b)=>a-b)[Math.floor(delay.length/2)];
 return Math.max(0,Math.min(50,median));
}

const ANCHOR_MAX_AGE_MS=180;
const ANCHOR_MAX_RTT_MS=32;
const COMMIT_WINDOW_MS=52;
const COOPERATIVE_WAKE_WINDOW_MS=12;
// Fixed plus very short extrapolation tolerance for browser clock/quantum
// noise. This selects a driver clock witness, not the actual input budget.
const clockSlack=age=>3+Math.max(0,age)*.02;

async function waitForDispatch(readAudio, at, leadMs, {
 now=nowDefault,sleep=sleepDefault,cooperativeFinalWake=false,yieldTurn=yieldDefault,
}={}){
 const stop=now()+5500;
 let anchors=[],lastRttMs=null;
 const projected=anchor=>anchor.offset+at*1000-leadMs;
 function pick(current){
  anchors=anchors.filter(anchor=>Math.max(current,projected(anchor))-anchor.mid<=ANCHOR_MAX_AGE_MS);
  const uncertainty=anchor=>anchor.rtt/2+clockSlack(current-anchor.mid);
  return anchors.reduce((best,anchor)=>!best||uncertainty(anchor)<uncertainty(best)?anchor:best,null);
 }
 async function waitShort(anchor){
  const deadline=projected(anchor);
  if(cooperativeFinalWake){
   // Wake the coarse timer before the final 12 ms. In that bounded interval
   // yield whole event-loop turns, avoiding a synchronous busy wait and a
   // coarse timer expiry right at the dispatch deadline.
   let remaining;
   while((remaining=deadline-now())>0){
    if(remaining>COOPERATIVE_WAKE_WINDOW_MS)await sleep(Math.max(1,remaining-COOPERATIVE_WAKE_WINDOW_MS));
    else await yieldTurn();
   }
  }else{
   while(deadline-now()>.6)await sleep(Math.max(1,deadline-now()-2));
  }
  const dispatch=now(),age=dispatch-anchor.mid;
  if(age>ANCHOR_MAX_AGE_MS)throw new TimingUnavailable('native audio clock bracket expired during the final wait');
  return {clockRttMs:anchor.rtt,lastClockRttMs:lastRttMs,anchorAgeMs:age,dispatchDriftMs:dispatch-deadline};
 }
 while(now()<stop){
  const before=now(),prior=pick(before);
  // Don't initiate another full browser round-trip at the dispatch boundary
  // when a nearby low-uncertainty audio/host pair already covers the action.
  if(prior&&projected(prior)-before<=COMMIT_WINDOW_MS)return waitShort(prior);
  const audio=await readAudio();
  const after=now(),rtt=after-before,mid=(before+after)/2;
  lastRttMs=rtt;
  // A lost/suspended clock invalidates older evidence, even if its age is
  // acceptable. Resume only when a new usable bracket has been observed.
  if(!Number.isFinite(audio)){anchors=[];await sleep(4);continue;}
  const offset=mid-audio*1000;
  // Both midpoints stand for measured time intervals, not exact samples.
  // A slow response may be compatible yet imprecise; it can't overwrite a
  // fresher-than-limit tight anchor. A detected phase/clock jump drops it.
  anchors=anchors.filter(anchor=>
   mid-anchor.mid<=ANCHOR_MAX_AGE_MS&&
   Math.abs(offset-anchor.offset)<=anchor.rtt/2+rtt/2+clockSlack(mid-anchor.mid));
  if(rtt<=ANCHOR_MAX_RTT_MS)anchors.push({mid,offset,rtt});
  const chosen=pick(after);
  if(chosen){
   const remaining=projected(chosen)-after;
   if(remaining<=COMMIT_WINDOW_MS)return waitShort(chosen);
   await sleep(Math.min(95,remaining-COMMIT_WINDOW_MS+2));
  }else{
   // Very early samples may be precise but too distant to cover the target;
   // revisit the native clock. If near and only wide probes remain, search
   // for a usable bracket instead of inventing a reliable event timestamp.
   const remaining=offset+at*1000-leadMs-after;
   if(rtt>ANCHOR_MAX_RTT_MS&&remaining < -BUDGET_MS)break;
   await sleep(Math.max(4,Math.min(95,remaining-COMMIT_WINDOW_MS)));
  }
 }
 throw new TimingUnavailable('native audio target did not become observable within a usable driver clock bracket');
}

function observedErrorMs(at,actual){
 return Number.isFinite(actual)?(actual-at)*1000:null;
}
function timingWithinBudget(at,actual){
 const error=observedErrorMs(at,actual);
 return error!==null&&Math.abs(error)<=BUDGET_MS;
}

module.exports={BUDGET_MS,TIMING_MARKER,TimingUnavailable,neutralLeadMs,waitForDispatch,observedErrorMs,timingWithinBudget};
