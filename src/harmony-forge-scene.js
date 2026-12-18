import { PARTS, noteName } from './harmony-forge-model.js';

const X = [-5.1, -1.7, 1.7, 5.1];
const NEAR = 2.5;
const FAR = 9.5;
const altitude = (note) => .85 + (note - 36) * .124;
const point = (x, y, z) => [x, y, z];
const rings = (x, y, z, r, ratio = .72) => Array.from({ length: 22 }, (_, i) => {
  const a = Math.PI * 2 * i / 22;
  return point(x + r * Math.cos(a), y, z + r * ratio * Math.sin(a));
});

function camera(w, h) {
  const vertical = w / h < 1.65;
  const zoom = Math.min(w * 1.35, h * 2.77);
  const tilt = .20;
  const c = Math.cos(tilt), s = Math.sin(tilt);
  return ([x, y, z]) => {
    const dz = z + (vertical ? 18.8 : 19);
    const dy = y - 5.75;
    const depth = dz * c - dy * s;
    return [w / 2 + x * zoom / depth, h * .485 - (dy * c + dz * s) * zoom / depth, depth];
  };
}

function path(ctx, points, close, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  if (close) ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

function halo(ctx, x, y, r, color, alpha = '50') {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, color + alpha);
  glow.addColorStop(1, color + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function drawWorld(ctx, w, h, p) {
  const sky = ctx.createLinearGradient(0, 0, w, h);
  sky.addColorStop(0, '#181424');
  sky.addColorStop(.54, '#0c1922');
  sky.addColorStop(1, '#1c1a2c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  halo(ctx, w * .52, h * .35, Math.max(w, h) * .46, '#669e9c', '2c');
  const mesh = (pts, color, stroke) => path(ctx, pts.map(p), true, color, stroke);
  const line = (pts, stroke, thick) => path(ctx, pts.map(p), false, null, stroke, thick);
  mesh([point(-13, 0, 19), point(13, 0, 19), point(13, 11, 19), point(-13, 11, 19)], '#141c27', '#2a3a48');
  for (let col = -8; col <= 8; col++) {
    const x = col * 1.5, dr = Math.min(1, .28 + Math.abs(col) * .065);
    mesh([point(x - .45, .35, 18.8), point(x + .45, .35, 18.8),
      point(x + .45, 8.8 - Math.abs(col) * .19, 18.8), point(x - .45, 8.8 - Math.abs(col) * .19, 18.8)],
    col % 2 ? '#1a2c36' : '#242e3b', `rgba(124,156,161,${dr * .28})`);
    line([point(x, 1, 18.65), point(x, 7.3, 18.65)], '#8eb6b92c', 1);
  }
  const floor = ctx.createLinearGradient(0, h * .49, 0, h);
  floor.addColorStop(0, '#152832');
  floor.addColorStop(1, '#111720');
  mesh([point(-19, 0, -8), point(19, 0, -8), point(15, 0, 20), point(-15, 0, 20)], floor);
  for (let n = 0; n <= 12; n++) {
    const z = -5 + n * 2;
    line([point(-15, 0, z), point(15, 0, z)], n % 3 ? '#2a3947' : '#405360');
  }
  for (let x = -14; x <= 14; x += 2) line([point(x, 0, -7), point(x, 0, 20)], '#29404b');
  for (const side of [-1, 1]) {
    mesh([point(side * 10, 0, -4), point(side * 8.8, 0, 18), point(side * 8.8, 9, 18),
      point(side * 10, 11, -4)], '#1a1c29', '#3f3449');
    for (let d = 0; d < 4; d++) {
      const z = 2 + d * 4.6;
      line([point(side * 8.8, .1, z), point(side * 8.8, 8.6, z)], '#60737f', 2.4);
      line([point(side * 8.65, 3.4, z), point(side * 8.65, 6.9, z)], '#caa777', 1);
    }
  }
  for (const z of [17, 14, 11, 8, 5]) {
    const arch = [point(-8.6, 6.8, z), point(-5, 8.3, z), point(0, 8.65, z),
      point(5, 8.3, z), point(8.6, 6.8, z)];
    line(arch, '#283542', Math.max(1.5, w * .004));
    line(arch, '#706779', .75);
  }
  for (const [i, x] of X.entries()) {
    const color = PARTS[i].color;
    mesh([point(x - .74, .025, NEAR), point(x + .74, .025, NEAR),
      point(x + .74, .025, FAR), point(x - .74, .025, FAR)], color + '0c', color + '37');
    mesh(rings(x, .13, FAR, .80), '#1d303a', color + '4d');
    mesh(rings(x, .15, NEAR, .97), '#1d2634', color + '61');
    mesh(rings(x, .17, NEAR, .64), '#283342', color + '5e');
    for (const z of [NEAR, FAR]) {
      line([point(x, .1, z), point(x, 6.25, z)], color + (z === NEAR ? '70' : '35'));
      for (const midi of [36, 48, 60, 72]) {
        line([point(x - .21, altitude(midi), z), point(x + .21, altitude(midi), z)], color + '56');
      }
    }
  }
  const shade = ctx.createRadialGradient(w / 2, h * .43, h * .13, w / 2, h * .43, Math.max(w, h) * .66);
  shade.addColorStop(0, '#05081400');
  shade.addColorStop(1, '#050814af');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
}

function spark(ctx, [x, y], r, color, voiced, source) {
  halo(ctx, x, y, r * 3.4, color, voiced ? '9d' : '41');
  const points = [[x, y - r], [x + r * .78, y], [x, y + r], [x - r * .78, y]];
  path(ctx, points, true, source ? '#14212b' : color, color, voiced ? 2.4 : 1);
  if (!source) path(ctx, [[x, y - r * .72], [x + r * .37, y], [x, y + r * .18], [x - r * .41, y]],
    true, '#241b36', null);
}

export function mountHarmonyForge(canvas, onSelect = () => {}) {
  let ctx;
  try { ctx = canvas?.getContext?.('2d', { alpha: false }); } catch { /* controls remain usable */ }
  if (!ctx) {
    if (canvas?.dataset) canvas.dataset.forgeRenderer = 'unavailable';
    return { render() {}, dispose() {} };
  }
  canvas.dataset.forgeRenderer = 'perspective';
  let current;
  let targets = [];
  let disposed = false;
  let oldWidth, oldHeight, oldRatio, p;
  let background;
  try { background = canvas.ownerDocument.createElement('canvas'); } catch { /* draw directly instead */ }
  const layer = background?.getContext('2d', { alpha: false });
  const browser = canvas.ownerDocument.defaultView;
  const draw = () => {
    if (!current || disposed) return;
    const { source, draft, choices, active, played } = current;
    const box = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(box.width)), h = Math.max(1, Math.round(box.height));
    const ratio = Math.min(browser.devicePixelRatio || 1, 2, 1640 / w);
    if (w !== oldWidth || h !== oldHeight || ratio !== oldRatio) {
      oldWidth = w; oldHeight = h; oldRatio = ratio;
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      p = camera(w, h);
      if (layer) {
        background.width = canvas.width; background.height = canvas.height;
        layer.setTransform(ratio, 0, 0, ratio, 0, 0);
        drawWorld(layer, w, h, p);
      }
    }
    if (layer) ctx.drawImage(background, 0, 0, w, h);
    else drawWorld(ctx, w, h, p);
    const labelSize = Math.round(Math.min(15, Math.max(10, w / 49)));
    const label = (text, x, y, color) => {
      ctx.font = `700 ${labelSize}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const width = ctx.measureText(text).width + 8;
      ctx.fillStyle = '#0e1824e8';
      ctx.fillRect(x - width / 2, y - labelSize * .70, width, labelSize * 1.42);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    };
    targets = [];
    for (let i = 0; i < X.length; i++) {
      const x = X[i];
      const { color, short } = PARTS[i];
      const a = p(point(x, altitude(source[i]), FAR));
      const b = p(point(x, altitude(draft[i]), NEAR));
      const r = Math.max(4.5, w * .012);
      const joint = p(point(x, (altitude(source[i]) + altitude(draft[i])) / 2, (NEAR + FAR) / 2));
      path(ctx, [a, joint, b], false, null, (source[i] === draft[i] ? color : '#f0c48d') + (active === i ? 'd0' : '80'),
        active === i ? 2 : 1);
      spark(ctx, a, r * .63, color, played === 'source', true);
      label(noteName(source[i]), a[0], a[1] - r - 4, color);
      for (const note of choices[i]) {
        const position = p(point(x, altitude(note), NEAR));
        targets.push({ i, note, position });
        if (note !== draft[i]) path(ctx, [[position[0] - r * .55, position[1]], [position[0] + r * .55, position[1]]],
          false, null, color + (active === i ? '95' : '45'), 1.2);
      }
      spark(ctx, b, r, color, played === 'draft', false);
      label(short + ' ' + noteName(draft[i]), b[0], b[1] + r + 8, color);
    }
  };
  const pick = (event) => {
    const box = canvas.getBoundingClientRect();
    const x = event.clientX - box.left, y = event.clientY - box.top;
    const candidate = targets.map((item) => ({ ...item, distance: Math.hypot(x - item.position[0], y - item.position[1]) }))
      .sort((a, b) => a.distance - b.distance)[0];
    if (candidate?.distance <= 16) onSelect(candidate.i, candidate.note);
  };
  let observer;
  if (browser.ResizeObserver) {
    observer = new browser.ResizeObserver(draw);
    observer.observe(canvas);
  } else browser.addEventListener('resize', draw);
  canvas.addEventListener('pointerup', pick);
  return {
    render(state) { current = state; draw(); },
    dispose() {
      disposed = true;
      observer?.disconnect();
      if (!observer) browser.removeEventListener('resize', draw);
      canvas.removeEventListener('pointerup', pick);
    },
  };
}
