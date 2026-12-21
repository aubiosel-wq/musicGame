import { emptyOctaveDraft, getOctaveStudy, gradeOctaveDraft, octaveAuditionPlan, updateOctaveDraft } from './organ-octave-coupler-model.js';
import { createOrganCouplerTransport } from './organ-stop-coupler-audio.js';

const $ = id => document.getElementById('ooc-' + id);
const panel = document.getElementById('ooc');
const canvas = $('canvas');
const stage = $('stage');
const modes = ['reference', 'mix', 'probe'];
const fields = ['source', 'probe', 'edge'];
const caseButtons = [...panel.querySelectorAll('[data-ooc-case]')];
const claim = 'overtone-organ-audition';
const forced = matchMedia('(forced-colors: active)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const runName = { reference:'未知配置', mix:'草稿配置', probe:'开关对照' };
const keys = { inside:'中段键', edge:'边缘键' };
const failure = '本次未完整呈现，未作记录。';
const state = { study:null, draft:null, proof:new Set(), run:null, timeline:null, seq:0, raf:null, ctx:null, hitboxes:[] };
const transport = createOrganCouplerTransport(() => interrupt('声音时钟被中断。' + failure));
const node = (tag,text='') => {
  const n=document.createElement(tag);
  n.textContent=text;
  return n;
};
const status = text => { if ($('status').textContent!==text) $('status').textContent=text; };
const modality = () => $('visual').checked ? 'visual' : 'audio';

function readPreselection() {
  return Object.fromEntries(fields.map(field=>[field,$(field).value||null]));
}
function clearResult() {
  $('result').replaceChildren();
  $('result').hidden=true;
  delete $('result').dataset.passed;
}
function clearTimeline() {
  state.timeline=null;
  $('timeline').replaceChildren();
  $('timeline').hidden=true;
  delete $('timeline').dataset.mode;
}
function render() {
  const { draft, proof, run, study }=state;
  const selected=readPreselection();
  const ready=!fields.some(field=>selected[field]!==draft[field]);
  const allProof=modes.every(mode=>proof.has(mode));
  const complete=fields.every(field=>draft[field]!==null);
  $('write').disabled=!!run||ready;
  $('check').disabled=!!run||!ready||!allProof||!complete;
  $('stop').disabled=!run;
  for(const mode of modes) {
    $('play-'+mode).disabled=!!run || (mode!=='reference'&&(!draft.source||!ready)) ||
      (mode==='probe'&&!draft.probe);
    $('proof').dataset[mode]=String(proof.has(mode));
  }
  for(const field of fields) $(field).disabled=!!run;
  const proofName=modality()==='visual'?'仅看记录':'声音呈现记录';
  $('proof').textContent=proofName+'：'+modes.map(mode=>runName[mode]+(proof.has(mode)?'已完成':'待完成')).join('；')+'。';
  const labels=fields.map(field=>Array.from($(field).options).find(x=>x.value===draft[field])?.text||'未写入');
  $('draft').textContent='已写：'+labels.join('／')+'。'+(ready?'':'选择有改动，尚未写入。');
  for (const button of caseButtons) button.setAttribute('aria-pressed',String(button.dataset.oocCase===study.id));
  paint();
}
function reset(id) {
  const study=getOctaveStudy(id);
  if(!study)return;
  if(state.run)interrupt();
  state.study=study;
  state.draft=emptyOctaveDraft(id);
  state.proof.clear();
  for(const field of fields) $(field).value='';
  $('source').options[1].textContent=study.linkLabel+' 联键';
  $('source').options[2].textContent=study.rankLabel;
  $('brief-title').textContent=study.title;
  $('brief').textContent='依次使用中段键 MIDI '+study.keys[0].midi+' 和边缘键 MIDI '+study.keys[1].midi+
    '。本柜 8′ 管列的地址为 MIDI '+study.range.first+'–'+study.range.last+'；先听或看参考，再比较自己的路由。';
  clearResult();
  clearTimeline();
  render();
  status('尚未呈现。');
}
function write() {
  if(state.run)return;
  let d=state.draft;
  const p=readPreselection();
  const sourceChanged=p.source!==d.source, probeChanged=p.probe!==d.probe;
  for(const f of fields) d=updateOctaveDraft(state.study.id,d,f,p[f]);
  if(!d)return;
  state.draft=d;
  if(sourceChanged) { state.proof.delete('mix'); state.proof.delete('probe'); }
  if(probeChanged) state.proof.delete('probe');
  if((sourceChanged&&state.timeline?.mode!=='reference')||(probeChanged&&state.timeline?.mode==='probe'))clearTimeline();
  clearResult();
  render();
  status('已写入草稿；不会自动试听。');
}
function grade() {
  if ($('check').disabled || !panel.open) return;
  const answer=gradeOctaveDraft(state.study.id,state.draft);
  if(!answer?.complete)return;
  const h=node('h4','管路核对结果');
  h.tabIndex=-1;
  const list=node('ul');
  const rows={source:'中段音的来源',probe:'能区分两路径的开关',edge:'边缘键的附加音'};
  for(const f of fields){
    const li=node('li',rows[f]+'：'+(answer[f]?'符合':'再核对'));
    li.dataset.check=f;
    li.dataset.met=String(answer[f]);
    list.append(li);
  }
  const out=$('result');
  out.dataset.passed=String(answer.passed);
  out.replaceChildren(h,list);
  out.hidden=false;
  h.focus();
}
function timeline(run,t) {
  const rows=[];
  const masked=run.mode==='reference';
  for(const e of run.plan.events) if(t>=e.atMs)rows.push({ ...e, sounding:true });
  if(!masked) for(const w of run.plan.witnesses) if(w.reason!=='speaks') {
    const k=state.study.keys.find(k=>k.id===w.keyId);
    const atMs=state.study.leadMs+k.start*state.study.tickMs;
    if(t>=atMs) rows.push({ ...w, atMs, sounding:false });
  }
  if (rows.length===run.rows) return;
  run.rows=rows.length;
  if(!rows.length)return;
  const list=node('ol');
  const shown=rows.sort((a,b)=>a.atMs-b.atMs||a.midi-b.midi);
  for(const row of shown) {
    const pitch='MIDI '+row.midi;
    let label=keys[row.keyId]+' · '+row.atMs+' 毫秒'+(row.sounding?' → '+row.endMs+' 毫秒':'');
    if(masked)label+=' · '+pitch;
    else {
      const route={native:'8′ 原音',coupler:'八度联键',rank:'本部另一列管'}[row.route];
      label+=' · '+route+' · 管位 '+row.address+' · '+pitch;
      if(!row.sounding)label+=row.reason==='out-of-range'?' · 管位超出本柜范围，不发此音':' · 联键已断，不发此音';
    }
    const li=node('li',label);
    li.className=row.sounding?'ooc-event':'ooc-missing';
    Object.assign(li.dataset,{keyId:row.keyId,midi:String(row.midi),atMs:String(row.atMs)});
    if(row.sounding)li.dataset.endMs=String(row.endMs);
    if(!masked)Object.assign(li.dataset,{route:row.route,address:String(row.address),reason:row.reason??'speaks'});
    list.append(li);
  }
  const el=$('timeline');
  el.dataset.mode=run.mode;
  el.replaceChildren(list);
  el.hidden=false;
  state.timeline=run;
}
function detachRun() {
  const run=state.run;
  state.run=null;
  state.seq++;
  if(state.raf!==null)cancelAnimationFrame(state.raf);
  state.raf=null;
  delete $('status').dataset.playing;
  transport.stop();
  return run;
}
function interrupt(message='已停止。'+failure) {
  if(!state.run)return;
  detachRun();
  clearTimeline();
  status(message);
  render();
}
function done(run) {
  const complete=run.modality==='audio'||(run.shown.size===run.plan.events.length&&run.bins.size===Math.ceil(run.plan.durationMs/200));
  timeline(run,run.plan.durationMs);
  detachRun();
  if(complete)state.proof.add(run.mode);
  else clearTimeline();
  status(complete?runName[run.mode]+'已完整呈现。':failure);
  render();
}
function loop(now,run) {
  state.raf=null;
  if(state.run!==run||run.seq!==state.seq)return;
  if(document.hidden||!panel.open){interrupt('已离开展演。'+failure);return;}
  const ms=run.modality==='visual'?now-run.begin:run.sound?.elapsedMs();
  if(!Number.isFinite(ms)){interrupt('呈现时钟不可用。'+failure);return;}
  run.ms=ms;
  if(ms>=0&&ms<run.plan.durationMs) {
    run.bins.add(Math.floor(ms/200));
    run.plan.events.forEach((e,i)=>{if(ms>=e.atMs&&ms<e.endMs)run.shown.add(i);});
    timeline(run,ms);
    paint();
  }
  if(ms>=run.plan.durationMs){done(run);return;}
  state.raf=requestAnimationFrame(t=>loop(t,run));
}
async function play(mode) {
  if(!panel.open||document.hidden||$('play-'+mode).disabled)return;
  const plan=octaveAuditionPlan(state.study.id,state.draft,mode);
  if(!plan)return;
  document.dispatchEvent(new CustomEvent(claim,{detail:'octave'}));
  clearTimeline();
  clearResult();
  const run=state.run={ seq:++state.seq, mode, plan, modality:modality(), begin:performance.now(), ms:-1,
    rows:0,bins:new Set(),shown:new Set(),sound:null };
  status(run.modality==='audio'?'正在准备声音。':'正在呈现固定时序。');
  render();
  if(run.modality==='audio') {
    try{run.sound=await transport.start(plan);}catch{
      if(state.run===run)interrupt('声音不可用，可改用仅看模式。');
      return;
    }
    if(state.run!==run)return;
    if(!run.sound){interrupt('声音未启动。'+failure);return;}
    status('正在播放'+runName[mode]+'。');
  }
  $('status').dataset.playing=mode;
  state.raf=requestAnimationFrame(t=>loop(t,run));
}

const rgba = (r,g,b,a)=>'rgba('+r+','+g+','+b+','+a+')';
function polygon(g,points,fill,stroke) {
  g.beginPath();g.moveTo(...points[0]);
  for(const p of points.slice(1))g.lineTo(...p);
  g.closePath();
  if(fill){g.fillStyle=fill;g.fill();}
  if(stroke){g.strokeStyle=stroke;g.stroke();}
}
function wire(g,points,color,width=1.5,dash=[]) {
  g.beginPath();g.moveTo(...points[0]);
  for(const p of points.slice(1))g.lineTo(...p);
  g.setLineDash(dash);
  g.lineJoin='round';g.lineCap='round';g.lineWidth=width;g.strokeStyle=color;g.stroke();
  g.setLineDash([]);g.lineWidth=1;
}
function paint() {
  const g=state.ctx;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!g||canvas.hidden||!panel.open||w<2||h<2)return;
  const scale=Math.min(window.devicePixelRatio||1,1.6,1400/w);
  const bw=Math.round(w*scale),bh=Math.round(h*scale);
  if(canvas.width!==bw)canvas.width=bw;
  if(canvas.height!==bh)canvas.height=bh;
  g.setTransform(bw/w,0,0,bh/h,0,0);
  const view=$('camera').value==='ceiling';
  const p=(x,y,z=0)=>{
    const k=1/(1+.22*z);
    return [(0.5+(x-.5)*k-(view?.108:.071)*z)*w,(0.52+(y-.52)*k-(view?.185:.115)*z)*h];
  };
  const run=state.run, reveal=run?.mode!=='reference';
  const sounding=run?.plan.events.filter(x=>run.ms>=x.atMs&&run.ms<x.endMs)||[];
  const broken=reveal&&run ? run.plan.witnesses.filter(witness=>{
    const k=state.study.keys.find(x=>x.id===witness.keyId);
    const tick=(run.ms-state.study.leadMs)/state.study.tickMs;
    return witness.reason!=='speaks'&&k.start<=tick&&tick<k.end;
  }) : [];
  const base=sounding.some(r=>r.route==='native');
  const shift=route=>reveal&&sounding.some(r=>r.route===route);
  stage.dataset.activeRoutes=run&&reveal?sounding.map(r=>r.route).join(' '):'';
  const sky=g.createLinearGradient(0,0,w,h);
  sky.addColorStop(0,'#30243f');sky.addColorStop(.63,'#1d1a2a');sky.addColorStop(1,'#161522');
  g.fillStyle=sky;g.fillRect(0,0,w,h);
  for(let i=0;i<9;i++)wire(g,[p(.04+i*.114,.77,-.03),p(.10+i*.1,.76,.94)],'#49405a');
  for(let i=0;i<7;i++)wire(g,[p(.05,.76,i*.15),p(.96,.76,i*.15)],'#49405a');

  const colors={coupler:'#6de3d4',rank:'#e2a478',native:'#ead39a'};
  const deck = view ? 1 : 0;
  const start=p(.48,.72,0), nativeRack=p(.25,.47,.58), rankRack=p(.74,.47,.55), switchPoint=p(.50,.53,.38);
  const rack=(x,side)=>{
    const z=side==='native'?.59:.49;
    const capY=.18, low=.52;
    const left=x-.153,right=x+.153;
    polygon(g,[p(left,capY,z),p(right,capY,z),p(right,capY,z+.17),p(left,capY,z+.17)],'#615066','#a67a82');
    polygon(g,[p(right,capY,z),p(right,low,z),p(right,low,z+.17),p(right,capY,z+.17)],'#362b42','#74566d');
    polygon(g,[p(left,capY,z),p(right,capY,z),p(right,low,z),p(left,low,z)],'#221c2d','#8f6b79');
    for(let i=0;i<8;i++){
      const pipeX=left+.026+i*.035, peak=capY+.05+(side==='native'?i:7-i)*.018;
      const a=p(pipeX,peak,z-.005),b=p(pipeX+.022,low-.02,z-.005);
      const bright=(side==='native'&&((reveal&&base)||shift('coupler')))||(side==='rank'&&shift('rank'));
      const glow=bright&&sounding.length===1?colors[side]:null;
      const bar=g.createLinearGradient(a[0],0,b[0],0);
      bar.addColorStop(0,glow||'#957583');bar.addColorStop(.45,glow||'#caa6a3');bar.addColorStop(1,'#57455e');
      g.fillStyle=bar;g.fillRect(a[0],a[1],b[0]-a[0],b[1]-a[1]);
      wire(g,[[a[0],a[1]],[b[0],a[1]]],glow||'#e4c2ab');
    }
  };
  rack(.25,'native');rack(.74,'rank');
  const kb=[p(.34,.69,0),p(.64,.69,0),p(.61,.65,.19),p(.37,.65,.19)];
  polygon(g,kb,'#9a7f86','#d1a98e');
  polygon(g,[kb[0],kb[1],p(.64,.73,0),p(.34,.73,0)],'#593b57','#c09280');
  for(let i=0;i<8;i++){
    const left=.35+i*.035;
    polygon(g,[p(left,.69,-.001),p(left+.03,.69,-.001),p(left+.03,.66,.15),p(left,.66,.15)],
      i===3&&sounding.length?'#ffe7a7':'#e8d8cb');
  }
  wire(g,[start,p(.38,.60,.2),nativeRack],reveal&&base?colors.native:'#776268',reveal&&base?3:1.5);
  wire(g,[start,switchPoint,nativeRack],shift('coupler')?colors.coupler:'#52777c',shift('coupler')?3:1.5,[5,4]);
  wire(g,[start,p(.65,.60,.2),rankRack],shift('rank')?colors.rank:'#8a615f',shift('rank')?3:1.5,[5,4]);
  if (broken.length) {
    const brokenAt=broken.some(x=>x.reason==='disconnected')?switchPoint:p(.41,.34,.44);
    g.fillStyle='#ffb988';g.beginPath();g.arc(...brokenAt,5,0,2*Math.PI);g.fill();
  }
  const text=(value,x,y,color='#efe2df',font=13)=>{g.font='600 '+font+'px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle=color;g.fillText(value,x,y);};
  text('8′ 管列',...p(.25,.106,.27),'#f2d0a7');
  text(state.study.shift>0?'4′ 管列':'16′ 管列',...p(.74,.106,.27),'#f2d0a7');
  text(reveal?'表情键盘':'参考 · 输出 '+sounding.length+' 音',w*.5,h*.045,sounding.length?'#ffe3ad':'#dcc9d5',11);
  state.hitboxes=[];
  for(const [value,cx,title] of [['coupler',.27,'八度联键'],['rank',.73,'本部音栓']]) {
    const bw=Math.min(w*.38,186),bh=45,x=w*cx-bw/2,y=h*.85-bh/2+deck;
    const chosen=$('source').value===value;
    state.hitboxes.push({value,x,y,w:bw,h:bh});
    g.fillStyle=chosen?'#473644':'#262035';g.fillRect(x,y,bw,bh);
    g.strokeStyle=chosen?'#ffd295':colors[value];g.strokeRect(x+.5,y+.5,bw-1,bh-1);
    const lamp=reduced.matches?0:2;
    g.fillStyle=rgba(255,224,187,chosen?.88:.23);g.fillRect(x+6,y+lamp+5,4,bh-12);
    text(title,w*cx,y+bh/2,chosen?'#ffe9ba':'#f3e3e2',12);
  }
}
function renderer() {
  try{state.ctx=forced.matches?null:canvas.getContext('2d');}catch{state.ctx=null;}
  canvas.hidden=!state.ctx;
  $('fallback').hidden=!!state.ctx;
  $('scene-help').hidden=!state.ctx;
  $('camera').disabled=!state.ctx;
  stage.dataset.renderer=state.ctx?'canvas':'native';
  stage.setAttribute('aria-busy','false');
  paint();
}
function hit(e) {
  const box=canvas.getBoundingClientRect();
  const x=(e.clientX-box.left)*canvas.clientWidth/box.width,y=(e.clientY-box.top)*canvas.clientHeight/box.height;
  return state.hitboxes.find(b=>x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h);
}
canvas.addEventListener('click',e=>{
  if(state.run)return;
  const choice=hit(e);
  if(!choice)return;
  $('source').value=choice.value;
  render();
});
canvas.addEventListener('pointermove',e=>{canvas.style.cursor=!state.run&&hit(e)?'pointer':'';});
canvas.addEventListener('pointerleave',()=>{canvas.style.cursor='';});
$('camera').addEventListener('change',paint);
$('write').addEventListener('click',write);
$('check').addEventListener('click',grade);
$('stop').addEventListener('click',()=>interrupt());
$('reset').addEventListener('click',()=>reset(state.study.id));
$('visual').addEventListener('change',()=>{
  if(state.run)interrupt('已切换呈现方式。'+failure);
  clearTimeline();
  clearResult();
  state.proof.clear();
  status('呈现方式已切换；请用同一方式重新完成三轨。');
  render();
});
for(const field of fields) $(field).addEventListener('change',render);
for(const mode of modes) $('play-'+mode).addEventListener('click',()=>void play(mode));
for(const b of caseButtons)b.addEventListener('click',()=>{if(b.dataset.oocCase!==state.study.id)reset(b.dataset.oocCase);});
document.addEventListener(claim,e=>{if(e.detail==='original')interrupt('已切换到原音栓联接台。'+failure);});
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt('页面不在前台。'+failure);});
window.addEventListener('pagehide',()=>interrupt());
window.addEventListener('resize',paint);
$('entry').addEventListener('click',()=>{
  panel.open=true;
  $('summary').focus({preventScroll:true});
});
if(location.hash==='#ooc-summary')panel.open=true;
panel.addEventListener('toggle',()=>{
  if(!panel.open)interrupt('已关闭进阶柜。'+failure);
  else paint();
});
forced.addEventListener?.('change',renderer);
reduced.addEventListener?.('change',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);
reset('guide');
renderer();
