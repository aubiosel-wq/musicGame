import {prepareSceneHitRegions} from './scene-hit-regions.js';

const zones=[
 {id:'structure',code:'01',title:'和弦工位',x:-1.83,z:2.7,color:'#e7acc4'},
 {id:'seat',code:'02',title:'低音升降台',x:0,z:1.75,color:'#b0dcdf'},
 {id:'path',code:'03',title:'上声部岔道',x:1.83,z:2.7,color:'#ffd299'},
];
const choices={structure:{'flat-major':'降二级大','diatonic':'原二级减'},seat:{third:'三音在下',root:'根音在下'},
 path:{direct:'直接到属', 'six-four':'经过四六',held:'先留原音'}};
const quiet='#c9d2e8',light='#fff1e5',copper='#ffd099';
const mark=(g,x,y,r,fill)=>{
 g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=fill;g.fill();
};
function poly(g,points,{fill=null,stroke=null,width=1,closed=true}={}){
 g.beginPath();g.moveTo(...points[0]);for(const p of points.slice(1))g.lineTo(...p);
 if(closed)g.closePath();
 if(fill){g.fillStyle=fill;g.fill();}
 if(stroke){g.lineWidth=width;g.strokeStyle=stroke;g.stroke();}
}
const line=(g,p,stroke,width)=>poly(g,p,{stroke,width,closed:false});
function type(g,value,x,y,{color=light,size=12,weight=670,align='center'}={}){
 g.font=weight+' '+size+'px system-ui,sans-serif';g.fillStyle=color;g.textBaseline='middle';g.textAlign=align;g.fillText(value,x,y);
}
function box(g,p,x,y,z,w,d,h,fill,wall,edge){
 const top=[p(x-w/2,y+h,z-d/2),p(x+w/2,y+h,z-d/2),p(x+w/2,y+h,z+d/2),p(x-w/2,y+h,z+d/2)];
 const bottom=[p(x-w/2,y,z-d/2),p(x+w/2,y,z-d/2),p(x+w/2,y,z+d/2),p(x-w/2,y,z+d/2)];
 poly(g,[top[0],top[1],bottom[1],bottom[0]],{fill:wall,stroke:edge});
 poly(g,[top[1],top[2],bottom[2],bottom[1]],{fill:wall,stroke:edge});
 poly(g,top,{fill,stroke:edge});
}
function backdrop(g,w,h,p){
 const sky=g.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#252444');sky.addColorStop(.49,'#583d56');sky.addColorStop(1,'#10263c');
 g.fillStyle=sky;g.fillRect(0,0,w,h);
 const lantern=g.createRadialGradient(w*.48,h*.23,4,w*.49,h*.25,w*.55);
 lantern.addColorStop(0,'#f2a39394');lantern.addColorStop(.33,'#b4708c72');lantern.addColorStop(1,'#49395800');
 g.fillStyle=lantern;g.fillRect(0,0,w,h);
 for(let i=0;i<31;i++){const x=(i*97+31)%w,y=10+(i*31)%Math.floor(h*.28);mark(g,x,y,i%5===0?1.3:.55,i%5===0?'#e9b5bc':'#b398bc');}
 for(const z of [10,7.7,5.6,3.4]){
  const sides=[[-3,-2.25], [2.25,3]];
  for(const [a,b] of sides)poly(g,[p(a,0,z+2),p(b,0,z+2),p(b,0,z),p(a,0,z)],{fill:'#303550',stroke:'#665776'});
  line(g,[p(-2.5,0,z),p(-2.5,1.48,z),p(-1.7,2.06,z),p(0,2.34,z),p(1.7,2.06,z),p(2.5,1.48,z),p(2.5,0,z)],'#8d687e',2);
  line(g,[p(-2.32,.1,z),p(-2.32,1.44,z),p(-1.57,1.91,z),p(0,2.16,z),p(1.57,1.91,z),p(2.32,1.44,z),p(2.32,.1,z)],'#d6a092');
  for(const x of [-2.36,2.36]){mark(g,...p(x,1.41,z),2.1,'#f3b28c');line(g,[p(x,.13,z),p(x,1.42,z)],'#b78380');}
 }
 poly(g,[p(-2.75,-.18,10),p(2.75,-.18,10),p(3.7,-.18,0),p(-3.7,-.18,0)],{fill:'#27334d',stroke:'#7f627d'});
 for(const z of [0,.35,.78,1.26,1.96,2.72,3.65,4.84,6.48,8.3,10])line(g,[p(-2.7,-.15,z),p(2.7,-.15,z)],'#675774');
 for(const x of [-2.4,-1.65,-.85,0,.85,1.65,2.4])line(g,[p(x,-.15,10),p(x,-.15,0)],'#5f5274');
 type(g,'N⁶   /   HARMONY BRIDGE',w/2,17,{color:'#ffcfab',size:10,weight:690});
}
function chosenModel(g,p,state){
 const paint=state.draft;
 const all=zones.map(z=>p(z.x,.10,z.z));line(g,all,'#6d5d87',4);
 for(const s of zones){
  const active=s.id===state.station,accent=active?copper:s.color;
  box(g,p,s.x,0,s.z,.89,.79,.17,active?'#96749c':'#726482','#483752',accent);
  if(s.id==='structure'){
   // A single chromatic step moves the root on its rail, not the other two
   // members. Show only the spelling that the player actually installed.
   const enabled=Boolean(paint.structure),flat=paint.structure==='flat-major';
   const noteNames=state.caseId==='guide'?[flat?'D♭':'D','F','A♭']:[flat?'B♭':'B','D','F'];
   for(const [i,dx] of [-.29,0,.29].entries()){
    const height=enabled?(i===0?(flat?.31:.41):.41+i*.055):.29;
    const tint=i===0?'#f1b88c':'#e3abc4';
    const x=s.x+dx,z=s.z;
    line(g,[p(x,.17,z),p(x,.61,z)],i===0?'#f0bd9e':'#b895ab',1.25);
    if(i===0)for(const at of [.31,.41])line(g,[p(x-.05,at,z),p(x+.05,at,z)],'#f0bd9e');
    box(g,p,x,height,z,.17,.19,.065,tint,'#7c536e','#f5c2cb');
    if(enabled)type(g,noteNames[i],...p(x,height+.15,z),{color:tint,size:9});
   }
  }else if(s.id==='seat'){
   // Physical elevator changes elevation from the root deck to the third deck.
   const level=paint.seat==='third'?.41:paint.seat==='root'?.22:.27;
   for(const x of [-.32,.32])line(g,[p(s.x+x,.16,s.z),p(s.x+x,.60,s.z)],'#b6dadd',1.4);
   box(g,p,s.x,level,s.z,.50,.32,.065,'#a2c7d3','#4f6383','#c8f0eb');
  }else{
   // All routes arrive at the same V pier; the track, not the arrival, changes.
   const branches={
    direct:[p(s.x-.40,.23,s.z-.17),p(s.x+.38,.32,s.z+.37)],
    'six-four':[p(s.x-.40,.23,s.z-.17),p(s.x-.06,.52,s.z+.07),p(s.x+.38,.32,s.z+.37)],
    held:[p(s.x-.40,.23,s.z-.17),p(s.x+.31,.21,s.z-.12),p(s.x+.38,.32,s.z+.37)],
   };
   for(const [id,path] of Object.entries(branches))line(g,path,id===paint.path?'#ffe2ad':'#966f83',id===paint.path?3:1);
   mark(g,...p(s.x+.38,.32,s.z+.37),2.5,'#ffcca3');
  }
 }
}
function platform(g,x,y,w,h,active,accent,title,sub){
 const shape=[[x+5,y],[x+w-5,y],[x+w,y+h-4],[x+w-3,y+h],[x+3,y+h],[x,y+h-4]];
 poly(g,shape,{fill:active?'#66475e':'#252d4a',stroke:accent,width:active?2:1});
 if(active)line(g,[[x+7,y+h-5],[x+w-7,y+h-5]],accent,1.5);
 type(g,title,x+w/2,y+(sub?18:h/2),{size:w<82?11:13,color:active?'#ffecd1':light});
 if(sub)type(g,sub,x+w/2,y+34,{size:9,color:accent});
}
export function createNeapolitanScene(canvas,frame,{choose,onMode}){
 const forced=matchMedia('(forced-colors: active)');
 let ctx=null,state=null,picks=null,width=0,height=0,pending=0,lastMode;
 try{ctx=canvas.getContext('2d');}catch{/* Keep the native scene controls. */}
 function mode(ok){if(lastMode!==ok){lastMode=ok;onMode(ok);}}
 function paint(){
  if(!state)return;
  picks=null;canvas.dataset.targets='[]';
  canvas.hidden=!ctx||forced.matches||frame.clientWidth<218;
  if(canvas.hidden){mode(false);return;}
  const w=canvas.clientWidth,h=canvas.clientHeight,pixel=Math.min(2.5,globalThis.devicePixelRatio||1);
  if(w<218||h<300){canvas.hidden=true;mode(false);return;}
  const sw=Math.round(w*pixel),sh=Math.round(h*pixel);
  if(canvas.width!==sw)canvas.width=sw;if(canvas.height!==sh)canvas.height=sh;
  const g=ctx;g.setTransform(sw/w,0,0,sh/h,0,0);
  const p=(x,y,z)=>{const s=4/(4+z);return [w/2+x*w*.24*s,h*.196+(h*.515-y*h*.249)*s];};
  backdrop(g,w,h,p);chosenModel(g,p,state);
  const targets=[],u=w/3;
  for(const [i,z] of zones.entries()){
   const active=state.station===z.id,cx=u*(i+.5),y=h*.19+(i===1?0:19),tw=Math.min(124,u-11);
   const [x0,y0]=p(z.x,.29,z.z);
   line(g,[[cx,y+47],[x0,y0]],active?copper:z.color,active?1.65:.8);
   platform(g,cx-tw/2,y,tw,47,active,active?copper:z.color,z.title,z.code+' · '+(choices[z.id][state.draft[z.id]]||'未放置'));
   targets.push({id:'station-'+z.id,x:cx-tw/2,y,w:tw,h:47});
  }
  const stageTop=h-94;
  poly(g,[[9,stageTop+4],[w-9,stageTop+4],[w-3,h-10],[3,h-10]],{fill:'#161f36',stroke:'#ae7c8b'});
  const list=Object.entries(choices[state.station]),candidates=(w-20)/list.length;
  type(g,'踏板写入   /   '+zones.find(x=>x.id===state.station).title,w/2,stageTop+19,{size:11,color:'#f2bac8'});
  for(const [i,[key,label]] of list.entries()){
   const cx=10+candidates*(i+.5),tw=Math.min(147,candidates-7),y=stageTop+31,active=state.draft[state.station]===key;
   platform(g,cx-tw/2,y,tw,46,active,active?copper:'#a495bc',label);
   targets.push({id:'choice-'+state.station+'-'+key,x:cx-tw/2,y,w:tw,h:46});
  }
  picks=prepareSceneHitRegions(targets,{width:w,height:h,origin:'top-left'});width=w;height=h;
  if(!picks){canvas.hidden=true;mode(false);return;}
  canvas.dataset.targets=JSON.stringify(targets);mode(true);
 }
 function queue(){if(!pending)pending=requestAnimationFrame(()=>{pending=0;paint();});}
 if(typeof ResizeObserver==='function')new ResizeObserver(queue).observe(frame);else addEventListener('resize',queue);
 forced.addEventListener('change',queue);
 canvas.addEventListener('click',event=>{
  if(!picks||canvas.hidden||forced.matches||canvas.clientWidth!==width||canvas.clientHeight!==height)return;
  const rect=canvas.getBoundingClientRect();
  if(Math.abs(rect.width-width)>.55||Math.abs(rect.height-height)>.55)return;
  const id=picks.pick(event.clientX-rect.left,event.clientY-rect.top);
  if(id)choose(id);
 });
 return {render(next){state=next;paint();}};
}
