import test from 'node:test';
import assert from 'node:assert/strict';
import { mountConcertHall } from '../src/concert-hall-scene.js';

// Observe the real renderer's drawing API. The fake 2D context records canvas
// copy/full-redraw and visible gradient commands, not a browser raster or FPS.
function harness({ withBuffer = true, withObserver = true, withIntersection = false, dpr = 1 } = {}) {
  const viewport = { width: 320, height: 300 };
  let resize, intersects, margin, reobserves = 0, intersectionClosed = false;
  let disconnected = false;
  class WatchedTarget extends EventTarget {
    listeners = new Map();
    addEventListener(type, handler, ...args) {
      super.addEventListener(type, handler, ...args);
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(handler);
    }
    removeEventListener(type, handler, ...args) {
      super.removeEventListener(type, handler, ...args);
      this.listeners.get(type)?.delete(handler);
    }
    listenerCount() { return [...this.listeners.values()].reduce((total, set) => total + set.size, 0); }
  }
  class Canvas extends WatchedTarget {
    constructor() {
      super();
      this.dataset = {};
      this.width = 0;
      this.height = 0;
      this.copies = 0;
      this.direct = 0;
      this.frame = [];
      this.transforms = [];
      this.lost = false;
      this.failCopy = false;
      const gradient = (kind, args) => ({
        kind, args, stops: [], addColorStop(at, color) { this.stops.push([at, color]); },
      });
      const ctx = {
        isContextLost: () => this.lost,
        setTransform: (...values) => this.transforms.push(values),
        drawImage: () => {
          this.copies++;
          this.frame = [];
          if (this.failCopy) throw new Error('one failed paint');
        },
        createLinearGradient: (...args) => gradient('linear', args),
        createRadialGradient: (...args) => gradient('radial', args),
        fillRect: (x, y, w, h) => {
          if (x === 0 && y === 0 && ctx.fillStyle?.kind === 'linear') {
            this.direct++;
            this.frame = [];
          }
          if (ctx.fillStyle?.kind === 'radial') this.frame.push(structuredClone(ctx.fillStyle.stops).concat([ctx.fillStyle.args]));
        },
      };
      for (const name of ['beginPath', 'moveTo', 'lineTo', 'closePath', 'fill', 'stroke', 'rect', 'arc', 'fillText']) {
        ctx[name] = () => {};
      }
      this.context = ctx;
    }
    getContext() { return this.context; }
    getBoundingClientRect() { return viewport; }
    clear() { this.frame = []; }
    lose() { this.lost = true; this.clear(); this.dispatchEvent(new Event('contextlost')); }
    restore() { this.lost = false; this.dispatchEvent(new Event('contextrestored')); }
    fullPaints() { return this.copies + this.direct; }
    gradient(prefix) { return this.frame.find((v) => v[0][1].startsWith(prefix)); }
    haloCount(rgb) {
      return this.frame.filter((gradient) => gradient[0][1].startsWith('rgba(' + rgb + ',') &&
        Math.abs(gradient[2][5] - viewport.width * .027) < 1e-9).length;
    }
  }
  const main = new Canvas(), buffer = new Canvas(), doc = new WatchedTarget();
  doc.hidden = false;
  doc.defaultView = { devicePixelRatio: dpr };
  if (withObserver) doc.defaultView.ResizeObserver = class {
    constructor(callback) { resize = callback; }
    observe() {}
    disconnect() { disconnected = true; }
  };
  if (withIntersection) doc.defaultView.IntersectionObserver = class {
    constructor(callback, options) { intersects = callback; margin = options.rootMargin; }
    takeRecords() { return []; }
    observe() { reobserves++; }
    unobserve() {}
    disconnect() { intersectionClosed = true; }
  };
  if (withBuffer) doc.createElement = () => buffer;
  main.ownerDocument = doc;
  const room = mountConcertHall(main);
  return { main, buffer, room, doc, disconnected: () => disconnected, margin: () => margin,
    intersectionClosed: () => intersectionClosed,reobserves: () => reobserves,
    intersection(left,top,root,inside=false,box=viewport) {
      const {width,height}=box;
      intersects?.([{target:main,isIntersecting:inside,boundingClientRect:{left,top,right:left+width,bottom:top+height},rootBounds:root}]);
    },
    resize(width, height, ratio = doc.defaultView.devicePixelRatio) {
      Object.assign(viewport, { width, height });
      doc.defaultView.devicePixelRatio = ratio;
      resize?.();
    },
  };
}

