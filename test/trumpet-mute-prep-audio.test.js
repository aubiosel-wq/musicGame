import test from 'node:test';
import assert from 'node:assert/strict';
import {renderTrumpetMutePrep,validateTrumpetMutePrepPlan,createTrumpetMutePrepTransport}
 from '../src/trumpet-mute-prep-audio.js';

const norm=x=>x.map(v=>v/Math.hypot(...x));
const clean=()=>({durationMs:3520,events:[
 {atMs:220,endMs:1100,hz:349.228231,gain:.105,wave:'periodic',pan:0,attackMs:24,releaseMs:50,harmonics:norm([5,6,5,-3,2])},
 {atMs:1980,endMs:2080,hz:220,gain:.072,wave:'sine',pan:-.42,attackMs:6,releaseMs:24,harmonics:null},
 {atMs:2420,endMs:2520,hz:220,gain:.072,wave:'sine',pan:.42,attackMs:6,releaseMs:24,harmonics:null},
 {atMs:2640,endMs:3300,hz:349.228231,gain:.105,wave:'periodic',pan:0,attackMs:24,releaseMs:50,harmonics:norm([10,3,2,1,-1])},
]});
const near=(got,want)=>assert.ok(Math.abs(got-want)<1e-8,`${got} not near ${want}`);
function install(t,{suspend=false}={}){
 const prior=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
 const cs=[];let resume;
 const param=trail=>({value:0,setValueAtTime:(v,k)=>trail.push(['set',v,k]),
  exponentialRampToValueAtTime:(v,k)=>trail.push(['ramp',v,k])});
 const node=()=>({detached:0,connect(n){this.out=n;return n;},disconnect(){this.detached++;}});
 class Context{
  currentTime=3; destination={}; state=suspend?'suspended':'running';
  spectrum=[]; voices=[]; gains=[]; pans=[];
  constructor(){cs.push(this);}
  resume(){return new Promise(resolve=>{resume=()=>{this.state='running';resolve();};});}
  addEventListener(name,callback){assert.equal(name,'statechange');this.statechange=callback;}
  createPeriodicWave(r,i,opts){const s={r:Array.from(r),i:Array.from(i),opts};this.spectrum.push(s);return s;}
  createGain(){const trail=[],n={...node(),gain:param(trail),trail};this.gains.push(n);return n;}
  createStereoPanner(){const trail=[],n={...node(),pan:param(trail),trail};this.pans.push(n);return n;}
  createOscillator(){
   const trail=[], clocks=[], src={...node(),frequency:param(trail),trail,clocks,
     start(t){clocks.push(['start',t]);},stop(t){clocks.push(['stop',t]);},setPeriodicWave(w){this.wave=w;}};
   this.voices.push(src);
   return src;
  }
 }
 Object.defineProperty(globalThis,'AudioContext',{configurable:true,value:Context});
 t.after(()=>{if(prior)Object.defineProperty(globalThis,'AudioContext',prior);else delete globalThis.AudioContext;});
 return {cs,Context,resume:()=>resume()};
}
test('mute schedule validates written support, actual palette, and original cue pan',()=>{
 assert.ok(validateTrumpetMutePrepPlan(clean()));
 for(const fail of [
  p=>{p.events[0].harmonics[3]=.7;},p=>{p.events[0].harmonics.pop();},
  p=>{p.events[0].harmonics[0]=NaN;},p=>{p.events[0].harmonics.length=7;},
  p=>{p.events[0].wave='sine';},p=>{p.events[1].pan=-2;},p=>{p.events[2].endMs=3610;},
  p=>{p.events[1].endMs=p.events[1].atMs+27;},p=>{delete p.events[3];},
 ]){
  const p=clean();fail(p);assert.equal(validateTrumpetMutePrepPlan(p),false);
 }
});
test('periodic audio retains signed normalized shape and does not move the scored entrance',t=>{
 const {Context}=install(t),c=new Context(),p=clean(),v=renderTrumpetMutePrep(c,p,3.1);
 assert.equal(c.voices.length,4);assert.equal(c.spectrum.length,2);assert.equal(c.pans.length,2);
 const [straight,cup]=c.spectrum;
 assert.deepEqual(straight.opts,{disableNormalization:true});
 assert.deepEqual(cup.r,[0,0,0,0,0,0]);
 assert.equal(straight.i[0],0);assert.ok(straight.i[4]<0);assert.ok(cup.i[5]<0);
 for(const [i,e] of p.events.entries()){
  const voice=c.voices[i];
  near(voice.clocks[0][1],3.1+e.atMs/1000);near(voice.clocks[1][1],3.1+e.endMs/1000);
  assert.equal(voice.trail[0][1],e.hz);assert.equal(voice.frequency.value,e.hz);
  const env=c.gains[i+1].trail;
  near(env[1][2],3.1+(e.atMs+e.attackMs)/1000);
  near(env[2][2],3.1+(e.endMs-e.releaseMs)/1000);
  assert.equal(env[1][1],e.gain);assert.equal(env[2][1],e.gain);
 }
 assert.equal(c.pans[0].trail[0][1],-.42);assert.equal(c.pans[1].trail[0][1],.42);
 v.cancel();
 assert.equal(c.gains[0].detached,1);assert.ok(c.voices.every(x=>x.clocks.length===3&&x.detached===1));
});
test('pending resume or copied draft cannot change a started transport receipt',async t=>{
 const {cs,resume}=install(t,{suspend:true});
 let interrupts=0;
 const audio=createTrumpetMutePrepTransport(()=>interrupts++),p=clean(),pending=audio.start(p);
 p.events[0].harmonics[3]=0;p.events[0].atMs=500;p.durationMs=10;
 resume();const play=await pending;
 assert.equal(play.durationMs,3520);assert.ok(cs[0].spectrum[0].i[4]<0);
 near(cs[0].voices[0].clocks[0][1],3.32);near(play.elapsedMs(),-100);
 cs[0].state='interrupted';cs[0].statechange();
 assert.equal(interrupts,1);assert.equal(play.elapsedMs(),null);
 cs[0].statechange();assert.equal(interrupts,1);
 const next=audio.start(clean());audio.stop();resume();
 assert.equal(await next,null);assert.equal(cs[0].voices.length,4);
});
