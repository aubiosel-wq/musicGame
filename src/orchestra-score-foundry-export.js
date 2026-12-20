// Fixed orchestra MusicXML 4.0 output from the actual written draft. No musical
// values are inferred from the names of transposing instruments. Positions are
// whole units of MusicXML <divisions>: two eighth-ticks per quarter.
const q=s=>String(s).replace(/[<>&"'']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const ids=Array.from({length:23},(_,i)=>'P'+String(i+1).padStart(2,'0'));
const groups=Object.freeze([
 [0,8,'Woodwinds','Ww.','bracket'],[8,16,'Brass','Br.','bracket'],
 [16,18,'Percussion','Perc.','bracket'],[18,23,'Strings','Str.','bracket'],
]);
const labelLength=new Map([[1,['eighth',0]],[2,['quarter',0]],[3,['quarter',1]],[4,['half',0]],[6,['half',1]],[8,['whole',0]]]);
const discrete=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
const hasName=x=>typeof x==='string'&&x.length>0&&x.length<=220;
const exactly=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const pad=(x,n)=>String(x).padStart(n,'0');

function pitchXML(w){
 if(!w||!['C','D','E','F','G','A','B'].includes(w.step)||!discrete(w.alter,-2,2)||!discrete(w.octave,0,9)||!discrete(w.midi,0,127))throw Error('Invalid written note');
 const natural={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
 if((w.octave+1)*12+natural[w.step]+w.alter!==w.midi)throw Error('Written note spelling and MIDI disagree');
 return '<pitch><step>'+w.step+'</step>'+(w.alter?'<alter>'+w.alter+'</alter>':'')+'<octave>'+w.octave+'</octave></pitch>';
}
function toneXML(event,partId){
 if(event.kind==='unpitched'){
  if(partId!=='P18'||event.concertMidi!==null)throw Error('Invalid unpitched event');
  return '<unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>';
 }
 return pitchXML(event.written);
}
function noteType(len){
 const [name,dots]=labelLength.get(len)??[];
 return name?'<type>'+name+'</type>'+'<dot/>'.repeat(dots):'';
}
function restAt(len,{whole=false,aux=false}={}){
 if(!len)return '';
 if(!labelLength.has(len)){
  const head=len>4?4:2;
  return restAt(head,{aux})+restAt(len-head,{aux});
 }
 return '<note'+(aux?' print-object="no"':'')+'><rest'+(whole?' measure="yes"':'')+'/><duration>'+len+'</duration><voice>'+(aux?2:1)+'</voice>'+(whole?'':noteType(len))+'</note>';
}
function makeNote(event,partId,tick0,tick1,chord,cue){
 const len=tick1-tick0,tieStop=!cue&&tick0>event.startTick,tieStart=!cue&&tick1<event.endTick,eventVoice=cue?2:1;
 const ties=(tieStop?'<tie type="stop"/>':'')+(tieStart?'<tie type="start"/>':'');
 const tied=(tieStop?'<tied type="stop"/>':'')+(tieStart?'<tied type="start"/>':'');
 const inst=!cue&&event.kind==='unpitched'?'<instrument id="'+partId+'-I"/>':'';
 return '<note>'+(cue?'<cue/>':'')+(chord?'<chord/>':'')+toneXML(event,partId)+'<duration>'+len+'</duration>'+ties+inst+
  '<voice>'+eventVoice+'</voice>'+noteType(len)+(tied?'<notations>'+tied+'</notations>':'')+'</note>';
}
function mark(rehearsal,tempo){
 const r=rehearsal?'<direction placement="above"><direction-type><rehearsal>'+q(rehearsal.label)+'</rehearsal></direction-type></direction>':'';
 const t=tempo?'<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>'+tempo.bpm+
  '</per-minute></metronome></direction-type><sound tempo="'+tempo.bpm+'"/></direction>':'';
 return r+t;
}
function sourceWords(source){
 return '<direction><direction-type><words font-size="small">'+q(source.shortName)+' 提示，不奏</words></direction-type><voice>2</voice></direction>';
}
function voiceEvents(part,records,from,to,allParts,cue=false){
 const list=records.filter(x=>x.startTick<to&&x.endTick>from).map(e=>({e,start:Math.max(from,e.startTick),end:Math.min(to,e.endTick)}))
  .sort((a,b)=>a.start-b.start||a.end-b.end||a.e.id.localeCompare(b.e.id,'en'));
 if(!list.length)return cue?'':restAt(to-from,{whole:true});
 let next=from,xml='';
 for(let i=0;i<list.length;){
  const a=list[i],same=[a];i++;
  while(i<list.length&&list[i].start===a.start&&list[i].end===a.end)same.push(list[i++]);
  if(a.start<next)throw Error('Overlapping figures at one desk require explicit score voices');
  xml+=restAt(a.start-next,{aux:cue});
  if(cue)xml+=sourceWords(allParts.get(a.e.sourcePartId));
  for(const [j,{e,start,end}] of same.entries())xml+=makeNote(e,part.id,start,end,j>0,cue);
  next=a.end;
 }
 return xml+restAt(to-next,{aux:cue});
}
function attr(part){
 const c=part.clef,t=part.transpose;
 const k=part.keyFifths===null?'':'<key><fifths>'+part.keyFifths+'</fifths></key>';
 const line=part.id==='P18'?'<staff-details><staff-lines>1</staff-lines></staff-details>':'';
 const trans=(t&&(t.chromatic||t.diatonic||t.octaveChange))?'<transpose><diatonic>'+t.diatonic+'</diatonic><chromatic>'+
  t.chromatic+'</chromatic>'+(t.octaveChange?'<octave-change>'+t.octaveChange+'</octave-change>':'')+'</transpose>':'';
 return '<attributes><divisions>2</divisions>'+k+'<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>'+c.sign+
  '</sign>'+((c.line===null||c.line===undefined)?'':'<line>'+c.line+'</line>')+'</clef>'+line+trans+'</attributes>';
}
function conductorPartList(parts,includeGroups){
 const start=new Map(groups.map(([i,,name,short,style],j)=>[ids[i],'<part-group number="'+(j+1)+'" type="start"><group-name>'+name+
  '</group-name><group-abbreviation>'+short+'</group-abbreviation><group-symbol>'+style+'</group-symbol></part-group>']));
 const end=new Map(groups.map(([,i],j)=>[ids[i-1],'<part-group number="'+(j+1)+'" type="stop"/>']));
 return '<part-list>'+parts.map(part=>(includeGroups?start.get(part.id)??'':'')+
  '<score-part id="'+part.id+'"><part-name>'+q(part.id+' '+part.name)+'</part-name><part-abbreviation>'+q(part.shortName)+
  '</part-abbreviation>'+(part.id==='P18'?'<score-instrument id="P18-I"><instrument-name>Suspended cymbal</instrument-name></score-instrument>':'')+
  '</score-part>'+(includeGroups?end.get(part.id)??'':'')).join('')+'</part-list>';
}
function partXML(plan,part,all){
 let xml='<part id="'+part.id+'">';
 for(let bar=1;bar<=16;bar++){
  const from=(bar-1)*plan.barTicks,to=from+plan.barTicks;
  const m=plan.rehearsals.find(x=>x.tick===from),tempo=plan.tempos.find(x=>x.tick===from);
  const cues=voiceEvents(part,part.cues,from,to,all,true);
  xml+='<measure number="'+bar+'">'+(bar===1?attr(part):'')+mark(m,tempo)+voiceEvents(part,part.events,from,to,all)+
    (cues?'<backup><duration>'+plan.barTicks+'</duration></backup>'+cues:'')+'</measure>';
 }
 return xml+'</part>';
}
function assertPlan(p){
 if(!p||!hasName(p.title)||p.ticks!==128||p.ticksPerQuarter!==2||p.barTicks!==8||!Array.isArray(p.parts)||!exactly(p.parts.map(x=>x.id),ids)||
  !Array.isArray(p.rehearsals)||!exactly(p.rehearsals.map(x=>x.tick),[0,32,64,96])||!p.rehearsals.every(x=>hasName(x.label))||
  !Array.isArray(p.tempos)||!exactly(p.tempos.map(x=>x.tick),[0,64])||!exactly(p.tempos.map(x=>x.bpm),[104,116]))throw Error('Invalid fixed score plan');
 for(const a of p.parts){
  if(!hasName(a.name)||!hasName(a.shortName)||!a.clef||!['G','F','C','percussion'].includes(a.clef.sign)||
   (a.clef.line!=null&&!discrete(a.clef.line,1,5))||(a.keyFifths!==null&&!discrete(a.keyFifths,-7,7))||
   !a.transpose||!discrete(a.transpose.diatonic,-12,12)||!discrete(a.transpose.chromatic,-12,12)||!discrete(a.transpose.octaveChange,-2,2)||
   !Array.isArray(a.events)||!Array.isArray(a.cues))throw Error('Invalid orchestra desk '+a.id);
  const used=new Set();
  for(const [e,cue] of [...a.events.map(e=>[e,false]),...a.cues.map(e=>[e,true])]){
   if(e.partId!==a.id||!hasName(e.id)||used.has(e.id)||!discrete(e.startTick,0,127)||!discrete(e.endTick,e.startTick+1,128))throw Error('Invalid event at '+a.id);
   used.add(e.id);
   if(cue&&(a.id!=='P12'||!ids.includes(e.sourcePartId)))throw Error('Invalid cue at '+a.id);
   if(cue||e.kind==='pitched'){
    pitchXML(e.written);
    if(e.written.midi+a.transpose.chromatic+12*a.transpose.octaveChange!==e.concertMidi)throw Error('Written score pitch does not match actual sound coordinate');
   }else if(a.id!=='P18'||e.kind!=='unpitched'||e.concertMidi!==null||e.written!==null)throw Error('Invalid percussion event');
  }
 }
}
function xmlFor(p,parts,all){
 const compact='<work><work-title>'+q(p.title)+'</work-title></work><movement-title>'+q(parts.length===1?parts[0].id+' · '+parts[0].name:p.title+' · 移调总谱')+
  '</movement-title><identification><creator type="composer">Overtone Music Academy</creator><encoding><software>Overtone Orchestra Score Foundry</software></encoding></identification>';
 return '<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0">'+compact+
  conductorPartList(parts,parts.length>1)+parts.map(a=>partXML(p,a,all)).join('')+'</score-partwise>\n';
}
export function buildOrchestraScorePacket(plan){
 assertPlan(plan);
 const all=new Map(plan.parts.map(p=>[p.id,p]));
 const files=[{name:'00-conductor-transposed.musicxml',mime:'application/vnd.recordare.musicxml+xml',content:xmlFor(plan,plan.parts,all)}];
 for(const [i,p] of plan.parts.entries())files.push({name:pad(i+1,2)+'-'+p.id+'.musicxml',mime:'application/vnd.recordare.musicxml+xml',content:xmlFor(plan,[p],all)});
 const manifest={title:plan.title,barCount:16,transposedWrittenScore:true,softwareDraft:true,humanReadThrough:'not-performed',
  externalPlaybackVerified:false,playbackNote:'Some notation applications may synthesize written-only cue notes. Use the in-room transport to hear the intended silent cue behavior.',
  rehearsalMarks:plan.rehearsals,tempos:plan.tempos,conductor:files[0].name,
  parts:plan.parts.map((p,i)=>({partId:p.id,file:files[i+1].name,name:p.name,eventCount:p.events.length,silentCueCount:p.cues.length}))};
 return Object.freeze([...files,{name:'manifest.json',mime:'application/json',content:JSON.stringify(manifest,null,2)+'\n'}].map(Object.freeze));
}
