import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,secondsAtTick,emptyDraft,update,grade,auditionPlan,rehearsalPlan} from '../src/part-page-turn-studio-model.js';

const close = (actual, expected, epsilon = 1e-9) => assert.ok(Math.abs(actual - expected) < epsilon, `${actual} ≠ ${expected}`);
function draft(study, ...values) {
  return values.reduce((state,[afterMeasure,tick],index) => {
    const withBreak = update(study,state,{kind:'break',index,value:afterMeasure});
    return update(study,withBreak,{kind:'turn',index,value:tick});
  },emptyDraft(study));
}

test('part sources have fixed metered note events, literal ties, distinct tempo maps and bounded page metrics', () => {
  const a = getStudy('guide'), b = getStudy('transfer');
  assert.deepEqual([a.meter,a.measureCount,a.totalTicks,a.ticksPerBeat,a.ticksPerMeasure],['4/4',12,96,2,8]);
  assert.deepEqual([b.meter,b.measureCount,b.totalTicks,b.ticksPerBeat,b.ticksPerMeasure],['3/4',12,72,2,6]);
  assert.deepEqual(a.tempoSegments,[{tick:0,bpm:96},{tick:64,bpm:120}]);
  assert.deepEqual(b.tempoSegments,[{tick:0,bpm:144},{tick:30,bpm:84},{tick:54,bpm:132}]);
  assert.deepEqual(a.part.find((n) => n.startTick === 54),{
    id:'n19',pitch:'F4',midi:65,startTick:54,endTick:58,attack:true,tieTicks:[56]
  });
  assert.deepEqual(b.part.find((n) => n.startTick === 35).tieTicks,[36]);
  for (const s of [a,b]) {
    assert.equal(s.turnCount,2);
    assert.equal(s.simulatedSingleFace,true);
    assert.equal(s.pageCapacity,8);
    assert.equal(s.turnSlots.length,s.totalTicks);
    assert.deepEqual(s.turnSlots[0],{tick:0,seconds:0,measure:1,beat:1,subdivision:0});
    assert(s.part.every((n,i) => !i || n.startTick >= s.part[i - 1].endTick));
    assert(s.part.every((n) => n.endTick <= s.totalTicks && n.endTick > n.startTick &&
      n.tieTicks.every((tick) => tick > n.startTick && tick < n.endTick && tick % s.ticksPerMeasure === 0)));
    assert(s.measures.every(({number,startTick,endTick,load}) =>
      number === 1 + startTick / s.ticksPerMeasure && endTick - startTick === s.ticksPerMeasure && load > 0));
  }
});

test('piecewise actual elapsed time (loads and eighth ticks cannot replace seconds)', () => {
  close(secondsAtTick('guide',64),20);
  close(secondsAtTick('guide',66),20.5);
  close(secondsAtTick('guide',31.5),9.84375);
  close(secondsAtTick('guide',96),28);
  close(secondsAtTick('transfer',30),6.25);
  close(secondsAtTick('transfer',54),6.25 + 12 * 60 / 84);
  close(secondsAtTick('transfer',72),6.25 + 12 * 60 / 84 + 9 * 60 / 132);
  const short = getStudy('transfer').boundaries[3], long = getStudy('transfer').boundaries[4];
  assert.deepEqual([short.restStartTick,short.restEndTick,long.restStartTick,long.restEndTick],[22,26,28,32]);
  const length = ({restStartTick,restEndTick}) => secondsAtTick('transfer',restEndTick) - secondsAtTick('transfer',restStartTick);
  close(length(short),5/6);
  close(length(long),5/12 + 5/7);
  assert(length(short) < .89 && length(long) > .89);
  assert.equal(secondsAtTick('guide',97),null);
  assert.equal(secondsAtTick('guide','31'),null);
  assert.equal(secondsAtTick('guide',NaN),null);
});

