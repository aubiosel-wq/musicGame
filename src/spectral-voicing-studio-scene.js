// Original perspective resonator chamber. The height scale shows only the learner's
// written frequencies; signed audition plans control lamps, never the grader.
const TAU=2*Math.PI;
const rawClamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const colors=[
  {metal:'#b88a6c',bright:'#f6cf9c',glass:'#d69e7a',ink:'#322837',shadow:'#352d40'},
  {metal:'#9ba5c5',bright:'#d4dced',glass:'#abb8da',ink:'#2b354a',shadow:'#293244'},
  {metal:'#7eb3ad',bright:'#c6ede2',glass:'#8bc6bf',ink:'#283c46',shadow:'#233944'},
  {metal:'#b592bd',bright:'#e9cde9',glass:'#bc9fcd',ink:'#372c44',shadow:'#332b43'},
];
const noteNames=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];

function rect(c,color,x,y,w,h) { c.fillStyle=color;c.fillRect(x,y,w,h); }
function polygon(c,points,fill,stroke,width=1) {
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function stroke(c,points,color,width=1,dash=[]) {
  c.beginPath();c.setLineDash(dash);points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
  if(dash.length)c.setLineDash([]);
}
function ellipse(c,x,y,rx,ry,fill,edge,width=1) {
  if(rx<=0||ry<=0)return;
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
  if(fill){c.fillStyle=fill;c.fill();}
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function text(c,label,x,y,size=12,color='#f6e8e4',align='center',weight=680) {
  c.fillStyle=color;c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(label,x,y);
}
function tint(c,x,y,xx,yy,stops) {
  const g=c.createLinearGradient(x,y,xx,yy);stops.forEach(([i,v])=>g.addColorStop(i,v));return g;
}
function aura(c,x,y,r,color) {
  if(r<=0)return;
  const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#ffffff00');
  rect(c,g,x-r,y-r,r*2,r*2);
}

export function projectSpectralVoicingStudio(w,h,study,view={}) {
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0||!Array.isArray(study?.voices)||study.voices.length!==4)return null;
  const compact=w<450,floorY=h-97,span=Math.min(w-20,468),gap=6,tw=(span-3*gap)/4;
  const top=compact?83:95,bottom=floorY-42;
  const left=(w-span)/2;
  const railW=Math.min(31,tw*.39);
  const voices=study.voices.map(({index,targetPartial},i)=>{
    const l=Math.round((left+(tw+gap)*i)*1000)/1000,r=l+tw,x=(l+r)/2;
    return {kind:'voice',value:index,partial:targetPartial,x,y:h-55,w:tw,h:50,left:l,right:r,top:h-80,bottom:h-30,
      railY:top,railBottom:bottom,railW};
  });
  return {w,h,compact,center:w/2,floorY,top,bottom,span,
    targets:tw>=44?voices:[],voices};
}

export function hitSpectralVoicingStudio(p,x,y) {
  if(!p||!Number.isFinite(x)||!Number.isFinite(y))return null;
  return p.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)||null;
}
const hzFor=(midi,cents)=>440*2**((midi-69+cents/100)/12);

function writtenTone(study,voice) {
  if(!voice||!study.midiOptions.includes(voice.midi)||!study.centsOptions.includes(voice.cents))return null;
  return {midi:voice.midi,cents:voice.cents,hz:hzFor(voice.midi,voice.cents)};
}
function displayTone(study,voice,events,index) {
  const authored=writtenTone(study,voice);
  if(!authored)return null;
  // Use the immutable current transport's actual Hz wherever present; other scopes
  // are intentionally not inspected for their note/frequency contents.
  const playing=events.find(e=>e.source==='draft'&&e.index===index&&e.midi===authored.midi&&e.cents===authored.cents);
  return playing?{...authored,hz:playing.hz}:authored;
}
function playingEvents(study,play) {
  if(!play||play.visual===true||!Number.isFinite(play.elapsedMs)||play.plan?.id!==study.id||
     play.plan.scope!==play.scope||!Array.isArray(play.plan.events)||play.elapsedMs<0)return [];
  return play.plan.events.filter(e=>Number.isFinite(e.hz)&&Number.isFinite(e.atMs)&&Number.isFinite(e.endMs)&&
    play.elapsedMs>=e.atMs&&play.elapsedMs<e.endMs);
}
function pitchLabel(midi){return noteNames[((midi%12)+12)%12]+(Math.floor(midi/12)-1);}
function centsLabel(cents){return cents>0?'+'+cents:cents<0?'−'+(-cents):'0';}
function heightFor(tone,p,study) {
  const low=study.midiOptions[0]-.015*Math.abs(study.centsOptions[0]);
  const high=study.midiOptions.at(-1)+.015*Math.abs(study.centsOptions.at(-1));
  const log=69+12*Math.log2(tone.hz/440);
  return p.bottom-rawClamp((log-low)/(high-low),0,1)*(p.bottom-p.top);
}

