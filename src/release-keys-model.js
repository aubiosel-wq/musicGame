// Original keyboard reading exercises. Context: Berklee ISKB-221 and The Open
// University OpenLearn "An introduction to music theory" (ties). This model
// measures explicit software release and press edges, not the player's physical
// hand, instrument, hearing, absolute reaction time, or human motor skill.
const freeze=x=>{
  if(x&&typeof x==='object'&&!Object.isFrozen(x)){
    for(const y of Object.values(x))freeze(y);
    Object.freeze(x);
  }
  return x;
};
export const HANDS=freeze(['left','right']);
const STAFF=freeze({left:'lower',right:'upper'});
export const TOLERANCES=freeze({phase:80,onset:90,release:110,duration:125,rest:45,tieJoin:55,
  sameHandOverlap:45,reattackGap:12,simultaneous:95,releaseTail:260,pickup:180});
const CAP=96,EPS=1e-6;
const NAME=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const noteName=midi=>midi===null?'休止':NAME[midi%12]+(Math.floor(midi/12)-1);
export const midiHz=midi=>440*2**((midi-69)/12);
export const KEYS=freeze([
  ['left',48,'KeyA','A'],['left',50,'KeyS','S'],['left',52,'KeyD','D'],['left',55,'KeyF','F'],
  ['right',60,'KeyH','H'],['right',62,'KeyJ','J'],['right',64,'KeyK','K'],['right',66,'KeyL','L'],['right',67,'Semicolon',';'],
].map(([hand,midi,code,key])=>({id:hand+'-'+midi,code,hand,midi,key,note:noteName(midi)})));
const keyId=id=>KEYS.find(k=>k.id===id);
function build(id,title,{key,meter,bpm,stepMs,ticks,barTicks,left,right}){
  const score=Object.fromEntries(HANDS.map((hand,i)=>[hand,[left,right][i].map(([start,end,midi,tie],j)=>({
    id:hand+'-'+j,hand,staff:STAFF[hand],start,end,midi,pitch:midi,note:noteName(midi),rest:midi===null,
    tieIn:tie==='tieIn',tieOut:tie==='tieOut',bar:1+Math.floor(start/barTicks),
  }))]));
  const durationMs=ticks*stepMs,finishMs=durationMs+TOLERANCES.releaseTail;
  return freeze({id,title,key,meter,bpm,stepMs,step:stepMs/1000,beatMs:2*stepMs,beat:stepMs/500,
    durationMs,duration:durationMs/1000,finishMs,finish:finishMs/1000,ticks,barTicks,countIn:2,keys:KEYS,
    bars:Array.from({length:ticks/barTicks},(_,i)=>({id:i+1,start:i*barTicks,end:(i+1)*barTicks})),
    score,tolerances:TOLERANCES});
}
export const CASES=freeze({
  guide:build('guide','右手过线 · 左手换键',{
    key:"C major",
    meter:"4/4",
    bpm:75,
    stepMs:400,
    ticks:16,
    barTicks:8,
    left:[[0,2,48],[2,4,55],[4,6,55],[6,8,null],[8,10,52],[10,12,55],[12,14,null],[14,16,48]],
    right:[[0,2,60],[2,4,null],[4,8,64,"tieOut"],[8,10,64,"tieIn"],[10,12,null],[12,14,67],[14,16,60]],
  }),
  transfer:build('transfer','低声部过线 · 三拍新谱',{
    key:"G major",
    meter:"3/4",
    bpm:100,
    stepMs:300,
    ticks:18,
    barTicks:6,
    left:[[0,2,55],[2,4,null],[4,6,50,"tieOut"],[6,8,50,"tieIn"],[8,10,null],[10,12,52],[12,14,55],[14,16,52],[16,18,55]],
    right:[[0,2,67],[2,4,64],[4,6,64],[6,8,66],[8,10,62],[10,12,null],[12,14,60],[14,16,null],[16,18,67]],
  }),
});
function scoreCase(which){
  if(which==='guide'||which===CASES.guide)return CASES.guide;
  if(which==='transfer'||which===CASES.transfer)return CASES.transfer;
  throw new TypeError('Unknown release-keys score');
}
export const publicMeta=which=>scoreCase(which);
export function clickPlan(which){
  const c=scoreCase(which),beats=c.ticks/2;
  return Array.from({length:c.countIn+beats},(_,i)=>{
    const countIn=i<c.countIn,beat=i-c.countIn,atMs=beat*c.beatMs;
    return {at:atMs/1000,atMs,countIn,accent:countIn?i===0:(beat*2)%c.barTicks===0};
  });
}

