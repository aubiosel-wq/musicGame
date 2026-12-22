import {
  RELOCATION_STATIONS, RELOCATION_CASES, RELOCATION_SOURCES,
  createRelocationDraft, writeRelocationDraft, gradeRelocationDraft,
} from './curation-relocation-model.js';

const colors = [
  { ink:'#f1c591', top:'#664772', body:'#49344d' },
  { ink:'#9ce5dd', top:'#346369', body:'#294755' },
  { ink:'#ebbae7', top:'#65517a', body:'#433752' },
];
const lerp = (a,b,t) => a + (b-a)*t;
const indexOf = id => RELOCATION_STATIONS.findIndex(station => station.id===id);
const stationLabel = id => RELOCATION_STATIONS[indexOf(id)]?.label ?? id;
const area = (id,x,y,width,height) => ({id,x,y,width,height,left:x-width/2,top:y-height/2});
const inside = ({left,top,width,height}, x, y) => x>=left && x<left+width && y>=top && y<top+height;

export function relocationGeometry(width,height,arrival,choiceIds,cameraIndex=Math.max(0,indexOf(arrival))){
  const project=(x,z,lift=0)=>{
    const scale=1/(1+.76*z);
    return [width*.5+(x-(cameraIndex-1)*.086*(1-scale))*(width-18)*scale,
      height*.17+height*.75*scale-lift*height*scale];
  };
  const stationPoses=RELOCATION_STATIONS.map(({id},i)=>{
    const side=(i-1)*.53, depth=.67+Math.abs(i-cameraIndex)*.16;
    const [x,y]=project(side,depth);
    return {id,x,y,depth,side};
  });
  const gap=Math.min(...stationPoses.slice(1).map((item,i)=>item.x-stationPoses[i].x));
  const widthOfDesk=Math.max(44,Math.min(136,width*.229,gap-5));
  const stations=stationPoses.map(({id,x,y,depth,side})=>({...area(id,x,y-20,widthOfDesk,54),depth,side}));
  const stride=Math.min(142,(width-8)/Math.max(1,choiceIds.length));
  const widthOfChip=Math.max(44,Math.min(125,stride-5));
  const chips=choiceIds.map((id,i)=>area(id,width/2+(i-(choiceIds.length-1)/2)*stride,height*.785,widthOfChip,54));
  return {stations,chips,project,width,height};
}

function polygon(c,points,fill,stroke,width=1){
  c.beginPath();
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
}
function line(c,points,color,width=1,dash=[]){
  c.beginPath();c.setLineDash(dash);
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([]);
}
function inscription(c,text,x,y,ink,size,max){
  c.fillStyle=ink;c.font='750 '+size+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';
  c.fillText(text,x,y,max);
}
function ellipse(c,x,y,rx,ry,fill,border){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);
  c.fillStyle=fill;c.fill();
  if(border){c.strokeStyle=border;c.lineWidth=1.3;c.stroke();}
}
const trimmed = (label, count) => [...label].slice(0,count).join('');

