import {prepareSceneHitRegions} from './scene-hit-regions.js';

const stations=[
 {id:'role',name:'舞台用途',no:'01',color:'#ffc797',x:-2.78,z:4.7},
 {id:'placement',name:'拨音落位',no:'02',color:'#b7dfdd',x:0,z:8.85},
 {id:'provenance',name:'档案书签',no:'03',color:'#f6b5b4',x:2.78,z:4.7},
];
const palette={paper:'#fbede4',gold:'#ffd298',narrator:'#e5a5b5',cue:'#9ad9d4',character:'#f6d0a0'};
function poly(g,ps,fill,stroke,width=1,closed=true){
 g.beginPath();g.moveTo(...ps[0]);for(const p of ps.slice(1))g.lineTo(...p);
 if(closed)g.closePath();
 if(fill){g.fillStyle=fill;g.fill();}
 if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
}
const line=(g,ps,color,w=1)=>poly(g,ps,null,color,w,false);
function ellipse(g,x,y,rx,ry,color){
 g.beginPath();g.ellipse(x,y,rx,ry,0,0,2*Math.PI);g.fillStyle=color;g.fill();
}
function label(g,s,x,y,c=palette.paper,size=12,max){
 g.fillStyle=c;g.font='650 '+size+'px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
 if(max)g.fillText(s,x,y,max);else g.fillText(s,x,y);
}
function block(g,p,x,y,z,w,d,h,color,wall,stroke){
 const a=p(x-w/2,y+h,z-d/2),b=p(x+w/2,y+h,z-d/2);
 const c=p(x+w/2,y+h,z+d/2),e=p(x-w/2,y+h,z+d/2);
 const q=p(x-w/2,y,z-d/2),r=p(x+w/2,y,z-d/2),s=p(x+w/2,y,z+d/2);
 poly(g,[a,b,r,q],wall,stroke);poly(g,[b,c,s,r],'#352834',stroke);
 poly(g,[a,b,c,e],color,stroke);
}

