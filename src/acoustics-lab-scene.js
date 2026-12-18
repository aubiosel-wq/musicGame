import { clamp, modeAntinodes, modeDisplacement, modeNodes } from './acoustics-lab-model.js';

// Procedural perspective scene. WebGL is intentionally unnecessary for this rig.
const V = (x, y, z) => [x, y, z];
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0);
const cross = (a, b) => V(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
const unit = (v) => v.map((n) => n / Math.hypot(...v));
const mix = (a, b, t) => a + (b - a) * t;
const eye = V(3.6, 8.0, -13.1);
const target = V(0, 2.0, 5);
const forward = unit(sub(target, eye));
const right = unit(cross(V(0, 1, 0), forward));
const up = unit(cross(forward, right));
const fromX = (x) => mix(-5.2, 5.2, x);
const stringY = 2.55;
const stringZ = 3.45;
const railZ = 2.05;
const copper = ['#9e704e','#43323a','#6d493a','#6d493a','#4b3231','#46383d'];
const machine = ['#4c6470','#293a46','#384854','#334553','#292e3d','#354a58'];
const graphite = ['#32414f','#1e2737','#293644','#26313b','#1f2732','#2d3646'];
const cyan = '#a7f3dc';
const amber = '#ffd297';

function camera(w, h) {
  const f = Math.min(w * 1.37, h * 2.82);
  return (world) => {
    const delta = sub(world, eye);
    const d = Math.max(.25, dot(delta, forward));
    return [w * .49 + f * dot(delta, right) / d, h * .50 - f * dot(delta, up) / d, d];
  };
}

function box(x, y, z, width, height, depth, colors) {
  const l = x - width / 2, r = x + width / 2, n = z - depth / 2, f = z + depth / 2, t = y + height;
  const polygons = [
    [V(l,t,n),V(l,t,f),V(r,t,f),V(r,t,n)], // top
    [V(l,y,n),V(l,t,n),V(r,t,n),V(r,y,n)], // near
    [V(l,y,f),V(l,t,f),V(l,t,n),V(l,y,n)], // left
    [V(r,y,n),V(r,t,n),V(r,t,f),V(r,y,f)], // right
    [V(r,y,f),V(r,t,f),V(l,t,f),V(l,y,f)], // back
    [V(r,y,n),V(r,y,f),V(l,y,f),V(l,y,n)], // bottom
  ];
  return polygons.map((points, i) => ({ points, color: colors[i] }));
}

function slope(ctx, points, color, stroke, width = 1) {
  if (!points.length) return;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  if (color) { ctx.closePath(); ctx.fillStyle = color; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

function glow(ctx, x, y, r, color, alpha) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, 'rgba(' + color + ',' + alpha + ')');
  gradient.addColorStop(1, 'rgba(' + color + ',0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function dotAt(ctx, [x, y], r, color, fill = true) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = color; ctx.fill(); }
  else { ctx.strokeStyle = color; ctx.lineWidth = 1.1; ctx.stroke(); }
}

function sortedFaces(ctx, project, faces) {
  const visible = faces.filter(({ points: [a,b,c] }) => dot(cross(sub(b,a), sub(c,a)), sub(eye,a)) > 0)
    .map(({ points, color }) => {
      const projected = points.map(project);
      return { projected, color, depth: projected.reduce((a,b) => a+b[2],0)/projected.length };
    }).sort((a, b) => b.depth - a.depth);
  for (const { projected, color } of visible) slope(ctx, projected, color, '#b0c8cf25', .5);
}

function architecture() {
  const faces = [];
  const add = (...args) => faces.push(...box(...args));
  for (const x of [-6, 6]) {
    for (const z of [1.43, 7.5]) {
      add(x, 0, z, .4, 1.4, .38, machine);
      add(x, 0, z, .62, .16, .6, copper);
    }
  }
  add(0, 1.19, 4.4, 13.0, .32, 6.9, graphite);
  add(0, 1.5, 4.4, 12.9, .10, 6.82, copper);
  add(0, 1.59, 4.4, 12.45, .09, 6.45, graphite);
  for (const z of [1.45, 7.2]) add(0, 1.68, z, 11.86, .035, .019, copper);
  for (const z of [1.81, 2.26]) add(0, 1.69, z, 10.72, .11, .045, machine);
  add(0, 1.69, stringZ, 10.75, .085, 1.25, machine);
  add(0, 1.775, stringZ, 10.87, .06, 1.17, graphite);
  add(0, 1.819, stringZ, 10.32, .023, .046, copper);
  for (const x of [-5.27, 5.27]) {
    add(x, 1.82, stringZ, .56, .58, 1.0, copper);
    add(x, 2.35, stringZ, .55, .16, .69, machine);
    add(x, 2.51, stringZ, .4, .04, .35, copper);
    add(x, 2.13, stringZ-.52, .19, .16, .07, graphite);
    add(x, 2.25, stringZ-.56, .11, .05, .025, copper);
  }
  for (const [x, accent] of [[-4.55, graphite],[4.28,machine]]) {
    add(x, 1.69, 6.07, 2.9, 1.1, 1.7, graphite);
    add(x, 2.35, 5.13, 2.58, .35, .17, accent);
    add(x, 2.76, 5.71, 2.32, .045, .75, machine);
    for (let i = 0; i < 5; i++) add(x - 1 + i * .47, 2.85, 6.35, .27, .006, .28, copper);
    for (let i = 0; i < 4; i++) add(x - 1.02 + i * .5, 1.89, 5.19, .22, .12, .09, copper);
  }
  for (const x of [-2.5,2.5]) {
    add(x, 1.69, 7.0, .66, .13, .45, graphite);
    add(x, 1.77, 7.0, .08, .61, .09, copper);
    add(x, 2.35, 7.0, .38, .05, .15, machine);
  }
  return faces;
}

function drawBackdrop(ctx, project, w, h, faces) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#171e31'); bg.addColorStop(.43, '#202c3b'); bg.addColorStop(1, '#0b111e');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  glow(ctx, w*.46, h*.32, w*.60, '102,145,160', .29);
  const map = (world) => world.map(project);
  for (let x = -12; x < 14; x += 2) {
    slope(ctx, map([V(x,0,-2),V(x,0,25)]), null, '#b5deeb24');
    slope(ctx, map([V(x,0,14),V(x,9,14)]), null, '#cce9ed24');
  }
  for (let z = 0; z <= 30; z += 2) slope(ctx, map([V(-24,0,z),V(24,0,z)]), null, '#b5deeb20');
  for (let y = 1.8; y < 9; y += 1.2) slope(ctx, map([V(-18,y,14),V(18,y,14)]), null, '#b5deeb20');
  for (const x of [-9,-7.4,6.5,8.1]) {
    slope(ctx, map([V(x,3.9,13.8),V(x,8.4,13.8)]), null, '#8eece56b', w > 520 ? 2 : 1);
  }
  glow(ctx, w*.55, h*.64, w*.36, '10,14,24', .50);
  sortedFaces(ctx, project, faces);
  const cable = (curve, color) => slope(ctx, curve.map(project), null, color, Math.max(1,w*.0022));
  cable([V(-4.55,2.15,5.13),V(-4.6,1.79,4.95),V(-4.5,1.76,4.72),V(-5.52,1.78,4.4),V(-5.61,2.11,3.73)], '#171e24');
  cable([V(4.22,2.15,5.1),V(4.1,1.83,4.9),V(3.8,1.83,4.74),V(3.75,1.78,4.52),V(5.23,1.83,4.34)], '#c09060');
  for (const [x,color] of [[-4.55,cyan],[4.28,amber]]) {
    const [u,v] = project(V(x, 2.52, 5.035));
    glow(ctx,u,v,w*.025,x < 0 ? '134,231,216' : '255,192,126',.45);
    slope(ctx, map([V(x-1.1,2.52,5.04),V(x+1.1,2.52,5.04)]), null,color,1);
  }
  const scaleY = 1.78;
  ctx.textAlign = 'center';
  ctx.font = (w < 420 ? 8 : 10) + 'px ui-monospace, monospace';
  for (let i=0;i<=20;i++){
    const x=fromX(i/20), [sx,sy] = project(V(x,scaleY,1.90));
    const big=i%5===0;
    slope(ctx,map([V(x,scaleY,2.13),V(x,scaleY,big?1.82:1.97)]),null,big?'#efcca4':'#aeb8ab',big?1.35:.65);
    if(big){ctx.fillStyle='#f3d2a5';ctx.fillText(i*5,sx,sy+11);}
  }
  const rail = [V(-5.2,1.83,railZ),V(5.2,1.83,railZ)];
  slope(ctx,map(rail),null,'#ffe0ad47',.55);
}

function drawWave(ctx, project, w, h, state, t) {
  const { pickup = .5, harmonic = 2, excited = false, blind, reducedMotion, reviewNode } = state;
  const map = (points) => points.map(project);
  const body = (x, value = 0) => V(fromX(x), stringY + value * .99, stringZ);
  const width = Math.max(1.5, w * .0023);
  const base = map([body(0), body(1)]);
  slope(ctx, base, null, blind ? '#a7aab7' : '#dbebed99', width);
  if (excited && !blind) {
    const sign = reducedMotion ? .73 : Math.cos(t * .001 * (1.9 + harmonic * .2));
    for (let j = 0; j < harmonic; j++) {
      const xs = Array.from({ length: 18 }, (_, i) => (j + i / 17) / harmonic);
      const curve = (a) => map(xs.map(x=>body(x, modeDisplacement(harmonic,x)*a)));
      const green = j % 2 === 0;
      const ink = green ? cyan : amber;
      const color = green ? '#9df3df' : '#ffc99c';
      const envelope = curve(1).concat(curve(-1).reverse());
      slope(ctx,envelope,green?'#9ce8d72a':'#efaa6929',null);
      slope(ctx,curve(1),null,green?'#9ce8d769':'#efaa697d',.95);
      slope(ctx,curve(-1),null,green?'#9ce8d769':'#efaa697d',.95);
      const trace = curve(sign);
      slope(ctx,trace,null,color+'82',width*3.2);
      slope(ctx,trace,null,ink,width);
    }
    for (const node of modeNodes(harmonic).slice(1,-1)) {
      const pt = project(body(node));
      dotAt(ctx, pt, w>480?4:3, '#edf6fd', false);
      dotAt(ctx, pt, 1.3, '#ffffff');
    }
    for (const anti of modeAntinodes(harmonic)) {
      const pos = project(body(anti, modeDisplacement(harmonic,anti)));
      dotAt(ctx, pos, 1.5, '#e4e3cf');
    }
  }
  const x = fromX(pickup), carriage = project(V(x,2.1,railZ));
  const pickupFaces = box(x,1.76,railZ,.44,.35,.72,
    ['#9dd3c7','#33575d','#487b7e','#487b7e','#33575d','#2a3e44']);
  sortedFaces(ctx,project,pickupFaces);
  glow(ctx, carriage[0], carriage[1], Math.max(9,w*.035), '140,243,214', .48);
  const contact = project(body(pickup));
  slope(ctx, [carriage, contact], null, cyan, width*.73);
  dotAt(ctx, contact, Math.max(2.7,w*.0045), cyan, false);
  dotAt(ctx, carriage, Math.max(2,w*.0024), '#d8fff4');
  if (!blind && Number.isFinite(reviewNode)) {
    const pt=project(body(reviewNode));
    dotAt(ctx,pt,Math.max(5,w*.008), amber,false);
  }
}

export function mountAcousticsScene(canvas, onPickup) {
  let ctx, bufferCtx;
  let buffer;
  try {
    ctx = canvas?.getContext?.('2d',{alpha:false});
    buffer = canvas?.ownerDocument?.createElement('canvas');
    bufferCtx = buffer?.getContext?.('2d',{alpha:false});
  } catch { /* semantic controls remain available */ }
  if (!ctx || !bufferCtx) {
    canvas?.setAttribute('data-ac-renderer','unavailable');
    return { available:false, render() {}, dispose() {} };
  }
  let state = {};
  let w=0,h=0,ratio=1,project=camera(1,1), frame=0, drag=null;
  const faces = architecture();
  const win = canvas.ownerDocument.defaultView;
  const size = () => {
    const { width, height }=canvas.getBoundingClientRect();
    const nextWidth=Math.max(1,Math.round(width)), nextHeight=Math.max(1,Math.round(height));
    const nextRatio=clamp(win.devicePixelRatio || 1,1,Math.min(1.6,1500/nextWidth));
    if (w===nextWidth && h===nextHeight && ratio===nextRatio) return;
    w=nextWidth; h=nextHeight; ratio=nextRatio;
    buffer.width=canvas.width=Math.round(w*ratio);
    buffer.height=canvas.height=Math.round(h*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    bufferCtx.setTransform(ratio,0,0,ratio,0,0);
    project=camera(w,h);
    drawBackdrop(bufferCtx,project,w,h,faces);
  };
  const redraw = (timestamp=win.performance.now()) => {
    size();
    ctx.drawImage(buffer,0,0,w,h);
    drawWave(ctx,project,w,h,state,timestamp);
  };
  const ticking = () => state.excited && !state.blind && !state.reducedMotion;
  const drawFrame = timestamp => {
    frame=0;
    redraw(timestamp);
    if(ticking()) frame=win.requestAnimationFrame(drawFrame);
  };
  const pointer = event => {
    const {left,top}=canvas.getBoundingClientRect();
    const [ax,ay,d0]=project(V(-5.2,1.83,railZ)), [bx,by,d1]=project(V(5.2,1.83,railZ));
    const dx=bx-ax,dy=by-ay, length=dx*dx+dy*dy;
    const x=event.clientX-left,y=event.clientY-top;
    const s=clamp(((x-ax)*dx+(y-ay)*dy)/length,0,1);
    return {x:s*d0/(d1*(1-s)+s*d0), railDistance:Math.hypot(x-ax-s*dx,y-ay-s*dy)};
  };
  const down=event => {
    if (drag !== null || event.button!==0 || event.isPrimary===false || state.locked) return;
    const pos=pointer(event);
    if(pos.railDistance>Math.max(28,Math.min(61,h*.17))) return;
    drag=event.pointerId;
    try {canvas.setPointerCapture(drag);} catch { /* touch without capture */ }
    onPickup(pos.x);
  };
  const move=event => { if(drag===event.pointerId) onPickup(pointer(event).x); };
  const up=event => { if(drag===event.pointerId) drag=null; };
  canvas.addEventListener('pointerdown',down);
  canvas.addEventListener('pointermove',move);
  canvas.addEventListener('pointerup',up);
  canvas.addEventListener('pointercancel',up);
  canvas.addEventListener('lostpointercapture',up);
  const observer=typeof win.ResizeObserver==='function'?new win.ResizeObserver(()=>redraw()):null;
  observer?.observe(canvas);
  if (!observer) win.addEventListener('resize',redraw);
  canvas.dataset.acRenderer='perspective';
  redraw();
  return {
    available:true,
    render(next={}) {
      state=next;
      if(frame&&!ticking()) {win.cancelAnimationFrame(frame);frame=0;}
      if(!frame) drawFrame();
    },
    dispose(){
      if(frame)win.cancelAnimationFrame(frame);
      observer?.disconnect();
      if(!observer)win.removeEventListener('resize',redraw);
      canvas.removeEventListener('pointerdown',down);
      canvas.removeEventListener('pointermove',move);
      canvas.removeEventListener('pointerup',up);
      canvas.removeEventListener('pointercancel',up);
      canvas.removeEventListener('lostpointercapture',up);
    },
  };
}