function draw(c,g,s,entry,items,trip,hover){
  const {width:w,height:h,project,stations,chips}=g;
  const bg=c.createLinearGradient(0,0,0,h);
  bg.addColorStop(0,'#3b2b4a');bg.addColorStop(.55,'#221e36');bg.addColorStop(1,'#141a29');
  c.fillStyle=bg;c.fillRect(0,0,w,h);

  const L=project(-.7,2.05),R=project(.7,2.05);
  polygon(c,[[L[0],36],[R[0],36],R,L],'#392d46','#ac789470');
  for(let i=-6;i<=6;i++){
    const [x,y]=project(i*.096,2.05);
    line(c,[[x,49],[x,y]],'#735574',i%3===0?2:1);
  }
  const footL=project(-.55,0),footR=project(.55,0);
  polygon(c,[L,R,footR,footL],'#33344b','#8e769066');
  for(const z of [.08,.25,.47,.74,1.08,1.49])line(c,[project(-.57,z),project(.57,z)],'#565568');
  for(let i=-4;i<=4;i++)line(c,[project(i*.16,2.05),project(i*.128,0)],'#565568');
  const strip=c.createLinearGradient(L[0],0,R[0],0);
  strip.addColorStop(0,'#e0a0a413');strip.addColorStop(.5,'#efbb94a0');strip.addColorStop(1,'#e0a0a413');
  c.fillStyle=strip;c.fillRect(L[0]+2,43,R[0]-L[0]-4,5);

  const present=stations.find(item=>item.id===s.arrival), destination=stations.find(item=>item.id===s.station);
  const desksTrail=stations.map(desk=>[desk.x,desk.y+33]);
  line(c,desksTrail,'#edaf8b66',2,[5,5]);
  if(present!==destination)line(c,[[present.x,present.y+33],[destination.x,destination.y+33]],'#ffe1b7',2.4,[5,4]);

  const hub=[present.x,present.y+34];
  for(const [i,card] of chips.entries()){
    const candidate=items[i];
    const chosen=card.id===s.choice||card.id===s.draft[s.arrival];
    const closed=candidate.closed===true;
    const knee=[lerp(hub[0],card.x,.64),lerp(hub[1],card.y,.6)];
    line(c,[hub,knee,[card.x,card.y-17]],closed?'#ec9e95':chosen?'#ffd3a1':'#ac9cc5a4',
      chosen?2.4:1.3,closed?[3,4]:[]);
    if(closed)inscription(c,'×',knee[0],knee[1],'#ffe1cb',15,20);
  }
  for(const desk of [...stations].sort((a,b)=>b.depth-a.depth)){
    const i=indexOf(desk.id),{x,y,width}=desk,{ink,top,body}=colors[i];
    const near=desk===present,pending=desk===destination&&!near,active=hover?.zone==='station'&&hover.id===desk.id;
    const wa=width*.43,wb=wa*.76;
    const a=[x-wa,y+6],b=[x+wa,y+6],d=[x-wb,y-16],f=[x+wb,y-16];
    polygon(c,[[x-wa*1.12,y+19],[x+wa*1.13,y+19],f,d],'#17192d');
    polygon(c,[a,b,[b[0],b[1]+11],[a[0],a[1]+11]],body,'#988099');
    polygon(c,[b,f,[f[0],f[1]+9],[b[0],b[1]+11]],body,'#988099');
    polygon(c,[a,b,f,d],near||active?top:'#463957',near||pending||active?ink:'#9b87a5',near||pending||active?2:1);
    inscription(c,trimmed(stationLabel(desk.id),6),x,y-4,ink,12,width*.80);
    const written=s.draft[desk.id]?entry.options[desk.id].findIndex(opt=>opt.id===s.draft[desk.id])+1:0;
    inscription(c,written?'已写 '+written:near?'已到达':pending?'预选中':'待到达',x,y+25,'#fff1f5',10,width*.9);
  }
  if(trip){
    const from=stations.find(x=>x.id===trip.from),to=stations.find(x=>x.id===trip.to);
    ellipse(c,lerp(from.x,to.x,trip.part),lerp(from.y,to.y,trip.part)+33,6.5,4.8,'#fff0a6','#4a2f46');
  }else{
    ellipse(c,hub[0],hub[1],4.5,3.3,'#ffe5ad');
  }
  for(const [i,card] of chips.entries()){
    const item=items[i],{x,y,width}=card;
    const chosen=card.id===s.choice, written=card.id===s.draft[s.arrival], active=hover?.zone==='chip'&&hover.id===card.id;
    polygon(c,[[x-width*.45,y+21],[x+width*.45,y+21],[x+width*.40,y-16],[x-width*.40,y-16]],
      chosen?'#f4d6b6':active?'#75607e':'#4a405d',chosen?'#fff4dc':written?'#aeeadd':'#b5a3c3',chosen||written?2:1);
    inscription(c,(i+1)+' · '+trimmed(item.short??item.label,5),x,y-5,chosen?'#35263c':'#fff8f3',11,width*.80);
    inscription(c,written?'已写':item.closed?'通道关闭':chosen?'预选':'方案',x,y+10,chosen?'#35263c':'#e9dde9',9,width*.80);
  }
  const title = trip?'正在换站排演':s.arrival==='route'?'替场动线':s.arrival==='setup'?'服务准备与核验':'观众公告草稿';
  inscription(c,title,w*.5,22,'#f9e1c0',13,w-18);
  inscription(c,'点选只预选 · 走台/写入另确认',w*.5,h-15,'#e9dcea',10,w-14);
}

