import {diatonic,signature,marksFor,spell} from './spelling-studio-model.js';
const y=n=>86-(diatonic(n)-30)*5;
const x=at=>170+at*52;
const accidents={F:{sharp:46,flat:81},C:{sharp:61,flat:61},G:{sharp:41,flat:71},D:{sharp:56,flat:56},A:{sharp:71,flat:71},E:{sharp:51,flat:51},B:{sharp:66,flat:66}};
const treble='<path d="M68 93c6 9 15 2 14-4l-8-34 1-11c3-6 7-2 7 3 0 9-9 15-13 21-5 8 0 17 8 17 8-1 10-8 6-12s-10-2-13 3m14 12c2 7-4 12-10 11" class="ss-svg-clef"/>';
const glyph=s=>s==='𝄪'?'×':s==='𝄫'?'♭♭':s;
export function printScore(records,key,active=-1){
  const marks=marksFor(records,key), lines=Array.from({length:5},(_,i)=>'<path class="ss-svg-staff" d="M42 '+(46+i*10)+'H597"/>').join('');
  const signs=signature(key).map(({letter,alt},i)=>'<text class="ss-svg-signature" x="'+(91+i*9)+'" y="'+accidents[letter][alt===1?'sharp':'flat']+'">'+(alt===1?'♯':'♭')+'</text>').join('');
  let cursor=0;const rests=[];
  function addRests(stop){
    while(cursor<stop&&cursor<8){
      const left=stop-cursor,cell=cursor;
      const amount=left>=4&&cursor%4===0?4:left>=2&&cursor%2===0&&cursor%4<=2?2:left>=1&&cursor%1===0?1:.5;
      const a=x(cell)+(amount===4?106:amount===2?27:0);
      if(amount>=2)rests.push('<rect class="ss-svg-rest-block" x="'+(a-4)+'" y="'+(amount===4?56:62)+'" width="11" height="4"/>');
      else if(amount===1)rests.push('<path class="ss-svg-rest" d="M'+a+' 51l-3 6 5 6-4 5 4 4-2 4"/>');
      else rests.push('<path class="ss-svg-rest" d="M'+(a+3)+' 58q-4 6-7 0m7 0-5 14"/>');
      cursor+=amount;
    }
  }
  const content=records.map(({pitch,dur,at},i)=>{
    addRests(at);cursor=at+dur;
    const xpos=x(at);
    const label='<text class="ss-svg-index" x="'+xpos+'" y="115">'+String(i+1).padStart(2,'0')+'</text>';
    if(!pitch)return '<g class="ss-svg-note'+(i===active?' ss-svg-active':'')+'"><path class="ss-svg-blank" d="M'+(xpos-4)+' 67h8"/>'+label+'</g>';
    const yy=y(pitch),stemsUp=yy>=65,dx=stemsUp?5:-5,end=yy+(stemsUp?-24:24);
    const ledgers=[];
    for(let v=96;v<=yy;v+=10)ledgers.push(v);
    for(let v=36;v>=yy;v-=10)ledgers.push(v);
    return '<g class="ss-svg-note'+(i===active?' ss-svg-active':'')+'"><title>'+spell(pitch)+'</title>'+
      ledgers.map(v=>'<path class="ss-svg-staff" d="M'+(xpos-9)+' '+v+'h18"/>').join('')+
      (marks[i]?'<text class="ss-svg-acc" x="'+(xpos-11)+'" y="'+(yy+4)+'">'+glyph(marks[i])+'</text>':'')+
      '<ellipse class="ss-svg-head" cx="'+xpos+'" cy="'+yy+'" rx="5.5" ry="3.5" transform="rotate(-15 '+xpos+' '+yy+')"/>'+
      '<path class="ss-svg-stem" d="M'+(xpos+dx)+' '+yy+'V'+end+'"/>'+
      (dur===.5?'<path class="ss-svg-stem" d="M'+(xpos+dx)+' '+end+(stemsUp?'q7 8 6 14':'q-7 -8 -6 -14')+'"/>':'')+label+'</g>';
  });
  addRests(8);
  return '<svg aria-hidden="true" viewBox="0 0 603 125">'+lines+treble+signs+'<path class="ss-svg-staff" d="M42 46v40M365 46v40M592 46v40M597 46v40"/>'+
    '<text class="ss-svg-meter" x="152" y="64">4</text><text class="ss-svg-meter" x="152" y="79">4</text>'+rests.join('')+content.join('')+'</svg>';
}
