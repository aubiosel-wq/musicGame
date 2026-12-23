import {
  DELAY_CASES, DELAY_ROLES, DELAY_CLAIMS, emptyDelayDraft, gradeDelayDraft,
} from './classroom-delay-audit.js';
import {
  delayAuditGeometry, drawDelayAudit, hitDelayAudit,
} from './classroom-delay-audit-view.js';

const itemOption=(value,label)=>new Option(label,value);
function element(tag,name){
  const el=document.createElement(tag);
  if(name)el.textContent=name;
  return el;
}
const SOURCES='https://ies.ed.gov/ncee/wwc/PracticeGuide/1';

export function mountDelayAudit(root,host){
  host.innerHTML=`
    <header class="cda-head">
      <p class="cda-kicker">S07 / 教师实习模拟 · 教室时间轨</p>
      <h2>复测排程台</h2>
      <p>刚练完做对、隔一段时间仍会做、换场景也能做，是三个不同问题。请查阅八份档案，把三张证据签放进各自的取证槽，再写一句结论。</p>
    </header>
    <p class="cda-boundary">日程、音乐任务和记录完全虚构。这里不等待真实时间，也不采集、评估实际学生或测量教学效果。</p>
    <label for="cda-case">课堂案卷</label>
    <select id="cda-case"></select>
    <section class="cda-brief" aria-labelledby="cda-case-title">
      <h3 id="cda-case-title"></h3>
      <p id="cda-brief"></p>
    </section>
    <div class="cda-map">
      <figure class="cda-scene">
        <canvas id="cda-canvas" aria-hidden="true"></canvas>
        <p id="cda-fallback" class="cda-boundary" hidden>立体时间轨不可用。下方原生工位、签号和档案提供同样的判断与入槽操作。</p>
        <figcaption>延测和迁移是两条取证支路，不是固定先后顺序。点工位或签牌只预选；用原生按钮确认切换或入槽，也可只用键盘。</figcaption>
      </figure>
      <section class="cda-console" aria-labelledby="cda-arrival">
        <p class="cda-kicker">记录盘 / 未核对草稿</p>
        <h3 id="cda-arrival" tabindex="-1"></h3>
        <p id="cda-bay-help"></p>
        <div class="cda-row">
          <label for="cda-bay">预选取证工位</label>
          <select id="cda-bay"></select>
          <button type="button" id="cda-go">到所选工位</button>
        </div>
        <div class="cda-row">
          <label for="cda-ticket">预选签（先查阅下方档案）</label>
          <select id="cda-ticket"></select>
          <button type="button" id="cda-place" disabled>把签放入当前槽</button>
        </div>
        <section id="cda-preview" class="cda-preview" aria-label="当前预选签详情" hidden></section>
        <ol id="cda-draft" aria-label="已入槽的三张证据签"></ol>
      </section>
    </div>
    <p id="cda-status" aria-live="polite" aria-atomic="true"></p>
    <section class="cda-files" aria-labelledby="cda-files-title">
      <div><p class="cda-kicker">卷宗 / 八张取证签</p><h3 id="cda-files-title">对照时间、任务和提示</h3></div>
      <ol id="cda-options" aria-label="签牌的完整档案"></ol>
    </section>
    <section class="cda-review" aria-labelledby="cda-review-title">
      <h3 id="cda-review-title">结案用语</h3>
      <p>有延时记录，不代表已经测到了同一目标的保持；也不能用这组记录概括现实中的所有学生。</p>
      <label for="cda-claim">把哪句结论写入草稿？</label>
      <select id="cda-claim" aria-describedby="cda-claim-preview"></select>
      <p id="cda-claim-preview" class="cda-preview"></p>
      <div class="cda-actions"><button type="button" id="cda-check" class="cda-primary">核对三张证据与结论</button><button type="button" id="cda-reset">清空本案草稿</button></div>
      <section id="cda-result" aria-label="复测排程核对回执" tabindex="-1" hidden></section>
    </section>
    <p class="cda-source">设计参考：<a href="${SOURCES}" target="_blank" rel="noopener noreferrer">美国教育科学研究院：组织教学和学习</a>（建议 1、5、6）。示例中的具体日期不是通用处方。</p>`;
  const $=id=>host.querySelector('#cda-'+id);
  const canvas=$('canvas');
  let context=null;
  try{context=canvas.getContext('2d');}catch{/* Preserve the equivalent native path. */}
  const colorScheme=window.matchMedia('(forced-colors: active)');
  const initial=DELAY_ROLES[0].id;
  const role=id=>DELAY_ROLES.find(x=>x.id===id);
  const sessions=new Map(Object.values(DELAY_CASES).map(entry=>[entry.id,emptyDelayDraft()]));
  let entry=Object.values(DELAY_CASES)[0], arrival=initial, bay=initial, selectedTicket=null, grade=null;
  let geometry=null, hover=null, frame=0;
  const current=()=>sessions.get(entry.id);
  const ticket=id=>entry.tickets.find(x=>x.id===id);
  const ticketNumber=id=>entry.tickets.findIndex(x=>x.id===id)+1;
  const ticketName=id=>'签 '+ticketNumber(id);
  function evidenceFields(x){
    const details=element('dl');
    for(const [label,key] of [['时间','when'],['任务','task'],['提示','cues'],['记录','record']]){
      details.append(element('dt',label),element('dd',x[key]));
    }
    return details;
  }

  function announce(message){$('status').textContent=message;}
  function paint(){
    if(!root.open||!context||canvas.hidden)return;
    const {width,height}=canvas.getBoundingClientRect();
    if(!width||!height)return;
    const dpr=Math.min(devicePixelRatio||1,2);
    const px=Math.round(width*dpr),py=Math.round(height*dpr);
    if(canvas.width!==px)canvas.width=px;
    if(canvas.height!==py)canvas.height=py;
    context.setTransform(px/width,0,0,py/height,0,0);
    geometry=delayAuditGeometry(width,height,arrival,entry.tickets.map(x=>x.id));
    const marks=Object.fromEntries(DELAY_ROLES.map(({id})=>[id,ticketNumber(current()[id])]));
    drawDelayAudit(context,geometry,{arrival,bay,selectedTicket,round:entry.id==='guide'?'01':'02',marks},hover);
    canvas.dataset.renderer='perspective';
  }
  function redraw(){
    if(frame)return;
    frame=requestAnimationFrame(()=>{frame=0;paint();});
  }
  function applyRenderer(){
    const native=!context||colorScheme.matches;
    canvas.hidden=native;
    $('fallback').hidden=!native;
    $('fallback').dataset.renderer=native?'native-fallback':'';
    geometry=null;hover=null;
    if(native)delete canvas.dataset.renderer;
    redraw();
  }
  function clearReceipt(){
    grade=null;
    const result=$('result');
    result.hidden=true;
    delete result.dataset.outcome;
    result.replaceChildren();
  }
  function renderReceipt(){
    const result=$('result');
    result.hidden=false;
    result.dataset.outcome=grade.passed?'pass':grade.complete?'revise':'incomplete';
    const title=element('h4',grade.passed?'证据与结论可用于本案':grade.complete?'请对照档案再修订':'三张证据和结论尚未写齐');
    if(!grade.complete){
      result.replaceChildren(title);
      result.focus();
      return;
    }
    const rows=element('ul');
    for(const [id,label] of [...DELAY_ROLES.map(x=>[x.id,x.label]),['claim','结论边界']]){
      const row=element('li');
      row.dataset.bay=id;row.dataset.ok=String(grade.checks[id]);
      row.append(element('strong',label+'：'),grade.feedback[id]);
      rows.append(row);
    }
    result.replaceChildren(title,rows);
    result.focus();
  }
  function renderDraft(){
    const saved=current();
    const rows=DELAY_ROLES.map(({id,label})=>{
      const row=element('li');
      row.dataset.bay=id;row.dataset.ticket=saved[id]||'';
      row.append(element('strong',label+' · '),saved[id]?ticketName(saved[id]):'未入槽');
      return row;
    });
    $('draft').dataset.claim=saved.claim||'';
    $('draft').replaceChildren(...rows);
    const claim=DELAY_CLAIMS.find(x=>x.id===saved.claim);
    $('claim-preview').textContent=claim?.description||'可以先比对三处证据，再写结论。';
  }
  function renderState(){
    root.dataset.arrival=arrival;
    root.dataset.bay=bay;
    root.dataset.selectedTicket=selectedTicket||'';
    $('bay').value=bay;
    $('ticket').value=selectedTicket||'';
    $('place').disabled=!selectedTicket;
    $('arrival').textContent=role(arrival).label;
    $('bay-help').textContent=role(arrival).description;
    const selected=ticket(selectedTicket);
    $('preview').hidden=!selected;
    if(selected)$('preview').replaceChildren(element('h4',ticketName(selected.id)+' · 预选档案'),evidenceFields(selected));
    else $('preview').replaceChildren();
    for(const row of $('options').children)row.toggleAttribute('data-selected',row.dataset.ticket===selectedTicket);
    renderDraft();
    redraw();
  }
  function renderCase(){
    $('case-title').textContent=entry.title;
    $('brief').textContent=[entry.target,entry.intro,entry.worked].filter(Boolean).join(' ');
    $('ticket').replaceChildren(itemOption('','尚未选签'),...entry.tickets.map(x=>itemOption(x.id,ticketName(x.id))));
    $('options').replaceChildren(...entry.tickets.map(x=>{
      const row=element('li');
      row.dataset.ticket=x.id;
      row.append(element('h4',ticketName(x.id)));
      row.append(evidenceFields(x));
      return row;
    }));
    $('claim').value=current().claim||'';
    clearReceipt();
    renderState();
  }
  function preselect(kind,id){
    if(kind==='bay'){
      if(!role(id))return;
      bay=id;
      announce('已预选工位：'+role(bay).label+'。');
    }else{
      if(id&&!ticket(id))return;
      selectedTicket=id||null;
      announce(id?'已预选'+ticketName(id)+'，尚未入槽。':'已取消预选签。');
    }
    renderState();
  }
  function contact(event){
    if(!root.open||canvas.hidden||!geometry)return null;
    const rect=canvas.getBoundingClientRect();
    if(rect.width!==geometry.width||rect.height!==geometry.height)paint();
    return hitDelayAudit(geometry,event.clientX-rect.left,event.clientY-rect.top);
  }

  $('case').append(...Object.values(DELAY_CASES).map((x,i)=>itemOption(x.id,(i+1)+' · '+x.title)));
  $('bay').append(...DELAY_ROLES.map(x=>itemOption(x.id,x.label)));
  $('claim').append(itemOption('','尚未写入结论'),...DELAY_CLAIMS.map(x=>itemOption(x.id,x.label)));
  $('case').addEventListener('change',()=>{
    const next=DELAY_CASES[$('case').value];
    if(!next||!Object.hasOwn(DELAY_CASES,next.id)||next===entry)return;
    entry=next;arrival=initial;bay=initial;selectedTicket=null;hover=null;
    announce('已打开案卷：'+entry.title+'。');
    renderCase();
  });
  $('bay').addEventListener('change',()=>preselect('bay',$('bay').value));
  $('ticket').addEventListener('change',()=>preselect('ticket',$('ticket').value));
  $('go').addEventListener('click',()=>{
    arrival=bay;selectedTicket=null;hover=null;
    announce('已到'+role(arrival).label+'。');
    renderState();
    $('arrival').focus({preventScroll:true});
  });
  $('place').addEventListener('click',()=>{
    if(!selectedTicket)return;
    sessions.set(entry.id,{...current(),[arrival]:selectedTicket});
    announce(ticketName(selectedTicket)+'已放入'+role(arrival).label+'；可重新选签替换。');
    clearReceipt();
    renderState();
  });
  $('claim').addEventListener('change',()=>{
    const value=$('claim').value;
    sessions.set(entry.id,{...current(),claim:DELAY_CLAIMS.some(x=>x.id===value)?value:null});
    clearReceipt();
    renderDraft();
    announce(value?'结论已写入草稿。':'已清除结论草稿。');
  });
  $('check').addEventListener('click',()=>{
    grade=gradeDelayDraft(entry.id,current());
    announce('');
    renderReceipt();
  });
  $('reset').addEventListener('click',()=>{
    sessions.set(entry.id,emptyDelayDraft());arrival=initial;bay=initial;selectedTicket=null;hover=null;
    announce('本案草稿已清空。');
    renderCase();
  });
  canvas.addEventListener('click',event=>{
    const item=contact(event);
    if(item)preselect(item.kind,item.id);
  });
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch')return;
    const hit=contact(event);
    if(hit?.id===hover?.id&&hit?.kind===hover?.kind)return;
    hover=hit;canvas.style.cursor=hit?'pointer':'';
    redraw();
  });
  canvas.addEventListener('pointerleave',()=>{hover=null;canvas.style.cursor='';redraw();});
  root.addEventListener('toggle',()=>{
    if(root.open)redraw();
    else{geometry=null;hover=null;canvas.style.cursor='';}
  });
  window.addEventListener('resize',redraw,{passive:true});
  if(context&&typeof ResizeObserver==='function')new ResizeObserver(redraw).observe(canvas);
  colorScheme.addEventListener('change',applyRenderer);
  renderCase();
  applyRenderer();
}
