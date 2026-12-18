import {STRINGS,noteName,sounding} from './string-bamboo-exchange-model.js';
const P=(...q)=>q,clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const projector=(w,h,view)=>{
 const f=Math.min(w*(view==='tube'?1.36:1.18),h*2.14),a=.54,c=Math.cos(a),s=Math.sin(a);
 return ([x,y,z])=>{const Y=y-8.6,Z=z+17.1,D=Z*c-Y*s;return [w*.5+x*f/D,h*.82-(Y*c+Z*s)*f/D];};
};
const py=view=>view==='rail'?1.33:1.22;
const station=(view,i)=>view==='koto'?[(i-6)*1.37,py(view),3.3]:view==='tube'?
 i===4?[6.6,1.33,4.7]:[(i-1.58)*2.32,1.34,5.6]:[(i-4.48)*1.82,.56,2.0];
export function exchangePoint(w,h,view,i){return projector(w,h,view)(station(view,i));}
function face(ctx,p,poly,fill,stroke=null,d=.86){
 ctx.beginPath();poly.forEach((pt,i)=>{const [x,y]=p(pt);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=d;ctx.stroke();}
}
function block(ctx,p,x,y,z,w,h,d,front,side,top,wire='#858291'){
 face(ctx,p,[P(x,y,z),P(x+w,y,z),P(x+w,y+h,z),P(x,y+h,z)],front,wire);
 face(ctx,p,[P(x+w,y,z),P(x+w,y,z+d),P(x+w,y+h,z+d),P(x+w,y+h,z)],side,wire);
 face(ctx,p,[P(x,y+h,z),P(x+w,y+h,z),P(x+w,y+h,z+d),P(x,y+h,z+d)],top,wire);
}
function room(c,p,w,h,view,isTransfer){
 const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#192a37');bg.addColorStop(.62,isTransfer?'#45394c':'#526151');bg.addColorStop(1,'#182b38');
 c.fillStyle=bg;c.fillRect(0,0,w,h);
 const fog=c.createRadialGradient(w*.5,h*.20,3,w*.5,h*.20,w*.61);fog.addColorStop(0,isTransfer?'#de9fb14c':'#f9ba8356');fog.addColorStop(1,'#487c8e00');c.fillStyle=fog;c.fillRect(0,0,w,h);
 face(c,p,[P(-13,0,-3),P(13,0,-3),P(14,0,24),P(-14,0,24)],'#3b4d50','#ad9283');
 for(let x=-13;x<=13;x+=1.31)face(c,p,[P(x,.015,-3),P(x,.015,24)],null,'#687273',.65);
 for(let z=-3;z<=24;z+=1.92)face(c,p,[P(-13,.023,z),P(13,.023,z)],null,'#637778',.75);
 for(const x of [-10.7,9.8]){
  block(c,p,x,0,12,.6,5.2,.65,'#584750','#393b4c','#947867');
  face(c,p,[P(x+.28,3.87,11.97),P(x+.28,4.77,11.97)],null,'#ffce88',2.2);
 }
}
function label(c,p,point,text,fill,font){
 const [x,y]=p(point);c.textAlign='center';c.textBaseline='middle';c.font='730 '+font+'px system-ui';c.fillStyle=fill;c.fillText(text,x,y);
}
function koto(c,p,state,w){
 block(c,p,-9.24,.24,3,18.48,.80,10.8,'#705146','#533e43','#7c6150','#b28a72');
 block(c,p,-9.17,1.06,3,18.34,.15,.56,'#9b6e55','#6e4b41','#d2a477');
 block(c,p,-9.17,1.06,13.24,18.34,.15,.38,'#95634e','#6d4d4d','#bb9773');
 for(const [i,letter] of STRINGS.entries()){
  const [x,y,z]=station('koto',i),pitch=state.brief.tuning[i],moved=state.isWitness===i||state.currentString===i,bridge=9.13-(pitch-62)*.14;
  face(c,p,[P(x,1.23,3.15),P(x,1.23,13.42)],null,moved?'#fff0b0':'#ddd0ae',moved?2.1:1);
  face(c,p,[P(x-.22,1.08,bridge-.35),P(x+.22,1.08,bridge+.38),P(x,1.82,bridge)],moved?'#f9d498':'#dcc3a4','#938275',.86);
  label(c,p,P(x,y+.11,z+.07),letter,moved?'#fff1ad':'#ffe6b7',clamp(w*.027,9,16));
 }
}
function tube(c,p,state,w){
 block(c,p,-7.35,.22,4.3,14.70,.52,3.9,'#524748','#403c4d','#606253');
 block(c,p,-6.7,.83,5.01,10.1,.51,1.26,'#8e6346','#614d42','#c8a16e','#ae8e68');
 block(c,p,5.65,.83,4.16,2.10,.52,1.1,'#7a5d49','#51463f','#bd9568','#a78469');
 for(let i=0;i<5;i++){
  const [x,y,z]=station('tube',i),open=Boolean(state.mask&(1<<i));
  const ring=Array.from({length:14},(_,j)=>{const a=j*Math.PI/7;return P(x+.36*Math.cos(a),y+.014,z+.37*Math.sin(a));});
  face(c,p,ring,open?'#24313a':'#e6cba2',open?'#b1d5dc':'#eadab9',1.25);
  label(c,p,P(x,1.24,z-1.15),i===4?'背 5':String(i+1),'#f1dfb9',clamp(w*.030,10,17));
 }
}
function rail(c,p,state,w){
 for(const [lane,z,color] of [['koto',6.9,'#d1a271'],['tube',4.1,'#97bbc0']]){
  const x=-9.02,width=state.brief.length*1.82;
  block(c,p,x,.20,z-.54,width,.34,1.06,'#32464c','#2b3c49','#526467',color);
  for(let i=0;i<state.brief.length;i++){
   const [tx]=station('rail',i);
   face(c,p,[P(tx-.9,.55,z-.53),P(tx-.9,.55,z+.52)],null,'#b4ab98',.66);
  }
  for(const n of state.timeline[lane]){
   const [tx]=station('rail',n.at),pitch=sounding(state.brief,lane,n),type=n.kind;
   const y=type==='tone'&&pitch!==null?.7+clamp((pitch-55)*.026,0,.58):.69;
   const fill=type==='hold'?'#be9bb6':type==='rest'?'#798e91':pitch===null?'#c5888b':color;
   block(c,p,tx-.62,.56,z-.33,.87+(n.span-1)*1.75,y-.56,.67,fill,'#576374',fill,'#c7d2cb');
   if(w>=315)label(c,p,P(tx,y+.12,z-.19),type==='hold'?'缺':type==='rest'?'休':noteName(pitch),'#f8ebdc',clamp(w*.029,8,14));
  }
 }
 for(let i=0;i<state.brief.length;i++){
  const [x,y,z]=station('rail',i),on=state.selected===i,flash=state.active===i;
  block(c,p,x-.64,.19,z-.44,1.29,.36,.89,'#5b5554','#463f44',on?'#f2c993':flash?'#c6e0bf':'#88999a',on?'#f7ddad':'#a3b0af');
  label(c,p,P(x,y+.11,z),String(i+1),'#1d292b',clamp(w*.03,9,16));
 }
}
export function mountExchange(canvas,handle){
 let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* DOM fallback */}
 if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
 canvas.dataset.renderer='perspective';
 const win=canvas.ownerDocument.defaultView;let w=0,h=0,dpr=0,state,p,view;
 function draw(){
  if(!state)return;
  const r=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(r.width)),nh=Math.max(1,Math.round(r.height)),nd=Math.min(win.devicePixelRatio||1,2,1600/nw);
  if(w!==nw||h!==nh||dpr!==nd){
   w=nw;h=nh;dpr=nd;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);view=null;
  }
  if(view!==state.view){view=state.view;p=projector(w,h,view);}
  room(ctx,p,w,h,view,state.brief.id==='transfer');
  ({koto,tube,rail})[view](ctx,p,state,w);
 }
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.isPrimary===false||!state)return;
  const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*w/r.width,y=(e.clientY-r.top)*h/r.height;
  let i=-1,best=Math.min(40,Math.max(12,w*.042)),size=view==='koto'?13:view==='tube'?5:state.brief.length;
  for(let j=0;j<size;j++){const [u,v]=p(station(view,j)),d=Math.hypot(u-x,v-y);if(d<best){best=d;i=j;}}
  if(i<0)return;e.preventDefault();handle(view,i);
 });
 if(win.ResizeObserver)new win.ResizeObserver(draw).observe(canvas);else win.addEventListener('resize',draw);
 return {render(next){state=next;draw();}};
}
