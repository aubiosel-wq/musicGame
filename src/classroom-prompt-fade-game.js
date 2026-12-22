import {
  FADE_STATIONS, FADE_CASES, FADE_SOURCES, createFadeDraft, writeFadeDraft, gradeFadeDraft,
} from './classroom-prompt-fade-model.js';

const DESK_NAMES = ['观察证据', '复测设计', '结论边界'];
const MATERIALS = [
  { light:'#a4e7d5', top:'#345d60', front:'#244447', edge:'#4d7778' },
  { light:'#ffe0a6', top:'#625543', front:'#4a392c', edge:'#887353' },
  { light:'#d4c4ef', top:'#535175', front:'#39394e', edge:'#746c94' },
];

function target(id, x, y, width, height) {
  return { id, x, y, width, height, left:x-width/2, top:y-height/2 };
}

export function promptFadeGeometry(width, height, arrival, choiceIds) {
  // Stage floor and all three desks share a perspective camera. The vanishing point shifts
  // toward the destination's lateral axis through the new lens pose after a confirmed move.
  const current = FADE_STATIONS.findIndex(station => station.id === arrival);
  const viewShift = (Math.max(0, current)-1)*.064*width;
  const project = (x, z) => {
    const t = 1/(1+1.1*z);
    return [width/2+viewShift*(1-t)+x*(width-20)*t, height*.23+height*.64*t];
  };
  const poses = FADE_STATIONS.map(({ id }, i) => {
    const position = i-1;
    const depth = .71 + Math.abs(i-Math.max(0,current))*.16;
    const [x,y] = project(position*.51,depth);
    return { id,x,y,depth,position };
  });
  const gap = Math.min(...poses.slice(1).map((pose,i)=>pose.x-poses[i].x));
  const deskWidth = Math.max(44, Math.min(166, width*.24, gap-5));
  const stations = poses.map(({ id,x,y,depth,position }) => ({
    ...target(id,x,y-20,deskWidth,56),depth,position,
  }));
  const stride = Math.min(132, (width-14)/choiceIds.length);
  const chipWidth = Math.max(44, stride-8);
  const middle = (choiceIds.length-1)/2;
  const chips = choiceIds.map((id,i) => target(id,width/2+(i-middle)*stride,height*.77,chipWidth,52));
  return { project, stations, chips, width, height };
}

function shape(c, points, fill, stroke) {
  c.beginPath();
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.stroke();}
}
function line(c, a, b, color, width=1) {
  c.beginPath();c.moveTo(...a);c.lineTo(...b);c.strokeStyle=color;c.lineWidth=width;c.stroke();c.lineWidth=1;
}
function words(c, text, x, y, ink, { size=12, max, align='center' }={}) {
  c.fillStyle=ink;c.font='700 '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';
  if(max)c.fillText(text,x,y,max);else c.fillText(text,x,y);
}
function contains(r,x,y) {
  return x>=r.left && x<r.left+r.width && y>=r.top && y<r.top+r.height;
}

