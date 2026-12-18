import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,IDS,meter,beatAt,slots,expected,kindAt,diagnose,sounding,notationEvents} from '../src/entrance-gallery-model.js';
import {printedScore} from '../src/entrance-gallery-notation.js';

test('first incoming instrument attack is after the fixed marker under changed meter, voice and section',()=>{
  assert.deepEqual(CASES.map(c=>[meter(c).label,expected(c).part,expected(c).tick]),[['4/4','flute',12],['3/4','cello',10],['6/8','clarinet',9]]);
  for(const c of CASES){
    const want=expected(c);
    assert.ok(want.tick>c.cursor);
    assert.ok(diagnose(c,want.part,want.tick).pass);
    assert.equal(diagnose(c,want.part,c.cursor).reason,'not-after');
    assert.equal(c.parts[c.target].filter(n=>n.at>c.cursor&&n.at<want.tick&&!n.tie).length,0);
  }
  assert.match(beatAt(CASES[2],5),/第 1 小节第 2 大拍第 3 个八分/);
  assert.match(beatAt(CASES[1],9),/第 2 小节第 2 拍后半拍/);
});
test('ties, sustains, rests, later entrance and simultaneous wrong instruments yield distinct errors',()=>{
  const c=CASES[0];
  assert.equal(diagnose(c,'flute',8).reason,'tie');
  assert.equal(diagnose(c,'flute',9).reason,'sustain');
  assert.equal(diagnose(c,'flute',10).reason,'rest');
  assert.equal(diagnose(c,'flute',14).reason,'too-late');
  assert.equal(diagnose(c,'clarinet',12).reason,'other-attack');
  assert.equal(diagnose(c,'cello',8).reason,'other-staff');
  assert.equal(diagnose(c,'lute',8).reason,'missing');
});
test('actual audio merges tied fragments in the same instrument without suppressing simultaneous other starts',()=>{
  for(const c of CASES){
    const all=sounding(c);
    for(const p of IDS){
      const separate=sounding(c,p);
      assert.deepEqual(separate,all.filter(n=>n.part===p));
      for(const tie of c.parts[p].filter(n=>n.tie)){
        const prev=separate.find(n=>n.tick<tie.at&&n.tick+n.length>=tie.at+tie.dur);
        assert.ok(prev&&prev.midi===tie.midi);
        assert.ok(!separate.some(e=>e.tick===tie.at));
      }
    }
  }
  const A=CASES[0],mix=sounding(A);
  assert.equal(mix.find(n=>n.part==='flute'&&n.tick===6).length,4);
  assert.ok(mix.some(n=>n.part==='clarinet'&&n.tick===8));
  assert.ok(mix.some(n=>n.part==='cello'&&n.tick===12));
  assert.equal(kindAt(A,'flute',7),'sustain');
});
test('engraving retains genuine note/rest, tie and meter data; only explicit review adds a proof mark',()=>{
  for(const c of CASES)for(const p of IDS){
    const full=notationEvents(c,p);
    assert.equal(full.reduce((n,e)=>n+e.dur,0),slots(c));
    for(const e of full)assert.ok(Math.floor(e.at/meter(c).bar)===Math.floor((e.at+e.dur-1)/meter(c).bar));
  }
  const c=CASES[0],base=printedScore(c);
  assert.match(base,/class="eg-svg-tie"/);assert.match(base,/休止/);assert.match(base,/Fl.*Cl.*Vc/);
  assert.ok(!base.includes('eg-svg-proven'));
  const marked=printedScore(c,{part:'cello',tick:12},expected(c));
  assert.match(marked,/eg-svg-picked/);assert.match(marked,/eg-svg-proven/);
});
