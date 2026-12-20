// Silent schematic of the cited B-flat soprano examples, not a fingering table or acoustic model.
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
const STEPS=['s1','s2','s3','s4','s5'], KINDS=['keep','switch','close'];
const routes=[{id:'body',label:'只开管身孔'},{id:'bocal',label:'只开吹口端孔'},
 {id:'off',label:'两个都关'},{id:'both',label:'两个都开'}];
const witnesses=[{id:'keep',label:'保持开启位置'},{id:'switch',label:'更换开启位置'},
 {id:'close',label:'停止联动、两孔关闭'}];
const octavePairs=[{lower:'G4',upper:'G5',semitones:12},{lower:'A4',upper:'A5',semitones:12}];
const source={title:'UNSW Music Acoustics · 高音萨克斯的八度孔',
 url:'https://www.phys.unsw.edu.au/jw/saxacoustics.html',logicUrl:'https://www.phys.unsw.edu.au/music/saxlogic.html'};
function make(id,title,rows){
 return {id,title,
  brief:'根据给定的八度键与 G 键（左手第三指）状态写下孔位预测。这些是引用示例的写谱参照；松开八度键时不推断实际发声。',
  steps:rows.map(([written,octaveDown,gDown],i)=>({id:STEPS[i],written,octaveDown,gDown})),
  octavePairs,routes,witnesses,source};
}
const CASES=freeze({
 guide:make('guide','导练 · 上行的联动检查',[
  ['G5',false,true],['G5',true,true],['G♯5',true,true],['A5',true,false],['A5',false,false]
 ]),
 transfer:make('transfer','迁移 · 下行的联动检查',[
  ['B5',true,false],['A5',true,false],['G♯5',true,true],['D5',true,true],['D5',false,true]
 ])
});
export const getStudy=id=>typeof id==='string'&&Object.hasOwn(CASES,id)?CASES[id]:null;
export function experiment(octaveDown,gDown){
 if(typeof octaveDown!=='boolean'||typeof gDown!=='boolean')return null;
 const bodyOpen=octaveDown&&gDown,bocalOpen=octaveDown&&!gDown;
 return freeze({octaveDown,gDown,bodyOpen,bocalOpen,route:bodyOpen?'body':bocalOpen?'bocal':'off'});
}
const owned=new WeakSet();
function wrap(d){freeze(d);owned.add(d);return d;}
const same=(id,d)=>owned.has(d)&&d.caseId===id;
export function emptyDraft(id){
 return getStudy(id)?wrap({caseId:id,routes:Object.fromEntries(STEPS.map(k=>[k,null])),keep:null,switch:null,close:null}):null;
}
function shape(a,keys){
 if(!a||typeof a!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(a)))return false;
 const p=Object.getOwnPropertyDescriptors(a);
 return Reflect.ownKeys(p).length===keys.length&&keys.every(k=>Object.hasOwn(p,k)&&Object.hasOwn(p[k],'value'));
}
export function update(id,d,a){
 if(!same(id,d)||!a||!Object.hasOwn(a,'type'))return null;
 const type=Object.getOwnPropertyDescriptor(a,'type').value;
 if(type==='route'){
  if(!shape(a,['type','step','value']))return null;
  const {step,value}=a;
  if(!STEPS.includes(step)||(value!==null&&!routes.some(r=>r.id===value)))return null;
  return d.routes[step]===value?d:wrap({...d,routes:{...d.routes,[step]:value}});
 }
 if(!KINDS.includes(type)||!shape(a,['type','value']))return null;
 const {value}=a;
 if(value!==null&&!STEPS.includes(value))return null;
 return d[type]===value?d:wrap({...d,[type]:value});
}
function change(a,b,first){
 if(b===null)return 'unfilled';
 if(b==='both'||a==='both')return 'conflict';
 if(first)return 'initial';
 if(a===null)return 'unfilled';
 if(a==='off')return b==='off'?'idle':'open';
 return b==='off'?'close':a===b?'keep':'switch';
}
export function draftTrace(id,d){
 return same(id,d)?freeze(STEPS.map((key,i)=>({id:key,route:d.routes[key],
  change:change(i?d.routes[STEPS[i-1]]:null,d.routes[key],i===0)}))):null;
}
export function grade(id,d){
 if(!same(id,d))return null;
 const s=getStudy(id);
 const actual=s.steps.map(t=>experiment(t.octaveDown,t.gDown).route);
 const routes=Object.fromEntries(STEPS.map((k,i)=>[k,d.routes[k]===actual[i]]));
 const routeCorrect=STEPS.every(k=>routes[k]);
 const complete=STEPS.every(k=>d.routes[k]!==null)&&KINDS.every(k=>d[k]!==null);
 function proof(kind){
  const i=STEPS.indexOf(d[kind]);
  if(i<1||!routes[STEPS[i-1]]||!routes[STEPS[i]])return false;
  const before=s.steps[i-1],after=s.steps[i];
  const held=before.octaveDown&&after.octaveDown,released=before.octaveDown&&!after.octaveDown;
  return (kind==='close'?released:held)&&change(actual[i-1],actual[i],false)===kind;
 }
 const keep=proof('keep'),swap=proof('switch'),close=proof('close');
 return freeze({complete,routes,routeCorrect,keep,switch:swap,close,passed:complete&&routeCorrect&&keep&&swap&&close});
}
