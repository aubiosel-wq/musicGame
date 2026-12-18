export const PARTS=Object.freeze([
 {id:'vn1',name:'第一小提琴',english:'Violin I',clef:['G',2],color:'#f7cea9',gain:.128},
 {id:'vn2',name:'第二小提琴',english:'Violin II',clef:['G',2],color:'#bde8c7',gain:.10},
 {id:'va',name:'中提琴',english:'Viola',clef:['C',3],color:'#d3c8fb',gain:.115},
 {id:'vc',name:'大提琴',english:'Cello',clef:['F',4],color:'#abbfe8',gain:.127},
]);
export const ARTS={
 plain:{name:'无标记',mark:'—',ratio:.78},
 short:{name:'短奏点',mark:'•',ratio:.53},
 full:{name:'保持音线',mark:'−',ratio:.96},
 slur:{name:'乐句连线',mark:'⌒',ratio:.98},
};
export const SHAPES={level:'平稳',arch:'中间推起再收',taper:'逐步收束'};
export const BRIEFS={
 airy:{name:'轻提主题',text:'每句主题都用清楚的短奏，至少另有一把琴保持较完整的音；不要把整组拉成同一种短音。',lead:'short',support:'long'},
 singing:{name:'连贯主题',text:'每句主题都保持较完整的音，至少另有一把琴短奏作对比；不要靠提高音量来冒充时值差异。',lead:'long',support:'short'},
};
function quartet(id,title,key,fifths,meter,bpm,leads,bars){
 const n=bars.map((part,p)=>part.flatMap((bar,b)=>bar.map(([t,midi,beats],i)=>
  Object.freeze({id:p+'-'+b+'-'+i,part:p,bar:b,phrase:b<2?0:1,at:b*meter+t,midi,beats}))));
 return Object.freeze({id,title,key,fifths,meter,bpm,leads:Object.freeze(leads),parts:Object.freeze(n.map(Object.freeze))});
}
export const PIECES=[
 quartet('paper-moon','纸月微光','D 大调',2,4,106,[0,2],[
  [[[0,74,1],[1,76,.5],[1.5,78,.5],[2,81,1],[3,78,.5]],[[0,76,1.5],[1.5,73,.5],[2,74,1.5]],[[0,78,1],[2,81,1],[3,79,.5]],[[0,78,2],[2,76,1],[3,74,1]]],
  [[[0,69,1],[1.5,69,.5],[2,74,1],[3,73,.5]],[[0,69,2],[2,69,1],[3,66,1]],[[0,74,1.5],[1.5,71,.5],[2,73,1]],[[0,69,1],[1,71,1],[2,69,2]]],
  [[[0,66,1],[2,64,1],[3,61,1]],[[0,64,1],[1,61,1],[2,62,2]],[[0,62,1],[1,64,.5],[1.5,66,.5],[2,67,1],[3,69,.5]],[[0,66,.5],[.5,64,.5],[1,62,2]]],
  [[[0,50,2],[2,57,1],[3,49,1]],[[0,45,1.5],[1.5,49,.5],[2,50,2]],[[0,50,1],[1,54,1],[2,55,1],[3,57,.5]],[[0,50,2],[2,45,1],[3,50,1]]],
 ]),
 quartet('blue-court','蓝影回廊','G 大调',1,3,88,[3,1],[
  [[[0,79,1],[1,78,1],[2,76,.5]],[[0,74,1.5],[1.5,71,.5],[2,74,.5]],[[0,83,1],[1,81,1],[2,79,.5]],[[0,81,1.5],[1.5,78,.5],[2,79,1]]],
  [[[0,67,.5],[.5,71,.5],[1,74,1],[2,72,1]],[[0,71,1],[1,69,1],[2,67,1]],[[0,74,.5],[.5,76,.5],[1,79,1],[2,76,1]],[[0,74,1],[1,78,.5],[1.5,76,.5],[2,74,1]]],
  [[[0,62,2],[2,64,.5]],[[0,62,.5],[.5,59,.5],[1,62,1],[2,64,1]],[[0,62,1],[1,64,1],[2,67,1]],[[0,62,1.5],[1.5,66,.5],[2,67,1]]],
  [[[0,55,.5],[.5,57,.5],[1,59,1],[2,62,.5]],[[0,60,1],[1,57,.5],[1.5,54,.5],[2,55,1]],[[0,43,1.5],[1.5,47,.5],[2,48,1]],[[0,50,2],[2,55,1]]],
 ]),
];
export const blank=()=>Array.from({length:4},()=>Array.from({length:2},()=>({art:'plain',shape:'level'})));
export function section(draft,part,phrase){
 const a=draft?.[part]?.[phrase];
 return {art:Object.hasOwn(ARTS,a?.art)?a.art:'plain',shape:Object.hasOwn(SHAPES,a?.shape)?a.shape:'level'};
}
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const noteName=m=>names[m%12]+(Math.floor(m/12)-1);
export function spelling(midi){
 const n=names[midi%12];
 return {step:n[0],alter:n.includes('♯')?1:n.includes('♭')?-1:0,octave:Math.floor(midi/12)-1};
}
export function connected(a,b){
 return !!a&&!!b&&a.phrase===b.phrase&&a.midi!==b.midi&&Math.abs(a.at+a.beats-b.at)<1e-8;
}
export function renderAudio(piece,draft,mode='arranged',only=null){
 const t=60/piece.bpm,events=piece.parts.flatMap((part,p)=>{
  if(only!==null&&p!==only)return [];
  return part.map((n,i)=>{
   const {art,shape}=mode==='neutral'?{art:'plain',shape:'level'}:section(draft,p,n.phrase);
   const blend=art==='slur'&&connected(n,part[i+1]);
   const beatDur=n.beats*ARTS[art].ratio+(blend?n.beats*(1-ARTS[art].ratio)+.045:0);
   const phase=(n.at-n.phrase*2*piece.meter)/(2*piece.meter);
   const amp=PARTS[p].gain*(shape==='arch'?.73+.36*Math.sin(Math.PI*phase):shape==='taper'?1.1-.48*phase:1);
   return {...n,art,shape,beatDur,amp,blend,hz:440*2**((n.midi-69)/12),when:n.at*t,duration:beatDur*t};
  });
 }).sort((a,b)=>a.at-b.at||a.part-b.part);
 return {events,duration:piece.meter*4*t,tempo:piece.bpm};
}
const articulationClass=r=>r<=.62?'short':r>=.90?'long':'middle';
export function evaluate(piece,draft,brief){
 const target=BRIEFS[brief],events=renderAudio(piece,draft).events;
 const phases=piece.leads.map((lead,phrase)=>{
  const ratios=piece.parts.map((_,p)=>{
   const notes=events.filter(e=>e.part===p&&e.phrase===phrase);
   if(!notes.length)return null;
   return notes.reduce((t,e)=>t+e.beatDur,0)/notes.reduce((t,e)=>t+e.beats,0);
  });
  const leadOk=target!=null&&ratios[lead]!==null&&articulationClass(ratios[lead])===target.lead;
  const support=target?ratios.flatMap((r,p)=>p!==lead&&r!==null&&articulationClass(r)===target.support?[p]:[]):[];
  return {lead,ratios,leadOk,support};
 });
 return {phases,pass:phases.every(x=>x.leadOk&&x.support.length>0)};
}
const type={
 .5:['eighth',false],1:['quarter',false],1.5:['quarter',true],2:['half',false],3:['half',true],4:['whole',false],
};
export function writtenMeasures(piece,part){
 return Array.from({length:4},(_,bar)=>{
  const out=[];let tick=bar*piece.meter;
  for(const n of piece.parts[part].filter(n=>n.bar===bar)){
   if(n.at>tick)out.push({rest:true,at:tick,beats:n.at-tick});
   out.push(n);tick=n.at+n.beats;
  }
  const end=(bar+1)*piece.meter;
  if(tick<end)out.push({rest:true,at:tick,beats:end-tick});
  return out;
 });
}
function esc(s){return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');}
function xmlNote(n,marks){
 const name=n.rest?null:spelling(n.midi),[k,dot]=type[n.beats]??[];
 if(!k)throw Error('Unsupported original exercise duration');
 return '<note>'+(name?'<pitch><step>'+name.step+'</step>'+(name.alter?'<alter>'+name.alter+'</alter>':'')+'<octave>'+name.octave+'</octave></pitch>':'<rest/>')+
  '<duration>'+(n.beats*2)+'</duration><type>'+k+'</type>'+(dot?'<dot/>':'')+(marks?'<notations>'+marks+'</notations>':'')+'</note>';
}
export function musicXML(piece,draft){
 const list=PARTS.map((p,i)=>'<score-part id="P'+(i+1)+'"><part-name>'+esc(p.english)+'</part-name></score-part>').join('');
 const parts=PARTS.map((p,i)=>{
  const v=piece.parts[i];
  const measures=writtenMeasures(piece,i).map((bar,m)=>{
   let content=m===0?'<attributes><divisions>2</divisions><key><fifths>'+piece.fifths+'</fifths><mode>major</mode></key><time><beats>'+piece.meter+'</beats><beat-type>4</beat-type></time><clef><sign>'+p.clef[0]+'</sign><line>'+p.clef[1]+'</line></clef></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>'+piece.bpm+'</per-minute></metronome></direction-type><sound tempo="'+piece.bpm+'"/></direction>':'';
   for(const n of bar){
    let marks='';
    if(!n.rest){
     const {art}=section(draft,i,n.phrase),j=v.indexOf(n);
     if(art==='short'||art==='full')marks='<articulations><'+(art==='short'?'staccato':'tenuto')+'/></articulations>';
     if(art==='slur'){
      const prev=connected(v[j-1],n),next=connected(n,v[j+1]);
      if(!prev&&next)marks='<slur type="start" number="1"/>';
      if(prev&&!next)marks='<slur type="stop" number="1"/>';
     }
    }
    content+=xmlNote(n,marks);
   }
   return '<measure number="'+(m+1)+'">'+content+'</measure>';
  }).join('');
  return '<part id="P'+(i+1)+'">'+measures+'</part>';
 }).join('');
 return '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>'+esc(piece.title)+'</work-title></work><part-list>'+list+'</part-list>'+parts+'</score-partwise>';
}
