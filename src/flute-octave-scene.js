const palette = {
  ink: '#102733', deep: '#162e3b', rail: '#3b5f69', accent: '#f5d4a4',
  pale: '#ecd9b8', green: '#a3e1d4', dim: '#a5c0c4', bright: '#f4f1e6',
};
const stations = [
  { id: 'reference', name: '低音参照' },
  { id: 'a', name: '候选 A' },
  { id: 'b', name: '候选 B' },
];
const multiples = [1, 2, 4];
const finite = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;

export function projectFluteOctave(w, h, view = {}) {
  if (!finite(w, 220, 4000) || !finite(h, 330, 3000)) return null;
  const active = stations.some(x => x.id === view.station) ? view.station : 'reference';
  const left = Math.max(14, w * .102), right = w - left;
  const width = right - left;
  const center = w * .5, junction = h * .255;
  const bayY = Math.round(h * .403), bayH = 52;
  const bayW = Math.min(132, (width - 18) / 3);
  const baySpace = (width - bayW) / 2;
  const targets = stations.map((s, i) => ({
    ...s, x: left + i * baySpace, y: bayY, w: bayW, h: bayH,
    center: left + i * baySpace + bayW / 2,
  }));
  const spectrum = multiples.map(multiple => ({
    multiple,
    amplitude: finite(view.bins?.[multiple], 0, .25) ? view.bins[multiple] : 0,
  }));
  const chartTop = bayY + bayH + 35, chartEnd = h - 42;
  return {
    w, h, left, right, center, junction, bayY, bayH,
    active, hover: view.hover, observed: new Set(view.observed ?? []),
    witnessed: view.bins != null, spectrum,
    running: Boolean(view.running),
    progress: finite(view.progress, 0, 1) ? view.progress : 0,
    allowMotion: view.allowMotion !== false, label: view.label,
    chartTop, chartEnd, targets: bayW >= 44 ? targets : [], gates: targets,
  };
}

export function hitFluteOctave(projected, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return projected?.targets.find(t => x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h) ?? null;
}

