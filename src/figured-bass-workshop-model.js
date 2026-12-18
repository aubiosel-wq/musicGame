const f=Object.freeze;
const pc=m=>(m%12+12)%12;
const scale=[0,2,4,5,7,9,11];
export const ROLES=f(['bass','tenor','alto','soprano']);
export const RANGE=f({tenor:f([48,66]),alto:f([55,73])});
export const FIGURES=f({
 '5/3':f([3,5]),'6':f([3,6]),'6/5':f([3,5,6]),'4/3':f([3,4,6]),
});
const slots=(b,s,fig,len)=>{
 let at=0;
 return f(b.map((bass,i)=>{const here=f({bass,soprano:s[i],figure:fig[i],at,length:len[i]});at+=len[i];return here;}));
};
const brief=(data)=>f({...data,scale:f(scale.map(n=>pc(n+data.tonic))),bars:f(data.bars)});
export const BRIEFS=f({
 guide:brief({id:'guide',title:'拱廊短句',key:'C 大调',tonic:0,tempo:80,bars:[0,4,8],meter:'4/4',
  slots:slots([48,52,53,53,47,48],[67,67,69,69,74,72],['5/3','6','5/3','6','6/5','5/3'],[1,1,1,1,1,3])}),
 transfer:brief({id:'transfer',title:'晚祷窗影',key:'B♭ 大调',tonic:10,tempo:96,bars:[0,3,6,9],meter:'3/4',
  slots:slots([50,51,46,48,50,45,46],[70,70,74,75,74,72,70],['6','5/3','5/3','4/3','6','6/5','5/3'],[1,1,1,1,1,1,3])}),
});
export const GUIDE=f([[52,55],[55,60],[60,65],[57,62],[55,65],[55,64]].map(f));
const chromatic=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const noteName=m=>Number.isInteger(m)?chromatic[pc(m)]+(Math.floor(m/12)-1):'—';
export const blank=brief=>brief.slots.map(()=>[null,null]);
export const inRange=(lane,m)=>Boolean(RANGE[lane]&&Number.isInteger(m)&&m>=RANGE[lane][0]&&m<=RANGE[lane][1]);
export function change(brief,draft,slot,lane,pitch){
 if(!Number.isInteger(slot)||!brief.slots[slot]||!Object.hasOwn(RANGE,lane)||!(pitch===null||inRange(lane,pitch)))return draft;
 const i=lane==='tenor'?0:1;
 return draft.map((pair,n)=>n===slot?pair.map((v,j)=>j===i?pitch:v):pair);
}
export function wantedPitchClasses(brief,slot){
 const b=brief.scale.indexOf(pc(slot.bass));
 if(b<0||!Object.hasOwn(FIGURES,slot.figure))return [];
 return [pc(slot.bass),...FIGURES[slot.figure].map(interval=>brief.scale[(b+interval-1)%7])];
}
const harmonized=(brief,draft)=>brief.slots.map((s,i)=>[s.bass,draft[i]?.[0]??null,draft[i]?.[1]??null,s.soprano]);
export function check(brief,draft){
 const submitted=Array.isArray(draft)&&draft.length===brief.slots.length&&[...draft].every(p=>Array.isArray(p)&&p.length===2&&inRange('tenor',p[0])&&inRange('alto',p[1]));
 if(!submitted)return {pass:false,submitted:false,figures:false,shape:false,motion:false,parallel:false,tendency:false,issues:[]};
 const notes=harmonized(brief,draft),leading=pc(brief.tonic-1),seventh=pc(brief.tonic+5);
 const issues=[];
 for(const [i,row] of notes.entries()){
  const tones=row.map(pc),required=wantedPitchClasses(brief,brief.slots[i]);
  if(!required.every(p=>tones.includes(p))||!tones.every(p=>required.includes(p))||tones.filter(p=>p===leading).length>1)issues.push({tag:'figures',i});
  for(let high=1;high<4;high++){
   const low=high-1,gap=row[high]-row[low];
   if(gap<=0||(high>=2&&gap>12))issues.push({tag:'shape',i,low,high});
  }
  if(!i)continue;
  const last=notes[i-1],delta=row.map((v,j)=>v-last[j]);
  for(const part of [1,2])if(Math.abs(delta[part])>7)issues.push({tag:'motion',i,part});
  for(let low=0;low<3;low++)if(row[low]>last[low+1]||row[low+1]<last[low])issues.push({tag:'overlap',i,low,high:low+1});
  for(let low=0;low<3;low++)for(let high=low+1;high<4;high++){
   const prev=pc(last[high]-last[low]),next=pc(row[high]-row[low]);
   if((prev===0||prev===7)&&prev===next&&delta[low]&&delta[high]&&Math.sign(delta[low])===Math.sign(delta[high]))
    issues.push({tag:'parallel',i,low,high,size:prev});
  }
  if(['6/5','4/3'].includes(brief.slots[i-1].figure))for(let j=0;j<4;j++){
   if(pc(last[j])===leading&&delta[j]!==1)issues.push({tag:'leading',i,part:j});
   if(pc(last[j])===seventh&&delta[j]!==-1)issues.push({tag:'seventh',i,part:j});
  }
 }
 const ok=(...tags)=>!issues.some(e=>tags.includes(e.tag));
 return {pass:issues.length===0,submitted,figures:ok('figures'),shape:ok('shape'),motion:ok('motion','overlap'),parallel:ok('parallel'),tendency:ok('leading','seventh'),issues};
}
export function playback(brief,draft,{which='all',slot=null}={}){
 const quarter=60/brief.tempo,notes=harmonized(brief,draft),out=[];
 const include=which==='outer'?[0,3]:which==='inner'?[1,2]:[0,1,2,3];
 const first=slot===null?0:brief.slots[slot].at;
 const used=brief.slots.map((n,i)=>({...n,i})).filter(n=>slot===null||slot===n.i);
 for(const frame of used){
  for(const i of include){const pitch=notes[frame.i][i];if(!Number.isInteger(pitch))continue;
   out.push({part:ROLES[i],pitch,at:(frame.at-first)*quarter,length:frame.length*quarter*.97,slot:frame.i});
  }
 }
 const end=used.at(-1);
 return {events:out,duration:(end.at+end.length-first)*quarter+.14,quarter};
}
