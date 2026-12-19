import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,layoutPlan,emptyDraft,update,grade,auditionPlan,visibilityPlan} from '../src/bound-part-spread-model.js';
import {auditionPlan as independentOriginal, grade as oldGrade} from '../src/part-page-turn-studio-model.js';

const near = (a,b) => assert(Math.abs(a-b)<1e-6, `${a} != ${b}`);
const from = (study,firstMusicPage, ...values) =>
  ({study,firstMusicPage,edges:values.map(([decision,tick]) => ({decision,tick}))});
const turn = (t) => ['flip',t], facing = ['facing',null];
const guide = from('guide',2,facing,turn(46));
const transfer = from('transfer',1,turn(22),facing);

test('left-bound book geometry distinguishes physical folios and both page edges', () => {
  const right = layoutPlan('guide',1);
  const withCover = layoutPlan('guide',2);
  assert.deepEqual(right.musicPages,[1,2,3]);
  assert.deepEqual(right.initialVisible,[1]);
  assert.deepEqual(withCover.musicPages,[2,3,4]);
  assert.deepEqual(withCover.initialVisible,[2,3]);
  assert.equal(right.coverBeforeMusic,false);
  assert.equal(withCover.coverBeforeMusic,true);
  assert.deepEqual(right.edges.map((e) => [e.fromPage,e.toPage,e.expectedDecision,e.visibleBefore,e.visibleAfter]),
    [[1,2,'flip',[1],[2,3]],[2,3,'facing',[2,3],[2,3]]]);
  assert.deepEqual(withCover.edges.map((e) => [e.fromPage,e.toPage,e.expectedDecision,e.visibleBefore,e.visibleAfter]),
    [[2,3,'facing',[2,3],[2,3]],[3,4,'flip',[2,3],[4]]]);
  assert.equal(layoutPlan('guide','1'),null);
  const brief = getStudy('transfer');
  assert(brief.doubleSided && brief.leftBound && brief.coverIsNonMusic && brief.virtualOnly);
  assert.equal(brief.readAheadRequiredMs,312.5);
  assert.deepEqual(brief.pages.map((p)=>p.load),[5,6,7]);
});

test('guide moves the feasible hand turn past the initial short rest without editing any page content', () => {
  const good = grade('guide',guide), early = grade('guide',from('guide',1,turn(22),facing));
  assert(good.pass && good.complete && good.layoutPass);
  assert(!early.pass && early.complete && early.layoutPass);
  assert.deepEqual(good.pages,early.pages);
  assert.deepEqual(good.pages.map((p)=>[p.firstMeasure,p.lastMeasure,p.load]),[[1,4,6],[5,8,7],[9,12,6]]);
  assert(good.edges[0].noHandTime && good.edges[0].facingReadPass && !good.edges[0].handClockPass);
  assert.equal(good.edges[0].visibleSinceMs,0);
  near(good.edges[0].readyMs,280);
  assert(good.edges[0].marginMs>0 && good.edges[0].startMs===null && good.edges[0].endMs===null);
  assert.equal(good.edges[1].handTimeMs,610);
  near(good.edges[1].marginMs,538.5714285714294);
  assert(early.edges[0].withinRest && early.edges[0].turnClearOfSound && !early.edges[0].endsBeforeCue);
  near(early.edges[0].marginMs,-56.66666666666667);
  // M219 itself would not pass with only one timestamp: reusing its overall
  // grade here would incorrectly mark this valid bound-spread as incomplete.
  const old = oldGrade('transfer',{study:'transfer',turns:[{afterMeasure:4,tick:null},{afterMeasure:8,tick:46}]});
  assert(!old.turnTimingPass && old.turns[1].clockPass && !old.turns[1].pass);
});

test('held-out must use opposite parity, respect the earlier cue and keep sounding tie visible', () => {
  const exact = grade('transfer',transfer);
  assert(exact.complete && exact.pass);
  const hand = exact.edges[0], sameSpread = exact.edges[1];
  assert(hand.pass && hand.endsBeforeCue && hand.handClockPass);
  assert.equal(hand.nextCueTick,25);
  assert.equal(hand.nextNoteTick,26);
  assert.equal(hand.readyMs,7812.5);
  assert.equal(hand.marginMs,0);
  const late = grade('transfer',from('transfer',1,turn(23),facing)).edges[0];
  assert(late.turnClearOfSound && late.withinRest && !late.endsBeforeCue && !late.pass);
  near(late.readyMs,8125);
  near(late.marginMs,-312.5);
  assert(sameSpread.pass && sameSpread.boundarySplitsTie && sameSpread.noHandTime && sameSpread.facingReadPass);
  assert.equal(sameSpread.readDeadlineMs,17500);
  assert.equal(sameSpread.boundaryTick,56);
  assert.equal(sameSpread.releaseTick,58);
  assert(sameSpread.cueMs>sameSpread.readDeadlineMs);
  const wrongParity = grade('transfer',from('transfer',2,facing,turn(56)));
  assert(wrongParity.edges[0].pass && wrongParity.edges[1].decisionPass);
  assert(wrongParity.edges[1].boundarySplitsTie && !wrongParity.edges[1].turnClearOfSound && !wrongParity.pass);
});

