import {TRILL_CASES,gradeTrill,trillPlan} from './trill-notation-model.js';
import {playTrill} from './trill-notation-audio.js';

const fields=['upper','start','tail'];
const titles={upper:'邻音记号',start:'第一音',tail:'收尾界线'};
const labels={
 upper:{written:'按印刷记号',unmarked:'只按调内音'},
 start:{upper:'邻音先起',principal:'主音先起'},
 tail:{short:'少两格',fit:'原界线停',late:'多两格'},
};
const notes=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const name=m=>notes[m%12]+(Math.floor(m/12)-1);
const number=f=>Number((f/48).toFixed(3));
const reference=c=>({upper:'written',start:c.start,tail:'fit'});
const empty=()=>({upper:'',start:'',tail:''});
const paper={ink:'#fff2de',soft:'#c7dce8',amber:'#ffd49b',ice:'#b9eee8',dim:'#84a4b6',edge:'#60899c'};
const make=(tag,copy)=>Object.assign(document.createElement(tag),{textContent:copy});
function glyph(g,copy,x,y,max,fill=paper.ink,size=12,align='center'){
 g.font='700 '+size+'px system-ui,sans-serif';g.textAlign=align;g.textBaseline='middle';g.fillStyle=fill;g.fillText(copy,x,y,Math.max(1,max));
}
function line(g,points,stroke,width=1){
 g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
 g.strokeStyle=stroke;g.lineWidth=width;g.stroke();
}
function polygon(g,points,fill,edge){
 g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();
 g.fillStyle=fill;g.fill();
 if(edge){g.strokeStyle=edge;g.lineWidth=1;g.stroke();}
}

