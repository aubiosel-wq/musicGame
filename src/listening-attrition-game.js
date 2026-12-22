import {
  ATTRITION_STATIONS, ATTRITION_CASES, ATTRITION_SOURCES,
  createAttritionDraft, writeAttritionDraft, gradeAttritionDraft,
} from './listening-attrition-model.js';

const materials = [
  {light:'#b8f5dc', face:'#32616a', front:'#244651'},
  {light:'#ffe1ad', face:'#675746', front:'#504235'},
  {light:'#dccdff', face:'#515775', front:'#333e5b'},
];
const mix=(a,b,t)=>a+(b-a)*t;
const indexOf=id=>ATTRITION_STATIONS.findIndex(item=>item.id===id);
const stationLabel=id=>ATTRITION_STATIONS[indexOf(id)]?.label??id;
const area=(id,x,y,width,height)=>({id,x,y,width,height,left:x-width/2,top:y-height/2});
const hitBox=({left,top,width,height},x,y)=>x>=left&&x<left+width&&y>=top&&y<top+height;
const clip=(value,n)=>Array.from(value).slice(0,n).join('');

// All coordinates used to draw and select the scene share the CSS-pixel projection.
// The gallery rows are observational objects, not answer targets.
export function attritionGeometry(width,height,arrival,choiceIds,cameraIndex=Math.max(0,indexOf(arrival))){
  const project=(x,z,lift=0)=>{
    const r=1/(1+.92*z);
    return [width/2+(x-(cameraIndex-1)*.072*(1-r))*(width-22)*r,
      height*.27+height*.61*r-lift*height*r];
  };
  const poses=ATTRITION_STATIONS.map(({id},i)=>{
    const side=(i-1)*.56,depth=.78+Math.abs(i-cameraIndex)*.18;
    const [x,y]=project(side,depth);
    return {id,x,y,depth,side};
  });
  const gap=Math.min(...poses.slice(1).map((p,i)=>p.x-poses[i].x));
  const stationWidth=Math.max(44,Math.min(156,width*.228,gap-5));
  const stations=poses.map(({id,x,y,depth,side})=>({...area(id,x,y-15,stationWidth,50),depth,side}));
  const step=Math.min(150,(width-8)/Math.max(1,choiceIds.length));
  const chipWidth=Math.max(44,Math.min(131,step-5));
  const chips=choiceIds.map((id,i)=>area(id,width/2+(i-(choiceIds.length-1)/2)*step,height*.805,chipWidth,51));
  return {stations,chips,project,width,height};
}

const sequences=['AB','BA'];
function factRows(ledger){
  return sequences.flatMap(order=>['assigned','completed'].map(lane=>{
    const used=new Set();
    const rows=ledger.filter(record=>{
      if(lane==='completed')return record.state==='complete'&&record.completedOrder===order;
      if(record.state==='duplicate'||record.order!==order||used.has(record.seat))return false;
      used.add(record.seat);
      return true;
    });
    return {order,lane,rows};
  }));
}
export function attritionRecordGeometry(width,height,ledger){
  const margin=Math.max(7,Math.min(20,width*.034));
  const cabinetWidth=(width-margin*3)/2, top=Math.max(31,Math.min(38,height*.095));
  const cabinets=sequences.map((order,i)=>({order,left:margin+i*(cabinetWidth+margin),top,width:cabinetWidth,height:height*.30}));
  return factRows(ledger).map(({order,lane,rows})=>{
    const cabinet=cabinets.find(box=>box.order===order);
    const y=cabinet.top+cabinet.height*(lane==='assigned'?.50:.77);
    const cellW=Math.min(30,(cabinet.width-17)/Math.max(4,rows.length));
    const seats=rows.map((record,i)=>({id:record.id,seat:record.seat,state:record.state,
      x:cabinet.left+cabinet.width/2+(i-(rows.length-1)/2)*cellW,y,r:Math.min(9,cellW*.33)}));
    return {order,lane,cabinet,y,seats};
  });
}