function chamber(c,p) {
  const {w,h,center:x,floorY:b}=p;
  rect(c,tint(c,0,0,w,h,[[0,'#242539'],[.42,'#41475a'],[.74,'#383447'],[1,'#202637']]),0,0,w,h);
  // A nested ash-and-bronze vault gives each steel rail a stable perspective.
  const roof=clampWidth(w*.18,34,124);
  for(let i=0;i<5;i++){
    const z=.86-i*.113,inset=w*(1-z)/2,y=42+i*12,edge=b-i*15;
    const bones=[[inset,edge],[inset,y+34],[x-roof*(1-i*.15),y],[x+roof*(1-i*.15),y],[w-inset,y+34],[w-inset,edge]];
    stroke(c,bones,i===0?'#b6a78999':i%2===0?'#94a3b66f':'#6e7f9c74',i===0?2.2:1.05);
  }
  aura(c,w*.51,h*.315,Math.min(210,w*.39),'#a9bdce59');
  aura(c,w*.19,h*.45,Math.min(170,w*.28),'#ce977940');
  aura(c,w*.82,h*.45,Math.min(150,w*.25),'#c8acdf35');
  const deckY=b-48;
  polygon(c,[[w*.125,deckY],[w*.875,deckY],[w-5,b+18],[5,b+18]],
    tint(c,0,deckY,0,b+18,[[0,'#454b5f'],[1,'#2b2b42']]),'#a79c97');
  for(let i=0;i<=12;i++)stroke(c,[[w*(.125+.75*i/12),deckY],[5+(w-10)*i/12,b+18]],'#95a0b85e');
  for(const yy of [deckY+11,deckY+24,b+3])stroke(c,[[w*.08,yy],[w*.92,yy]],'#8c909e5f');
  polygon(c,[[7,b+13],[w-7,b+13],[w-2,h-15],[2,h-15]],'#2b3044','#777b91');
  rect(c,'#1f2335',6,h-15,w-12,15);
  stroke(c,[[9,b+6],[w-9,b+6]],'#bdac8f',1.1);
}
const clampWidth=(x,a,b)=>rawClamp(x,a,b);

