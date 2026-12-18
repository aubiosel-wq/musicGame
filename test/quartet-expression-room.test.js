import test from 'node:test';
import assert from 'node:assert/strict';
import {PARTS,PIECES,blank,renderAudio,evaluate,musicXML,writtenMeasures,connected} from '../src/quartet-expression-room-model.js';

test('two distinct pieces accept multiple genuinely different contrasting arrangements',()=>{
 assert.notEqual(PIECES[0].meter,PIECES[1].meter);
 assert.notEqual(PIECES[0].key,PIECES[1].key);
 assert.notDeepEqual(PIECES[0].leads,PIECES[1].leads);
 for(const c of PIECES)for(const k of ['airy','singing']){
  const a=blank(),b=blank();
  assert.equal(evaluate(c,a,k).pass,false);
  for(const [phrase,lead] of c.leads.entries()){
   a[lead][phrase].art=k==='airy'?'short':'slur';
   a[(lead+1)%4][phrase].art=k==='airy'?'full':'short';
   b[lead][phrase].art=k==='airy'?'short':'full';
   b[(lead+2)%4][phrase].art=k==='airy'?'slur':'short';
  }
  assert.equal(evaluate(c,a,k).pass,true);
  assert.equal(evaluate(c,b,k).pass,true);
  assert.equal(evaluate(c,b,k==='airy'?'singing':'airy').pass,false);
  assert.notDeepEqual(renderAudio(c,a).events,renderAudio(c,b).events);
  const single=blank();single[c.leads[0]][0].art=k==='airy'?'short':'slur';
  assert.equal(evaluate(c,single,k).pass,false);
  const intensity=blank();intensity.forEach((p,i)=>p.forEach(x=>x.shape=i%2?'arch':'taper'));
  assert.equal(evaluate(c,intensity,k).pass,false);
 }
});
test('fixed written event times are intact while gate, intensity, true adjacency and isolation differ',()=>{
 for(const c of PIECES){
  const a=blank();a[0][0].art='short';a[1][0].art='slur';a[2][0].art='full';a[1][0].shape='taper';
  const neutral=renderAudio(c,a,'neutral'),arranged=renderAudio(c,a),solo=renderAudio(c,a,'arranged',1);
  const original=n=>[n.id,n.when,n.beats,n.midi];
  assert.deepEqual(neutral.events.map(original),arranged.events.map(original));
  assert.deepEqual(solo.events,arranged.events.filter(x=>x.part===1));
  assert.ok(arranged.events.some(x=>x.blend));
  assert.ok(arranged.events.some((x,i)=>x.art==='short'&&x.duration<neutral.events[i].duration));
  assert.ok(arranged.events.some((x,i)=>x.art==='full'&&x.duration>neutral.events[i].duration));
  assert.ok(arranged.events.some((x,i)=>x.shape==='taper'&&x.amp!==neutral.events[i].amp));
  for(const e of arranged.events.filter(e=>e.blend)){
   const i=c.parts[e.part].findIndex(x=>x.id===e.id),after=c.parts[e.part][i+1];
   assert.equal(connected(e,after),true);
   assert.ok(e.beatDur>e.beats);
  }
 }
});
test('exported score preserves divisions, cumulative note starts, pitch spelling, and balanced slurs',()=>{
 for(const c of PIECES){
  const a=blank();a[0][0].art='short';a[1][0].art='slur';a[2][1].art='full';a[3][1].shape='arch';
  const xml=musicXML(c,a),neutral=musicXML(c,blank());
  assert.equal([...xml.matchAll(/<part id=/g)].length,4);
  assert.equal([...xml.matchAll(/<measure number=/g)].length,16);
  assert.equal([...xml.matchAll(/<duration>\d+<\/duration>/g)].map(x=>x[0]).join(),[...neutral.matchAll(/<duration>\d+<\/duration>/g)].map(x=>x[0]).join());
  assert.equal([...xml.matchAll(/<pitch>.*?<\/pitch>/g)].map(x=>x[0]).join(),[...neutral.matchAll(/<pitch>.*?<\/pitch>/g)].map(x=>x[0]).join());
  assert.equal(xml.split('<slur type="start"').length,xml.split('<slur type="stop"').length);
  assert.match(xml,/<staccato\/>/);assert.match(xml,/<tenuto\/>/);assert.match(xml,/<slur type="start"/);
  assert.doesNotMatch(xml,/<tie\b|<tied\b|<wedge\b/);
  for(const [i] of PARTS.entries())for(const [m,notated] of writtenMeasures(c,i).entries()){
   let cursor=m*c.meter;
   for(const n of notated){assert.equal(n.at,cursor);cursor+=n.beats;}
   assert.equal(cursor,(m+1)*c.meter);
  }
 }
});
