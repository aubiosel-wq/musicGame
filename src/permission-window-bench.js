import {CASES, CHANNELS, DURATION, SLOTS, createDraft, setEvidence, setIntersection, setDecision, evaluateDraft} from './permission-window-bench-model.js';

const LAYERS = ['work','master'];
const names = {work:'作品层', master:'录音层'};
const fields = {start:'交集起点', end:'交集终点', proposal:'候选预订起点'};
const pageSize = 4;
const lastPage = Math.ceil(SLOTS.length/pageSize)-1;
const pitch = (start,end) => '['+start+'，'+end+')';
const range = record => record ? pitch(record.start,record.end) : '—';
const make = (tag,text) => Object.assign(document.createElement(tag),{textContent:text});

export function mountPermissionWindowBench(door,host){
 host.innerHTML = `<div class="pwb">
  <header class="pwb-brief"><div class="pwb-top"><div><p class="pwb-kicker">RIGHTS DESK / WINDOW OVERLAP</p><h2>双层许可时窗台</h2></div><button id="pwb-close" type="button">合上附台</button></div>
   <p>为同一份虚构申请分别找准作品与录音凭据。申请要连续覆盖六个时段，不是只查首日、末日或合计时长。</p>
   <div class="pwb-actions" role="group" aria-label="选择模拟工单"><button type="button" id="pwb-case-guide">01 · 引导</button><button type="button" id="pwb-case-transfer">02 · 换案</button></div>
   <p id="pwb-request" class="pwb-request"></p><p id="pwb-case-note" class="pwb-note"></p>
  </header>
  <div class="pwb-grid">
   <section class="pwb-panel" aria-labelledby="pwb-board-title"><p class="pwb-kicker">01 / SCOPE &amp; TIME RAILS</p><h3 id="pwb-board-title">卷宗架与双层时轨</h3>
    <p class="pwb-note" id="pwb-board-help">在透视架上放入凭据，再在下方分段取边界。图上的两条彩轨只显示各自凭据，不会替你填交集。数字为边界：含起点、不含终点。</p>
    <canvas id="pwb-canvas" tabindex="0" aria-label="立体卷宗台。方向键选卡或时间边界，回车采用卡片或暂选边界" aria-describedby="pwb-board-help"></canvas>
    <p id="pwb-fallback" class="pwb-note" hidden>立体台不可用。下面的卷宗按钮和时间边界按钮与图上的位置等价。</p>
    <div id="pwb-rails" class="pwb-rails" aria-label="两份已选凭据的时窗"></div>
    <div class="pwb-paper" aria-label="卷宗按钮">
      <section><h4>作品凭据</h4><div id="pwb-work" class="pwb-cards" role="group" aria-label="作品候选卷宗"></div></section>
      <section><h4>录音凭据</h4><div id="pwb-master" class="pwb-cards" role="group" aria-label="录音候选卷宗"></div></section>
    </div>
   </section>
   <section class="pwb-panel" aria-labelledby="pwb-write-title"><p class="pwb-kicker">02 / WRITE THE OVERLAP</p><h3 id="pwb-write-title">把时窗和调度分别写下</h3>
    <p class="pwb-note">先选要写哪一栏，再暂选时间边界，最后按「写入」。交集长度=终点−起点；候选预订固定占六个相邻时段。</p>
    <div class="pwb-actions" role="group" aria-label="待写栏位">
      <button id="pwb-field-start" type="button">交集起点</button><button id="pwb-field-end" type="button">交集终点</button><button id="pwb-field-proposal" type="button">候选预订起点</button>
    </div>
    <div class="pwb-pages"><button id="pwb-slot-prev" type="button" aria-label="较早的边界">较早</button><p id="pwb-page" class="pwb-note"></p><button id="pwb-slot-next" type="button" aria-label="较晚的边界">较晚</button></div>
    <div id="pwb-slots" class="pwb-slots" role="group" aria-label="本页时间边界"></div>
    <p id="pwb-selection" role="status" class="pwb-selection"></p>
    <div class="pwb-actions" role="group" aria-label="明确写入"><button id="pwb-write" type="button" class="pwb-primary" disabled>写入所选栏位</button><button id="pwb-decision-hold" type="button">写入暂缓</button></div>
    <dl id="pwb-draft" class="pwb-draft" aria-label="本次演练草稿"></dl>
    <p class="pwb-note">写入暂缓不会默认任何预订起点。到这一步只改当前练习，不会安排或发布任何内容。</p>
   </section>
  </div>
  <section class="pwb-panel pwb-audit" aria-labelledby="pwb-review-title"><p class="pwb-kicker">03 / READ BACK THE DECISION</p><h3 id="pwb-review-title">单独核对整张草稿</h3><div class="pwb-actions"><button id="pwb-check" type="button" class="pwb-primary" disabled>核对时窗工单</button></div><div id="pwb-result" hidden></div></section>
  <p class="pwb-footer">所有作品、录音、渠道、条款、时间与安排均为虚构。只检查练习给出的连续区间和对象，不解释实际法律、许可、效力或例外，不发布任何素材。</p>
 </div>`;
 const $ = id => host.querySelector('#pwb-'+id);
 const scene = $('canvas');
 let brush = null;
 try { brush = scene.getContext('2d'); } catch { /* Native controls stay available. */ }
 const forced = matchMedia('(forced-colors: active)');
 let caseId = 'guide', draft = createDraft(caseId), field = 'start', slot = null, page = 1, cursor = -1;
 let frame = 0, zones = [];
 const ready = () => door.open && !document.hidden;
 const trusted = ev => ev.isTrusted && ready();
 const current = () => CASES[caseId];
 const visibleSlots = () => SLOTS.slice(page*pageSize,page*pageSize+pageSize);
 const lookup = layer => current().cards[layer].find(c=>c.id===draft[layer]) ?? null;
 function writeText(id,text){const el=$(id);if(el.textContent!==text)el.textContent=text;}
 function clearOutcome(){
  const result = $('result');
  result.hidden = true;
  result.replaceChildren();
  delete result.dataset.passed;
  delete result.dataset.modality;
 }
 function draw(){
  frame=0;
  if(!brush || scene.hidden || !ready())return [];
  const rect=scene.getBoundingClientRect();
  if(rect.width<3||rect.height<3)return [];
  zones=drawBench(scene,brush,rect.width,rect.height,current(),draft,visibleSlots(),slot,cursor);
  scene.dataset.hitZones=JSON.stringify(zones);
  return zones;
 }
 function queue(){if(!frame&&brush&&!scene.hidden&&ready())frame=requestAnimationFrame(draw);}
 function preference(){
  scene.hidden=!brush||forced.matches;
  $('fallback').hidden=!scene.hidden;
  if(scene.hidden){
   if(frame)cancelAnimationFrame(frame);
   frame=0;zones=[];delete scene.dataset.hitZones;
  }else queue();
 }
 function showState(){
  const selection=$('selection');
  const saved=field==='start'?draft.intersectionStart:field==='end'?draft.intersectionEnd:
   draft.decision==='book'?draft.start:null;
  const outside=slot!==null&&field==='proposal'&&slot+DURATION>SLOTS.at(-1);
  const pick=slot===null?'未暂选边界':outside?`从边界 ${slot} 开始已不足六段`:
   saved===slot?`边界 ${slot} 已写入`:`暂选边界 ${slot}，还没有写入`;
  writeText('selection',`${fields[field]} · ${pick}。`);
  selection.dataset.field=field;selection.dataset.slot=slot??'';selection.dataset.value=slot??'';
  for(const k of Object.keys(CASES))$('case-'+k).setAttribute('aria-pressed',String(caseId===k));
  for(const k of Object.keys(fields))$('field-'+k).setAttribute('aria-pressed',String(field===k));
  $('decision-hold').setAttribute('aria-pressed',String(draft.decision==='hold'));
  $('write').disabled=slot===null||outside;
  $('check').disabled=!draft.work||!draft.master||draft.intersectionStart===null||draft.intersectionEnd===null||!draft.decision;
  const list=$('draft');
  for(const k of ['work','master','intersectionStart','intersectionEnd','decision','start'])list.dataset[k]=draft[k]??'';
  const windowText=draft.intersectionStart===null||draft.intersectionEnd===null
   ?(draft.intersectionStart??'—')+' 到 '+(draft.intersectionEnd??'—')
   :pitch(draft.intersectionStart,draft.intersectionEnd);
  const decisionText=draft.decision==='hold'?'暂缓 · 不写候选预订':draft.decision==='book'
    ?'候选 '+pitch(draft.start,draft.start+DURATION)+' · 待核对':'—';
  const pairs=[
   ['作品凭据',lookup('work')?.label??'—'], ['录音凭据',lookup('master')?.label??'—'],
   ['手写共同窗',windowText], ['明确决定',decisionText]
  ];
  list.replaceChildren(...pairs.flatMap(([k,v])=>[make('dt',k),make('dd',v)]));
  const rails=$('rails');
  rails.replaceChildren(...LAYERS.map((layer)=>{
   const card=lookup(layer), el=make('p',card?`${names[layer]} · ${range(card)} · ${CHANNELS[card.channel]}`:`${names[layer]} · 未放入凭据`);
   el.id='pwb-'+layer+'-evidence';el.dataset.pwbRail=layer;el.dataset.card=card?.id??'';
   el.dataset.start=card?.start??'';el.dataset.end=card?.end??'';
   return el;
  }));
  for(const layer of LAYERS){
   for(const b of $(layer).querySelectorAll('[data-pwb-card]'))b.setAttribute('aria-pressed',String(b.dataset.pwbCard===draft[layer]));
  }
  for(const b of $('slots').querySelectorAll('[data-pwb-slot]'))b.setAttribute('aria-pressed',String(Number(b.dataset.pwbSlot)===slot));
  queue();
 }
 function edit(next){
  if(!next||next===draft)return false;
  draft=next;clearOutcome();showState();return true;
 }
 function adopt(layer,id){
  if(!LAYERS.includes(layer)||!current().cards[layer].some(c=>c.id===id))return;
  edit(setEvidence(draft,layer,id));
 }
 function stage(n){
  if(!visibleSlots().includes(n))return;
  slot=n;showState();
 }
 function pickField(which){if(which!==field){field=which;slot=null;showState();}}
 function write(){
  if($('write').disabled||slot===null)return;
  let next;
  if(field==='start')next=setIntersection(draft,slot,draft.intersectionEnd);
  else if(field==='end')next=setIntersection(draft,draft.intersectionStart,slot);
  else next=setDecision(draft,'book',slot);
  if(!edit(next))showState();
 }
 function renderSlots(){
  const el=$('slots');el.dataset.page=String(page);
  el.replaceChildren(...visibleSlots().map(n=>{
   const b=make('button',String(n));b.type='button';b.dataset.pwbSlot=String(n);b.setAttribute('aria-label','暂选边界 '+n);
   b.addEventListener('click',ev=>{if(trusted(ev))stage(n);});
   return b;
  }));
  $('slot-prev').setAttribute('aria-disabled',String(page===0));
  $('slot-next').setAttribute('aria-disabled',String(page===lastPage));
  writeText('page',`边界 ${visibleSlots()[0]}–${visibleSlots().at(-1)} · 第 ${page+1}/${lastPage+1} 段`);
 }
 function changePage(delta){
  const next=page+delta;
  if(next<0||next>lastPage)return;
  page=next;cursor=-1;renderSlots();showState();
 }
 function showCards(){
  for(const layer of LAYERS)$(layer).replaceChildren(...current().cards[layer].map(card=>{
   const b=make('button','');b.type='button';b.dataset.pwbCard=card.id;
   b.append(make('strong',card.label),make('span',`对象 ${card.object} · ${CHANNELS[card.channel]}`),make('span',`许可时窗 ${range(card)}`));
   b.addEventListener('click',ev=>{if(trusted(ev))adopt(layer,card.id);});
   return b;
  }));
 }
 function selectCase(next){
  caseId=next;draft=createDraft(caseId);field='start';slot=null;page=1;cursor=-1;
  const c=current(),r=c.request;
  writeText('request',`${c.title}｜对象 ${r.work} / ${r.master}｜${CHANNELS[r.channel]}｜连续 ${r.duration} 个时段。`);
  writeText('case-note',`${c.caption} 提交前先核对对方原提 ${pitch(r.proposedStart,r.proposedStart+r.duration)}；不用照填原提。`);
  clearOutcome();showCards();renderSlots();showState();
 }
 function assess(){
  if($('check').disabled)return;
  const g=evaluateDraft(caseId,draft);
  const block=$('result');
  const title=make('h4',g.passed?'通过：双层证据、时窗和决定均符合工单':'未通过：分开核对凭据、共同窗与处理决定');
  const cases=[
   ['work','作品的对象和渠道',g.workOK],['master','录音的对象和渠道',g.masterOK],
   ['intersection','手写共同窗',g.intersectionOK],['decision','连续六段的预订或暂缓',g.decisionOK]
  ];
  const list=make('ul','');
  for(const [k,label,ok] of cases){
   const li=make('li',label+'：'+(ok?'符合':'需调整')+'。');
   li.dataset.pwbCriterion=k;li.dataset.pass=String(ok);list.append(li);
  }
  if(draft.decision==='book'){
   list.append(make('li',`当前候选 ${pitch(draft.start,draft.start+DURATION)}：作品层${g.workCovers?'覆盖全窗':'未覆盖全窗'}，录音层${g.masterCovers?'覆盖全窗':'未覆盖全窗'}。`));
  }
  const good=g.overlap;
  if(good) list.append(make('li',`符合对象与渠道的两张凭据共同窗 ${range(good)}，长 ${good.end-good.start} 段。`));
  block.replaceChildren(title,list);block.dataset.passed=String(g.passed);block.dataset.modality='simulation';block.hidden=false;
  title.tabIndex=-1;title.focus({preventScroll:true});title.scrollIntoView({block:'nearest'});
 }
 function reset(){
  if(frame)cancelAnimationFrame(frame);
  frame=0;zones=[];delete scene.dataset.hitZones;selectCase('guide');
 }
 for(const k of Object.keys(CASES))$('case-'+k).addEventListener('click',ev=>{if(trusted(ev)&&k!==caseId)selectCase(k);});
 for(const k of Object.keys(fields))$('field-'+k).addEventListener('click',ev=>{if(trusted(ev))pickField(k);});
 $('slot-prev').addEventListener('click',ev=>{if(trusted(ev))changePage(-1);});
 $('slot-next').addEventListener('click',ev=>{if(trusted(ev))changePage(1);});
 $('write').addEventListener('click',ev=>{if(trusted(ev))write();});
 $('decision-hold').addEventListener('click',ev=>{if(trusted(ev))edit(setDecision(draft,'hold',null));});
 $('check').addEventListener('click',ev=>{if(trusted(ev))assess();});
 $('close').addEventListener('click',ev=>{if(trusted(ev)){door.open=false;reset();door.querySelector('summary')?.focus({preventScroll:true});}});
 door.addEventListener('toggle',()=>{if(door.open)preference();else reset();});
 const takeZone=z=>{if(z.kind==='card')adopt(z.layer,z.id);else if(z.kind==='slot')stage(z.value);};
 scene.addEventListener('click',ev=>{
  if(!trusted(ev)||scene.hidden)return;
  const rect=scene.getBoundingClientRect(),x=ev.clientX-rect.left,y=ev.clientY-rect.top;
  if(frame)cancelAnimationFrame(frame);
  const next=draw().findIndex(z=>x>=z.x&&x<z.x+z.w&&y>=z.y&&y<z.y+z.h);
  if(next>=0){cursor=next;takeZone(zones[next]);queue();}
 });
 scene.addEventListener('keydown',ev=>{
  if(!trusted(ev)||scene.hidden)return;
  if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp','Enter',' '].includes(ev.key)){
   ev.preventDefault();
   if(!zones.length)draw();
   const len=zones.length;
   if(!len)return;
   if(ev.key==='Enter'||ev.key===' '){if(cursor>=0&&cursor<len)takeZone(zones[cursor]);return;}
   const forward=['ArrowRight','ArrowDown'].includes(ev.key);
   cursor=cursor<0?(forward?0:len-1):(cursor+len+(forward?1:-1))%len;queue();
  }
 });
 scene.addEventListener('blur',()=>{cursor=-1;queue();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){if(frame)cancelAnimationFrame(frame);frame=0;}else queue();});
 window.addEventListener('pageshow',queue);
 forced.addEventListener('change',preference);
 if(brush && typeof ResizeObserver==='function')new ResizeObserver(queue).observe(scene.parentElement);
 else window.addEventListener('resize',queue);
 selectCase('guide');preference();
 return reset;
}

