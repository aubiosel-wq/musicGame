const instrument=(name,short,partOffset,window,center,rise,strength,harmonics,color)=>Object.freeze({name,short,partOffset,window:Object.freeze(window),center:Object.freeze(center),rise,strength,harmonics:Object.freeze(harmonics),color});
export const INSTRUMENTS=Object.freeze({
 clarinet:instrument('B♭ 单簧管','CL / B♭',2,[50,89],[55,81],.038,.98,[1,.15,.54,.07,.29,.04,.11],'#8addd1'),
 horn:instrument('F 圆号','HN / F',7,[41,77],[48,71],.082,1.27,[1,.46,.26,.18,.10,.06,.04],'#ffbd76'),
 viola:instrument('中提琴','VLA / C',0,[48,84],[53,79],.052,.92,[1,.52,.4,.29,.24,.19,.11],'#f2a9cd'),
 bassoon:instrument('大管','BSN / C',0,[34,75],[41,67],.069,1.07,[1,.4,.5,.17,.32,.1,.08],'#a2b1ef')
});
export const ROLES=Object.freeze({
 lead:Object.freeze({label:'前景',en:'LEAD',color:'#ffd093',pan:-.17}),
 answer:Object.freeze({label:'回应',en:'ANSWER',color:'#8ff4d5',pan:.23}),
 floor:Object.freeze({label:'低音',en:'FLOOR',color:'#bdb8ff',pan:.02})
});
export const ARTICULATIONS=Object.freeze({
 legato:Object.freeze({label:'连奏',ratio:1.04,rise:.87,hold:.88,release:.035}),
 tenuto:Object.freeze({label:'保持音',ratio:.93,rise:1.0,hold:.78,release:.035}),
 staccato:Object.freeze({label:'断奏',ratio:.47,rise:.62,hold:.62,release:.030}),
 marcato:Object.freeze({label:'重音',ratio:.71,rise:.68,hold:.49,release:.047}),
 pizzicato:Object.freeze({label:'拨奏 · 仅中提琴',ratio:.61,rise:.20,hold:.14,release:.028})
});
export const DYNAMICS=Object.freeze({pp:.19,p:.34,mp:.51,mf:.76,f:1.03});
export const ROLE_IDS=Object.freeze(Object.keys(ROLES)),INSTRUMENT_IDS=Object.freeze(Object.keys(INSTRUMENTS));
const freezeNotes=seq=>Object.freeze(seq.map(n=>Object.freeze(n)));
const source=(lead,answer,floor)=>Object.freeze({lead:freezeNotes(lead),answer:freezeNotes(answer),floor:freezeNotes(floor)});
export const BRIEFS=Object.freeze({
 guide:Object.freeze({id:'guide',label:'午后序曲',code:'MATINEE / 01',bpm:76,beats:8,
  brief:'前景旋律连贯；回应有清楚间隙；低音每次保持，直到下一个和声。保持三条线的轮廓。',
  limits:'前景连接：连续位点的模型间隙 ≤ 90 ms；回应每音模型余隙 ≥ 125 ms；低音占比 ≥ 86%。',
  roles:Object.freeze({lead:'linked',answer:'separate',floor:'floorHold'}),gap:.125,leadSpace:3,lowSpace:7,
  phrase:source([[0,1,69],[1,1,72],[2,1,74],[3,1,76],[4,1.5,74],[5.5,.5,72],[6,2,69]],
   [[.5,.5,60],[1.5,.5,64],[2.5,.5,62],[3.5,.5,65],[4.5,.5,64],[5.5,.5,62],[6.5,.5,64],[7.5,.5,60]],
   [[0,2,45],[2,2,41],[4,2,43],[6,2,45]])}),
 transfer:Object.freeze({id:'transfer',label:'夜航序曲',code:'NIGHT CROSSING / 02',bpm:104,beats:8,
  brief:'新旋律要有清楚的脉冲；回应须保持连贯；低音只给短脉冲。注意新速度、音区和拍点。',
  limits:'前景与低音每音模型余隙 ≥ 95 ms；前景起音 ≤ 68 ms；回应在连续位点的间隙 ≤ 90 ms。',
  roles:Object.freeze({lead:'pulse',answer:'linked',floor:'separate'}),gap:.095,leadSpace:4,lowSpace:7,
  phrase:source([[0,.5,74],[.5,.5,77],[1,.5,79],[2,.75,81],[3,1,77],[4,.5,76],[4.5,.5,74],[6,1,74],[7,1,77]],
   [[0,1.5,65],[1.5,.5,67],[2,1,69],[3,1,70],[4,1,69],[5,1,67],[6,2,65]],
   [[0,1.25,46],[2,.75,43],[4,.75,45],[6,1,38]])})
});
const plan=(inst,oct,art,dyn,written=null)=>({inst,oct,art,dyn,written});
export function draftFor(which='guide'){
 if(which==='guide')return {lead:plan('horn',0,'staccato','mp'),answer:plan('clarinet',0,'legato','f'),floor:plan('viola',0,'marcato','p')};
 return {lead:plan('viola',-1,'legato','mp'),answer:plan('horn',0,'marcato','mf'),floor:plan('bassoon',0,'tenuto','mp')};
}
export const copyPlan=p=>Object.fromEntries(ROLE_IDS.map(k=>[k,{...p[k]}]));
const pitchClassNames=['C','C♯/D♭','D','D♯/E♭','E','F','F♯/G♭','G','G♯/A♭','A','A♯/B♭','B'];
export function pitchName(midi){const oct=Math.floor(midi/12)-1;return pitchClassNames[((midi%12)+12)%12].split('/').map(n=>n+oct).join(' / ');}
export const midiHertz=m=>440*2**((m-69)/12);
export const concertToWritten=(midi,inst)=>midi+INSTRUMENTS[inst].partOffset;
export const writtenToConcert=(midi,inst)=>midi-INSTRUMENTS[inst].partOffset;
const inWindow=(m,[lo,hi])=>m>=lo&&m<=hi;
function validRow(row){
 return row&&Object.hasOwn(INSTRUMENTS,row.inst)&&[-1,0,1].includes(row.oct)&&Object.hasOwn(ARTICULATIONS,row.art)&&Object.hasOwn(DYNAMICS,row.dyn);
}
export function eventsFor(brief,role,row){
 if(!validRow(row))return [];
 const inst=INSTRUMENTS[row.inst],art=ARTICULATIONS[row.art],sec=60/brief.bpm;
 return brief.phrase[role].map(([beat,len,m],i)=>{
  const pitch=m+row.oct*12,sound=sec*len*art.ratio;
  const rise=Math.min(sound*.49,inst.rise*art.rise*(inWindow(pitch,inst.center)?1:1.24));
  const peak=inst.strength*DYNAMICS[row.dyn]*(row.art==='marcato'?1.17:1);
  return {i,role,beat,len,pitch,written:concertToWritten(pitch,row.inst),at:beat*sec,rise,sound,release:art.release,peak,hold:art.hold,inst:row.inst,art:row.art,playable:inWindow(pitch,inst.window)&&!(row.art==='pizzicato'&&row.inst!=='viola')};
 });
}
export function gainAt(event,seconds){
 const t=seconds-event.at;
 if(!event.playable||t<=0||t>=event.sound+event.release)return 0;
 if(t<=event.rise)return event.peak*t/event.rise;
 if(t<event.sound)return event.peak*(1+(event.hold-1)*(t-event.rise)/(event.sound-event.rise));
 return event.peak*event.hold*(1-(t-event.sound)/event.release);
}
export function activeWindow(event,level=.035){
 if(!event.playable||event.peak<=level)return null;
 const sustain=event.peak*event.hold;
 const over=sustain>level?event.sound+event.release*(1-level/sustain):
  event.rise+(event.sound-event.rise)*(event.peak-level)/(event.peak-sustain);
 return [event.at+event.rise*level/event.peak,event.at+over];
}
export function overlapWindow(a,b){
 const ax=activeWindow(a),bx=activeWindow(b);
 if(!ax||!bx)return null;
 const start=Math.max(ax[0],bx[0]),end=Math.min(ax[1],bx[1]);
 return end-start>1e-8?[start,end]:null;
}
const where=(beat)=>'第 '+(beat+1).toLocaleString('en',{maximumFractionDigits:2})+' 拍';
const res=(code,role,detail,beat=null)=>({code,role,detail,beat});
export function inspectScore(brief,score){
 const issues=[],byRole={},parts={};
 for(const role of ROLE_IDS){
  const row=score?.[role],events=eventsFor(brief,role,row);parts[role]=events;
  if(!events.length){issues.push(res('draft',role,'检查乐器、音区、力度与奏法设置。'));continue;}
  const inst=INSTRUMENTS[row.inst],range=events.find(e=>!inWindow(e.pitch,inst.window));
  if(range)issues.push(res('range',role,where(range.beat)+'的 '+pitchName(range.pitch)+' 超出 '+inst.name+' 的模拟实音窗口。',range.beat));
  if(row.art==='pizzicato'&&row.inst!=='viola')issues.push(res('instrument-art',role,'只有中提琴有拨奏路线；当前声部不会发声。'));
  const outside=events.filter(e=>!inWindow(e.pitch,inst.center));
  if(!range&&outside.length>Math.floor(events.length/3))issues.push(res('tessitura',role,outside.length+'/'+events.length+' 音集中在本工单的舒适音区外。第一处：'+where(outside[0].beat)+'。',outside[0].beat));
  if(!Number.isInteger(row.written)||row.written!==events[0].written)issues.push(res('written',role,'首音实音 '+pitchName(events[0].pitch)+' → 谱面标记'+(Number.isInteger(row.written)?' '+pitchName(row.written)+' 不符':'未填写')+'。'));
  if(row.dyn==='pp')issues.push(res('audibility',role,'导演要求保留这条线；pp 低于本模拟的听辨下限。'));
  const requirement=brief.roles[role];
  if(requirement==='linked'){
   for(let i=0;i<events.length-1;i++){
    const a=events[i],b=events[i+1];
    if(Math.abs(a.beat+a.len-b.beat)>.00001)continue;
    const gap=b.at-a.at-a.sound-a.release;
    if(gap>.09){issues.push(res('connected',role,where(b.beat)+'前出现 '+Math.round(gap*1000)+' ms 间隙，高于 90 ms。',b.beat));break;}
   }
  }else if(requirement==='floorHold'){
   const e=events.find(e=>e.sound/(e.len*60/brief.bpm)<.86);
   if(e)issues.push(res('hold',role,where(e.beat)+'的实发时长小于谱面时值的 86%。',e.beat));
  }else{
   const e=events.find(e=>e.len*60/brief.bpm-e.sound-e.release<brief.gap);
   if(e){
    const gap=Math.round((e.len*60/brief.bpm-e.sound-e.release)*1000);
    issues.push(res('separation',role,where(e.beat)+'的时值内余隙 '+gap+' ms，低于 '+Math.round(brief.gap*1000)+' ms。',e.beat));
   }
   if(requirement==='pulse'){
    const slow=events.find(e=>e.rise>.068);
    if(slow)issues.push(res('attack',role,where(slow.beat)+'的模型起音 '+Math.round(slow.rise*1000)+' ms，超过 68 ms。',slow.beat));
   }
  }
  byRole[role]={window:inst.window,center:inst.center,min:Math.min(...events.map(e=>e.pitch)),max:Math.max(...events.map(e=>e.pitch)),written:events[0].written,playable:events.every(e=>e.playable),centerCount:events.length-outside.length,noteCount:events.length};
 }
 const assigned=ROLE_IDS.map(k=>score?.[k]?.inst).filter(k=>INSTRUMENT_IDS.includes(k));
 if(new Set(assigned).size!==assigned.length)issues.push(res('seat',null,'一个座位只有一名演奏员，不能同时分配两条独立声部。'));
 if(!assigned.some(k=>INSTRUMENTS[k].partOffset!==0))issues.push(res('transposer',null,'至少给一件移调乐器一条线，以便核验可用分谱。'));
 const rolesAt=(except,t)=>ROLE_IDS.filter(k=>k!==except).flatMap(k=>parts[k].filter(e=>gainAt(e,t)>.035));
 let worstDb=Infinity,worstBeat=null;
 const firstGap=(upper,lower,min)=>{
  let earliest=null;
  for(const a of upper)for(const b of lower){
   if(a.pitch-b.pitch>=min)continue;
   const overlapping=overlapWindow(a,b);
   if(overlapping&&(!earliest||overlapping[0]<earliest[0]))earliest=overlapping;
  }
  return earliest?earliest[0]*brief.bpm/60:null;
 };
 const leadGap=firstGap(parts.lead,parts.answer,brief.leadSpace);
 if(leadGap!==null)issues.push(res('lead-space','answer',where(leadGap)+'附近的回应离前景不足 '+brief.leadSpace+' 半音或压到其上。',leadGap));
 const floorGap=firstGap([...parts.lead,...parts.answer],parts.floor,brief.lowSpace);
 if(floorGap!==null)issues.push(res('floor-space','floor',where(floorGap)+'附近的低音离在发声的上层不足 '+brief.lowSpace+' 半音。',floorGap));
 for(const lead of parts.lead){
  if(!lead.playable)continue;
  for(const fraction of [.15,.57,.78]){
   const t=lead.at+lead.rise+(lead.sound-lead.rise)*fraction;
   const active=rolesAt('lead',t);
   const mask=Math.hypot(...active.map(e=>gainAt(e,t)*(Math.abs(lead.pitch-e.pitch)<=7?1:.57)));
   if(mask>0){
    const db=20*Math.log10(gainAt(lead,t)/mask);if(db<worstDb){worstDb=db;worstBeat=lead.beat;}
   }
  }
 }
 if(worstDb<2.5)issues.push(res('clarity','lead',where(worstBeat)+'处模型相对幅度优势只有 '+worstDb.toFixed(1)+' dB，需要 ≥ +2.5 dB；试听 B，比较力度或音区。',worstBeat));
 return {pass:issues.length===0,issues,byRole,parts,worstDb:Number.isFinite(worstDb)?worstDb:null,worstBeat};
}
