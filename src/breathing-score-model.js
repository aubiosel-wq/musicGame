export const TOTAL=16;
const notes=tuples=>tuples.map(([at,len,midi],id)=>({id,at,len,midi}));
export const CASES=[
  {id:'coach',title:'木管：入口前留息',instrument:'合成木管',beat:.68,kind:'breath',
    notes:notes([[0,2,67],[2,2,69],[4,2,71],[6,4,74],[10,2,72],[12,4,67]]),
    rule:{entry:10,minRest:1,trimId:3,minKeep:2},bows:[]},
  {id:'bow',title:'弦乐：分配一次换弓',instrument:'合成弦乐',beat:.62,kind:'bow',
    notes:notes([[0,3,60],[3,2,62],[5,1,65],[6,1,64],[7,2,65],[9,3,67],[12,2,64],[14,2,62]]),
    rule:{start:0,end:12,max:7,allowed:[3,5,6,7,9]},bows:[]},
  {id:'hold',title:'独奏：收在交接门前',instrument:'合成独奏线',beat:.71,kind:'hold',
    notes:notes([[0,2,64],[2,2,67],[4,2,69],[6,5,72],[11,1,71],[12,4,67]]),
    rule:{trimId:3,max:3,minKeep:2},bows:[]},
  {id:'safe',title:'木管：无需拿掉的休止',instrument:'合成木管',beat:.64,kind:'breath',
    notes:notes([[0,3,65],[3,2,69],[5,4,72],[10,2,74],[12,2,72],[14,2,65]]),
    rule:{entry:10,minRest:1,trimId:2,minKeep:2},bows:[]},
];
export const freq=m=>440*2**((m-69)/12);
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const noteName=m=>names[m%12]+(Math.floor(m/12)-1);
export const measureBeat=t=>'第 '+(Math.floor(t/8)+1)+' 小节第 '+(Math.floor(t%8/2)+1)+' 拍'+(t%2?'后半拍':'起点');
export const beats=t=>t/2+' 拍';
export function checkConstraints(c,part=c.notes,bows=c.bows){
  const r=c.rule;
  if(c.kind==='breath'){
    const from=r.entry-r.minRest;
    return part.filter(n=>n.at<r.entry&&n.at+n.len>from).map(n=>Math.max(from,n.at)).sort((a,b)=>a-b);
  }
  if(c.kind==='hold'){
    const n=part.find(n=>n.id===r.trimId);
    return n.len>r.max?[n.at+r.max]:[];
  }
  const marks=[r.start,...new Set(bows.filter(at=>at>r.start&&at<r.end)),r.end].sort((a,b)=>a-b);
  return marks.slice(1).flatMap((at,i)=>at-marks[i]>r.max?[marks[i]+r.max]:[]);
}
export function candidates(c){
  const r=c.rule;
  if(c.kind==='bow')return r.allowed.map(at=>({kind:'bow',at,id:'b'+at}));
  const note=c.notes.find(n=>n.id===r.trimId);
  return Array.from({length:Math.max(0,note.len-r.minKeep)},(_,i)=>{
    const len=i+r.minKeep;
    return {kind:'trim',noteId:note.id,len,id:'t'+len};
  });
}
export function patchScore(c,patch){
  const original=()=>({notes:c.notes.map(n=>({...n})),bows:[...c.bows],legal:patch?.kind==='none'});
  if(!patch||patch.kind==='none')return original();
  const accepted=candidates(c).find(p=>p.kind===patch.kind&&(p.kind==='bow'?p.at===patch.at:p.noteId===patch.noteId&&p.len===patch.len));
  if(!accepted)return original();
  const data=original();
  data.legal=true;
  if(accepted.kind==='bow')data.bows.push(accepted.at);
  else data.notes.find(n=>n.id===accepted.noteId).len=accepted.len;
  return data;
}
export function assess(c,detected,patch){
  const before=checkConstraints(c),pr=patchScore(c,patch),after=checkConstraints(c,pr.notes,pr.bows);
  const wanted=before.length?String(before[0]):'none';
  const location=String(detected)===wanted;
  const remedy=pr.legal&&!after.length&&(before.length?patch?.kind!=='none':patch?.kind==='none');
  return {location,remedy,before,after,wanted,legal:pr.legal,passed:location&&remedy};
}
export function audible(c,patch=null,isolate=false){
  const work=patchScore(c,patch),step=c.beat/2;
  const events=work.notes.map(n=>({at:n.at*step,dur:n.len*step,hz:freq(n.midi),layer:'line',
    accent:c.kind==='bow'&&work.bows.includes(n.at)}));
  if(!isolate){
    // Identical supporting pulse in A and B; only player-authored part changes.
    for(let i=0;i<TOTAL;i+=2)events.push({at:i*step,dur:.13,hz:freq(i<8?48:43),layer:'support',accent:false});
  }
  return events.sort((a,b)=>a.at-b.at||Number(a.layer==='support')-Number(b.layer==='support'));
}
export function ruleText(c){
  const r=c.rule,n=c.notes.find(n=>n.id===r.trimId);
  if(c.kind==='breath')return '固定入口在 '+measureBeat(r.entry)+'。在它前面紧接着要有 '+beats(r.minRest)+' 完整不发声。若有冲突，只可缩短其前的标记音，至少保留 '+beats(r.minKeep)+'；新入口不能挪动。';
  if(c.kind==='bow')return '弓段从 '+measureBeat(r.start)+' 起，到 '+measureBeat(r.end)+' 结束。每次方向最长 '+beats(r.max)+'；只可在已有音的起点加一个换弓记号。音高、起点和时值都不变。';
  return '交接前的标记音 '+noteName(n.midi)+' 从 '+measureBeat(n.at)+' 起，最多保持 '+beats(r.max)+'（至少保留 '+beats(r.minKeep)+'）。只能提前结束这个音，下一音的起点锁定。';
}
