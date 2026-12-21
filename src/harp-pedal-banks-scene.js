// Two perspective-projected bank decks and a common shaft per editable letter.
// All hit rectangles follow the visible string plaques, not their projected wires.
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const COLORS = [
  { main:'#ffc878', light:'#ffedb8', dim:'#a27a46', rail:'#98652f' },
  { main:'#93e9cf', light:'#d0fff3', dim:'#568f85', rail:'#457d70' },
];
const sign = { '-1':'♭', 0:'♮', 1:'♯' };

export function harpTapTargets(width, height, editable = []) {
  if (!(Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0)) return [];
  const narrow = width < 414;
  const usable = width * .83;
  const rows = narrow ? [4, 3] : [7];
  return [5, 4].flatMap((octave, bank) => rows.flatMap((count, row) =>
    LETTERS.slice(narrow && row ? 4 : 0, narrow && row ? 7 : count).map((letter, column) => {
      const step = usable / (narrow ? 4 : 7);
      const x = width * (.079 + bank * .018) + step * (column + .5 + (narrow && row ? .46 : 0));
      const y = height * (narrow ? .195 + row * .151 + bank * .382 : .273 + bank * .379);
      return { id: letter + octave, letter, octave, x, y, width: step - 5,
        height: height * (narrow ? .121 : .170), linked: editable.indexOf(letter) };
    })));
}

export function harpHit(x, y, width, height, editable) {
  if (!(Number.isFinite(x) && Number.isFinite(y))) return null;
  return harpTapTargets(width, height, editable).find(p =>
    Math.abs(x - p.x) <= p.width / 2 && Math.abs(y - p.y) <= p.height / 2)?.id ?? null;
}

