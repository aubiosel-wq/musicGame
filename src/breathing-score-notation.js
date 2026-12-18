import {noteName,beats,TOTAL} from './breathing-score-model.js';
const x=t=>62+t*31;
const pitches={C:0,D:1,E:2,F:3,G:4,A:5,B:6};
const y=m=>{
  const literal=noteName(m),letter=literal[0],oct=Math.floor(m/12)-1;
  return 76-((oct*7+pitches[letter])-30)*4;
};
const treble='<path class="bs-svg-clef" d="M31 83c6 8 15 2 14-4l-8-34 1-11c3-6 7-2 7 3 0 9-9 15-13 21-5 8 0 17 8 17 8-1 10-8 6-12s-10-2-13 3m14 12c2 7-4 12-10 11"/>';
export function scoreMarkup(c,notes,bows,review=null){
  const area=Array.from({length:5},(_,i)=>'<path class="bs-svg-staff" d="M18 '+(44+i*8)+'H560"/>').join('');
  const notesMarkup=notes.map(n=>{
    const xx=x(n.at),yy=y(n.midi),end=x(n.at+n.len),ledgers=[];
    for(let p=84;p<=yy;p+=8)ledgers.push(p);
    for(let p=36;p>=yy;p-=8)ledgers.push(p);
    return '<g data-note="'+n.id+'"><title>'+noteName(n.midi)+' '+beats(n.len)+'</title>'+
      ledgers.map(p=>'<path class="bs-svg-staff" d="M'+(xx-7)+' '+p+'h14"/>').join('')+
      '<path class="bs-svg-length" d="M'+xx+' '+yy+'H'+(end-4)+'"/><ellipse class="bs-svg-note" cx="'+xx+'" cy="'+yy+'" rx="5.4" ry="3.3" transform="rotate(-17 '+xx+' '+yy+')"/></g>';
  }).join('');
  const r=c.rule;
  const annotate=c.kind==='bow'?'<path class="bs-svg-annotation" d="M'+x(r.start)+' 21V14H'+x(r.end)+'V21"/><text class="bs-svg-label" x="'+(x(r.start)+6)+'" y="11">需规划的弓段</text>':
    c.kind==='breath'?'<path class="bs-svg-annotation" d="M'+x(r.entry)+' 19V100"/><text class="bs-svg-label" x="'+(x(r.entry)+5)+'" y="18">固定入口</text>':
      '<path class="bs-svg-annotation" d="M'+x(notes.find(n=>n.id===r.trimId).at)+' 18v20"/><text class="bs-svg-label" x="'+(x(notes.find(n=>n.id===r.trimId).at)+5)+'" y="18">交接前标记音</text>';
  const edited=bows.map(at=>'<path class="bs-svg-bow" d="M'+(x(at)-5)+' 32V27H'+(x(at)+5)+'V32"><title>换弓</title></path>').join('');
  const warn=review!=null?'<path class="bs-svg-review" d="M'+x(review)+' 33V100"/>':'';
  const footsteps=Array.from({length:TOTAL},(_,i)=>i%2===0?'<text class="bs-svg-tick" x="'+x(i)+'" y="113">'+(i/2%4+1)+'</text>':'<circle class="bs-svg-sub" cx="'+x(i)+'" cy="108" r="1.5"/>').join('');
  return '<svg aria-hidden="true" viewBox="0 0 571 120">'+area+treble+'<path class="bs-svg-staff" d="M18 44v32M310 44v32M558 44v32"/>'+
    annotate+edited+warn+notesMarkup+footsteps+'</svg>';
}
