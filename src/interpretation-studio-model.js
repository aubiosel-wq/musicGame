export const BEATS=12;
export const REGIONS=Object.freeze(['开句','提问','回应','收束'].map((label,i)=>Object.freeze({i,label,start:i*3,end:(i+1)*3})));
export const ENVELOPES=Object.freeze({
 upper:Object.freeze({channel:0,velocity:76,gateMs:158,attackMs:9,decayMs:73,peak:.16,sustain:.37}),
 bass:Object.freeze({channel:1,velocity:59,gateMs:177,attackMs:12,decayMs:90,peak:.10,sustain:.33}),
 edge:Object.freeze({channel:2,velocity:47,gateMs:37,attackMs:3,decayMs:18,peak:.057,sustain:.20})
});
const S=(...rows)=>Object.freeze(rows.map(([beat,length,pitch,voice='upper'],i)=>Object.freeze({id:i+1,beat,length,pitch,voice})));
const T=(name,ms)=>Object.freeze({name,ms:Object.freeze(ms)});
const guideNotes=S([0,.5,67],[.5,.5,71],[1,1,74],[2,1,71],[3,.5,69],[3.5,.5,72],[4,1,74],[5,1,78],
 [6,1,79],[7,.5,76],[7.5,.5,74],[8,1,72],[9,1,71],[10,1,69],[11,1,67],
 [0,2,55,'bass'],[2,1,50,'bass'],[3,2,57,'bass'],[5,1,50,'bass'],[6,2,55,'bass'],[8,1,48,'bass'],[9,1,52,'bass'],[10,1,50,'bass'],[11,1,55,'bass']);
const transferNotes=S([0,1,74],[1,.5,69],[1.5,.5,65],[2,1,67],[3,1,70],[4,.5,69],[4.5,.5,67],[5,1,64],
 [6,.5,65],[6.5,.5,69],[7,1,74],[8,1,76],[9,.5,77],[9.5,.5,76],[10,1,73],[11,1,74],
 [0,2,50,'bass'],[2,1,43,'bass'],[3,2,46,'bass'],[5,1,45,'bass'],[6,2,50,'bass'],[8,1,48,'bass'],[9,1,46,'bass'],[10,1,45,'bass'],[11,1,50,'bass']);
