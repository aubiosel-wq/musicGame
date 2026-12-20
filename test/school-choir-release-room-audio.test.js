import test from 'node:test';
import assert from 'node:assert/strict';
import {createChoirReleaseTransport} from '../src/school-choir-release-room-audio.js';
import {startingDraft,update,auditionPlan} from '../src/school-choir-release-room-model.js';

function mock(){
 const items=[],buffers=[],contexts=[];
 class AC {
  constructor(){this.sampleRate=48000;this.state='running';this.currentTime=5;this.destination={};contexts.push(this);}
  addEventListener(type,fn){this.onstate=fn;}
  createGain(){const a={gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect:n=>n,disconnect(){a.off=true;}};(this.gains??=[]).push(a);return a;}
  createStereoPanner(){return {pan:{},connect:n=>n};}
  createBuffer(ch,len,sr){const data=new Float32Array(len),b={ch,len,sr,getChannelData:()=>data};buffers.push(b);return b;}
  native(marker){const a={marker,starts:[],stops:[],frequency:{},connect:n=>n,start:t=>a.starts.push(t),stop:t=>a.stops.push(t)};items.push(a);return a;}
  createOscillator(){return this.native(false);}
  createBufferSource(){return this.native(true);}
 }
 return {AC,items,buffers,contexts};
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,[a,b].join(' vs '));
test('actual schedule uses a separate 18ms marker and unchanged cue in transfer',async()=>{
 const h=mock(),t=createChoirReleaseTransport({audio:()=>h.AC});
 const draft=startingDraft('transfer'),bad=auditionPlan('transfer',draft,{version:'draft',scope:'b-next'});
 const signed=await t.start(bad);
 assert.equal(h.items.length,6);assert.equal(h.buffers.length,1);assert.equal(h.buffers[0].len,864);
 const mark=h.items.find(n=>n.marker),cue=h.items.at(-1);
 assert.equal(cue.type,'sine');near(mark.starts[0],7.35);near(cue.starts[0],7.35);near(mark.stops[0],7.368);
 const corrected=update('transfer',draft,{type:'section',section:'b',closureTick:47,releaseTick:48});
 await t.start(auditionPlan('transfer',corrected,{version:'draft',scope:'b-next'}));
 assert.equal(signed.elapsedMs(),null);assert.equal(h.items.length,12);assert.equal(h.buffers.length,1);
 const fixed=h.items[10];
 assert.equal(fixed.marker,true);near(fixed.starts[0],7.26);near(fixed.stops[0],7.278);near(h.items.at(-1).starts[0],cue.starts[0]);
});
test('transport denies cross-scope cue injection and honors running clock interruption',async()=>{
 const h=mock();let cut=0;const t=createChoirReleaseTransport({audio:()=>h.AC,interrupted:()=>cut++});
 const a=auditionPlan('guide',startingDraft('guide'),{version:'draft',scope:'a'});
 const all=auditionPlan('guide',startingDraft('guide'),{version:'draft',scope:'all'});
 assert.equal(await t.start({...a,events:[...a.events,all.events.find(e=>e.section==='cue')]}),null);
 assert.equal(h.contexts.length,0);
 const r=await t.start(a);assert.ok(r.elapsedMs()<0);
 h.contexts[0].state='suspended';h.contexts[0].onstate();
 assert.equal(r.elapsedMs(),null);assert.equal(cut,1);
 assert.equal(h.contexts[0].gains[0].off,true);
 assert.equal(h.items.some(n=>n.type==='sine'),false);
});
