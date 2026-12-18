// Original miniature phrases. Named Jins examples inform melodic vocabulary;
// these are bounded teaching tuners, not fixed prescriptions for an Arabic maqam.
export const SLOTS=12;
export const STEP=.42;
export const CENT_TOLERANCE=4;
export const TUNING_START_CENTS=343;
export const AXIS_HZ=Object.freeze({C4:261.6255653005986,F3:174.61411571650194,F4:349.2282314330039});
export const CENTER_CHOICES=Object.freeze([0,204,702]); // lower, next and shared upper candidate
const freeze=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
export const FAMILIES=freeze({
 rast:{title:'Jins Rast',tonicCents:0,ghammazCents:702,neutralCents:356,cents:[0,204,356,498,702]},
 bayati:{title:'Jins Bayati',tonicCents:204,ghammazCents:702,neutralCents:330,cents:[204,330,498,702]},
});
const range=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
const mk=(id,kind,family,axes,axis,notes,evidenceNeutralTicks,returnTick,baggageTick=null)=>{
 const f=FAMILIES[family];
 return freeze({id,kind,family,axis,axes,slots:SLOTS,step:STEP,evidenceNeutralTicks,returnTick,centerCents:f.tonicCents,neutralCents:f.neutralCents,
  differentCenterCents:f.ghammazCents,events:notes.map(([at,length,cents])=>({at,length,cents,
   role:at===returnTick?'return':evidenceNeutralTicks.includes(at)?'neutral':at===baggageTick?'surrounding':'body'}))});
};
export const ROUNDS=freeze({
 guideRast:mk('guide-rast','guide','rast',['C4'],'C4',[[0,2,0],[2,1,356],[3,1,204],[4,1,356],[5,1,498],[6,2,702],[8,1,498],[9,1,204],[10,2,0]],[2,4],10),
 guideBayati:mk('guide-bayati','guide','bayati',['C4'],'C4',[[0,2,204],[2,1,498],[3,1,330],[4,2,702],[6,1,498],[7,1,330],[8,2,204]],[3,7],8),
 transferRast:mk('transfer-rast','transfer','rast',['F3','F4'],'F4',[[0,1,498],[1,1,702],[2,1,498],[3,1,356],[4,1,204],[5,2,0],[8,1,204],[9,1,498],[10,1,702]],[3],5),
 transferBayati:mk('transfer-bayati','transfer','bayati',['F3','F4'],'F3',[[0,1,498],[1,1,330],[2,1,0],[3,1,204],[4,1,498],[5,1,330],[6,2,204],[9,1,498],[10,1,702]],[1,5],6,2),
});
const fixedMeta=freeze({slots:SLOTS,step:STEP,seconds:SLOTS*STEP});
const known=new Set(Object.values(ROUNDS));
function requireRound(round){if(!known.has(round))throw new TypeError('Unknown Jins exercise');}
export function blindMeta(){return fixedMeta;}
export function emptyDraft(){return {family:'',neutralAt:null,neutralCents:null,returnAt:null,centerCents:null,notes:[]};}
export function grade(round,draft){
 requireRound(round);
 const checks={
  family:draft?.family===round.family,
  neutralTime:round.evidenceNeutralTicks.includes(draft?.neutralAt),
  tuning:Number.isInteger(draft?.neutralCents)&&Math.abs(draft.neutralCents-round.neutralCents)<=CENT_TOLERANCE,
  returnTime:draft?.returnAt===round.returnTick,
  centerPitch:draft?.centerCents===round.centerCents,
 };
 const issues=Object.keys(checks).filter(k=>!checks[k]);
 return {pass:issues.length===0,checks,issues};
}
export const frequency=(axisHz,cents)=>axisHz*2**(cents/1200);
function resolveAxis(round,axis){
 requireRound(round);
 const name=axis??round.axis;
 if(!round.axes.includes(name))throw new RangeError('Axis is not available in this Jins exercise');
 return {name,hz:AXIS_HZ[name]};
}
function validClip(span){
 if(span===undefined)return [0,SLOTS];
 if(!Array.isArray(span)||span.length!==2||!range(span[0],0,SLOTS-1)||!range(span[1],span[0]+1,SLOTS))throw new RangeError('Choose a non-empty half-open own-draft span');
 return [...span];
}
function makePlan(items,axis,{span,countIn=0}={}){
 if(!range(countIn,0,4))throw new RangeError('Invalid count-in ticks');
 const [from,to]=validClip(span),events=[];
 for(let at=0;at<countIn;at++)events.push({at:at-countIn,length:1,hz:880,kind:'count',role:'count',start:at*STEP,end:at*STEP+.05});
 for(const n of items){
  const a=Math.max(n.at,from),b=Math.min(n.at+n.length,to);
  if(a>=b)continue;
  events.push({at:a,length:b-a,cents:n.cents,hz:frequency(axis.hz,n.cents),kind:'tone',role:n.role,
   start:(countIn+a-from)*STEP,end:(countIn+b-from)*STEP});
 }
 return {seconds:(countIn+to-from)*STEP,step:STEP,axisHz:axis.hz,offset:from,events};
}
// Complete reference only; an attempted range is not silently converted into a reference answer stem.
export function referencePlan(round,axis,{countIn=0,span}={}){
 const a=resolveAxis(round,axis);
 if(span!==undefined)throw new RangeError('Reference playback is always the whole phrase');
 return makePlan(round.events,a,{countIn});
}
// This is an explicit alternate evidence view, never to be serialized into a blind scene.
export function notationEvidence(round,axis){
 const a=resolveAxis(round,axis);
 return {axisHz:a.hz,step:STEP,events:round.events.map(n=>({at:n.at,length:n.length,cents:n.cents,hz:frequency(a.hz,n.cents)}))};
}
const validAuthored=n=>range(n?.at,0,SLOTS-1)&&range(n?.length,1,SLOTS-n.at)&&range(n?.cents,-240,1200);
const overlap=(a,b)=>a.at<b.at+b.length&&b.at<a.at+a.length;
function ownToneItems(draft){
 const list=[],omitted=[];
 const direct=Array.isArray(draft),extra=direct?draft:Array.isArray(draft?.notes)?draft.notes:[];
 if(!direct){
  // The two authored evidence beads have fixed short audition lengths even if placed on the wrong tick.
  for(const [at,cents,length,role] of [[draft?.neutralAt,draft?.neutralCents,1,'neutral'],[draft?.returnAt,draft?.centerCents,2,'return']]){
   if(at==null||cents==null)continue;
   if(!validAuthored({at,cents,length})){omitted.push({role,at,reason:'invalid'});continue;}
   if(list.some(n=>overlap(n,{at,length}))){omitted.push({role,at,reason:'overlap'});continue;}
   list.push({at,length,cents,role});
  }
 }
 for(const q of extra){
  if(!validAuthored(q)){omitted.push({role:'draft',at:q?.at,reason:'invalid'});continue;}
  if(list.some(n=>overlap(n,q))){omitted.push({role:'draft',at:q.at,reason:'overlap'});continue;}
  list.push({at:q.at,length:q.length,cents:q.cents,role:'draft'});
 }
 return {items:list.sort((a,b)=>a.at-b.at),omitted};
}
export function draftPlan(round,axis,draft,options={}){
 const a=resolveAxis(round,axis),{items,omitted}=ownToneItems(draft);
 return {...makePlan(items,a,options),omitted};
}