test('guide accepts distinct pagination and exact before-cue equality, not one magic solution', () => {
  const a = grade('guide',draft('guide',[4,30],[8,61]));
  const b = grade('guide',draft('guide',[5,38],[9,70]));
  const equality = grade('guide',draft('guide',[4,31],[8,62]));
  for (const value of [a,b,equality]) assert(value.pass && value.complete && value.pageLayoutPass && value.turnTimingPass);
  assert.deepEqual(a.pages.map((p) => p.load),[6,6,6]);
  assert.deepEqual(b.pages.map((p) => p.load),[8,6,4]);
  assert.deepEqual(b.pages.map((p) => [p.firstMeasure,p.lastMeasure]),[[1,5],[6,9],[10,12]]);
  assert.equal(equality.turns[0].readySeconds,10.625);
  assert.equal(equality.turns[0].readySeconds,equality.turns[0].nextCueSeconds);
  assert(equality.turns[0].endsBeforeCue);
});

test('available written rest and editorial capacity are independent gates', () => {
  const over = grade('guide',draft('guide',[3,21],[9,70]));
  assert(over.complete && over.breakOrderPass && over.turnTimingPass);
  assert(!over.pass && !over.pageLayoutPass);
  assert.deepEqual(over.pages.map((p) => [p.load,p.pass]),[[5,true],[9,false],[4,true]]);
  const missed = grade('guide',draft('guide',[4,32],[8,61]));
  assert(missed.pageLayoutPass && missed.turns[0].withinRest && missed.turns[0].turnClearOfSound);
  assert(!missed.turns[0].endsBeforeCue && !missed.turnTimingPass && !missed.pass);
  assert(missed.turns[1].pass);
});

test('held-out transfer distinguishes equal length score rests; distinct dark choice and alternate pagination safe', () => {
  const fast = grade('transfer',draft('transfer',[4,22],[8,46]));
  const slow = grade('transfer',draft('transfer',[5,28],[8,46]));
  const later = grade('transfer',draft('transfer',[5,29],[8,47]));
  const alt = grade('transfer',draft('transfer',[5,28],[9,52]));
  assert(fast.pageLayoutPass && fast.turns[0].withinRest && fast.turns[0].turnClearOfSound && !fast.turns[0].endsBeforeCue && !fast.pass);
  for (const result of [slow,later,alt]) assert(result.pass && result.turnTimingPass && result.pageLayoutPass);
  assert.deepEqual(slow.pages.map((p) => p.load),[8,5,6]);
  assert.deepEqual(alt.pages.map((p) => p.load),[8,6,5]);
  const partNotEnough = grade('transfer',draft('transfer',[5,28],[8,48])).turns[1];
  assert(partNotEnough.withinRest && partNotEnough.turnClearOfSound);
  assert.equal(partNotEnough.nextCueTick,50);
  assert.equal(partNotEnough.nextNoteTick,51);
  assert(partNotEnough.turnEndSeconds < partNotEnough.nextCueSeconds);
  assert(partNotEnough.readySeconds > partNotEnough.nextCueSeconds);
  assert(partNotEnough.readySeconds < partNotEnough.restEndSeconds);
  assert(!partNotEnough.endsBeforeCue && !partNotEnough.pass);
});

test('a notated tie across the planned page seam is sounded, not a new attack or resting hand', () => {
  const guide = grade('guide',draft('guide',[4,30],[7,56]));
  assert(guide.pageLayoutPass && !guide.turnTimingPass);
  const turn = guide.turns[1];
  assert(turn.boundarySplitsTie && !turn.startsAfterRelease && !turn.turnClearOfSound && !turn.pass);
  assert.equal(turn.lastReleaseTick,58);
  const guideAudio = auditionPlan('guide');
  const tie = guideAudio.events.find((e) => e.voice === 'part' && e.startTick === 54);
  assert.deepEqual([tie.midi,tie.endTick,tie.atMs,tie.durationMs],[65,58,16875,1250]);
  assert(!guideAudio.events.some((e) => e.voice === 'part' && e.startTick === 56));
  assert(!grade('transfer',draft('transfer',[5,28],[6,36])).turns[1].turnClearOfSound);
});

test('wrong order, duplicate boundaries, overlap, too early and partial plans never pass', () => {
  const reversePrinted = grade('guide',draft('guide',[8,61],[4,30]));
  assert(!reversePrinted.breakOrderPass && !reversePrinted.turns[1].ordered && !reversePrinted.pass);
  const duplicate = grade('guide',draft('guide',[4,30],[4,31]));
  assert(!duplicate.breakOrderPass && duplicate.turns.every((turn) => turn.overlapsOtherTurn) && !duplicate.pass);
  assert(duplicate.turns.every((turn) => turn.clockPass)); // two good single actions cannot physically overlap
  const early = grade('guide',draft('guide',[4,22],[8,61])).turns[0];
  assert(early.turnClearOfSound && early.endsBeforeCue && !early.startsAfterRelease && !early.withinRest && !early.pass);
  const partial = grade('guide',draft('guide',[4,30]));
  assert(!partial.complete && !partial.pass && partial.turns[1].turnStartSeconds === null);
  assert(!grade('guide',emptyDraft('guide')).pass);
});

