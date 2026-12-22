import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareSceneHitRegions } from '../src/scene-hit-regions.js';

const bounds = { width: 160, height: 120 };
const rect = (id, x = 0, y = 0, w = 40, h = 40) => ({ id, x, y, w, h });
const withOrder = targets => [targets, [...targets].reverse()];

test('center and top-left layouts have the same CSS dispatch, including subpixel bounds', () => {
  const topLeft = [rect('a', .25, .5, 46.5, 44), rect('b', 82.125, 30.75, 45.25, 48.5)];
  const centered = topLeft.map(({id,x,y,w,h}) => ({id,x:x+w/2,y:y+h/2,w,h,marker:'preserved externally'}));
  const a = prepareSceneHitRegions(topLeft, bounds);
  const b = prepareSceneHitRegions(centered, {...bounds, origin:'center'});
  assert.deepEqual(a.regions,b.regions);
  assert.deepEqual(a.regions,topLeft);
  assert.deepEqual(b.overlaps,[]);
  assert.equal(centered[0].marker,'preserved externally');
  for (const [x,y,id] of [[.25,.5,'a'],[46.749,44.499,'a'],[46.75,44.499,null],
    [46.749,44.5,null],[82.125,30.75,'b'],[127.375,33,null],[82,33,null]]) {
    assert.equal(a.pick(x,y),id);
    assert.equal(b.pick(x,y),id);
  }
});

test('shared vertical and horizontal edges do not depend on registration order', () => {
  const rows = [rect('nw'),rect('ne',40,0),rect('sw',0,40),rect('se',40,40)];
  for (const layout of withOrder(rows)) {
    const s = prepareSceneHitRegions(layout,bounds);
    assert.deepEqual(s.overlaps,[]);
    assert.equal(s.pick(39.999,39.999),'nw');
    assert.equal(s.pick(40,0),'ne');
    assert.equal(s.pick(0,40),'sw');
    assert.equal(s.pick(40,40),'se');
    assert.equal(s.pick(80,40),null);
    assert.equal(s.pick(40,80),null);
  }
});

test('positive-area collisions are reported and ambiguous points never dispatch', () => {
  const a=rect('a'),b=rect('b',35.75,25),c=rect('c',39.75,35.75),d=rect('isolated',100,75);
  const toPairSet = list => list.map(pair=>[...pair].sort().join(':')).sort();
  for (const layout of withOrder([a,b,c,d])) {
    const s=prepareSceneHitRegions(layout,bounds);
    assert.deepEqual(toPairSet(s.overlaps),['a:b','a:c','b:c']);
    for (const [x,y,pick] of [[0,0,'a'],[35.75,25,null],[39.875,38,null],[40,26,'b'],
      [40,40,null],[78,60,'c'],[102,90,'isolated'],[80,50,null]])
      assert.equal(s.pick(x,y),pick);
  }
});

test('validation rejects duplicate, malformed, out-of-bounds and clipped geometry', () => {
  for (const malformed of [null, {}, 'a', [null], Array(1), [rect('')], [rect(' ')],
    [rect(9)], [rect('a'),rect('a',100,40)], [rect('a', NaN)], [rect('a', '0')],
    [rect('a',0,Infinity)], [rect('a',0,0,Infinity)], [rect('a',0,0,0)],
    [rect('a',0,0,1,-1)], [rect('a',-.001,0)], [rect('a',0,-.001)],
    [rect('a',120.001,0)], [rect('a',0,80.001)], [rect('a',100,0,Number.MIN_VALUE,1)]])
    assert.equal(prepareSceneHitRegions(malformed,bounds),null,JSON.stringify(malformed));
  for (const invalidBounds of [undefined, null, {}, {width:0,height:100},{width:10,height:-10},
    {width:'160',height:120},{width:160,height:NaN},{width:160,height:Infinity},{...bounds,origin:'corner'}])
    assert.equal(prepareSceneHitRegions([],invalidBounds),null);
  assert.equal(prepareSceneHitRegions([rect('clip',19.999,20)],{...bounds,origin:'center'}),null);
  assert.equal(prepareSceneHitRegions([rect('clip',140.001,20)],{...bounds,origin:'center'}),null);
});

test('bounded layout includes exact outer coordinates but excludes right and bottom edges', () => {
  const s = prepareSceneHitRegions([rect('all',0,0,160,120)],bounds);
  assert.equal(s.pick(0,0),'all');
  assert.equal(s.pick(159.999,119.999),'all');
  for (const [x,y] of [[160,0],[0,120],[160,120],[-.001,0],[0,-.001],[NaN,0],
    [Infinity,0],[0,-Infinity],['1',1],[1,null],[undefined,1]])
    assert.equal(s.pick(x,y),null);
  assert.equal(prepareSceneHitRegions([],bounds).pick(0,0),null);
});

test('a prepared result is an immutable snapshot and never aliases input changes', () => {
  const targets=[rect('old'),rect('other',35,0)],options={...bounds};
  const s=prepareSceneHitRegions(targets,options);
  assert.ok(Object.isFrozen(s) && Object.isFrozen(s.regions) && Object.isFrozen(s.regions[0]) &&
    Object.isFrozen(s.overlaps) && Object.isFrozen(s.overlaps[0]));
  targets[0].id='changed';targets[0].x=100;
  targets.splice(1);
  options.width=5;
  assert.equal(s.pick(0,0),'old');
  assert.equal(s.pick(37,20),null);
  assert.deepEqual(s.overlaps,[['old','other']]);
});
