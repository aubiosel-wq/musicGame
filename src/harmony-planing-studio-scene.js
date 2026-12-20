// Original scalar and semitone planing sculpture. The two decks share exact
// clock and pitch coordinates. Only the given anchor and authored notes are drawn.
const TAU=2*Math.PI;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const voices=['low','middle','top'];
const namesFlat=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
const namesSharp=['C','C♯','D','E♭','E','F','F♯','G','G♯','A','B♭','B'];
const rail={
 low:{line:'#d9ab93',shadow:'#5b4a59',glow:'#eac1a7',tag:'下'},
 middle:{line:'#eed38e',shadow:'#7b694f',glow:'#fae4a9',tag:'中'},
 top:{line:'#bacbec',shadow:'#4a5b7d',glow:'#dfebff',tag:'上'},
};
const decks={
 strict:{name:'A · 等半音',edge:'#d3a882',bright:'#f5d7ad',face:'#4b3f53',depth:'#3a3246'},
 scale:{name:'B · 等音阶级数',edge:'#8ec6bc',bright:'#c2e9d8',face:'#354d56',depth:'#283d48'},
};
function rect(c,color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h);}
function begin(c,p){c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));}
function poly(c,p,fill,edge,w=1){
 begin(c,p);c.closePath();if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke();}
}
function line(c,p,color,w=1,dash=[]){
 c.setLineDash(dash);begin(c,p);c.strokeStyle=color;c.lineWidth=w;c.stroke();if(dash.length)c.setLineDash([]);
}
function ellipse(c,x,y,rx,ry,fill,edge,w=1){
 if(rx<=0||ry<=0)return;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
 if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke();}
}
function text(c,words,x,y,size=11,color='#f5e8df',weight=680,align='center'){
 c.fillStyle=color;c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(words,x,y);
}
function gradient(c,x,y,xx,yy,stops){
 const g=c.createLinearGradient(x,y,xx,yy);for(const [u,col] of stops)g.addColorStop(u,col);return g;
}
function aura(c,x,y,r,paint){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,paint);g.addColorStop(1,'#ffffff00');
 rect(c,g,x-r,y-r,r*2,r*2);
}
function pitchName(i,study){return (study.id==='transfer'?namesFlat:namesSharp)[((i%12)+12)%12]+(Math.floor(i/12)-1);}
function reading(study,draft,take,voice,index){
 if(index===0)return study.anchor?.[voices.indexOf(voice)]??null;
 return (voice==='top'?draft?.top:draft?.[take]?.[voice])?.[index-1]??null;
}

export function projectHarmonyPlaningStudio(w,h,study,view={}){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0||!Number.isInteger(study?.tickCount)||study.tickCount<=0)return null;
 const compact=w<585,benchY=h-(compact?258:125),x0=compact?18:40,x1=w-x0;
 const laneH=Math.max(77,(benchY-102)/2),startY=56,depth=compact?8:13;
 const trays=['strict','scale'].map((take,i)=>{
  const y=startY+i*(laneH+16);
  return {take,i,y,h:laneH,high:y+24,low:y+laneH-15};
 });
 const stations=[],gap=5;
 const commonTake=view.selectedTake==='scale'?'scale':'strict';
 const push=(take,voice,index,left,top,width)=>{
  if(width<44)return;
  stations.push({kind:'slot',take,voice,index,value:index,shared:voice==='top',
   x:left+width/2,y:top+22,left,right:left+width,top,bottom:top+44,w:width,h:44});
 };
 if(compact){
  const left=55,wCap=Math.min(120,(w-left-9-2*gap)/3),banks=[
    ['strict','low'],['strict','middle'],[commonTake,'top'],['scale','middle'],['scale','low'],
  ];
  for(const [i,[take,voice]] of banks.entries()){
   for(let j=0;j<3;j++)push(take,voice,j+1,left+j*(wCap+gap),benchY+i*(44+gap),wCap);
  }
 }else{
  const section=(w-30-24)/3,wCap=Math.min(104,(section-2*gap)/3);
  for(const [g,take] of ['strict',commonTake,'scale'].entries()){
   const center=15+g*(section+12)+section/2,base=center-(3*wCap+2*gap)/2;
   const show=g===1?['top']:g===2?['middle','low']:['low','middle'];
   for(const [i,voice] of show.entries()){
    const top=benchY+(voice==='top'?22:i*(44+gap));
    for(let j=0;j<3;j++)push(take,voice,j+1,base+j*(wCap+gap),top,wCap);
   }
  }
 }
 return {w,h,compact,center:w/2,x0,x1,depth,benchY,trays,targets:stations,
  xAt:tick=>x0+(x1-x0)*tick/study.tickCount};
}
export function hitHarmonyPlaningStudio(p,x,y){
 if(!p||!Number.isFinite(x)||!Number.isFinite(y))return null;
 return p.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)||null;
}
function yAt(study,tray,midi){
 const [min,max]=study.pitchRange??[42,86];
 return tray.low-clamp((midi-min)/(max-min||1),0,1)*(tray.low-tray.high);
}

