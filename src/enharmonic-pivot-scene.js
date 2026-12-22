import {prepareSceneHitRegions} from './scene-hit-regions.js';

// Live perspective rendering: spelling labels and MIDI-axis geometry use separate inputs.
const zones=[
 {id:'spelling',no:'01',title:'等音谱签',x:-2.15,z:1.1,tint:'#e8b5e1'},
 {id:'path',no:'02',title:'声部轨道',x:0,z:2.6,tint:'#9ce9e4'},
 {id:'confirmation',no:'03',title:'终止栈桥',x:2.15,z:1.1,tint:'#ffd290'},
];
const tracks=['#faac9f','#bd9fee','#75d9d7','#ffd68e'];
const accent='#ffda9c',paper='#fcf5fc';
function poly(g,points,{fill,stroke,width=1,closed=true}={}){
 g.beginPath();g.moveTo(...points[0]);for(const value of points.slice(1))g.lineTo(...value);
 if(closed)g.closePath();
 if(fill){g.fillStyle=fill;g.fill();}
 if(stroke){g.lineWidth=width;g.strokeStyle=stroke;g.stroke();}
}
const line=(g,p,stroke,width)=>poly(g,p,{stroke,width,closed:false});
const dot=(g,x,y,r,fill)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();};
function text(g,label,x,y,color=paper,size=12,max){
 g.fillStyle=color;g.font='650 '+size+'px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
 if(max)g.fillText(label,x,y,max);else g.fillText(label,x,y);
}
function block(g,p,x,y,z,w,d,h,top,wall,edge){
 const a=p(x-w/2,y+h,z-d/2),b=p(x+w/2,y+h,z-d/2),c=p(x+w/2,y+h,z+d/2),e=p(x-w/2,y+h,z+d/2);
 const q=p(x-w/2,y,z-d/2),r=p(x+w/2,y,z-d/2),s=p(x+w/2,y,z+d/2);
 poly(g,[a,b,r,q],{fill:wall,stroke:edge});poly(g,[b,c,s,r],{fill:'#403753',stroke:edge});
 poly(g,[a,b,c,e],{fill:top,stroke:edge});
}
function set(g,w,h,p){
 const dusk=g.createLinearGradient(0,0,0,h);
 dusk.addColorStop(0,'#1b213e');dusk.addColorStop(.45,'#563653');dusk.addColorStop(1,'#141d35');
 g.fillStyle=dusk;g.fillRect(0,0,w,h);
 const lamp=g.createRadialGradient(w*.48,h*.23,2,w*.48,h*.23,w*.46);
 lamp.addColorStop(0,'#edb58972');lamp.addColorStop(.38,'#a9649994');lamp.addColorStop(1,'#8c496100');
 g.fillStyle=lamp;g.fillRect(0,0,w,h);
 for(let i=0;i<37;i++){
  const x=(27+i*93)%w,y=8+(i*31)%Math.max(12,Math.floor(h*.29));
  dot(g,x,y,i%8===0?1.2:.55,i%8===0?'#ffcfab':'#ab93b2');
 }
 poly(g,[p(-3.65,-.17,11),p(3.65,-.17,11),p(3.75,-.17,0),p(-3.75,-.17,0)],{fill:'#27324c',stroke:'#795a7b'});
 for(const z of [10.5,7.7,5.5,3.8]){
  line(g,[p(-3,-.15,z),p(-3,1.41,z),p(-2.32,2.19,z),p(0,2.46,z),p(2.32,2.19,z),p(3,1.41,z),p(3,-.15,z)],'#956f8a',2);
  line(g,[p(-2.88,0,z),p(-2.88,1.38,z),p(-2.24,2.11,z),p(0,2.37,z),p(2.24,2.11,z),p(2.88,1.38,z),p(2.88,0,z)],'#d3999f');
  for(const x of [-2.88,2.88])dot(g,...p(x,1.38,z),2.15,accent);
 }
 for(const z of [0,.54,1.12,1.78,2.56,3.52,4.75,6.3,8.5,11])line(g,[p(-3.55,-.155,z),p(3.55,-.155,z)],'#56566d');
 for(const x of [-3,-2.25,-1.5,-.75,0,.75,1.5,2.25,3])line(g,[p(x,-.15,11),p(x,-.15,0)],'#55526f');
 text(g,'OVERTONE    /    PIVOT JUNCTION',w/2,18,accent,10,w-12);
}
function structures(g,p,state,w){
 const {draft,pivot,plan}=state;
 // The same preauthored pivot MIDI positions remain stationary under respelling.
 const selected=state.choices.spelling.find(c=>c.id===draft.spelling)?.label.split(' · ')||null;
 for(const s of [zones[1],zones[0],zones[2]]){
  const active=s.id===state.station,col=active?accent:s.tint;
  const fill=active?'#6d5278':'#4b4665';
  block(g,p,s.x,0,s.z,s.id==='path'?1.55:1.40,.80,.17,fill,'#322a49',col);
  if(s.id==='spelling'){
   const base=pivot[0].midi;
   for(const [i,note] of pivot.entries()){
    const x=s.x-.50+i*.33,y=.32+.024*(note.midi-base);
    line(g,[p(x,.18,s.z),p(x,1.03,s.z)],'#a78aaa',1.25);
    block(g,p,x,y,s.z,.16,.19,.085,tracks[i],'#60475f','#dfb4b8');
    if(selected)text(g,selected[i],...p(x,y+.16+i*.035,s.z),tracks[i],w<340?8:10,26);
   }
  }else if(s.id==='path'){
   const level=.42,from=(x,o)=>p(x,level+o,s.z+.3);
   // The selected branch is part of the player draft, never a judgment color.
   for(const [id,dir] of [['stay',-1],['turn',1]]){
    const chosen=draft.path===id;
    for(const [i,tint] of tracks.entries()){
     const o=.10*(i-1.5);
     const first=plan?.stages.find(x=>x.id==='path-a')?.notes[i];
     const drift=first?first.midi-pivot[i].midi:0;
     const target=chosen&&Number.isFinite(drift)?Math.max(-.20,Math.min(.20,drift*.019)):dir*o*.28;
     const route=[from(0,o),p(.27*dir,level+o+(chosen?target*.2:0),s.z+.04),
      p(.52*dir,level+o+target,s.z-.21),p(.73*dir,level+o+target,s.z-.41)];
     line(g,route,chosen?tint:'#a389ae',chosen?2.65:.83);
     if(chosen)dot(g,...route.at(-1),2,tint);
    }
   }
  }else{
   const has=draft.confirmation&&draft.confirmation!=='arrival-only';
   // A geometrically shorter trip means an untouched confirmation window.
   const desired=draft.confirmation==='new-cadence'?1:-1;
   for(const [i,step] of [-.44,-.04,.37].entries()){
    const tone=has?tracks[(desired>0?i+1:3-i)%tracks.length]:'#888197';
    const h=has?.08:.035;
    block(g,p,s.x+step,.21,s.z-.15+i*.19,.24,.34,h,has?'#866154':'#45435a','#4b374f',tone);
    if(has)dot(g,...p(s.x+step,.44,s.z-.15+i*.19),2.25,tone);
   }
   if(has)line(g,[-.44,-.04,.37].map((step,i)=>p(s.x+step,.44,s.z-.15+i*.19)),'#dcb194',1.4);
  }
 }
}
function board(g,x,y,w,h,active,tint,label,sub){
 const body=[[x+4,y],[x+w-4,y],[x+w,y+5],[x+w,y+h-5],[x+w-4,y+h],[x+4,y+h],[x,y+h-5],[x,y+5]];
 poly(g,body,{fill:active?'#62465f':'#252d47',stroke:tint,width:active?2:1});
 if(active)line(g,[[x+7,y+h-5],[x+w-7,y+h-5]],tint,1.45);
 text(g,label,x+w/2,y+(sub?17:h/2),active?'#fff0d0':paper,w<86?11:13,w-8);
 if(sub)text(g,sub,x+w/2,y+34,tint,9,w-8);
}
function shortLabel(s,option){
 if(s==='spelling')return option.label.split(' · ').at(-1)+' 谱签';
 if(s==='path')return option.id==='stay'?'外轨展开':'上轨下行';
 if(option.id==='arrival-only')return '落点即停';
 return option.label.split('：').at(-1).replace(/([A-G][♭♯]?)\d/gu,'$1').replaceAll(' → ','–');
}
export function createPivotScene(canvas,frame,{choose,onMode}){
 const forced=matchMedia('(forced-colors: active)');
 let context=null,state=null,picks=null,width=0,height=0,pending=0,lastMode;
 try{context=canvas.getContext('2d');}catch{/* Native controls remain available. */}
 function mode(ok){if(lastMode!==ok){lastMode=ok;onMode(ok);}}
 function paint(){
  if(!state)return;
  picks=null;canvas.dataset.targets='[]';
  canvas.hidden=!context||forced.matches||frame.clientWidth<218;
  if(canvas.hidden){mode(false);return;}
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2.5,globalThis.devicePixelRatio||1);
  if(w<218||h<300){canvas.hidden=true;mode(false);return;}
  const sw=Math.round(w*dpr),sh=Math.round(h*dpr);
  if(canvas.width!==sw)canvas.width=sw;if(canvas.height!==sh)canvas.height=sh;
  const g=context;g.setTransform(sw/w,0,0,sh/h,0,0);
  const p=(x,y,z)=>{const s=4.8/(4.8+z);return [w/2+x*w*.192*s,h*.19+(h*.56-y*h*.245)*s];};
  set(g,w,h,p);structures(g,p,state,w);
  const targets=[],u=w/3;
  for(const [i,z] of zones.entries()){
   const active=state.station===z.id,cx=u*(i+.5),y=45+(i===1?0:19),tw=Math.min(128,u-9);
   const [x0,y0]=p(z.x,.26,z.z+.12);
   line(g,[[cx,y+48],[x0,y0]],active?accent:z.tint,active?1.8:.9);
   board(g,cx-tw/2,y,tw,48,active,active?accent:z.tint,z.title,z.no+' · '+(state.draft[z.id]?'已放置':'待放置'));
   targets.push({id:'station-'+z.id,x:cx-tw/2,y,w:tw,h:48});
  }
  const top=h-89;
  poly(g,[[9,top+3],[w-9,top+3],[w-3,h-6],[3,h-6]],{fill:'#171f34',stroke:'#ad82a2'});
  text(g,'踏板写入 / '+zones.find(s=>s.id===state.station).title,w/2,top+17,'#f3c8d7',11);
  const list=state.choices[state.station],u2=(w-20)/list.length;
  for(const [index,option] of list.entries()){
   const cx=10+(index+.5)*u2,tw=Math.min(145,u2-7),y=top+29,active=state.draft[state.station]===option.id;
   board(g,cx-tw/2,y,tw,46,active,active?accent:'#b796be',shortLabel(state.station,option));
   targets.push({id:'choice-'+state.station+'-'+option.id,x:cx-tw/2,y,w:tw,h:46});
  }
  picks=prepareSceneHitRegions(targets,{width:w,height:h,origin:'top-left'});width=w;height=h;
  if(!picks){canvas.hidden=true;mode(false);return;}
  canvas.dataset.targets=JSON.stringify(targets);mode(true);
 }
 function queue(){if(!pending)pending=requestAnimationFrame(()=>{pending=0;paint();});}
 if(typeof ResizeObserver==='function')new ResizeObserver(queue).observe(frame);else addEventListener('resize',queue);
 forced.addEventListener('change',queue);
 canvas.addEventListener('click',event=>{
  if(!event.isTrusted||!picks||canvas.hidden||forced.matches||canvas.clientWidth!==width||canvas.clientHeight!==height)return;
  const rect=canvas.getBoundingClientRect();
  if(Math.abs(rect.width-width)>.55||Math.abs(rect.height-height)>.55)return;
  const id=picks.pick(event.clientX-rect.left,event.clientY-rect.top);
  if(id)choose(id);
 });
 return {render(next){state=next;paint();}};
}
