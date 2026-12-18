const pc=(n)=>((n%12)+12)%12;
export const LOW=60,HIGH=81,FROM=8,BAR=8,END=24;
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const LABELS=Object.freeze(['低音','键盘','鼓组','独奏']);
const chroma={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
export const noteName=(n)=>names[pc(n)]+(Math.floor(n/12)-1);
export const hz=(n)=>440*2**((n-69)/12);
export function parseNote(v){
  const m=/^([A-Ga-g])([#♯b♭]?)([0-8])$/.exec(String(v).trim());
  if(!m)return null;
  const n=(Number(m[3])+1)*12+chroma[m[1].toUpperCase()]+(m[2]?m[2]==='#'||m[2]==='♯'?1:-1:0);
  return n>=LOW&&n<=HIGH?n:null;
}
const session=(tonic,key,chords,bpm,call)=>Object.freeze({
  tonic,key,chords:Object.freeze(chords),bpm,call:Object.freeze(call.map(([at,n,length])=>Object.freeze({at,pitch:tonic+n,length}))),
});
export const COACH=session(72,'C 大调',['Dm7','G7','Cmaj7'],104,[[0,-10,1],[1,-7,2],[3,-3,1],[6,-5,2]]);
export const TRANSFERS=Object.freeze([
  session(67,'G 大调',['Am7','D7','Gmaj7'],116,[[0,2,2],[2,5,1],[3,9,2],[6,5,1]]),
  session(75,'E♭ 大调',['Fm7','B♭7','E♭maj7'],102,[[0,-10,1],[1,-7,3],[4,-3,2],[7,-7,1]]),
  session(74,'D 大调',['Em7','A7','Dmaj7'],110,[[0,-10,2],[2,-7,2],[4,-3,2],[7,-5,1]]),
]);
export const position=(at)=>'回应第 '+(Math.floor((at-FROM)/BAR)+1)+' 小节，第 '+(Math.floor(at%BAR/2)+1)+' 拍'+(at%2?'后半':'');
export const motif=(piece)=>piece.call.slice(1,3).map(({at},i)=>at-piece.call[i].at);

export function insert(notes, note){
  const {at,pitch,length}=note;
  if(!Number.isInteger(at)||at<FROM||at>=END)return {notes,error:'起音必须在回应段。'};
  if(!Number.isInteger(pitch)||pitch<LOW||pitch>HIGH)return {notes,error:'请输入 C4–A5 的音名。'};
  if(![1,2,3,4].includes(length)||at+length>END)return {notes,error:'时值超出回应段。'};
  const rest=notes.filter((e)=>e.at!==at);
  if(rest.some((e)=>e.at<at+length&&at<e.at+e.length))return {notes,error:'独奏线不能叠音。先移除或缩短现有音符。'};
  return {notes:[...rest,{at,pitch,length}].sort((a,b)=>a.at-b.at),error:''};
}
export function evaluateResponse(piece,notes){
  const ordered=[...notes].sort((a,b)=>a.at-b.at);
  const dominant=ordered.filter(({at})=>at>=8&&at<16);
  const landing=ordered.find(({at})=>at>=16);
  const last=dominant.at(-1);
  const [a,b]=motif(piece);
  const rhythm=dominant.length>=3&&dominant[1].at-dominant[0].at===a&&dominant[2].at-dominant[1].at===b;
  const motifEntry=dominant[0]?.at===FROM;
  const cadenceOnTime=!!last&&!!landing&&last.at>=14&&last.at+last.length===16&&landing.at===16;
  const onTime=motifEntry&&cadenceOnTime;
  const t=pc(piece.tonic);
  const resolve=last&&landing ? (pc(last.pitch-t)===11&&landing.pitch-last.pitch===1?'leading':
    pc(last.pitch-t)===5&&landing.pitch-last.pitch===-1?'seventh':'') : '';
  return {rhythm,onTime,motifEntry,cadenceOnTime,resolve,passed:rhythm&&onTime&&!!resolve,last,landing};
}
export function exampleResponse(piece,way='leading'){
  const [a,b]=motif(piece),ideal=piece.tonic>=72?piece.tonic-12:piece.tonic;
  let last=way==='leading'?piece.tonic-1:ideal+5;
  // Keep all examples in the editor and keep chosen-resolution intervals literal.
  if(last<LOW||last+1>HIGH)last+=12;
  return [
    {at:8,pitch:ideal+2,length:1},
    {at:8+a,pitch:ideal+4,length:1},
    {at:8+a+b,pitch:ideal+7,length:1},
    {at:15,pitch:last,length:1},
    {at:16,pitch:last+(way==='leading'?1:-1),length:3},
    {at:21,pitch:ideal+4,length:2},
  ];
}

export function musicPlan(piece,response,kind='join'){
  const step=30/piece.bpm,events=[];
  const tone=(seat,at,pitch,length)=>events.push({seat,at,pitch,length,when:at*step,duration:length*step});
  const playBacking=kind!=='solo';
  const withCall=kind==='call'||kind==='join';
  const withResponse=kind==='join'||kind==='solo';
  const root=piece.tonic-24;
  const chords=[[root+2,[0,3,7,10]],[root+7,[0,4,7,10]],[root,[0,4,7,11]]];
  if(playBacking)for(const [bar,[base,shape]] of chords.entries()){
    const at=bar*BAR;
    for(const [offset,n] of [[0,0],[2,7],[4,12],[6,7]])tone('bass',at+offset,base+n,1.74);
    for(const [offset,len] of [[0,3.4],[5,1.5]])for(const n of shape)tone('keys',at+offset,base+12+n,len);
    for(let offset=0;offset<BAR;offset++){
      tone('hat',at+offset,offset%2,0.33);
      if(offset===0||offset===4)tone('kick',at+offset,0,.55);
      if(offset===2||offset===6)tone('snare',at+offset,0,.43);
    }
  }
  if(withCall)for(const e of piece.call)tone('call',e.at,e.pitch,e.length);
  if(withResponse)for(const e of response)tone('lead',kind==='solo'?e.at-FROM:e.at,e.pitch,e.length);
  return {step,events:events.sort((a,b)=>a.when-b.when),duration:(kind==='solo'?END-FROM:END)*step+.14};
}
