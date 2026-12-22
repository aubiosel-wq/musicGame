import {prepareSceneHitRegions} from './scene-hit-regions.js';

const stations=[
 {id:'middle',name:'二の糸 · 中弦',no:'02',color:'#eeb999'},
 {id:'upper',name:'三の糸 · 高弦',no:'03',color:'#f2d39a'},
 {id:'probe',name:'挑证据弦',no:'A/B',color:'#cbcedf'},
];
const short={middle:{home:'保留', 'up-half':'升半音','up-whole':'升全音'},
 upper:{home:'保留','down-half':'降半音','down-whole':'降全音'},probe:{one:'一の糸',two:'二の糸',three:'三の糸'}};
const displacement={home:0,'up-half':1,'up-whole':2,'down-half':-1,'down-whole':-2};
const silk=['#dfe9d7','#ffe3b0','#efc1be'];
const poly=(g,points,fill,stroke,width=1)=>{
 g.beginPath();g.moveTo(...points[0]);for(const p of points.slice(1))g.lineTo(...p);g.closePath();
 if(fill){g.fillStyle=fill;g.fill();}
 if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
};
const line=(g,points,col,width=1)=>{
 g.beginPath();g.moveTo(...points[0]);for(const p of points.slice(1))g.lineTo(...p);
 g.strokeStyle=col;g.lineWidth=width;g.stroke();
};
const dot=(g,[x,y],rad,col)=>{
 g.beginPath();g.arc(x,y,rad,0,2*Math.PI);g.fillStyle=col;g.fill();
};
function words(g,text,x,y,size,color,weight=680){
 g.font=weight+' '+size+'px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
 g.fillStyle=color;g.fillText(text,x,y);
}
function corners(x,y,w,h,r=4){
 return [[x+r,y],[x+w-r,y],[x+w,y+r],[x+w,y+h-r],[x+w-r,y+h],[x+r,y+h],[x,y+h-r],[x,y+r]];
}
function tile(g,x,y,w,h,label,caption,color,active){
 poly(g,corners(x,y,w,h),active?'#65444a':'#332a3b',active?'#f4cf9b':color,active?2:1);
 if(active)line(g,[[x+7,y+h-5],[x+w-7,y+h-5]],'#f1c58b',1.4);
 words(g,label,x+w/2,y+(caption?17:h/2),w<83?11:13,active?'#fff4df':'#fff0e7');
 if(caption)words(g,caption,x+w/2,y+34,w<80?8:9,color,720);
}
function hall(g,w,h){
 const floor=h*.47,sky=g.createLinearGradient(0,0,0,h);
 sky.addColorStop(0,'#261c2e');sky.addColorStop(.52,'#443044');sky.addColorStop(1,'#27212d');
 g.fillStyle=sky;g.fillRect(0,0,w,h);
 const halo=g.createRadialGradient(w*.67,h*.17,0,w*.67,h*.17,w*.71);
 halo.addColorStop(0,'#bf79626c');halo.addColorStop(.52,'#85605243');halo.addColorStop(1,'#221b2600');
 g.fillStyle=halo;g.fillRect(0,0,w,h);
 for(let i=0;i<=9;i++){
  const x=i*w/9;
  line(g,[[x,31],[x,floor]],i%3===0?'#9771678f':'#83576773',i%3===0?1.4:.7);
 }
 for(let i=1;i<=4;i++)line(g,[[0,34+i*(floor-34)/5],[w,34+i*(floor-34)/5]],'#6c4b5c',.7);
 poly(g,[[0,floor],[w,floor],[w,h],[0,h]],'#352a37');
 line(g,[[0,floor],[w,floor]],'#aa7c6a',1);
 for(let i=-6;i<17;i++)line(g,[[w*.57,floor],[i*w/9,h]],'#6e4b55',.65);
 for(const q of [.035,.09,.18,.32,.5,.74,1])line(g,[[0,floor+(h-floor)*q],[w,floor+(h-floor)*q]],'#755160',.68);
 words(g,'SHAMISEN  /  THREE OPEN STRINGS',w/2,17,10,'#f0bf9f',755);
}