export function beginTake(which,{inputMode='held',clockMode='audio',audioMode='audible'}={}){
  const c=scoreCase(which);
  if(!['held','sticky'].includes(inputMode)||!['audio','visual'].includes(clockMode)||!['audible','silent'].includes(audioMode))
    throw new TypeError('Unknown practice mode');
  return freeze({caseId:c.id,status:'recording',evidence:{inputMode,clockMode,audioMode},
    held:[],intervals:[],warnings:[],interruption:null});
}
export function interruptTake(take,reason='interrupted'){
  if(take?.status!=='recording')return take;
  const message=typeof reason==='string'&&reason.length>0?reason.slice(0,48):'interrupted';
  return freeze({...take,status:'interrupted',held:[],interruption:message});
}
const goodToken=t=>typeof t==='string'&&/^[a-zA-Z0-9:_-]{1,64}$/.test(t);
const response=(take,action,interval=null,reason=null)=>({take,action,interval,reason});
const warning=(t,code,at,key=null)=>t.warnings.length>=CAP?interruptTake(t,'input-overflow'):
  freeze({...t,warnings:[...t.warnings,{code,at,hand:key?.hand??null,midi:key?.midi??null}]});
export function recordInput(which,take,event){
  const c=scoreCase(which);
  if(take?.caseId!==c.id||take?.status!=='recording')return response(take,'ignored',null,'inactive');
  if(event?.type!=='down'&&event?.type!=='up')return response(take,'ignored',null,'input-type');
  const {type,token,at}=event;
  if(!goodToken(token)||!Number.isFinite(at))return response(interruptTake(take,'input-clock'),'interrupt',null,'input-clock');
  const active=take.held.find(x=>x.token===token);
  if(type==='up'){
    if(!active)return response(take,'ignored',null,'not-held');
    if(at+EPS<active.down)return response(interruptTake(take,'release-before-press'),'interrupt',null,'release-before-press');
    if(at>c.finish+EPS){
      return response(warning(take,'release-outside-window',at,active),'ignored',null,'release-outside-window');
    }
    const interval=freeze({...active,up:Math.max(active.down,at)});
    return response(freeze({...take,held:take.held.filter(h=>h.token!==token),
      intervals:take.intervals.map(n=>n===active?interval:n)}),'release',interval);
  }
  const k=keyId(event.keyId);
  if(!k)return response(take,'ignored',null,'not-a-key');
  if(active||event.repeat===true)return response(take,'ignored',null,'already-held');
  if(take.intervals.length>=CAP||take.warnings.length>=CAP){
    return response(interruptTake(take,'input-overflow'),'interrupt',null,'input-overflow');
  }
  if(at<-TOLERANCES.pickup/1000-EPS||at>c.finish+EPS){
    return response(warning(take,'press-outside-window',at,k),'ignored',null,'press-outside-window');
  }
  if(take.held.some(h=>h.keyId===k.id)){
    // Another pointer/key role must not conjure a reattack on an already
    // occupied virtual key. It earns a diagnostic, not a new sound.
    return response(warning(take,'same-key-occupied',at,k),'ignored',null,'same-key-occupied');
  }
  const interval=freeze({id:String(take.intervals.length+1),token,keyId:k.id,hand:k.hand,midi:k.midi,down:at,up:null});
  return response(freeze({...take,held:[...take.held,interval],intervals:[...take.intervals,interval]}),'start',interval);
}
export function finishTake(which,take,at){
  const c=scoreCase(which);
  if(take?.caseId!==c.id||take?.status!=='recording')return take;
  if(!Number.isFinite(at))return interruptTake(take,'input-clock');
  if(at+EPS<c.finish)return take;
  return freeze({...take,status:'finished',held:[],finishedAt:at});
}

