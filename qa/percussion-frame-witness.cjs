'use strict';
// Runs serialized by Playwright in the page, or without a browser against a native-interface stand-in.
// Observe the exact getter read in the animation callback before its own canvas transform.
// Never feed diagnostic time into the geometry oracle.
function installPercussionWitness(target) {
 const page=target??window;
 const proof=page.pcwProof={starts:[],contexts:[],heads:[],lastFrameText:[]};
 const Native=page.AudioContext||page.webkitAudioContext;
 let nativeTime;
 for(let p=Native?.prototype;p&&!nativeTime;p=Object.getPrototypeOf(p)){
  nativeTime=Object.getOwnPropertyDescriptor(p,'currentTime')?.get;
 }
 if(typeof nativeTime!=='function')return;
 const canvasProto=page.CanvasRenderingContext2D.prototype;
 const ellipse=canvasProto.ellipse,fill=canvasProto.fillText,transform=canvasProto.setTransform;
 let frame=null,draw=null,run=null,seq=0;
 const raf=page.requestAnimationFrame;
 page.requestAnimationFrame=function(cb){
  return raf.call(this,function(t){
   const previous=frame;
   frame={seq:++seq,reads:0,sample:null,used:false};
   try{return cb.call(this,t);}finally{frame=previous;draw=null;}
  });
 };
 canvasProto.setTransform=function(...args){
  if(this.canvas.id==='pcw-canvas'){
   proof.lastFrameText=[];draw=null;
   if(frame?.reads===1&&!frame.used&&frame.sample.run===run
    &&Number.isFinite(args[0])&&args[0]>0&&Number.isFinite(args[3])&&args[3]>0){
    frame.used=true;
    draw={frame,sample:frame.sample,w:this.canvas.width/args[0],h:this.canvas.height/args[3]};
   }
  }
  return transform.apply(this,args);
 };
 canvasProto.fillText=function(s,...args){
  if(this.canvas.id==='pcw-canvas')proof.lastFrameText.push(s);
  return fill.call(this,s,...args);
 };
 canvasProto.ellipse=function(x,y,rx,ry,...angles){
  if(this.canvas.id==='pcw-canvas'&&rx===4.5&&ry===4.6&&draw
    &&draw.frame===frame&&frame.reads===1&&draw.sample.run===run){
   const witness=draw;draw=null;
   const ms=(witness.sample.clock-run.origin)*1000;
   const paintMs=(nativeTime.call(run.ctx)-run.origin)*1000;
   proof.heads.push({x,y,ms,paintMs,w:witness.w,h:witness.h,frame:frame.seq});
  }
  return ellipse.call(this,x,y,rx,ry,...angles);
 };
 class Wrapped extends Native {
  constructor(...args){super(...args);proof.contexts.push(this);}
  get currentTime(){
   const clock=nativeTime.call(this);
   if(frame&&run?.ctx===this){frame.reads++;frame.sample={run,clock};}
   return clock;
  }
  createBufferSource(){
   const buffer=super.createBufferSource(),start=buffer.start.bind(buffer);
   buffer.start=(...args)=>{
    start(...args);
    // Signed fixture: the first buffer of the selected score is 2s after its origin.
    if(!run||run.ctx!==this)run={ctx:this,origin:args[0]-2};
    proof.starts.push(['buffer',args[0],buffer.buffer.duration]);
   };
   return buffer;
  }
  createOscillator(){
   const oscillator=super.createOscillator(),start=oscillator.start.bind(oscillator);
   oscillator.start=(...args)=>{start(...args);proof.starts.push(['osc',args[0],oscillator.frequency.value]);};
   return oscillator;
  }
 }
 if(page.AudioContext)page.AudioContext=Wrapped;
 if(page.webkitAudioContext)page.webkitAudioContext=Wrapped;
}

  // Independently reconstructed from the fixed camera with west path z=1
  // while it crosses the signed x=-.25..-.75 interval.
function expectedPercussionHead({ms,w,h}) {
   const eye=[2.35,5.65,7.85], center=[0,.14,.49];
   const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
   const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
   const unit=v=>v.map(x=>x/Math.hypot(...v));
   const f=unit(sub(center,eye)),r=unit(cross(f,[0,1,0])),up=cross(r,f);
   const project=(x,y,z)=>{const v=sub([x,y,z],eye),d=dot(v,f);return [dot(v,r)/d,-dot(v,up)/d];};
   const bounds=[];
   for(const xx of [-2.75,2.75])for(const z of [-.75,1.75])for(const y of [0,1.52])bounds.push(project(xx,y,z));
   const xi=Math.min(...bounds.map(x=>x[0])),xa=Math.max(...bounds.map(x=>x[0]));
   const yi=Math.min(...bounds.map(x=>x[1])),ya=Math.max(...bounds.map(x=>x[1]));
   const k=Math.min((w-29)/(xa-xi),Math.max(100,h-204)/(ya-yi),930);
   const [rx,ry]=project(-(ms/250-11),.87,1);
   return [(w-k*(xi+xa))/2+k*rx,(h-97-k*(yi+ya))/2+k*ry];
  }

module.exports={installPercussionWitness,expectedPercussionHead};
