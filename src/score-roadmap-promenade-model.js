// All score and world data are original. Source teaching context: Devin Hart,
// Introduction to Music Theory and Rudiments, ch. 6 "Repeats" (MacEwan),
// Open Music Theory 2e §1.7 "Other Aspects of Notation", and Berklee ILST-111.
// W3C Music Notation Community Group MusicXML 4.0 documents encoding options;
// this room observes ONLY its own two printed editions. No source score/audio.
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    for(const x of Object.values(value))freeze(x);
    Object.freeze(value);
  }
  return value;
};
export const PARTS=freeze([
  {id:'upper',clef:'treble',label:'高声部'},
  {id:'lower',clef:'bass',label:'低声部'},
]);
export const END='end';
const BEAT_TICKS=2;
const NAMES=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const nameOf=midi=>Number.isInteger(midi)&&midi>=0&&midi<=127
  ?NAMES[midi%12]+(Math.floor(midi/12)-1):null;
export const midiHz=midi=>440*2**((midi-69)/12);
const GUIDE_SOURCE={
  title:"折返灯",
  key:"C major",
  meter:"2/4",
  bpm:75,
  tickMillis:400,
  barTicks:4,
  barVisitCap:18,
  score:[
    [1,[[0,2,60],[2,2,64]],[[0,4,48]]],
    [2,[[0,1,67],[1,1,69],[2,2,67]],[[0,4,48]]],
    [3,[[0,2,64],[2,2,62]],[[0,2,43],[2,2,50]]],
    [4,[[0,1,59],[1,1,62],[2,2,67]],[[0,4,43]]],
    [5,[[0,1,60],[1,1,64],[2,2,72]],[[0,4,48]]],
    [6,[[0,1,64],[1,1,65],[2,2,67]],[[0,4,45]]],
    [7,[[0,2,62],[2,1,64],[3,1,null]],[[0,4,43]]],
    [8,[[0,1,62],[1,1,59],[2,2,67]],[[0,2,43],[2,2,47]]],
    [9,[[0,1,64],[1,1,62],[2,2,60]],[[0,4,48]]]
  ],
  printedMarks:{"2":[["left","forwardRepeat","R","|:"]],"4":[["above","ending","1","1."],["right","backwardRepeat","R",":|"]],"5":[["above","ending","2","2."]],"6":[["left","segno","S","Segno"]],"7":[["right","toCoda","C","To Coda（D.S. 返回后）"]],"8":[["right","dalSegno","S/C","D.S. al Coda"]],"9":[["left","coda","C","Coda"],["right","final","end","final barline"]]},
  points:{"1":[-6.3,0.5],"2":[-4.5,0.5],"3":[-2.8,0.5],"4":[-1,-1.25],"5":[-1,2.25],"6":[0.8,0.5],"7":[2.6,0.5],"8":[4.5,-1.25],"9":[4.5,2.15],"end":[6.1,2.15]},
  next:{"1":[2],"2":[3],"3":[4,5],"4":[2,5,6],"5":[2,6],"6":[7],"7":[8,9],"8":[6,9],"9":["end"]},
  specialCorridors:{"4>2":[[-3.1,-2.2]],"5>2":[[-3.1,3.25]],"8>6":[[2.1,-2.2]]},
  id:"guide",
  repeatOnDs:true,
};
const TRANSFER_SOURCE={
  title:"岔桥回声",
  key:"F major",
  meter:"3/4",
  bpm:100,
  tickMillis:300,
  barTicks:6,
  barVisitCap:22,
  score:[
    [21,[[0,2,65],[2,2,69],[4,2,72]],[[0,6,53]]],
    [22,[[0,3,67],[3,1,65],[4,2,64]],[[0,6,48]]],
    [23,[[0,2,65],[2,1,69],[3,1,67],[4,2,65]],[[0,4,53],[4,2,48]]],
    [24,[[0,2,62],[2,2,65],[4,2,70]],[[0,3,46],[3,3,53]]],
    [25,[[0,2,67],[2,2,70],[4,2,64]],[[0,6,48]]],
    [26,[[0,2,69],[2,2,65],[4,2,72]],[[0,6,53]]],
    [27,[[0,2,67],[2,3,64],[5,1,null]],[[0,6,48]]],
    [28,[[0,2,64],[2,2,67],[4,2,72]],[[0,6,48]]],
    [29,[[0,2,69],[2,2,67],[4,2,65]],[[0,6,53]]],
    [30,[[0,6,65]],[[0,6,53]]]
  ],
  printedMarks:{"22":[["left","segno","S","Segno"]],"23":[["left","forwardRepeat","R","|:"]],"25":[["above","ending","1","1."],["right","backwardRepeat","R",":|"]],"26":[["above","ending","2","2. / D.S. 回程亦用"]],"27":[["right","toCoda","C","To Coda（D.S. 返回后）"]],"28":[["right","dalSegno","S/C","D.S. al Coda · 回程不反复，直接用第 2 结尾"]],"29":[["left","coda","C","Coda"]],"30":[["right","final","end","final barline"]]},
  points:{"21":[-7,0.5],"22":[-5.5,0.5],"23":[-4,0.5],"24":[-2.5,0.5],"25":[-0.9,-1.25],"26":[-0.9,2.25],"27":[0.85,0.5],"28":[2.65,-1.25],"29":[2.65,2.15],"30":[4.45,2.15],"end":[6,2.15]},
  next:{"21":[22],"22":[23],"23":[24],"24":[25,26],"25":[23,26,27],"26":[23,27],"27":[28,29],"28":[22,29],"29":[30],"30":["end"]},
  specialCorridors:{"25>23":[[-2.9,-2.1]],"26>23":[[-2.9,3.3]],"28>22":[[1.6,-3.5],[-4.9,-3.5]]},
  id:"transfer",
  repeatOnDs:false,
};
const notesFor=(bar,part,source)=>source.map(([at,duration,midi],i)=>{
  const rest=midi===null;
  return {id:bar+'-'+part+'-'+i,at,duration,midi,note:nameOf(midi),rest};
});
const segment=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
function layout(src){
  const corridors={};
  for(const [s,targets] of Object.entries(src.next)){
    const from=Number(s);
    for(const to of targets){
      const id=from+'>'+to;
      const points=[src.points[from],...(src.specialCorridors[id]??[]),src.points[to]];
      let length=0;
      for(let i=1;i<points.length;i++)length+=segment(points[i-1],points[i]);
      corridors[id]={id,from,to,points,length};
    }
  }
  const bars=src.score.map(([id,upper,lower])=>({
    id,ticks:src.barTicks,
    marks:(src.printedMarks[id]??[]).map(([where,kind,target,text])=>({where,kind,target,text})),
    notes:{upper:notesFor(id,'upper',upper),lower:notesFor(id,'lower',lower)},
  }));
  const {id,title,key,meter,bpm,tickMillis,barTicks,barVisitCap,points}=src;
  return freeze({id,title,key,meter,bpm,tickMillis,tickSeconds:tickMillis/1000,barTicks,beatTicks:BEAT_TICKS,
    barVisitCap,first:bars[0].id,parts:PARTS,bars,points,corridors});
}
export const CASES=freeze({guide:layout(GUIDE_SOURCE),transfer:layout(TRANSFER_SOURCE)});
const edition=which=>{
  if(which==='guide'||which===CASES.guide)return CASES.guide;
  if(which==='transfer'||which===CASES.transfer)return CASES.transfer;
  throw new TypeError('Unknown printed score');
};
export const publicMeta=which=>edition(which);
export function neighbors(which,current){
  const c=edition(which);
  if(!Number.isInteger(current))return [];
  return Object.values(c.corridors).filter(e=>e.from===current);
}
export function position(edge,fraction){
  const p=edge?.points;
  if(!p?.length||!Number.isFinite(edge.length)||edge.length<=0)return null;
  const f=Number.isFinite(fraction)?Math.min(1,Math.max(0,fraction)):0;
  if(!f)return p[0].slice();
  if(f===1)return p.at(-1).slice();
  let distance=edge.length*f;
  for(let i=1;i<p.length;i++){
    const len=segment(p[i-1],p[i]);
    if(distance<=len&&len>0){
      const q=distance/len;
      return p[i-1].map((x,k)=>x+(p[i][k]-x)*q);
    }
    distance-=len;
  }
  return p.at(-1).slice();
}
export const emptyDraft=which=>({visits:[edition(which).first],ended:false});
const gate=(c,from,to)=>neighbors(c,from).find(e=>e.to===to)??null;

