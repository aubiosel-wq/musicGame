// An original invented comparison, not recordings, instrument construction, or repair.
// Institutional context only: https://www.geidai.ac.jp/department/music/traditional_japanese_music
// Known lowest-string contact in one example:
// https://koizumi.geidai.ac.jp/asia/jp/japan/shami_kamiraku/002208.html
// Time/frequency context from the authors' study; no measured values imported:
// https://www.jstage.jst.go.jp/article/jsmemecj/2012/0/2012__J027021-1/_pdf/-char/ja#page=2
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const hz = midi => 440 * 2 ** ((midi-69)/12);
const cards=freeze(['A','B','C'].map(id=>({id,label:'样本 '+id})));
const scopes=freeze([{id:'mix',label:'合听'},{id:'core',label:'只听基音'},{id:'color',label:'只听附加成分'}]);
const pitches=rows=>rows.map(([id,label,midi])=>({id,label,hz:hz(midi)}));
const timing=(id,label,fromMs,toMs)=>({id,label,fromMs,toMs});
const source={
  guide:{
    title:'导练 · 相同开头，不同后段',midi:53,pitch:'f3',map:{A:'base',B:'late',C:'bright'},
    pitches:pitches([['e3','E3',52],['f3','F3',53],['fs3','F♯3',54]]),
    on:140,coreEnd:1110,durationMs:1460,early:[140,215],late:[450,790],tails:[[278,915],[300,940]],
  },
  transfer:{
    title:'迁移 · 换基音和样本次序',midi:57,pitch:'a3',map:{A:'bright',B:'base',C:'late'},
    pitches:pitches([['ab3','A♭3',56],['a3','A3',57],['bb3','B♭3',58]]),
    on:190,coreEnd:1220,durationMs:1540,early:[190,278],late:[530,880],tails:[[352,1020],[375,1050]],
  },
};
const model=freeze(Object.fromEntries(Object.entries(source).map(([id,p])=>[id,{
  ...p,
  public:{
   id,title:p.title,durationMs:p.durationMs,cards,pitches:p.pitches,scopes,
   windows:[timing('early','拨击开头',...p.early),timing('late','后段窗口',...p.late),
    timing('whole','整段（同时包含开头与后段）',0,p.durationMs)],
  },
}])));
const lookup=id=>typeof id==='string'&&Object.hasOwn(model,id)?model[id]:null;
export const getStudy=id=>lookup(id)?.public??null;
const branded=new WeakSet();
const create=d=>{freeze(d);branded.add(d);return d;};
const same=(id,d)=>branded.has(d)&&d.caseId===id;
export const emptyDraft=id=>lookup(id)?create({caseId:id,pitch:null,lateCard:null,earlyCard:null,witnessWindow:null}):null;
const fields=['pitch','lateCard','earlyCard','witnessWindow'];
export function update(id,d,a) {
  const s=getStudy(id);
  if(!s||!same(id,d)||!a||typeof a!=='object'
     ||(Object.getPrototypeOf(a)!==Object.prototype&&Object.getPrototypeOf(a)!==null)
     ||Reflect.ownKeys(a).length!==2||!Object.hasOwn(a,'type')||!Object.hasOwn(a,'value')
     ||!fields.includes(a.type))return null;
  const {type,value}=a;
  const allowed=type==='pitch'?s.pitches:type==='witnessWindow'?s.windows:s.cards;
  if(value!==null&&!allowed.some(x=>x.id===value))return null;
  return d[type]===value?d:create({...d,[type]:value});
}
const event=(role,atMs,endMs,hz,gain,floorGain,attackMs,releaseMs)=>({
  role,atMs,endMs,hz,gain,floorGain,attackMs,releaseMs,wave:'sine',
});
function strikes(p,f0,scale) {
  return [
    event('strike',p.on,p.on+80,f0*4.83,.029*scale,.002*scale,3,38),
    event('strike',p.on+6,p.on+94,f0*7.37,.018*scale,.0015*scale,4,34),
  ];
}
function tails(p,f0) {
  return [
    event('tail',...p.tails[0],f0*6.37,.030,.008,50,130),
    event('tail',...p.tails[1],f0*8.21,.019,.005,60,135),
  ];
}
export function auditionPlan(id,card,scope='mix') {
  const p=lookup(id);
  if(!p||typeof card!=='string'||!Object.hasOwn(p.map,card)||!scopes.some(s=>s.id===scope))return null;
  const mode=p.map[card], f0=hz(p.midi);
  const core=event('core',p.on,p.coreEnd,f0,.110,.024,7,140);
  const color=[...strikes(p,f0,mode==='bright'?2:1),...(mode==='late'?tails(p,f0):[])];
  const events=scope==='core'?[core]:scope==='color'?color:[core,...color];
  return freeze({id,card,scope,durationMs:p.durationMs,events});
}
export function referencePlan(id,pitchId) {
  const p=lookup(id),chosen=p?.pitches.find(q=>q.id===pitchId);
  if(!p||!chosen)return null;
  return freeze({id,card:null,scope:'reference',pitchId,durationMs:p.durationMs,
   events:[event('reference',p.on,p.on+580,chosen.hz,.08,.074,12,50)]});
}
export function grade(id,d) {
  const p=lookup(id);
  if(!p||!same(id,d))return null;
  const complete=fields.every(key=>d[key]!==null);
  const pitch=d.pitch===p.pitch;
  const lateCard=p.map[d.lateCard]==='late';
  const earlyCard=p.map[d.earlyCard]==='bright';
  const witnessWindow=d.witnessWindow==='late';
  return freeze({complete,pitch,lateCard,earlyCard,witnessWindow,
   passed:complete&&pitch&&lateCard&&earlyCard&&witnessWindow});
}
