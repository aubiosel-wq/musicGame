export const VOICES=Object.freeze({
 bass:{label:'低音',keys:[[43,'A'],[48,'S']],range:[41,48],wave:'sine'},
 inner:{label:'中声部',keys:[[52,'D'],[55,'F']],range:[49,59],wave:'triangle'},
 high:{label:'上声部',keys:[[60,'J'],[62,'K'],[64,'L']],range:[60,68],wave:'sine'}
});
export const PARTS=Object.keys(VOICES);
export const KEYS=Object.fromEntries(PARTS.flatMap(v=>VOICES[v].keys.map(([p,k])=>[k.toLowerCase(),p])));
export const BEATS=8,COUNT_IN=2,ONSET=.155,DURATION=.18;
const make=(rows)=>rows.map(([at,len,pitch])=>({at,len,pitch:pitch??null}));
export const SCORES=Object.freeze({
 guide:{title:'雪杉室 · 长音与再触键',bpm:72,voices:{
  bass:make([[0,2,48],[2,1,43],[3,1],[4,2,48],[6,2,43]]),
  inner:make([[0,.5],[.5,.5,52],[1,.5],[1.5,.5,52],[2,1,55],[3,1,55],[4,1,52],[5,.5],[5.5,.5,52],[6,.5,55],[6.5,.5],[7,1,55]]),
  high:make([[0,2,64],[2,1,62],[3,1,60],[4,2,60],[6,1,62],[7,1,64]])}},
 transfer:{title:'白铜室 · 换位与时值',bpm:84,voices:{
  bass:make([[0,1,43],[1,1],[2,2,48],[4,2,43],[6,1,48],[7,1]]),
  inner:make([[0,1,55],[1,.5,52],[1.5,.5],[2,.5,55],[2.5,.5],[3,.5,55],[3.5,.5],[4,2,52],[6,.5],[6.5,.5,52],[7,1,55]]),
  high:make([[0,2,62],[2,.5,64],[2.5,.5],[3,1,62],[4,.5,64],[4.5,.5],[5,1,62],[6,2,60]])}}
});
export function partForPitch(p){
 return Number.isInteger(p)?PARTS.find(k=>p>=VOICES[k].range[0]&&p<=VOICES[k].range[1])||null:null;
}
export const HZ=p=>440*2**((p-69)/12);
export const noteName=p=>p===null?'休止':['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][p%12]+(Math.floor(p/12)-1);
export const rhythmName=len=>({'.5':'八分','0.5':'八分','1':'四分','2':'二分'}[len]);
export function midiNote(bytes){
 if(!(Array.isArray(bytes)||bytes instanceof Uint8Array)||bytes.length!==3)return null;
 const [s,p,v]=bytes;if(![s,p,v].every(Number.isInteger)||s<128||s>159||p<0||p>127||v<0||v>127)return null;
 const voice=partForPitch(p);if(!voice)return null;
 return{kind:(s>>4)===9&&v>0?'down':'up',channel:s&15,pitch:p,voice};
}
export function stemPlan(score,part='all'){
 const q=60/score.bpm;
 const chosen=part==='all'?PARTS:PARTS.includes(part)?[part]:[];
 return{seconds:BEATS*q,events:chosen.flatMap(voice=>score.voices[voice].filter(e=>e.pitch!==null).map(e=>({...e,voice,seconds:e.at*q,duration:e.len*q}))).sort((a,b)=>a.seconds-b.seconds)};
}
export function gradeTake(score,played){
 const used=new Set(),parts={};let pass=true;
 for(const voice of PARTS){
  const notes=score.voices[voice].filter(n=>n.pitch!==null);
  const rows=notes.map(n=>{
   const possible=played.map((g,i)=>({i,g,dist:Math.abs(g.down-n.at)})).filter(({i,g,dist})=>!used.has(i)&&g.pitch===n.pitch&&dist<=.33).sort((a,b)=>a.dist-b.dist);
   if(!possible.length)return{...n,onset:false,hold:false,kind:'missing'};
   const {i,g,dist}=possible[0];used.add(i);
   const onset=dist<=ONSET,held=Number.isFinite(g.up)&&g.up>=g.down?g.up-g.down:null,hold=held!==null&&Math.abs(held-n.len)<=DURATION;
   const kind=held===null?'unreleased':!hold?(held<n.len?'short':'long'):!onset?'offbeat':'pass';
   return{...n,onset,hold,kind,held,delta:g.down-n.at};
  });
  const extra=played.filter((e,i)=>partForPitch(e.pitch)===voice&&!used.has(i)).length;
  const role={rows,expected:notes.length,onset:rows.filter(r=>r.onset).length,held:rows.filter(r=>r.hold).length,extra,
   omitted:rows.filter(r=>r.kind==='missing').length,short:rows.filter(r=>r.kind==='short').length,long:rows.filter(r=>r.kind==='long').length,unreleased:rows.filter(r=>r.kind==='unreleased').length};
  role.pass=role.onset===role.expected&&role.held===role.expected&&extra===0;pass&&=role.pass;parts[voice]=role;
 }
 return{parts,pass};
}