// Check genuine architectural adjacency independently of musical reading.
// A malformed/capped trace can be auditioned only as its proven prefix.
function scan(c,d){
  const visits=[];
  const issue=(code,actual,atTick=visits.length*c.barTicks)=>
    ({visits,ended:false,fault:{code,from:visits.at(-1)??null,actual:actual??null,atTick}});
  if(!d||typeof d!=='object'||!Array.isArray(d.visits)||typeof d.ended!=='boolean'||!d.visits.length)
    return issue('trace-shape',null);
  if(d.visits[0]!==c.first)return issue('wrong-start',d.visits[0]);
  visits.push(c.first);
  for(let i=1;i<d.visits.length;i++){
    const to=d.visits[i];
    if(i>=c.barVisitCap)return issue('visit-cap',to);
    if(!Number.isInteger(to)||!gate(c,visits.at(-1),to))return issue('physical-edge',to);
    visits.push(to);
  }
  if(d.ended&&!gate(c,visits.at(-1),END))return issue('physical-end',END);
  return {visits,ended:d.ended,fault:null};
}
export function addVisit(which,draft,to){
  const c=edition(which),known=scan(c,draft);
  const deny=reason=>({ok:false,draft,edge:null,reason});
  if(known.fault)return deny('physical');
  if(known.ended)return deny('ended');
  const edge=gate(c,known.visits.at(-1),to);
  if(!edge)return deny('edge');
  if(to!==END&&known.visits.length>=c.barVisitCap)return deny('visit-cap');
  const after=to===END?{visits:known.visits,ended:true}:{visits:[...known.visits,to],ended:false};
  return {ok:true,draft:after,edge,reason:null};
}
export function undoDraft(which,draft){
  const c=edition(which),known=scan(c,draft);
  if(known.fault&&!known.visits.length)return emptyDraft(c);
  if(known.fault||known.ended)return {visits:known.visits,ended:false};
  return {visits:known.visits.slice(0,Math.max(1,known.visits.length-1)),ended:false};
}
const printed=(bar,kind)=>bar?.marks.find(x=>x.kind===kind);
const atMark=(c,kind,id)=>c.bars.find(b=>printed(b,kind)?.target===id)?.id??null;
const initialPhase=c=>({bar:c.first,phase:'outbound',repeatPass:1,coda:null});
function fromPrinted(c,state){
  const i=c.bars.findIndex(b=>b.id===state.bar),bar=c.bars[i],following=c.bars[i+1];
  const advance=(to,code,area=null,changes={})=>({to,code,area,next:{...state,...changes,bar:to}});
  if(printed(bar,'final'))return advance(END,'printed-end');
  const backward=printed(bar,'backwardRepeat');
  if(backward&&state.phase==='outbound'&&state.repeatPass===1)
    return advance(atMark(c,'forwardRepeat',backward.target),'backward-repeat','volta',{repeatPass:2});
  const dal=printed(bar,'dalSegno');
  if(dal&&state.phase==='outbound'){
    const [s,co]=dal.target.split('/');
    const repeatOnDs=c.id==='guide'?GUIDE_SOURCE.repeatOnDs:TRANSFER_SOURCE.repeatOnDs;
    return advance(atMark(c,'segno',s),'dal-segno','ds',{phase:'ds-return',
      repeatPass:repeatOnDs?state.repeatPass:'suppressed',coda:co});
  }
  const coda=printed(bar,'toCoda');
  if(coda){
    if(state.phase==='ds-return'&&coda.target===state.coda)
      return advance(atMark(c,'coda',coda.target),'take-coda-after-ds','coda',{phase:'coda'});
    return advance(following?.id??END,'skip-to-coda-outbound','coda');
  }
  if(printed(following,'ending')?.target==='1'){
    if(state.repeatPass===1)return advance(following.id,'first-ending','volta');
    const second=c.bars[i+2];
    if(printed(second,'ending')?.target!=='2')throw new Error('Original first ending lacks paired second ending');
    return advance(second.id,state.repeatPass==='suppressed'?'printed-return-use-second':'second-ending','volta');
  }
  return advance(following?.id??END,'order');
}