export function paintHarp(ctx, width, height, { editable, positions, strings, lower, upper }) {
  const c = ctx, compact = width < 414;
  const p = harpTapTargets(width, height, editable);
  const textSize = Math.min(16, Math.max(10.5, width * .030));
  const X = x => x * width, Y = y => y * height;
  const path = (pts, fill, stroke, weight = 1, close = false) => {
    c.beginPath();
    pts.forEach(([x,y],i) => i ? c.lineTo(x,y) : c.moveTo(x,y));
    if (close || fill) c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = weight; c.stroke(); }
  };
  const poly = (pts, fill, stroke, weight) => path(pts.map(([x,y]) => [X(x),Y(y)]), fill, stroke, weight);
  const line = (pts,ink,weight) => path(pts, null, ink, weight);
  const dot = (x,y,r,fill,stroke) => {
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2);
    c.fillStyle = fill; c.fill();
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
  };
  const write = (value,x,y,opts = {}) => {
    const { color='#e7f5ed', size=textSize, weight=650, align='center', max=width }=opts;
    c.font=weight+' '+size+'px ui-monospace,system-ui,sans-serif';
    c.textBaseline='middle'; c.textAlign=align; c.fillStyle=color;
    c.fillText(value,x,y,max);
  };

  const bg = c.createLinearGradient(0,0,width,height);
  bg.addColorStop(0,'#18362f'); bg.addColorStop(.45,'#1d362f'); bg.addColorStop(1,'#101f1b');
  c.fillStyle=bg; c.fillRect(0,0,width,height);
  const soft = c.createRadialGradient(X(.31),Y(.11),0,X(.31),Y(.11),width*.92);
  soft.addColorStop(0,'#b8d6a44a'); soft.addColorStop(.45,'#b8d6a415'); soft.addColorStop(1,'#587d7600');
  c.fillStyle=soft;c.fillRect(0,0,width,height);
  for (let i=0;i<=15;i++) {
    const n=i/15;
    poly([[.12+n*.76,.045],[n,.99]],null,'#acc9a514');
  }
  for (let i=0;i<13;i++) {
    const n=(i/12)**1.4;
    poly([[.12-.12*n,.045 + .945*n],[.88 + .12*n,.045 + .945*n]],null,'#acc9a514');
  }

  // Rear deck above the front deck, each with a distinct projected top,
  // right cheek and front fascia. The pedal wires join their notch markers.
  for (const [bank, top, end] of [['upper', .09, .444], ['lower', .465, .829]]) {
    const isUpper=bank==='upper';
    const start = isUpper ? .084 : .068, far = isUpper ? .929 : .953;
    const shade=c.createLinearGradient(X(.14),Y(top),X(.75),Y(end));
    shade.addColorStop(0,isUpper?'#37544a':'#456052');
    shade.addColorStop(.38,isUpper?'#30473e':'#384f44');
    shade.addColorStop(1,isUpper?'#293d35':'#2d4439');
    poly([[start,top],[far-.069,top],[far,end],[start-.03,end]],shade,'#729383');
    poly([[start-.03,end],[far,end],[far-.018,end+.033],[start-.03,end+.033]],isUpper?'#1e302a':'#243a31','#5c7967');
    poly([[far-.069,top],[far,end],[far-.018,end+.033],[far-.087,top+.034]],'#172b24','#486959');
    poly([[start+.02,top+.018],[far-.091,top+.018]],null,'#b4c9ad63');
    for(let i=0;i<5;i++){
      const z=.064+i*.033;
      poly([[start+.031,top+z],[far-.085+z*.19,top+z]],null,'#a2b19923');
    }
    write(isUpper?'上层 / OCT 5':'低层 / OCT 4',X(.105),Y(top-.016),{align:'left',size:textSize*.88,color:'#d5e8d6'});
  }

  // Curved drive shafts visually carry one pedal position to the same-letter
  // peg on each rack: the amber and mint systems never cross-connect.
  for (const [i,letter] of editable.entries()) {
    const color=COLORS[i], a=p.find(t=>t.id===letter+'5'), b=p.find(t=>t.id===letter+'4');
    if (!a || !b) continue;
    const position=positions[letter], shift=(position??0)*height*.012;
    const terminal={x:X(i ? .68 : .31),y:Y(.929)+shift};
    const side = i ? width*.971 : width*.032;
    const points = [[a.x,a.y-a.height*.41+shift],
      [a.x,a.y+a.height*.53+shift],[side,a.y+a.height*.55+shift],
      [side,b.y-b.height*.58+shift],[b.x,b.y-b.height*.41+shift],
      [b.x,b.y+b.height*.54+shift],[side,b.y+b.height*.61+shift],
      [side,Y(.895)+shift],[terminal.x,Y(.895)+shift],[terminal.x,terminal.y]];
    c.save();
    c.lineJoin='round'; c.lineCap='round';
    if (position===null) c.setLineDash([4,4]);
    line(points,'#0a1915',5);
    line(points,position===null?color.dim:color.main,position===null?1.5:2.25);
    c.restore();
  }

  for (const t of p) {
    const cell=strings[t.id], pal=COLORS[t.linked], chosen=t.id===lower || t.id===upper;
    const shift=(cell?.position??0)*height*.012;
    const x=t.x, y=t.y, hw=t.width/2, hh=t.height/2, lift=compact?4:6;
    const lx=x-hw, rx=x+hw, ty=y-hh, by=y+hh;
    const plate = c.createLinearGradient(lx,ty,rx,by);
    plate.addColorStop(0,chosen?'#6b694b':pal?'#304940':'#2c463c');
    plate.addColorStop(1,chosen?'#4b513c':'#23382f');
    path([[lx,ty],[rx-4,ty],[rx,ty+4],[rx,by],[lx,by],[lx-2,by-4]],plate,chosen?'#fff1be':'#6b8d7b',chosen?2.1:1);
    path([[lx,by],[rx,by],[rx-3,by+lift],[lx,by+lift]],'#182a23',pal?.rail??'#456254',1);
    const pegY=y-hh*.55+shift;
    // A drawn string is anchored at the soundboard below; the upper peg
    // shifts with the common pedal. It is not a claim about literal travel.
    line([[x-hw*.69,pegY],[x+hw*.70,y-hh*.16]],pal?.main??'#91a99a',1.5);
    dot(x-hw*.69,pegY,3,pal?.light??'#c6d9cd', '#172a24');
    if (chosen) dot(x+hw*.74,ty+7,2.6,'#fff1be');
    write(t.id,x,y-hh*.12,{color:chosen?'#fff2c8':'#f4f9f2',size:textSize*1.05,weight:800,max:t.width-6});
    write(cell?.spelling??'未定',x,y+hh*.53,{color:pal?.light??'#d0ddd1',size:textSize*.79,max:t.width-5});
  }

  write('共用踏板',X(.5),Y(.874),{color:'#e2eedf',size:textSize*.9,weight:730});
  for (const [i,letter] of editable.entries()) {
    const cx=X(i?.68:.31), label=positions[letter]==null?'未定':sign[positions[letter]], col=COLORS[i];
    const shift=(positions[letter]??0)*height*.012, cy=Y(.929)+shift;
    const w=Math.min(width*.28,114), h=height*.047;
    path([[cx-w/2,cy-h/2],[cx+w/2-5,cy-h/2],[cx+w/2,cy+h/2],[cx-w/2+5,cy+h/2]],
      '#233b30',col.main,1.4);
    write(letter+' '+label,cx,cy,{color:col.light,size:textSize*.90,max:w-9});
  }
}
