// Two original teacher calls and bounded answer prompts; no student or
// instruction simulation. A/B are authored independently, not generated.
const hard=(id,title,meter,tickMs,barTicks,entries,home,bank,landing,call)=>Object.freeze({
 id,title,meter,tickMs,barTicks,ticks:2*barTicks,countTicks:barTicks,entryOptions:Object.freeze(entries),
 pitchOptions:Object.freeze(bank),home,landing:Object.freeze(landing),lengthOptions:Object.freeze([1,2,3]),
 call:Object.freeze(call.map(Object.freeze))
});
const guides={
 guide:hard('guide','句尾留一口气','4/4',230,8,[8,10],60,[60,62,64,67],[14,16],[[0,2,60],[2,1,64],[4,2,67]]),
 transfer:hard('transfer','换到两拍的答句','6/8',255,6,[6,7],62,[62,65,69,74],[9,12],[[0,1,62],[1,2,65],[3,1,69]]),
};
const exact=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Reflect.ownKeys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const range=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
const ends=n=>n.at+n.length, pc=n=>n%12;
const layers=['a','b'];
const get=id=>id==='guide'||id==='transfer'?guides[id]:null;
function publicStudy(s){const {call,...rest}=s;return Object.freeze(rest);}
const publicCases=Object.freeze({guide:publicStudy(guides.guide),transfer:publicStudy(guides.transfer)});
export const getStudy=id=>get(id)?publicCases[id]:null;
function freeze(d){
 return Object.freeze({entry:d.entry,pool:Object.freeze([...d.pool]),
  answers:Object.freeze(Object.fromEntries(layers.map(k=>[k,Object.freeze(d.answers[k].map(n=>Object.freeze({...n})))])))});
}
export const emptyDraft=id=>get(id)?freeze({entry:null,pool:[],answers:{a:[],b:[]}}):null;
const validPool=(s,v)=>Array.isArray(v)&&v.length<=s.pitchOptions.length&&Reflect.ownKeys(v).length===v.length+1&&
 v.every((n,i)=>Object.hasOwn(v,i)&&s.pitchOptions.includes(n))&&new Set(v).size===v.length;
function goodNote(s,n){
 return exact(n,['at','length','midi'])&&range(n.at,s.barTicks,s.ticks-1)&&s.lengthOptions.includes(n.length)&&ends(n)<=s.ticks&&s.pitchOptions.includes(n.midi);
}
function goodAnswer(s,a){
 return Array.isArray(a)&&a.length<=8&&Reflect.ownKeys(a).length===a.length+1&&
  a.every((n,i)=>Object.hasOwn(a,i)&&goodNote(s,n)&&(i===0||ends(a[i-1])<=n.at));
}
function valid(s,d){
 return exact(d,['entry','pool','answers'])&&(d.entry===null||s.entryOptions.includes(d.entry))&&
  validPool(s,d.pool)&&exact(d.answers,layers)&&layers.every(k=>goodAnswer(s,d.answers[k]));
}
export function update(id,draft,action){
 const s=get(id);if(!s||!valid(s,draft))return null;
 if(action?.type==='entry'&&exact(action,['type','value'])&&(action.value===null||s.entryOptions.includes(action.value)))return freeze({...draft,entry:action.value});
 if(action?.type==='pool'&&exact(action,['type','pitches'])&&validPool(s,action.pitches))return freeze({...draft,pool:[...action.pitches].sort((a,b)=>a-b)});
 const k=action?.answer;if(!layers.includes(k))return null;
 if(action.type==='erase'&&exact(action,['type','answer','at'])&&range(action.at,s.barTicks,s.ticks-1))
  return freeze({...draft,answers:{...draft.answers,[k]:draft.answers[k].filter(n=>n.at!==action.at)}});
 if(action.type==='put'&&exact(action,['type','answer','at','length','midi'])){
  const {at,length,midi}=action,n={at,length,midi};
  const next=draft.answers[k].filter(x=>x.at!==at).concat(n).sort((a,b)=>a.at-b.at);
  if(!goodAnswer(s,next))return null;
  return freeze({...draft,answers:{...draft.answers,[k]:next}});
 }
 return null;
}
export function getCue(id,draft){
 const s=get(id);if(!s||!valid(s,draft))return null;
 return Object.freeze({entry:draft.entry,offered:Object.freeze([...draft.pool]),home:s.home,landing:s.landing});
}
export function grade(id,draft){
 const s=get(id);if(!s||!valid(s,draft))return null;
 const complete=draft.entry!==null&&draft.pool.length>0&&layers.every(k=>draft.answers[k].length>0);
 const openPrompt=draft.pool.includes(s.home)&&new Set(draft.pool.map(pc).filter(p=>p!==pc(s.home))).size>=2;
 function score(a){
  const z=a.at(-1),entry=a[0]?.at===draft.entry,palette=a.every(n=>draft.pool.includes(n.midi));
  const landing=z?.at===s.landing[0]&&ends(z)===s.landing[1]&&z.midi===s.home;
  const form=a.length>=2&&a.length<=4&&a.slice(0,-1).some(n=>pc(n.midi)!==pc(s.home));
  return Object.freeze({entry,palette,landing,form,passed:entry&&palette&&landing&&form});
 }
 const a=score(draft.answers.a),b=score(draft.answers.b);
 const tag=part=>part.filter(n=>n.at<s.landing[0]).map(n=>n.at+'/'+n.midi).join(',');
 const different=tag(draft.answers.a)!==tag(draft.answers.b);
 return Object.freeze({complete,openPrompt,a,b,different,passed:complete&&openPrompt&&a.passed&&b.passed&&different});
}
export function auditionPlan(id,draft=null,scope='call'){
 const s=get(id);if(!s||!['call',...layers].includes(scope)||scope!=='call'&&!valid(s,draft))return null;
 const countMs=s.countTicks*s.tickMs,durationMs=countMs+s.ticks*s.tickMs+140,events=[];
 const set=(role,at,length,midi)=>{
  const begin=countMs+at*s.tickMs,end=begin+(role==='count'?45:length*s.tickMs);
  events.push(Object.freeze({id:role+':'+at,role,atTick:at,midi,hz:440*2**((midi-69)/12),startMs:begin,endMs:end,durationMs:end-begin,
   gain:role==='count'?.06:.16,wave:role==='count'?'sine':'triangle'}));
 };
 for(let i=-s.countTicks;i<0;i+=s.meter==='4/4'?2:3)set('count',i,0,84);
 for(const [at,length,midi] of s.call)set('call',at,length,midi);
 if(scope!=='call')for(const n of draft.answers[scope])set('answer',n.at,n.length,n.midi);
 return Object.freeze({id,scope,durationMs,countMs,events:Object.freeze(events)});
}