function frequencyGuides(c,p){
  const {w,top,bottom,compact}=p;const edge=compact?19:Math.max(29,(w-p.span)/2-31);
  for(let i=0;i<=6;i++){
    const y=top+(bottom-top)*i/6;
    stroke(c,[[edge,y],[w-edge,y]],'#b5bcd459',i===0||i===6?1.1:.75,i===0||i===6?[]:[3,5]);
  }
  text(c,'高频',edge,top-12,11,'#f4e8dd','left');
  text(c,'低频',edge,bottom+11,11,'#f4e8dd','left');
  const dir=p.compact?13:19;
  stroke(c,[[dir,bottom],[dir,top+4],[dir-3,top+9],[dir,top+4],[dir+3,top+9]],'#bbc4d3',1);
}
function rail(c,p,g,mat,selected) {
  const {x,railY:t,railBottom:b,railW:k}=g;
  ellipse(c,x+3,b+18,k*1.1,7,'#15192c9f');
  polygon(c,[[x-k*.96,b+6],[x+k*.96,b+6],[x+k*.74,b+16],[x-k*.74,b+16]],
    mat.shadow,mat.metal,1);
  polygon(c,[[x-k*.19,t],[x+k*.19,t],[x+k*.27,b+8],[x-k*.27,b+8]],
    tint(c,x-k,t,x+k,b,[[0,mat.metal],[.47,mat.shadow],[.68,mat.glass],[1,mat.shadow]]),mat.metal,1);
  stroke(c,[[x-k,t+9],[x-k,b+1],[x-k*.68,b+8]],selected?mat.bright:'#aaa9b779',selected?1.4:1);
  stroke(c,[[x+k*.68,t+4],[x+k*.68,b+1],[x+k*.29,b+9]],'#d8d0d67a',.95,[4,5]);
  polygon(c,[[x-k*.28,t-2],[x+k*.28,t-2],[x+k*.24,t+9],[x-k*.24,t+9]],
    selected?mat.bright:mat.metal,mat.shadow,1);
}
function noteLight(c,p,g,tone,mat,isOn,play,reduced) {
  const x=g.x,y=heightFor(tone,p,play.study),r=rawClamp(g.w*.24,10,19);
  const running=isOn&&!reduced;
  const k=running?Math.sin((play.elapsedMs??0)*.008):0;
  const ry=running?8+.76*k:8;
  if(isOn){
    aura(c,x,y,r*2.2,mat.bright+'75');
    ellipse(c,x,y,r+4+1.6*k,ry+4,null,mat.bright+'aa',1.1);
  }
  ellipse(c,x,y+5,r+2,ry+2,mat.shadow,mat.metal,1.1);
  polygon(c,[[x-r,y-2],[x-r*.54,y-ry],[x+r*.54,y-ry],[x+r,y-2],[x+r*.63,y+ry],[x-r*.63,y+ry]],
    tint(c,x-r,y-ry,x+r,y+ry,[[0,mat.bright],[.42,isOn?mat.bright:mat.glass],[1,mat.metal]]),
    isOn?'#fff7e5':mat.shadow,isOn?1.65:1.05);
  text(c,pitchLabel(tone.midi),x,y,11,mat.ink,'center',760);
  const captionY=y-16;
  text(c,centsLabel(tone.cents)+'¢',x,captionY,10.5,'#fff0e1');
}
function bench(c,p,g,mat,draft,selected,written) {
  const {left:l,right:r,top:t,bottom:b,x,value,partial}=g;
  polygon(c,[[l+4,t],[r-4,t],[r,b-7],[r-5,b],[l+5,b],[l,b-7]],
    selected?'#efcb9f':mat.shadow,selected?'#fff0d1':mat.metal,selected?2:1.25);
  text(c,('ABCD'[value]??'')+' 席',x,t+13,12,selected?'#292738':'#f5e6e8','center',790);
  text(c,'目标第 '+partial+' 分音',x,t+27,p.compact?9.2:11,selected?'#332939':mat.bright);
  const label=Number.isInteger(draft?.partial)?'已写第 '+draft.partial+' 分音':written?'分音名未写':'未写';
  text(c,label,x,t+39,p.compact?8.9:10,selected?'#493744':'#e0d9e3');
}
function neutralWitness(c,p,events,play){
  const scoped=play?.scope;
  const neutral=events.some(e=>e.source==='reference'||e.source==='fundamental');
  const draft=events.some(e=>e.source==='draft');
  const x=p.center,y=54,r=p.compact?4:5;
  if(neutral)aura(c,x,y,19,'#fff0c568');
  ellipse(c,x,y,r,r,neutral?'#f3e0b0':'#38384d','#c9bac5',1.15);
  const msg=play?.visual===true?'只看已写频率 · 不发声':neutral?(scoped==='compare'?'本席对照 · 不显示参考频率':
    scoped==='fundamental'?'基音正在发声':'参考合声 · 不显示参考频率'):
    draft?'播放实际写入':'声音待命';
  text(c,msg,x,y+13,10.2,'#e8e2e8');
}

export function drawSpectralVoicingStudio(c,p,study,view={}) {
  if(!c||!p||!Array.isArray(study?.midiOptions)||!Array.isArray(study?.centsOptions))return;
  const {w}=p,events=playingEvents(study,view.play);
  chamber(c,p);
  text(c,'共振厅 / 四个声部',w/2,21,13,'#f4d9b4','center',785);
  frequencyGuides(c,p);
  for(const g of p.voices) {
    const i=g.value,m=colors[i],draft=view.draft?.voices?.[i],selected=view.selectedVoice===i;
    rail(c,p,g,m,selected);
    const tone=displayTone(study,draft,events,i);
    if(tone){
      const on=events.some(e=>e.source==='draft'&&e.index===i&&e.midi===tone.midi&&e.cents===tone.cents);
      noteLight(c,p,g,tone,m,on,{study,elapsedMs:view.play?.elapsedMs},!!view.reducedMotion);
    }
    bench(c,p,g,m,draft,selected,tone);
  }
  neutralWitness(c,p,events,view.play);
}
