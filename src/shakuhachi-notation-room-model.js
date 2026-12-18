/* Education Shuppan, R07 中学器楽, p.68: standard 1.8-shaku, 乙 rows.
   p.70: fourth-hole quick open/close for the marked repeat. Applied only to チ→チ here. */
export const TABLE=Object.freeze({
 'ロ':Object.freeze({mask:0,midi:62,name:'D4'}),
 'ツ':Object.freeze({mask:1,midi:65,name:'F4'}),
 'レ':Object.freeze({mask:3,midi:67,name:'G4'}),
 'チ':Object.freeze({mask:7,midi:69,name:'A4'}),
 'ハ':Object.freeze({mask:12,midi:72,name:'C5'}),
});
export const CASES=[
 {title:'竹影小径',bpm:88,voice:'sine',cells:[['ロ',2],['ツ',1],['チ',1],['チ',2],['休',1],['レ',1],['ハ',2],['ロ',2]]},
 {title:'雪后石阶',bpm:111,voice:'triangle',cells:[['レ',1],['ハ',2],['チ',1],['休',1],['チ',2],['チ',1],['ツ',1],['ロ',2]]},
 {title:'雨帘转角',bpm:73,voice:'sine',cells:[['ハ',2],['レ',1],['ツ',1],['チ',1],['チ',2],['ロ',1],['休',1],['ハ',2]]},
];
export const blank=()=>Array.from({length:8},()=>({kind:'',mask:null,cut:false}));
export function reference(c,i){
 const glyph=c.cells[i][0];
 return glyph==='休'?{kind:'rest',mask:null,cut:false}:{kind:'tone',mask:TABLE[glyph].mask,cut:glyph==='チ'&&c.cells[i-1]?.[0]==='チ'};
}
export const answer=c=>c.cells.map((_,i)=>reference(c,i));
export function fingering(mask){return Object.values(TABLE).find(x=>x.mask===mask)??null;}
export function holes(mask){return Array.from({length:5},(_,i)=>Boolean(mask&(1<<i)));}
export function grade(c,draft){
 const cells=c.cells.map(([glyph],i)=>{
  const d=draft?.[i],want=reference(c,i);
  const kind=d?.kind===want.kind,shape=kind&&(want.kind==='rest'||d.mask===want.mask);
  return {glyph,kind,shape,cut:kind&&Boolean(d?.cut)===want.cut,want};
 });
 return {cells,pass:cells.every(c=>c.kind&&c.shape&&c.cut)};
}
export function score(c,draft,mode='draft'){
 const data=mode==='sheet'?answer(c):draft,tick=30/c.bpm,events=[];
 let t=0,prev=null;
 for(const [i,[,units]] of c.cells.entries()){
  const d=data?.[i],p=d?.kind==='tone'?fingering(d.mask):null,end=t+units*tick;
  if(p){
   if(prev&&prev.midi===p.midi){
    prev.end=end;
    if(d.cut&&d.mask===TABLE['チ'].mask)prev.cuts.push(t);
   }else{
    prev={start:t,end,cuts:[],midi:p.midi,hz:440*2**((p.midi-69)/12),type:c.voice};
    events.push(prev);
   }
  }else prev=null;
  t=end;
 }
 return {events,duration:t};
}
