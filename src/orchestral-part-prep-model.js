const freeze=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
export const INSTRUMENTS=freeze({Bb:{label:'B♭ 单簧管',offset:2},bassBb:{label:'低音 B♭ 单簧管',offset:14},A:{label:'A 单簧管',offset:3}});
export const VOICE_LABEL={oboe:'双簧管',flute:'长笛',bassoon:'大管'};
export const METERS={pickup:'弱起','4/4':'4/4','3/4':'3/4','2/4':'2/4','5/8=2+3':'5/8（2+3）'};
const asBar=([id,start,end,meter,mark])=>({id,start,end,meter,...(mark?{mark}:{})});
const asOwn=([start,end,sounding,instrument])=>({start,end,sounding,instrument});
const asSource=([id,voice,start,end,sounding])=>({id,voice,start,end,sounding});
const asBed=([start,end,sounding,voice])=>({start,end,sounding,voice});
const make=({id,title,bpm,bars,own,sources,bed,brief})=>freeze({id,title,bpm,step:30/bpm,end:bars.at(-1)[2],
 score:{bars:bars.map(asBar),own:own.map(asOwn),sources:sources.map(asSource)},bed:bed.map(asBed),brief});
export const CASES=freeze({
 guide:make({id:'guide',title:'灯下抄谱 · 导练',bpm:88,
  bars:[['pickup',0,1,'pickup'],['17',1,9,'4/4'],['18',9,17,'4/4'],['19',17,23,'3/4'],['20',23,29,'3/4','B'],['21',29,35,'3/4'],['22',35,39,'2/4']],
  own:[[0,1,64,'Bb'],[1,3,65,'Bb'],[4,6,69,'Bb'],[7,8,65,'Bb'],[37,38,50,'bassBb'],[38,39,52,'bassBb']],
  sources:[['guide-bassoon-early','bassoon',32,33,57],['guide-oboe','oboe',35,36,65],['guide-flute','flute',36,37,72],['guide-oboe-late','oboe',37,38,64]],
  bed:[[0,4,45,'strings'],[4,9,50,'strings'],[9,13,53,'strings'],[13,17,48,'strings'],[17,20,50,'strings'],[20,23,52,'strings'],[23,26,53,'strings'],[26,29,55,'strings'],[29,32,53,'strings'],[32,35,45,'strings'],[35,37,48,'strings'],[37,39,50,'strings'],[9,11,62,'horn'],[18,21,65,'horn'],[24,27,67,'horn'],[30,33,62,'horn']],
  brief:{mark:'B',switchLength:4,pins:[14,21,26,30,34],incoming:'bassBb',landingBar:'22',landingWindow:2}}),
 transfer:make({id:'transfer',title:'雾中换谱 · 独立场',bpm:117,
  bars:[['pickup',0,2,'pickup'],['31',2,7,'5/8=2+3'],['32',7,12,'5/8=2+3'],['33',12,16,'2/4'],['34',16,20,'2/4','C'],['35',20,24,'2/4'],['36',24,30,'3/4']],
  own:[[0,2,46,'bassBb'],[2,4,48,'bassBb'],[4,5,46,'bassBb'],[5,7,45,'bassBb'],[27,28,65,'A'],[28,30,67,'A']],
  sources:[['transfer-oboe-early','oboe',24,25,69],['transfer-flute','flute',25,26,72],['transfer-bassoon','bassoon',26,27,53],['transfer-flute-late','flute',27,28,67]],
  bed:[[0,2,46,'strings'],[2,4,48,'strings'],[4,7,45,'strings'],[7,9,41,'strings'],[9,12,43,'strings'],[12,16,45,'strings'],[16,20,46,'strings'],[20,24,48,'strings'],[24,27,48,'strings'],[27,30,41,'strings'],[7,9,65,'horn'],[9,12,62,'horn'],[13,15,64,'horn'],[16,18,65,'horn'],[20,22,67,'horn']],
  brief:{mark:'C',switchLength:3,pins:[10,14,17,21,25],incoming:'A',landingBar:'36',landingWindow:2}}),
});
export const emptyDraft=()=>({map:[],restGroups:[],cueIds:[],switch:null,entranceAt:null,written:[]});
const rows=(d,k)=>Array.isArray(d?.[k])?d[k]:[];
const inside=(x,lo,hi)=>Number.isInteger(x)&&x>=lo&&x<=hi;
const overlaps=(a,b,c,d)=>a<d&&c<b;
const ownPart=(c)=>c.score.own.filter(n=>n.start>=c.score.bars.find(b=>b.id===c.brief.landingBar).start);
const firstOn=c=>ownPart(c)[0].start;
const startWindow=c=>firstOn(c)-c.brief.landingWindow;
const ownSilent=(c,b)=>b.meter!=='pickup'&&!c.score.own.some(n=>overlaps(b.start,b.end,n.start,n.end));
export const pitchLabel=midi=>Number.isInteger(midi)?['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][((midi%12)+12)%12]+(Math.floor(midi/12)-1):'未填';
export function staffLocation(c,t){
 const b=c.score.bars.find(x=>x.start<=t&&t<x.end);
 if(!b)return t===c.end?'末尾边界':'谱外';
 return (b.id==='pickup'?'弱起':b.id+' 小节')+' · 段内 '+(t-b.start)+' 格';
}
export function inspect(c,d){
 const {bars,sources,own}=c.score,sections={map:[],rest:[],cue:[],switch:[],entry:[]};
 const add=(k,code,fields={})=>sections[k].push({code,...fields});
 const map=rows(d,'map');
 for(const b of bars){
  const options=map.filter(x=>x?.id===b.id);
  if(options.length!==1){add('map',options.length?'map-duplicate':'map-missing',{id:b.id});continue;}
  const x=options[0];for(const [k,want] of [['start',b.start],['length',b.end-b.start],['meter',b.meter]])
   if(x[k]!==want)add('map','map-'+k,{id:b.id,want,actual:x[k]});
 }
 if(map.some(x=>!bars.some(b=>b.id===x?.id)))add('map','map-unknown');
 const covered=new Map();
 for(const [index,g] of rows(d,'restGroups').entries()){
  const i=bars.findIndex(b=>b.id===g?.first),j=bars.findIndex(b=>b.id===g?.last);
  if(i<0||j<i){add('rest','rest-order',{index});continue;}
  const span=bars.slice(i,j+1);
  for(const [n,b] of span.entries()){
   if(!ownSilent(c,b))add('rest','rest-not-silent',{id:b.id});
   if(n&&b.meter!==span[n-1].meter)add('rest','rest-meter-cut',{id:b.id});
   if(n&&b.mark)add('rest','rest-mark-cut',{id:b.id,mark:b.mark});
   if(covered.has(b.id))add('rest','rest-repeat',{id:b.id});
   covered.set(b.id,true);
  }
 }
 for(const b of bars)if(ownSilent(c,b)&&!covered.has(b.id))add('rest','rest-missing',{id:b.id});
 const ids=rows(d,'cueIds'),cue=sources.find(n=>ids.length===1&&n.id===ids[0]);
 if(!cue)add('cue','cue-count');
 else if(cue.start<startWindow(c)||cue.end>firstOn(c))add('cue','cue-window',{id:cue.id});
 const sw=d?.switch,boundary=bars.find(b=>b.mark===c.brief.mark).start;
 if(!sw)add('switch','switch-missing');
 else{
  if(sw.instrument!==c.brief.incoming)add('switch','switch-instrument',{want:c.brief.incoming});
  if(!c.brief.pins.includes(sw.start))add('switch','switch-pin',{actual:sw.start});
  if(sw.length!==c.brief.switchLength)add('switch','switch-length',{want:c.brief.switchLength,actual:sw.length});
  if(inside(sw.start,0,c.end-1)&&inside(sw.length,1,c.end)){
   const end=sw.start+sw.length;
   if(sw.start<boundary)add('switch','switch-mark',{mark:c.brief.mark});
   if(end>startWindow(c))add('switch','switch-cue-overlap');
   if(own.some(n=>overlaps(n.start,n.end,sw.start,end)))add('switch','switch-own-overlap');
  }
 }
 if(d?.entranceAt!==firstOn(c))add('entry','entry-first',{want:firstOn(c),actual:d?.entranceAt});
 const expected=ownPart(c),written=rows(d,'written');
 for(const [i,n] of expected.entries()){
  const actual=written[i],midi=n.sounding+INSTRUMENTS[n.instrument].offset;
  if(!actual)add('entry','note-missing',{i});
  else{
   if(actual.at!==n.start)add('entry','note-start',{i,want:n.start,actual:actual.at});
   if(actual.length!==n.end-n.start)add('entry','note-length',{i,want:n.end-n.start,actual:actual.length});
   if(actual.midi!==midi)add('entry','note-written',{i,want:midi,actual:actual.midi});
  }
 }
 if(written.length>expected.length)add('entry','note-extra');
 const passed=Object.entries(sections).filter(([,issues])=>!issues.length).map(([name])=>name);
 return {pass:passed.length===5,passed,sections};
}
const toNote=(c,n,role)=>({start:n.start,end:n.end,when:n.start*c.step,stop:n.end*c.step,midi:n.sounding,voice:n.instrument||n.voice,role,...(n.id?{id:n.id}:{})});
const selectionInside=(c,sw)=>sw&&Object.hasOwn(INSTRUMENTS,sw.instrument)&&inside(sw.start,0,c.end-1)&&inside(sw.length,1,c.end-sw.start);
function prepared(c,d){
 const switchPlan=selectionInside(c,d?.switch)?d.switch:null,switchEnd=switchPlan?switchPlan.start+switchPlan.length:Infinity;
 const initial=c.score.own[0].instrument;
 const inherited=c.score.own.filter(n=>n.start<firstOn(c)).map(n=>({start:n.start,end:n.end,written:n.sounding+INSTRUMENTS[n.instrument].offset}));
 const proposed=rows(d,'written').slice(0,2).filter(n=>inside(n?.at,0,c.end-1)&&inside(n?.length,1,c.end-n.at)&&inside(n?.midi,0,127))
  .map(n=>({start:n.at,end:n.at+n.length,written:n.midi}));
 const line=[...inherited,...proposed].sort((a,b)=>a.start-b.start),events=[];
 for(const n of line){
  if(switchPlan&&overlaps(n.start,n.end,switchPlan.start,switchEnd))continue;
  if(events.some(z=>overlaps(n.start,n.end,z.start,z.end)))continue; // one reed: malformed overlap never adds a second attack
  const instrument=n.start>=switchEnd?switchPlan.instrument:initial,sounding=n.written-INSTRUMENTS[instrument].offset;
  if(inside(sounding,0,127))events.push({...n,instrument,sounding});
 }
 return events;
}
export function audition(c,d,mode){
 let events;
 if(mode==='master')events=[...c.score.own.map(n=>toNote(c,n,'own')),...c.score.sources.map(n=>toNote(c,n,'source')),...c.bed.map(n=>toNote(c,n,'bed'))];
 else if(mode==='part')events=prepared(c,d).map(n=>toNote(c,n,'own'));
 else if(mode==='cue'){
  const ids=rows(d,'cueIds'),n=c.score.sources.find(s=>ids.length===1&&s.id===ids[0]);
  if(!n)return null;
  events=[toNote(c,n,'source')];
  // Cue audition is short, but clock still points at the original score ticks.
  const from=Math.max(0,n.start-1),until=Math.min(c.end,n.end+1);
  return {mode,events:events.map(s=>({...s,when:(s.start-from)*c.step,stop:(s.end-from)*c.step})),offset:from,step:c.step,duration:(until-from)*c.step};
 }else throw new TypeError('Unknown orchestral playback track');
 return {mode,events:events.sort((a,b)=>a.start-b.start),offset:0,step:c.step,duration:c.end*c.step};
}
