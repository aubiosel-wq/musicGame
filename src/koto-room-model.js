export const STRINGS=Object.freeze(['一','二','三','四','五','六','七','八','九','十','斗','為','巾']);
// Ichihashi Ikuta classroom chart + Ando, Koto scales and tuning (1989).
// The first string is the documented octave-below-string-5 option, not a universal register.
export const HIRA=Object.freeze([50,55,57,58,62,63,67,69,70,74,75,79,81]);
export const TOLERANCE=10;
const labels=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
const exercise=(id,name,shift,drifts)=>Object.freeze({
  id,name,shift,adjustable:Object.freeze(Object.keys(drifts).map(Number)),
  target:Object.freeze(HIRA.map((n)=>n+shift)),
  start:Object.freeze(HIRA.map((n,i)=>n+shift+(drifts[i]??0)/100)),
});
export const COACH=exercise('d','一弦 D3 · 平調子实例',0,{0:70,3:-85,5:110,9:-55});
export const TRANSFERS=Object.freeze([
  exercise('eb','一弦 E♭3 · 相对音程整体升半音',1,{2:-100,4:80,8:-65,10:55}),
  exercise('c','一弦 C3 · 相对音程整体降全音',-2,{1:85,5:-70,7:120,11:-90}),
]);
export const frequency=(midi)=>440*2**((midi-69)/12);
export const name=(midi)=>labels[(Math.round(midi)%12+12)%12]+(Math.floor(Math.round(midi)/12)-1);
export const offset=(value)=>Math.max(-150,Math.min(150,Math.round((Number(value)||0)/5)*5));
export const pitch=(study,index,delta)=>study.start[index]+(study.adjustable.includes(index)?offset(delta)/100:0);
// Constant tension and linear mass density; L is expressed in arbitrary scene units.
export const length=(midi)=>10.65*2**((50-midi)/12);
export const cents=(actual,target)=>Math.round((actual-target)*100)||0;
export const bridgeX=(midi)=>-6.3+length(midi);

export function grade(study,adjustments){
  const rows=study.adjustable.map((index)=>{
    const actual=pitch(study,index,adjustments[index]),wanted=study.target[index];
    const error=cents(actual,wanted);
    return {index,actual,wanted,error,passed:Math.abs(error)<=TOLERANCE};
  });
  return {rows,passed:rows.every(({passed})=>passed)};
}

const phrase=Object.freeze([4,5,6,8,7,4,3,2,1,0,4,9]);
export function makePlan(study,adjustments,index,kind){
  const mine=(i)=>pitch(study,i,adjustments[i]);
  const target=(i)=>study.target[i];
  const event=(i,midi,when,source)=>({index:i,midi,frequency:frequency(midi),when,source});
  const notes=kind==='reference'?[event(index,target(index),0,'reference')]:
    kind==='compare'?[event(index,target(index),0,'reference'),event(index,mine(index),.83,'mine')]:
    kind==='phrase'?phrase.map((i,n)=>event(i,mine(i),n*.28,'mine')):
    [event(index,mine(index),0,'mine')];
  return {events:notes,duration:notes.at(-1).when+.82};
}

export const visibleTarget=(study,index,coached,checked)=>(coached||checked)?study.target[index]:null;
