// An actual perspective scene, drawn with Canvas2D so WebGL is not a prerequisite.
// World coordinates are x (left/right), y (height), and z (away from the podium).
const PALETTE = {
  shell: ['#151925', '#1b2030', '#101420'],
  riser: ['#3b3034', '#271e23', '#483a3c'],
  brass: ['#b58b5c', '#7c533c', '#e1ba83'],
  desk: ['#38404b', '#191d27', '#505b66'],
  coat: ['#32343e', '#1d1f2a', '#494954'],
  skin: ['#b48f7e', '#735a59', '#d0a48c'],
};
const ENSEMBLES = [
  { label: 'A', x: -4.2, z: 11, count: 3, glow: '198,255,181', metal: ['#8bab87', '#45604f', '#c5eaba'] },
  { label: 'B', x: 4.2, z: 11, count: 2, glow: '192,172,255', metal: ['#9a83c4', '#4f476e', '#dfcbfb'] },
];
const TAU = Math.PI * 2;
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const v = (x, y, z) => [x, y, z];
const lerp = (a, b, t) => a + (b - a) * t;
const average = (values) => values.reduce((sum, val) => sum + val, 0) / values.length;

function geometry() {
  const faces = [];
  const face = (points, color, outline) => faces.push({ points, color, outline });
  const slab = (x, y, z, w, d, color, outline) => face([
    v(x - w / 2, y, z - d / 2), v(x + w / 2, y, z - d / 2),
    v(x + w / 2, y, z + d / 2), v(x - w / 2, y, z + d / 2),
  ], color, outline);
  const box = (x, y, z, w, h, d, [top, front, side], outline) => {
    const l = x - w / 2, r = x + w / 2, n = z - d / 2, f = z + d / 2, t = y + h;
    face([v(l, t, n), v(r, t, n), v(r, t, f), v(l, t, f)], top, outline);
    face([v(l, y, n), v(r, y, n), v(r, t, n), v(l, t, n)], front, outline);
    if (x > 0) face([v(l, y, n), v(l, t, n), v(l, t, f), v(l, y, f)], side, outline);
    if (x < 0) face([v(r, y, n), v(r, t, n), v(r, t, f), v(r, y, f)], side, outline);
  };
  const cylinder = (x, y, z, r, h, [top, front, side], segments = 14, oval = 1) => {
    const at = (angle, height) => v(x + Math.cos(angle) * r, height, z + Math.sin(angle) * r * oval);
    const ring = Array.from({ length: segments }, (_, i) => i * TAU / segments);
    for (let i = 0; i < segments; i++) {
      const a = ring[i], b = a + TAU / segments;
      if (Math.sin((a + b) / 2) * (z + 15) + Math.cos((a + b) / 2) * x > 0) continue;
      face([at(a, y), at(b, y), at(b, y + h), at(a, y + h)], i % 3 ? front : side);
    }
    face(ring.map((angle) => at(angle, y + h)), top);
  };

  // Backdrop is kept out of the painter's sorter; depth-varying architecture is not.
  const stageW = 20, stageD = 13, stageZ = 13.5;
  for (let i = 0; i < 14; i++) {
    for (let j = 0; j < 2; j++) {
      const width = stageW / 14;
      const tone = 34 + (i * 7 + j * 13) % 11;
      slab(-stageW / 2 + (i + .5) * width, .66, stageZ + (j - .5) * stageD / 2,
        width - .026, stageD / 2 - .018, `rgb(${tone + 15},${tone + 4},${tone + 2})`);
    }
  }
  face([v(-10, 0, 7), v(10, 0, 7), v(10, .66, 7), v(-10, .66, 7)], '#38282d');
  face([v(-10, .57, 6.97), v(10, .57, 6.97), v(10, .66, 6.97), v(-10, .66, 6.97)], '#b18a66');
  for (let i = 0; i < 3; i++) {
    box(0, 0, 6.7 - i * .48, 3.75 + i * .45, .56 - i * .15, .51, PALETTE.riser);
  }
  for (let i = 0; i < 12; i++) {
    const x = (i - 5.5) * 1.62;
    box(x, .7, 20.05, 1.33, 7.6 + (6 - Math.abs(i - 5.5)) * .12, .55,
      ['#3a3643', i % 3 === 0 ? '#41323a' : '#312831', '#77616b']);
    for (let j = 0; j < 4; j++) {
      box(x - .46 + j * .29, .9, 19.72, .041, 6.9, .11, ['#6f5455', '#60454a', '#8b6e60']);
    }
    box(x, 3.1, 19.48, .075, 2.35, .055, ['#dab88a', '#986e5d', '#ad8d71']);
    box(x, 7.38, 19.63, 1.19, .05, .16, ['#7a5d63', '#5c414b', '#886d68']);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = (i + 1) * 4.2;
      const x = side * (11.9 - i * .36);
      box(x, 0, z, .38, 9.8, .78, PALETTE.shell);
      box(x - side * .22, 2.2, z, .055, 3.15, .11, ['#f1bd90', '#a76b51', '#bd8b73']);
    }
    // Near-field seating, split by the aisle to the podium.
    for (let row = 0; row < 4; row++) {
      const z = -.5 + row * 1.8;
      for (let place = 0; place < 5; place++) {
        const x = side * (3.2 + place * 1.28 + row * .2);
        const tone = 15 + (row * 11 + place * 3) % 9;
        box(x, .03, z, 1.03, .37, .95, ['#25222b', '#161520', '#292632']);
        box(x, .24, z + .4, 1.03, .78, .23, [
          `rgb(${tone + 15},${tone + 6},${tone + 16})`,
          `rgb(${tone + 10},${tone + 4},${tone + 11})`, '#201e26',
        ]);
      }
    }
  }
  // Readable silhouettes, seated behind the percussion banks.
  for (const { label, x, z, count, metal } of ENSEMBLES) {
    cylinder(x, .69, z + .8, 3.14, .23, ['#5b4546', '#372b34', '#473a3c'], 16, .70);
    cylinder(x, .92, z + .8, 3.15, .035, ['#877271', '#85666b', '#9a7774'], 16, .70);
    for (let i = 0; i < count; i++) {
      const ox = x + (i - (count - 1) / 2) * 1.54;
      const oz = z + 1.5 + Math.abs(ox - x) * .28;
      box(ox, .97, oz, .81, .65, .66, PALETTE.coat);
      box(ox, 1.54, oz - .05, .72, .68, .51, PALETTE.coat);
      face([v(ox - .44, 1.60, oz - .39), v(ox - .24, 2.17, oz - .32),
        v(ox + .25, 2.17, oz - .32), v(ox + .44, 1.60, oz - .39)], '#363541', '#514451');
      face([v(ox - .18, 2.16, oz - .33), v(ox, 1.86, oz - .37),
        v(ox + .18, 2.16, oz - .33)], '#b99385');
      for (const sign of [-1, 1]) {
        face([v(ox + sign * .35, 2.01, oz - .34), v(ox + sign * .26, 1.72, oz - .94),
          v(ox + sign * .48, 1.70, oz - .97), v(ox + sign * .51, 1.89, oz - .46)], '#3a3947', '#554550');
      }
      cylinder(ox, 2.18, oz - .08, .25, .39, PALETTE.skin, 8, .86);
      cylinder(ox, 2.48, oz - .08, .263, .14, ['#26242b', '#211e26', '#332b30'], 8, .86);
      box(ox, 1.25, oz - .73, .50, .50, .106, PALETTE.desk);
      const iz = oz - 1.14;
      if (label === 'A') {
        // Wooden bars and resonator frame: a different silhouette, not just a tint.
        for (const leg of [-.42, .42]) box(ox + leg, .96, iz, .075, .48, .38, PALETTE.desk);
        box(ox, 1.39, iz, 1.24, .24, .51, metal);
        box(ox, 1.49, iz - .268, 1.15, .057, .024, PALETTE.brass);
        for (let bar = 0; bar < 5; bar++) {
          box(ox + (bar - 2) * .23, 1.63, iz, .20, .078, .64 - bar * .061,
            bar % 2 ? ['#e1bd8a', '#936345', '#bf8d60'] : ['#cfa977', '#784f3b', '#ae7c55']);
        }
      } else {
        // Suspended metal plate, frame, and clapper visible even in a quiet room.
        for (const leg of [-.51, .51]) box(ox + leg, .96, iz, .06, 1.05, .15, PALETTE.brass);
        box(ox, 2, iz, 1.12, .055, .10, PALETTE.brass);
        for (const cord of [-.25, .25]) box(ox + cord, 1.78, iz - .05, .028, .22, .035, PALETTE.brass);
        const disc = (r, depth) => Array.from({ length: 16 }, (_, n) => {
          const a = n * TAU / 16;
          return v(ox + Math.cos(a) * r, 1.48 + Math.sin(a) * r, iz - depth);
        });
        face(disc(.39, .076), '#7d689f', '#ddc9f4');
        face(disc(.32, .083), '#a78bc8', '#b9a1d8');
        face(disc(.073, .089), '#dcc4ed');
      }
    }
  }
  const podiumZ = 2;
  cylinder(0, 0, podiumZ, 2.11, .24, ['#473c45', '#241b2a', '#4a3945'], 16, .78);
  cylinder(0, .23, podiumZ, 2.06, .037, ['#664d4e', '#705255', '#886968'], 16, .78);
  cylinder(0, .27, podiumZ, 1.94, .19, PALETTE.riser, 16, .78);
  box(0, .43, podiumZ + .55, .16, 1.45, .26, PALETTE.desk);
  box(0, 1.78, podiumZ + .45, 1.63, .22, .73, PALETTE.desk);
  face([v(-.66, 2.01, podiumZ + .17), v(.66, 2.01, podiumZ + .17),
    v(.64, 2.15, podiumZ + .76), v(-.64, 2.15, podiumZ + .76)], '#8f8180', '#c5a793');
  return faces;
}

