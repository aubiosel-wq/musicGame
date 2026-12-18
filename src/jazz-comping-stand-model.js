export const LOW=49,HIGH=72;
export const pc=p=>((p%12)+12)%12;
export const freq=p=>440*2**((p-69)/12);
const pitchNames=['C','C♯','D','E♭','E','F','F♯','G','G♯','A','B♭','B'];
export const pitchName=p=>pitchNames[pc(p)]+(Math.floor(p/12)-1);
const deep=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){for(const v of Object.values(x))deep(v);Object.freeze(x);}return x;};
const h=(at,end,symbol,bass,essential,optional=[])=>({at,end,symbol,bass,essential,optional});
const row=(at,len,pitches)=>({at,len,pitches});
const seed=(id,title,tempo,beats,chords,space,lead)=>({id,title,tempo,beats,step:60/tempo/2,end:beats*8,chords,space,lead});
export const CASES=deep({
 guide:seed('guide','洛桥夜班',104,4,[
  h(0,8,'Dm7',38,[5,0],[9]),h(8,16,'G7',43,[11,5],[2]),h(16,20,'Cmaj7',36,[4,11],[7]),
  h(20,24,'A7',45,[1,7],[4]),h(24,32,'Dm7',38,[5,0],[9]),
 ],[[11,14],[26,30]],[
  [0,1.3,74],[3,1,77],[5,1.6,76],[8,.7,79],[11,1.1,77],[12.5,1.3,74],[14.5,1,71],
  [16,1.5,72],[18,1.5,76],[20,.7,73],[22,1,76],[24,1,74],[26,.9,81],[27,1,77],[28.5,1.4,74],[30.5,1.4,77],
 ]),
 transfer:seed('transfer','下一站，侧门',128,3,[
  h(0,6,'Bm7♭5',47,[2,5,9]),h(6,9,'E7',40,[8,2],[11]),h(9,12,'Am7',45,[0,7],[4]),
  h(12,18,'Dm7',38,[5,0],[9]),h(18,24,'Am6',45,[0,6],[4]),
 ],[[2,4],[15,17],[21,23]],[
  [0,.9,77],[2,.8,81],[3,.8,77],[5,.8,74],[6,1.1,76],[8,.8,80],[9,.8,81],[10.5,1.1,79],
  [12,1,77],[14,.7,76],[15,.9,74],[16,.8,77],[17,.8,81],[18,1.1,84],[20,.8,81],[21,.8,78],[22,.8,76],[23,.8,81],
 ]),
});
export const DEMO=deep([
 row(1,2,[53,57,60]),row(9,2,[53,59,62]),row(17,2,[52,55,59]),row(21,2,[55,61,64]),row(30,2,[53,57,60]),
]);
export const pitchIn=p=>Number.isInteger(p)&&p>=LOW&&p<=HIGH;
export const overlap=(a,b,c,d)=>a<d&&c<b;
export const chordAt=(brief,t)=>brief.chords.find(c=>c.at<=t&&t<c.end);
export const spaceAt=(brief,t)=>brief.space.find(([a,b])=>a<=t&&t<b);
export const copyDraft=d=>d.map(({at,len,pitches})=>row(at,len,[...pitches]));
export const sortDraft=d=>copyDraft(d).sort((a,b)=>a.at-b.at).map(e=>({...e,pitches:e.pitches.sort((a,b)=>a-b)}));
export function locate(brief,tick){
 const size=brief.beats*2,bar=Math.floor(tick/size)+1,beat=Math.floor(tick%size/2)+1;
 return `第 ${bar} 小节 · ${beat}${tick%2?'&':''}`;
}
export function revise(draft,at,len,pitches){
 const next=draft.filter(e=>e.at!==at);
 if(pitches.length)next.push(row(at,len,[...new Set(pitches)]));
 return sortDraft(next);
}
const basics=(c,e)=>e&&Number.isInteger(e.at)&&e.at>=0&&e.at<c.end&&[1,2,3].includes(e.len)&&Array.isArray(e.pitches)&&e.pitches.length>=1&&e.pitches.length<=3&&e.pitches.every(pitchIn)&&new Set(e.pitches).size===e.pitches.length;
export function assess(brief,draft){
 const issues=[],used=new Map(brief.chords.map(c=>[c,0])),events=[];
 for(const e of draft){
  if(!basics(brief,e)){issues.push({code:'shape'});continue;}
  const c=chordAt(brief,e.at),end=e.at+e.len;
  used.set(c,used.get(c)+1);
  const classes=new Set(e.pitches.map(pc));
  const missing=c.essential.filter(p=>!classes.has(p));
  const outside=[...classes].filter(p=>!c.essential.includes(p)&&!c.optional.includes(p));
  if(missing.length||outside.length||classes.size!==e.pitches.length||classes.size<2||Math.max(...e.pitches)-Math.min(...e.pitches)>16)
   issues.push({code:'voicing',at:e.at,chord:c.symbol,missing,outside});
  if(end>c.end)issues.push({code:'change',at:e.at,end,limit:c.end,chord:c.symbol});
  for(const [a,b] of brief.space)if(overlap(e.at,end,a,b))issues.push({code:'space',at:e.at,end,start:a,stop:b});
  for(const prev of events)if(overlap(e.at,end,prev.at,prev.at+prev.len))issues.push({code:'stack',at:e.at,other:prev.at});
  events.push(e);
 }
 for(const [c,num] of used)if(num<1||num>2)issues.push({code:'coverage',chord:c.symbol,at:c.at,num});
 if(events.length<5||events.length>6)issues.push({code:'count',num:events.length});
 const sync=events.filter(e=>e.at%2===1).length;
 if(sync<2)issues.push({code:'sync',num:sync});
 return {pass:issues.length===0,issues,count:events.length,sync};
}
const signature=draft=>JSON.stringify(sortDraft(draft));
export function compare(c,a,b){
 const both=assess(c,a).pass&&assess(c,b).pass,distinct=signature(a)!==signature(b);
 return {pass:both&&distinct,both,distinct};
}
const clip=(brief,at,end)=>{
 if(spaceAt(brief,at))return at;
 const next=brief.space.find(([a])=>a>at);
 return Math.min(end,next?.[0]??brief.end,brief.end);
};
export function scorePlan(brief,draft=[],mode='mix'){
 const events=[];
 const push=(voice,midi,at,end,amp)=>{if(end>at)events.push({voice,midi,at,end,amp});};
 if(mode!=='piano'){
  for(const [at,d,m] of brief.lead)push('lead',m,at,at+d,.108);
  for(const h of brief.chords){
   for(let at=h.at;at<h.end;at+=2){
    const n=Math.floor((at-h.at)/2),m=n%3===1?h.bass+(h.symbol==='Bm7♭5'?6:7):h.bass;
    push('bass',m,at,clip(brief,at,Math.min(h.end,at+1.38)),n===0?.125:.095);
   }
  }
  for(let at=0;at<brief.end;at+=1){
   if(at%2===0||at%4===3){
    const accent=at%(brief.beats*2)===0;
    push(accent?'kick':'tick',accent?34:94,at,clip(brief,at,at+(accent?.38:.21)),accent?.069:.052);
   }
  }
 }
 if(mode!=='no-piano')for(const e of draft)if(basics(brief,e)){
  const end=Math.min(brief.end,e.at+e.len);
  for(const p of [...e.pitches].sort((a,b)=>a-b))push('piano',p,e.at,end,e.at%2?.058:.052);
 }
 return {duration:brief.end*brief.step,step:brief.step,events:events.sort((a,b)=>a.at-b.at)};
}