const quiet = Object.freeze({ pulse: 0, running: false, groupA: 0, groupB: 0, finish: false, reducedMotion: false });
const green = '198,255,181', lilac = '192,172,255';
const amberPodium = 'rgba(255,211,151,', greenPodium = 'rgba(228,255,194,';
const batonTip = '#ffe0a5ab';

test('normal static stage copies once; ignored pulse and normalized-zero values are paint-equivalent', () => {
  const { main, room } = harness();
  assert.equal(room.available, true);
  assert.equal(main.copies, 1, 'first mount paints the normal idle stage');
  const old = structuredClone(main.frame);
  for (const groupA of [0, -0, undefined, NaN, -Infinity, -2, '0']) {
    room.render({ ...quiet, pulse: 1, groupA, groupB: -.1 });
    assert.deepEqual(main.frame, old);
  }
  assert.equal(main.copies, 1);
  room.render({ ...quiet, finish: true });
  assert.equal(main.copies, 2);
  assert.ok(main.gradient(greenPodium));
  room.render({ ...quiet, finish: true });
  assert.equal(main.copies, 2);
  room.render(quiet);
  assert.equal(main.copies, 3);
  assert.deepEqual(main.frame, old);
});

test('a neutral running baton is live; entering quiet normal play erases it once, not every tick', () => {
  const { main, room } = harness();
  room.render({ ...quiet, running: true, pulse: .1 });
  const earlyTip = main.gradient(batonTip);
  assert.ok(earlyTip);
  room.render({ ...quiet, running: true, pulse: .5 });
  const lateTip = main.gradient(batonTip);
  assert.ok(lateTip);
  assert.notDeepEqual(earlyTip, lateTip);
  assert.equal(main.copies, 3);
  room.render(quiet);
  assert.equal(main.gradient(batonTip), undefined);
  assert.equal(main.copies, 4, 'erase the formerly visible baton');
  for (let i = 0; i < 244; i++) room.render(quiet);
  assert.equal(main.copies, 4, 'frame loop can continue without a repeated blit');
});

test('normal 3:2 self-reaction never gets cached as quiet, even below the pad and halo thresholds', () => {
  const { main, room } = harness();
  for (const [i, energy] of [1, .5, .05, .0222, 0, 0].entries()) {
    room.render({ ...quiet, groupA: energy });
    assert.equal(main.copies, 1 + Math.min(i + 1, 5));
    assert.equal(main.haloCount(green), energy > .07 ? 3 : 0);
    const floor = main.frame.find((gradient) => gradient[0][1].startsWith('rgba(' + green + ',') &&
      Math.abs(gradient[2][5] - 320 * .088) < 1e-9);
    assert.ok(floor);
    const alpha = Number(floor[0][1].slice(floor[0][1].lastIndexOf(',') + 1, -1));
    assert.ok(Math.abs(alpha - (.10 + .18 * energy)) < 1e-12);
  }
  room.render({ ...quiet, groupB: Infinity });
  assert.equal(main.haloCount(lilac), 2, 'existing normalized Infinity is positive, not quiet');
  assert.equal(main.copies, 7);
});

test('reduced quantization and the motion-dependent podium survive all cache transitions', () => {
  const { main, room } = harness();
  const reduce = (value = {}) => room.render({ ...quiet, reducedMotion: true, ...value });
  assert.equal(main.gradient(amberPodium)[0][1], amberPodium + '0.22)');
  reduce();
  assert.equal(main.copies, 2);
  assert.equal(main.gradient(amberPodium)[0][1], amberPodium + '0.13)');
  reduce({ running: true, pulse: .4 });
  assert.equal(main.copies, 2, 'the baton was already omitted for reduced motion');
  assert.equal(main.gradient(batonTip), undefined);
  reduce({ groupA: .07 });
  assert.equal(main.copies, 3);
  assert.equal(main.haloCount(green), 0);
  reduce({ groupA: .01 });
  assert.equal(main.copies, 3);
  reduce({ groupA: .071 });
  assert.equal(main.copies, 4);
  assert.equal(main.haloCount(green), 3);
  reduce({ groupA: .8, groupB: .01 });
  assert.equal(main.copies, 5);
  reduce({ groupA: .71, groupB: .04 });
  assert.equal(main.copies, 5);
  reduce({ groupA: .71, groupB: .08 });
  assert.equal(main.copies, 6);
  assert.equal(main.haloCount(lilac), 2);
  room.render(quiet);
  assert.equal(main.copies, 7);
  assert.equal(main.gradient(amberPodium)[0][1], amberPodium + '0.22)');
});