function architecture(c,p,study){
 const {w,h,benchY:y,center:x}=p;
 rect(c,gradient(c,0,0,w,h,[[0,'#292c40'],[.32,'#4b4d61'],[.63,'#3b5260'],[1,'#243441']]),0,0,w,h);
 for(let j=0;j<5;j++){
  const side=w*(.045+j*.037),edge=29+j*11;
  line(c,[[side,y-14],[side,edge+30],[x*.65+side*.4,edge],[x*1.35-side*.4,edge],[w-side,edge+30],[w-side,y-14]],
   j%2?'#d5c8ba54':'#a8b3ca63',j===0?2:1);
 }
 aura(c,w*.36,h*.21,Math.min(162,w*.31),'#e0ab8260');
 aura(c,w*.71,h*.43,Math.min(170,w*.32),'#96d9ca58');
 const foot=y-18;
 poly(c,[[p.x0+8,foot-11],[p.x1-4,foot-11],[w-6,y+5],[6,y+5]],'#3e4d5a','#ada7a3');
 for(let i=0;i<=10;i++)line(c,[[p.x0+8+(p.x1-p.x0-12)*i/10,foot-11],[6+(w-12)*i/10,y+5]],'#a9c1ce60',.75);
 poly(c,[[6,y-1],[w-6,y-1],[w-2,h-13],[2,h-13]],'#2d3b4d','#748291');
 rect(c,'#20313d',5,h-13,w-10,13);
 text(c,'双台共用音高与时间 / '+study.meter,x,20,13,'#f4dab8',785);
 for(const [i,key] of voices.entries()){
  const m=rail[key],u=w*(.26+.24*i);
  ellipse(c,u-13,39,2.4,2.4,m.line);text(c,m.tag+'声部',u+5,39,9.5,m.glow);
 }
}