test('facing page still needs a genuinely open spread and positive eye-reading time', () => {
  const g = grade('transfer',from('transfer',1,turn(55),facing));
  assert(!g.edges[0].timingPass);
  const on = g.edges[1];
  assert(on.noHandTime && on.visibleSinceMs>on.readDeadlineMs && on.readyMs>on.visibleSinceMs && !on.facingReadPass && !on.pass);
  assert.equal(on.startMs,null);
  assert.equal(on.endMs,null);
  assert.equal(on.handTimeMs,0);
  const missing = grade('transfer',from('transfer',1,['flip',null],facing));
  assert.equal(missing.edges[1].visibleSinceMs,null);
  assert.equal(missing.edges[1].readyMs,null);
  assert(!missing.edges[1].pass);
});

test('read decision is explicit; fake hand action on a facing edge or skipping a hidden page fails', () => {
  for (const bad of [
    from('guide',2,['facing',22],turn(46)), from('guide',2,[null,null],turn(46)),
    from('guide',2,turn(22),turn(46)), from('guide',2,facing,facing),
    from('guide',2,facing,['flip',null]), from('guide',null,facing,turn(46))
  ]) assert(!grade('guide',bad).pass);
  const fakeFlip = visibilityPlan('guide',from('guide',2,turn(22),turn(46)));
  assert.equal(fakeFlip.windows[0].movesPaper,false);
  assert.equal(fakeFlip.windows[0].usable,false);
  const hiddenCut = visibilityPlan('guide',from('guide',2,facing,facing));
  assert.equal(hiddenCut.windows[1].movesPaper,false);
  assert.equal(hiddenCut.windows[1].usable,false);
});

test('whole timing domains reveal only signed viable orientations, no equality drift', () => {
  for (const [id,n,allowed] of [
    ['guide',72,[[2,46],[2,47]]], ['transfer',96,[[1,21],[1,22]]]
  ]) {
    const passed = [];
    for (const layout of [1,2]) {
      for (let t=0;t<n;t++) {
        const d = layout===1 ? from(id,layout,turn(t),facing) : from(id,layout,facing,turn(t));
        const g = grade(id,d);
        if (g.pass) passed.push([layout,t]);
      }
    }
    assert.deepEqual(passed,allowed);
  }
});

test('any facing or paper flip leaves exact original audition sound and cues unchanged', () => {
  for (const [id,original,good,invalid] of [
    ['guide','transfer',guide,from('guide',1,turn(22),facing)],
    ['transfer','guide',transfer,from('transfer',2,facing,turn(56))]
  ]) {
    const expected = independentOriginal(original);
    for (const d of [emptyDraft(id),good,invalid]) {
      assert.deepEqual(auditionPlan(id,d),expected);
      const v = visibilityPlan(id,d);
      assert.deepEqual({id:v.id,durationMs:v.durationMs,events:v.events},expected);
    }
    const v = visibilityPlan(id,good);
    assert.equal(v.windows.filter((w)=>w.movesPaper).length,1);
    const read = v.windows.find((w)=>w.decision==='facing');
    assert.deepEqual(read.visibleBefore,read.visibleAfter);
    assert(read.usable && read.startMs===null && read.endMs===null && read.readyMs>read.visibleSinceMs);
    const hand = v.windows.find((w)=>w.movesPaper);
    assert(hand.usable && hand.endMs>hand.startMs && hand.readyMs>hand.endMs);
    assert.notDeepEqual(hand.visibleBefore,hand.visibleAfter);
  }
});

test('strict independent writes, explicit clearing, draft scope, and copy integrity', () => {
  const base = emptyDraft('guide');
  assert.deepEqual(update('guide',base,{kind:'layout',value:'2'}),base);
  assert.deepEqual(update('guide',base,{kind:'turn',index:0,value:46}),base);
  let n = update('guide',base,{kind:'layout',value:2});
  n = update('guide',n,{kind:'decision',index:0,value:'facing'});
  n = update('guide',n,{kind:'decision',index:1,value:'flip'});
  assert.deepEqual(update('guide',n,{kind:'turn',index:1,value:'46'}),n);
  assert.deepEqual(update('guide',n,{kind:'turn',index:1,value:72}),n);
  const good = update('guide',n,{kind:'turn',index:1,value:46});
  assert(grade('guide',good).pass);
  assert(!grade('transfer',good).pass);
  const erased = update('guide',good,{kind:'decision',index:1,value:'facing'});
  assert.equal(erased.edges[1].tick,null);
  assert.equal(good.edges[1].tick,46);
  assert(!grade('guide',erased).pass);
  for (const id of ['__proto__','constructor',null,undefined]) {
    assert.equal(emptyDraft(id),null);
    assert.equal(getStudy(id),null);
    assert.equal(grade(id,base),null);
    assert.equal(visibilityPlan(id,base),null);
    assert.equal(auditionPlan(id),null);
  }
  const list = getStudy('guide'), layout = layoutPlan('guide',2);
  list.pages[0].load = 100; list.source.part[0].midi = 0; list.tickSlots[0].seconds = 100; layout.edges[0].visibleAfter[0] = 0;
  assert.equal(getStudy('guide').pages[0].load,6);
  assert.equal(getStudy('guide').source.part[0].midi,62);
  assert.equal(getStudy('guide').tickSlots[0].seconds,0);
  assert.deepEqual(layoutPlan('guide',2).edges[0].visibleAfter,[2,3]);
});
