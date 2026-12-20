// Contract-based recovery of the M340 teaching model; not an original-byte recovery.
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const own=(value,key)=>Object.hasOwn(value,key);
const compare=(a,b)=>a<b?-1:a>b?1:0;
const divisions=['great','swell','pedal'];
const stop=(id,label,division,offset)=>({id,label,division,offset});
const stops=[
  stop('g8','主键盘 8′','great',0),stop('g4','主键盘 4′','great',12),
  stop('s8','表情键盘 8′','swell',0),stop('s4','表情键盘 4′','swell',12),
  stop('p16','踏板 16′','pedal',-12),stop('p8','踏板 8′','pedal',0)
];
const coupler=(id,label,donor,trigger)=>({id,label,donor,trigger});
const couplers=[
  coupler('sg','表情键盘 → 主键盘','swell','great'),
  coupler('gp','主键盘 → 踏板','great','pedal'),
  coupler('sp','表情键盘 → 踏板','swell','pedal')
];
const source={
  undergrad:'https://sfcm.edu/study/majors/keyboard/organ/curriculum-organ-undergraduates',
  mechanism:'https://organ.byu.edu/organtutor/organ_registration/non-speaking_stops/couplers/page2.htm',
  pitches:'https://www.organ.byu.edu/2022OrganWorkshopHandouts.pdf#page=57'
};
const key=(id,division,midi,start,end)=>({id,division,midi,start,end});
function study(id,title,brief,tickMs,keys,target,donor){
  return {id,title,brief,tickMs,ticks:12,keys,stops,couplers,diagnostic:{target,donor},source};
}
const studies=freeze({
  guide:study('guide','导练 · 主键盘与高音管列','在主键盘的音上保留本组 8′，用另一组的 4′ 提供高音。只撤下被探测的音栓，比较改变的音和保留的音。',160,
    [key('k1','great',60,0,4),key('k2','great',62,6,10),key('k3','swell',65,3,7)],'great','s4'),
  held:study('held','迁移 · 踏板联键与保留低音','在踏板保留本组 16′ 低音，用手键盘的 8′ 提供另一个音。只撤下被探测的音栓，判断消失的音是不是通过联键借来的。',190,
    [key('k1','pedal',48,0,4),key('k2','pedal',43,6,10),key('k3','great',64,3,7)],'pedal','g8')
});
const expected={
  guide:{stops:['g8','s4'],couplers:['sg']},
  held:{stops:['p16','g8'],couplers:['gp']}
};
export const getStudy=id=>typeof id==='string'&&own(studies,id)?studies[id]:null;
const data=(value,name)=>{const d=Object.getOwnPropertyDescriptor(value,name);return d&&own(d,'value');};
const exact=(value,names)=>value!==null&&typeof value==='object'&&
  (Object.getPrototypeOf(value)===null||Object.getPrototypeOf(value)===Object.prototype)&&
  Reflect.ownKeys(value).length===names.length&&names.every(name=>data(value,name));
function list(value,limit){
  if(!Array.isArray(value)||Object.getPrototypeOf(value)!==Array.prototype)return false;
  if(value.length>limit||Reflect.ownKeys(value).length!==value.length+1)return false;
  for(let i=0;i<value.length;i++)if(!data(value,String(i)))return false;
  return true;
}
const oneOf=(entries,id)=>typeof id==='string'&&entries.some(entry=>entry.id===id);
const enabled=(value,entries)=>list(value,entries.length)&&value.every(id=>oneOf(entries,id))&&new Set(value).size===value.length;
const midiOK=value=>Number.isInteger(value)&&value>=0&&value<=127;
const valid=(s,d)=>s&&exact(d,['caseId','stops','couplers','probe','key','midi'])&&d.caseId===s.id&&
  enabled(d.stops,s.stops)&&enabled(d.couplers,s.couplers)&&
  (d.probe===null||oneOf(s.stops,d.probe))&&(d.key===null||oneOf(s.keys,d.key))&&
  (d.midi===null||midiOK(d.midi));
