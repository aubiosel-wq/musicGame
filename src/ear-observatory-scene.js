import { GRID, pitchName } from './ear-observatory-model.js';

const camera = [3.7, 3.4, -13.6];
const scale = (a, n) => a.map((v) => v * n);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => scale(a, 1 / Math.hypot(...a));
const forward = norm(camera.map((value) => -value));
const right = norm(cross([0, 1, 0], forward));
const up = cross(forward, right);
const mid = (GRID.min + GRID.max) / 2;
const world = (at, pitch, depth = 0) => [(at - 8) * .69, (pitch - mid) * .257, depth];

function makeProject(width, height) {
  const zoom = Math.min(width / 13.75, height / 7.45) * Math.hypot(...camera);
  return (value) => {
    const point = sub(value, camera);
    const d = dot(point, forward);
    return [width * .5 + zoom * dot(point, right) / d, height * .49 - zoom * dot(point, up) / d];
  };
}

function line(ctx, points, stroke, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
}

function shape(ctx, points, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = .85; ctx.stroke(); }
}

const mineColor = ['#beffec', '#518f9a', '#367786', '#e4fff5'];
const referenceColor = ['#ffdeb1', '#be8058', '#77465c', '#ffead4'];
const markerColor = ['#e1dcff', '#8980c8', '#655299', '#e4e3ff'];

function beam(ctx, project, at, pitch, length, depth, color, small = false) {
  const left = at + .065;
  const right = at + (small ? .35 : length - .055);
  const radius = small ? .21 : .43;
  const pts = [
    world(left, pitch - radius, depth), world(right, pitch - radius, depth),
    world(right, pitch + radius, depth), world(left, pitch + radius, depth),
    world(left, pitch - radius, depth + .33), world(right, pitch - radius, depth + .33),
    world(right, pitch + radius, depth + .33), world(left, pitch + radius, depth + .33),
  ].map(project);
  shape(ctx, [pts[1], pts[5], pts[6], pts[2]], color[2], color[3]);
  shape(ctx, [pts[3], pts[2], pts[6], pts[7]], color[1], color[3]);
  shape(ctx, pts.slice(0, 4), color[0], color[3]);
}

function backdrop(ctx, width, height, project) {
  const mist = ctx.createLinearGradient(0, 0, width, height);
  mist.addColorStop(0, '#0d1728');
  mist.addColorStop(.52, '#203353');
  mist.addColorStop(1, '#121c34');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(width * .53, height * .46, 0, width * .53, height * .46, width * .55);
  glow.addColorStop(0, '#668cc52d');
  glow.addColorStop(1, '#131a3900');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 76; i++) {
    const x = ((i * 61 + 7) % 113) / 113 * width;
    const y = ((i * 47 + 27) % 137) / 137 * height;
    ctx.fillStyle = i % 11 === 0 ? '#e6daf090' : '#b9d0ee29';
    ctx.fillRect(x, y, i % 11 === 0 ? 2 : 1, i % 11 === 0 ? 2 : 1);
  }
  const floor = GRID.min - 1.4;
  shape(ctx, [world(-.4, floor, -1.8), world(16.3, floor, -1.8), world(16.3, floor, 3.7), world(-.4, floor, 3.7)].map(project), '#1b2d49', '#5c7896');
  for (let at = 0; at <= GRID.length; at++) {
    line(ctx, [world(at, floor, 3.7), world(at, floor, -1.8)].map(project), '#6c89a434');
    line(ctx, [world(at, floor, .24), world(at, GRID.max + 1, .24)].map(project),
      at % 8 === 0 ? '#bdc7ef71' : at % 2 === 0 ? '#7996b565' : '#7284a13d',
      at % 8 === 0 ? 1.3 : .85);
  }
  for (let p = GRID.min; p <= GRID.max; p++) {
    const strong = p % 12 === 0;
    line(ctx, [world(0, p, .24), world(16, p, .24)].map(project), strong ? '#9fbadd78' : '#8aa8c442', strong ? 1.2 : .8);
    if (p % 12 === 0 || p === GRID.min || p === GRID.max) {
      const labelPos = project(world(-.4, p, .24));
      ctx.fillStyle = strong ? '#d6e9ff' : '#abc4e0';
      ctx.font = '700 ' + Math.round(Math.max(10, width * .015)) + 'px monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(pitchName(p), ...labelPos);
    }
  }
  for (const at of [0, 2, 4, 6, 8, 10, 12, 14]) {
    const label = project(world(at + .36, floor - .1, -1.1));
    ctx.fillStyle = at % 8 === 0 ? '#d3e9ff' : '#aebed3';
    ctx.font = '700 ' + Math.round(Math.max(10, width * .013)) + 'px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String((at / 2) % 4 + 1), ...label);
  }
}

export function mountObservatory(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return { available: false, render() {}, pick() { return null; }, dispose() {} };
  const base = document.createElement('canvas');
  const bctx = base.getContext('2d', { alpha: false });
  let width = 0, height = 0, ratio = 0, project, current = {};
  function draw() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (width !== rect.width || height !== rect.height || ratio !== dpr) {
      width = rect.width; height = rect.height; ratio = dpr;
      canvas.width = base.width = Math.max(1, Math.round(width * dpr));
      canvas.height = base.height = Math.max(1, Math.round(height * dpr));
      project = makeProject(width, height);
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      backdrop(bctx, width, height, project);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { notes = [], reference = [], cursor, playhead, reducedMotion } = current;
    if (Number.isFinite(playhead) && !reducedMotion) {
      line(ctx, [world(playhead, GRID.min - .9, .13), world(playhead, GRID.max + .67, .13)].map(project), '#c7edff94', 1.4);
    }
    for (const event of reference) beam(ctx, project, event.at, event.pitch, event.length, .7, referenceColor);
    for (const event of notes) beam(ctx, project, event.at, event.pitch, event.length, -.23, mineColor);
    if (cursor) {
      line(ctx, [world(cursor.at, GRID.min - .85, .1), world(cursor.at, cursor.pitch, .1)].map(project), '#e2d8ff90', 1.4);
      beam(ctx, project, cursor.at, cursor.pitch, .3, -.49, markerColor, true);
    }
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(draw) : null;
  if (observer) observer.observe(canvas);
  else window.addEventListener('resize', draw);
  draw();
  return {
    available: true,
    render(state) { current = state; draw(); },
    pick(clientX, clientY) {
      if (!project) return null;
      const { left, top } = canvas.getBoundingClientRect();
      let best, distance = 25;
      for (let at = 0; at < GRID.length; at++) for (let pitch = GRID.min; pitch <= GRID.max; pitch++) {
        const point = project(world(at + .25, pitch));
        const d = Math.hypot(point[0] - clientX + left, point[1] - clientY + top);
        if (d < distance) { distance = d; best = { at, pitch }; }
      }
      return best ?? null;
    },
    dispose() { observer?.disconnect(); if (!observer) window.removeEventListener('resize', draw); },
  };
}