// Derive semantics from the authored print, not a hidden cached visit vector.
// This function and its results are used internally only by explicit Check.
function reading(c){
  const result=[],counts={volta:0,ds:0,coda:0};
  let state=initialPhase(c);
  for(let i=1;i<=c.barVisitCap;i++){
    const decision=fromPrinted(c,state);
    if(!gate(c,state.bar,decision.to))throw new Error('Original notation points to a missing location');
    result.push({decision,phase:state.phase,from:state.bar,atTick:i*c.barTicks});
    if(decision.area)counts[decision.area]++;
    if(decision.to===END)return {result,counts};
    state=decision.next;
  }
  throw new Error('Original score traversal exceeds the visit bound');
}
export function grade(which,draft){
  const c=edition(which),checked=scan(c,draft);
  const checks={physical:!checked.fault,finish:checked.ended,volta:null,ds:null,coda:null,order:null};
  if(checked.fault)return {pass:false,checks,issue:checked.fault};
  const {result,counts}=reading(c);
  const actual=[...checked.visits.slice(1),...(checked.ended?[END]:[])];
  const reached={volta:0,ds:0,coda:0};
  for(let i=0;i<actual.length;i++){
    const x=result[i];
    if(x?.decision.to!==actual[i]){
      if(x?.decision.area)checks[x.decision.area]=false;
      checks.order=false;
      return {pass:false,checks,issue:{code:x?.decision.code??'order',
        from:checked.visits[i]??null,actual:actual[i],atTick:(i+1)*c.barTicks,phase:x?.phase??null}};
    }
    const area=x.decision.area;
    if(area&&++reached[area]===counts[area])checks[area]=true;
  }
  if(!checked.ended){
    const last=checked.visits.at(-1),onlyEnd=neighbors(c,last).some(x=>x.to===END);
    return {pass:false,checks,issue:{code:onlyEnd?'missing-end':'route-incomplete',from:last,actual:null,
      atTick:checked.visits.length*c.barTicks}};
  }
  checks.order=actual.length===result.length;
  return {pass:checks.physical&&checks.finish&&checks.order&&checks.volta&&checks.ds&&checks.coda,
    checks,issue:checks.order?null:{code:'order',from:checked.visits.at(-1),actual:END,atTick:checked.visits.length*c.barTicks}};
}

