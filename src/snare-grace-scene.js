import { prepareSceneHitRegions } from './scene-hit-regions.js';

const slots = ['early', 'late', 'main'];
const hands = ['L', 'R'];
const ink = { warm:'#ffe5b9', silver:'#f8e7ec', muted:'#e6cbd1', left:'#adddcc', right:'#f1bcac' };

function shape(g, points, fill, stroke, weight = 1) {
  g.beginPath();
  g.moveTo(...points[0]);
  for (const point of points.slice(1)) g.lineTo(...point);
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = weight; g.stroke(); }
}
function segment(g, from, to, color, weight = 1) {
  g.beginPath(); g.moveTo(...from); g.lineTo(...to);
  g.strokeStyle = color; g.lineWidth = weight; g.stroke();
}
function ellipse(g, x, y, rx, ry, fill, stroke, weight = 1) {
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = weight; g.stroke(); }
}
function label(g, value, x, y, color, size = 11, align = 'left', weight = 700) {
  g.fillStyle = color; g.font = weight + ' ' + size + 'px system-ui, sans-serif';
  g.textBaseline = 'middle'; g.textAlign = align;
  g.fillText(value, x, y);
}

function rail(g, w, y, hand, col, near) {
  const hue = hand === 'L' ? ink.left : ink.right;
  const amount = near ? 7 : 5;
  const a = [11 + amount, y + 22], b = [w - 10, y + 22];
  shape(g, [a, b, [b[0] - 6, y + 30], [a[0] - 9, y + 30]], '#14131a', '#705963');
  shape(g, [[a[0] + 4, y - 20], [b[0] - 10, y - 20], b, a],
    near ? '#3a242e' : '#273237', near ? '#875d62' : '#63807b');
  segment(g, [a[0] + 1, y + 21], [b[0] - 2, y + 21], hue);
  label(g, hand, a[0] + 12, y, hue, 15, 'center', 800);
  // Rails are distinct by geometry and letters as well as by light.
  for (const x of col) segment(g, [x - 12, y + 17], [x + 12, y + 17], '#a88e93');
}

function tile(g, t, value, selected) {
  const { x, y, w, hand } = t, x0 = x - w / 2 + 3, x1 = x + w / 2 - 3;
  const top = y - 18, bot = y + 17;
  const held = value.endsWith('-' + hand), accent = held && value.startsWith('accent-');
  const tint = hand === 'L' ? ink.left : ink.right;
  const edge = selected ? ink.warm : held ? tint : '#aa9097';
  const front = selected ? '#543936' : held ? hand === 'L' ? '#324949' : '#513742' : '#2b252c';
  shape(g, [[x0,bot],[x1,bot],[x1 - 5,bot + 5],[x0 - 5,bot + 5]], '#19171d', edge);
  shape(g, [[x0 + 5,top],[x1 - 6,top],[x1,bot],[x0,bot]], front, edge, selected ? 2 : 1);
  if (held) {
    const rise = accent ? 22 : 13;
    ellipse(g, x, y + 8, 13, 4, '#17171d');
    segment(g, [x - 7, y + 7], [x + 10, y + 7 - rise], tint, accent ? 5 : 3);
    ellipse(g, x - 8, y + 7, accent ? 5 : 3, 3, tint);
    label(g, accent ? '重' : '轻', x + 14, y + 8, '#fff0e9', 10, 'center', 800);
  } else {
    segment(g, [x-4,y+2], [x+4,y+2], '#b5a0aa', 1.4);
  }
  if (selected) {
    shape(g, [[x0 + 3,top + 7],[x0 - 2,top + 1],[x0 + 9,top + 1]], ink.warm);
  }
}

function snare(g, x, y) {
  ellipse(g,x+5,y+17,27,7,'#17131a');
  shape(g,[[x-23,y],[x+23,y],[x+20,y+16],[x-20,y+16]],'#57414b','#bb8580');
  ellipse(g,x,y+14,20,6,'#85605e','#dcae98');
  ellipse(g,x,y,23,7,'#c3bcb5','#ffe5bb',1.6);
  for (const d of [-13, 0, 13]) segment(g,[x+d,y+6],[x+d,y+15],'#ffccac',1.2);
  ellipse(g,x,y,13,3,null,'#9b807d',.8);
}

