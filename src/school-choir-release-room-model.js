// Original public-school rehearsal examples. The short unpitched marker
// indicates a scheduled release; it is not a sound of a spoken or sung consonant.
const MARKER_MS=18;
const sections=Object.freeze(['a','b']);
const scopes=Object.freeze(['all','a','b','a-next','b-next']);
const range=(lo,hi)=>Object.freeze(Array.from({length:hi-lo+1},(_,i)=>lo+i));
const notes=(section,rows)=>Object.freeze(rows.map(([atTick,endTick,midi],i)=>Object.freeze({
 id:section+':note:'+i,atTick,endTick,midi,
})));
const part=(id,title,rows,release,closeRange,releaseRange)=>Object.freeze({
 id,title,notes:notes(id,rows),writtenReleaseTick:release,
 closureOptions:range(...closeRange),releaseOptions:range(...releaseRange),
});
const cue=(atTick,endTick,midi)=>Object.freeze({id:'fixed-next-entry',atTick,endTick,midi});
const study=(id,title,meter,tickMs,parts,next)=>Object.freeze({
 id,title,meter,tickMs,pulseTicks:12,totalTicks:60,markerMs:MARKER_MS,sections:Object.freeze(parts),next,scopes,
});
const guide=study('guide','同一拍收尾','4/4',40,[
 part('a','甲声部',[[0,12,67],[12,24,65],[24,48,67]],48,[42,53],[44,56]),
 part('b','乙声部',[[0,12,60],[12,24,62],[24,48,60]],48,[42,53],[44,56]),
],cue(52,56,69));
const transfer=study('transfer','回声后的入口','6/8',45,[
 part('a','甲声部',[[0,8,62],[8,16,65],[16,24,64],[24,44,65]],44,[38,51],[40,54]),
 part('b','乙声部',[[0,12,57],[12,21,60],[21,26,62],[26,48,57]],48,[42,54],[44,55]),
],cue(50,55,72));
function freezeDraft(a,b){
 return Object.freeze({a:Object.freeze({...a}),b:Object.freeze({...b})});
}
const fix=(closureTick,releaseTick)=>({closureTick,releaseTick});
const cases=Object.freeze({
 guide:freezeDraft(fix(44,48),fix(47,48)),
 transfer:freezeDraft(fix(43,44),fix(47,50)),
});
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&
 Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));

export function getStudy(id){return id==='guide'?guide:id==='transfer'?transfer:null;}
export function startingDraft(id){return getStudy(id)?cases[id]:null;}
function validRow(p,row){
 return exact(row,['closureTick','releaseTick'])&&p.closureOptions.includes(row.closureTick)&&
  p.releaseOptions.includes(row.releaseTick)&&row.closureTick>p.notes.at(-1).atTick&&row.closureTick<row.releaseTick;
}
function validDraft(s,draft){
 return exact(draft,sections)&&s.sections.every(p=>validRow(p,draft[p.id]));
}
export function update(id,draft,action){
 const s=getStudy(id);
 if(!s||!validDraft(s,draft)||!exact(action,['type','section','closureTick','releaseTick'])||
  action.type!=='section'||!sections.includes(action.section))return null;
 const {section,closureTick,releaseTick}=action,row=fix(closureTick,releaseTick);
 if(!validRow(s.sections.find(p=>p.id===section),row))return null;
 return freezeDraft(section==='a'?row:draft.a,section==='b'?row:draft.b);
}

export function grade(id,draft){
 const s=getStudy(id);
 if(!s||!validDraft(s,draft))return null;
 const outcomes=s.sections.map(p=>{
  const {closureTick,releaseTick}=draft[p.id],lead=p.writtenReleaseTick-closureTick;
  return [p.id,Object.freeze({vowelWindow:lead===1||lead===2,
   release:releaseTick===p.writtenReleaseTick,
   nextClear:releaseTick*s.tickMs+MARKER_MS<=s.next.atTick*s.tickMs})];
 });
 const topology=draft.b.releaseTick-draft.a.releaseTick===s.sections[1].writtenReleaseTick-s.sections[0].writtenReleaseTick;
 const passed=topology&&outcomes.every(([,row])=>Object.values(row).every(Boolean));
 return Object.freeze({sections:Object.freeze(Object.fromEntries(outcomes)),topology,passed});
}
// Concrete retry instruction; never alters settings or implies a human fault.
export function rehearsalHint(id,draft){
 const g=grade(id,draft);
 if(!g||g.passed)return null;
 for(const [check,reason,scope] of [
  ['nextClear','protect-next-entry',true],['release','follow-written-release',true],['vowelWindow','restore-vowel-span',false],
 ]){
  const section=sections.find(key=>!g.sections[key][check]);
  if(section)return Object.freeze({section,reason,scope:scope?section+'-next':section});
 }
 return null;
}

const pitch=midi=>440*2**((midi-69)/12);
export function auditionPlan(id,draft=null,options={version:'draft',scope:'all'}){
 const s=getStudy(id);
 const {version,scope}=options??{};
 if(!s||!exact(options,['version','scope'])||!['before','draft'].includes(version)||!scopes.includes(scope))return null;
 const source=version==='before'?cases[id]:draft;
 if(!validDraft(s,source))return null;
 const tickMs=s.tickMs,durationMs=s.totalTicks*tickMs,result=[];
 function emit(id,section,role,atTick,endMs,midi,gain,wave,pan){
  const startMs=atTick*tickMs;
  result.push(Object.freeze({id,section,role,atTick,startMs,endMs,durationMs:endMs-startMs,
   midi,hz:midi===null?null:pitch(midi),gain,wave,pan}));
 }
 for(const p of s.sections){
  if(scope!=='all'&&scope!==p.id&&scope!==p.id+'-next')continue;
  const row=source[p.id],pan=p.id==='a'?-.24:.24;
  for(const [i,n] of p.notes.entries()){
   const stop=i===p.notes.length-1?row.closureTick:n.endTick;
   emit(n.id,p.id,'vowel-tone',n.atTick,stop*tickMs,n.midi,.14,'triangle',pan);
  }
  emit(p.id+':release',p.id,'release-marker',row.releaseTick,row.releaseTick*tickMs+MARKER_MS,null,.09,'noise',pan);
 }
 if(scope==='all'||scope.endsWith('-next')){
  const n=s.next;
  emit(n.id,'cue','next-entry',n.atTick,n.endTick*tickMs,n.midi,.13,'sine',0);
 }
 result.sort((a,b)=>a.atTick-b.atTick||a.id.localeCompare(b.id,'en'));
 return Object.freeze({id,version,scope,tickMs,durationMs,events:Object.freeze(result)});
}
