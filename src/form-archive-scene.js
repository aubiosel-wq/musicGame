import { END_TICK, beats } from './form-archive-model.js';

const camera = [6.5, 6.1, -18];
const dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0);
const minus = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normal = (a) => a.map((v) => v / Math.hypot(...a));
const f = normal(camera.map((v) => -v));
const right = normal(cross([0, 1, 0], f));
const up = cross(f, right);
const world = (tick, y, z) => [(tick - 24) * .33, y, z];
const shades = ['#527d83', '#8c72a4', '#ae7e5b', '#698268', '#984e70', '#7277a6'];

function projector(w, h) {
  const zoom = Math.min(w / 19.6, h / 10.65) * Math.hypot(...camera);
  return (v) => {
    const rel = minus(v, camera);
    const d = dot(rel, f);
    return [w * .5 + zoom * dot(rel, right) / d, h * .54 - zoom * dot(rel, up) / d];
  };
}

function line(ctx, points, color, width = 1) {
  ctx.beginPath(); ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}

function poly(ctx, points, fill, outline) {
  ctx.beginPath(); ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if (outline) { ctx.strokeStyle = outline; ctx.lineWidth = .75; ctx.stroke(); }
}

function geometry(ctx, project, w, h) {
  const gradient = ctx.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, '#1a1826');
  gradient.addColorStop(.5, '#3a2c47');
  gradient.addColorStop(1, '#1b2233');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  const light = ctx.createRadialGradient(w * .47, h * .38, 0, w * .47, h * .38, w * .60);
  light.addColorStop(0, '#b26b5b35');
  light.addColorStop(1, '#331e3600');
  ctx.fillStyle = light; ctx.fillRect(0, 0, w, h);
  const floor = (t, z) => world(t, -1.15, z);
  poly(ctx, [floor(-1, -2), floor(49, -2), floor(49, 4.1), floor(-1, 4.1)].map(project), '#292a3f', '#876986');
  for (let i = 0; i < END_TICK; i += 4) {
    const lamp = project(world(i + 2, -.98, -1.85));
    ctx.fillStyle = '#ffd3a47a';
    ctx.fillRect(lamp[0] - 1.6, lamp[1] - 1.6, 3.2, 3.2);
    poly(ctx, [world(i, -1.12, 4), world(i + 3.92, -1.12, 4), world(i + 3.92, 2.75, 4), world(i, 2.75, 4)].map(project),
      i % 8 === 0 ? '#48384d' : '#3d3147', '#746078');
    for (const shelf of [-.32, .41, 1.14, 1.87]) {
      line(ctx, [world(i + .18, shelf, 3.98), world(i + 3.78, shelf, 3.98)].map(project), '#89708073');
      for (let j = 0; j < 5; j++) {
        const x = i + .27 + j * .6;
        const book = .24 + ((i + j * 3) % 7) * .047;
        poly(ctx, [world(x, shelf, 3.95), world(x + .33, shelf, 3.95), world(x + .33, shelf + book, 3.95), world(x, shelf + book, 3.95)].map(project),
          ['#75606e', '#6c687d', '#69617f', '#927568', '#6b7781'][j]);
      }
    }
  }
  for (let i = 0; i <= END_TICK; i += 2) {
    const major = i % 8 === 0;
    line(ctx, [floor(i, -2), floor(i, 4)].map(project), major ? '#9e809db0' : '#ab98bc49', major ? 1.2 : .7);
    if (major) {
      const arch = [[-1.9, -1.14], [-1.9, 1.35], [-1.12, 2.35], [.8, 2.78], [2.7, 2.35], [3.8, 1.35], [3.8, -1.14]];
      line(ctx, arch.map(([z, y]) => project(world(i, y, z))), '#a694ae83', 1.2);
      const point = project(world(i, -1.23, -2.2));
      ctx.fillStyle = '#efd5c4'; ctx.font = '700 ' + Math.max(10, Math.round(w * .014)) + 'px monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(beats(i), ...point);
    }
  }
  line(ctx, [floor(0, -.55), floor(END_TICK, -.55)].map(project), '#ecd0adac', 1.9);
  for (const z of [-1.45, 2.1]) line(ctx, [floor(0, z), floor(END_TICK, z)].map(project), '#bd9b9463', 1.3);
}

function marker(ctx, project, tick, color, depth, h = 2.2) {
  const p = [world(tick, -1.12, depth), world(tick, -1.12, depth + 1.8),
    world(tick, h - .55, depth + 1.8), world(tick, h - .55, depth)].map(project);
  poly(ctx, p, color + '2b', color + 'd8');
  line(ctx, [p[0], p[3]], color, 2.15);
}
export function mountArchive(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const base = document.createElement('canvas');
  const bg = base.getContext('2d', { alpha: false });
  if (!ctx || !bg) return { available: false, render() {}, pick() { return null; }, dispose() {} };
  let state = {};
  let width = 0, height = 0, density = 0, project;
  function draw() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!rect.width || !rect.height) return;
    if (rect.width !== width || rect.height !== height || density !== dpr) {
      width = rect.width; height = rect.height; density = dpr;
      canvas.width = base.width = Math.max(1, Math.round(width * dpr));
      canvas.height = base.height = Math.max(1, Math.round(height * dpr));
      project = projector(width, height);
      bg.setTransform(dpr, 0, 0, dpr, 0, 0);
      geometry(bg, project, width, height);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const { at, end, label } of state.reference ?? []) {
      const dist = Math.min(2.4, (end - at) * .39);
      if (at) marker(ctx, project, at, '#ffca95', .8, 2.4);
      const pos = project(world(at + dist, 2.2, 2.7));
      ctx.fillStyle = '#ffdaaf'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 ' + Math.max(12, Math.round(width * .021)) + 'px monospace';
      ctx.fillText(label, ...pos);
    }
    for (const { at, end, label } of state.sections ?? []) {
      const color = label ? shades[label.charCodeAt(0) - 65] : '#69728a';
      const mat = [world(at + .12, -1.09, -1.32), world(end - .12, -1.09, -1.32),
        world(end - .12, -1.09, -.61), world(at + .12, -1.09, -.61)].map(project);
      poly(ctx, mat, color + 'a4');
      if (at) marker(ctx, project, at, '#a8eee4', -1.12, 1);
      if (label) {
        const pos = project(world((at + end) / 2, -.57, -1.48));
        ctx.fillStyle = '#c2fff1'; ctx.font = '800 ' + Math.max(12, Math.round(width * .021)) + 'px monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, ...pos);
      }
    }
    if (!state.reduced && Number.isFinite(state.playhead)) marker(ctx, project, state.playhead, '#e3c4ef', -1.75, 1.1);
    if (Number.isFinite(state.cursor)) {
      const point = project(world(state.cursor, -1.05, -1.94));
      ctx.beginPath(); ctx.arc(...point, 4.2, 0, Math.PI * 2); ctx.fillStyle = '#fff2d4'; ctx.fill();
    }
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(draw) : null;
  if (observer) observer.observe(canvas); else window.addEventListener('resize', draw);
  draw();
  return {
    available: true,
    render(next) { state = next; draw(); },
    pick(x, y) {
      if (!project) return null;
      const rect = canvas.getBoundingClientRect();
      let distance = 40, tick = null;
      for (let i = 1; i < END_TICK; i++) {
        const point = project(world(i, -1.05, -1.94));
        const d = Math.hypot(x - rect.left - point[0], y - rect.top - point[1]);
        if (d < distance) { distance = d; tick = i; }
      }
      return tick;
    },
    dispose() { observer?.disconnect(); if (!observer) window.removeEventListener('resize', draw); },
  };
}