export function emptyDraft(id){
  return getStudy(id)?freeze({caseId:id,stops:[],couplers:[],probe:null,key:null,midi:null}):null;
}
export function update(id,d,action){
  const s=getStudy(id);
  if(!valid(s,d))return null;
  const snapshot=()=>({...d,stops:[...d.stops],couplers:[...d.couplers]});
  if(exact(action,['type','id','value'])&&typeof action.value==='boolean'){
    const name=action.type==='stop'?'stops':action.type==='coupler'?'couplers':null;
    if(!name||!oneOf(s[name],action.id))return null;
    const selected=new Set(d[name]);
    if(action.value)selected.add(action.id);else selected.delete(action.id);
    return freeze({...snapshot(),[name]:s[name].map(x=>x.id).filter(x=>selected.has(x))});
  }
  if(!exact(action,['type','value']))return null;
  const {type,value}=action;
  if(type==='probe'&&(value===null||oneOf(s.stops,value))||
    type==='key'&&(value===null||oneOf(s.keys,value))||
    type==='midi'&&(value===null||midiOK(value)))return freeze({...snapshot(),[type]:value===0?0:value});
  return null;
}
const scopes=['mix','target','isolated'];
const onset=80,tail=80,gain=.08,attackMs=20,releaseMs=30;
function canonicalKeys(s,keys){
  if(!list(keys,256)||!keys.every(k=>exact(k,['id','division','midi','start','end'])&&
    typeof k.id==='string'&&k.id.length>0&&k.id.length<=128&&divisions.includes(k.division)&&
    midiOK(k.midi)&&Number.isSafeInteger(k.start)&&Number.isSafeInteger(k.end)&&
    k.start>=0&&k.end>k.start&&k.end<=s.ticks))return false;
  return new Set(keys.map(k=>k.id)).size===keys.length;
}
function routed(s,d,keys,scope){
  const active=s.stops.filter(stop=>d.stops.includes(stop.id)&&(scope!=='isolated'||stop.id!==d.probe));
  const links=s.couplers.filter(link=>d.couplers.includes(link.id));
  const pipes=new Map();
  for(const k of keys){
    if(scope!=='mix'&&k.division!==s.diagnostic.target)continue;
    const address=new Set([k.division,...links.filter(link=>link.trigger===k.division).map(link=>link.donor)]);
    for(const stop of active){
      if(!address.has(stop.division))continue;
      const midi=k.midi+stop.offset;
      if(!midiOK(midi))continue;
      const name=stop.id+':'+midi;
      if(!pipes.has(name))pipes.set(name,{stop,midi,intervals:[]});
      pipes.get(name).intervals.push({id:k.id,start:k.start,end:k.end});
    }
  }
  const events=[];
  for(const {stop,midi,intervals} of pipes.values()){
    intervals.sort((a,b)=>a.start-b.start||a.end-b.end||compare(a.id,b.id));
    let merged=null;
    const emit=()=>{
      if(!merged)return;
      events.push({stopId:stop.id,division:stop.division,keys:[...merged.keys].sort(compare),midi,
        hz:440*2**((midi-69)/12),atMs:onset+merged.start*s.tickMs,endMs:onset+merged.end*s.tickMs,
        gain,attackMs,releaseMs,wave:'sine'});
    };
    for(const x of intervals){
      if(merged&&x.start<merged.end){
        merged.end=Math.max(merged.end,x.end);
        merged.keys.add(x.id);
      }else{
        emit();
        merged={start:x.start,end:x.end,keys:new Set([x.id])};
      }
    }
    emit();
  }
  return events.sort((a,b)=>a.atMs-b.atMs||a.midi-b.midi||a.endMs-b.endMs||compare(a.stopId,b.stopId));
}
export function routeKeys(id,d,keys,scope='mix'){
  const s=getStudy(id);
  if(!valid(s,d)||!scopes.includes(scope)||scope==='isolated'&&d.probe===null||!canonicalKeys(s,keys))return null;
  return freeze({caseId:id,scope,durationMs:onset+s.ticks*s.tickMs+tail,events:routed(s,d,keys,scope)});
}
export function auditionPlan(id,d,scope='mix'){
  return routeKeys(id,d,getStudy(id)?.keys,scope);
}
const pitchEvent=e=>JSON.stringify([e.midi,e.atMs,e.endMs]);
const rankEvent=e=>JSON.stringify([e.stopId,e.midi,e.atMs,e.endMs,e.keys]);
const same=(a,b,identify)=>JSON.stringify(a.map(identify).sort())===JSON.stringify(b.map(identify).sort());
export function grade(id,d){
  const s=getStudy(id);
  if(!valid(s,d))return null;
  const ideal={...d,...expected[id],probe:s.diagnostic.donor};
  const correct=routed(s,ideal,s.keys,'target'),normal=routed(s,d,s.keys,'target');
  const isolated=d.probe===null?null:routed(s,d,s.keys,'isolated');
  const complete=d.probe!==null&&d.key!==null&&d.midi!==null;
  const base=same(normal,correct,pitchEvent),routing=same(normal,correct,rankEvent),donor=d.probe===s.diagnostic.donor;
  const selected=e=>e.keys.includes(d.key)&&e.midi===d.midi;
  const loss=!!isolated&&normal.some(e=>e.stopId===d.probe&&selected(e))&&!isolated.some(selected);
  const expectedSurvivors=correct.filter(e=>e.stopId!==s.diagnostic.donor);
  const preserved=!!isolated&&same(isolated,expectedSurvivors,rankEvent);
  return freeze({complete,base,routing,donor,loss,preserved,passed:complete&&base&&routing&&donor&&loss&&preserved});
}
