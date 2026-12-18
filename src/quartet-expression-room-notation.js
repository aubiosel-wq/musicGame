import {PARTS,ARTS,section,spelling,writtenMeasures,connected,noteName} from './quartet-expression-room-model.js';
const NS='http://www.w3.org/2000/svg';
const stepIndex='CDEFGAB';
const bottom=[30,30,24,18],signatureY=[[8,5],[8,5],[7,4],[6,3]];
const g=(tag,attrs,body='')=>'<'+tag+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'>'+body+'</'+tag+'>';
export function drawPart(piece,i,draft){
 const spec=PARTS[i],data=writtenMeasures(piece,i),out=[];
 const p=new Map(),pos=(m,t)=>90+(m%2)*235+(t-m*piece.meter)*200/piece.meter;
 for(let row=0;row<2;row++){
  const base=72+row*125;
  for(let n=0;n<5;n++)out.push(g('line',{x1:17,y1:base-n*8,x2:559,y2:base-n*8,stroke:'#635658','stroke-width':1}));
  out.push(g('text',{x:27,y:base-6,fill:'#3b3040','font-size':27,'font-family':'Noto Music, Bravura, serif'},i===3?'𝄢':i===2?'𝄡':'𝄞'));
  out.push(g('text',{x:20,y:base+14,fill:'#4a4052','font-size':8},spec.clef.join('')));
  for(let k=0;k<piece.fifths;k++)out.push(g('text',{x:48+k*8,y:base-signatureY[i][k]*4+4,fill:'#493e53','font-size':13},'♯'));
  out.push(g('text',{x:68,y:base-18,fill:'#493e53','font-size':13,'font-weight':700},piece.meter));
  out.push(g('text',{x:68,y:base-5,fill:'#493e53','font-size':13,'font-weight':700},'4'));
  out.push(...[80,315,559].map(x=>g('line',{x1:x,x2:x,y1:base-32,y2:base,stroke:'#514756','stroke-width':1.25})));
  for(let b=row*2;b<=row*2+1;b++){
   out.push(g('text',{x:pos(b,b*piece.meter),y:base-57,fill:'#4a4052','font-size':9},'M'+(b+1)));
   for(const n of data[b]){
    const x=pos(b,n.at);
    if(n.rest){
     out.push(g('text',{x,y:base-12,fill:'#443747','font-size':12,'text-anchor':'middle','font-family':'Noto Music, Bravura, serif'},
      n.beats===.5?'𝄾':n.beats===1?'𝄽':'𝄼'));
     // Compact text below the staff remains legible when a music font lacks a glyph.
     out.push(g('text',{x,y:base+24,fill:'#584858','font-size':8,'text-anchor':'middle'},'休 '+n.beats));
     continue;
    }
    const a=spelling(n.midi),index=a.octave*7+stepIndex.indexOf(a.step)-bottom[i],y=base-index*4;
    p.set(n,{x,y,base});
    for(let n=-2;n>=index;n-=2)out.push(g('line',{x1:x-7,x2:x+7,y1:base-n*4,y2:base-n*4,stroke:'#514756'}));
    for(let n=10;n<=index;n+=2)out.push(g('line',{x1:x-7,x2:x+7,y1:base-n*4,y2:base-n*4,stroke:'#514756'}));
    const up=index<4,sx=x+(up?4:-4),yEnd=y+(up?-24:24);
    out.push(g('ellipse',{cx:x,cy:y,rx:5,ry:3.6,fill:n.beats>=2?'#f9eacd':'#30263a',stroke:'#30263a',transform:'rotate(-14 '+x+' '+y+')'}));
    if(n.beats<4)out.push(g('line',{x1:sx,x2:sx,y1:y,y2:yEnd,stroke:'#30263a','stroke-width':1.1}));
    if(n.beats===.5)out.push(g('path',{d:'M'+sx+' '+yEnd+' q 11 '+(up?'4 5 14':'-3 6 -14'),fill:'none',stroke:'#30263a','stroke-width':1.05}));
    if(n.beats===1.5||n.beats===3)out.push(g('circle',{cx:x+8,cy:y-1,r:1.42,fill:'#30263a'}));
    const {art}=section(draft,i,n.phrase),at=y+(up?10:-10);
    if(art==='short')out.push(g('circle',{cx:x,cy:at,r:1.43,fill:'#7e4b47'}));
    if(art==='full')out.push(g('line',{x1:x-4,x2:x+4,y1:at,y2:at,stroke:'#7e4b47','stroke-width':1.3}));
   }
  }
 }
 const notes=piece.parts[i];let start=null;
 for(const [idx,n] of notes.entries()){
  if(section(draft,i,n.phrase).art!=='slur'){start=null;continue;}
  const link=connected(n,notes[idx+1]);
  if(start===null&&link)start=n;
  if(start&&!link){
   const a=p.get(start),b=p.get(n),high=Math.min(a.y,b.y)-14;
   out.push(g('path',{d:'M '+a.x+' '+(a.y-9)+' Q '+((a.x+b.x)/2)+' '+(high-16)+' '+b.x+' '+(b.y-9),fill:'none',stroke:'#7e4b47','stroke-width':1.3}));
   start=null;
  }
 }
 return '<svg xmlns="'+NS+'" viewBox="0 0 576 238" aria-hidden="true">'+out.join('')+'</svg>';
}
export function partRows(piece,part,draft){
 return writtenMeasures(piece,part).map((row,i)=>{
  const {art}=section(draft,part,i<2?0:1);
  return '小节 '+(i+1)+'（'+ARTS[art].name+'）：'+row.map(n=>(n.rest?'休止':noteName(n.midi))+' '+n.beats+' 拍').join('、')+'。';
 });
}
