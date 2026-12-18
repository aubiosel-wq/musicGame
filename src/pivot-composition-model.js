export const MIN=53,MAX=81,MAX_SPAN=19;
const MAJOR=[0,2,4,5,7,9,11], quality=['','m','m','','','m','°'];
export const ROMAN=Object.freeze(['I','ii','iii','IV','V','vi','vii°']);
export const LABELS=Object.freeze(['共用转轴','新调属七','初次到达','再准备','确认属七','最终落点']);
const sharp=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const flat=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
export const pc=(n)=>((n%12)+12)%12;
export function pitchName(p,preferFlat=false){return Number.isInteger(p)?(preferFlat?flat:sharp)[pc(p)]+(Math.floor(p/12)-1):'未写';}
const key=(tonic,name)=>Object.freeze({tonic,name,pcs:Object.freeze(MAJOR.map(n=>pc(n+tonic)))});
const make=(id,title,home,target,bass,timing,spelling)=>Object.freeze({
  id,title,home,target,bass:Object.freeze(bass),timing:Object.freeze(timing),flat:spelling,
});
export const CASES=Object.freeze({
  guided:make('guided','侧湾航线',key(9,'A 大调'),key(4,'E 大调'),[40,45,45,51,52,45,47,52],[.82,.97,.96,.82,1.16,.72,.88,1.47],false),
  transfer:make('transfer','雾港航线',key(3,'E♭ 大调'),key(10,'B♭ 大调'),[46,51,51,45,46,51,41,46],[.67,1.04,.91,.71,1.19,.84,1.03,1.50],true),
});
const sig=(pcs)=>[...new Set(pcs)].sort((a,b)=>a-b).join(':');
export function chord(key,degree,{seventh=false,flatNames=false}={}){
  if(!Number.isInteger(degree)||degree<0||degree>6||(seventh&&degree!==4))return null;
  const pcs=(seventh?[0,2,4,6]:[0,2,4]).map(i=>key.pcs[(degree+i)%7]);
  return {degree,root:pcs[0],pcs,signature:sig(pcs),symbol:(flatNames?flat:sharp)[pcs[0]]+(seventh?'7':quality[degree]),seventh};
}
export function palette(room){
  const chords=[room.home,room.target].flatMap(k=>[...ROMAN.map((_,i)=>chord(k,i,{flatNames:room.flat})),chord(k,4,{seventh:true,flatNames:room.flat})]);
  return [...new Map(chords.map(t=>[t.signature,t])).values()].sort((a,b)=>a.symbol.localeCompare(b.symbol,'en'));
}
const targets=(room)=>({
  oldDom:chord(room.home,4,{seventh:true,flatNames:room.flat}),oldTonic:chord(room.home,0,{flatNames:room.flat}),
  dom:chord(room.target,4,{seventh:true,flatNames:room.flat}),tonic:chord(room.target,0,{flatNames:room.flat}),
  pred:[1,3].map(i=>chord(room.target,i,{flatNames:room.flat})),
});
const triadMatch=(key,signature)=>ROMAN.map((_,i)=>chord(key,i)).find(t=>t.signature===signature)??null;
const fits=(p)=>Number.isInteger(p)&&p>=MIN&&p<=MAX;
const playable=(bass,notes)=>notes.length===3&&notes.every(fits)&&bass<notes[0]&&notes[0]<notes[1]&&notes[1]<notes[2]&&notes[2]-notes[0]<=MAX_SPAN;