test('rehearsal exposes authored movement timing without changing source pitch, duration, cues or attacks', () => {
  for (const [id, good, bad] of [
    ['guide',[[4,31],[8,62]],[[4,32],[7,56]]],
    ['transfer',[[5,28],[8,46]],[[4,22],[8,46]]]
  ]) {
    const fixed = auditionPlan(id);
    const proper = rehearsalPlan(id,draft(id,...good));
    const improper = rehearsalPlan(id,draft(id,...bad));
    const blank = rehearsalPlan(id,emptyDraft(id));
    for (const [plan,seq] of [[proper,good],[improper,bad],[blank,[]]]) {
      assert.deepEqual({id:plan.id,durationMs:plan.durationMs,events:plan.events},fixed);
      assert.deepEqual(auditionPlan(id,draft(id,...seq)),fixed);
      assert.equal(plan.turns.length,2);
      for (const [i,t] of plan.turns.entries()) {
        if (seq.length) {
          close(t.startMs,secondsAtTick(id,seq[i][1]) * 1000);
          close(t.endMs - t.startMs,getStudy(id).turnSeconds * 1000);
          close(t.readyMs - t.endMs,getStudy(id).settleSeconds * 1000);
        } else {
          assert.deepEqual([t.startMs,t.endMs,t.readyMs,t.usable],[null,null,null,false]);
        }
      }
    }
    assert(proper.turns.every((t) => t.usable) && improper.turns.some((t) => !t.usable));
    assert(fixed.events.some((e) => e.voice === 'cue') && fixed.events.some((e) => e.voice === 'part'));
    assert(fixed.events.every((e) => e.durationMs > 0 && e.atMs + e.durationMs <= fixed.durationMs + 1e-9));
  }
});

test('published and rehearsal views return defensive copies, malformed values cannot write an answer', () => {
  for (const invalid of [undefined,'prototype','constructor','__proto__']) {
    assert.equal(getStudy(invalid),null);
    assert.equal(grade(invalid,{}),null);
    assert.equal(auditionPlan(invalid),null);
    assert.equal(rehearsalPlan(invalid,{}),null);
  }
  const base = emptyDraft('guide');
  assert.deepEqual(update('guide',base,{kind:'break',index:0,value:'4'}),base);
  assert.deepEqual(update('guide',base,{kind:'turn',index:0,value:Infinity}),base);
  assert.deepEqual(update('guide',base,{kind:'turn',index:2,value:31}),base);
  assert.deepEqual(update('guide',base,{kind:'turn',index:0,value:96}),base);
  const valid = draft('guide',[4,30],[8,61]);
  assert(grade('guide',valid).pass);
  const cleared = update('guide',valid,{kind:'turn',index:0,value:null});
  assert(!grade('guide',cleared).pass);
  assert(grade('guide',valid).pass && cleared.turns[0].afterMeasure === 4);
  assert(!grade('transfer',valid).pass);
  assert(!grade('guide',{...valid,turns:[...valid.turns, {}]}).pass);
  const state = getStudy('guide');
  state.part[18].tieTicks[0] = 999;
  state.cues[0].tick = 999;
  state.tempoSegments[0].bpm = 1;
  state.boundaries[0].tick = 999;
  state.measures[0].load = 999;
  state.turnSlots[0].seconds = 999;
  assert.equal(getStudy('guide').part[18].tieTicks[0],56);
  assert.equal(getStudy('guide').cues[0].tick,25);
  assert.equal(getStudy('guide').tempoSegments[0].bpm,96);
  assert.equal(getStudy('guide').boundaries[0].tick,8);
  assert.equal(getStudy('guide').measures[0].load,2);
  assert.equal(getStudy('guide').turnSlots[0].seconds,0);
  const events = auditionPlan('guide');
  events.events[0].midi = 0;
  assert.equal(auditionPlan('guide').events[0].midi,60);
});
