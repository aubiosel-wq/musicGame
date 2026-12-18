import {IDS,PARTS,notationEvents,meter,pitchName,slots} from './entrance-gallery-model.js';
const base={flute:94,clarinet:175,cello:256};
const LETTERS='CDEFGAB';
const clefs={
  treble:'<path d="M54 95c6 8 15 2 14-4l-8-34 1-11c3-6 7-2 7 3 0 9-9 15-13 21-5 8 0 17 8 17 8-1 10-8 6-12s-10-2-13 3m14 12c2 7-4 12-10 11" class="eg-svg-clef"/>',
  bass:'<path d="M53 228c0-11 15-11 16-2 1 8-7 14-14 18 6-5 9-10 9-15 0-6-5-7-8-4l0 4z" class="eg-svg-bass"/><circle cx="75" cy="224" r="1.6"/><circle cx="75" cy="233" r="1.6"/>',
};
const yOf=(m,part)=>base[part]-(((Math.floor(m/12)-1)*7+LETTERS.indexOf(pitchName(m)[0]))-(part==='cello'?18:30))*4;
export function printedScore(c,pick=null,review=null){
  const m=meter(c),span=479/slots(c),x=t=>120+t*span;
  function rest(n,part){
    const yy=base[part]-16,xx=x(n.at)+(n.full?m.bar*span*.42:0),label='<title>休止 '+n.dur+' 个八分</title>';
    if(n.full||n.dur>=4)return '<g>'+label+'<rect class="eg-rest-block" x="'+(xx-4)+'" y="'+(n.full?yy-8:yy)+'" width="11" height="4"/></g>';
    if(n.dur===1)return '<g>'+label+'<path class="eg-svg-rest" d="M'+(xx+2)+' '+(yy-5)+'q-3 6-7 1m7-1-5 13"/></g>';
    return '<g>'+label+'<path class="eg-svg-rest" d="M'+xx+' '+(yy-10)+'l-3 6 5 5-4 4 5 4-2 3"/>'+
      (n.dur===3?'<circle cx="'+(xx+8)+'" cy="'+yy+'" r="1.5"/>':'')+'</g>';
  }
  const systems=IDS.map(part=>{
    const bottom=base[part],top=bottom-32;
    const lines=Array.from({length:5},(_,i)=>'<path class="eg-svg-line" d="M46 '+(bottom-i*8)+'H617"/>').join('');
    const metadata='<text class="eg-part-label" x="11" y="'+(bottom-13)+'">'+PARTS[part].short+'</text>'+
      (part==='clarinet'?'<g transform="translate(0 81)">'+clefs.treble+'</g>':clefs[PARTS[part].clef])+
      '<text class="eg-svg-meter" x="84" y="'+(top+15)+'">'+m.first+'</text><text class="eg-svg-meter" x="84" y="'+(top+29)+'">'+m.last+'</text>';
    const shapes=notationEvents(c,part).map(n=>{
      if(n.rest)return rest(n,part);
      const xx=x(n.at),yy=yOf(n.midi,part),up=yy>=bottom-16,stemX=xx+(up?5:-5),end=yy+(up?-21:21);
      const ledgers=[];
      for(let z=bottom+8;z<=yy;z+=8)ledgers.push(z);
      for(let z=top-8;z>=yy;z-=8)ledgers.push(z);
      const stem=n.dur===8?'':'<path class="eg-svg-stem" d="M'+stemX+' '+yy+'V'+end+'"/>';
      const flag=n.dur===1?'<path class="eg-svg-stem" d="M'+stemX+' '+end+(up?'q7 6 5 13':'q-7 -6 -5 -13')+'"/>':'';
      const dots=n.dur===3||n.dur===6?'<circle cx="'+(xx+8)+'" cy="'+yy+'" r="1.5"/>':'';
      const before=c.parts[part].find(x=>x.at+x.dur===n.at);
      const tie=n.tie&&before?'<path class="eg-svg-tie" d="M'+(x(before.at)+4)+' '+(yy+7)+' Q'+((x(before.at)+xx)*.5)+' '+(yy+18)+' '+(xx-4)+' '+(yy+7)+'"/>':'';
      return '<g data-notated-part="'+part+'" data-tick="'+n.at+'"'+(n.tie?' data-tie="true"':'')+'><title>'+pitchName(n.midi)+(n.tie?' 延音':'')+'</title>'+
        ledgers.map(q=>'<path class="eg-svg-line" d="M'+(xx-9)+' '+q+'h18"/>').join('')+stem+flag+dots+tie+
        '<ellipse class="'+(n.dur>=4?'eg-svg-open':'eg-svg-head')+'" cx="'+xx+'" cy="'+yy+'" rx="5.5" ry="3.45" transform="rotate(-17 '+xx+' '+yy+')"/></g>';
    }).join('');
    const mark=pick?.part===part?'<path class="eg-svg-picked" d="M'+x(pick.tick)+' '+(top-8)+'V'+(bottom+8)+'"/>':'';
    const proof=review?.part===part?'<path class="eg-svg-proven" d="M'+x(review.tick)+' '+(top-12)+'V'+(bottom+12)+'"/>':'';
    return lines+metadata+shapes+mark+proof;
  }).join('');
  return '<svg aria-hidden="true" viewBox="0 0 626 288">'+
    '<path class="eg-svg-line" d="M46 62V256M'+(x(m.bar)-15)+' 62V256M617 62V256"/>'+
    '<path class="eg-svg-cursor" d="M'+x(c.cursor)+' 38V267"/><text class="eg-svg-label" x="'+(x(c.cursor)+4)+'" y="33">定位线</text>'+
    '<text class="eg-svg-label" x="123" y="18">第一小节</text><text class="eg-svg-label" x="'+(x(m.bar)+4)+'" y="18">第二小节</text>'+
    systems+'</svg>';
}