function camera(width, height, viewpoint) {
  const vertical = width / height < 1.75;
  const x0 = width / 2;
  const y0 = height * (vertical ? .47 : .50);
  const zoom = Math.min(width / (vertical ? 23.5 : 25), height / 11.9) * 27;
  const pitch = vertical ? .153 : .155;
  const podium = viewpoint === 'podium';
  const eyeHeight = (vertical ? 5.65 : 5.4) - (podium ? .42 : 0);
  const eyeDistance = (vertical ? 17.8 : 16.9) - (podium ? 2.05 : 0);
  const c = Math.cos(pitch), s = Math.sin(pitch);
  return ([x, y, z]) => {
    const yRel = y - eyeHeight;
    const zRel = z + eyeDistance;
    const depth = c * zRel - s * yRel;
    return [x0 + zoom * x / depth, y0 - zoom * (c * yRel + s * zRel) / depth, depth];
  };
}

function polygon(ctx, points, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = .7; ctx.stroke(); }
}

function line(ctx, a, b, color, width = 1) {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function radial(ctx, x, y, r, center, edge) {
  const fill = ctx.createRadialGradient(x, y, 0, x, y, r);
  fill.addColorStop(0, center);
  fill.addColorStop(1, edge);
  ctx.fillStyle = fill;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function background(ctx, w, h, project, faces, viewpoint) {
  const fill = ctx.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, '#060815');
  fill.addColorStop(.39, '#24202e');
  fill.addColorStop(.72, '#483234');
  fill.addColorStop(1, '#191923');
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, w, h);
  // Aperture and architectural floor reflection.
  radial(ctx, w / 2, h * .38, w * .34, '#b57a582c', '#b57a5800');
  const world = (points, color, outline) => polygon(ctx, points.map(project), color, outline);
  world([v(-15, -.05, -3), v(15, -.05, -3), v(13, -.05, 20), v(-13, -.05, 20)], '#242232');
  for (const sign of [-1, 1]) {
    world([v(sign * 15, 0, -2), v(sign * 11, 0, 21), v(sign * 11, 9, 21), v(sign * 15, 11, -2)],
      '#151622', '#332c39');
    world([v(0, 0, -3), v(sign * 1.6, 0, -3), v(sign * 1.5, 0, 6.4), v(0, 0, 6.6)],
      '#312937', '#493849');
  }
  for (let i = 0; i < 8; i++) {
    const z = 3.5 + i * 2.7;
    const outer = 13.25 - i * .38;
    const pts = [v(-outer, 6.6, z), v(-outer * .64, 8.5, z), v(0, 9.15, z), v(outer * .64, 8.5, z), v(outer, 6.6, z)];
    for (let j = 0; j < pts.length - 1; j++) {
      line(ctx, project(pts[j]), project(pts[j + 1]), '#342a37', Math.max(2, w * (.008 - i * .0006)));
      line(ctx, project(pts[j]), project(pts[j + 1]), '#5c4650', .65);
    }
  }
  const projected = faces.map((f) => {
    const points = f.points.map(project);
    return { ...f, points, depth: average(points.map((p) => p[2])) };
  }).sort((a, b) => b.depth - a.depth);
  for (const { points, color, outline } of projected) polygon(ctx, points, color, outline);

  for (let i = 0; i < 13; i++) {
    const l = project(v((i - 6) * 1.42, .24, 6.98));
    radial(ctx, l[0], l[1], 4 + w * .012, '#e5bb8258', '#f0a15200');
    line(ctx, l, [l[0] + w * .0028, l[1]], '#d3a46e', 1);
  }
  const shade = ctx.createRadialGradient(w / 2, h * .44, h * .14, w / 2, h * .43, Math.max(w, h) * .58);
  shade.addColorStop(0, '#03051000');
  shade.addColorStop(1, '#030510a8');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
  // A steady practical on the podium desk: it is not a beat or voice light.
  if (viewpoint === 'podium') {
    line(ctx, project(v(-.60, 2.04, 2.19)), project(v(.60, 2.04, 2.19)), '#f8d7a1', Math.max(1.25, w * .00135));
  }
  // Fixed section plaques map the world objects to the accessible control labels.
  for (const { label, x, z, glow } of ENSEMBLES) {
    const p = project(v(x, .91, z - 1.44));
    const font = Math.round(clamp(w * .015, 10, 15));
    const r = font * .72;
    ctx.strokeStyle = rgba(glow, .78);
    ctx.fillStyle = '#171521';
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (label === 'A') ctx.arc(p[0], p[1], r, 0, TAU);
    else ctx.rect(p[0] - r, p[1] - r, r * 2, r * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rgba(glow, .96);
    ctx.font = `700 ${font}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, p[0], p[1] + .5);
  }
}

const energy = (value) => clamp(Number(value) || 0, 0, 1);
const PLAYER_HALO_THRESHOLD = .07;

// Reduced motion has three distinct looks per ensemble: off, light only,
// and light plus player halos. Preserve both existing thresholds exactly.
function stillEnsemble(value) {
  const amount = energy(value);
  return amount > PLAYER_HALO_THRESHOLD ? 2 : amount > 0 ? 1 : 0;
}
function lightEnsemble(ctx, project, width, info, intensity, still) {
  const amount = energy(intensity);
  const light = amount > 0 && still ? .72 : amount;
  const floor = project(v(info.x, .83, info.z + .12));
  const top = project(v(info.x * 1.08, 7.3, info.z + 2.8));
  const left = project(v(info.x - 2.9, 1.01, info.z + .4));
  const right = project(v(info.x + 2.9, 1.01, info.z + .4));
  const active = rgba(info.glow, .10 + light * .18);
  const beam = ctx.createLinearGradient(top[0], top[1], floor[0], floor[1]);
  beam.addColorStop(0, rgba(info.glow, .02 + light * .105));
  beam.addColorStop(.67, rgba(info.glow, .008 + light * .037));
  beam.addColorStop(1, rgba(info.glow, 0));
  polygon(ctx, [top, left, right], beam);
  radial(ctx, floor[0], floor[1] - width * .015, width * .088, active, rgba(info.glow, 0));
  radial(ctx, top[0], top[1], width * .018, rgba(info.glow, .36 + light * .28), rgba(info.glow, 0));
  const segments = 42;
  const ring = Array.from({ length: segments }, (_, i) => {
    const a = (i + 1) / segments * TAU;
    return project(v(info.x + 2.95 * Math.cos(a), .968, info.z + .8 + 2.07 * Math.sin(a)));
  });
  polygon(ctx, ring, null, rgba(info.glow, .19 + light * .47));
  if (amount > PLAYER_HALO_THRESHOLD) {
    for (let i = 0; i < info.count; i++) {
      const x = info.x + (i - (info.count - 1) / 2) * 1.54;
      const z = info.z + .38 + Math.abs(x - info.x) * .28;
      const p = project(v(x, 1.68, z));
      radial(ctx, p[0], p[1], width * .027, rgba(info.glow, .16 + light * .47), rgba(info.glow, 0));
      if (!still) {
        const tip = project(v(x + lerp(.3, .07, amount), 1.71 + .30 * (1 - amount), z + .32));
        line(ctx, project(v(x + .41, 2, z + .68)), tip, rgba(info.glow, .30 + light * .61), 1.65);
      }
    }
  }
}

const rgba = (rgb, alpha) => `rgba(${rgb},${alpha})`;

export function mountConcertHall(canvas) {
  let ctx;
  try { ctx = canvas?.getContext?.('2d', { alpha: false }); } catch { /* DOM-only controls remain. */ }
  if (!ctx) {
    if (canvas?.dataset) canvas.dataset.hallRenderer = 'unavailable';
    return { available: false, render() {}, dispose() {} };
  }

  const faces = geometry();
  const doc = canvas.ownerDocument;
  const buffer = doc?.createElement?.('canvas');
  let bufferCtx;
  try { bufferCtx = buffer?.getContext?.('2d', { alpha: false }); } catch { /* Paint on the visible canvas instead. */ }
  const win = doc?.defaultView;
  const quietIdle = Symbol('quiet-idle'), quietFinish = Symbol('quiet-finish');
  let w = 0, h = 0, ratio = 1, measuredDpr = 1, project, disposed = false, needsSize = true;
  let current = {}, lastPaint = null, observer, projectedViewpoint;
  let intersectionObserver, outsideViewport = false, deferredViewportPaint = false;
  let visibleLost = false, bufferLost = false, resetTransform = false, resetBackplate = false;
  const size = (dpr, viewpoint) => {
    const rect = canvas.getBoundingClientRect();
    const nextW = Math.max(1, Math.round(rect.width));
    const nextH = Math.max(1, Math.round(rect.height));
    const nextRatio = clamp(dpr, 1, Math.min(1.75, 1760 / nextW));
    measuredDpr = dpr;
    const resized = nextW !== w || nextH !== h || nextRatio !== ratio;
    if (resized) {
      w = nextW; h = nextH; ratio = nextRatio;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      resetTransform = true;
    }
    if (resized || viewpoint !== projectedViewpoint) {
      projectedViewpoint = viewpoint;
      project = camera(w, h, viewpoint);
      resetBackplate = true;
      lastPaint = null;
    }
    if (resetTransform) {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      resetTransform = false;
    }
    if (bufferCtx && !bufferLost && resetBackplate) {
      buffer.width = canvas.width;
      buffer.height = canvas.height;
      bufferCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
      background(bufferCtx, w, h, project, faces, viewpoint);
      resetBackplate = false;
    }
    needsSize = false;
  };

  const draw = () => {
    if (disposed || visibleLost) return;
    const dpr = win?.devicePixelRatio || 1;
    const viewpoint = current.viewpoint === 'podium' ? 'podium' : 'audience';
    const mustSize = needsSize || !observer || measuredDpr !== dpr || viewpoint !== projectedViewpoint;
    // The clock and input keep updating. Defer only live visual repetitions
    // after a settled observer proves the stage is wholly away from view.
    if (!mustSize && outsideViewport && current.running && !current.reducedMotion) {
      deferredViewportPaint = true;
      return;
    }
    deferredViewportPaint = false;
    if (mustSize) size(dpr, viewpoint);
    if (w < 2 || h < 2) return;
    const still = Boolean(current.reducedMotion);
    // Keep the caller's clock and feedback ticks. In ordinary motion only
    // identical quiet stages may reuse pixels: even a faint fading self-hit
    // changes the light, and finishing changes the podium color.
    const signature = still
      ? stillEnsemble(current.groupA) + 3 * stillEnsemble(current.groupB) + (current.finish ? 9 : 0)
      : !current.running && energy(current.groupA) === 0 && energy(current.groupB) === 0
        ? (current.finish ? quietFinish : quietIdle) : null;
    if (signature !== null && signature === lastPaint) return;
    lastPaint = null;
    if (bufferCtx && !bufferLost) ctx.drawImage(buffer, 0, 0, w, h);
    else background(ctx, w, h, project, faces, viewpoint);
    const pulse = current.running ? energy(current.pulse) : 0;
    lightEnsemble(ctx, project, w, ENSEMBLES[0], current.groupA, still);
    lightEnsemble(ctx, project, w, ENSEMBLES[1], current.groupB, still);
    const mark = project(v(0, 1.94, 2.17));
    const white = current.finish ? '228,255,194' : '255,211,151';
    radial(ctx, mark[0], mark[1], Math.max(8, w * .048), rgba(white, .13 + (still ? 0 : (1 - pulse) * .09)), rgba(white, 0));
    if (current.running && !still) {
      const tip = project(v(Math.sin(pulse * TAU) * .44, 2.45 + .35 * Math.cos(pulse * TAU), 2.2));
      const base = project(v(.30, 1.91, 1.98));
      line(ctx, base, tip, '#f8e0bc', Math.max(1.4, w * .0018));
      radial(ctx, tip[0], tip[1], Math.max(6, w * .021), '#ffe0a5ab', '#ffd38d00');
    }
    lastPaint = signature;
  };

  // A restored 2D context may have cleared its pixels and transform without
  // changing its CSS size. Treat a loss/restoration as a new paint surface.
  const onVisibleLost = () => {
    visibleLost = true;
    lastPaint = null;
  };
  const onVisibleRestored = () => {
    visibleLost = false;
    resetTransform = resetBackplate = needsSize = true;
    lastPaint = null;
    draw();
  };
  const onBufferLost = () => {
    bufferLost = true;
    lastPaint = null;
    needsSize = true;
    draw(); // The visible surface can still paint the unchanged geometry.
  };
  const onBufferRestored = () => {
    bufferLost = false;
    resetBackplate = needsSize = true;
    lastPaint = null;
    draw();
  };
  const positiveRect = (r) => r && [r.left, r.right, r.top, r.bottom].every(Number.isFinite) &&
    r.right > r.left && r.bottom > r.top;
  const forgetViewport = () => {
    if (!outsideViewport || !intersectionObserver) return;
    outsideViewport = false;
    intersectionObserver.takeRecords();
    intersectionObserver.unobserve(canvas);
    intersectionObserver.observe(canvas);
  };
  const onIntersection = (entries) => {
    const entry = entries.findLast((item) => item.target === canvas);
    if (disposed || !entry) return;
    const b = entry.boundingClientRect, r = entry.rootBounds;
    // rootBounds contains the observer's safety margin. An empty rect,
    // containment without overlap, and exact edge contact all fail open.
    outsideViewport = Boolean(entry.isIntersecting === false && w >= 2 && h >= 2 &&
      positiveRect(b) && positiveRect(r) && Math.round(b.right - b.left) === w &&
      Math.round(b.bottom - b.top) === h &&
      (b.right < r.left || b.left > r.right || b.bottom < r.top || b.top > r.bottom));
    if (!outsideViewport && deferredViewportPaint) draw();
  };
  const onVisibility = () => {
    lastPaint = null;
    if (!doc.hidden) {
      forgetViewport();
      resetTransform = needsSize = true;
      draw();
    }
  };
  canvas.addEventListener?.('contextlost', onVisibleLost);
  canvas.addEventListener?.('contextrestored', onVisibleRestored);
  if (bufferCtx) {
    buffer.addEventListener?.('contextlost', onBufferLost);
    buffer.addEventListener?.('contextrestored', onBufferRestored);
  }
  doc?.addEventListener?.('visibilitychange', onVisibility);
  if (typeof win?.ResizeObserver === 'function') {
    observer = new win.ResizeObserver(() => { forgetViewport(); needsSize = true; draw(); });
    observer.observe(canvas);
  }
  if (observer && typeof win?.IntersectionObserver === 'function') {
    try {
      intersectionObserver = new win.IntersectionObserver(onIntersection, { rootMargin: '24px' });
      intersectionObserver.observe(canvas);
    } catch {
      intersectionObserver?.disconnect();
      intersectionObserver = undefined;
      outsideViewport = false;
    }
  }
  canvas.dataset.hallRenderer = 'perspective';
  draw();
  return {
    available: true,
    render(state = {}) { current = state; draw(); },
    dispose() {
      disposed = true;
      observer?.disconnect();
      intersectionObserver?.disconnect();
      canvas.removeEventListener?.('contextlost', onVisibleLost);
      canvas.removeEventListener?.('contextrestored', onVisibleRestored);
      if (bufferCtx) {
        buffer.removeEventListener?.('contextlost', onBufferLost);
        buffer.removeEventListener?.('contextrestored', onBufferRestored);
      }
      doc?.removeEventListener?.('visibilitychange', onVisibility);
    },
  };
}
