// Original perspective backplate: folded cloth and angled copper transfer rail.
// No grade/audition planning: all notation/rack values belong to the caller's
// current authored draft, and active visuals come only from current playback.
const DARK='#1d2732', INK='#fff2db', EDGE='#ad9281', CYAN='#aee4e9', AMBER='#ffdd9f';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rect=(kind,value,x,y,w,h)=>({kind,value,x,y,w,h,left:x,top:y,right:x+w,bottom:y+h});
function line(c,points,ink,weight=1){
 c.beginPath();for(const [i,p] of points.entries())i?c.lineTo(...p):c.moveTo(...p);
 c.strokeStyle=ink;c.lineWidth=weight;c.stroke();
}
function polygon(c,points,fill,edge=null){
 c.beginPath();for(const [i,p] of points.entries())i?c.lineTo(...p):c.moveTo(...p);
 c.closePath();c.fillStyle=fill;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function panel(c,x,y,w,h,r,fill,edge=null){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
 if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function text(c,label,x,y,px=13,color=INK,align='center',bold=660,max=null){
 c.font=bold+' '+px+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;
 if(max===null)c.fillText(label,x,y);else c.fillText(label,x,y,max);
}
function bead(c,x,y,rx,ry,fill,edge=null){
 c.beginPath();c.ellipse(x,y,rx,ry,-.24,0,Math.PI*2);c.fillStyle=fill;c.fill();
 if(edge){c.strokeStyle=edge;c.lineWidth=1.25;c.stroke();}
}
function lighting(c,x,y,r){
 const glow=c.createRadialGradient(x,y,1,x,y,r);glow.addColorStop(0,'#ecc58d32');glow.addColorStop(1,'#ecc58d00');
 c.fillStyle=glow;c.fillRect(x-r,y-r,r*2,r*2);
}
function backplate(c,p){
 const {w,h}=p,split=p.rackTop-25;
 const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#263744');g.addColorStop(.47,'#242f3d');g.addColorStop(1,'#212831');
 c.fillStyle=g;c.fillRect(0,0,w,h);
 polygon(c,[[0,0],[w*.49,27],[w*.49,247],[0,303]],'#343b49');
 polygon(c,[[w,0],[w*.51,27],[w*.51,247],[w,303]],'#333d48');
 for(const offset of [.13,.3,.7,.87]){
  const x=w*offset, sx=w*(.5+(offset-.5)*.73);
  polygon(c,[[x-6,0],[x+5,0],[sx+5,248],[sx-4,250]],'#485063','#62606c');
  line(c,[[x+5,0],[sx+5,248]],'#c0a48474',1.2);
 }
 polygon(c,[[0,264],[w*.28,221],[w*.72,221],[w,264],[w,split],[0,split]],'#474350','#514a55');
 for(let i=0;i<9;i++){
  const a=i/8;line(c,[[w*(.28+.44*a),221],[w*(-.15+1.3*a),split]],'#ab91824b',.9);
 }
 line(c,[[0,split],[w,split]],'#b3957b',1.4);
 for(const x of [.25,.75]){
  lighting(c,w*x,109,Math.min(154,w*.31));
  line(c,[[w*x,8],[w*x,39]],'#f8c594',2.2);bead(c,w*x,49,19,5,'#8b6c5d','#f6c991');
 }
}
function plate(c,t,label,selected,active=false){
 const {x,y,w,h}=t,left=x+w/2,mid=y+h/2;
 panel(c,x,y+3,w,h-3,6,'#17212b',null);
 panel(c,x,y,w,h-3,6,selected?'#f4d39b':active?'#3d626e':'#394755',active?CYAN:selected?AMBER:'#a08f83');
 text(c,label,left,mid-.5,w<61?12:13,selected?'#2e2b29':INK,'center',720,w-10);
}
function bass(c,x,y,s,ink){
 c.beginPath();c.moveTo(x-s*.54,y+s*.48);
 c.bezierCurveTo(x+s*.16,y+s*.19,x+s*.40,y-s*.84,x-s*.25,y-s*.63);
 c.bezierCurveTo(x-s*.69,y-s*.55,x-s*.72,y-s*.02,x-s*.41,y+s*.025);
 c.strokeStyle=ink;c.lineWidth=2.3;c.stroke();
 bead(c,x-s*.41,y-s*.04,2.5,2.4,ink);
 bead(c,x+s*.41,y-s*.22,1.9,1.8,ink);bead(c,x+s*.41,y+s*.22,1.9,1.8,ink);
}
function tenor(c,x,y,s,ink){
 line(c,[[x-s*.44,y-s*.76],[x-s*.44,y+s*.76]],ink,2.4);
 line(c,[[x-s*.21,y-s*.76],[x-s*.21,y+s*.76]],ink,1.3);
 for(const dir of [-1,1]){
  c.beginPath();c.moveTo(x-s*.04,y);
  c.bezierCurveTo(x+s*.12,y+s*.31*dir,x+s*.64,y+s*.61*dir,x+s*.23,y+s*.73*dir);
  c.bezierCurveTo(x+s*.02,y+s*.80*dir,x-s*.03,y+s*.68*dir,x+s*.02,y+s*.62*dir);
  c.strokeStyle=ink;c.lineWidth=2.15;c.stroke();
 }
}
export function projectTromboneClefSeam(w,h,study,view={}){
 const slot=view.slot===1?1:0, rackTop=h-193, targets=[], boards=[];
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<211||h<512||study?.slots?.length!==2)
  return {w,h,slot,rackTop,targets,boards};
 const inset=9, gap=10, half=(w-2*inset-gap)/2;
 function target(kind,value,x,y,width){
  const t=rect(kind,value,x,y,width,44);targets.push(t);return t;
 }
 for(const [i,spec] of study.slots.entries()){
  const x=inset+i*(half+gap),paperX=x+4,paperW=half-8;
  const button=target('slot',i,x,10,half);
  const step=clamp(half/19,5.35,7.5), staffY=176;
  const byTick=(tick)=>paperX+paperW*clamp(.64+.15*(tick-spec.atTick),.43,.87);
  boards.push({slot:i,clef:spec.clef,button,paperX,paperW,staffY,step,
   byStaff:n=>staffY-n*step,byTick,noteX:byTick(spec.atTick)});
 }
 for(const [i,value] of [-1,1].entries())target('staff-step',value,inset+i*(half+gap),263,half);
 const stepWidth=(w-2*inset-3*5)/4;
 for(const [i,value] of (study.positions??[]).entries())
  if(i<7)target('position',value,inset+(i%4)*(stepWidth+5),rackTop+26+Math.floor(i/4)*48,stepWidth);
 const partialWidth=(w-2*inset-2*5)/3;
 for(const [i,value] of (study.partials??[]).entries())
  if(i<3)target('partial',value,inset+i*(partialWidth+5),rackTop+138,partialWidth);
 return {w,h,slot,rackTop,targets,boards};
}
export function hitTromboneClefSeam(p,x,y){
 if(!Number.isFinite(x)||!Number.isFinite(y))return null;
 return p.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)??null;
}
function stamp(c,b,step,x,style,alter){
 const y=b.byStaff(step),s=b.step,lead=style==='context',active=style==='playing';
 const ink=lead?'#66565d':active?'#285c69':'#432f36',rx=lead?4.8:6.1;
 for(let n=step<0?-2:10;step<0?n>=step:n<=step;n+=step<0?-2:2){
  const a=b.byStaff(n);line(c,[[x-rx-3,a],[x+rx+3,a]],ink,1.28);
 }
 bead(c,x,y,rx,lead?3.05:3.9,ink,active?'#132f44':null);
 if(step>=4)line(c,[[x-rx+.7,y],[x-rx+.7,y+16]],ink,1.45);
 else line(c,[[x+rx-.7,y],[x+rx-.7,y-16]],ink,1.45);
 if(alter===1||alter===-1)text(c,alter===1?'♯':'♭',x-rx-6,y,14,ink);
}
function staff(c,b,study,view,p){
 const {paperX:x,paperW:w,clef,slot}=b;
 const ink='#473c46',top=62,bottom=226,base=clef==='tenor'?'#dccfc4':'#ebd7b0',edge=clef==='tenor'?'#a8a9b5':'#bb9875';
 polygon(c,[[x+1,top+3],[x+w+4,top-1],[x+w+8,bottom+5],[x+4,bottom+10]],'#282735','#a69487');
 polygon(c,[[x,top],[x+w,top],[x+w,bottom],[x,bottom]],base,edge);
 line(c,[[x+3,bottom-4],[x+w-3,bottom-4]],'#8372757e',1);
 // The five engraved lines have the same diatonic spacing in each clef.
 const x0=x+8,x1=x+w-8;
 for(let n=0;n<=8;n+=2){
  const y=b.byStaff(n);line(c,[[x0,y],[x1,y]],n===6?'#644c45':ink,n===6?1.25:1);
 }
 const clefInfo=study.clefs[clef],anchor=b.byStaff(clefInfo.anchorStep);
 (clef==='tenor'?tenor:bass)(c,x+20,anchor,Math.min(18,w*.20),ink);
 text(c,clef==='tenor'?'第四线 C4':'第四线 F3',x+w/2,bottom-15,11,'#473c46','center',700,w-9);
 const spec=study.slots[slot];
 for(const note of study.context??[]){
  if(note.clef===clef&&Number.isInteger(note.staff))stamp(c,b,note.staff,b.byTick(note.atTick),'context',note.alter);
 }
 const d=view.draft?.slots?.[slot],inside=v=>Number.isInteger(v)&&v>=study.staffRange.min&&v<=study.staffRange.max;
 if(inside(d?.staff)){
  const ownAudio=view.play?.scope==='written'&&view.play?.slot===slot;
  stamp(c,b,d.staff,b.noteX,ownAudio?'playing':'written',d.alter);
 }
 if(p.slot===slot&&inside(view.staff)&&view.staff!==d?.staff){
  const y=b.byStaff(view.staff);line(c,[[x+w-7,y-3],[x+w-7,y+3]],'#294a5e',2.1);
 }
}
const joinLabel=v=>v==='tie'?'延音线':v==='attack'?'重新起音':'未写';
function drawer(c,p,view,study){
 const {w,rackTop,slot}=p,d=view.draft?.slots?.[slot];
 // A metal tube belongs to the chosen written mechanism ONLY, not the clef.
 const v=view.play?.scope==='instrument'&&(view.play.slot===0||view.play.slot===1)?view.play:null;
 const committed=study.positions.includes(d?.position)?d.position:null;
 const shown=study.positions.includes(v?.position)?v.position:committed;
 const solid=v&&study.positions.includes(v.position);
 polygon(c,[[6,rackTop-6],[w-6,rackTop-6],[w-1,rackTop+18],[1,rackTop+18]],'#5b4951',EDGE);
 line(c,[[2,rackTop+20],[w-2,rackTop+20]],'#9a8276',2);
 if(shown!==null){
  const x=10+(w-28)*.13,t=x+(w-30)*(.12+.10*shown);
  const points=[[x,rackTop+12],[t,rackTop+12],[t+4,rackTop+8],[t,rackTop+4],[x,rackTop+4]];
  line(c,points,'#2a2429',4);line(c,points,solid?CYAN:'#ddb081',2);
 }
 text(c,solid?(v.slot===0?'谱缝前 · 把位':'谱缝后 · 把位'):'把位（管长）',w-12,rackTop+7,11,INK,'right',690,108);
 text(c,'分音层 · 基频为第 1 分音',10,rackTop+123,12,INK,'left',690,w-18);
 for(const t of p.targets){
  if(t.kind==='position')plate(c,t,t.value+' 把',t.value===view.position,solid&&t.value===v.position);
  else if(t.kind==='partial')plate(c,t,'第 '+t.value+' 分音',t.value===view.partial,v&&t.value===v.partial);
 }
}
export function drawTromboneClefSeam(c,p,study,view={}){
 if(!p.boards.length)return;
 const {w}=p;c.save();backplate(c,p);
 for(const b of p.boards){
  const title=(b.slot===0?'前 · ':'后 · ')+(b.clef==='tenor'?'次中音谱号':'低音谱号');
  plate(c,b.button,title,b.slot===p.slot);staff(c,b,study,view,p);
 }
 panel(c,9,232,w-18,25,5,DARK,EDGE);
 // The source articulation symbol is public. Its schematic line sits off-staff,
 // not on either answer row, so it does not disclose the target note position.
 const tie=study.sourceJoin==='tie', x=17, y=244;
 bead(c,x+5,y,2.6,2.1,INK);bead(c,x+24,y,2.6,2.1,INK);
 if(tie){
  c.beginPath();c.moveTo(x+6,y+4);c.quadraticCurveTo(x+15,y+13,x+23,y+4);
  c.strokeStyle=INK;c.lineWidth=1.3;c.stroke();
 }else line(c,[[x+15,y-6],[x+15,y+6]],INK,1);
 text(c,'原稿：'+joinLabel(study.sourceJoin)+'  /  我写：'+joinLabel(view.draft?.join),51,245,11,INK,'left',680,w-67);
 for(const t of p.targets)if(t.kind==='staff-step')
  plate(c,t,t.value===1?'升一谱位 ↑':'降一谱位 ↓',false);
 drawer(c,p,view,study);c.restore();
}