function shape(c,points,fill,stroke,w=1){
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.closePath();if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke();}
}
function line(c,points,color,w=1,dash=[]){
  c.beginPath();c.setLineDash(dash);points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.lineWidth=w;c.strokeStyle=color;c.stroke();c.setLineDash([]);
}
function ink(c,value,x,y,fg,size,max){
  c.fillStyle=fg;c.font='740 '+size+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';
  c.fillText(value,x,y,Math.max(1,max));
}
function dot(c,x,y,r,fill,edge){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);
  if(fill){c.fillStyle=fill;c.fill();}if(edge){c.lineWidth=1.35;c.strokeStyle=edge;c.stroke();}
}
function drawFacts(c,w,h,ledger){
  const palette=[{halo:'#bce8df',edge:'#567b80',fill:'#284955'},
    {halo:'#e3d6f5',edge:'#766f94',fill:'#3c405a'}];
  for(const band of attritionRecordGeometry(w,h,ledger)){
    const box=band.cabinet,{top,width,height,left}=box,r=left+width;
    const colors=palette[sequences.indexOf(band.order)];
    if(band.lane==='assigned'){
      shape(c,[[left+5,top-4],[r-5,top-4],[r,top],[left,top]],'#567280',colors.edge);
      shape(c,[[left,top],[r,top],[r,top+height],[left,top+height]],colors.fill,colors.edge);
      ink(c,band.order,left+width/2,top+14,colors.halo,14,width-12);
    }
    const total=band.seats.length;
    ink(c,(band.lane==='assigned'?'已排':'完成')+' '+total,
      left+width*.17,band.y-11,'#f0f3ef',10,width*.30);
    line(c,[[left+6,band.y+11],[r-6,band.y+11]],colors.edge);
    for(const {x,y,r:radius,state} of band.seats){
      const fill=band.lane==='completed'?colors.halo:null;
      dot(c,x,y,radius,fill,colors.halo);
      // A dash records interruption; a notch records no attendance. No score/answer cue.
      if(band.lane==='assigned'&&state==='interrupted')line(c,[[x-radius*.72,y],[x+radius*.72,y]],colors.halo,1.3);
      if(band.lane==='assigned'&&state==='absent')line(c,[[x,y+radius*.48],[x,y+radius*.86]],colors.halo,1.3);
    }
  }
}
function draw(c,g,s,entry,items,trip,hover){
  const {width:w,height:h,project,stations,chips}=g;
  const grad=c.createLinearGradient(0,0,0,h);
  grad.addColorStop(0,'#284957');grad.addColorStop(.53,'#1b3543');grad.addColorStop(1,'#182733');
  c.fillStyle=grad;c.fillRect(0,0,w,h);

  const a=project(-.63,2.1),b=project(.63,2.1),eye=project(0,.02);
  shape(c,[a,b,project(.56,0),project(-.56,0)],'#243f4c','#4c6f77');
  for(const z of [.05,.26,.51,.83,1.17,1.58])line(c,[project(-.54,z),project(.54,z)],'#47636e');
  for(let i=-4;i<=4;i++)line(c,[project(i*.128,2.1),project(i*.132,0)],'#46646e');
  const current=stations.find(x=>x.id===s.arrival),queued=stations.find(x=>x.id===s.station);
  const foot=x=>[x.x,x.y+30];
  line(c,stations.map(foot),'#8fc4b759',1.6,[4,5]);
  if(current!==queued)line(c,[foot(current),foot(queued)],'#d1e9ce',2.2,[4,4]);
  shape(c,[foot(current),[eye[0]+.16*w,h*.749],[eye[0]-.16*w,h*.749]],'#bad3ad16',null);
  for(const bench of [...stations].sort((x,y)=>y.depth-x.depth)){
    const i=indexOf(bench.id),{x,y,width}=bench,t=materials[i],w0=width*.43,w1=w0*.73;
    const reached=bench===current,planned=bench===queued&&!reached,active=hover?.zone==='station'&&hover.id===bench.id;
    const nw=[x-w1,y-16],ne=[x+w1,y-16],se=[x+w0,y+6],sw=[x-w0,y+6];
    shape(c,[[x-w0*1.1,y+21],[x+w0*1.1,y+21],ne,nw],'#132934',null);
    shape(c,[sw,se,[se[0],y+17],[sw[0],y+17]],t.front,'#7b9692');
    shape(c,[se,ne,[ne[0],ne[1]+8],[se[0],y+17]],t.front,'#7b9692');
    shape(c,[nw,ne,se,sw],reached||active?t.face:'#34505e',reached||planned||active?t.light:'#7c9599',reached||planned||active?2:1);
    ink(c,clip(stationLabel(bench.id),6),x,y-4,t.light,12,width*.87);
    const prior=entry.options[bench.id].findIndex(item=>item.id===s.draft[bench.id]);
    ink(c,prior>=0?'已写 '+(prior+1):reached?'已到达':planned?'预选中':'待到达',
      x,y+23,'#f4f6f1',10,width*.91);
  }
  if(trip){
    const from=stations.find(t=>t.id===trip.from),to=stations.find(t=>t.id===trip.to);
    dot(c,mix(from.x,to.x,trip.part),mix(from.y,to.y,trip.part)+31,6.2,'#fbe2ae','#28424a');
  }else{
    dot(c,current.x,current.y+31,3.8,'#e3efd5','#28424a');
  }
  for(const [i,card] of chips.entries()){
    const item=items[i],{x,y,width}=card;
    const chosen=card.id===s.choice,written=card.id===s.draft[s.arrival],active=hover?.zone==='chip'&&hover.id===card.id;
    const lip=width*.435,top=width*.38;
    shape(c,[[x-lip,y+22],[x+lip,y+22],[x+top,y-16],[x-top,y-16]],
      chosen?'#d5eae0':active?'#485f6b':'#2a4655',written?'#a6ebd3':chosen?'#e8f6ed':'#90a7ac',chosen||written?2:1);
    ink(c,(i+1)+' · '+clip(item.short??item.label,5),x,y-5,chosen?'#183743':'#f1f7ef',11,width*.81);
    ink(c,written?'已写':chosen?'预选':'案签',x,y+10,chosen?'#183743':'#d9e9e6',10,width*.81);
  }
  drawFacts(c,w,h,entry.ledger);
  ink(c,trip?'正在换台 · 审计草稿未变':'设计排班 / 完成记录',w/2,16,'#f4e1bd',13,w-18);
  ink(c,'空芯＝排班 · 实芯＝完成 · 事实详见台账',w/2,h-12,'#d6e8e0',10,w-16);
}
function init(root,host){
  host.innerHTML=`
    <p class="lat-kicker">RESEARCH / COMPLETION AUDIT</p>
    <h2>试听缺席复核舱</h2>
    <p>同样多的 AB 和 BA 分配，不等于同样多的完成记录。先核点台账，再拟下轮方案，最后限定能下的结论。</p>
    <p class="lat-note">静音复核：记录、席位、原因全为虚构。不会试听、招募、存储或上传；不把模拟台账当作研究结果。</p>
    <div class="lat-row"><label for="lat-case">选择复核档案</label><select id="lat-case"></select></div>
    <div class="lat-brief"><h3 id="lat-case-title"></h3><p id="lat-brief"></p></div>
    <div class="lat-board">
      <div class="lat-stage">
        <canvas id="lat-canvas" aria-hidden="true"></canvas>
        <p class="lat-help" id="lat-map-help">后方两架按 AB / BA 显示排班与完成。排班圆内的横线表示中断，下方短记号表示未到席。点案签和工位只会预选，走到和写入需分别确认。</p>
        <p class="lat-help" id="lat-fallback" hidden>文字复核：使用工位与方案菜单。下方台账提供相同的逐记录事实；预选不等于到达或写入。</p>
        <div class="lat-row">
          <label for="lat-station">预选工位</label><select id="lat-station"></select><button type="button" id="lat-go">走到所选工位</button>
        </div>
        <ol aria-label="复核草稿" id="lat-draft"></ol>
        <div class="lat-row">
          <button type="button" id="lat-check">核对复核草稿</button><button type="button" id="lat-reset">清空本案草稿</button>
        </div>
      </div>
      <div class="lat-desk">
        <h3 id="lat-arrival" tabindex="-1"></h3>
        <p id="lat-prompt"></p>
        <ul id="lat-options" aria-label="当前工位方案"></ul>
        <div class="lat-row">
          <label for="lat-choice">预选方案（完整内容见上）</label>
          <select id="lat-choice" aria-describedby="lat-choice-hint"></select>
          <button type="button" id="lat-write">写入当前工位</button>
        </div>
        <p class="lat-help" id="lat-choice-hint">编号对应上面的方案；换工位不会改写先前草稿。</p>
        <p id="lat-status" role="status" aria-live="polite" aria-atomic="true"></p>
        <div class="lat-receipt" id="lat-result" role="status" aria-live="polite" aria-atomic="true" data-outcome="incomplete" data-verdict="incomplete" hidden></div>
      </div>
    </div>
    <section class="lat-ledger-box" aria-labelledby="lat-ledger-title">
      <h3 id="lat-ledger-title">逐记录台账 · 设计顺序、完成与原因</h3>
      <table id="lat-ledger">
        <caption>每行是一条虚构记录；重复记录仍可复核，但不能另算一个席位或一次完成。</caption>
        <thead><tr><th scope="col">席位</th><th scope="col">分配</th><th scope="col">完成</th><th scope="col">状态与记录</th></tr></thead>
        <tbody></tbody>
      </table>
    </section>
    <div class="lat-source"><strong>设计依据</strong><ul id="lat-sources"></ul></div>`;
  const get=id=>host.querySelector('#lat-'+id);
  const canvas=get('canvas'), labels=ATTRITION_STATIONS.map(({id,label})=>[id,label]);
  const forced=globalThis.matchMedia?.('(forced-colors: active)');
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const initialStation=ATTRITION_STATIONS[0].id;
  const make=()=>({arrival:initialStation,station:initialStation,choice:null,draft:createAttritionDraft(),grade:null});
  const cases=Object.values(ATTRITION_CASES), cache=new Map(cases.map(c=>[c.id,make()]));
  let entry=cases[0],ctx=null,geom=null,hover=null,travel=null,raf=null;
  const state=()=>cache.get(entry.id);
  const options=(station=state().arrival)=>entry.options[station];
  const announce=value=>{get('status').textContent=value;};
  const option=(value,label)=>{
    const o=document.createElement('option');o.value=value;o.textContent=label;return o;
  };

  function setRenderer(){
    if(root.open&&!forced?.matches&&!ctx){try{ctx=canvas.getContext('2d');}catch{ctx=null;}}
    const fallback=Boolean(forced?.matches||!ctx);
    canvas.hidden=fallback;
    canvas.dataset.renderer=fallback?'native-fallback':'perspective';
    get('fallback').hidden=!fallback;
    get('map-help').hidden=fallback;
    if(fallback&&travel)endTrip(travel);
    paint();
  }
  function paint(){
    if(!root.open||canvas.hidden||!ctx){geom=null;return;}
    const box=canvas.getBoundingClientRect(),w=box.width,h=box.height;
    if(w<1||h<1){geom=null;return;}
    const ratio=Math.min(2,Math.max(1,window.devicePixelRatio||1));
    const bw=Math.round(w*ratio),bh=Math.round(h*ratio);
    if(canvas.width!==bw)canvas.width=bw;
    if(canvas.height!==bh)canvas.height=bh;
    ctx.setTransform(bw/w,0,0,bh/h,0,0);
    const s=state(),items=options(), camera=travel
      ?mix(indexOf(travel.from),indexOf(travel.to),travel.part):indexOf(s.arrival);
    geom=attritionGeometry(w,h,s.arrival,items.map(opt=>opt.id),camera);
    draw(ctx,geom,s,entry,items,travel,hover);
  }
  function update(){
    const s=state(),busy=Boolean(travel);
    root.dataset.arrival=s.arrival;
    root.dataset.station=s.station;
    root.dataset.traveling=String(busy);
    for(const [id] of labels)root.dataset[id]=s.draft[id]??'';
    get('case').value=entry.id;
    get('station').value=s.station;
    get('choice').value=s.choice??'';
    get('case').disabled=busy;
    get('station').disabled=busy;
    get('choice').disabled=busy;
    get('go').disabled=busy||s.station===s.arrival;
    get('write').disabled=busy||!s.choice;
    get('check').disabled=busy;
    get('reset').disabled=busy;
    paint();
  }
  function renderDraft(){
    const s=state();
    get('draft').replaceChildren(...labels.map(([id,label])=>{
      const row=document.createElement('li'),strong=document.createElement('strong');
      strong.textContent=label+'：';
      row.dataset.latDraft=id;
      row.dataset.latSlot=id;
      row.dataset.choice=s.draft[id]??'';
      row.dataset.value=row.dataset.choice;
      const item=options(id).find(x=>x.id===s.draft[id]);
      row.append(strong, item?item.label:'未写入');
      return row;
    }));
  }
  function renderReceipt(){
    const box=get('result'),grade=state().grade;
    box.dataset.outcome=!grade?.complete?'incomplete':grade.passed?'pass':'revise';
    box.dataset.verdict=grade?.verdict??'incomplete';
    box.hidden=!grade;
    box.replaceChildren();
    if(!grade)return;
    const heading=document.createElement('strong');
    heading.textContent=!grade.complete?'三个工位都写入后才能核对。':!grade.passed?'这份复核草稿需调整，请对照回执和台账。':
      '复核成立：已区分分配、完成与能下的结论。';
    box.append(heading);
    if(!grade.complete)return;
    const rows=document.createElement('ol');
    for(const [id,label] of labels){
      const row=document.createElement('li');
      row.dataset.latCriterion=id;
      row.dataset.ok=String(grade.criteria[id]);
      row.textContent=label+' · '+(grade.criteria[id]?'成立：':'待核对：')+grade.feedback[id];
      rows.append(row);
    }
    box.append(rows);
  }
  function renderDesk(){
    const s=state(),id=s.arrival;
    get('arrival').textContent='已到达 · '+stationLabel(id);
    get('prompt').textContent=entry.prompts?.[id]??ATTRITION_STATIONS[indexOf(id)].prompt;
    get('choice').replaceChildren(option('','未预选'),...options().map(({id,label},i)=>option(id,(i+1)+' · '+label)));
    get('options').replaceChildren(...options().map(({id,label,detail},i)=>{
      const row=document.createElement('li'),heading=document.createElement('strong'),copy=document.createElement('p');
      row.dataset.latOption=id;heading.textContent=(i+1)+' · '+label;copy.textContent=detail;
      row.append(heading,copy);return row;
    }));
    update();
  }
  function renderLedger(){
    get('ledger').querySelector('tbody').replaceChildren(...entry.ledger.map(record=>{
      const row=document.createElement('tr'),seat=document.createElement('th');
      row.dataset.id=record.id;row.dataset.assigned=record.order;
      row.dataset.completed=record.completedOrder??'';row.dataset.state=record.state;
      seat.scope='row';seat.textContent=record.seat;
      const assigned=document.createElement('td'),completed=document.createElement('td'),status=document.createElement('td');
      assigned.textContent=record.order;completed.textContent=record.completedOrder??(record.state==='duplicate'?'不另计':'未完成');
      const label=document.createElement('strong'),details=document.createElement('small');
      label.textContent=record.label;details.textContent=record.detail||record.reason;
      status.append(label,details);row.append(seat,assigned,completed,status);
      return row;
    }));
    for(const group of factRows(entry.ledger)){
      const suffix=group.order[0]+group.order[1].toLowerCase();
      canvas.dataset[group.lane+suffix]=String(group.rows.length);
    }
  }
  function renderCase(){
    get('case-title').textContent=entry.label;
    get('brief').textContent=entry.brief;
    renderLedger();renderDesk();renderDraft();renderReceipt();
  }
  function preselectStation(id){
    if(!root.open||travel||indexOf(id)<0)return;
    state().station=id;update();
  }
  function preselectCard(id){
    if(!root.open||travel||id&&!options().some(x=>x.id===id))return;
    state().choice=id||null;update();
  }
  function stopTrip(){
    if(raf!==null)cancelAnimationFrame(raf);
    raf=null;travel=null;hover=null;canvas.style.cursor='';
  }
  function endTrip(t){
    if(travel!==t)return;
    stopTrip();
    if(!root.open){update();return;}
    const s=state();
    s.arrival=t.to;s.station=t.to;s.choice=s.draft[t.to];
    renderDesk();
    announce('已到达'+stationLabel(t.to)+'。');
    get('arrival').focus();
  }
  function go(){
    const s=state();
    if(!root.open||travel||s.arrival===s.station)return;
    const t=travel={from:s.arrival,to:s.station,part:0,started:performance.now()};
    hover=null;canvas.style.cursor='';update();
    if(reduced?.matches||canvas.hidden){endTrip(t);return;}
    announce('正走向'+stationLabel(t.to)+'。');
    const move=now=>{
      if(travel!==t)return;
      if(!root.open){stopTrip();update();return;}
      const raw=Math.min(1,Math.max(0,(now-t.started)/405));
      t.part=raw*raw*(3-2*raw);
      if(raw>=1){endTrip(t);return;}
      paint();raf=requestAnimationFrame(move);
    };
    raf=requestAnimationFrame(move);
  }
  function hit(event){
    if(!root.open||travel||!geom)return null;
    const rect=canvas.getBoundingClientRect(), x=event.clientX-rect.left,y=event.clientY-rect.top;
    const a=geom.stations.find(t=>hitBox(t,x,y));
    if(a)return {zone:'station',id:a.id};
    const b=geom.chips.find(t=>hitBox(t,x,y));
    return b?{zone:'chip',id:b.id}:null;
  }

  get('sources').replaceChildren(...ATTRITION_SOURCES.map(({label,url,note})=>{
    const row=document.createElement('li'),a=document.createElement('a'),p=document.createElement('p');
    a.href=url;a.referrerPolicy='no-referrer';a.textContent=label;p.textContent=note;
    row.append(a,p);return row;
  }));
  get('case').replaceChildren(...cases.map(({id,label})=>option(id,label)));
  get('station').replaceChildren(...labels.map(([id,label],i)=>option(id,(i+1)+' · '+label)));
  get('case').addEventListener('change',()=>{
    const next=ATTRITION_CASES[get('case').value];
    if(!root.open||travel||!next||next===entry)return;
    state().grade=null;state().choice=null;state().station=state().arrival;
    entry=next;state().grade=null;state().choice=null;state().station=state().arrival;
    hover=null;canvas.style.cursor='';renderCase();announce('已打开 '+entry.label+'。');
  });
  get('station').addEventListener('change',()=>preselectStation(get('station').value));
  get('choice').addEventListener('change',()=>preselectCard(get('choice').value));
  get('go').addEventListener('click',go);
  get('write').addEventListener('click',()=>{
    if(!root.open||travel)return;
    const s=state();if(!s.choice)return;
    const next=writeAttritionDraft(entry.id,s.draft,s.arrival,s.choice);
    if(!next||s.draft===next){announce('当前工位的方案没有改动。');return;}
    s.draft=next;s.grade=null;renderDraft();renderReceipt();update();
    announce(stationLabel(s.arrival)+'已写入：'+options().find(x=>x.id===s.choice).label+'。');
  });
  get('check').addEventListener('click',()=>{
    if(!root.open||travel)return;
    state().grade=gradeAttritionDraft(entry.id,state().draft);renderReceipt();
  });
  get('reset').addEventListener('click',()=>{
    if(!root.open||travel)return;
    cache.set(entry.id,make());hover=null;canvas.style.cursor='';renderCase();announce('已清空本案草稿。');
  });
  canvas.addEventListener('click',event=>{
    const chosen=hit(event);if(!chosen)return;
    if(chosen.zone==='station')preselectStation(chosen.id);else preselectCard(chosen.id);
  });
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch')return;
    const next=hit(event);
    if(hover?.id===next?.id&&hover?.zone===next?.zone)return;
    hover=next;canvas.style.cursor=hover?'pointer':'';paint();
  });
  canvas.addEventListener('pointerleave',()=>{
    if(hover){hover=null;canvas.style.cursor='';paint();}
  });
  function clearClosedState(){
    stopTrip();state().station=state().arrival;state().choice=null;state().grade=null;
    announce('');renderReceipt();update();
  }
  // Native summary activation can collapse and reopen before a queued toggle runs.
  // Clear before default collapse, while still allowing native pointer/keyboard activation.
  root.querySelector(':scope > summary').addEventListener('click',event=>{
    if(root.open&&!event.defaultPrevented)clearClosedState();
  });
  root.addEventListener('toggle',()=>{
    if(root.open){setRenderer();return;}
    clearClosedState();
  });
  forced?.addEventListener('change',setRenderer);
  reduced?.addEventListener('change',()=>{if(reduced.matches&&travel)endTrip(travel);});
  if(globalThis.ResizeObserver)new ResizeObserver(paint).observe(canvas);
  else window.addEventListener('resize',paint);
  setRenderer();renderCase();
}

const root=globalThis.document?.querySelector('#lat-annex');
const host=root?.querySelector('#lat-host');
if(host)init(root,host);
