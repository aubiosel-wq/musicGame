import {prepareSceneHitRegions} from './scene-hit-regions.js';

const stations=[
 {id:'handoff',name:'交接踏板',no:'01',color:'#ffe2a1',x:-3.08,z:1.64},
 {id:'pattern',name:'学生击点',no:'02',color:'#a9e8d2',x:0,z:5.95},
 {id:'support',name:'示范退场',no:'03',color:'#f3b7a4',x:3.08,z:1.64},
];
const palette={paper:'#fff0d9',gold:'#ffdb9c',pulse:'#b4d9d8',demonstrator:'#f4ab8c',percussion:'#82dcbb'};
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
 poly(g,[a,b,r,q],wall,stroke);poly(g,[b,c,s,r],'#293c40',stroke);
 poly(g,[a,b,c,e],color,stroke);
}
function backdrop(g,w,h,p){
 const wall=g.createLinearGradient(0,0,0,h);
 wall.addColorStop(0,'#112730');wall.addColorStop(.44,'#456968');wall.addColorStop(1,'#173038');
 g.fillStyle=wall;g.fillRect(0,0,w,h);
 for(const [x,opacity] of [[w*.24,.33],[w*.72,.25]]){
  const light=g.createRadialGradient(x,h*.34,3,x,h*.34,w*.44);
  light.addColorStop(0,'rgba(249,214,145,'+opacity+')');light.addColorStop(1,'rgba(249,214,145,0)');
  g.fillStyle=light;g.fillRect(0,0,w,h);
 }
 for(const z of [10.5,7,4.7]){
  line(g,[p(-3.4,0,z),p(-3.4,1.78,z),p(-2.62,2.17,z),p(2.62,2.17,z),p(3.4,1.78,z),p(3.4,0,z)],'#8dafa0',1.5);
  line(g,[p(-3.22,.03,z),p(-3.22,1.7,z),p(-2.53,2.07,z),p(2.53,2.07,z),p(3.22,1.7,z),p(3.22,0,z)],'#466970');
  for(const x of [-3.22,3.22]){
   const [cx,cy]=p(x,1.7,z);ellipse(g,cx,cy,2.4,1.65,'#ffe0a7');
  }
 }
 poly(g,[p(-3.5,-.02,10.5),p(3.5,-.02,10.5),p(3.66,-.02,0),p(-3.66,-.02,0)],'#2c494b','#8ba99a');
 for(const z of [0,.55,1.14,1.9,2.65,3.6,4.8,6.05,7.7,9,10.5])
  line(g,[p(-3.36,-.015,z),p(3.36,-.015,z)],'#456662');
 for(const x of [-3,-2,-1,0,1,2,3])line(g,[p(x,-.013,10.3),p(x,-.013,0)],'#405b5c');
 label(g,'OVERTONE   /   CLASSROOM HANDOFF',w/2,17,palette.gold,10,w-12);
}
function drawFloor(g,p,w,state){
 const {item,reference,plan,draft}=state;
 const n=item.entrySlot,step=5.65/n,start=-2.825;
 const activeEvents=plan?.events||reference?.events||[];
 const hits=new Set(activeEvents.map(e=>e.track+':'+e.slot));
 const mark=(track,s)=>hits.has(track+':'+s);
 const offsets=[{z:3.25,startSlot:0,name:'动作准备',fill:'#66594a'},{z:1.94,startSlot:n,name:'学生接手',fill:'#395d59'}];
 const [p1,p2]=offsets;
 for(const lane of offsets){
  const {z,startSlot}=lane;
  block(g,p,0,.035,z,5.89,1.13,.06,lane.fill,'#263f42','#a4a48a');
  for(let i=0;i<n;i++){
   const s=i+startSlot,x=start+(i+.5)*step;
   const isBar=s%item.barEvery===0,isBeat=s%item.groupEvery===0;
   const bg=isBar?'#c2a175':isBeat?'#607d72':lane.fill;
   block(g,p,x,.09,z,Math.max(.14,step-.035),.87,.037,bg,'#314748',isBar?'#ebcba2':'#7f9480');
   const [fx,fy]=p(x,.17,z+.23);
   if(mark('pulse',s))ellipse(g,fx,fy,isBar?2.7:2.2,1.65,palette.pulse);
   if(mark('demonstrator',s)){
    const [tx,ty]=p(x,.2,z-.13);
    ellipse(g,tx-1.1,ty-1.8,1.8,2.9,palette.demonstrator);
    ellipse(g,tx+1.1,ty+1.8,1.6,2.3,palette.demonstrator);
   }
   if(mark('percussion',s)){
    const [tx,ty]=p(x,.24,z+.02);
    poly(g,[[tx-3.7,ty],[tx,ty-3],[tx+3.7,ty],[tx,ty+3]],palette.percussion,'#d8ffe0',.6);
   }
  }
 }
 const joint=plan?.percussionEntrySlot??(draft.handoff?item.entrySlot+({early:-1,'on-time':0,late:1}[draft.handoff]??0):null);
 // An early entry belongs to the last prep tile, not to a shifted display grid.
 if(joint!=null){
  const lane=joint<n?p1:p2,i=joint-lane.startSlot,x=start+(i+.5)*step,z=lane.z;
  const a=p(x,.17,z-.47),b=p(x,.79,z-.47);
  line(g,[a,b],palette.gold,2);
  poly(g,[b,[b[0]+18,b[1]+4],[b[0],b[1]+9]],palette.gold,'#332e27',.7);
 }
 const z=4.48;
 const [x0,y0]=p(-2.7,.26,z),[x1,y1]=p(0,.26,z),[x2,y2]=p(2.68,.26,z);
 ellipse(g,x0,y0,2.6,1.7,palette.pulse);label(g,'脚步',x0+16,y0,palette.pulse,9,26);
 ellipse(g,x1-15,y1,2.6,1.7,palette.demonstrator);label(g,'示范',x1+2,y1,palette.demonstrator,9,26);
 poly(g,[[x2-34,y2],[x2-31,y2-2.3],[x2-28,y2],[x2-31,y2+2.3]],palette.percussion);
 label(g,'木块',x2-14,y2,palette.percussion,9,26);
}
function props(g,p,state){
 for(const station of [stations[1],stations[0],stations[2]]){
  const {id,x,z,color}=station,active=id===state.station;
  block(g,p,x,.03,z+.2,.64,.53,.16,active?'#878363':'#486b64','#354948',color);
  if(id==='handoff'){
   const a=p(x-.16,.19,z+.2),b=p(x,.46,z+.2),c=p(x+.16,.19,z+.2);
   line(g,[a,b,c],color,2);
  }else if(id==='pattern'){
   for(const [i,y] of [.3,.41,.51].entries())
    block(g,p,x+(i-1)*.15,y,z+.4,.16,.26,.05,'#7fbe9f','#4f685b','#b9e8cb');
  }else{
   const a=p(x-.15,.2,z+.25),b=p(x-.15,.54,z+.25),c=p(x+.18,.54,z+.25);
   line(g,[a,b,c],color,2);
   const q=p(x+.18,.2,z+.25);line(g,[c,q],color,1.4);
  }
 }
}
function board(g,x,y,w,h,on,color,s,sub){
 const ps=[[x+4,y],[x+w-4,y],[x+w,y+5],[x+w,y+h-5],[x+w-4,y+h],[x+4,y+h],[x,y+h-5],[x,y+5]];
 poly(g,ps,on?'#566954':'#213b42',color,on?2:1);
 if(on)line(g,[[x+8,y+h-5],[x+w-8,y+h-5]],color,1.55);
 label(g,s,x+w/2,y+(sub?17:h/2),on?'#fff4ce':palette.paper,w<83?11:13,w-7);
 if(sub)label(g,sub,x+w/2,y+34,color,9,w-8);
}
function compact(axis,option){
 if(axis==='handoff')return (option.label.match(/第\s*\d+\s*格/u)?.[0]||option.label).replace(/\s/g,'')+'进入';
 if(axis==='pattern')return (option.label.match(/第\s*([\d、]+)\s*格/u)?.[1]||option.label).replaceAll('、','·');
 return {withdraw:'教师退场',double:'示范叠奏','entry-only':'首格多敲'}[option.id]||option.label;
}
export function createMovementScene(canvas,frame,{choose,onMode}){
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
  backdrop(g,w,h,project);drawFloor(g,project,w,state);props(g,project,state);
  const targets=[],unit=w/3;
  for(const [i,s] of stations.entries()){
   const selected=state.station===s.id,color=selected?palette.gold:s.color;
   const cx=unit*(i+.5),y=43+(i===1?0:14),tw=Math.min(135,unit-8);
   line(g,[[cx,y+47],project(s.x,.45,s.z+.2)],color,selected?1.65:.8);
   board(g,cx-tw/2,y,tw,47,selected,color,s.name,s.no+' · '+(state.draft[s.id]?'已放置':'待放置'));
   targets.push({id:'station-'+s.id,x:cx-tw/2,y,w:tw,h:47});
  }
  const top=h-84;
  label(g,'后排  动作准备    /    前排  学生接手',w/2,top-13,palette.paper,10,w-16);
  poly(g,[[9,top],[w-9,top],[w-3,h-6],[3,h-6]],'#152d36','#89ad99');
  label(g,'踏板写入  /  '+stations.find(s=>s.id===state.station).name,w/2,top+15,'#f1e0bd',11,w-12);
  const options=state.item.choices[state.station],u=(w-20)/options.length;
  for(const [i,option] of options.entries()){
   const cx=10+(i+.5)*u,y=top+27,tw=Math.min(146,u-6),selected=state.draft[state.station]===option.id;
   board(g,cx-tw/2,y,tw,46,selected,selected?palette.gold:'#a6bfb4',compact(state.station,option));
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