export function auditionPlan(which,draft,{voices='both',click=false,mode}={}){
  if(mode!==undefined)throw new TypeError('The score road map only plays the chosen route');
  if(!['both','upper','lower'].includes(voices))throw new TypeError('Unknown audition part');
  const c=edition(which),{visits:selected}=scan(c,draft);
  const seconds=tick=>tick*c.tickMillis/1000,ticks=selected.length*c.barTicks;
  const visits=selected.map((bar,index)=>({index,bar,startTick:index*c.barTicks,endTick:(index+1)*c.barTicks}));
  const events=[];
  const active=voices==='both'?PARTS.map(x=>x.id):[voices];
  for(const v of visits){
    const b=c.bars.find(x=>x.id===v.bar);
    for(const part of active){
      for(const n of b.notes[part]){
        if(n.rest)continue;
        const startTick=v.startTick+n.at,endTick=startTick+n.duration;
        events.push({id:v.index+':'+n.id,part,bar:v.bar,visit:v.index,startTick,endTick,start:seconds(startTick),end:seconds(endTick),
          hz:midiHz(n.midi),midi:n.midi,kind:'tone'});
      }
    }
    if(click===true)for(let i=0;i<c.barTicks;i+=c.beatTicks){
      const startTick=v.startTick+i,accent=i===0,clickTickLength=accent?.12:.10,endTick=startTick+clickTickLength;
      const start=seconds(startTick);
      events.push({id:'click:'+startTick,part:'click',bar:v.bar,visit:v.index,startTick,endTick,start,
        end:start+seconds(clickTickLength),hz:accent?660:440,midi:null,kind:'click',accent});
    }
  }
  const order={click:0,upper:1,lower:2};
  events.sort((a,b)=>a.startTick-b.startTick||order[a.part]-order[b.part]);
  return {seconds:seconds(ticks),ticks,visits,events};
}