export function createSnareGraceScene(canvas, { choose, onMode }) {
  const forced = matchMedia('(forced-colors: active)');
  let g = null, current, hitRegions = null, pickWidth = 0, pickHeight = 0, targetById = new Map(), resized, hasCanvas;
  try { g = canvas.getContext('2d'); } catch { /* native fallback */ }

  function paint() {
    if (!current) return;
    const available = Boolean(g) && !forced.matches;
    // Clear hit areas whenever the graphic cannot honestly depict them.
    hitRegions = null;
    targetById.clear();
    const targets = [];
    canvas.dataset.targets = '[]';
    canvas.hidden = !available;
    const box = canvas.getBoundingClientRect(), w = box.width, h = box.height;
    const visible = available && w>=220 && h>=245;
    canvas.hidden = !visible;
    if (!visible) { reportMode(false); return; }
    const scale = Math.min(2.5, globalThis.devicePixelRatio || 1);
    const pixelsW = Math.round(w*scale), pixelsH = Math.round(h*scale);
    if (canvas.width !== pixelsW) canvas.width = pixelsW;
    if (canvas.height !== pixelsH) canvas.height = pixelsH;
    g.setTransform(pixelsW/w,0,0,pixelsH/h,0,0);
    g.clearRect(0,0,w,h);
    const wash = g.createLinearGradient(0,0,0,h);
    wash.addColorStop(0,'#2c2430'); wash.addColorStop(.53,'#27222c'); wash.addColorStop(1,'#16151b');
    g.fillStyle = wash; g.fillRect(0,0,w,h);
    const beam = g.createRadialGradient(w*.78,26,4,w*.72,30,w*.56);
    beam.addColorStop(0,'rgba(255,205,133,.20)'); beam.addColorStop(1,'rgba(255,205,133,0)');
    g.fillStyle = beam; g.fillRect(0,0,w,h);
    const main = current.times[2], span = main-current.times[0];
    const left = 71, right = w-41;
    const xBase = current.times.map(t => left+(right-left)*((t-current.times[0])/span));
    const far = xBase.map(x => x+5), near = xBase.map(x => x-5);
    const step = Math.min(far[1]-far[0],far[2]-far[1]);
    const edge = Math.min(near[0], w-far[2]);
    const targetW = Math.max(44, Math.min(86, step-6, 2*(edge-2)));
    const gridTop = 86, gridBottom = 224;
    for (let i = 0; i < 5; i++) {
      const y = gridTop+i*(gridBottom-gridTop)/4;
      segment(g,[12,y],[w-9,y],'#4a3a49');
    }
    for (let i = 0; i < 9; i++) {
      const x = 10 + (w-20)*i/8;
      segment(g,[w*.56+(x-w*.56)*.65,gridTop],[x,gridBottom],'#4a3a49');
    }
    rail(g,w,111,'L',far,false); rail(g,w,186,'R',near,true);
    // The beat portal spans both hands in the same temporal column.
    shape(g,[[far[2]-7,69],[far[2]+10,69],[near[2]+16,222],[near[2]-13,222]],'rgba(255,200,119,.14)','#c99972');
    segment(g,[far[2]+10,69],[near[2]+16,223],'#ffdfa3',1.65);
    label(g,'SNARE / ' + current.line.toUpperCase(),13,20,'#f7c6a4',10,'left',800);
    label(g,'时间 →',w-13,20,ink.muted,10,'right');
    const names = ['早倚格','近拍格','正拍门'];
    for (let i=0; i<3; i++) {
      label(g,names[i],xBase[i],49,i===2?ink.warm:ink.silver,11,'center');
      const relative = current.times[i]-main;
      const value = relative===0 ? '0' : '−'+String(-relative);
      label(g,value+' ms',xBase[i],67,ink.muted,10,'center',600);
    }
    for (const hand of hands) for (const [i, slot] of slots.entries()) {
      const t = {id:slot+'-'+hand,slot,hand,x:(hand==='L'?far:near)[i],y:hand==='L'?111:186,w:targetW,h:44};
      targets.push(t);
      targetById.set(t.id,t);
      tile(g,t,current.values[i],current.slot===slot && current.hand===hand);
    }
    segment(g,[18,232],[w-18,232],'#735963');
    label(g,'L / 左手　R / 右手',14,253,ink.silver,11);
    snare(g,w-36,251);
    hitRegions = prepareSceneHitRegions(targets,{width:w,height:h,origin:'center'});
    pickWidth=w;pickHeight=h;
    reportMode(Boolean(hitRegions));
    canvas.dataset.targets = JSON.stringify(targets);
    canvas.dataset.selected = current.slot+'-'+current.hand;
  }
  function reportMode(ok) {
    if (hasCanvas !== ok) { hasCanvas = ok; onMode(ok); }
  }
  canvas.addEventListener('click', event => {
    if (!hitRegions || canvas.hidden || forced.matches) return;
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width!==pickWidth || bounds.height!==pickHeight) return;
    const x = event.clientX-bounds.left, y = event.clientY-bounds.top;
    const hit = targetById.get(hitRegions.pick(x,y));
    if (hit) choose(hit.slot,hit.hand);
  });
  const defer = () => {
    if (resized) return;
    resized = requestAnimationFrame(() => { resized = null; paint(); });
  };
  if (typeof ResizeObserver==='function') new ResizeObserver(defer).observe(canvas.parentElement);
  else addEventListener('resize',defer);
  forced.addEventListener('change',defer);
  return { render(state) { current=state; paint(); } };
}