function init(root,host){
  host.innerHTML=`
    <p class="crl-kicker">CURATION / RELOCATION DESK</p>
    <h2>替场承诺排演台</h2>
    <p>原厅不可用。先核对新入口和时刻，再确认观众需要的支持真能按时到位，最后才决定告知什么。</p>
    <p class="crl-note">虚构场馆和观众需求；静音演练。不会预订、发布或通知任何人，不作真实场馆合规判断。</p>
    <div class="crl-row"><label for="crl-case">选择排演档案</label><select id="crl-case"></select></div>
    <div class="crl-brief"><h3 id="crl-case-title"></h3><p id="crl-brief"></p></div>
    <div class="crl-board">
      <div class="crl-stage">
        <canvas id="crl-canvas" aria-hidden="true"></canvas>
        <p class="crl-help" id="crl-map-help">立体彩排图：点选工位或方案只会预选。走到工位、把方案写入草稿都须各自确认。</p>
        <p class="crl-help" id="crl-fallback" hidden>文字排演：使用工位和方案菜单。和空间图一样，预选不等于到达或写入。</p>
        <div class="crl-row">
          <label for="crl-station">预选工位</label><select id="crl-station"></select><button type="button" id="crl-go">走到所选工位</button>
        </div>
        <ol aria-label="替场草稿" id="crl-draft"></ol>
        <div class="crl-row">
          <button type="button" id="crl-check">核对替场草稿</button><button type="button" id="crl-reset">清空本案草稿</button>
        </div>
      </div>
      <div class="crl-desk">
        <h3 id="crl-arrival" tabindex="-1"></h3>
        <p id="crl-prompt"></p>
        <ul id="crl-options" aria-label="当前工位方案"></ul>
        <div class="crl-row">
          <label for="crl-choice">预选方案（完整内容见上）</label>
          <select id="crl-choice" aria-describedby="crl-choice-hint"></select>
          <button type="button" id="crl-write">写入当前工位</button>
        </div>
        <p class="crl-help" id="crl-choice-hint">编号对应上面的方案；换工位不会改写先前草稿。</p>
        <p id="crl-status" role="status" aria-live="polite" aria-atomic="true"></p>
        <div class="crl-receipt" id="crl-result" role="status" aria-live="polite" aria-atomic="true" data-outcome="incomplete" data-verdict="incomplete" hidden></div>
      </div>
    </div>
    <div class="crl-source"><strong>设计依据</strong><ul id="crl-sources"></ul></div>`;
  const get=id=>host.querySelector('#crl-'+id);
  const canvas=get('canvas'), labels=RELOCATION_STATIONS.map(({id,label})=>[id,label]);
  const forced=globalThis.matchMedia?.('(forced-colors: active)');
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const initialStation=RELOCATION_STATIONS[0].id;
  const make=()=>({arrival:initialStation,station:initialStation,choice:null,draft:createRelocationDraft(),grade:null});
  const cases=Object.values(RELOCATION_CASES), cache=new Map(cases.map(c=>[c.id,make()]));
  let entry=cases[0],ctx=null,geom=null,hover=null,travel=null,raf=null;
  const state=()=>cache.get(entry.id);
  const options=(station=state().arrival)=>entry.options[station];
  const announce=value=>{get('status').textContent=value;};
  const option=(value,label)=>{
    const o=document.createElement('option');o.value=value;o.textContent=label;return o;
  };

  function setRenderer(){
    if(!forced?.matches && !ctx){try{ctx=canvas.getContext('2d');}catch{ctx=null;}}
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
      ?lerp(indexOf(travel.from),indexOf(travel.to),travel.part):indexOf(s.arrival);
    geom=relocationGeometry(w,h,s.arrival,items.map(opt=>opt.id),camera);
    draw(ctx,geom,s,entry,items,travel,hover);
  }
  function update(){
    const s=state(),busy=Boolean(travel);
    root.dataset.arrival=s.arrival;
    root.dataset.station=s.station;
    root.dataset.traveling=String(busy);
    root.dataset.walking=String(busy);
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
      row.dataset.crlSlot=id;
      row.dataset.value=s.draft[id]??'';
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
    heading.textContent=!grade.complete?'三个工位都写入后才能核对。':!grade.passed?'这份草稿还不具备告知条件，请对照回执。':
      grade.verdict==='hold'?'暂缓方案成立：不许诺未确认的开场。':'替场方案成立：公告草稿与安排一致。';
    box.append(heading);
    if(!grade.complete)return;
    const rows=document.createElement('ol');
    for(const [id,label] of labels){
      const row=document.createElement('li');
      row.dataset.crlCriterion=id;
      row.dataset.ok=String(grade.criteria[id]);
      row.textContent=label+' · '+(grade.criteria[id]?'成立：':'待核对：')+grade.feedback[id];
      rows.append(row);
    }
    box.append(rows);
  }
  function renderDesk(){
    const s=state(),id=s.arrival;
    get('arrival').textContent='已到达 · '+stationLabel(id);
    get('prompt').textContent=entry.prompts?.[id]??RELOCATION_STATIONS[indexOf(id)].prompt;
    get('choice').replaceChildren(option('','未预选'),...options().map(({id,label},i)=>option(id,(i+1)+' · '+label)));
    get('options').replaceChildren(...options().map(({id,label,detail},i)=>{
      const row=document.createElement('li'),heading=document.createElement('strong'),copy=document.createElement('p');
      row.dataset.crlOption=id;heading.textContent=(i+1)+' · '+label;copy.textContent=detail;
      row.append(heading,copy);return row;
    }));
    update();
  }
  function renderCase(){
    get('case-title').textContent=entry.label;
    get('brief').textContent=entry.brief;
    renderDesk();renderDraft();renderReceipt();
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
    const a=geom.stations.find(t=>inside(t,x,y));
    if(a)return {zone:'station',id:a.id};
    const b=geom.chips.find(t=>inside(t,x,y));
    return b?{zone:'chip',id:b.id}:null;
  }

  get('sources').replaceChildren(...RELOCATION_SOURCES.map(({label,url,note})=>{
    const row=document.createElement('li'),a=document.createElement('a'),p=document.createElement('p');
    a.href=url;a.referrerPolicy='no-referrer';a.textContent=label;p.textContent=note;
    row.append(a,p);return row;
  }));
  get('case').replaceChildren(...cases.map(({id,label})=>option(id,label)));
  get('station').replaceChildren(...labels.map(([id,label],i)=>option(id,(i+1)+' · '+label)));
  get('case').addEventListener('change',()=>{
    const next=RELOCATION_CASES[get('case').value];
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
    const next=writeRelocationDraft(entry.id,s.draft,s.arrival,s.choice);
    if(!next||s.draft===next){announce('当前工位的方案没有改动。');return;}
    s.draft=next;s.grade=null;renderDraft();renderReceipt();update();
    announce(stationLabel(s.arrival)+'已写入：'+options().find(x=>x.id===s.choice).label+'。');
  });
  get('check').addEventListener('click',()=>{
    if(!root.open||travel)return;
    state().grade=gradeRelocationDraft(entry.id,state().draft);renderReceipt();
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
    if(root.open){paint();return;}
    clearClosedState();
  });
  forced?.addEventListener('change',setRenderer);
  reduced?.addEventListener('change',()=>{if(reduced.matches&&travel)endTrip(travel);});
  if(globalThis.ResizeObserver)new ResizeObserver(paint).observe(canvas);
  else window.addEventListener('resize',paint);
  setRenderer();renderCase();
}

const root=globalThis.document?.querySelector('#crl-annex');
const host=root?.querySelector('#crl-host');
if(host)init(root,host);