function platform(c,p,study,t){
 const {x0,x1,depth}=p,y=t.y,b=y+t.h,m=decks[t.take];
 poly(c,[[x0-7,y+9],[x1,y+7],[x1+depth+2,b+7],[x0+depth-5,b+9]],'#1c273d96');
 poly(c,[[x0,y],[x1,y],[x1+depth,y+8],[x0+depth,y+8]],
  gradient(c,x0,y,x1,y+7,[[0,m.edge],[.62,m.bright],[1,m.edge]]),m.bright,1);
 poly(c,[[x0,y+8],[x1,y+8],[x1,b],[x0,b]],gradient(c,x0,y,x1,b,
  [[0,m.face],[.70,m.depth],[1,'#273747']]),m.edge,1.15);
 poly(c,[[x1,y+8],[x1+depth,y+8],[x1+depth,b+8],[x1,b]],m.depth,m.edge,.85);
 poly(c,[[x0,b],[x1,b],[x1+depth,b+8],[x0+depth,b+8]],m.edge,'#747d8a',.85);
 for(let i=0;i<=6;i++){
  const y2=t.high+(t.low-t.high)*i/6;
  line(c,[[x0,y2],[x1,y2]],'#d9dddb56',.6,i===0||i===6?[]:[2,5]);
 }
 const fixed=p.xAt(study.startTicks[0]);
 rect(c,m.bright+'23',fixed,t.high-3,p.xAt(study.lengthTicks[0])-fixed,t.low-t.high+6);
 const split=p.xAt(study.barTicks);
 line(c,[[split,t.high-2],[split,t.low+4]],'#d8d7d294',1.1);
 for(const start of study.startTicks){
  const x=p.xAt(start);
  line(c,[[x,t.high-3],[x,t.low+6]],m.bright+'9c',1.03);
 }
 for(const [i,start] of study.startTicks.entries()){
  const x=p.xAt(start)+(i===0?3:0);
  const label=i===0?'首站':'第 '+(i+1)+' 站';
  text(c,label,x,t.low+9,8.9,m.bright,660,i===0?'left':'center');
 }
 text(c,m.name,x0+7,y+16,11,m.bright,770,'left');
}
function scopeEvents(study,play){
 if(!play||play.plan?.id!==study.id||play.plan.take!==play.take||play.plan.scope!==play.scope||
    !Number.isFinite(play.elapsedMs)||!Array.isArray(play.plan.events)||play.visual===true)return [];
 return play.plan.events.filter(e=>e.take===play.take&&(play.scope==='all'||e.voice===play.scope)&&
   play.elapsedMs>=e.atMs&&play.elapsedMs<e.atMs+e.durationMs);
}
function casting(c,p,study,t,voice,index,midi,active,chosen,witness){
 if(!Number.isInteger(midi))return;
 const at=study.startTicks[index],end=at+study.lengthTicks[index],a=p.xAt(at),b=p.xAt(end);
 const y=yAt(study,t,midi),m=rail[voice],thick=chosen?8:6.4,dz=p.compact?3:4.25;
 if(active)aura(c,(a+b)/2,y,Math.min(22,(b-a)*.44+8),m.glow+'a8');
 poly(c,[[a,y-thick*.5],[b,y-thick*.5],[b+dz,y-thick*.5-dz],[a+dz,y-thick*.5-dz]],
  active?m.glow:m.line,chosen?'#fff2da':m.shadow,chosen?1.35:.74);
 poly(c,[[a,y-thick*.5],[b,y-thick*.5],[b,y+thick*.5],[a,y+thick*.5]],
  active?m.glow:m.shadow,chosen||witness?'#fff2d1':m.line,chosen?1.6:.9);
 ellipse(c,a,y,2.3,2.3,active?'#fff8df':m.glow,m.shadow,.7);
 if(b-a>(p.compact?27:28))text(c,pitchName(midi,study),(a+b)/2,y,8.6,active?'#32303e':'#fff8e8',730);
 if(witness){
  line(c,[[b+2,y-6],[b+6,y],[b+2,y+6]],'#efe2c2',1);
 }
}
function doCursor(c,p,study,view) {
 const play=view.play;
 if(!decks[play?.take]||play.plan?.id!==study.id||play.plan.take!==play.take||play.plan.scope!==play.scope||
    !Number.isFinite(play.elapsedMs)||play.elapsedMs<0)return;
 const tray=p.trays.find(t=>t.take===play.take),at=clamp(play.elapsedMs/study.tickMs,0,study.tickCount);
 const x=p.xAt(view.reducedMotion?Math.floor(at):at),color=play.visual===true?'#e8dfc4':'#fff2ce';
 line(c,[[x,tray.high-2],[x,tray.low+2]],color,1.34,play.visual===true?[2,3]:[]);
 poly(c,[[x-2.8,tray.high-4],[x+2.8,tray.high-4],[x,tray.high+1]],color);
}
function pedal(c,p,study,lit){
 const y=p.benchY-16;
 if(lit)aura(c,p.xAt(0)+5,y,14,'#e9f1be99');
 line(c,[[p.xAt(0),y],[p.xAt(study.tickCount),y]],lit?'#f3e7b6':'#bbc9c5',lit?3.15:1.2);
 ellipse(c,p.xAt(0),y,2.7,2.7,'#e8dbb8');
 text(c,'固定持续低音 · '+pitchName(study.pedalMidi,study),p.center,y+6,9.15,lit?'#f0e7bd':'#e0e4da',680);
}
function signed(n){return n>0?'+'+n:n<0?'−'+(-n):'0';}
function controls(c,p,study,view){
 if(p.compact){
  for(const t of p.targets.filter(s=>s.index===1)){
   const label=t.shared?'共用上':(t.take==='strict'?'A ':'B ')+rail[t.voice].tag;
   text(c,label,10,t.y,10.4,rail[t.voice].glow,760,'left');
  }
 }
 for(const t of p.targets){
  const m=rail[t.voice],midi=reading(study,view.draft,t.take,t.voice,t.index);
  const active=(t.shared||view.selectedTake===t.take)&&view.selectedVoice===t.voice&&view.selectedIndex===t.index;
  const fill=active?m.glow:t.shared?'#425474':decks[t.take].face;
  const {left:l,right:r,top:up,bottom:b,x}=t;
  poly(c,[[l+4,up],[r-4,up],[r,b-5],[r-5,b],[l+5,b],[l,b-5]],fill,m.line,active?1.8:1);
  const stem=p.compact?'':(t.shared?'共用上':(t.take==='strict'?'A ':'B ')+m.tag)+' / ';
  text(c,stem+(t.index+1)+' 站',x,up+13,p.compact?10.8:9.8,active?'#302a38':m.glow,735);
  text(c,Number.isInteger(midi)?pitchName(midi,study):'未写',x,up+30,10.2,active?'#373040':'#eee7dc',700);
 }
 const ev=view.draft?.witness;
 const label=ev&&['low','middle'].includes(ev.voice)
  ?'我写的证据：第 '+(ev.index+1)+' 站 · '+rail[ev.voice].tag+'声部 · A−B '+signed(ev.delta)
  :view.play?.visual===true?'静默查看 · 不记试听':'选中站牌只定位，写入在原生控件';
 text(c,label,p.center,p.h-9,9.35,'#dce5e4',670);
}
export function drawHarmonyPlaningStudio(c,p,study,view={}){
 if(!c||!p||!study||!Array.isArray(study.startTicks))return;
 architecture(c,p,study);
 const active=scopeEvents(study,view.play);
 for(const t of p.trays){
  platform(c,p,study,t);
  for(let index=0;index<study.startTicks.length;index++){
   for(const voice of voices){
    const midi=reading(study,view.draft,t.take,voice,index);
    const chosen=(voice==='top'||view.selectedTake===t.take)&&view.selectedVoice===voice&&view.selectedIndex===index;
    const evidence=view.draft?.witness;
    casting(c,p,study,t,voice,index,midi,active.some(e=>e.take===t.take&&e.voice===voice&&e.index===index&&e.midi===midi),
      chosen,evidence?.index===index&&evidence?.voice===voice);
   }
  }
 }
 pedal(c,p,study,active.some(e=>e.voice==='pedal'&&e.index===null));
 doCursor(c,p,study,view);
 controls(c,p,study,view);
}