// Coordinates are in CSS content pixels. Perspective depends only on the
// authored time window, not on the current answers or a running audio clock.
export function projectTrillNotation(width,height,caseId){
 const c=TRILL_CASES.find(item=>item.id===caseId);
 if(!c||!Number.isFinite(width)||!Number.isFinite(height)||width<176||height<410)return null;
 const bars=c.slots+Math.max(2,c.cue.length/c.slot);
 const room=width-28;
 const world=(slot,depth,lift=0)=>{
  const scale=1/(1+depth*.21);
  return [width*.5+(slot/bars-.5)*room*scale+(1-scale)*width*.055,177-depth*42-lift*scale];
 };
 const targets=fields.flatMap((field,row)=>{
  const values=Object.keys(labels[field]), cols=values.length, gap=7;
  const w=Math.min(165,Math.floor((width-24-gap*(cols-1))/cols)), whole=cols*w+(cols-1)*gap;
  return values.map((value,i)=>({field,value,x:(width-whole)*.5+i*(w+gap),y:241+row*54,w,h:46}));
 });
 return {width,height,c,bars,world,targets};
}
function prism(g,p,t0,t1,z,fill,top,edge){
 const pad=Math.min(.08,(t1-t0)*.12), l=t0+pad,r=t1-pad,d=.13;
 const a=p(l,z,2),b=p(r,z,2),u=p(l,z,13),v=p(r,z,13),q=p(l,z+d,13),m=p(r,z+d,13);
 polygon(g,[b,p(r,z+d,2),m,v],'#294753',edge);
 polygon(g,[u,v,m,q],top,edge);
 polygon(g,[a,b,v,u],fill,edge);
}
function draw(g,geom,draft,plan){
 const {width:w,height:h,c,bars,world:p,targets}=geom;
 const backdrop=g.createLinearGradient(0,0,w*.64,h);
 backdrop.addColorStop(0,'#34425e');backdrop.addColorStop(.47,'#233b50');backdrop.addColorStop(1,'#172636');
 g.fillStyle=backdrop;g.fillRect(0,0,w,h);
 const glow=g.createRadialGradient(w*.59,109,4,w*.59,109,Math.max(65,w*.52));
 glow.addColorStop(0,'#65bebb26');glow.addColorStop(1,'#65bebb00');g.fillStyle=glow;g.fillRect(0,0,w,231);
 glyph(g,'交替音轨 · 固定下一音',w*.5,18,w-20,paper.amber,14);
 glyph(g,'远侧：邻音　近侧：主音',w*.5,41,w-18,paper.ice,12);
 const shape=(l,r,back,front)=>[p(l,back),p(r,back),p(r,front),p(l,front)];
 polygon(g,shape(0,bars,1.70,-.17),'#284751',paper.edge);
 polygon(g,shape(0,bars,1.12,.69),'#334e62',paper.edge);
 polygon(g,shape(0,bars,.54,.09),'#365662',paper.edge);
 polygon(g,shape(c.slots,bars,1.69,.04),'#634b45a0');
 for(let i=0;i<=Math.floor(bars);i++)line(g,[p(i,1.69),p(i,-.17)],'#9bbac55d');
 for(const z of [.08,.53,.7,1.12,1.20])line(g,[p(0,z),p(bars,z)],'#b0cad05e');
 const seg=c.cue.at/c.slot,to=(c.cue.at+c.cue.length)/c.slot;
 prism(g,p,seg,to,1.36,'#9e734f','#dcb27e',paper.amber);
 if(plan)for(const e of plan.events){
  if(e.track!=='trill')continue;
  const near=e.midi===c.principal;
  prism(g,p,e.at/c.slot,(e.at+e.length)/c.slot,near?.29:.89,near?'#76aaa6':'#576d9a',near?'#afd6c8':'#a9bbe5',near?paper.ice:'#d3dbf0');
 }
 const top=p(seg,1.69,25),front=p(seg,-.17);
 line(g,[p(seg,1.69),front],paper.amber,2);
 line(g,[p(seg,1.69),[top[0],top[1]+5]],paper.amber,1.5);
 glyph(g,'下一音 '+name(c.cue.midi),top[0],top[1]-8,Math.min(w*.37,100),paper.amber,12);
 const [zero,y]=p(0,-.17);
 glyph(g,'0',zero,y+14,32,paper.soft,10);
 glyph(g,number(c.cue.at)+' ms',front[0],front[1]+14,Math.min(65,w*.36),paper.amber,11);
 glyph(g,plan?'当前草稿 · 两音按所选次序交替':'先选邻音、第一音和收尾，再看音块',w/2,213,w-14,paper.ink,12);
 line(g,[[12,228],[w-12,228]],'#7fa2b55c');
 for(const t of targets){
  const active=draft[t.field]===t.value;
  const x=t.x,y=t.y,r=x+t.w,d=y+t.h;
  const color=t.field==='tail'?paper.amber:paper.ice;
  polygon(g,[[x+6,y],[r-6,y],[r,y+6],[x,y+6]],active?'#d6b57c':'#536e7d',color);
  polygon(g,[[x,y+6],[r,y+6],[r,d-5],[x,d-5]],active?'#f5dcb1':'#294654',color);
  polygon(g,[[x,d-5],[r,d-5],[r-5,d],[x+5,d]],active?'#a97559':'#192c3d',color);
  glyph(g,labels[t.field][t.value],x+t.w/2,y+24,t.w-8,active?'#263343':paper.ink,12);
 }
}
function opt(field,c){
 if(field!=='upper')return labels[field];
 return {written:'按印刷记号 · '+name(c.marked),unmarked:'只按调内音 · '+name(c.unmarked)};
}