function chains(c,hand){
  const chain=[];
  for(const n of c.score[hand]){
    if(n.rest){continue;}
    if(n.tieIn){
      const a=chain.at(-1);
      if(!a||!a.tieOut||a.midi!==n.midi||a.end!==n.start)throw new Error('Malformed original tie');
      a.joins.push(n.start);a.end=n.end;a.tieOut=n.tieOut;
    }else{
      if(chain.at(-1)?.tieOut)throw new Error('Missing original tie destination');
      chain.push({...n,joins:[]});
    }
  }
  if(chain.at(-1)?.tieOut)throw new Error('Incomplete original tie');
  return chain;
}
// Both phase fitting and adjudication pair by time only. Wrong notes cannot
// buy a match by their pitch or by making another hand appear more accurate.
function match(target,actual,stepMs,shift,gate){
  const cells=Array.from({length:target.length+1},()=>Array(actual.length+1));
  const better=(a,b)=>a.n>b.n||(a.n===b.n&&a.cost<b.cost)?a:b;
  for(let i=target.length;i>=0;i--)for(let j=actual.length;j>=0;j--){
    if(i===target.length||j===actual.length){cells[i][j]={n:0,cost:0,edge:null};continue;}
    let best=better(cells[i+1][j],cells[i][j+1]);
    const residual=Math.abs(actual[j].down*1000-(target[i].start*stepMs+shift));
    if(residual<=gate+EPS){
      const n=cells[i+1][j+1], paired={n:n.n+1,cost:n.cost+residual,edge:{i,j,next:n.edge}};
      best=better(best,paired);
    }
    cells[i][j]=best;
  }
  const pairs=new Map();
  for(let x=cells[0][0].edge;x;x=x.next)pairs.set(x.i,x.j);
  return pairs;
}
function median(xs){
  if(!xs.length)return null;
  const sorted=[...xs].sort((a,b)=>a-b),half=Math.floor(sorted.length/2);
  return sorted.length%2?sorted[half]:(sorted[half-1]+sorted[half])/2;
}
const within=(x,r)=>Number.isFinite(x)&&Math.abs(x)<=r+EPS;
const round=x=>x===null?null:Math.round(x*1000)/1000;
function overlapUnion(ranges,start,end){
  let last=start,total=0;
  for(const [a,b] of ranges.map(([a,b])=>[Math.max(a,start),Math.min(b,end)])
    .filter(([a,b])=>a<b).sort((a,b)=>a[0]-b[0])){
    const lo=Math.max(a,last);
    if(lo<b)total+=b-lo;
    last=Math.max(last,b);
  }
  return total;
}
const row=(i,target,take,shift,c)=>{
  const start=target.start*c.stepMs,end=target.end*c.stepMs;
  const on=take?take.down*1000-(start+shift):null;
  const off=take?.up!=null?take.up*1000-(end+shift):null;
  const held=take?.up!=null?(take.up-take.down)*1000:null;
  const delta=held===null?null:held-(end-start);
  return {id:target.id,staff:target.staff,hand:target.hand,start:target.start,end:target.end,midi:target.midi,
    joins:[...target.joins],take,down:take?.down??null,up:take?.up??null,
    onsetErrorMs:round(on),releaseErrorMs:round(off),durationErrorMs:round(delta),heldMs:round(held),
    onset:within(on,TOLERANCES.onset),pitch:Boolean(take&&take.midi===target.midi),
    release:within(off,TOLERANCES.release),duration:within(delta,TOLERANCES.duration),index:i};
};
function nonScore(t,reason){
  return {scored:false,status:t?.status??'inactive',pass:null,reason,evidence:t?.evidence??null,
    phase:null,checks:null,hands:{},meetings:[],issues:[]};
}

