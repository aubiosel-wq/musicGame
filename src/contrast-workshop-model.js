export const CELLS=8;
export const SCALE=Object.freeze([0,2,4,5,7,9,11,12]);
const noteNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
function make(id,title,key,root,bpm,voice,a){
 return Object.freeze({id,title,key,root,bpm,voice,a:Object.freeze(a)});
}
export const CASES=Object.freeze([
 make('lantern','铜灯来信','C 大调',60,92,'amber',[0,null,2,null,4,2,0,null]),
 make('glacier','玻璃回廊','D 大调',62,116,'glass',[5,3,null,2,4,null,1,null]),
 make('orchard','夜间果园','F 大调',65,78,'reed',[1,null,2,5,null,3,null,0]),
]);
export const blank=()=>Array(CELLS).fill(null);
export const beatSeconds=study=>60/study.bpm;
export const formatSlot=i=>(Math.floor(i/2)+1)+' '+(i%2?'后半拍':'正拍');
export function normalize(values){
 return Array.from({length:CELLS},(_,i)=>Number.isInteger(values?.[i])&&values[i]>=0&&values[i]<SCALE.length?values[i]:null);
}
export function name(study,degree){
 const midi=study.root+SCALE[degree];return noteNames[midi%12]+(Math.floor(midi/12)-1);
}
const notes=a=>a.filter(n=>n!==null);
export function firstMove(a){
 const n=notes(normalize(a));return n.length<2?null:Math.sign(n[1]-n[0]);
}
export function grade(study,values){
 const b=normalize(values),count=notes(b).length,sourceMove=firstMove(study.a),draftMove=firstMove(b);
 const changes=b.flatMap((n,i)=>(n===null)!==(study.a[i]===null)?[i]:[]);
 const phrase=count>=3&&count<=7;
 const rhythm=changes.length>=2;
 const shape=draftMove!==null&&draftMove===-sourceMove;
 return {pass:phrase&&rhythm&&shape,phrase,rhythm,shape,count,changes,sourceMove,draftMove};
}
export function score(study,values,kind='full'){
 const b=normalize(values),beat=beatSeconds(study),tick=beat/2;
 const pieces=kind==='sample'?[['A',study.a,0]]:kind==='edit'?[['B',b,0]]:[['A',study.a,0],['B',b,CELLS],['return',study.a,CELLS*2]];
 return {
  duration:pieces.length*4*beat, beat, segments:pieces.map(([label,,start])=>({label,start:start*tick})),
  notes:pieces.flatMap(([label,part,start])=>part.flatMap((n,cell)=>{
   if(n===null)return [];
   const midi=study.root+SCALE[n];
   return [{label,cell,degree:n,tick:start+cell,at:(start+cell)*tick,midi,hz:440*2**((midi-69)/12),length:.78*tick,peak:cell%2===0?.145:.12}];
  })),
 };
}
export const VOICES=Object.freeze({
 amber:Object.freeze({type:'triangle',overtone:2,mix:.24,attack:.012}),
 glass:Object.freeze({type:'sine',overtone:3,mix:.31,attack:.006}),
 reed:Object.freeze({type:'triangle',overtone:3,mix:.19,attack:.024}),
});
