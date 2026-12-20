import {getStudy, emptyDraft, pitchAt, slidePitch, update, grade, auditionPlan} from './trombone-clef-seam-model.js';
import {projectTromboneClefSeam, hitTromboneClefSeam, drawTromboneClefSeam} from './trombone-clef-seam-scene.js';
import {makeTromboneClefTransport} from './trombone-clef-seam-audio.js';

const label = { bass:'低音谱号', tenor:'次中音谱号' };
const scopes = ['reference','written','instrument'];
const titles = { reference:'听参考', written:'听谱面', instrument:'听滑管' };
const makes = (kind, text) => Object.assign(document.createElement(kind), { textContent:text });
const opt = (value, text) => Object.assign(makes('option', text), { value:String(value ?? '') });
const sayJoin = v => v === 'tie' ? '保持延音' : v === 'attack' ? '单独起音' : '未写';
const integer = el => el.value === '' ? null : +el.value;
const str = v => String(v ?? '');
const own = (study, slot) => study.slots[slot];
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const noteName=m=>names[m%12]+(Math.floor(m/12)-1);
const staffNames=['下加一线','第一线下方一间','第一线','第一间','第二线','第二间','第三线','第三间','第四线','第四间','第五线','第五线上方一间','上加一线','两根上加线之间','上加二线'];
export function mountTromboneClefSeam(root,{leave}={}) {
 const $ = key => root.querySelector('#tcw-'+key);
 const modes = [...root.querySelectorAll('[data-tcw-study]')];
 const syncText = (key, text) => { const e=$(key); if(e && text!==e.textContent)e.textContent=text; };
 const canvas = $('canvas'), audio = makeTromboneClefTransport();
 const forced = matchMedia('(forced-colors: active)'), motion = matchMedia('(prefers-reduced-motion: reduce)');
 let open=false, ctx=null, scene=null, study, draft, slot=0, frame=0, revision=0, playing=null;
 let receipts = new Set(), displayed = null;
 const status = s => syncText('status',s);
 function clearCheck() {
  const box=$('result'); box.hidden=true; box.replaceChildren(); delete box.dataset.pass;
 }
 function stop(word='') {
  revision++;
  audio.stop();
  if(frame)cancelAnimationFrame(frame);
  frame=0; playing=null; displayed=null; $('stop').disabled=true;
  syncText('playhead','试听时钟未启动。');
  if(word)status(word);
  paint();
 }
 function fallback() {
  const hadFocus = document.activeElement === canvas;
  canvas.hidden=true;$('stage-keys').hidden=true;$('fallback').hidden=false;scene=null;
  if(hadFocus&&!document.hidden)$('slot').focus({preventScroll:true});
 }
 function paint() {
  if(!open||root.hidden)return;
  if(forced.matches){fallback();return;}
  canvas.hidden=false;
  try{ctx??=canvas.getContext('2d');}catch{ctx=null;}
  if(!ctx){fallback();return;}
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const view={slot,staff:integer($('staff')),alter:integer($('alter')),position:integer($('position')),partial:integer($('partial')),draft,
   play:displayed,reducedMotion:motion.matches};
  scene=projectTromboneClefSeam(w,h,study,view);
  if(!scene?.boards?.length){fallback();return;}
  $('fallback').hidden=true;$('stage-keys').hidden=false;
  const r=Math.min(2,devicePixelRatio||1), ww=Math.round(w*r), hh=Math.round(h*r);
  if(canvas.width!==ww)canvas.width=ww;if(canvas.height!==hh)canvas.height=hh;
  ctx.setTransform(ww/w,0,0,hh/h,0,0);
  drawTromboneClefSeam(ctx,scene,study,view);
 }
 function syncFields() {
  const row=draft.slots[slot];
  $('slot').value=str(slot);
  for(const key of ['staff','alter','position','partial']) $(key).value=str(row[key]);
  $('join').value=str(draft.join);
 }
 function suite() {
  const rows=draft.slots.map((row,i)=>{
   const cell=own(study,i), clef=cell.clef;
   const note=row.staff===null || row.alter===null?null:pitchAt(clef,row.staff,row.alter);
   const tube=row.position===null || row.partial===null?null:slidePitch(row.position,row.partial);
   return makes('p',(i===0?'接缝前':'接缝后')+' · '+label[clef]+' · 谱面 '+(note?note.name+' / MIDI '+note.midi:'未写')+
    '；滑管 '+(tube===null?'未写':row.position+' 把 / 第 '+row.partial+' 分音 / MIDI '+tube)+'。');
  });
  $('draft').replaceChildren(...rows,makes('p','我的接缝写法：'+sayJoin(draft.join)+'。'));
  $('write-staff').disabled=integer($('staff'))===null || integer($('alter'))===null;
  $('write-slide').disabled=integer($('position'))===null || integer($('partial'))===null;
  $('write-join').disabled=!$('join').value;
  $('check').disabled=!draft.join || draft.slots.some(row=>['staff','alter','position','partial'].some(k=>row[k]===null));
  const heard=[...receipts].filter(k=>k!=='reference');
  syncText('proof','原稿：'+(receipts.has('reference')?'已完整播放':'尚未完整播放')+'；当前草稿：'+(heard.length?heard.map(k=>titles[k]).join('、')+'已完整播放':'尚无完整播放')+'。不评定真实听感或吹奏。');
  paint();
 }
 function load(id='guide') {
  stop(); study=getStudy(id);draft=emptyDraft(id);slot=0;receipts=new Set();clearCheck();
  $('slot').replaceChildren(...[0,1].map(i=>opt(i,(i===0?'接缝前':'接缝后')+' · '+label[own(study,i).clef])));
  const rs=study.staffRange ?? [-2,12];
  const [lo,hi]=Array.isArray(rs)?rs:[rs.min,rs.max];
  $('staff').replaceChildren(opt(null,'未写'),...Array.from({length:hi-lo+1},(_,i)=>opt(lo+i,(staffNames[lo+i+2]??'谱位')+'（'+(lo+i)+'）')));
  $('alter').replaceChildren(opt(null,'未写'),opt(-1,'降半音 ♭'),opt(0,'原谱自然 ♮'),opt(1,'升半音 ♯'));
  $('position').replaceChildren(opt(null,'未写'),...Array.from({length:7},(_,i)=>opt(i+1,'第 '+(i+1)+' 把位')));
  $('partial').replaceChildren(opt(null,'未写'),...[4,5,6].map(n=>opt(n,'第 '+n+' 分音')));
  $('join').replaceChildren(opt(null,'未写'),opt('tie','延音、不重起'),opt('attack','单独起音'));
  const ref=auditionPlan(study.id,null,'reference'), tie=ref.joined;
  syncText('brief',(study.title??(id==='guide'?'首次换谱':'反向换谱'))+' · '+label[own(study,0).clef]+' → '+label[own(study,1).clef]+
   ' · 目标实音 '+noteName(study.referenceMidi)+' · '+ref.seamMs+' 毫秒换谱号。原谱中间'+(tie?'的作曲记号要求延音，只有一个起音。':'的作曲记号要求换谱后单独起音。'));
  $('notation-text').replaceChildren(...study.context.map(n=>makes('li',label[n.clef]+' 素材 · '+
    pitchAt(n.clef,n.staff,n.alter).name+' · '+n.staff+' 谱位 · '+n.atTick*study.tickMs+'–'+n.endTick*study.tickMs+' 毫秒。')));
  for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.tcwStudy===id));
  syncFields();status('先读两张谱的谱号，再独立写下实际选用的把位和分音。');suite();
 }
 function selectSlot(k) {
  if(![0,1].includes(k)||k===slot)return;
  slot=k;syncFields();status('正在写入接缝'+(k?'后':'前')+'的草稿；预选尚未写入。');suite();
 }
 function write(type) {
  if($('write-'+type).disabled)return;
  const actions={
   staff:()=>({type:'staff',slot,staff:integer($('staff')),alter:integer($('alter'))}),
   slide:()=>({type:'slide',slot,position:integer($('position')),partial:integer($('partial'))}),
   join:()=>({type:'join',value:$('join').value}),
  };
  const next=update(study.id,draft,actions[type]());
  if(!next)return;
  stop();draft=next;receipts.delete('written');receipts.delete('instrument');clearCheck();suite();
  status({staff:'已写入谱面位置和临时记号。',slide:'已写入实际把位与分音。',join:'已写入是否重起的判断。'}[type]);
 }
 function check() {
  if($('check').disabled)return;
  const result=grade(study.id,draft), box=$('result');
  const lines={writtenPitch:'谱面读出的实音', notation:'谱号与准确写法', instrumentPitch:'把位与分音响出的目标音',
   stable:'接缝两边的同一配置', join:'延音或重起的写法'};
  box.replaceChildren(makes('h3',result.passed?'通过本例规定的检查':'分开核对谱面、声音和接缝'),
   ...Object.entries(lines).map(([k,name])=>makes('p',name+'：'+(result[k]?'符合':'请复核')+'。')),
   makes('p','同一个实音可以有不同写法或不同可选把位；声音正确不能替代这两项读谱和操作证据。'));
  box.dataset.pass=String(result.passed);box.hidden=false;box.focus();
 }
 async function play(scope) {
  if(!open||root.hidden||!scopes.includes(scope))return;
  const plan=auditionPlan(study.id,scope==='reference'?null:draft,scope);
  if(!plan)return;
  if(scope!=='reference'&&!plan.events.some(e=>e.role===scope)){status('先写入至少一边的实际值，再试听这一路。');return;}
  stop();
  const key=revision, quiet=$('visual-only').checked;
  $('stop').disabled=false;
  status(quiet?'仅看时序，不产生播放凭据。':'等待本地合成声。');
  const compare=plan.state==='invalid-tie'?' · 不能连成一个持续音，试听保留两个实际事件。':'';
  function tick(){
   if(revision!==key||!playing)return;
   const ms=playing.elapsed();
   if(ms===null){stop('呈现中断，不记本轮。');return;}
   if(quiet&&ms>=plan.durationMs){stop('静音时序结束，不计为听过。');return;}
   if(ms>=0&&ms<plan.durationMs){
    const event=plan.events.find(e=>e.role===scope&&e.startMs<=ms&&ms<e.endMs);
    const i=event ? event.slots.length===2?(ms<plan.seamMs?0:1):event.slots[0] : null;
    const a=i===null?null:plan.endpoints[i];
    const next={scope,slot:i,position:scope==='instrument'?a?.position??null:null,partial:scope==='instrument'?a?.partial??null:null};
    if(!displayed||next.slot!==displayed.slot||next.scope!==displayed.scope){displayed=next;paint();}
    syncText('playhead',titles[scope]+' · '+(ms<plan.seamMs?'接缝前':'接缝后')+(quiet?' · 静音时序':''));
   }
   frame=requestAnimationFrame(tick);
  }
  if(quiet){
   const start=performance.now();playing={elapsed:()=>performance.now()-start};frame=requestAnimationFrame(tick);return;
  }
  try{
   const active=await audio.start(plan,finished=>{
    if(revision!==key)return;
    if(finished && (scope==='reference'||plan.endpoints.every(n=>n.midi!==null)))receipts.add(scope);
    stop(finished?'实际呈现完整结束。'+compare:'本轮呈现中断，不记凭据。');suite();
   });
   if(revision!==key)return;
   if(!active){stop('没有开始合成声。');return;}
   playing=active;status('正在呈现 '+titles[scope]+'。'+compare);frame=requestAnimationFrame(tick);
  }catch{if(revision===key)stop('本地声音不可用；可继续用原生选择和静音展示。');}
 }
 $('slot').addEventListener('change',()=>selectSlot(integer($('slot'))));
 for(const key of ['staff','alter','position','partial','join'])$(key).addEventListener('change',suite);
 for(const type of ['staff','slide','join'])$('write-'+type).addEventListener('click',()=>write(type));
 $('check').addEventListener('click',check);
 $('back').addEventListener('click',()=>leave?.());
 $('reset').addEventListener('click',()=>load(study.id));
 $('stop').addEventListener('click',()=>stop('已停止，不记本轮试听。'));
 $('visual-only').addEventListener('change',()=>stop('已切换呈现方式。'));
 for(const k of scopes)$('play-'+k).addEventListener('click',()=>void play(k));
 for(const b of modes)b.addEventListener('click',()=>{if(b.dataset.tcwStudy!==study.id)load(b.dataset.tcwStudy);});
 function nudge(d) {
  const f=$('staff'), list=[...f.options].filter(o=>o.value!=='').map(o=>o.value);
  const i=list.indexOf(f.value);
  f.value=i<0?(list.includes('0')?'0':list[0]):list[Math.max(0,Math.min(list.length-1,i+d))];suite();
  status('谱面预选 '+f.value+'，尚未写入。');
 }
 $('staff-lower')?.addEventListener('click',()=>nudge(-1));
 $('staff-higher')?.addEventListener('click',()=>nudge(1));
 canvas.addEventListener('click',e=>{
  if(!scene||playing)return;
  const r=canvas.getBoundingClientRect(), hit=hitTromboneClefSeam(scene,e.clientX-r.left,e.clientY-r.top);
  if(!hit)return;
  if(hit.kind==='slot')selectSlot(hit.value);
  else if(hit.kind==='staff-step')nudge(hit.value);
  else if(['position','partial'].includes(hit.kind)){
   $(hit.kind).value=str(hit.value);status('预选 '+(hit.kind==='position'?'把位 ':'分音 ')+hit.value+'，尚未写入。');suite();
  }
 });
 canvas.addEventListener('keydown',e=>{
  if(playing||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return;
  if(['Home','End'].includes(e.key)){e.preventDefault();selectSlot(e.key==='Home'?0:1);}
  else if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();nudge(e.key==='ArrowUp'?1:-1);}
 });
 root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('stop').disabled){e.preventDefault();stop('播放已停止。');}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&open)stop('页面不可见，已停止。');});
 forced.addEventListener?.('change',paint);
 if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
 else window.addEventListener('resize',paint);
 load();
 return {
  show({visualOnly=false}={}){root.hidden=false;open=true;if(visualOnly)$('visual-only').checked=true;suite();$('transport').focus();},
  hide(){open=false;stop();root.hidden=true;},
  resetVisit(){load();$('visual-only').checked=false;},
 };
}