export function gradeTake(which,take){
  const c=scoreCase(which);
  if(take?.caseId!==c.id)return nonScore(take,'wrong-score');
  if(take.status!=='finished')return nonScore(take,take.interruption??'not-finished');
  const ixs=Array.isArray(take.intervals)?take.intervals.slice(0,CAP):[],issues=[];
  const add=(section,code,info={})=>issues.push({section,code,...info});
  if(!Array.isArray(take.intervals)||take.intervals.length>CAP)add('integrity','capture-input');
  const actual={left:[],right:[]};
  for(const a of ixs){
    const k=keyId(a?.keyId);
    if(!k||k.hand!==a.hand||k.midi!==a.midi||!Number.isFinite(a.down)||a.down<-TOLERANCES.pickup/1000-EPS||
      a.down>c.finish+EPS||(a.up!==null&&(!Number.isFinite(a.up)||a.up+EPS<a.down||a.up>c.finish+EPS))){
      add('integrity','capture-invalid',{id:a?.id??null});continue;
    }
    actual[a.hand].push(a);
  }
  for(const w of take.warnings??[])add('integrity',w.code,{at:w.at,hand:w.hand,midi:w.midi});
  for(const hand of HANDS)actual[hand].sort((x,y)=>x.down-y.down);
  const aims=Object.fromEntries(HANDS.map(h=>[h,chains(c,h)]));
  const phaseSamples=[];
  for(const hand of HANDS){
    const wide=match(aims[hand],actual[hand],c.stepMs,0,TOLERANCES.onset+TOLERANCES.phase);
    for(const [i,j] of wide)phaseSamples.push(actual[hand][j].down*1000-aims[hand][i].start*c.stepMs);
  }
  const fit=median(phaseSamples),shift=Math.min(TOLERANCES.phase,Math.max(-TOLERANCES.phase,fit??0));
  const phase={fitMs:round(fit),usedMs:round(shift),ok:within(fit,TOLERANCES.phase)};
  if(!phase.ok)add('phase','common-offset');
  const hands={};
  for(const hand of HANDS){
    const list=actual[hand],notes=aims[hand],paired=match(notes,list,c.stepMs,shift,TOLERANCES.onset+TOLERANCES.phase);
    const used=new Set(paired.values());
    const reports=notes.map((n,i)=>row(i,n,list[paired.get(i)]??null,shift,c));
    for(const n of reports){
      const data={hand,id:n.id,tick:n.start};
      if(!n.onset)add('onset',n.take?'offbeat':'missing-attack',data);
      if(!n.pitch)add('pitch',n.take?'wrong-pitch':'missing-pitch',data);
      if(!n.release)add('release',n.take?.up!=null?'release-time':'unreleased',data);
      if(!n.duration)add('duration',n.heldMs===null?'no-measured-duration':'duration-length',data);
    }
    const extras=list.filter((_,i)=>!used.has(i));
    for(const t of extras)add('integrity','extra-attack',{hand,midi:t.midi,at:t.down});
    const active=list.map(n=>[n.down*1000,(n.up??c.finish)*1000]);
    const rests=c.score[hand].filter(n=>n.rest).map(r=>{
      const occupied=overlapUnion(active,r.start*c.stepMs+shift,r.end*c.stepMs+shift);
      const ok=occupied<=TOLERANCES.rest+EPS;
      if(!ok)add('rests','rest-occupied',{hand,id:r.id,tick:r.start,overlapMs:round(occupied)});
      return {id:r.id,start:r.start,end:r.end,overlapMs:round(occupied),ok};
    });
    const ties=reports.filter(n=>n.joins.length).map(n=>{
      const pitch=n.midi,start=n.start*c.stepMs+shift,end=n.end*c.stepMs+shift;
      const continuous=Boolean(n.pitch&&n.take&&n.up!==null&&n.joins.every(j=>{
        const hinge=j*c.stepMs+shift;
        return n.down*1000<=hinge-TOLERANCES.tieJoin+EPS&&n.up*1000>=hinge+TOLERANCES.tieJoin-EPS;
      }));
      const retriggers=list.filter(a=>a!==n.take&&a.midi===pitch&&a.down*1000>start+TOLERANCES.onset+EPS&&
        a.down*1000<end-TOLERANCES.release-EPS);
      const ok=continuous&&retriggers.length===0;
      if(!continuous)add('ties','tie-continuity',{hand,id:n.id,tick:n.joins[0]});
      if(retriggers.length)add('ties','tie-extra-attack',{hand,id:n.id,tick:n.joins[0],count:retriggers.length});
      return {id:n.id,midi:pitch,joins:n.joins,continuous,retriggers:retriggers.length,ok};
    });
    const reattacks=[];
    for(let i=1;i<reports.length;i++){
      const first=reports[i-1],next=reports[i];
      if(first.end!==next.start||first.midi!==next.midi)continue;
      const gap=first.up!==null&&next.down!==null?(next.down-first.up)*1000:null;
      const ok=first.pitch&&next.pitch&&gap!==null&&gap+EPS>=TOLERANCES.reattackGap;
      if(!ok)add('reattacks','untied-repeat-needs-release',{hand,id:next.id,tick:next.start,gapMs:round(gap)});
      reattacks.push({id:next.id,tick:next.start,gapMs:round(gap),ok});
    }
    const overlaps=[];
    for(const [i,a] of active.entries())for(let j=i+1;j<active.length;j++){
      const b=active[j], ms=Math.min(a[1],b[1])-Math.max(a[0],b[0]);
      if(ms<=TOLERANCES.sameHandOverlap+EPS)continue;
      const item={ids:[list[i].id,list[j].id],overlapMs:round(ms)};
      overlaps.push(item);add('overlap','same-hand-overlap',{hand,...item});
    }
    hands[hand]={notes:reports,rests,ties,reattacks,overlaps,extras};
  }
  const meetings=[];
  for(const l of hands.left.notes){
    const r=hands.right.notes.find(n=>n.start===l.start);
    if(!r)continue;
    const delta=l.down===null||r.down===null?null:Math.abs(l.down-r.down)*1000;
    const ok=l.pitch&&r.pitch&&within(delta,TOLERANCES.simultaneous);
    if(!ok)add('ensemble','hand-entry-separation',{tick:l.start,separationMs:round(delta)});
    meetings.push({tick:l.start,separationMs:round(delta),ok});
  }
  const checks=Object.fromEntries(['onset','pitch','release','duration','rests','ties','reattacks','ensemble','overlap','integrity']
    .map(section=>[section,!issues.some(i=>i.section===section)]));
  return {scored:true,status:'finished',pass:phase.ok&&Object.values(checks).every(Boolean),reason:null,evidence:take.evidence,
    phase,checks,hands,meetings,issues};
}

export function recordedPlan(which,take,{hand='both'}={}){
  const c=scoreCase(which);
  if(!['both','left','right'].includes(hand))throw new TypeError('Unknown release-keys hand');
  if(take?.caseId!==c.id||take.status!=='finished')return {seconds:0,originShift:0,events:[],omitted:0};
  const intervals=take.intervals.filter(x=>hand==='both'||hand===x.hand);
  const actual=intervals.filter(n=>Number.isFinite(n.down)&&Number.isFinite(n.up)&&n.up>n.down&&keyId(n.keyId)?.midi===n.midi);
  const originShift=Math.max(0,...actual.map(n=>-n.down));
  const events=actual.map(n=>({id:n.id,hand:n.hand,midi:n.midi,hz:midiHz(n.midi),
    start:n.down+originShift,end:n.up+originShift,down:n.down,up:n.up})).sort((a,b)=>a.start-b.start);
  return {seconds:Math.max(c.duration+originShift,...events.map(n=>n.end)),
    originShift,events,omitted:intervals.length-actual.length};
}
