const e=(pitch,at,dur)=>({pitch,at,dur});
const excerpt=(notes,anchor,end,pitch)=>({notes,anchor,end,pitch});
export const FOCUS={
 release:['标出休止起点，请在这拍明确收音','只练音尾到下一入口：先静音休止，再接后音'],
 onset:['先数正拍与后半拍，只练目标起音','按半拍口令定位，单练这一音与前后的交接'],
 tie:['圈出延音线：保持发声、不过线重起','只练线两端：对照一次连续音与两次起音'],
 broad:['只说「再仔细一些」，不标证据或具体动作'],
};
export const MOVES=Object.entries(FOCUS).flatMap(([key,labels])=>labels.map((text,i)=>({id:key+i,key,text})));
export const FORMATS={
 rows:'结构化时间表：音名、起音、结束、休止及延音线',
 beats:'顺序拍卡：同样的音名、起音、结束、休止及延音线',
 pitches:'只列音名，不记录起音、时值或边界',
 colors:'只用颜色提示重点，无时间或文字替代',
};
export const PROBES={
 solo:'新乐句，同速度，独立演奏',
 count:'新乐句，同速度，仅给演奏前四拍预备',
 same:'原乐句，同速度，无提示再演一遍',
 shadow:'新乐句，同速度，由教师声部同步示范',
};
export const CASES=[
 {title:'栀子 · 木琴练习',peer:'我能看到音名。只靠彩色标记我不知道要在什么时候停或进入。',kind:'release',bpm:96,voice:'triangle',
  base:excerpt([e(60,0,1),e(64,2,.5),e(67,3,1)],1,2,60),
  novel:excerpt([e(62,0,.5),e(65,1,.5),e(69,2,1),e(67,3.5,.5)],3,3.5,69),
  note:'检查音尾有没有占用原本的休止。'},
 {title:'槐雨 · 短笛读谱',peer:'把顺序写清楚我可以自己做记录。只有当时的声音，我容易漏掉半拍的位置。',kind:'onset',bpm:112,voice:'sine',
  base:excerpt([e(67,0,.5),e(69,1.5,.5),e(65,2.5,.5),e(67,3.5,.5)],1.5,2,69),
  novel:excerpt([e(64,0,1),e(62,1,.5),e(65,2.5,.5),e(69,3.5,.5)],2.5,3,65),
  note:'检查目标音起音，不把正确的音高误当作正确拍点。'},
 {title:'松笺 · 键盘声部',peer:'我想同时看得见起音和保持时间；只列音名，看不出中间是否还需要重新按一次。',kind:'tie',bpm:81,voice:'triangle',
  base:excerpt([e(72,0,.75),e(70,1,2),e(67,3,.75)],2,3,70),
  novel:excerpt([e(65,0,1.5),e(69,1.5,2),e(67,3.5,.5)],2.5,3.5,69),
  note:'检查连接处有没有多一个起音，同时要有连续发声。'},
];
const near=(a,b)=>Math.abs(a-b)<1e-8;
export const blank=()=>({marker:null,focus:'',format:'',probe:''});
export function wrong(c,x){
 return x.notes.flatMap(n=>{
  if(n.pitch!==x.pitch)return [{...n}];
  if(c.kind==='release'&&near(n.at+n.dur,x.anchor))return [{...n,dur:n.dur+(x.end-x.anchor)/2}];
  if(c.kind==='onset'&&near(n.at,x.anchor))return [{...n,at:n.at-.5}];
  if(c.kind==='tie'&&n.at<x.anchor&&n.at+n.dur>x.anchor)return [
   e(n.pitch,n.at,x.anchor-n.at),e(n.pitch,x.anchor,n.at+n.dur-x.anchor),
  ];
  return [{...n}];
 }).sort((a,b)=>a.at-b.at);
}
const equivalent=p=>p==='rows'||p==='beats';
const independent=p=>p==='solo'||p==='count';
export function metric(c,x,take){
 if(c.kind==='release'){
  const overlap=take.reduce((n,e)=>n+Math.max(0,Math.min(x.end,e.at+e.dur)-Math.max(x.anchor,e.at)),0);
  return {error:overlap,ok:overlap<=.08,unit:'拍进入休止'};
 }
 if(c.kind==='onset'){
  const d=take.filter(n=>n.pitch===x.pitch).map(n=>Math.abs(n.at-x.anchor));
  const error=d.length?Math.min(...d):null;
  return {error,ok:error!==null&&error<=.08,unit:'拍起音偏差'};
 }
 const error=take.filter(n=>n.pitch===x.pitch&&n.at>=x.anchor-1e-8&&n.at<x.end).length;
 const sustained=take.some(n=>n.pitch===x.pitch&&n.at<x.anchor&&n.at+n.dur>=x.end-.08);
 return {error,ok:error===0&&sustained,unit:'次额外起音',sustained};
}
export function run(c,plan){
 const marker=plan.marker===c.base.anchor,topic=MOVES.some(m=>m.id===plan.focus&&m.key===c.kind);
 const format=equivalent(plan.format),probe=independent(plan.probe),same=plan.probe==='same',cued=plan.probe==='shadow';
 const taught=marker&&topic&&format, x=same?c.base:c.novel;
 const take=(taught||cued)?x.notes.map(n=>({...n})):wrong(c,x);
 const before=metric(c,c.base,wrong(c,c.base)),after=metric(c,x,take);
 return {marker,topic,format,probe,same,cued,taught,before,after,pass:taught&&probe&&!before.ok&&after.ok,excerpt:x,take};
}
export function audio(c,kind,result,plan){
 const beat=60/c.bpm,lead=kind==='retry'&&plan?.probe==='count'?4:0;
 const source=kind==='score'?c.base.notes:kind==='retry'&&result?result.take:wrong(c,c.base);
 const cue=kind==='retry'&&result?.cued?result.excerpt.notes:[];
 const notes=[...source.map(n=>({...n,type:c.voice,role:'learner'})),...cue.map(n=>({...n,type:'triangle',role:'model'}))];
 for(let i=0;i<lead;i++)notes.push({pitch:84,at:i-lead,dur:.09,type:'sine',role:'count'});
 return {duration:(lead+4)*beat+.12,events:notes.sort((a,b)=>a.at-b.at).map(n=>({...n,time:(lead+n.at)*beat,length:n.dur*beat,hz:440*2**((n.pitch-69)/12)}))};
}
export const pitch=n=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][n%12]+(Math.floor(n/12)-1);
export const displayBeat=n=>n===4?'小节线':Number.isInteger(n)?String(n+1):n%1===.5?Math.floor(n+1)+' +':Math.floor(n+1)+' + '+(Math.round(n%1*100)/100)+' 拍';