test('same-size context and visible reveal invalidation repaint the latest stage; disposal closes callbacks', () => {
  const { main, buffer, room, doc, resize, disconnected } = harness({ dpr: 1.5 });
  assert.deepEqual(main.transforms.at(-1), [1.5, 0, 0, 1.5, 0, 0]);
  const initialTransformCount = main.transforms.length;
  main.lose();
  const lostCount = main.fullPaints();
  room.render({ ...quiet, finish: true });
  assert.equal(main.fullPaints(), lostCount, 'visible bitmap remains lost');
  main.restore();
  assert.equal(main.fullPaints(), lostCount + 1);
  assert.ok(main.gradient(greenPodium), 'restore latest finish rather than previous idle');
  assert.equal(main.transforms.length, initialTransformCount + 1, 'lost context also lost the transform');
  assert.deepEqual(main.transforms.at(-1), [1.5, 0, 0, 1.5, 0, 0]);

  const beforeBufferLoss = main.fullPaints();
  buffer.lose();
  assert.equal(main.fullPaints(), beforeBufferLoss + 1);
  assert.equal(main.direct, 1, 'without backdrop context draw the existing scene directly');
  room.render({ ...quiet, finish: true });
  assert.equal(main.fullPaints(), beforeBufferLoss + 1);
  const beforeRestoredBackdrop = buffer.fullPaints();
  buffer.restore();
  assert.equal(buffer.fullPaints(), beforeRestoredBackdrop + 1, 'same-size background is rebuilt');
  assert.equal(main.fullPaints(), beforeBufferLoss + 2);
  assert.ok(main.gradient(greenPodium));

  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  main.clear();
  const beforeReveal = main.fullPaints();
  doc.hidden = false;
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(main.fullPaints(), beforeReveal + 1);
  assert.ok(main.gradient(greenPodium));

  room.dispose();
  const afterDispose = main.fullPaints();
  assert.equal(disconnected(), true);
  assert.deepEqual([main.listenerCount(), buffer.listenerCount(), doc.listenerCount()], [0, 0, 0]);
  main.lose();
  main.restore();
  buffer.lose();
  buffer.restore();
  resize(390, 320);
  room.render(quiet);
  assert.equal(main.fullPaints(), afterDispose);
});

test('backing-store sizes and effective DPR repaint quiet frames; direct/no-observer path stays usable', () => {
  const { main, room, resize } = harness({ withBuffer: false, withObserver: false });
  assert.equal(main.direct, 1);
  assert.deepEqual([main.width, main.height], [320, 300]);
  resize(390, 320, 1.5);
  room.render(quiet);
  assert.deepEqual([main.width, main.height], [585, 480]);
  assert.equal(main.direct, 2);
  room.render(quiet);
  assert.equal(main.direct, 2);
  resize(390, 320, 1.75);
  room.render(quiet);
  assert.deepEqual([main.width, main.height], [683, 560]);
  assert.equal(main.direct, 3);
  room.render(quiet);
  assert.equal(main.direct, 3);

  const result = { dataset: {}, getContext: () => null };
  const native = mountConcertHall(result);
  assert.equal(native.available, false);
  assert.doesNotThrow(() => { native.render(quiet); native.dispose(); });
});

test('a DPR-only change is noticed with an observer even before a size event', () => {
  const { main, buffer, room, doc } = harness();
  assert.equal(main.copies, 1);
  doc.defaultView.devicePixelRatio = 1.5;
  room.render(quiet);
  assert.deepEqual([main.width, main.height, buffer.width, buffer.height], [480, 450, 480, 450]);
  assert.deepEqual(main.transforms.at(-1), [1.5, 0, 0, 1.5, 0, 0]);
  assert.equal(main.copies, 2);
  room.render(quiet);
  assert.equal(main.copies, 2);
});

test('a failed draw may not seal a quiet signature before the next successful frame', () => {
  const { main, room } = harness();
  main.failCopy = true;
  try { room.render({ ...quiet, finish: true }); } catch (error) {
    assert.match(error.message, /one failed paint/);
  }
  assert.equal(main.gradient(greenPodium), undefined);
  main.failCopy = false;
  room.render({ ...quiet, finish: true });
  assert.equal(main.copies, 3);
  assert.ok(main.gradient(greenPodium));
  room.render({ ...quiet, finish: true });
  assert.equal(main.copies, 3);
});

