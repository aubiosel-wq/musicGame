import {nameOf} from './two-hand-lab-model.js';
const LETTER=[0,1,2,3,4,5,6];
const PITCH=[0,2,4,5,7,9,11];
const bottom={right:56,left:121};
const xFor=at=>82+at*58;
const step=(m,hand)=>Math.floor(m/12)*7+LETTER[PITCH.indexOf(m%12)]-(hand==='right'?37:25);
export function notationEvents(hand,notes,measure){
  const start=measure*4,end=start+4;
  const subset=notes.filter(n=>n.at>=start&&n.at<end);
  const out=[];
  let t=start;
  function empty(to){
    while(t<to){
      const dur=t%1===0&&t+1<=to?1:.5;
      out.push({type:'rest',at:t-start,dur,hand});t+=dur;
    }
  }
  for(const n of subset){
    empty(n.at);
    if(n.at%1===.5&&n.dur===1){
      out.push({...n,hand,at:n.at-start,type:'note',dur:.5,tie:true});
      out.push({...n,hand,at:n.at-start+.5,type:'note',dur:.5,tied:true});
    }else out.push({...n,hand,at:n.at-start,type:'note'});
    t=n.at+n.dur;
  }
  empty(end);
  return out;
}
function note(n){
  const x=xFor(n.at),steps=step(n.midi,n.hand),y=bottom[n.hand]-steps*4,below=steps<4;
  const stemX=x+(below?5:-5),stemY=y+(below?-19:19);
  const ledgers=[];
  for(let p=-2;p>=steps;p-=2)ledgers.push(bottom[n.hand]-p*4);
  for(let p=10;p<=steps;p+=2)ledgers.push(bottom[n.hand]-p*4);
  const tie=n.tie?'<path class="th-tie" d="M'+(x+3)+' '+(y+7)+' Q'+(x+15)+' '+(y+16)+' '+(x+26)+' '+(y+7)+'"/>':'';
  const flag=n.dur===.5?'<path class="th-flag" d="M'+stemX+' '+stemY+(below?'q7 9 4 13':'q-6 -8 -4 -12')+'"/>':'';
  return '<g class="th-tone" data-voice="'+n.hand+'" data-index="'+n.index+'"'+(n.tied?' data-tied="true"':'')+'>'+
    ledgers.map(l=>'<path class="th-stroke" d="M'+(x-8)+' '+l+'h16"/>').join('')+
    '<ellipse class="th-head" cx="'+x+'" cy="'+y+'" rx="5.7" ry="3.64" transform="rotate(-17 '+x+' '+y+')"/>'+
    '<path class="th-stroke" d="M'+stemX+' '+y+'V'+stemY+'"/>'+flag+tie+'</g>';
}
function rest(n){
  const x=xFor(n.at),y=bottom[n.hand]-15;
  if(n.dur===.5)return '<path class="th-rest" d="M'+(x+4)+' '+(y-3)+'q-4 4 -6 1t1 -2m5 -1 -5 12"/>';
  return '<path class="th-rest" d="M'+(x+2)+' '+(y-11)+'l-4 6 4 5-4 4 5 5 -2 3"/>';
}
const clefs='<path class="th-treble" d="M21 61c5 8 15 2 14-4l-8-34 1-11c3-6 7-2 7 3 0 9-9 15-13 21-5 8 0 17 8 17 8-1 10-8 6-12s-10-2-13 3m14 12c2 7-4 12-10 11"/>'+
  '<path class="th-bass-clef" d="M21 96c0-11 15-11 16-2 1 8-7 14-14 18 6-5 9-10 9-15 0-6-5-7-8-4l0 4z"/><circle cx="41" cy="92" r="1.6"/><circle cx="41" cy="101" r="1.6"/>';
export function renderMeasure(plan,measure){
  const lines=Object.values(bottom).flatMap(y=>Array.from({length:5},(_,i)=>'<path d="M14 '+(y-i*8)+'H319"/>')).join('');
  return '<svg role="presentation" aria-hidden="true" viewBox="0 0 328 149"><g class="th-staff-lines">'+lines+
    '<path d="M14 24v97m300-97v97m5-97v97"/></g>'+clefs+
    '<g class="th-meter"><text x="54" y="40">4</text><text x="54" y="53">4</text><text x="54" y="103">4</text><text x="54" y="116">4</text></g>'+
    ['right','left'].flatMap(hand=>notationEvents(hand,plan[hand],measure)).map(e=>e.type==='note'?note(e):rest(e)).join('')+
    '<text class="th-measure-label" x="86" y="139">第 '+(measure+1)+' 小节</text></svg>';
}
export function beatWords(beat){
  return '第 '+(Math.floor(beat/4)+1)+' 小节第 '+(Math.floor(beat%4)+1)+' 拍'+(beat%1===.5?'后半拍':'');
}
export function textNote(n){
  return beatWords(n.at)+'：'+nameOf(n.midi)+'，'+(n.dur===.5?'八分音符':n.at%1===.5?'两个八分同音相连，只弹一次':'四分音符')+'。';
}
