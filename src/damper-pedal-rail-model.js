const f=Object.freeze;
const pclass=n=>(n%12+12)%12;
const score=entries=>f(entries.map(([id,midi,on,up])=>f({id,midi,on,up})));
const harmony=(at,label,pcs)=>f({at,label,pcs:f(pcs)});
const goal=(id,target)=>f({id,target});
const fixture=data=>f({...data,sections:f(data.sections),goals:f(data.goals)});
export const CASES=f({
 guide:fixture({
  id:'guide',title:'玻璃灯盒',tempo:92,end:32,
  notes:score([['c',48,0,2],['e',64,0,3],['g',67,1,3],['bridge',72,5,13],['f',53,12,14],['a',69,12,15],['c2',60,13,16],['a2',69,18,19]]),
  sections:[harmony(0,'C 大调主和弦',[0,4,7]),harmony(12,'F 大三和弦',[5,9,0]),harmony(24,'原谱留白',[])],
  goals:[goal('c',10),goal('f',21)],
 }),
 transfer:fixture({
  id:'transfer',title:'夜径回声',tempo:108,end:36,
  notes:score([['d',50,0,2],['f',65,1,3],['a',57,1,3],['bridge',69,6,11],['low-a',45,9,11],['cis',61,9,12],['g',67,10,13],
   ['e',64,14,17],['bridge2',57,16,21],['d2',50,19,22],['f2',65,19,23],['a2',69,20,23],['f3',65,24,26],['d3',62,26,28]]),
  sections:[harmony(0,'D 小三和弦',[2,5,9]),harmony(9,'A 属七和弦',[9,1,4,7]),harmony(19,'D 小三和弦',[2,5,9]),harmony(31,'原谱留白',[])],
  goals:[goal('d',8),goal('low-a',17),goal('d2',28)],
 }),
});
export const GUIDE=f([f({tick:1,down:true}),f({tick:11,down:false}),f({tick:13,down:true}),f({tick:22,down:false})]);
export const noteName=m=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][pclass(m)]+(Math.floor(m/12)-1);
export function change(c,draft,tick,value){
 if(!Number.isInteger(tick)||tick<0||tick>c.end||!(value===null||typeof value==='boolean'))return draft;
 return draft.filter(m=>m.tick!==tick).concat(value===null?[]:{tick,down:value}).sort((a,b)=>a.tick-b.tick);
}
export function intervals(c,draft){
 const markers=Array.isArray(draft)?[...draft]:[];
 const bad=[],spans=[];
 let down=false,start=null,prior=-1;
 for(const m of markers){
  if(!m||!Number.isInteger(m.tick)||m.tick<0||m.tick>c.end||m.tick<=prior||typeof m.down!=='boolean'){
   bad.push({type:'invalid',tick:m?.tick??0});continue;
  }
  prior=m.tick;
  if(m.down===down){bad.push({type:'redundant',tick:m.tick});continue;}
  down=m.down;
  if(down)start=m.tick;
  else{spans.push({from:start,to:m.tick});start=null;}
 }
 if(down){spans.push({from:start,to:c.end});bad.push({type:'unreleased',tick:c.end});}
 return {spans,bad,valid:Array.isArray(draft)&&bad.length===0};
}
export function realize(c,draft){
 const pedal=intervals(c,draft);
 const events=c.notes.map((note,i)=>{
  // A marker at the key-up instant acts first. Press catches a just-released key;
  // a release at that same tick does not extend it. Later presses cannot revive it.
  const capture=pedal.spans.find(p=>p.from<=note.up&&note.up<p.to);
  const next=c.notes.slice(i+1).find(n=>n.midi===note.midi&&n.on>note.on)?.on??c.end;
  const end=Math.min(next,capture?.to??note.up);
  return {...note,end,keyEnds:Math.min(next,note.up),tail:end>note.up,latchTo:capture?.to??null};
 });
 return {events,pedal};
}
export function assess(c,draft){
 const {events,pedal}=realize(c,draft);
 const misses=c.goals.flatMap(g=>{const n=events.find(n=>n.id===g.id);return n.end<g.target?[{id:n.id,tick:g.target,end:n.end,midi:n.midi}]:[];});
 const residue=c.sections.slice(1).flatMap(section=>events.filter(n=>n.on<section.at&&n.end>section.at&&
    !section.pcs.includes(pclass(n.midi))).map(n=>({id:n.id,tick:section.at,end:n.end,midi:n.midi,silence:section.pcs.length===0})));
 return {pass:pedal.valid&&misses.length===0&&residue.length===0,pedalValid:pedal.valid,contacts:pedal.bad,misses,residue,events};
}
export function audioPlan(c,draft){
 const unit=60/c.tempo/4,{events}=realize(c,draft);
 return {unit,duration:unit*c.end+.13,events:events.map(n=>({...n,at:n.on*unit,length:(n.end-n.on)*unit}))};
}
export function compare(c,a,b){
 const x=assess(c,a),y=assess(c,b),different=x.events.filter((n,i)=>n.end!==y.events[i].end).length;
 return {pass:x.pass&&y.pass&&different>0,a:x.pass,b:y.pass,different};
}
