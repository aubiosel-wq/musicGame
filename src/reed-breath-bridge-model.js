const voice=n=>Object.freeze(n.map(Object.freeze));
const create=(id,title,bpm,meter,segments,shared,pitches,protectedTicks)=>Object.freeze({
 id,title,bpm,meter,step:30/bpm,end:segments.at(-1)[1],
 phrases:Object.freeze(segments.map(Object.freeze)),shared:Object.freeze(shared),
 pitches:voice(pitches),protectedTicks:voice(protectedTicks),
});
export const ROUNDS=Object.freeze({
 guide:create('guide','铜窗回廊',87,4,[[0,16,1,9],[18,34,1,9]],[16,18],
  [[0,4,62],[4,8,65],[8,11,64],[11,16,62],[18,22,69],[22,27,67],[27,31,65],[31,34,64]],
  [[0,5,11,12,18,27],[2,8,15,19,25,31]]),
 transfer:create('transfer','雨夜通道',105,3,[[0,24,2,10],[26,44,1,10]],[24,26],
  [[0,5,67],[5,9,70],[9,14,69],[14,18,72],[18,24,67],[26,31,65],[31,34,67],[34,39,70],[39,44,69]],
  [[0,2,13,19,26,31,36],[5,10,16,21,27,32,40]]),
});
const players=Object.freeze([0,1]), n=(x)=>Number.isInteger(x);
export const BREATH=2;
export function slot(r,t){return n(t)?r.phrases.find(([a,b])=>t>a&&t+BREATH<b)??null:null;}
const phraseFor=(r,t)=>r.phrases.find(([a,b])=>t>=a&&t<b);
const toneAt=(r,t)=>r.pitches.find(([a,b])=>t>=a&&t<b)?.[2]??null;
const own=(d,i)=>Array.isArray(d?.[i])?d[i]:[];
export function revise(r,d,i,t){
 if(!players.includes(i)||!n(t)||t<0||t>=r.end)return own(d,0).length||own(d,1).length?[...players.map(k=>[...own(d,k)])]:[[],[]];
 return players.map(j=>j!==i?[...own(d,j)]:own(d,j).includes(t)?own(d,j).filter(x=>x!==t):[...own(d,j),t].sort((a,b)=>a-b));
}
export function take(r,draft){
 const at=players.map(i=>own(draft,i).filter(t=>n(t)&&t>=0&&t<r.end));
 const rests=players.map(i=>Array.from({length:r.end},(_,t)=>at[i].some(a=>t>=a&&t<a+BREATH)));
 return Array.from({length:r.end},(_,t)=>{
  const midi=toneAt(r,t);
  return {t,midi,heard:players.map(i=>midi!==null&&!rests[i][t]),breaths:players.map(i=>rests[i][t]),phrase:r.phrases.indexOf(phraseFor(r,t))};
 });
}
export function assess(r,draft){
 const heard=take(r,draft),issues=[],stats=[];
 for(const i of players){
  const at=own(draft,i);
  for(const start of at){
   if(!slot(r,start))issues.push({code:'slot',i,start});
   else if(r.protectedTicks[i].some(t=>t>=start&&t<start+BREATH))issues.push({code:'exposed',i,start});
  }
  const sorted=at.filter(n).slice().sort((a,b)=>a-b);
  for(let p=1;p<sorted.length;p++)if(sorted[p]<=sorted[p-1]+BREATH)issues.push({code:'self-gap',i,start:sorted[p]});
  const per=r.phrases.map(([a,b,count,cap],j)=>{
   const k=at.filter(t=>n(t)&&t>=a&&t<b).length;
   if(k!==count)issues.push({code:'count',i,j,k,count});
   let run=0,max=0;
   for(let t=a;t<b;t++){
    run=heard[t].heard[i]?run+1:0;max=Math.max(max,run);
   }
   if(max>cap)issues.push({code:'limit',i,j,max,cap});
   return {max,cap,k,count};
  });
  stats.push(per);
 }
 for(const a of heard)if(a.midi!==null&&!a.heard.some(Boolean))issues.push({code:'hole',t:a.t});
 return {pass:issues.length===0,issues,stats};
}
export function schedule(r,draft,solo=null){
 const score=take(r,draft),segments=[];
 for(const i of players){
  if(solo!==null&&solo!==i)continue;
  for(let t=0;t<score.length;){
   if(!score[t].heard[i]){t++;continue;}
   const start=t,midi=score[t++].midi;
   while(t<score.length&&score[t].heard[i]&&score[t].midi===midi)t++;
   segments.push({i,midi,from:start,to:t,when:start*r.step,stop:t*r.step});
  }
 }
 return {duration:r.end*r.step,step:r.step,segments};
}