export function identify(room,bass,notes){
  const layout=playable(bass,notes),each=notes.length===3&&notes.every(fits);
  const signature=each?sig([bass,...notes].map(pc)):null,recognized=palette(room).find(c=>c.signature===signature)??null;
  const inversion=recognized?recognized.pcs.indexOf(pc(bass)):null;
  return {recognized,layout,inversion,ok:layout&&Boolean(recognized)};
}
export function analysisName(room,bass,ch){
  if(!ch)return '未辨认';
  return ch.symbol+(pc(bass)===ch.root?'':' / '+pitchName(bass,room.flat).slice(0,-1));
}
export function blankDraft(){
  return {upper:Array.from({length:6},()=>[null,null,null]),roles:[null,null]};
}
const is=(observed,target)=>observed?.signature===target.signature;
function resolution(bassA,bassB,voiceA,voiceB,dominant){
  const a=[bassA,...voiceA],b=[bassB,...voiceB],third=dominant.pcs[1],seventh=dominant.pcs[3];
  return {
    leading:a.some((pitch,i)=>Number.isInteger(pitch)&&Number.isInteger(b[i])&&pc(pitch)===third&&b[i]-pitch===1),
    seventh:a.some((pitch,i)=>Number.isInteger(pitch)&&Number.isInteger(b[i])&&pc(pitch)===seventh&&b[i]-pitch===-1),
  };
}
export function gradeComposition(room,draft){
  const rows=draft.upper.map((notes,i)=>identify(room,room.bass[i+2],notes)),key=targets(room);
  const pivot=rows[0].recognized,source=pivot&&!pivot.seventh?triadMatch(room.home,pivot.signature):null;
  const future=pivot&&!pivot.seventh?triadMatch(room.target,pivot.signature):null;
  const identity=Boolean(source&&future),suitable=identity&&[0,5].includes(source.degree)&&[1,3].includes(future.degree);
  const roles=suitable&&draft.roles[0]===source.degree&&draft.roles[1]===future.degree;
  const exclusive=!room.home.pcs.includes(key.dom.pcs[1])&&room.target.pcs.includes(key.dom.pcs[1]);
  const model=rows.map(r=>r.recognized);
  const firstMotion=resolution(room.bass[3],room.bass[4],draft.upper[1],draft.upper[2],key.dom);
  const secondMotion=resolution(room.bass[6],room.bass[7],draft.upper[4],draft.upper[5],key.dom);
  const first=is(model[1],key.dom)&&exclusive&&rows[1].inversion===1&&is(model[2],key.tonic)&&rows[2].inversion===0&&firstMotion.leading&&firstMotion.seventh;
  const confirm=key.pred.some(pred=>is(model[3],pred))&&is(model[4],key.dom)&&rows[4].inversion===0&&is(model[5],key.tonic)&&rows[5].inversion===0&&secondMotion.leading&&secondMotion.seventh;
  const typed={chordBass:rows.every(r=>r.ok),pivot:Boolean(identity&&suitable&&roles),arrival:Boolean(first&&confirm)};
  return {typed,rows,identity:Boolean(identity),suitable:Boolean(suitable),roles:Boolean(roles),actualRoles:identity?[source.degree,future.degree]:null,
    first,confirm,exclusive,firstMotion,secondMotion,passed:Object.values(typed).every(Boolean)};
}
export function voicings(bass,ch){
  const choices=[];
  for(let lo=Math.max(MIN,bass+1);lo<=MAX;lo++){
    if(!ch.pcs.includes(pc(lo)))continue;
    for(let mid=lo+1;mid<=MAX;mid++){
      if(!ch.pcs.includes(pc(mid)))continue;
      for(let hi=mid+1;hi<=Math.min(MAX,lo+MAX_SPAN);hi++){
        if(!ch.pcs.includes(pc(hi)))continue;
        if(sig([bass,lo,mid,hi].map(pc))===ch.signature)choices.push([lo,mid,hi]);
      }
    }
  }
  return choices;
}
const center=[56,63,69];
export function chooseVoicing(bass,ch,previous=null,prefer=null){
  const distance=(notes)=>notes.reduce((n,p,i)=>n+Math.abs(p-(previous?.[i]??center[i]))+.085*Math.abs(p-center[i]),0);
  return voicings(bass,ch).sort((a,b)=>(prefer?.(b)??0)-(prefer?.(a)??0)||distance(a)-distance(b))[0]??null;
}
export function modelDraft(room,{pivot=0,pred=3,brief=false}={}){
  const key=targets(room),first=chord(room.home,pivot,{flatNames:room.flat}),pre=chord(room.target,pred,{flatNames:room.flat});
  const oldSecond=chord(room.home,1,{flatNames:room.flat});
  const plans=[first,key.dom,key.tonic,pre,brief?oldSecond:key.dom,key.tonic];
  const upper=[];
  for(const [i,ch] of plans.entries()){
    const bass=room.bass[i+2],pairTo=i===1||i===4&&!brief;
    let selection;
    if(pairTo){
      const nextBass=room.bass[i+3],nextTonic=key.tonic;
      const preceding=upper.at(-1);
      selection=chooseVoicing(bass,ch,preceding,notes=>voicings(nextBass,nextTonic).some(next=>{
        const r=resolution(bass,nextBass,notes,next,ch);
        return r.leading&&r.seventh;
      })?1:0);
    }else if(i===2||i===5&&!brief){
      const previous=upper[i-1],from=room.bass[i+1];
      selection=chooseVoicing(bass,ch,previous,next=>{
        const r=resolution(from,bass,previous,next,key.dom);
        return Number(r.leading)+Number(r.seventh);
      });
    }else{
      selection=chooseVoicing(bass,ch,upper.at(-1));
    }
    upper.push(selection??[null,null,null]);
  }
  return {upper,roles:[pivot,pivot===0?3:1]};
}
export function compositionPlan(room,draft,mode='combined'){
  let at=0;
  const key=targets(room);
  const prelude=[chooseVoicing(room.bass[0],key.oldDom),chooseVoicing(room.bass[1],key.oldTonic)];
  const phrase=[...prelude,...draft.upper],events=[];
  for(const [i,length] of room.timing.entries()){
    events.push({at,length:length*.96,slot:i-2,pitch:room.bass[i],part:'bass'});
    if(mode!=='bass')for(const [voice,pitch] of (phrase[i]??[]).entries())if(fits(pitch))events.push({
      at,length:length*.94,slot:i-2,pitch,part:'upper'+voice,
    });
    at+=length;
  }
  return {events,duration:at+.13};
}