export const STUDIES=Object.freeze({
 guide:Object.freeze({id:'guide',name:'树影小句',code:'ARBOR / 01',key:'G 大调',sf:1,minor:false,notes:guideNotes,versions:Object.freeze([
  T('A',[510,530,560, 480,500,520, 500,540,560, 510,535,555]),
  T('B',[450,470,510, 590,625,635, 450,470,500, 530,515,555])
 ])}),
 transfer:Object.freeze({id:'transfer',name:'回港小句',code:'HARBOR / 02',key:'D 小调',sf:-1,minor:true,notes:transferNotes,versions:Object.freeze([
  T('A',[485,510,535, 525,540,535, 510,500,530, 530,545,555]),
  T('B',[485,550,495, 500,680,670, 590,410,440, 505,420,555])
 ])})
});
const PC=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const noteName=(n)=>PC[n%12]+(Math.floor(n/12)-1);
export const midiHz=(n)=>440*2**((n-69)/12);
export const version=(study,id)=>study.versions.find(x=>x.name===id);
export function cumulative(ms){const a=[0];for(const v of ms)a.push(a.at(-1)+v);return a;}
export function atBeat(track,beat){
 const n=Math.max(0,Math.min(track.length,beat)),k=Math.floor(n);
 return k===track.length?track[k]:track[k]+(track[k+1]-track[k])*(n-k);
}
export function regionTimes(study,i){
 const {start,end}=REGIONS[i];
 const [a,b]=study.versions.map(v=>cumulative(v.ms));
 return {a0:a[start],a1:a[end],b0:b[start],b1:b[end],a:a[end]-a[start],b:b[end]-b[start],
  delta:b[end]-b[start]-a[end]+a[start]};
}
export const direction=(diff)=>diff>25?'expand':diff< -25?'compress':'same';
export function scoreAnswers(study,markers,total){
 const parts=REGIONS.map((_,i)=>{const target=direction(regionTimes(study,i).delta);return {i,target,pass:markers?.[i]===target};});
 const [a,b]=study.versions.map(v=>cumulative(v.ms).at(-1)),global=direction(b-a),whole=total===global;
 return {whole,global,parts,count:parts.reduce((s,p)=>s+Number(p.pass),0),pass:whole&&parts.every(p=>p.pass)};
}
export function compilePerformance(study,id,region=null){
 const v=version(study,id);if(!v)return null;
 const track=cumulative(v.ms),r=region===null?{start:0,end:BEATS}:REGIONS[region];
 if(!r)return null;
 const start=track[r.start],end=track[r.end],events=[];
 for(const n of study.notes){
  if(n.beat<r.start||n.beat>=r.end)continue;
  events.push({...n,atMs:atBeat(track,n.beat)-start,...ENVELOPES[n.voice]});
 }
 events.sort((a,b)=>a.atMs-b.atMs||a.id-b.id);
 return {id,region,track,events,startMs:start,durationMs:end-start};
}
export function evidenceCsv(study){
 const data=['line_type,score_beat,note_midi,notated_length_beats,velocity,fixed_web_gate_ms,A_onset_ms,B_onset_ms,A_beat_duration_ms,B_beat_duration_ms,fixed_attack_ms,fixed_decay_ms,peak_linear,sustain_ratio'];
 const [a,b]=study.versions.map(v=>cumulative(v.ms));
 for(let i=0;i<BEATS;i++)data.push(['beat',i+1,'','','','',a[i],b[i],a[i+1]-a[i],b[i+1]-b[i],'','','',''].join(','));
 for(const n of [...study.notes].sort((u,v)=>u.beat-v.beat||u.id-v.id)){
  const e=ENVELOPES[n.voice];data.push(['note',1+n.beat,n.pitch,n.length,e.velocity,e.gateMs,atBeat(a,n.beat),atBeat(b,n.beat),'','',e.attackMs,e.decayMs,e.peak,e.sustain].join(','));
 }
 return data.join('\n')+'\n';
}
const PPQ=480;
const ascii=s=>Array.from(s,c=>c.charCodeAt(0));
const be=(x,bytes)=>Array.from({length:bytes},(_,i)=>(x>>>((bytes-i-1)*8))&255);
const varlen=value=>{let n=value>>>0;const bytes=[n&127];while((n>>>=7)>0)bytes.unshift((n&127)|128);return bytes;};
export function tempoMidi(study,id){
 const v=version(study,id);if(!v)return null;
 // Format 0. Only FF 51 tempo payloads vary across the two files. Matching gates belong to the live experimental renderer, not generic MIDI output.
 const messages=[{at:0,order:0,v:[0xff,0x58,4,3,2,24,8]},{at:0,order:1,v:[0xff,0x59,2,study.sf&255,study.minor?1:0]}];
 for(const [i,ms]of v.ms.entries())messages.push({at:i*PPQ,order:2,v:[0xff,0x51,3,...be(ms*1000,3)]});
 for(const e of study.notes){
  const p=ENVELOPES[e.voice];
  messages.push({at:e.beat*PPQ,order:4,v:[0x90|p.channel,e.pitch,p.velocity]});
  messages.push({at:(e.beat+e.length)*PPQ,order:3,v:[0x80|p.channel,e.pitch,0]});
 }
 messages.push({at:BEATS*PPQ,order:9,v:[0xff,0x2f,0]});
 messages.sort((a,b)=>a.at-b.at||a.order-b.order);
 let prior=0;const track=[];
 for(const e of messages){track.push(...varlen(e.at-prior),...e.v);prior=e.at;}
 return new Uint8Array([...ascii('MThd'),...be(6,4),0,0,0,1,...be(PPQ,2),...ascii('MTrk'),...be(track.length,4),...track]);
}
