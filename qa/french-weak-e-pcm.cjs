'use strict';
const a = require('node:assert/strict'), pw = require('playwright'), {spawn} = require('node:child_process');
const {resolve} = require('node:path');
const root = resolve(__dirname, '..'), engine = process.env.QA_BROWSER || 'chromium';
const port = Number(process.env.QA_PORT || 44996), base = 'http://127.0.0.1:' + port;
const originMs = 100, frames = 126720, chunk = 8192;
const all = ['guide-marks', 'good-marks', 'wrong-marks', 'transfer-carrier', 'transfer-piano'];
const offset = at => (originMs + at) * 48;
const stats = (raw, t0, t1) => {
  const start = offset(t0), end = offset(t1);
  let energy = 0, max = 0;
  for(let i = start; i < end; i++){
    const v = raw.readFloatLE(i * 4);
    energy += v * v; max = Math.max(max, Math.abs(v));
  }
  return { rms: Math.sqrt(energy / (end - start)), max };
};
function power(raw, start, end, hz) {
 let real = 0, imag = 0;
 for (let i = offset(start); i < offset(end); i++) {
  const v = raw.readFloatLE(i * 4), theta = 2 * Math.PI * hz * i / 48000;
  real += Math.cos(theta) * v; imag += Math.sin(theta) * v;
 }
 return real * real + imag * imag;
}
(async () => {
 const srv = spawn(process.execPath, ['server.mjs','--port',String(port)], {cwd:root,stdio:'ignore'});
 let browser;
 try {
  for(let i = 0;;i++){
   if ((await fetch(base).catch(() => null))?.ok) break;
   if (i >= 100) throw Error('Local server not ready');
   await new Promise(r => setTimeout(r,45));
  }
  browser = await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p = await browser.newPage(), raw = new Map(), cursor = new Map();
  await p.route('**/*', r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
  await p.goto(base + '/portable-save.html');
  await p.exposeBinding('copyWeakE',({page,frame}, key, at, encoded) => {
   a.ok(page===p && frame===p.mainFrame() && all.includes(key));
   a.equal(at, cursor.get(key) || 0);
   a.ok(at >= 0 && at < frames && at % chunk === 0);
   const n = Math.min(chunk, frames-at), b = Buffer.from(encoded,'base64');
   a.equal(b.length,4*n);
   for(let i=0;i<n;i++) a.ok(Number.isFinite(b.readFloatLE(4*i)));
   if(!raw.has(key)) raw.set(key,Buffer.alloc(frames*4));
   b.copy(raw.get(key),at*4);cursor.set(key,at+n);
  });
  const log = await p.evaluate(async ({ originMs, frames, chunk }) => {
   const {emptyDraft, update, auditionPlan} = await import('/src/french-weak-e-model.js');
   const {renderFrenchWeakE} = await import('/src/french-weak-e-audio.js');
   const Native = window.OfflineAudioContext || window.webkitOfflineAudioContext;
   if (!Native) throw Error('Native offline unavailable');
   const build = (id, aa) => {
    let d=emptyDraft(id);
    for (const [target, index] of [['brume',0],['ending',1]]) {
     d=update(id,d,{type:'verse',target,value:id==='guide' && index===0});
     d=update(id,d,{type:'anchor',target,value:aa[index]});
    }
    return d;
   };
   const trans=['none','n6'], bad=['n3','none'];
   const cases = [
    ['guide-marks','guide',['n3','n6'],'marks'],
    ['good-marks','transfer',trans,'marks'],['wrong-marks','transfer',bad,'marks'],
    ['transfer-carrier','transfer',trans,'voice'],['transfer-piano','transfer',trans,'piano'],
   ];
   const record = {};
   const at = t => Math.round(t*48000);
   for(const [key,id,choices,scope] of cases) {
    const c = new Native(1, frames, 48000), osc=[], envelopes=[];
    const harvest = param => {
     const commands=[];
     for (const name of ['setValueAtTime','linearRampToValueAtTime']) {
      const fn=param[name].bind(param);
      param[name]=(v,t)=>{commands.push([name==='setValueAtTime'?'set':'ramp',v,at(t)]);return fn(v,t);};
     }
     return commands;
    };
    const wrapper = {
     destination:c.destination,
     createOscillator(){
      const o=c.createOscillator(), f=harvest(o.frequency), begin=o.start.bind(o), end=o.stop.bind(o);
      const event={starts:[],stops:[],frequency:f};
      o.start=t=>{event.starts.push(at(t));return begin(t);};
      o.stop=t=>{event.stops.push(at(t));return end(t);};
      osc.push(event);
      return o;
     },
     createGain(){const gain=c.createGain();envelopes.push(harvest(gain.gain));return gain;},
    };
    const p=auditionPlan(id,build(id,choices),{scope});
    renderFrenchWeakE(wrapper,p,originMs/1000);
    const buffer=await c.startRendering();
    if (buffer.sampleRate!==48000 || buffer.length!==frames || buffer.numberOfChannels!==1) throw Error('Bad native buffer');
    for(let i=0;i<frames;i+=chunk){
     const f=new Float32Array(Math.min(chunk,frames-i)); f.fill(NaN);
     buffer.copyFromChannel(f,0,i);
     const bytes=new Uint8Array(f.buffer);let str='';
     for(let j=0;j<bytes.length;j+=4096) str+=String.fromCharCode(...bytes.subarray(j,j+4096));
     await window.copyWeakE(key,i,btoa(str));
    }
    record[key]={osc,envelopes};
   }
   return record;
  }, {originMs, frames, chunk});
  for(const key of all) a.equal(cursor.get(key), frames, key);
  const marks = (key, starts) => {
   a.deepEqual(log[key].osc.map(o=>[o.starts,o.stops,o.frequency]), starts.map(s=>[[offset(s)],[offset(s+24)],[['set',1050,offset(s)]]]));
   for(const time of starts) a.ok(stats(raw.get(key),time+6,time+18).rms>.02);
  };
  marks('guide-marks',[690,1610]);
  marks('good-marks',[1550]); marks('wrong-marks',[620]);
  a.equal(stats(raw.get('good-marks'),626,638).max,0);
  a.equal(stats(raw.get('wrong-marks'),1556,1568).max,0);
  a.equal(log['transfer-carrier'].osc.length,5);
  const carrier=log['transfer-carrier'].osc[1], env=log['transfer-carrier'].envelopes[2];
  a.deepEqual(carrier.starts,[offset(310)]);a.deepEqual(carrier.stops,[offset(930)]);
  a.equal(carrier.frequency[0][2],offset(310));a.ok(Math.abs(carrier.frequency[0][1]-466.1637615)<1e-5);
  a.deepEqual(carrier.frequency[1],['set',440,offset(620)]);
  a.deepEqual(env.map(x=>[x[0],x[2]]),[['set',offset(310)],['ramp',offset(317)],['set',offset(912)],['ramp',offset(930)]]);
  const v=raw.get('transfer-carrier');
  a.ok(power(v,350,590,466.1637615)>20*power(v,350,590,440));
  a.ok(power(v,650,890,440)>20*power(v,650,890,466.1637615));
  a.ok(stats(v,619,621).rms>.03);
  a.deepEqual(log['transfer-carrier'].osc[2].starts,[offset(930)]);
  a.deepEqual(log['transfer-piano'].osc.slice(-2).map(n=>[n.starts[0],n.stops[0]]),[[offset(1860),offset(2170)],[offset(1860),offset(2480)]]);
  a.ok(stats(raw.get('transfer-piano'),2310,2370).rms>.025);
  a.equal(stats(raw.get('transfer-piano'),2490,2510).max,0);
  console.log(JSON.stringify({engine,sampleRate:48000,rawCopied: all.length,guideMarkers:[690,1610],transferCorrectMarker:1550,transferFoilMarker:620,continuousCarrier:[310,620,930],pianoEnds:2480,hardware:false}));
 } finally { if(browser) await browser.close(); srv.kill(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
