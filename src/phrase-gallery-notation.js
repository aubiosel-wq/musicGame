import { beatText, pitchName } from './phrase-gallery-model.js';
const diatonic={60:0,62:1,64:2,65:3,67:4,69:5,70:6,72:7};
const yFor=(midi)=>90-(diatonic[midi]-2)*5;
const clef='<path class="pg-clef" d="M61 98c7 16-21 24-24 8-2-7 5-12 10-8 2 2 1 7-3 7-3 0-4-2-4-4 0 7 7 8 8-1l-13-47c-5-19 6-35 13-35 6 9 4 23-5 33-6 8-22 18-22 33 0 11 8 18 19 17 12-1 19-9 17-18-1-9-8-13-14-12-7 0-12 6-10 12 1 5 5 7 8 8-7 3-12-4-12-10 1-10 14-16 23-10 6 5 7 13 3 19-8 14-29 10-35-3-8-18 11-32 22-43 8-8 12-20 9-29-5 5-7 21-1 27l12 47z" transform="translate(-3 8) scale(.73 .8)"/>';
const ledger=(y,x)=>y<=40||y>=100?'<path d="M'+(x-11)+' '+(y<=40?40:100)+'h22"/>':'';
function gapGlyph(x,d) {
  if(d===4)return '<rect x="'+(x-7)+'" y="65" width="14" height="5" rx="1" class="pg-paint"/>';
  if(d===2)return '<path class="pg-paint" d="M'+x+' 57l-4 7 3 5-4 4c-2 2 4 9 5 8-4-7 4-7 2-12l-3-4z"/>';
  return '<path class="pg-paint" d="M'+(x+5)+' 63c-2 6-5 6-8 3-5 3 4 8 8 2l-6 14h4l5-19z"/>';
}
function noteGlyph(x,y,dur){
  const open=dur>=4;
  const down=y<70,stem=x+(down?-5:5),top=down?y+30:y-30;
  const flag=dur!==1?'':'<path class="pg-paint" d="M'+stem+' '+top+(down?'c4-7 9-11 8-20 4 9 0 15-8 21z':'c8 5 12 11 8 20 1-9-4-13-8-19z')+'"/>';
  return ledger(y,x)+'<path d="M'+stem+' '+y+'V'+top+'"/>'+flag+
    '<ellipse '+(open?'class="pg-open"':'class="pg-paint"')+' rx="6" ry="4" cx="'+x+'" cy="'+y+'" transform="rotate(-18 '+x+' '+y+')"/>'+
    (dur===3?'<circle class="pg-paint" cx="'+(x+10)+'" cy="'+(y-2)+'" r="2"/>':'');
}
export function scoreMarkup(piece,index){
  const p=piece.phrases[index],ticks=piece.meter*2,origin=index*ticks*2;
  const xFor=at=>90+(at-origin)*408/(ticks*2)+Math.floor((at-origin)/ticks)*9;
  const glyphs=[];
  const used=piece.score.slice(p.first,p.last+1);
  for(let rel=0;rel<ticks*2;){
    const at=origin+rel, n=used.find(e=>e.at===at);
    if(n){glyphs.push(noteGlyph(xFor(at),yFor(n.midi),n.dur));rel+=n.dur;continue;}
    const has=(d)=>rel%ticks+d<=ticks&&!used.some(e=>e.at>at&&e.at<at+d);
    const dur=rel%2===0&&has(4)?4:rel%2===0&&has(2)?2:1;
    glyphs.push(gapGlyph(xFor(at),dur));rel+=dur;
  }
  const first=used[0],end=used[used.length-1],mfA=xFor(piece.score[p.peaks[0]].at),mfB=xFor(piece.score[p.peaks[1]].at);
  const measures='<text x="89" y="18">'+(index*2+1)+'</text><text x="302" y="18">'+(index*2+2)+'</text>';
  return '<svg viewBox="0 0 540 148" class="pg-sheet" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">'+
    [0,10,20,30,40].map(d=>'<path d="M19 '+(90-d)+'H518"/>').join('')+
    '<path d="M19 50v40M291 50v40M515 50v40M518 50v40"/>'+clef+
    (piece.flat?'<text x="46" y="74" class="pg-symbol">♭</text>':'')+
    '<text x="62" y="67" class="pg-meter">'+piece.meter+'</text><text x="62" y="87" class="pg-meter">4</text>'+measures+
    glyphs.join('')+'<path class="pg-mark" d="M'+mfA+' 40v-10H'+mfB+'v10"/>'+
    '<text class="pg-dyn" x="'+xFor(first.at)+'" y="124">p</text><text class="pg-dyn" x="'+(mfA+10)+'" y="124">mf</text><text class="pg-dyn" x="'+xFor(end.at)+'" y="124">p</text>'+
    '<path class="pg-mark" d="M'+(xFor(first.at)+14)+' 118L'+(mfA+5)+' 112M'+(xFor(first.at)+14)+' 118L'+(mfA+5)+' 124M'+(mfB+6)+' 112L'+(xFor(end.at)-6)+' 118M'+(mfB+6)+' 124L'+(xFor(end.at)-6)+' 118"/>'+
    '</svg>';
}
export const printedDescription=(n,piece)=>pitchName(n.midi)+' · '+beatText(n.at,piece)+' · '+n.dur/2+' 拍';