test('a deliberate podium cut rebuilds one backplate, never repaints static guide by clock, and returns exact canonical pose',()=>{
 const {main,buffer,room}=harness();
 const crowd=structuredClone(main.frame), back=buffer.direct;
 const initial=main.copies, scale=main.transforms.length;
 room.render({...quiet,viewpoint:'audience'});
 assert.equal(main.copies,initial);
 room.render({...quiet,viewpoint:'podium'});
 assert.equal(main.copies,initial+1);
 assert.equal(buffer.direct,back+1);
 assert.equal(main.transforms.length,scale,'same-size camera cut must not reset visible resolution');
 assert.notDeepEqual(main.frame,crowd);
 const podium=structuredClone(main.frame);
 for(let i=0;i<32;i++)room.render({...quiet,pulse:i/32,viewpoint:'podium'});
 assert.equal(main.copies,initial+1);assert.equal(buffer.direct,back+1);
 assert.deepEqual(main.frame,podium);
 room.render({...quiet,viewpoint:'audience'});
 assert.equal(main.copies,initial+2);assert.equal(buffer.direct,back+2);
 assert.deepEqual(main.frame,crowd);
 room.render({...quiet,viewpoint:'some-other-coordinates'});assert.equal(main.copies,initial+2);
});


const expanded = { left:-24, top:-24, right:344, bottom:592 };
const moving = phase => ({ ...quiet, running:true, pulse:phase, groupA:phase, viewpoint:'podium' });

test('confirmed distant running stage defers only Canvas copies; reveal paints exactly the latest state',()=>{
 const current=harness({withIntersection:true}),baseline=harness();
 assert.equal(current.margin(),'24px');
 current.room.render(moving(.15));baseline.room.render(moving(.15));
 const blits=current.main.copies;
 current.intersection(0,650,expanded);
 const latest=moving(.83);
 for(let i=0;i<240;i++)current.room.render(moving(i/240));
 current.room.render(latest);
 assert.equal(current.main.copies,blits);
 baseline.room.render(latest);
 current.intersection(0,120,expanded,true);
 assert.equal(current.main.copies,blits+1);
 assert.deepEqual(current.main.frame,baseline.main.frame);
 current.intersection(0,120,expanded,true);
 assert.equal(current.main.copies,blits+1,'viewport reentry does not repeatedly repaint the unchanged latest state');
 current.room.render(moving(.88));
 assert.equal(current.main.copies,blits+2,'visible running stage still renders every submitted distinct dynamic state');
 current.room.dispose();assert.equal(current.intersectionClosed(),true);
});

test('no optimization without settled sizing, valid separated viewport data, and normal motion',()=>{
 const h=harness({withIntersection:true});
 h.room.render(moving(.2));
 for(const [l,t,r,inside,b] of [[0,592,expanded,false],[0,650,null,false],[0,650,expanded,true],
                                [0,650,expanded,false,{width:0,height:0}],[0,650,expanded,false,{width:319,height:300}]]){
  const count=h.main.copies;
  h.intersection(l,t,r,inside,b);h.room.render(moving(.3));
  assert.equal(h.main.copies,count+1,'borderline, unsupported or stale dimensions fail open');
 }
 h.intersection(0,650,expanded);const count=h.main.copies;
 h.room.render({...moving(.8),reducedMotion:true});
 assert.equal(h.main.copies,count+1);
 h.room.render(moving(.3));assert.equal(h.main.copies,count+1);
 const seen=h.reobserves();
 h.resize(320,310);assert.ok(h.reobserves()>seen);
 h.room.render(moving(.4));assert.equal(h.main.copies,count+3,'size/reveal dirtiness permits repaint before fresh proof');
 const noResize=harness({withObserver:false,withIntersection:true});const old=noResize.main.copies;
 noResize.intersection(0,650,expanded);noResize.room.render(moving(.2));assert.equal(noResize.main.copies,old+1);
});

test('a stop or context restoration offscreen updates the still camera; no stale dynamic paint on reveal',()=>{
 const h=harness({withIntersection:true});
 h.room.render(moving(.6));h.intersection(0,650,expanded);
 h.room.render(moving(.8));
 const n=h.main.copies;
 h.room.render({...quiet,finish:true,viewpoint:'podium'});assert.equal(h.main.copies,n+1);
 assert.equal(h.main.gradient(batonTip),undefined);
 h.intersection(0,80,expanded,true);assert.equal(h.main.copies,n+1);
 h.room.render(moving(.7));h.intersection(0,650,expanded);h.main.lose();h.room.render(moving(.2));
 const lost=h.main.copies;
 h.main.restore();assert.equal(h.main.copies,lost+1);
 h.room.render(moving(.45));assert.equal(h.main.copies,lost+1);
 h.intersection(0,80,expanded,true);assert.equal(h.main.copies,lost+2);
});
