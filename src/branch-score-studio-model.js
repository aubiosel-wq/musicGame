const freeze=Object.freeze;
export const TICK_SEC=.0625;
export const BEAT=8;
export const BAR=32;
export const TEMPO=120;
export const STATES=freeze({
 calm:freeze({name:'平静',tone:'#abdbdc',pitch:freeze([48,52,55,52])}),
 watch:freeze({name:'巡视',tone:'#edca86',pitch:freeze([50,53,55,57])}),
 alarm:freeze({name:'警戒',tone:'#ffa99b',pitch:freeze([57,60,63,67])})
});
export const CUES=freeze({
 bell:freeze({name:'铃 · C5 / E♭5',notes:freeze([72,75]),wave:'sine'}),
 reed:freeze({name:'簧 · C5 / E♭5',notes:freeze([72,75]),wave:'triangle'}),
 answer:freeze({name:'回声 · F5 / A5',notes:freeze([77,81]),wave:'sine'}),
 mute:freeze({name:'不播放短句',notes:freeze([]),wave:'sine'})
});
const act=(t,type,id=null)=>freeze({t,type,id});
export const ROUTES=freeze({
 a:freeze({id:'a',title:'A · 哨桥',hint:'较旧的警报和较新的巡视同时候审；同一次遭遇会重复确认。',end:80,
  inputs:freeze([act(9,'trip','E1'),act(13,'watch'),act(14,'ping','E1'),act(15,'ping','E1'),
   act(19,'ping','E1'),act(39,'ping','E1'),act(41,'clear','E1')])}),
 b:freeze({id:'b',title:'B · 旁路',hint:'先取消尚未播放的警报；然后连续遇上两次新的事件。',end:104,
  inputs:freeze([act(3,'trip','E1'),act(4,'ping','E1'),act(6,'clear','E1'),
   act(9,'watch'),act(22,'trip','E2'),act(23,'ping','E2'),act(24,'ping','E2'),
   act(36,'clear','E2'),act(46,'ping','E2'),act(51,'trip','E3'),act(53,'ping','E3'),
   act(66,'clear','E3'),act(100,'watch')])})
});
export const newPolicy=()=>({watch:'bar',alarm:'bar',release:'beat',priority:'latest',repeat:'each',cue:'mute'});
export const hz=n=>440*2**((n-69)/12);
export function boundary(t,grid){
 if(!Number.isInteger(t)||t<0||!['beat','bar'].includes(grid))throw new RangeError('invalid integer grid');
 const q=grid==='beat'?BEAT:BAR;
 return (Math.floor(t/q)+1)*q;
}
function validate(policy,route){
 const {inputs,end}=route;
 if(!Number.isInteger(end)||end<1||end>192||!Array.isArray(inputs)||inputs.length>80)throw new RangeError('invalid bounded route');
 for(const i of ['watch','alarm','release'])if(!['beat','bar'].includes(policy[i]))throw new RangeError('unknown transition grid');
 if(!['safety','latest'].includes(policy.priority)||!['once','each'].includes(policy.repeat)||!Object.hasOwn(CUES,policy.cue))throw new RangeError('unknown policy option');
 let prev=-1;
 for(const {t,type,id} of inputs){
  if(!Number.isInteger(t)||t<0||t>=end||t<prev||!['watch','trip','ping','clear'].includes(type)||
   (type!=='watch'&&typeof id!=='string'))throw new RangeError('invalid scripted input');
  prev=t;
 }
}
export function planRoute(route,policy){
 validate(policy,route);
 const {end,inputs}=route;
 const music=[],fx=[],log=[],transitions=[{t:0,state:'calm'}],cueHits=[],heard=new Set();
 let queue=[],voice='calm',open=null,i=0,serial=0;
 const lastTrip=new Set();
 function add(t,item){
  if(item.due>=end){log.push({t,kind:'out-of-window',source:item.type,due:item.due,id:item.id});return;}
  queue.push({...item,serial:serial++});
  log.push({t,kind:'queued',source:item.type,due:item.due,id:item.id});
 }
 function cancel(t,match,reason){
  for(const q of queue)if(match(q))log.push({t,kind:reason,source:q.type,id:q.id,due:q.due});
  queue=queue.filter(q=>!match(q));
 }
 for(let t=0;t<end;t++){
  while(i<inputs.length&&inputs[i].t===t){
   const e=inputs[i++];
   log.push({...e,kind:'world'});
   if(e.type==='watch')add(t,{type:'watch',state:'watch',due:boundary(t,policy.watch)});
   else if(e.type==='trip'){
    // A world encounter label is immutable, not a repeatable audio command.
    if(lastTrip.has(e.id)){log.push({t,kind:'stale-encounter',id:e.id});continue;}
    lastTrip.add(e.id);
    cancel(t,q=>q.type==='release','superseded-release');
    if(open!==null)cancel(t,q=>q.id===open,'superseded-encounter');
    open=e.id;add(t,{type:'alarm',state:'alarm',id:e.id,due:boundary(t,policy.alarm)});
   }else if(e.type==='clear'){
    if(e.id!==open){log.push({t,kind:'stale-clear',id:e.id});continue;}
    open=null;cancel(t,q=>q.id===e.id,'canceled-pending');
    for(let k=fx.length-1;k>=0;k--){
     const n=fx[k];if(n.id!==e.id)continue;
     if(n.t>=t){fx.splice(k,1);log.push({t,kind:'canceled-tail',id:e.id});}
     else if(n.t+n.d>t){n.d=t-n.t;log.push({t,kind:'canceled-tail',id:e.id});}
    }
    if(voice==='alarm')add(t,{type:'release',state:'calm',id:e.id,due:boundary(t,policy.release)});
    else log.push({t,kind:'cleared-before-playing',id:e.id});
   }else if(open!==e.id)log.push({t,kind:'stale-cue',id:e.id});
   else add(t,{type:'cue',id:e.id,due:boundary(t,'beat')});
  }
  const due=queue.filter(q=>q.due===t);
  queue=queue.filter(q=>q.due!==t);
  const moves=due.filter(q=>q.state).filter(q=>{
   if(q.type==='alarm'&&q.id!==open)return false;
   if(q.type==='release'&&open!==null)return false;
   return !(q.type==='watch'&&open!==null&&voice==='alarm');
  });
  const rank=q=>policy.priority==='safety'&&q.type==='alarm'?1:0;
  moves.sort((a,b)=>rank(b)-rank(a)||b.serial-a.serial);
  if(moves.length){
   const [win,...lost]=moves;
   for(const q of lost)log.push({t,kind:'conflict-drop',winner:win.type,lost:q.type,id:q.id});
   if(win.state!==voice){voice=win.state;transitions.push({t,state:voice});}
  }
  let slotTaken=false;
  for(const q of due.filter(q=>q.type==='cue')){
   const cue=CUES[policy.cue];
   if(q.id!==open||voice!=='alarm'){log.push({t,kind:'invalid-cue-window',id:q.id});continue;}
   if(slotTaken||(policy.repeat==='once'&&heard.has(q.id))){log.push({t,kind:'repeat-suppressed',id:q.id});continue;}
   if(cue.notes.length===0||t+4>end){log.push({t,kind:cue.notes.length?'out-of-window':'cue-muted',id:q.id});continue;}
   slotTaken=true;heard.add(q.id);cueHits.push({t,id:q.id,choice:policy.cue});
   cue.notes.forEach((pitch,k)=>fx.push({t:t+k*2,pitch,d:2,lane:'cue',wave:cue.wave,id:q.id}));
  }
  if(t%BEAT===0){
   const phase=Math.floor(t/BEAT)%4;
   music.push({t,pitch:phase===0?36:43,d:Math.min(1.25,end-t),lane:'pulse',phase,wave:'sine'});
   music.push({t,pitch:STATES[voice].pitch[phase],d:Math.min(5.75,end-t),lane:'motif',phase,state:voice,wave:'triangle'});
  }
 }
 const notes=[...music,...fx].sort((a,b)=>a.t-b.t||a.lane.localeCompare(b.lane));
 return {id:route.id,end,notes,transitions,cueHits,log};
}
// Instructor evidence ledger, expressed independently of the scheduler's grids and ranks.
const GOAL=freeze({
 a:freeze({end:80,moves:freeze([[0,'calm'],[16,'alarm'],[64,'calm']]),cues:freeze([[16,72,'E1'],[18,75,'E1']]),
  probes:freeze([[16,63],[24,67],[48,63],[64,48]])}),
 b:freeze({end:104,moves:freeze([[0,'calm'],[16,'watch'],[24,'alarm'],[96,'calm']]),cues:freeze([[24,72,'E2'],[26,75,'E2'],[56,72,'E3'],[58,75,'E3']]),
  probes:freeze([[8,52],[16,55],[24,67],[56,67],[64,57],[96,48]])})
});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function assessRoute(trace){
 const want=GOAL[trace?.id];
 if(!want)return {pass:false,checks:[]};
 const notes=trace.notes;
 const check=(key,label,pass)=>({key,label,pass});
 const checks=[
  check('branch','分歧地点与进出状态',same(trace.transitions.map(x=>[x.t,x.state]),want.moves)),
  check('phrase','短句音高、窗口与遭遇归属',same(notes.filter(x=>x.lane==='cue').map(x=>[x.t,x.pitch,x.id]),want.cues)&&notes.filter(x=>x.lane==='cue').every(x=>x.d===2)),
  check('phase','全局拍点与跨状态相位',want.probes.every(([t,p])=>notes.some(n=>n.lane==='motif'&&n.t===t&&n.pitch===p))
   &&same(notes.filter(n=>n.lane==='pulse').map(n=>n.t),Array.from({length:want.end/BEAT},(_,i)=>i*BEAT))),
  check('bounds','音符不越界、同声部无重叠',
    trace.end===want.end&&notes.every(n=>n.t>=0&&n.d>0&&n.t+n.d<=want.end&&
     !notes.some(r=>r!==n&&r.lane===n.lane&&n.t<r.t+r.d&&r.t<n.t+n.d)))
 ];
 return {checks,pass:checks.every(x=>x.pass)};
}
