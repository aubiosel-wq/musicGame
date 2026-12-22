// Projection of two pitch paths separated in depth, not a historical stage.
// Readings and the current flag are the only inputs; grading never enters the renderer.
const SIZE = 6;
const inside = (x, y, r) => x >= r.left && x < r.right && y >= r.top && y < r.bottom;

export function projectWatashimono(width, height) {
  const marks = [];
  const columns = width >= 420 ? 6 : 3;
  const rows = SIZE / columns;
  const gap = 6;
  const pad = Math.min(26, Math.max(6, (width - 154) / 4));
  const markWidth = Math.max(0, Math.min(68, (width - 2 * pad - gap * (columns - 1)) / columns));
  const markHeight = 44;
  const band = rows * markHeight + (rows - 1) * gap;
  const firstX = (width - columns * markWidth - gap * (columns - 1)) / 2;
  const firstY = height - band - 13;
  for (let i = 0; i < SIZE; i++) {
    const left = firstX + (i % columns) * (markWidth + gap);
    const top = firstY + Math.floor(i / columns) * (markHeight + gap);
    marks.push({ number: i + 1, x: left + markWidth / 2, y: top + markHeight / 2,
      width: markWidth, height: markHeight, left, top, right: left + markWidth, bottom: top + markHeight });
  }
  return { marks, railFloor: firstY - 24, railTop: 30 };
}

function paths(width, geometry, source, target) {
  const notes = [...source, ...target];
  const low = Math.min(...notes) - 1;
  const high = Math.max(...notes) + 1;
  const left = Math.max(22, width * .07);
  const right = Math.min(width - 24, width * .91);
  const span = right - left;
  const h = geometry.railFloor - geometry.railTop;
  return (index, pitch, lane) => {
    const depth = 1 - lane * .16;
    const x = left + span * index / (SIZE - 1);
    const y = geometry.railFloor - h * ((pitch - low) / (high - low));
    return [
      width * .52 + (x - width * .52) * depth + lane * width * .015,
      geometry.railFloor + (y - geometry.railFloor) * depth - lane * 24,
    ];
  };
}

function line(ctx, points, color, width = 1) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function node(ctx, x, y, r, diamond, color) {
  ctx.beginPath();
  if (diamond) {
    ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y); ctx.closePath();
  } else {
    ctx.arc(x, y, r, 0, 2 * Math.PI);
  }
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#162c34';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function draw(ctx, w, h, view) {
  const { source, target, exception } = view;
  const geometry = projectWatashimono(w, h);
  const { marks, railFloor, railTop } = geometry;
  const project = paths(w, geometry, source, target);
  const front = source.map((n, i) => project(i, n, 0));
  const rear = target.map((n, i) => project(i, n, 1));
  const groundPitch = Math.min(...source, ...target) - 1;
  const floorA = source.map((_, i) => project(i, groundPitch, 0));
  const floorB = source.map((_, i) => project(i, groundPitch, 1));
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#203b47'); sky.addColorStop(.63, '#142832'); sky.addColorStop(1, '#28363d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // A foreshortened rail bed gives clear depth cues while keeping the MIDI table authoritative.
  ctx.beginPath();
  [floorA[0], floorB[0], floorB.at(-1), floorA.at(-1), [w - 8, railFloor + 15], [8, railFloor + 15]]
    .forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fillStyle = '#314852';
  ctx.fill();
  [floorA, floorB].forEach(p => line(ctx, p, '#74969f'));
  for (let i = 0; i < SIZE; i++) {
    line(ctx, [floorA[i], floorB[i]], '#719095');
    line(ctx, [front[i], floorA[i]], '#56827d');
    line(ctx, [rear[i], floorB[i]], '#877554');
  }
  for (let i = 0; i < SIZE; i++) {
    if (i + 1 !== exception) {
      ctx.setLineDash([3, 5]);
      line(ctx, [rear[i], front[i]], '#74928e', 1);
    } else {
      ctx.setLineDash([]);
      line(ctx, [rear[i], front[i]], '#f9f2c7', 2.2);
      const [x, y] = floorA[i];
      line(ctx, [[x, y - 4], [x, y - 38], [x + 13, y - 34], [x, y - 28]], '#ffe6a6', 1.6);
    }
  }
  ctx.setLineDash([]);
  line(ctx, rear, '#ffce77', 2.7);
  line(ctx, front, '#82e8d7', 2.7);
  rear.forEach(([x, y], i) => node(ctx, x, y, i + 1 === exception ? 7 : 5.5, true, '#ffce77'));
  front.forEach(([x, y], i) => node(ctx, x, y, i + 1 === exception ? 7 : 5, false, '#82e8d7'));

  ctx.fillStyle = '#eef0da';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('音高 ↑', 12, railTop - 13);
  marks.forEach(({ number, x, y, width, height, left, top }) => {
    const active = exception === number;
    ctx.fillStyle = active ? '#f5d598' : '#263d46';
    ctx.strokeStyle = active ? '#fff0bb' : '#90a39e';
    ctx.lineWidth = active ? 2 : 1;
    ctx.fillRect(left + 1, top + 1, width - 2, height - 2);
    ctx.strokeRect(left + 2, top + 2, width - 4, height - 4);
    ctx.fillStyle = active ? '#253139' : '#f9f1dd';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(number), x, y);
  });
}

export function mountWatashimono(canvas, onMark) {
  let context;
  try { context = canvas.getContext('2d'); } catch { return null; }
  if (!context) return null;
  let view = null;
  let press = null;
  const cancel = () => { press = null; };
  const paint = () => {
    if (!view || canvas.hidden) return;
    const { width, height } = canvas.getBoundingClientRect();
    if (width < 90 || height < 190) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.ceil(width * dpr), bh = Math.ceil(height * dpr);
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    context.setTransform(bw / width, 0, 0, bh / height, 0, 0);
    draw(context, width, height, view);
  };
  const hit = e => {
    if (!e.isTrusted || canvas.hidden || !view) return null;
    const r = canvas.getBoundingClientRect();
    if (r.width < 90 || r.height < 190) return null;
    const x = e.clientX - r.left, y = e.clientY - r.top;
    return projectWatashimono(r.width, r.height).marks.find(mark => inside(x, y, mark))?.number ?? null;
  };
  canvas.addEventListener('pointerdown', e => {
    if (!e.isTrusted || e.button !== 0 || e.isPrimary === false) return;
    cancel();
    const mark = hit(e);
    if (mark !== null) press = { id: e.pointerId, mark, x: e.clientX, y: e.clientY };
  });
  const moved = e => Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10;
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId === press?.id && moved(e)) cancel();
  });
  canvas.addEventListener('pointerup', e => {
    if (!e.isTrusted || e.pointerId !== press?.id) return;
    const mark = moved(e) ? null : hit(e);
    const expected = press.mark;
    cancel();
    if (mark !== null && mark === expected) onMark(mark);
  });
  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('pointerleave', cancel);
  if (typeof ResizeObserver === 'function') new ResizeObserver(paint).observe(canvas);
  else window.addEventListener('resize', paint);
  return { render(next) { view = next; paint(); }, cancel };
}