function backdrop(g,w,h,p){
 const wash=g.createLinearGradient(0,0,0,h);
 wash.addColorStop(0,'#241826');wash.addColorStop(.56,'#70404b');wash.addColorStop(1,'#30202c');
 g.fillStyle=wash;g.fillRect(0,0,w,h);
 for(const [x,a] of [[.30,.32],[.70,.21]]){
  const r=g.createRadialGradient(w*x,h*.35,2,w*x,h*.37,w*.54);
  r.addColorStop(0,'rgba(255,196,121,'+a+')');
  r.addColorStop(1,'rgba(255,196,121,0)');g.fillStyle=r;g.fillRect(0,0,w,h);
 }
 // An original abstract stage, not a reproduction of a historical theatre.
 const floor=[p(-3.6,-.04,11),p(3.6,-.04,11),p(3.74,-.04,0),p(-3.74,-.04,0)];
 poly(g,floor,'#614049','#bd877c',1.1);
 for(const z of [0,1,1.9,3,4.3,5.8,7.4,9.25,11])
  line(g,[p(-3.63,-.039,z),p(3.63,-.039,z)],'#754b53');
 for(const x of [-3,-2,-1,0,1,2,3])line(g,[p(x,-.037,10.9),p(x,-.037,0)],'#704753');
 const screen=[p(-3.45,0,10.55),p(3.45,0,10.55),p(3.45,2.32,10.55),p(-3.45,2.32,10.55)];
 poly(g,screen,'#664852','#b68f7d',1.15);
 for(let i=0;i<12;i++){
  const x=-3.33+i*.605;
  line(g,[p(x,.09,10.55),p(x,2.23,10.55)],i%3===0?'#a37273':'#855e66',i%3===0?1.25:.75);
 }
 for(const y of [.32,.72,1.12,1.52,1.92])line(g,[p(-3.38,y,10.55),p(3.38,y,10.55)],'#956c72',.8);
 for(const z of [8.9,5.9,3.75]){
  line(g,[p(-3.44,0,z),p(-3.44,2.02,z),p(3.44,2.02,z),p(3.44,0,z)],'#b38482',1.55);
 }
 for(const x of [-2.85,2.85]){
  const [cx,cy]=p(x,1.24,7.7);ellipse(g,cx,cy,3.6,5.6,'#c88971');ellipse(g,cx,cy,2,3.6,'#ffe1a0');
 }
 label(g,'OVERTONE   /   NARRATIVE CUE DESK',w/2,17,palette.gold,10,w-12);
}
function drawFloor(g,p,w,h,{item,draft,station}){
 const {durationFrames:total,narratorWindows,cueWindows,characterFrame,previousStaleEndFrame}=item;
 const lens=z=>4.65/(4.65+z),railX=(f,z)=>(f/total-.5)*3.78/lens(z);
 const at=(f,y,z)=>p(railX(f,z),y,z);
 function strip(z,low,high,height,fill,edge){
  return poly(g,[at(low,height,z+.23),at(high,height,z+.23),at(high,height,z-.23),at(low,height,z-.23)],fill,edge);
 }
 const storyRail=4.3,cueRail=2.65;
 for(const z of [storyRail,cueRail]){
  strip(z,0,total,.035,'#3a2935','#bc8f93');
  for(let i=1;i<8;i++){
   const f=total*i/8;
   line(g,[at(f,.05,z-.205),at(f,.05,z+.205)],'#826374');
  }
 }
 for(const rect of narratorWindows){
  strip(storyRail,rect.startFrame,rect.endFrame,.125,'#c2869c','#f8bbc7');
  for(let i=1;i<7;i++){
   const f=rect.startFrame+i/7*(rect.endFrame-rect.startFrame);
   const [x,y]=at(f,.17,storyRail),d=1.8+(i%3)*1.1;
   line(g,[[x,y-d],[x,y+d]],'#ffdde0',.9);
  }
 }
 if(Number.isInteger(characterFrame)){
  const a=at(characterFrame,.08,storyRail),b=at(characterFrame,.47,storyRail);
  line(g,[a,b],palette.character,1.5);
  poly(g,[[b[0],b[1]-2],[b[0]+6,b[1]+3],[b[0],b[1]+6]],palette.character);
 }
 if(Number.isInteger(previousStaleEndFrame)){
  const a=at(previousStaleEndFrame,.17,storyRail-.18),b=at(previousStaleEndFrame,.17,cueRail+.18);
  g.setLineDash([2,3]);line(g,[a,b],'#dfb392',1.2);g.setLineDash([]);
 }
 for(const cue of cueWindows){
  const selected=draft.placement===cue.id;
  strip(cueRail,cue.startFrame,cue.endFrame,.12,selected?'#83bcc1':'#473445',selected?'#e0ffff':'#ab8a9e');
  const [x,y]=at((cue.startFrame+cue.endFrame)/2,.14,cueRail);
  label(g,cue.id.toUpperCase(),x,y,selected?'#1e343e':'#f6d3df',9,15);
  if(selected){
   const q=at(cue.startFrame,.17,cueRail-.25);
   poly(g,[[q[0]-3.3,q[1]+3],[q[0],q[1]-2],[q[0]+3.3,q[1]+3]],palette.cue);
  }
 }
 const left=at(0,.08,cueRail-.43),right=at(total,.08,cueRail-.43);
 label(g,'开始',left[0]+7,left[1],palette.paper,9,32);
 label(g,'结束',right[0]-7,right[1],palette.paper,9,32);
 // The role and archive controls place markers here; neither alters sound.
 for(const s of [stations[1],stations[0],stations[2]]){
  const {x,z,id,color}=s,on=station===id,done=Boolean(draft[id]);
  block(g,p,x,.04,z,.59,.53,.18,on?'#986775':'#664857','#4d3548',color);
  if(id==='role'){
   const a=p(x-.16,.22,z),b=p(x+.17,.22,z),c=p(x+.17,.47,z),d=p(x-.16,.47,z);
   poly(g,[a,b,c,d],done?'#c68e72':'#6b505d',color,1);
   line(g,[p(x-.095,.35,z-.013),p(x+.10,.35,z-.013)],color);
  }else if(id==='placement'){
   const a=p(x-.17,.24,z),b=p(x,.51,z),c=p(x+.18,.24,z);
   line(g,[a,b,c],color,1.4);
  }else{
   for(let i=0;i<3;i++)block(g,p,x+(i-1)*.125,.19+i*.07,z,.12,.37,.048,done?'#d6998f':'#936877','#76505f',color);
  }
 }
 // Keep the central legend out of both projected beat rails and the station buttons.
 const labelY=h-117;
 ellipse(g,w*.33-21,labelY,2.8,2.2,palette.narrator);
 label(g,'太夫标记',w*.33+3,labelY,palette.narrator,9);
 ellipse(g,w*.68-23,labelY,2.8,2.2,palette.cue);
 label(g,'拨音位置',w*.68+1,labelY,palette.cue,9);
}
function board(g,x,y,w,h,on,color,s,sub){
 const ps=[[x+4,y],[x+w-4,y],[x+w,y+5],[x+w,y+h-5],[x+w-4,y+h],[x+4,y+h],[x,y+h-5],[x,y+5]];
 poly(g,ps,on?'#644c55':'#382b38',color,on?2:1);
 if(on)line(g,[[x+8,y+h-5],[x+w-8,y+h-5]],color,1.55);
 label(g,s,x+w/2,y+(sub?17:h/2),on?'#fff4ce':palette.paper,w<83?11:13,w-7);
 if(sub)label(g,sub,x+w/2,y+34,color,9,w-8);
}

