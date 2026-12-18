import {noteName,pitchClass} from './functional-keyboard-model.js';
const letters=[0,0,1,1,2,3,3,4,4,5,5,6];
const level=(pitch)=>(Math.floor(pitch/12)-1)*7+letters[pitchClass(pitch)]-(4*7+2);
const clef='<path d="M20 59c4 10-11 16-15 5-4-14 15-22 12-10 0 4-6 5-7 0-1-6 9-17 12-25 3-9 1-16 0-17-8 6-8 19-6 31l8 33c3 10-9 16-12 8-3-6 6-8 6-2" fill="none" stroke-width="2.1"/>';
const durations=new Map([[.5,'八分音符'],[1,'四分音符'],[2,'二分音符']]);
export function melodyWords(bar){
  return bar.notes.map(({pitch,length})=>noteName(pitch)+' '+durations.get(length)).join('，');
}
export function melodyMarkup(exercise,bar,index){
  let beat=0;
  const ns=bar.notes.map(({pitch,length})=>{
    const x=69+beat*38,y=70-level(pitch)*5,up=level(pitch)<4;beat+=length;
    const stem=x+(up?5.1:-5.1),tip=y+(up?-25:25),lines=[];
    for(let step=10;step<=level(pitch);step+=2)lines.push('<path d="M'+(x-8)+' '+(70-step*5)+'h16"/>');
    for(let step=-2;step>=level(pitch);step-=2)lines.push('<path d="M'+(x-8)+' '+(70-step*5)+'h16"/>');
    return lines.join('')+'<path d="M'+stem+' '+y+'v'+(up?-25:25)+'"/>'+
      (length===.5?'<path d="M'+stem+' '+tip+(up?'q10 3 7 12':'q10 -3 7 -12')+'" fill="none"/>':'')+
      '<ellipse cx="'+x+'" cy="'+y+'" rx="5.3" ry="3.65" transform="rotate(-18 '+x+' '+y+')" '+(length===2?'fill="#eee3d5"':'fill="#293942"')+'/>';
  });
  const sig=exercise.signature.length?'<text class="fk-accidental" x="31" y="34">♯</text><text class="fk-accidental" x="42" y="50">♯</text>':'';
  return '<svg class="fk-melody-svg" viewBox="0 0 217 94" aria-hidden="true">'+
    '<g stroke="#293942" stroke-width="1.12" fill="none">'+[30,40,50,60,70].map(y=>'<path d="M5 '+y+'H213"/>').join('')+
    '<path d="M213 30v40"/>'+clef+ns.join('')+'</g>'+sig+
    '<text class="fk-measure-no" x="64" y="88">第 '+(index+1)+' 小节</text></svg>';
}