export function mountTrillNotation(room,host,transport){
 host.innerHTML=`
 <section id="trn-exercise" aria-labelledby="trn-title">
  <header class="trn-head"><div><p class="trn-kicker">ORNAMENT LAB / 读谱练习</p><h2 id="trn-title">双音颤音读谱台</h2></div><button type="button" id="trn-back">关闭选练并返回门牌</button></header>
  <p class="trn-note">这里的颤音只指两个相邻音高的交替，不是同一音高反复。本谱把邻音记号、第一音和收尾分开指定；两份原创例子不规定其他时代、作品或乐器的奏法。</p>
  <div class="trn-row" role="group" aria-label="颤音读谱案例"><button type="button" data-trn-case="guide" aria-pressed="true">01 引导 · 升记号</button><button type="button" data-trn-case="transfer" aria-pressed="false">02 迁移 · 还原记号</button></div>
  <section class="trn-score" aria-labelledby="trn-score-title">
   <h3 id="trn-score-title">读这份谱的三道指示</h3><p id="trn-score"></p><p id="trn-clock"></p>
  </section>
  <figure id="trn-stage" data-renderer="pending" data-ready="false" aria-labelledby="trn-stage-title">
   <h3 id="trn-stage-title">交替轨与下一音的保护线</h3>
   <canvas id="trn-canvas" hidden aria-hidden="true"></canvas>
   <figcaption id="trn-stage-instruction" hidden>点立体小台写入对应选择。原轨的下一音保持不动；过长草稿只会与它重叠，不会推迟它。也可用下方原生输入。</figcaption>
   <p id="trn-fallback" class="trn-note" hidden>空间画面暂不可用；可用下面三个原生菜单写入，同一音轨和保护线会列在草稿中。</p>
  </figure>
  <div class="trn-row trn-fields">
   <label for="trn-upper">邻音记号<select id="trn-upper"></select></label>
   <label for="trn-start">第一音<select id="trn-start"></select></label>
   <label for="trn-tail">收尾界线<select id="trn-tail"></select></label>
  </div>
  <p id="trn-edit-status" class="trn-note" role="status" aria-atomic="true"></p>
  <div id="trn-draft" class="trn-score" data-upper="" data-start="" data-tail=""></div>
  <div class="trn-row trn-actions">
   <button type="button" id="trn-reference">听按谱参照</button><button type="button" id="trn-play" disabled>听当前草稿</button><button type="button" id="trn-stop" disabled>停止回听</button><button type="button" id="trn-check" class="ata-primary">逐项核对草稿</button><button type="button" id="trn-reset">重置本案</button>
  </div>
  <p id="trn-audio" class="trn-note" role="status" aria-atomic="true" data-state="idle" data-mode="">尚未播放。请主动选择回听。</p>
  <section id="trn-result" class="trn-score" aria-label="双音颤音核对结果" tabindex="-1" hidden></section>
  <p class="trn-note">记谱参考：<a href="https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/trill-mark/" rel="noopener noreferrer" target="_blank">MusicXML 颤音标记与第一音</a> · <a href="https://www.w3.org/2021/06/musicxml40/musicxml-reference/examples/accidental-mark-element-ornament/" rel="noopener noreferrer" target="_blank">写在装饰音上的临时记号</a>。本练习不导出谱件，也不验证真实演奏。</p>
 </section>`;
 const q=id=>host.querySelector('#trn-'+id),canvas=q('canvas'),shell=q('stage');
 const forced=matchMedia('(forced-colors: active)');
 let score=TRILL_CASES[0],draft=empty(),geometry=null,handle=null,pending=false,serial=0,candidate=null,activeKind='',resizeFrame=0;
 const selectedPlan=()=>trillPlan(score.id,draft);
 let ctx2d;
 try{ctx2d=canvas.getContext('2d',{alpha:false});}catch{/* Use native inputs. */}
 function enable(){
  q('play').disabled=!selectedPlan();
  q('stop').disabled=!pending&&!handle;
 }
 function phase(state,kind,copy){
  const output=q('audio');
  output.dataset.state=state;output.dataset.mode=kind;
  output.textContent=copy;
 }
 function stop(copy='已停止，本次不计完整回听。',state='stopped'){
  const old=handle,was=pending||!!old,kind=activeKind;
  serial++;handle=null;pending=false;activeKind='';
  old?.stop();enable();
  if(was)phase(state,kind,copy);
  return was;
 }
 function paint(){
  geometry=null;candidate=null;
  let projected=null;
  if(!forced.matches&&ctx2d&&room.open){
   canvas.hidden=false;
   const w=canvas.clientWidth,h=canvas.clientHeight;
   projected=projectTrillNotation(w,h,score.id);
   if(projected){
    const scale=Math.min(2,Math.max(1,devicePixelRatio||1),1800/w);
    const W=Math.round(w*scale),H=Math.round(h*scale);
    if(canvas.width!==W)canvas.width=W;
    if(canvas.height!==H)canvas.height=H;
    ctx2d.setTransform(W/w,0,0,H/h,0,0);
    draw(ctx2d,projected,draft,selectedPlan());
    geometry=projected;
   }
  }
  canvas.hidden=!geometry;q('stage-instruction').hidden=!geometry;q('fallback').hidden=!!geometry;
  shell.dataset.renderer=geometry?'canvas':'native';shell.dataset.ready='true';
 }
 function clearResult(){
  const result=q('result');result.hidden=true;result.replaceChildren();delete result.dataset.pass;
 }
 function display(){
  const panel=q('draft'),plan=selectedPlan();
  Object.assign(panel.dataset,draft);
  const list=fields.map(k=>titles[k]+'：'+(opt(k,score)[draft[k]]||'未写'));
  const structure=plan?plan.events.filter(e=>e.track==='trill').map(e=>name(e.midi)).join(' → '):'三项写齐后显示实际音序';
  const window=plan?Math.max(...plan.events.filter(e=>e.track==='trill').map(e=>e.at+e.length)):null;
  const relation=window===null?'':window<score.cue.at?' · 提前停下 '+number(score.cue.at-window)+' ms':
   window===score.cue.at?' · 与下一音准时交接':' · 与下一音重叠 '+number(window-score.cue.at)+' ms';
  panel.replaceChildren(make('p',list.join('；')+'。'),make('p',structure+relation+'。'),
   make('p','保护线：'+name(score.cue.midi)+' 固定在 '+number(score.cue.at)+' ms 起音。'));
  enable();paint();
 }
 function write(field,value){
  if(!room.open||!fields.includes(field)||!(value===''||Object.hasOwn(labels[field],value))||draft[field]===value)return;
  stop('草稿已改，旧试听已停止。');
  draft={...draft,[field]:value};q(field).value=value;clearResult();display();
  q('edit-status').textContent='已写入'+titles[field]+'：'+(opt(field,score)[value]||'清除选择')+'。未自动回听。';
 }
 function load(c){
  stop('换谱或重置，旧试听已停止。');
  score=c;draft=empty();clearResult();
  for(const b of host.querySelectorAll('[data-trn-case]'))b.setAttribute('aria-pressed',String(b.dataset.trnCase===c.id));
  const accidental=c.id==='guide'?'♯ 升记号':'♮ 还原记号';
  q('score').textContent='主音 '+name(c.principal)+' 写有 tr 与 '+accidental+'。调内邻音 '+name(c.unmarked)+'，装饰记号指向 '+name(c.marked)+'；本谱标明由'+(c.start==='upper'?'邻音':'主音')+'先起。';
  q('clock').textContent='交替段 '+c.slots+' 格，每格 '+number(c.slot)+' ms。到 '+number(c.cue.at)+' ms 交给下一音 '+name(c.cue.midi)+'，不能借它的时值。';
  for(const field of fields){
   q(field).replaceChildren(new Option('未写入',''),...Object.entries(opt(field,c)).map(([value,text])=>new Option(text,value)));
   q(field).value='';
  }
  q('edit-status').textContent='当前谱的草稿为空。';
  phase('idle','','尚未播放。请主动选择回听。');display();
 }
 const kindLabel=kind=>kind==='reference'?'按谱参照':'当前草稿';
 async function audition(kind){
  if(!room.open||document.hidden)return;
  const plan=kind==='reference'?trillPlan(score.id,reference(score)):selectedPlan();
  if(!plan)return;
  if(transport.mute.checked){
   stop('本房已静音。','muted');phase('muted',kind,'本房已静音，仍可读谱和核对草稿。');return;
  }
  stop();transport.claim();
  const token=++serial;activeKind=kind;pending=true;
  phase('pending',kind,'准备回听'+kindLabel(kind)+'。');enable();
  try{
   const ctx=transport.context();
   if(!ctx)throw Error('无声音设备');
   if(ctx.state!=='running')await ctx.resume();
   if(token!==serial)return;
   if(ctx.state!=='running'||!room.open||transport.mute.checked||document.hidden)throw Error('回听已取消');
   handle=playTrill(ctx,plan,{at:ctx.currentTime,destination:ctx.destination,onEnded(){
    if(token!==serial||!handle)return;
    const recoverFocus=document.activeElement===q('stop');
    handle=null;pending=false;activeKind='';enable();
    phase('complete',kind,kindLabel(kind)+'回听结束。此状态不计成绩。');
    if(recoverFocus)q(kind==='reference'?'reference':'play').focus({preventScroll:true});
   }});
   if(!handle?.stop)throw Error('无法调度声音');
   pending=false;phase('playing',kind,'正在回听'+kindLabel(kind)+'。');enable();
  }catch{
   if(token===serial){stop();phase('unavailable',kind,'暂不能回听。仍可在界面核对两音和时点。');}
  }
 }
 function measureEvent(e){
  const rect=canvas.getBoundingClientRect();
  return {x:e.clientX-rect.left-canvas.clientLeft,y:e.clientY-rect.top-canvas.clientTop};
 }
 const hit=({x,y})=>geometry?.targets.find(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h);
 function current(){return room.open&&geometry&&geometry.width===canvas.clientWidth&&geometry.height===canvas.clientHeight;}
 canvas.addEventListener('pointerdown',e=>{
  candidate=null;
  if(!e.isTrusted||e.isPrimary===false||e.button!==0||!current())return;
  const xy=measureEvent(e),target=hit(xy);
  if(target)candidate={geometry,id:e.pointerId,target,xy};
 });
 canvas.addEventListener('pointerup',e=>{
  const start=candidate;candidate=null;
  if(!e.isTrusted||e.isPrimary===false||e.button!==0||!current()||!start||start.geometry!==geometry||start.id!==e.pointerId)return;
  const xy=measureEvent(e),target=hit(xy);
  if(target!==start.target||Math.hypot(xy.x-start.xy.x,xy.y-start.xy.y)>12)return;
  write(target.field,target.value);
 });
 for(const event of ['pointercancel','pointerleave'])canvas.addEventListener(event,()=>{candidate=null;});
 for(const field of fields)q(field).addEventListener('change',()=>write(field,q(field).value));
 for(const b of host.querySelectorAll('[data-trn-case]'))b.addEventListener('click',()=>{
  const chosen=TRILL_CASES.find(c=>c.id===b.dataset.trnCase);if(chosen&&chosen!==score)load(chosen);
 });
 q('reset').addEventListener('click',()=>load(score));
 q('back').addEventListener('click',()=>{
  stop('选练已关闭，试听已停止。');room.open=false;room.querySelector('summary')?.focus();
 });
 q('check').addEventListener('click',()=>{
  if(!room.open)return;
  const g=gradeTrill(score.id,draft),result=q('result'),list=make('ul','');
  const messages={
   upper:'印刷记号单独决定邻音，与第一音的顺序无关。',
   start:'依据本谱的起始指示；改变起始音并不改变记号。',
   tail:'只能占原来的 '+score.slots+' 格，下一音的起点一直固定。',
  };
  for(const field of fields){
   const e=make('li',titles[field]+'：'+(g[field]?'符合本谱。':'请复核。')+messages[field]);
   e.dataset.criterion=field;e.dataset.ok=String(g[field]);list.append(e);
  }
  const cover=make('p',g.passed?'本谱的三个条件均符合。':selectedPlan()?'这份草稿还有需要复核的条件。':'先写齐三项，再逐项核对。');
  result.dataset.pass=String(g.passed);result.replaceChildren(cover,list);result.hidden=false;result.focus();
 });
 q('reference').addEventListener('click',()=>audition('reference'));
 q('play').addEventListener('click',()=>audition('draft'));
 q('stop').addEventListener('click',()=>{
  const old=activeKind;
  if(stop()&&document.activeElement===document.body)q(old==='draft'?'play':'reference').focus({preventScroll:true});
 });
 room.addEventListener('toggle',()=>{
  if(!room.open)stop('选练已关闭，试听已停止。');
  paint();
 });
 transport.mute.addEventListener('change',()=>{
  if(transport.mute.checked){
   if(!stop('本房已静音，回听已停止。','muted'))phase('muted','','本房已静音，仍可核对草稿。');
  }else if(q('audio').dataset.state==='muted')phase('idle','','取消静音。请主动选择回听。');
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('页面不在前台，回听已停止。');});
 addEventListener('pagehide',()=>stop('离开页面，回听已停止。'));
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&(pending||handle)){
   const kind=activeKind;e.preventDefault();stop();
   if(room.open)q(kind==='draft'?'play':'reference').focus({preventScroll:true});
  }
 });
 forced.addEventListener?.('change',paint);
 if(typeof ResizeObserver==='function')new ResizeObserver(()=>{
  // Moving between narrow and wide also rewraps the caption. Repaint outside
  // observer delivery so the fallback/canvas visibility cannot enqueue a loop.
  if(!room.open||!ctx2d||forced.matches||resizeFrame)return;
  resizeFrame=requestAnimationFrame(()=>{
   resizeFrame=0;
   if(!room.open||forced.matches)return;
   if(!geometry||geometry.width!==canvas.clientWidth||geometry.height!==canvas.clientHeight)paint();
  });
 }).observe(shell);
 else addEventListener('resize',paint);
 load(score);
 return {stop,interruptActive(){if(handle)stop('设备中断，回听已停止。');}};
}