function compact(axis,option){
 const labelById={
  'before-narration':'叙述前引声','carry-story':'承接剧情','before-character':'人物登场前',
  a:'位置 A',b:'位置 B','documented-role':'文献明示用途','role-only':'用途可核对','recording-identified':'录音已定名'
 };
 return labelById[option.id]||option.label;
}
export function createBunrakuScene(canvas,frame,{choose,onMode}){
 const forced=matchMedia('(forced-colors: active)');
 let painter=null,state,picks=null,frameW=0,frameH=0,pending=0,lastMode;
 try{painter=canvas.getContext('2d');}catch{/* Native route stays usable. */}
 function mode(ok){if(lastMode!==ok){lastMode=ok;onMode(ok);}}
 function paint(){
  if(!state)return;
  picks=null;canvas.dataset.targets='[]';
  canvas.hidden=!painter||forced.matches||frame.clientWidth<218;
  if(canvas.hidden){mode(false);return;}
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w<218||h<300){canvas.hidden=true;mode(false);return;}
  const dpr=Math.min(2.5,globalThis.devicePixelRatio||1),sw=Math.round(w*dpr),sh=Math.round(h*dpr);
  if(canvas.width!==sw)canvas.width=sw;if(canvas.height!==sh)canvas.height=sh;
  const g=painter;g.setTransform(sw/w,0,0,sh/h,0,0);
  const project=(x,y,z)=>{const s=4.65/(4.65+z);return [w/2+x*w*.194*s,h*.195+(h*.575-y*h*.252)*s];};
  backdrop(g,w,h,project);drawFloor(g,project,w,h,state);
  const targets=[],unit=w/3;
  for(const [i,s] of stations.entries()){
   const selected=state.station===s.id,color=selected?palette.gold:s.color;
   const cx=unit*(i+.5),y=43+(i===1?0:14),tw=Math.min(135,unit-8);
   line(g,[[cx,y+47],project(s.x,.45,s.z+.2)],color,selected?1.65:.8);
   board(g,cx-tw/2,y,tw,47,selected,color,s.name,s.no+' · '+(state.draft[s.id]?'已放置':'待放置'));
   targets.push({id:'station-'+s.id,x:cx-tw/2,y,w:tw,h:47});
  }
  const top=h-84;
  label(g,'后排：太夫标记    /    前排：拨音示意',w/2,top-13,palette.paper,10,w-16);
  poly(g,[[9,top],[w-9,top],[w-3,h-6],[3,h-6]],'#2b2131','#a68d9c');
  label(g,'踏板写入  /  '+stations.find(s=>s.id===state.station).name,w/2,top+15,'#f1e0bd',11,w-12);
  const options=state.item.choices[state.station],u=(w-20)/options.length;
  for(const [i,option] of options.entries()){
   const cx=10+(i+.5)*u,y=top+27,tw=Math.min(146,u-6),selected=state.draft[state.station]===option.id;
   board(g,cx-tw/2,y,tw,46,selected,selected?palette.gold:'#a68d9c',compact(state.station,option));
   targets.push({id:'choice-'+state.station+'-'+option.id,x:cx-tw/2,y,w:tw,h:46});
  }
  picks=prepareSceneHitRegions(targets,{width:w,height:h,origin:'top-left'});
  if(!picks){canvas.hidden=true;mode(false);return;}
  frameW=w;frameH=h;canvas.dataset.targets=JSON.stringify(targets);mode(true);
 }
 function queue(){if(!pending)pending=requestAnimationFrame(()=>{pending=0;paint();});}
 if(typeof ResizeObserver==='function')new ResizeObserver(queue).observe(frame);else addEventListener('resize',queue);
 forced.addEventListener('change',queue);
 canvas.addEventListener('click',event=>{
  if(!event.isTrusted||!picks||canvas.hidden||forced.matches||canvas.clientWidth!==frameW||canvas.clientHeight!==frameH)return;
  const rect=canvas.getBoundingClientRect();
  if(Math.abs(rect.width-frameW)>.55||Math.abs(rect.height-frameH)>.55)return;
  const id=picks.pick(event.clientX-rect.left,event.clientY-rect.top);
  if(id)choose(id);
 });
 return {render(next){state=next;paint();}};
}
