// Orthographic-pinhole hybrid: both sound lanes share the exact same frame axis,
// while depth keeps the locked support and movable source visibly separate.
// Event blocks are MIDI/event evidence, not measurements of a waveform.
const GLASS = '#223743';
const AMBER = '#ffdd9b';
const MINT = '#b9eee2';
const IRIS = '#d0caf8';
export const overdubSigned = (n) => n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0';

export function overdubGeometry(width, height, study, draft) {
  const values = study.placementChoices;
  const columns = Math.min(values.length, width >= 520 ? values.length : width >= 285 ? 4 : 3);
  const rows = Math.ceil(values.length / columns), size = Math.min(112, (width - 16) / columns);
  const targetY = height - 37 - (rows - 1) * 49;
  const targets = values.map((value, i) => {
    const row = Math.floor(i / columns), inRow = Math.min(columns, values.length - row * columns);
    const x = width / 2 + (i % columns - (inRow - 1) / 2) * size, y = targetY + row * 49;
    const w = Math.max(44, size - 5), h = 45;
    return {value, x, y, w, h, left: x - w / 2, top: y - h / 2};
  });
  const projection = (frame, z) => {
    const q = 1 / (1 + .095 * z);
    const span = (width - 30) * q;
    return [width / 2 + (Math.max(0, Math.min(study.frames, frame)) / study.frames - .5) * span,
      84 + 38 * z];
  };
  const source = study.revisions.find(item => item.id === draft.revision) || null;
  return {width, height, targets, projection, study, source, draft, targetY};
}
export function hitOverdubPlacement(geometry, x, y) {
  if (!geometry || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  return geometry.targets.find(t => x >= t.left && x < t.left + t.w &&
    y >= t.top && y < t.top + t.h)?.value ?? null;
}

function poly(c, pts, fill, stroke) {
  c.beginPath();
  pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.closePath(); c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = stroke; c.stroke(); }
}
function line(c, pts, color, weight = 1) {
  c.beginPath(); c.lineWidth = weight;
  pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.strokeStyle = color; c.stroke(); c.lineWidth = 1;
}
function label(c, value, x, y, max, {color = '#f3f4e9', size = 12, align = 'center', bold = 730} = {}) {
  c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle';
  c.font = bold + ' ' + size + 'px system-ui,sans-serif'; c.fillText(value, x, y, max);
}
function cuboid(c, point, depth, height, fill, face) {
  const [p0,p1,p2,p3] = point;
  const a=p0.map((v,i)=>i?v-height:v),b=p1.map((v,i)=>i?v-height:v),
    d=p2.map((v,i)=>i?v-height+depth:v),e=p3.map((v,i)=>i?v-height+depth:v);
  poly(c,[a,b,p1,p0],face,'#122b35');
  poly(c,[b,d,p2,p1],face,'#122b35');
  poly(c,[a,b,d,e],fill,'#0c2430');
}
function eventRail(c,g,z,events,color,face) {
  const p=g.projection, end=g.study.frames;
  const full=[p(0,z+.35),p(end,z+.35),p(end,z-.05),p(0,z-.05)];
  const shadow=full.map(([x,y])=>[x,y+9]);
  poly(c,shadow,'#172c3a');
  poly(c,full,GLASS,'#567081');
  for (const e of events) {
    const end=Math.min(g.study.frames,e.at+e.length);
    if (end<=e.at || e.at>=g.study.frames || end<=0) continue;
    const left=Math.max(0,e.at);
    const minEnd = Math.min(g.study.frames, Math.max(end, left + g.study.frames * .012));
    cuboid(c,[p(left,z+.22),p(minEnd,z+.22),p(minEnd,z+.03),p(left,z+.03)],3,6+(e.midi%5),color,face);
  }
}
export function drawOverdub(c,g,{mix,selected,hover,activePlay}) {
  const {width:w,height:h,study,projection:p,targets,targetY}=g;
  const sky=c.createLinearGradient(0,0,w,h);
  sky.addColorStop(0,'#314f5b'); sky.addColorStop(.6,'#243640'); sky.addColorStop(1,'#162934');
  c.fillStyle=sky; c.fillRect(0,0,w,h);
  const back=[p(0,-.25),p(study.frames,-.25),p(study.frames,.55),p(0,.55)];
  poly(c,back,'#273f4a','#486571');
  for (let n=1;n<16;n++){
    const frame=n*study.frames/16;
    line(c,[p(frame,-.24),p(frame,.5)],n%4 ? '#355261':'#557482');
  }

  label(c,'叠录交班舱',12,19,w*.51,{color:MINT,size:15,align:'left'});
  label(c,activePlay==='a'?'A / 试听中':activePlay==='b'?'B / 试听中':'48 kHz / 事件图',w-12,19,w*.40,{color:AMBER,size:11,align:'right'});
  label(c,'A　锁定底轨',12,57,w-24,{color:MINT,align:'left'});
  eventRail(c,g,.29,study.bed,'#71bbaa','#3d776a');

  label(c,'B　当前叠录',12,122,w-24,{color:IRIS,align:'left'});
  eventRail(c,g,1.79,mix?.events.filter(e=>e.track==='take')??[],'#baa5e8','#7a66a9');
  const y=166, marker=study.requiredMarker;
  const to=p(marker,1.79);
  line(c,[[to[0],y-19],[to[0],y+15]],AMBER);
  poly(c,[[to[0]-4,y+15],[to[0]+4,y+15],[to[0],y+20]],AMBER);
  const actual = Number.isInteger(selected) && Number.isInteger(g.source?.marker) ? g.source.marker + selected : null;
  if (actual !== null) {
    const at=p(actual,1.79);
    poly(c,[[at[0],y-23],[at[0]-5,y-18],[at[0],y-13],[at[0]+5,y-18]],IRIS,'#25374b');
  }
  label(c,'共同目标 '+marker+(actual===null?' / 叠录待放':' / 当前 '+actual),w/2,198,w-20,{color:'#f7ecd0',size:12});
  const difference=actual===null?null:actual-marker;
  label(c,difference===null?'刻度为样本帧，不按目测补一帧':
    '局部读数 '+overdubSigned(difference)+' 帧 · 整轨同移',w/2,targetY-35,w-20,{color:'#c4dae1',size:11});

  const rows=new Map();
  for(const t of targets){const row=rows.get(t.y)||[];row.push(t);rows.set(t.y,row);}
  for(const [cy,row] of rows){
    const s=row[0].left, e=row.at(-1).left+row.at(-1).w;
    poly(c,[[s+3,cy+12],[e-3,cy+12],[e,cy+22],[s,cy+22]],'#243b48','#5d7f8a');
  }
  for(const t of targets) {
    const on=t.value===selected, over=t.value===hover, {x,y:cy,w:span}=t;
    const r=span*.465, t1=[[x-r,cy+12],[x+r,cy+12],[x+r*.86,cy-16],[x-r*.86,cy-16]];
    c.lineWidth=(on||over)?2:1;
    poly(c,t1,on?'#f0d6a5':over?'#526f78':'#304a57',on?'#fff1cf':'#89a8ae'); c.lineWidth=1;
    label(c,overdubSigned(t.value),x,cy-2,span-7,{color:on?'#20323b':'#f6f7ea',size:12});
  }
  label(c,'点轨托仅写入位移 · ±1 帧须核对读数',w/2,h-7,w-15,{color:'#c4dae1',size:10});
}