function drawBench(scene,g,width,height,current,draft,slots,selected,cursor){
 const w=Math.round(width),h=Math.round(height),dpr=Math.min(Math.max(devicePixelRatio||1,1),2,1600/w);
 const bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(scene.width!==bw||scene.height!==bh){scene.width=bw;scene.height=bh;}
 g.setTransform(bw/w,0,0,bh/h,0,0);g.lineWidth=1;
 const path=(points,kind,color)=>{
  g.beginPath();for(const [i,[x,y]] of points.entries())i?g.lineTo(x,y):g.moveTo(x,y);
  if(kind==='fill'){g.closePath();g.fillStyle=color;g.fill();}else{g.strokeStyle=color;g.stroke();}
 };
 const poly=(points,color)=>path(points,'fill',color);
 const line=(x,y,a,b,color)=>path([[x,y],[a,b]],'line',color);
 const txt=(s,x,y,{size=12,color='#e8eee1',align='left',max}={})=>{
  g.font=`650 ${size}px system-ui,sans-serif`;g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;
  if(max)g.fillText(s,x,y,max);else g.fillText(s,x,y);
 };
 const shade=g.createLinearGradient(0,0,0,h);shade.addColorStop(0,'#182532');shade.addColorStop(1,'#2e4251');
 g.fillStyle=shade;g.fillRect(0,0,w,h);
 const far=w*.49;
 poly([[far-w*.07,0],[far+w*.08,0],[w,h],[0,h]],'#273a48');
 for(let i=-5;i<=5;i++)line(far+i*w*.014,0,far+i*w*.15,h,'#334c58');
 for(let y=28;y<h;y+=30)line(0,y,w,y,'#334958');
 const tones={work:'#efb97d',master:'#9be0d3'};
 const zones=[];
 const gap=8,x0=10,cw=Math.floor((w-2*x0-gap)/2),ch=46;
 for(const [row,layer] of LAYERS.entries()){
  const y=32+61*row,color=tones[layer];
  txt(names[layer],x0,y-9,{color,size:12});
  for(const [i,card] of current.cards[layer].entries()){
   const x=x0+i*(cw+gap),active=draft[layer]===card.id;
   poly([[x,y],[x+cw-5,y],[x+cw,y+5],[x+cw-5,y+ch],[x,y+ch]],active?'#445464':'#2f3d49');
   poly([[x,y],[x+cw-5,y],[x+cw,y+5],[x+3,y+5]],active?color:'#53717a');
   g.strokeStyle=active?color:'#83929a';g.strokeRect(x+.5,y+.5,cw-5,ch-1);
   txt(card.object+' / '+CHANNELS[card.channel],x+7,y+19,{max:cw-14,size:11,color:active?'#fff3df':'#e1e8e8'});
   txt(range(card)+(active?' · 已选':''),x+7,y+34,{max:cw-14,size:11,color});
   zones.push({kind:'card',layer,id:card.id,x,y,w:cw,h:ch});
  }
 }
 const a=20,right=w-15,p=(right-a)/24,trackA=183,trackB=215,trackR=245;
 const rails=[['作品',trackA,'work'],['录音',trackB,'master'],['草稿',trackR,'draft']];
 for(const [caption,y,k] of rails){
  txt(caption,a,y-9,{size:10,color:k==='draft'?'#dcdfd8':tones[k]});
  for(let i=0;i<24;i++){
   g.fillStyle=i%2?'#20313e':'#2c424e';g.fillRect(a+i*p,y,p-1,9);
  }
  const card=k==='draft'?(draft.intersectionStart!==null&&draft.intersectionEnd!==null&&draft.intersectionEnd>draft.intersectionStart
   ?{start:draft.intersectionStart,end:draft.intersectionEnd}:null):current.cards[k].find(c=>c.id===draft[k]);
  if(card){
   g.fillStyle=k==='draft'?'#dce0d3':tones[k];g.fillRect(a+card.start*p,y,(card.end-card.start)*p,9);
   line(a+card.start*p,y-3,a+card.start*p,y+11,'#ffffff');line(a+card.end*p,y-3,a+card.end*p,y+11,'#ffffff');
   txt(range(card),right,y-9,{size:10,color:'#fff3dc',align:'right'});
  }
 }
 for(const i of [0,6,12,18,24])txt(String(i),a+i*p,263,{align:'center',size:10,color:'#c3d3d9'});
 txt('分段选位 · 待写边界',x0,285,{size:11,color:'#f3ddba'});
 const sg=4,sw=Math.floor((w-2*x0-3*sg)/4),sy=303,sh=45;
 for(const [i,n] of slots.entries()){
  const x=x0+i*(sw+sg),active=n===selected;
  poly([[x,sy],[x+sw-3,sy],[x+sw,sy+4],[x+sw-3,sy+sh],[x,sy+sh]],active?'#604a43':'#2d4351');
  g.strokeStyle=active?'#f5cf98':'#81919b';g.strokeRect(x+.5,sy+.5,sw-3,sh-1);
  txt(String(n),x+sw/2,sy+sh/2,{align:'center',size:14,color:active?'#fbe2b8':'#e2edef'});
  zones.push({kind:'slot',value:n,x,y:sy,w:sw,h:sh});
 }
 if(cursor>=0&&cursor<zones.length){
  const q=zones[cursor];g.strokeStyle='#c3f3e8';g.lineWidth=2;g.strokeRect(q.x+2,q.y+2,q.w-6,q.h-4);g.lineWidth=1;
 }
 return zones;
}
