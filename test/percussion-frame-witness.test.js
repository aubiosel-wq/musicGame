import test from 'node:test';
import a from 'node:assert/strict';
import api from '../qa/percussion-frame-witness.cjs';
const {installPercussionWitness,expectedPercussionHead}=api;

test('the original cumulative red distinguishes the driving sample from the later paint read',()=>{
 const mid={x:124.1214489843851,y:167.97541215766708,ms:2825.7142857142862,w:276,h:442};
 const paintMs=2860.5442176870747;
 const error=m=>Math.hypot(...expectedPercussionHead({...mid,ms:m}).map((v,i)=>v-[mid.x,mid.y][i]));
 a.ok(error(mid.ms)<1e-10);
 a.ok(Math.abs(error(paintMs)-5.407390759942614)<1e-10);
 a.ok(error(paintMs)>4);
});

test('witness requires one fresh native clock read, in its actual frame and on its own draw',()=>{
 let queued=null,t=2.5;
 class AudioBase { get currentTime(){return t;} }
 class AudioContext extends AudioBase {createBufferSource(){return {buffer:{duration:1},start(){}};}}
 class Draw {constructor(id){this.canvas={id,width:552,height:884};} ellipse(){} setTransform(){} fillText(){}}
 const world={AudioContext,CanvasRenderingContext2D:Draw,requestAnimationFrame(cb){queued=cb;return 17;}};
 installPercussionWitness(world);
 const own=new world.AudioContext(),foreign=new world.AudioContext(),track=own.createBufferSource();
 track.start(2);
 const c=new world.CanvasRenderingContext2D('pcw-canvas'),other=new world.CanvasRenderingContext2D('other');
 const set=(context=c)=>context.setTransform(2,0,0,2,0,0);
 const dot=(context=c)=>context.ellipse(124,168,4.5,4.6,0,0,Math.PI*2);
 const turn=fn=>{a.equal(world.requestAnimationFrame(fn),17);queued(12);};
 void own.currentTime;set();dot();
 turn(()=>{void foreign.currentTime;set();dot();});
 turn(()=>{void own.currentTime;void own.currentTime;set();dot();});
 turn(()=>{void own.currentTime;set(other);dot(other);});
 turn(()=>{void own.currentTime;set();set();dot();});
 a.deepEqual(world.pcwProof.heads,[]);
 turn(()=>{t=2.825714285714286;void own.currentTime;set();t=2.860544217687075;dot();dot();});
 turn(()=>{set();dot();});
 a.equal(world.pcwProof.heads.length,1);
 const [head]=world.pcwProof.heads;
 a.deepEqual([head.x,head.y,head.w,head.h,head.frame],[124,168,276,442,5]);
 a.ok(Math.abs(head.ms-2825.714285714286)<1e-10);
 a.ok(Math.abs(head.paintMs-2860.5442176870747)<1e-10);
 turn(()=>{void own.currentTime;set();foreign.createBufferSource().start(2);dot();});
 a.equal(world.pcwProof.heads.length,1);
});
