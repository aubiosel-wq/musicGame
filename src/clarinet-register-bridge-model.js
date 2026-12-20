// Selected Boehm B-flat configurations, not a universal fingering library.
// Yamaha's chart supplies the paired states; UNSW reports written and sounding
// pitch separately. Original timing, score and synthetic air gate are local.
const bodies=Object.freeze([
 ['e-a','E / B 组 A',52,71],['e-b','E / B 组 B',52,71],
 ['f-a','F / C 组 A',53,72],['f-b','F / C 组 B',53,72],
 ['throat-a','喉音 A 组',69,70],
].map(([id,label,off,on])=>Object.freeze({id,label,off,on})));
const bodyMap=new Map(bodies.map(body=>[body.id,body]));
const scopes=Object.freeze(['all','clarinet','band']);
const shapes=Object.freeze(['continuous','split']);
const range=(from,to)=>Object.freeze(Array.from({length:to-from+1},(_,i)=>from+i));
const scoreRow=(id,atTick,endTick,writtenMidi)=>Object.freeze({id,atTick,endTick,writtenMidi,concertMidi:writtenMidi-2});
const bandRow=([id,role,atTick,endTick,midi])=>Object.freeze({id,role,atTick,endTick,midi});
const freezeStudy=(id,title,meter,tickMs,pulseTicks,startTick,switchTick,endTick,written,band)=>Object.freeze({
 id,title,meter,tickMs,totalTicks:12,pulseTicks,air:Object.freeze({startTick,endTick}),switchTick,scopes,bodies,
 editTicks:range(startTick+1,endTick-1),
 score:Object.freeze([scoreRow('first',startTick,switchTick,written[0]),scoreRow('second',switchTick,endTick,written[1])]),
 band:Object.freeze(band.map(bandRow)),
});
const guide=freezeStudy('guide','隔离一个键','4/4',250,2,0,4,8,[52,71],[
 ['band-first','band',0,4,50],['band-second','band',4,8,57],['fixed-next','cue',9,11,62],
]);
const transfer=freezeStudy('transfer','把换区带回合奏','6/8',210,3,1,3,6,[70,72],[
 ['band-first','band',0,3,58],['band-second','band',3,6,65],['fixed-next','cue',7,9,62],
]);
const bodyMove=(atTick,body)=>Object.freeze({atTick,body});
const registerMove=(atTick,active)=>Object.freeze({atTick,active});
function freezeDraft({startBody,startRegister,bodyChange,registerChange,articulation}){
 return Object.freeze({startBody,startRegister,bodyChange:bodyChange&&bodyMove(bodyChange.atTick,bodyChange.body),
  registerChange:registerChange&&registerMove(registerChange.atTick,registerChange.active),articulation});
}
const starts=Object.freeze({
 guide:freezeDraft({startBody:'e-a',startRegister:false,bodyChange:null,registerChange:registerMove(5,true),articulation:'continuous'}),
 transfer:freezeDraft({startBody:'throat-a',startRegister:true,bodyChange:null,registerChange:registerMove(3,true),articulation:'continuous'}),
});
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const validBody=id=>bodyMap.has(id);
const validRegister=v=>typeof v==='boolean';
const bodyOk=(s,b)=>b===null||(exact(b,['atTick','body'])&&s.editTicks.includes(b.atTick)&&validBody(b.body));
const registerOk=(s,r)=>r===null||(exact(r,['atTick','active'])&&s.editTicks.includes(r.atTick)&&validRegister(r.active));
function validDraft(s,d){
 return exact(d,['startBody','startRegister','bodyChange','registerChange','articulation'])&&validBody(d.startBody)&&
  validRegister(d.startRegister)&&bodyOk(s,d.bodyChange)&&registerOk(s,d.registerChange)&&shapes.includes(d.articulation);
}
const frequency=midi=>440*2**((midi-69)/12);

