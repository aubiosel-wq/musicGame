export const VOICES=['低音','次中音','中音','高音'];
export const RANGES=[[41,55],[48,63],[53,69],[58,77]];
const pc=n=>((n%12)+12)%12;
const tonePc={'C':0,'C♯':1,'D♭':1,'D':2,'D♯':3,'E♭':3,'E':4,'F':5,'F♯':6,'G♭':6,'G':7,'G♯':8,'A♭':8,'A':9,'A♯':10,'B♭':10,'B':11};
const generic=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','B♭','B'];
const key=(name,notes,minor=false)=>({name,notes:notes.split(' '),minor});
const C=key('C 大调','C D E F G A B'),F=key('F 大调','F G A B♭ C D E'),G=key('G 大调','G A B C D E F♯'),D=key('D 大调','D E F♯ G A B C♯');
const Dm=key('D 小调','D E F G A B♭ C♯',true),Em=key('E 小调','E F♯ G A B C D♯',true);
export const CASES=[
  {id:'coach',name:'侧站 G',home:C,target:G,roman:'V',hint:'D 上搭属七；F♯ 应上行到 G，C 应下行到 B。这里 G 只短暂成为中心。',tempo:1},
  {id:'minor',name:'小调侧站',home:F,target:Dm,roman:'vi',tempo:.96},
  {id:'sub',name:'降七换色',home:G,target:C,roman:'IV',tempo:1.04},
  {id:'shift',name:'里巷变调',home:D,target:Em,roman:'ii',tempo:.91},
];
function symbol(k,degree){
  const indices=degree===4?[0,2,4,6]:[0,2,4];
  const tones=indices.map(i=>k.notes[(degree+i)%7]);
  if(k.minor&&degree===4)tones[1]=k.notes[6]; // harmonic-minor leading tone at the applied dominant
  const pcs=tones.map(s=>tonePc[s]),minor=pc(pcs[1]-pcs[0])===3;
  return {id:tones[0]+(degree===4?'7':minor?'m':''),tones,pcs,root:pcs[0],minor};
}
export const targetChord=c=>symbol(c.target,0);
export const appliedChord=c=>symbol(c.target,4);
export const homeChord=c=>symbol(c.home,0);
export const homeDominant=c=>symbol(c.home,4);
export function pitchName(m,c=null){
  if(!Number.isInteger(m))return '—';
  const names=c?[...appliedChord(c).tones,...targetChord(c).tones,...c.home.notes]:[];
  return (names.find(t=>tonePc[t]===pc(m))||generic[pc(m)])+(Math.floor(m/12)-1);
}
export const hz=n=>440*2**((n-69)/12);
const complete=(row,pcs)=>row.length===4&&row.every(Number.isInteger)&&new Set(row.map(pc)).size===pcs.length&&row.every(n=>pcs.includes(pc(n)));
const inOrder=row=>row.length===4&&row.every((p,i)=>Number.isInteger(p)&&p>=RANGES[i][0]&&p<=RANGES[i][1]&&(i===0||p>row[i-1]));
export function cadencePalette(c){
  const choices=[homeChord(c),homeDominant(c),symbol(c.home,3),symbol(c.home,5),targetChord(c),appliedChord(c)];
  return [...new Map(choices.map(s=>[s.id,s])).values()].sort((a,b)=>a.id.localeCompare(b.id,'en'));
}
export function voiceGrade(key,draft){
  const [a,b]=draft,dom=symbol(key,4),tonic=symbol(key,0),leading=dom.pcs[1],seventh=dom.pcs[3];
  const completeDominant=complete(a,dom.pcs),completeTarget=complete(b,tonic.pcs);
  const order=inOrder(a)&&inOrder(b);
  const leadIndex=a.findIndex(n=>n!=null&&pc(n)===leading),sevenIndex=a.findIndex(n=>n!=null&&pc(n)===seventh);
  const lead=leadIndex>=0&&b[leadIndex]!=null&&b[leadIndex]-a[leadIndex]===1&&pc(b[leadIndex])===tonic.root;
  const seventhDown=sevenIndex>=0&&b[sevenIndex]!=null&&a[sevenIndex]-b[sevenIndex]===(key.minor?2:1)&&pc(b[sevenIndex])===tonic.pcs[1];
  const bass=Number.isInteger(a[0])&&Number.isInteger(b[0])&&pc(b[0])===tonic.root&&
    ((pc(a[0])===dom.root&&[5,-7].includes(b[0]-a[0]))||(pc(a[0])===leading&&b[0]-a[0]===1));
  const smooth=a.every((n,i)=>Number.isInteger(n)&&Number.isInteger(b[i])&&Math.abs(b[i]-n)<=7);
  return {completeDominant,completeTarget,order,lead,seventhDown,leadIndex,sevenIndex,bass,smooth,
    passed:completeDominant&&completeTarget&&order&&lead&&seventhDown&&bass&&smooth};
}
export function assess(c,draft,tail){
  const voices=voiceGrade(c.target,draft);
  const returnDom=tail[0]===homeDominant(c).id,returnTonic=tail[1]===homeChord(c).id;
  return {...voices,returnDom,returnTonic,passed:voices.passed&&returnDom&&returnTonic};
}
function options(pcs,i){
  const [lo,hi]=RANGES[i];
  return Array.from({length:hi-lo+1},(_,k)=>k+lo).filter(n=>pcs.includes(pc(n)));
}
function voicings(s,rootOnly=false){
  const [b,t,a,h]=RANGES.map((_,i)=>options(i===0&&rootOnly?[s.root]:s.pcs,i));
  const all=[];
  for(const one of b)for(const two of t)for(const three of a)for(const four of h){
    const notes=[one,two,three,four];
    if(one<two&&two<three&&three<four&&complete(notes,s.pcs))all.push(notes);
  }
  return all;
}
const memo=new Map();
export function validPairs(k){
  if(!memo.has(k)){
    const a=voicings(symbol(k,4)),b=voicings(symbol(k,0),true),pairs=[];
    for(const x of a)for(const y of b)if(voiceGrade(k,[x,y]).passed)pairs.push([x,y]);
    pairs.sort((a,b)=>a[0].reduce((s,n,i)=>s+(n-a[1][i])**2,0)-b[0].reduce((s,n,i)=>s+(n-b[1][i])**2,0));
    memo.set(k,pairs);
  }
  return memo.get(k).map(pair=>pair.map(n=>[...n]));
}
const canonical=k=>validPairs(k)[0];
const stableVoicing=s=>voicings(s,true).sort((a,b)=>Math.abs(a[3]-66)-Math.abs(b[3]-66))[0];
export function guidedDraft(c){
  const pair=canonical(c.target),info=voiceGrade(c.target,pair);
  pair[0][info.leadIndex]-=1;
  return pair;
}
const stepDur=[.56,.56,.62,.83,.68,.82,.61,.69,1.17];
export function makePhrase(c,mode,draft=[],tail=[]){
  const [vv,ii]=canonical(c.home),[applied,target]=canonical(c.target),canon=mode!=='draft';
  const chosen=cadencePalette(c);
  const tailFind=id=>{
    if(id===homeDominant(c).id)return vv;
    if(id===homeChord(c).id)return ii;
    return stableVoicing(chosen.find(s=>s.id===id)??{pcs:[],root:0})??[];
  };
  const concertTail=mode==='modulate'?[stableVoicing(symbol(c.target,3)),applied,target]:[null,vv,ii];
  const rest=[vv,ii];
  const pitches=[stableVoicing(homeChord(c)),stableVoicing(symbol(c.home,3)),...rest,
    ...(canon?[applied,target]:draft),...(canon?concertTail:[null,...tail.map(tailFind)])];
  let time=0;
  return pitches.map((row,i)=>{
    const dur=stepDur[i]*c.tempo;
    const event={at:time,dur,voices:(row??[]).map(n=>Number.isInteger(n)?n:null),cell:i===4?0:i===5?1:null};
    time+=dur;return event;
  });
}
