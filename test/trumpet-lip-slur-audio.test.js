import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrumpetLipSlurTransport, validTrumpetLipSlurPlan}
  from '../src/trumpet-lip-slur-audio.js';

const point = (atMs,hz,curve = 'set') => ({atMs,hz,curve});
const phrase = () => ({durationMs:1250,events:[
  {atMs:100,endMs:1100,points:[point(100,233.08),point(350,349.23),point(780,466.16)]},
]});
const split = () => ({durationMs:1250,events:[
  {atMs:100,endMs:350,points:[point(100,233.08)]},
  {atMs:350,endMs:780,points:[point(350,349.23)]},
  {atMs:780,endMs:1100,points:[point(780,466.16)]},
]});
const near = (got,want) => assert.ok(Math.abs(got-want)<1e-8,`${got} ≠ ${want}`);

function harness(t,{defer=false}={}) {
  const prior = Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
  const cs = [];
  let requestedResume;
  const param = values => ({value:0, setValueAtTime:(...args)=>values.push(['set',...args]),
    exponentialRampToValueAtTime:(...args)=>values.push(['ramp',...args])});
  const node = () => ({detached:0,connect(to){this.to=to;return to;},disconnect(){++this.detached;}});
  class Audio {
    constructor() {
      this.state=defer?'suspended':'running';this.currentTime=3;this.destination={};
      this.gains=[];this.voices=[];cs.push(this);
    }
    addEventListener(event,callback){assert.equal(event,'statechange');this.callback=callback;}
    resume(){return new Promise(resolve=>{requestedResume=()=>{this.state='running';resolve();};});}
    createGain(){
      const values=[], g={...node(),values,gain:param(values)};
      this.gains.push(g);return g;
    }
    createOscillator(){
      const pitch=[],starts=[],stops=[];
      const osc={...node(),pitch,frequency:param(pitch),starts,stops,
        start:(t)=>starts.push(t),stop:(t)=>stops.push(t)};
      this.voices.push(osc);return osc;
    }
  }
  Object.defineProperty(globalThis,'AudioContext',{value:Audio,writable:true,configurable:true});
  t.after(()=>{
    if(prior)Object.defineProperty(globalThis,'AudioContext',prior);
    else delete globalThis.AudioContext;
  });
  return {cs,resume:()=>requestedResume()};
}

test('trumpet transport rejects malformed, unordered, overlapping and endpoint-only plans', () => {
  assert.equal(validTrumpetLipSlurPlan(phrase()),true);
  assert.equal(validTrumpetLipSlurPlan(split()),true);
  const terminal=phrase();terminal.events[0].points.push(point(1100,466.16));
  assert.equal(validTrumpetLipSlurPlan(terminal),true);
  terminal.events[0].points.at(-1).curve='exponential';
  assert.equal(validTrumpetLipSlurPlan(terminal),false);
  const bad=[
    p=>{p.events[0].points[0].curve='exponential';},
    p=>{p.events[0].points[1].atMs=100;},
    p=>{p.events[0].points[2].atMs=1100;},
    p=>{p.events[0].points[2].hz=NaN;},
    p=>{p.events[0].points.push(null);},
    p=>{p.events[0].atMs=99;},
    p=>{p.events[0].endMs=1251;},
    p=>{p.events.push({atMs:1090,endMs:1250,points:[point(1090,200)]});},
  ];
  for(const change of bad){const p=phrase();change(p);assert.equal(validTrumpetLipSlurPlan(p),false);}
});

test('fixed-valve partial steps use one envelope; same pitches reattacked use three', async t => {
  const {cs}=harness(t);
  const audio=createTrumpetLipSlurTransport();
  const run=await audio.start(phrase());
  const c=cs[0], [osc]=c.voices;
  assert.equal(c.voices.length,1);
  assert.deepEqual(osc.pitch.map(x=>x.slice(0,2)),[['set',233.08],['set',349.23],['set',466.16]]);
  near(osc.pitch[1][2],3.450);
  near(osc.pitch[2][2],3.880);
  near(osc.starts[0],3.200);near(osc.stops[0],4.200);
  const env=c.gains[1];
  assert.equal(env.values.length,4);
  near(env.values[1][2],3.215);
  near(env.values[2][2],4.175);
  near(run.elapsedMs(),-100);
  c.currentTime=3.64;
  near(run.elapsedMs(),540);
  assert.equal(run.durationMs,1250);
  const other=await audio.start(split());
  assert.ok(other);
  assert.equal(run.elapsedMs(),null);
  assert.equal(c.voices.length,4);
  assert.equal(c.gains.length,6);
  assert.equal(osc.detached,1);
  for(const [i,e] of split().events.entries()){
    const voice=c.voices[i+1];
    near(voice.starts[0],3.74+e.atMs/1000);
    near(voice.stops[0],3.74+e.endMs/1000);
    assert.equal(voice.pitch.length,1);
    assert.equal(c.gains[i+3].values.length,4);
  }
});

test('ramp foil has one reused envelope but explicit exponential pitch knots', async t => {
  const {cs}=harness(t);
  const audio=createTrumpetLipSlurTransport();
  const p=phrase();
  p.events[0].points.splice(1,1,point(250,233.08),point(350,349.23,'exponential'));
  assert.ok(await audio.start(p));
  assert.deepEqual(cs[0].voices[0].pitch.map(x=>x[0]),['set','set','ramp','set']);
  near(cs[0].voices[0].pitch[1][2],3.35);
  near(cs[0].voices[0].pitch[2][2],3.45);
});

test('pending resume uses a snapshot, and a later stop prevents deferred playback', async t => {
  const h=harness(t,{defer:true});
  let interrupts=0;
  const audio=createTrumpetLipSlurTransport(()=>++interrupts), p=phrase();
  const pending=audio.start(p);
  p.events[0].points[1].hz=262;
  p.durationMs=100;
  h.resume();
  const run=await pending;
  assert.equal(run.durationMs,1250);
  const c=h.cs[0];
  assert.equal(c.voices[0].pitch[1][1],349.23);
  c.state='suspended';c.callback();
  assert.equal(run.elapsedMs(),null);
  assert.equal(interrupts,1);
  assert.equal(c.gains[0].detached,1);
  assert.equal(c.voices[0].stops.length,2);
  c.callback();assert.equal(interrupts,1);
  const next=audio.start(split());
  audio.stop();
  h.resume();
  assert.equal(await next,null);
  assert.equal(c.voices.length,1);
});

test('published trumpet attack, release and peak are audible-plan values, not UI metadata', async t => {
  const {cs}=harness(t);
  const p=phrase(), e=p.events[0];
  Object.assign(e,{wave:'triangle',gain:.135,attackMs:18,releaseMs:35});
  assert.ok(await createTrumpetLipSlurTransport().start(p));
  const a=cs[0].gains[1].values;
  near(a[1][1],.135);near(a[1][2],3.218);
  near(a[2][1],.135*19/24);near(a[2][2],4.165);
  e.wave='noise';assert.equal(validTrumpetLipSlurPlan(p),false);
  e.wave='triangle';e.gain=Infinity;assert.equal(validTrumpetLipSlurPlan(p),false);
  e.gain=.135;e.attackMs=31;assert.equal(validTrumpetLipSlurPlan(p),false);
});