export function getStudy(id){return id==='guide'?guide:id==='transfer'?transfer:null;}
export function startingDraft(id){return getStudy(id)?starts[id]:null;}
export function update(id,draft,action){
 const s=getStudy(id);
 if(!s||!validDraft(s,draft))return null;
 let next;
 if(action?.type==='start'&&exact(action,['type','body','register']))
  next={...draft,startBody:action.body,startRegister:action.register};
 else if(action?.type==='body'&&exact(action,['type','atTick','body']))
  next={...draft,bodyChange:action.atTick===null&&action.body===null?null:bodyMove(action.atTick,action.body)};
 else if(action?.type==='register'&&exact(action,['type','atTick','active']))
  next={...draft,registerChange:action.atTick===null&&action.active===null?null:registerMove(action.atTick,action.active)};
 else if(action?.type==='articulation'&&exact(action,['type','value']))
  next={...draft,articulation:action.value};
 return next&&validDraft(s,next)?freezeDraft(next):null;
}

function timeline(s,d){
 const {air:{startTick,endTick},tickMs}=s;
 return Array.from({length:endTick-startTick},(_,i)=>{
  const atTick=startTick+i,body=d.bodyChange&&atTick>=d.bodyChange.atTick?d.bodyChange.body:d.startBody;
  const register=d.registerChange&&atTick>=d.registerChange.atTick?d.registerChange.active:d.startRegister;
  const state=bodyMap.get(body),writtenMidi=register?state.on:state.off,midi=writtenMidi-2;
  return {atTick,atMs:atTick*tickMs,body,register,writtenMidi,midi,hz:frequency(midi)};
 });
}
export function grade(id,draft){
 const s=getStudy(id);
 if(!s||!validDraft(s,draft))return null;
 const states=timeline(s,draft),first=states[0],last=states.at(-1);
 const before=first.writtenMidi===s.score[0].writtenMidi,after=last.writtenMidi===s.score[1].writtenMidi;
 const timing=states.every(x=>x.writtenMidi===s.score[x.atTick<s.switchTick?0:1].writtenMidi);
 const mechanism=id==='guide'?
  first.body.startsWith('e-')&&!first.register&&last.register&&states.every(x=>x.body===first.body):
  first.body==='throat-a'&&last.body.startsWith('f-')&&states.every(x=>x.register);
 const articulation=draft.articulation==='continuous';
 return Object.freeze({before,after,timing,mechanism,articulation,passed:before&&after&&timing&&mechanism&&articulation});
}

export function auditionPlan(id,draft=null,options={version:'draft',scope:'all'}){
 const s=getStudy(id),{version,scope}=options??{};
 if(!s||!exact(options,['version','scope'])||!['before','draft'].includes(version)||!scopes.includes(scope))return null;
 const source=version==='before'?starts[id]:draft;
 if(!validDraft(s,source))return null;
 const {tickMs,air,switchTick}=s,events=[],stateSteps=[];
 function add(id,role,startMs,endMs,midi,writtenMidi,gain,wave,pan,steps){
  events.push(Object.freeze({id,role,startMs,endMs,durationMs:endMs-startMs,midi,hz:frequency(midi),writtenMidi,gain,wave,pan,steps:Object.freeze(steps)}));
 }
 if(scope!=='band'){
  const states=timeline(s,source),byPitch=states.filter((x,i)=>!i||x.midi!==states[i-1].midi);
  stateSteps.push(...states.filter((x,i)=>!i||x.body!==states[i-1].body||x.register!==states[i-1].register).map(Object.freeze));
  const start=air.startTick*tickMs,end=air.endTick*tickMs,shift=switchTick*tickMs;
  const spans=source.articulation==='continuous'?[[start,end]]:[[start,shift-tickMs/4],[shift,end]];
  for(const [i,[lo,hi]] of spans.entries()){
   const first=states.findLast(x=>x.atMs<=lo);
   const steps=[{...first,atMs:lo},...byPitch.filter(x=>lo<x.atMs&&x.atMs<hi)]
    .map(({atMs,hz,midi,writtenMidi})=>Object.freeze({atMs,hz,midi,writtenMidi}));
   add('clarinet:'+i,'clarinet',lo,hi,first.midi,first.writtenMidi,.16,'triangle',-.24,steps);
  }
 }
 if(scope!=='clarinet'){
  for(const row of s.band)add(row.id,row.role,row.atTick*tickMs,row.endTick*tickMs,row.midi,null,.12,'sine',.26,[]);
 }
 events.sort((a,b)=>a.startMs-b.startMs||a.id.localeCompare(b.id,'en'));
 return Object.freeze({id,version,scope,tickMs,durationMs:s.totalTicks*tickMs,events:Object.freeze(events),stateSteps:Object.freeze(stateSteps)});
}