function instrument(g,w,h,state){
 // Instrument blueprint on a tilted workbench. The thin neck runs from the
 // square membrane to the three pegs; only player-controlled offsets move.
 const unit=Math.min(w*.215,105),x=w*.34,y=h*.588,depth=unit*.19;
 const lx=Math.cos(-.47),ly=Math.sin(-.47),px=-ly,py=lx;
 const at=(a,b,z=0)=>[x+unit*(lx*a+px*b),y+unit*(ly*a+py*b)-z*depth];
 const bench=[at(-1.3,-.89,-.22),at(2.18,-.89,-.22),at(2.32,.83,-.6),at(-1.17,.91,-.6)];
 poly(g,bench,'#503543','#ad7560',1.3);
 poly(g,[bench[3],bench[2],[bench[2][0],bench[2][1]+11],[bench[3][0],bench[3][1]+11]],'#332430','#9c654f');
 const surround=[at(-.88,-.62),at(.31,-.58),at(.40,.47),at(-.8,.54)];
 const bottom=surround.map(([a,b])=>[a+2,b+depth*.78]);
 poly(g,[surround[3],surround[2],bottom[2],bottom[3]],'#653e32','#d29366',1);
 poly(g,[surround[0],surround[3],bottom[3],bottom[0]],'#774837','#d29366',1);
 const wood=g.createLinearGradient(...surround[0],...surround[2]);
 wood.addColorStop(0,'#a76343');wood.addColorStop(.53,'#e0a16f');wood.addColorStop(1,'#b97151');
 poly(g,surround,wood,'#f2b786',1.1);
 poly(g,[at(-.79,-.54,.03),at(.24,-.51,.03),at(.30,.40,.03),at(-.72,.46,.03)],'#e5caae','#f4d5b2',1);
 line(g,[at(-.73,-.46,.04),at(-.71,.38,.04)],'#ad8572',1.7);
 const neck=[at(.26,-.17,.12),at(2.38,-.13,.16),at(2.44,.15,.16),at(.32,.18,.12)];
 poly(g,[neck[3],neck[2],[neck[2][0]+1,neck[2][1]+depth*.35],[neck[3][0]+1,neck[3][1]+depth*.35]],'#633d33','#ab7254');
 poly(g,neck,'#5d3434','#bf8660',1);
 poly(g,[at(2.24,-.24,.16),at(2.77,-.26,.16),at(2.79,.25,.16),at(2.21,.22,.16)],'#78483a','#dc9a68',1);
 poly(g,[at(2.28,-.16,.17),at(2.69,-.19,.17),at(2.71,.17,.17),at(2.25,.14,.17)],'#35222e','#b17455',1);
 line(g,[at(-.51,-.36,.08),at(-.46,.31,.08)],'#744b3b',4);
 line(g,[at(2.22,-.14,.2),at(2.22,.14,.2)],'#efca94',2);
 const selected=['one','two','three'].indexOf(state.draft.probe);
 for(const k of [0,1,2]){
  const value=k===0?0:displacement[state.draft[k===1?'middle':'upper']]||0;
  const b=(k-1)*.088,head=2.32+k*.14;
  const a1=at(-.73,b*2.48,.11),a2=at(-.47,b*2,.12),a3=at(2.21,b,.20);
  const a4=at(head,b+value*.059,.19+value*.032);
  const grip=at(head,b+(k===1?.44:-.38)+value*.065,.20+value*.032);
  const chosen=selected===k,focus=state.station===(k===1?'middle':k===2?'upper':'fixed');
  line(g,[a1,a2,a3,a4],silk[k],chosen||focus?2:1.1);
  line(g,[a4,grip],chosen?'#ffe7a7':'#bc8b6b',2);
  if(chosen){dot(g,a2,5,'#3b2435');dot(g,a2,3.2,'#f5dcb0');}
  if(k===0){
   const [gx,gy]=grip;
   poly(g,[[gx-4,gy-3],[gx+4,gy-3],[gx+4,gy+3],[gx-4,gy+3]],'#d1b391','#2c2332',.8);
  }else{dot(g,grip,focus?5:4,chosen?'#ffe7a7':silk[k]);}
 }
 // Labels are placed outside the shaft, so the three physical states are not
 // confused with controls. The locked anchor is never a peg-adjustment target.
 words(g,'一の糸 · 固定',w*.23,h*.713,w<380?10:12,'#edcfb8',740);
}
export function createShamisenScene(canvas,frame,{choose,onMode}){
 const forced=matchMedia('(forced-colors: active)');
 let g=null,state=null,layout=null,gesture=null,pending=0,mode;
 try{g=canvas.getContext('2d');}catch{/* Native fallback remains usable. */}
 function show(ok){if(ok!==mode){mode=ok;onMode(ok);}}
 function paint(){
  if(!state)return;
  layout=null;canvas.dataset.targets='[]';
  canvas.hidden=!g||forced.matches||frame.clientWidth<218;
  if(canvas.hidden){show(false);return;}
  const w=canvas.clientWidth,h=canvas.clientHeight,pixel=Math.min(2.5,globalThis.devicePixelRatio||1);
  if(w<218||h<300){canvas.hidden=true;show(false);return;}
  const sw=Math.round(w*pixel),sh=Math.round(h*pixel);
  if(canvas.width!==sw)canvas.width=sw;
  if(canvas.height!==sh)canvas.height=sh;
  g.setTransform(sw/w,0,0,sh/h,0,0);
  hall(g,w,h);instrument(g,w,h,state);
  const targets=[],unit=w/3;
  for(const [i,s] of stations.entries()){
   const cx=unit*(i+.5),y=h*.142+(i===1?0:15),tw=Math.min(145,unit-9),x=cx-tw/2,active=state.station===s.id;
   tile(g,x,y,tw,48,s.name,s.no+' · '+(short[s.id][state.draft[s.id]]||'未布置'),s.color,active);
   targets.push({id:'station-'+s.id,x,y,w:tw,h:48});
  }
  const stageTop=h-88;
  poly(g,[[9,stageTop+3],[w-9,stageTop+3],[w-3,h-7],[3,h-7]],'#2c2433','#9a7479');
  const axis=state.station;
  words(g,'踏板写入   /   '+stations.find(s=>s.id===axis).name,w/2,stageTop+15,11,'#eab7a1');
  const opts=Object.entries(short[axis]),span=(w-20)/opts.length;
  for(const [i,[id,label]] of opts.entries()){
   const tw=Math.min(153,span-7),x=10+span*(i+.5)-tw/2,y=stageTop+25;
   tile(g,x,y,tw,46,label,null,'#b78b95',state.draft[axis]===id);
   targets.push({id:'choice-'+axis+'-'+id,x,y,w:tw,h:46});
  }
  const picks=prepareSceneHitRegions(targets,{width:w,height:h});
  if(!picks||picks.overlaps.length){canvas.hidden=true;show(false);return;}
  layout={w,h,picks};
  canvas.dataset.targets=JSON.stringify(targets);
  show(true);
 }
 function queue(){if(!pending)pending=requestAnimationFrame(()=>{pending=0;paint();});}
 if(typeof ResizeObserver==='function')new ResizeObserver(queue).observe(frame);
 function refresh(){if(pending)cancelAnimationFrame(pending);pending=0;paint();}
 addEventListener('resize',refresh);
 forced.addEventListener('change',refresh);
 function current(){
  if(!layout||canvas.hidden||forced.matches||canvas.clientWidth!==layout.w||canvas.clientHeight!==layout.h)return null;
  const r=canvas.getBoundingClientRect();
  if(Math.abs(r.width-layout.w)>.55||Math.abs(r.height-layout.h)>.55)return null;
  return r;
 }
 canvas.addEventListener('pointerdown',event=>{
  gesture=null;
  if(!event.isTrusted||event.button!==0)return;
  const rect=current();if(!rect)return;
  const id=layout.picks.pick(event.clientX-rect.left,event.clientY-rect.top);
  if(id)gesture={id,left:rect.left,top:rect.top,layout};
 });
 canvas.addEventListener('pointercancel',()=>{gesture=null;});
 canvas.addEventListener('click',event=>{
  const old=gesture;gesture=null;
  if(!event.isTrusted||!old)return;
  const rect=current();
  if(!rect||old.layout!==layout||Math.abs(old.left-rect.left)>.55||Math.abs(old.top-rect.top)>.55)return;
  const id=layout.picks.pick(event.clientX-rect.left,event.clientY-rect.top);
  if(id===old.id)choose(id);
 });
 return {render(next){state=next;paint();}};
}