function polygon(ctx, points, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}
function line(ctx, points, color, width = 1, dash = []) {
  ctx.beginPath(); ctx.setLineDash(dash); ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); ctx.setLineDash([]);
}
function label(ctx, text, x, y, { size = 12, align = 'center', color = palette.dim, maxWidth = 640 } = {}) {
  ctx.fillStyle = color; ctx.font = '660 ' + size + 'px system-ui,sans-serif';
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y, maxWidth);
}
function circle(ctx, x, y, radius, color, stroke) {
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}
function backplate(ctx, p) {
  const { w, h, left, right, center, chartTop, chartEnd } = p;
  const grad = ctx.createLinearGradient(0, 0, w * .35, h);
  grad.addColorStop(0, '#294951'); grad.addColorStop(.58, '#17313f'); grad.addColorStop(1, '#132733');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  // A perspective floor and recessed spectral instrument are separate from
  // the three amber/cyan-neutralized selection pads.
  polygon(ctx, [[4,h-4],[center-w*.22,h*.36],[center+w*.22,h*.36],[w-4,h-4]], '#193644', '#3a5961');
  for (let i = 1; i <= 5; i++) {
    line(ctx, [[center+(i-3)*w*.084,h*.36],[center+(i-3)*w*.196,h]], '#365562');
  }
  polygon(ctx, [[left-9,chartTop-10],[right+9,chartTop-10],[right+17,chartEnd+26],[left-17,chartEnd+26]], '#122934', '#52717a');
  line(ctx, [[left-15,chartEnd+27],[right+15,chartEnd+27]], '#719397', 2);
}
function pipe(ctx, p) {
  const { w, h, left, right, center, junction } = p;
  const top = h * .101, radius = Math.min(13, w * .033);
  const l = left + 4, r = right - 4, pipeWidth = r - l;
  label(ctx, p.label || '固定同指条件', center, top - 18, { color: palette.pale, maxWidth: w - 30 });
  const grad = ctx.createLinearGradient(0, top-radius, 0, top+radius);
  grad.addColorStop(0, '#e0d4b7'); grad.addColorStop(.34, '#9caa9a'); grad.addColorStop(.7, '#597a76'); grad.addColorStop(1, '#293f42');
  ctx.fillStyle = grad; ctx.fillRect(l, top-radius, pipeWidth, radius*2);
  circle(ctx, l, top, radius, '#617a74', '#d6cca8');
  circle(ctx, r, top, radius, '#243f44', '#d6cca8');
  circle(ctx, r, top, radius*.58, '#132d38', '#82a59c');
  for (let i = 0; i < 6; i++) {
    const x = l + pipeWidth * (.18 + i * .121);
    circle(ctx, x, top-radius*.5, radius*.36, '#3e5757', '#e6d1a6');
    line(ctx, [[x,top-radius*.77],[x,top-radius-4]], '#bfb291');
  }
  line(ctx, [[center,top+radius+1],[center,junction]], '#82a39e', 3);
  circle(ctx, center, junction, 6, '#b4d2c5', '#ebdab4');
}
function branch(ctx, p, target) {
  const { center, junction } = p;
  const selected = p.active === target.id;
  const archived = p.observed.has(target.id);
  const lineColor = selected ? palette.green : '#6e9498';
  const bend = Math.round((junction + target.y) / 2);
  line(ctx, [[center, junction],[center,bend],[target.center,bend],[target.center,target.y]], '#142532', selected ? 9 : 6);
  line(ctx, [[center, junction],[center,bend],[target.center,bend],[target.center,target.y]], lineColor, selected ? 2.5 : 1.4, selected ? [] : [4,4]);
  if (selected && p.running && p.allowMotion) {
    const deltas = [bend-junction,Math.abs(target.center-center),target.y-bend];
    let offset = p.progress * deltas.reduce((a,b)=>a+b,0), x = center, y = junction;
    if (offset < deltas[0]) y += offset;
    else {
      offset -= deltas[0]; y = bend;
      x += Math.min(offset,deltas[1]) * Math.sign(target.center-center);
      if (offset >= deltas[1]) y += Math.min(deltas[2],offset-deltas[1]);
    }
    circle(ctx,x,y,5,palette.bright,palette.green);
  }
  const { x,y,w,h } = target, hover = p.hover === target.id;
  polygon(ctx, [[x,y],[x+7,y-7],[x+w+7,y-7],[x+w,y]], selected ? '#bdcaa8' : '#75928a', '#b0bca4');
  polygon(ctx, [[x+w,y],[x+w+7,y-7],[x+w+7,y+h-7],[x+w,y+h]], '#28494e', '#82988a');
  polygon(ctx, [[x,y],[x+w,y],[x+w,y+h],[x,y+h]], selected ? '#3e6668' : '#2b4856',
    selected || hover ? palette.accent : '#88a2aa');
  label(ctx,target.name,target.center,y+20,{size:Math.min(14,w*.19),color:palette.bright,maxWidth:w-6});
  label(ctx,archived?'有记录':selected?'当前':'待呈现',target.center,y+36,{size:10,
    color:archived?palette.green:palette.dim,maxWidth:w-6});
}
function drawSpectrum(ctx, p) {
  const { chartTop, chartEnd, left, right, center } = p;
  const plotH = Math.max(15, chartEnd - chartTop);
  const pad = Math.max(14, (right-left)*.095);
  const bars = 3;
  const scaleWidth = (right-left-2*pad)/bars;
  const barWidth = Math.min(64, scaleWidth * .38);
  label(ctx, p.witnessed ? '同一数字电平尺 · 当前样本' : '共用频率尺 · 先完成呈现',
    center,chartTop-3,{size:11,color:palette.dim,maxWidth:right-left});
  for (let i=1; i<=3; i++) {
    const y = chartEnd - i * plotH / 3;
    line(ctx,[[left,y],[right,y]],'#3c5961',1,[3,4]);
  }
  line(ctx,[[left,chartEnd],[right,chartEnd]],'#719398',1);
  for (const [i,row] of p.spectrum.entries()) {
    const x = left + pad + (i+.5) * scaleWidth;
    const barH = Math.min(1, row.amplitude / .15) * plotH;
    if (p.witnessed && barH > 0) {
      polygon(ctx, [[x-barWidth/2,chartEnd-barH],[x-barWidth/2+5,chartEnd-barH-4],
        [x+barWidth/2+5,chartEnd-barH-4],[x+barWidth/2,chartEnd-barH]], '#d6d4ad', '#e6d3a3');
      polygon(ctx, [[x-barWidth/2,chartEnd-barH],[x+barWidth/2,chartEnd-barH],
        [x+barWidth/2,chartEnd],[x-barWidth/2,chartEnd]], '#629489', palette.green);
    }
    label(ctx,row.multiple===1?'f':row.multiple+'f',x,chartEnd+14,{color:palette.pale});
  }
}

export function drawFluteOctave(ctx, p) {
  if (!ctx || !p) return;
  backplate(ctx,p);
  pipe(ctx,p);
  for (const bay of p.gates.filter(x=>x.id!==p.active)) branch(ctx,p,bay);
  const chosen = p.gates.find(x=>x.id===p.active);
  if (chosen) branch(ctx,p,chosen);
  drawSpectrum(ctx,p);
}