function draw(c, g, s, marker, hover) {
  const { width:w, height:h, project, stations, chips }=g;
  const background=c.createLinearGradient(0,0,0,h);
  background.addColorStop(0,'#253b4e');background.addColorStop(.52,'#142531');background.addColorStop(1,'#0e1722');
  c.fillStyle=background;c.fillRect(0,0,w,h);

  // Backlit acoustic panels, a floor grid, and the destination floor track are all projected.
  const a=project(-.65,1.55),b=project(.65,1.55);
  shape(c,[[a[0],42],[b[0],42],b,a],'#24384a','#536576');
  for(let i=-6;i<=6;i++){
    const x=i*.092;
    const [sx,sy]=project(x,1.55);
    line(c,[sx,59],[sx,sy],'#496179',i%3===0?2:1);
  }
  const light=c.createLinearGradient(a[0],66,b[0],66);
  light.addColorStop(0,'#f1be7f16');light.addColorStop(.5,'#f9dc9b80');light.addColorStop(1,'#f1be7f16');
  c.fillStyle=light;c.fillRect(a[0]+4,46,b[0]-a[0]-8,7);
  shape(c,[a,b,project(.49,0),project(-.49,0)],'#233444','#526471');
  for(let i=-4;i<=4;i++)line(c,project(i/7,1.55),project(i/8.3,0),'#394f63');
  for(const z of [.06,.28,.54,.83,1.18])line(c,project(-.52,z),project(.52,z),'#4c657566');
  const arrival=stations.find(desk=>desk.id===s.arrival);
  const selected=stations.find(desk=>desk.id===s.station);
  shape(c,[
    project(arrival.position*.51-.09,arrival.depth),
    project(arrival.position*.51+.09,arrival.depth),
    project(arrival.position*.25+.10,.07),
    project(arrival.position*.25-.10,.07),
  ], '#f6d89522');
  if(arrival!==selected)line(c,[arrival.x,arrival.y+35],[selected.x,selected.y+35],'#d5dfe5',2);

  for(const desk of [...stations].sort((x,y)=>y.depth-x.depth)){
    const i=FADE_STATIONS.findIndex(item=>item.id===desk.id);
    const { x,y,width }=desk, { light:ink,top,front,edge }=MATERIALS[i];
    const reached=desk.id===s.arrival, queued=desk.id===s.station&&!reached;
    const isHover=hover?.id===desk.id;
    const xx=width*.42;
    const rim=[[x-xx,y+5],[x+xx,y+5],[x+xx*.74,y-18],[x-xx*.74,y-18]];
    shape(c,[[x-xx*1.06,y+18],[x+xx*1.06,y+18],[x+xx*.75,y+9],[x-xx*.77,y+9]],'#101c2d');
    shape(c,[rim[0],rim[1],[rim[1][0],rim[1][1]+10],[rim[0][0],rim[0][1]+10]],front,edge);
    shape(c,[rim[1],rim[2],[rim[2][0],rim[2][1]+8],[rim[1][0],rim[1][1]+10]],front,edge);
    c.lineWidth=reached||queued||isHover?2:1;
    shape(c,rim,reached||isHover?top:'#263a4b',reached||queued||isHover?ink:edge);
    c.lineWidth=1;
    words(c,DESK_NAMES[i],x,y-5,ink,{size:12,max:width*.76});
    const number=marker[desk.id];
    words(c,number?'签 '+number:reached?'已到达':queued?'已预选':'待到达',
      x,y+25,'#f7f4ee',{size:10,max:width*.93});
    if(reached||queued){
      const tip=y-24, corners=[[x-5,tip-7],[x+5,tip-7],[x,tip]];
      shape(c,corners,reached?ink:'#283b4b',ink);
    }
  }

  // Desk dispatch rail: a face-up candidate card is an affordance, never the write action.
  const baseY=h*.77, shelfL=chips[0].left, shelfR=chips.at(-1).left+chips.at(-1).width;
  shape(c,[[shelfL-4,baseY+21],[shelfR+4,baseY+21],[shelfR,baseY+29],[shelfL,baseY+29]],'#323546','#717a89');
  for(const [i,chip] of chips.entries()){
    const {x,y,width}=chip, lit=chip.id===s.choice, isHover=chip.id===hover?.id;
    const frame=[[x-width*.45,y+19],[x+width*.45,y+19],[x+width*.39,y-17],[x-width*.39,y-17]];
    c.lineWidth=(lit||isHover)?2:1;
    shape(c,frame,lit?'#d8e8df':isHover?'#405d6a':'#2d4055',lit?'#fff7e0':'#97a9b9');
    c.lineWidth=1;
    words(c,'签 '+(i+1),x,y,lit?'#233448':'#f4f7fb',{max:width*.7,size:13});
  }
  words(c,'提示撤除观察台',13,22,'#edf5f5',{max:w*.62,align:'left'});
  words(c,'虚构课堂',w-13,22,'#c5d2e0',{size:10,max:w*.25,align:'right'});
  const footer = s.choice ? '已预选 · 请按写入' : '选签不会写入草稿';
  words(c,footer,w/2,h-16,'#cfdbdf',{size:11,max:w-22});
}

const get=(root,id)=>root.querySelector('#cpf-'+id);
function option(value,text) { return new Option(text,value); }
function listItem(text) {
  const element=document.createElement('li');element.textContent=text;return element;
}

function init(root,host){
  host.innerHTML=`
    <p class="cpf-kicker">TEACHING PRACTICUM / 观察与复测</p>
    <h2>提示撤除观察台</h2>
    <p>做对不等于可以独立迁移。走到三个工位，分别选择能说明问题的记录、一项复测设计和一句不越界的结论。</p>
    <p class="cpf-note">静音原创练习。课堂与作答均为虚构，仅用于复核证据判断，不是实际学生评估或教学效果证明。</p>
    <div class="cpf-row"><label for="cpf-case">选择案卷</label><select id="cpf-case"></select></div>
    <section class="cpf-case" aria-labelledby="cpf-case-title">
      <h3 id="cpf-case-title"></h3><p id="cpf-brief"></p>
    </section>
    <div class="cpf-workspace">
      <section class="cpf-room" aria-label="三站观察空间">
        <canvas id="cpf-canvas" aria-hidden="true"></canvas>
        <p id="cpf-fallback" class="cpf-note" hidden>空间画面不可用。用工位和判断签的原生菜单，可以完成同一条路线。</p>
        <p class="cpf-help">点立体工位或签只会预选。实际到站、写入签，都要按对应的原生按钮。</p>
        <div class="cpf-row">
          <label for="cpf-station">预选工位</label>
          <select id="cpf-station"></select>
          <button type="button" id="cpf-go">走到所选工位</button>
        </div>
        <ol id="cpf-draft" aria-label="已写入的三站草稿"></ol>
      </section>
      <section class="cpf-desk" aria-labelledby="cpf-arrival">
        <h3 id="cpf-arrival" tabindex="-1"></h3>
        <p id="cpf-prompt"></p>
        <ol id="cpf-options" aria-label="当站判断签和完整证据"></ol>
        <div class="cpf-choice">
          <label for="cpf-choice">预选判断签（完整内容见上）</label>
          <select id="cpf-choice" aria-describedby="cpf-choice-hint"></select>
          <button type="button" id="cpf-write" disabled>写入当前工位</button>
        </div>
        <p id="cpf-choice-hint" class="cpf-help">编号对应上面的完整判断签。可回到观察台对照；走动不会改动已写的草稿。</p>
      </section>
    </div>
    <p id="cpf-status" role="status" aria-atomic="true"></p>
    <div class="cpf-row">
      <button type="button" id="cpf-check">核对三份判断</button>
      <button type="button" id="cpf-reset">清空本案草稿</button>
    </div>
    <section id="cpf-result" class="cpf-result" aria-label="本案核对回执" role="status" aria-atomic="true" hidden></section>
    <section class="cpf-source" aria-labelledby="cpf-source-title">
      <h3 id="cpf-source-title">设计依据</h3><ul id="cpf-sources"></ul>
    </section>`;
  const $=id=>get(host,id);
  const c=$('canvas');
  const forced=globalThis.matchMedia?.('(forced-colors: active)');
  const context=c.getContext('2d');
  const initial=FADE_STATIONS[0].id;
  const cases=Object.values(FADE_CASES);
  const fresh=()=>({ station:initial, arrival:initial, choice:null, draft:createFadeDraft(), grade:null });
  const sessions=new Map(cases.map(entry=>[entry.id,fresh()]));
  let entry=cases[0], hovered=null, geometry=null;
  const session=()=>sessions.get(entry.id);
  const activeItems=()=>entry.options[session().arrival];
  const stationLabel=id=>FADE_STATIONS.find(item=>item.id===id).label;
  const itemNumber=(id,choice)=>entry.options[id].findIndex(item=>item.id===choice)+1;

  function announce(text) { $('status').textContent=text; }
  function paint(){
    if(!context||!root.open||c.hidden)return;
    const {width,height}=c.getBoundingClientRect();
    if(!width||!height)return;
    const dpr=Math.min(globalThis.devicePixelRatio||1,2);
    const pw=Math.round(width*dpr),ph=Math.round(height*dpr);
    if(c.width!==pw)c.width=pw;
    if(c.height!==ph)c.height=ph;
    context.setTransform(pw/width,0,0,ph/height,0,0);
    const s=session();
    geometry=promptFadeGeometry(width,height,s.arrival,activeItems().map(item=>item.id));
    const markers=Object.fromEntries(FADE_STATIONS.map(({id})=>[id,itemNumber(id,s.draft[id])]));
    draw(context,geometry,s,markers,hovered);
    c.dataset.renderer='perspective';
  }
  function updateRenderer(){
    const hide=!context||forced?.matches;
    c.hidden=hide;
    $('fallback').hidden=!hide;
    $('fallback').dataset.renderer=hide?'native-fallback':'';
    geometry=null;hovered=null;c.style.cursor='';
    paint();
  }
  function renderDraft(){
    const s=session();
    const rows=FADE_STATIONS.map(({id,label})=>{
      const item=entry.options[id].find(candidate=>candidate.id===s.draft[id]);
      const head=document.createElement('strong');head.textContent=label+'：';
      const li=listItem('');
      li.dataset.cpfSlot=id;li.dataset.choice=item?.id??'';
      li.append(head,item?'签 '+itemNumber(id,item.id)+' · '+item.label:'未写入');
      return li;
    });
    $('draft').replaceChildren(...rows);
  }
  function renderReceipt(){
    const target=$('result'), receipt=session().grade;
    target.hidden=!receipt;
    delete target.dataset.outcome;
    if(!receipt){target.replaceChildren();return;}
    target.dataset.outcome=!receipt.complete?'incomplete':receipt.passed?'pass':'revise';
    const headline=document.createElement('strong');
    headline.textContent=!receipt.complete?'三个工位都需要写入，之后再核对。':receipt.passed?'证据、复测和结论相互支持':'请按回执复核自己的判断';
    target.replaceChildren(headline);
    if(!receipt.complete)return;
    const checks=document.createElement('ol');
    for(const {id,label} of FADE_STATIONS){
      const accepted=receipt.criteria[id];
      const li=listItem(label+(accepted?' · 合适：':' · 待复核：')+receipt.feedback[id]);
      li.dataset.cpfCriterion=id;li.dataset.ok=String(accepted);checks.append(li);
    }
    target.append(checks);
  }
  function updateControls(){
    const s=session();
    $('case').value=entry.id;
    $('station').value=s.station;$('choice').value=s.choice??'';
    $('write').disabled=!s.choice;
    root.dataset.arrival=s.arrival;root.dataset.station=s.station;
    paint();
  }
  function renderDesk(){
    const s=session(), station=FADE_STATIONS.find(item=>item.id===s.arrival);
    $('arrival').textContent='已到达 · '+station.label;
    $('prompt').textContent=entry.prompts?.[station.id]??station.prompt;
    const items=activeItems();
    $('choice').replaceChildren(option('','未预选'),...items.map((item,i)=>option(item.id,'签 '+(i+1)+' · '+item.label)));
    $('options').replaceChildren(...items.map((item,i)=>{
      const li=document.createElement('li'), heading=document.createElement('strong'), detail=document.createElement('p');
      li.dataset.cpfOption=item.id;
      heading.textContent='签 '+(i+1)+' · '+item.label;detail.textContent=item.detail;
      li.append(heading,detail);return li;
    }));
    updateControls();
  }
  function renderCase(){
    $('case-title').textContent=entry.label;$('brief').textContent=entry.brief;
    renderDesk();renderDraft();renderReceipt();
  }
  function chooseStation(id){
    if(!root.open||!FADE_STATIONS.some(item=>item.id===id))return;
    session().station=id;updateControls();
  }
  function chooseChip(id){
    if(!root.open||id&&!activeItems().some(item=>item.id===id))return;
    session().choice=id||null;updateControls();
  }
  $('sources').replaceChildren(...FADE_SOURCES.map(source=>{
    const row=document.createElement('li'), a=document.createElement('a'), note=document.createElement('p');
    a.textContent=source.label;a.href=source.url;a.referrerPolicy='no-referrer';note.textContent=source.note;
    row.append(a,note);return row;
  }));
  $('case').replaceChildren(...cases.map(item=>option(item.id,item.label)));
  $('station').replaceChildren(...FADE_STATIONS.map((item,i)=>option(item.id,(i+1)+' · '+item.label)));
  $('case').addEventListener('change',()=>{
    if(!root.open)return;
    const next=FADE_CASES[$('case').value];if(!next||next===entry)return;
    entry=next;hovered=null;announce('已打开 '+entry.label);renderCase();
  });
  $('station').addEventListener('change',()=>chooseStation($('station').value));
  $('choice').addEventListener('change',()=>chooseChip($('choice').value));
  $('go').addEventListener('click',()=>{
    if(!root.open)return;
    const s=session();
    if(s.station!==s.arrival){
      s.arrival=s.station;s.choice=s.draft[s.arrival];hovered=null;renderDesk();
    }
    $('arrival').focus();
  });
  $('write').addEventListener('click',()=>{
    if(!root.open)return;
    const s=session();
    if(!s.choice)return;
    if(s.draft[s.arrival]===s.choice){announce('这张签已在当前工位。');return;}
    const next=writeFadeDraft(entry.id,s.draft,s.arrival,s.choice);
    if(!next)return;
    s.draft=next;s.grade=null;
    announce(stationLabel(s.arrival)+'已写入签 '+itemNumber(s.arrival,s.choice)+'。');
    renderDraft();renderReceipt();updateControls();
  });
  $('check').addEventListener('click',()=>{
    if(!root.open)return;
    session().grade=gradeFadeDraft(entry.id,session().draft);renderReceipt();
  });
  $('reset').addEventListener('click',()=>{
    if(!root.open)return;
    sessions.set(entry.id,fresh());hovered=null;announce('已清空本案草稿。');renderCase();
  });
  function targetAt(event){
    if(!root.open||!geometry)return null;
    const rect=c.getBoundingClientRect(), x=event.clientX-rect.left, y=event.clientY-rect.top;
    const station=geometry.stations.find(item=>contains(item,x,y));
    if(station)return { station:true,id:station.id };
    const chip=geometry.chips.find(item=>contains(item,x,y));
    return chip?{ station:false,id:chip.id }:null;
  }
  c.addEventListener('click',event=>{
    const hit=targetAt(event);
    if(!hit)return;
    if(hit.station)chooseStation(hit.id);else chooseChip(hit.id);
  });
  c.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch')return;
    const hit=targetAt(event);
    if(hovered?.id===hit?.id)return;
    hovered=hit;c.style.cursor=hit?'pointer':'';paint();
  });
  c.addEventListener('pointerleave',()=>{
    if(hovered){hovered=null;c.style.cursor='';paint();}
  });
  root.addEventListener('toggle',()=>{
    if(root.open)paint();
    else {geometry=null;hovered=null;c.style.cursor='';}
  });
  forced?.addEventListener('change',updateRenderer);
  if(context&&globalThis.ResizeObserver)new ResizeObserver(paint).observe(c);
  else if(context)window.addEventListener('resize',paint);
  updateRenderer();renderCase();
}

const root=globalThis.document?.querySelector('#cpf-annex');
const host=root?.querySelector('#cpf-host');
if(host)init(root,host);
