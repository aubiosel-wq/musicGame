import {
  HARMONIC_NODES_STATIONS,HARMONIC_NODES_CASES,HARMONIC_NODES_SOURCES,
  createHarmonicNodesDraft,writeHarmonicNodesDraft,gradeHarmonicNodesDraft,harmonicNodesPlan,
} from './guitar-harmonic-nodes-model.js';
import {scheduleHarmonicNodes} from './guitar-harmonic-nodes-audio.js';

const ink=['#ffc58e','#b8f2df','#e2d2f7'];
const base=['#5e413e','#244e50','#43405d'];
const mix=(a,b,x)=>a+(b-a)*x;
const indexOf=id=>HARMONIC_NODES_STATIONS.findIndex(s=>s.id===id);
const stationLabel=id=>HARMONIC_NODES_STATIONS[indexOf(id)]?.label??id;
const clamp=(a,b,x)=>Math.min(b,Math.max(a,x));
const area=(id,x,y,width,height)=>({id,x,y,width,height,left:x-width/2,top:y-height/2});
const hitBox=({left,top,width,height},x,y)=>x>=left&&x<left+width&&y>=top&&y<top+height;
const short=(label,n)=>[...label].slice(0,n).join('');

export function harmonicNodeGeometry(width,height,arrival,options,cameraIndex=indexOf(arrival)){
  const ids=options.map(item=>typeof item==='string'?item:item.id);
  const view=clamp(0,2,cameraIndex);
  const project=(x,z)=>{
    const p=1/(1+.62*z);
    return [width*.5+(x-(view-1)*.11*(1-p))*(width-10)*p,height*(.25+.40*p)];
  };
  const stations=HARMONIC_NODES_STATIONS.map(({id},i)=>{
    const depth=.62+Math.abs(i-view)*.27;
    const [x,y]=project((i-1)*.47,depth);
    return {...area(id,x,y,clamp(44,139,width*.245),48),depth};
  });
  const columns=Math.min(ids.length,ids.length>4?3:4)||1;
  const stride=Math.min(139,(width-12)/columns);
  const chipWidth=clamp(44,125,stride-5);
  const chips=ids.map((id,i)=>{
    const row=Math.floor(i/columns), local=i%columns,n=Math.min(columns,ids.length-row*columns);
    return area(id,width*.5+(local-(n-1)*.5)*stride,height*.718+row*53,chipWidth,47);
  });
  return {width,height,project,stations,chips};
}

export function harmonicStringGeometry(width,height,options){
  const start=[width*.085,height*.273],end=[width*.915,height*.203];
  const nodes=options.map(item=>{
    const fraction=item.position??item.numerator/item.denominator;
    return {id:item.id,x:mix(start[0],end[0],fraction),y:mix(start[1],end[1],fraction),fraction};
  });
  return {start,end,nodes};
}
function shape(c,points,fill,stroke,width=1){
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
}
function line(c,points,color,width=1,dash=[]){
  c.beginPath();c.setLineDash(dash);points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([]);
}
function label(c,text,x,y,color,size,max){
  c.fillStyle=color;c.font='740 '+size+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';
  c.fillText(String(text),x,y,Math.max(1,max));
}
function dot(c,x,y,r,fill,stroke,width=1){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);
  if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
}
function drawString(c,width,height,entry,s){
  const {start,end,nodes}=harmonicStringGeometry(width,height,entry.options.node);
  const selected=s.arrival==='node'&&s.choice?s.choice:s.draft.node;
  const string=entry.options.string.find(item=>item.id===(s.arrival==='string'&&s.choice?s.choice:s.draft.string));
  const hue=string?'#edc699':'#d4c0b9';
  const [x0,y0]=start,[x1,y1]=end;
  const offset=[4,13];
  const hull=[[x0-7,y0-10],[x1+6,y1-10],[x1+6,y1+12],[x0-7,y0+12]];
  shape(c,[hull[3],hull[2],[hull[2][0]+offset[0],hull[2][1]+offset[1]],[hull[3][0]+offset[0],hull[3][1]+offset[1]]],'#2f212b','#b48672');
  shape(c,hull,'#69463f','#c49a81');
  for(const [x,y] of [start,end])line(c,[[x,y-12],[x,y+12]],'#f4dbb0',3);
  for(const yOffset of [-3,4])line(c,[[x0,y0+yOffset],[x1,y1+yOffset]],'#382733',1);
  line(c,[start,end],hue,string?2.2:1.35);
  label(c,'弦枕',x0+7,y0-26,'#f7dac0',10,25);
  label(c,'琴桥',x1-8,y1-26,'#f7dac0',10,25);
  const chosen=nodes.find(o=>o.id===selected);
  if(chosen){
    const {x,y}=chosen;
    const n=entry.options.node.find(item=>item.id===selected);
    // Mode-shape sketch only. Its height does not represent actual instrument amplitude.
    const wave=Array.from({length:81},(_,i)=>{
      const f=i/80;
      return [mix(x0,x1,f),mix(y0,y1,f)-8*Math.sin(n.mode*Math.PI*f)];
    });
    line(c,wave,'#b8ffe8',1.35,[3,2]);
    line(c,[[x,y+7],[x,y+27]],'#b8ffe8',1,[3,3]);
    dot(c,x,y,9,null,'#b8ffe8',1.25);
    label(c,n.numerator+'/'+n.denominator,x,y+38,'#b8ffe8',12,42);
  }
  for(const {id,x,y} of nodes)dot(c,x,y,id===selected?4.5:2.65,id===selected?'#d5f9e8':'#312631','#ffdcb5');
  const baseText=string?string.label:'请选择空弦';
  label(c,baseText,width*.5,height*.098,'#ffd29e',13,width*.65);
}
function draw(c,g,s,entry,items,trip,hover){
  const {width:w,height:h,project,stations,chips}=g;
  const bg=c.createLinearGradient(0,0,0,h);
  bg.addColorStop(0,'#4d3438');bg.addColorStop(.49,'#292c3c');bg.addColorStop(1,'#151e2c');
  c.fillStyle=bg;c.fillRect(0,0,w,h);
  const topL=project(-.84,2.4),topR=project(.84,2.4);
  shape(c,[topL,topR,[w*.994,h*.91],[w*.006,h*.91]],'#2e3d4b','#77889682');
  for(const z of [2.2,1.75,1.35,1.0,.74,.47,.24])line(c,[project(-.85,z),project(.85,z)],'#8c8e9870');
  for(let i=-5;i<=5;i++)line(c,[project(i*.163,2.4),[w*.5+i*w*.095,h*.91]],'#8c8e9870');
  line(c,[[w*.06,h*.39],[w*.94,h*.39]],'#dba8866b',2);
  drawString(c,w,h,entry,s);
  const current=stations.find(d=>d.id===s.arrival),target=stations.find(d=>d.id===s.station);
  if(current!==target)line(c,[[current.x,current.y+28],[target.x,target.y+28]],'#fee1aa',1.8,[5,4]);
  for(const d of [...stations].sort((a,b)=>b.depth-a.depth)){
    const i=indexOf(d.id),{x,y,width}=d,r=width*.43;
    const hovered=hover?.zone==='station'&&hover.id===d.id;
    const active=d===current,pending=d===target&&!active;
    const p=[[x-r,y+6],[x+r,y+6],[x+r*.82,y-14],[x-r*.82,y-14]];
    shape(c,[p[0],p[1],[p[1][0],y+17],[p[0][0],y+17]],base[i],'#998180');
    shape(c,[p[1],p[2],[p[2][0],p[2][1]+9],[p[1][0],p[1][1]+11]],base[i],'#998180');
    shape(c,p,active||hovered?base[i]:'#2b3445',active||hovered||pending?ink[i]:'#9e8f9d',active?2:1);
    label(c,short(stationLabel(d.id),5),x,y-4,ink[i],12,width*.81);
    label(c,s.draft[d.id]?'已写':active?'已达':pending?'预选':'工作位',x,y+25,'#f3eae7',9,width*.78);
  }
  if(trip){
    const from=stations.find(d=>d.id===trip.from),to=stations.find(d=>d.id===trip.to);
    dot(c,mix(from.x,to.x,trip.part),mix(from.y,to.y,trip.part)+32,5.6,'#ffdbad','#392d3c');
  }else dot(c,current.x,current.y+34,4,'#ffdbad');
  chips.forEach((p,i)=>{
    const {id,x,y,width}=p, item=items[i],r=width*.45;
    const chosen=id===s.choice,recorded=id===s.draft[s.arrival], hovered=hover?.zone==='chip'&&hover.id===id;
    shape(c,[[x-r,y+19],[x+r,y+19],[x+r*.91,y-16],[x-r*.91,y-16]],
      chosen?'#ffdbad':hovered?'#58617a':'#3b4157',chosen?'#fff7dc':recorded?'#c5f3df':'#ada2af',chosen||recorded?2:1);
    label(c,(i+1)+' · '+short(item.short??item.label,6),x,y-5,chosen?'#302435':'#ffe9d3',11,width*.79);
    label(c,recorded?'已写':chosen?'预选':'签条',x,y+9,chosen?'#302435':'#e8d8dd',9,width*.77);
  });
  label(c,'触点按弦长标示 · 点选只预选',w*.5,h-13,'#eed6ce',10,w-14);
}

function init(root,host){
  host.innerHTML=`
    <p class="ghn-kicker">GUITAR PRACTICE / HARMONIC NODES</p>
    <h2>空弦泛音双节点</h2>
    <p>先选哪根空弦，再选沿弦长的轻触点，最后预测实响音区。走到两处对称节点，听它们是否触发同一理想泛音。</p>
    <p class="ghn-note">模型以弦枕为 0、琴桥为 1，轻触处为振动节点；只模拟该触点允许的最低谐振模态。真实吉他还会响起其他模态，其强弱取决于拨弦和触弦，不是分贝或演奏技法的判断。</p>
    <div class="ghn-row"><label for="ghn-case">选择练习谱例</label><select id="ghn-case"></select></div>
    <div class="ghn-brief"><h3 id="ghn-case-title"></h3><p id="ghn-brief"></p></div>
    <div class="ghn-board">
      <div class="ghn-stage">
        <canvas id="ghn-canvas" aria-hidden="true"></canvas>
        <p class="ghn-help" id="ghn-map-help">触点按弦长分数排列。选节点时的虚线只画模态形状，不表示振幅。签条与工位只预选，走到和写入须分别确认。</p>
        <p class="ghn-help" id="ghn-fallback" hidden>文字路径：使用工位和方案菜单。各节点的弦长分数见选项；预选不等于到达或写入。</p>
        <div class="ghn-row">
          <label for="ghn-station">预选工位</label><select id="ghn-station"></select><button type="button" id="ghn-go">走到所选工位</button>
        </div>
        <ol aria-label="泛音草稿" id="ghn-draft"></ol>
        <div class="ghn-row">
          <button type="button" id="ghn-check">核对泛音草稿</button><button type="button" id="ghn-reset">清空本案草稿</button>
        </div>
      </div>
      <div class="ghn-desk">
        <h3 id="ghn-arrival" tabindex="-1"></h3>
        <p id="ghn-prompt"></p>
        <ul id="ghn-options" aria-label="当前工位选项"></ul>
        <div class="ghn-row">
          <label for="ghn-choice">预选选项（完整内容见上）</label>
          <select id="ghn-choice" aria-describedby="ghn-choice-hint"></select>
          <button type="button" id="ghn-write">写入当前工位</button>
        </div>
        <p class="ghn-help" id="ghn-choice-hint">编号对应上面的选项；换工位不会改写先前草稿。</p>
        <p id="ghn-status" role="status" aria-live="polite" aria-atomic="true"></p>
        <div class="ghn-receipt" id="ghn-result" role="status" aria-live="polite" aria-atomic="true" data-outcome="incomplete" data-verdict="incomplete" hidden></div>
      </div>
    </div>
    <section class="ghn-audition" aria-labelledby="ghn-audition-title">
      <h3 id="ghn-audition-title">试听已写空弦与触点</h3>
      <p class="ghn-help">须先写入空弦与触点。预测音名不参与发声；实响使用空弦频率乘以最低模态阶数，不把频率圆整到十二平均律音名。三条正弦合成是辨认音高的参照，不是真吉他的录音。</p>
      <div class="ghn-row"><button type="button" id="ghn-play">试听草稿节点</button><button type="button" id="ghn-stop">停止试听</button></div>
      <p id="ghn-audio" role="status" aria-live="polite" aria-atomic="true" data-phase="idle" data-active="false">未试听。</p>
    </section>
    <div class="ghn-source"><strong>设计依据</strong><ul id="ghn-sources"></ul></div>`;
  const get=id=>host.querySelector('#ghn-'+id);
  const canvas=get('canvas'), labels=HARMONIC_NODES_STATIONS.map(({id,label})=>[id,label]);
  const forced=globalThis.matchMedia?.('(forced-colors: active)');
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const initialStation=HARMONIC_NODES_STATIONS[0].id;
  const make=()=>({arrival:initialStation,station:initialStation,choice:null,draft:createHarmonicNodesDraft(),grade:null});
  const cases=Object.values(HARMONIC_NODES_CASES), cache=new Map(cases.map(c=>[c.id,make()]));
  let entry=cases[0],ctx=null,geom=null,hover=null,travel=null,raf=null;
  let audioContext=null, activeAudio=null, auditionSequence=0;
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
    geom=harmonicNodeGeometry(w,h,s.arrival,items,camera);
    canvas.dataset.node=(s.arrival==='node'&&s.choice)||s.draft.node||'';
    canvas.dataset.nodeFraction=String(entry.options.node.find(item=>item.id===canvas.dataset.node)?.position??'');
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
    syncAudioControls();
    paint();
  }
  function renderDraft(){
    const s=state();
    get('draft').replaceChildren(...labels.map(([id,label])=>{
      const row=document.createElement('li'),strong=document.createElement('strong');
      strong.textContent=label+'：';
      row.dataset.ghnDraft=id;
      row.dataset.ghnSlot=id;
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
    heading.textContent=!grade.complete?'三个工位都写入后才能核对。':!grade.passed?'这份泛音草稿需调整，请对照三个工位的回执。':
      '泛音方案成立：空弦、轻触点与音高预测都相符。';
    box.append(heading);
    if(!grade.complete)return;
    const rows=document.createElement('ol');
    for(const [id,label] of labels){
      const row=document.createElement('li');
      row.dataset.ghnCriterion=id;
      row.dataset.ok=String(grade.criteria[id]);
      row.textContent=label+' · '+(grade.criteria[id]?'成立：':'待核对：')+grade.feedback[id];
      rows.append(row);
    }
    box.append(rows);
  }
  function renderDesk(){
    const s=state(),id=s.arrival;
    get('arrival').textContent='已到达 · '+stationLabel(id);
    get('prompt').textContent=entry.prompts?.[id]??HARMONIC_NODES_STATIONS[indexOf(id)].prompt;
    get('choice').replaceChildren(option('','未预选'),...options().map(({id,label},i)=>option(id,(i+1)+' · '+label)));
    get('options').replaceChildren(...options().map(({id,label,detail},i)=>{
      const row=document.createElement('li'),heading=document.createElement('strong'),copy=document.createElement('p');
      row.dataset.ghnOption=id;heading.textContent=(i+1)+' · '+label;copy.textContent=detail;
      row.append(heading,copy);return row;
    }));
    update();
  }
  function syncAudioControls(){
    get('play').disabled=Boolean(travel)||!harmonicNodesPlan(entry.id,state().draft);
    get('stop').disabled=!activeAudio;
  }
  function audioStatus(phase,copy,plan=null){
    const place=get('audio');
    place.dataset.phase=phase;
    place.dataset.active=String(phase==='pending'||phase==='playing');
    place.dataset.frequency=plan?String(plan.frequencyHz):'';
    place.dataset.mode=plan?String(plan.mode):'';
    place.dataset.sequence=String(auditionSequence);
    place.textContent=copy;
    syncAudioControls();
  }
  function cancelAudio(copy='试听已停止。', phase='stopped'){
    const old=activeAudio;
    activeAudio=null;
    old?.job?.stop();
    audioStatus(phase,copy);
  }
  async function preview(){
    if(!root.open||travel)return;
    const plan=harmonicNodesPlan(entry.id,state().draft);
    if(!plan)return;
    cancelAudio();
    const ticket={job:null};
    activeAudio=ticket;
    ++auditionSequence;
    audioStatus('pending','正在启动试听…',plan);
    try {
      const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
      if(!Audio)throw new Error('AudioContext unavailable');
      audioContext??=new Audio();
      if(audioContext.state==='suspended'||audioContext.state==='interrupted')await audioContext.resume();
      if(!root.open||ticket!==activeAudio)return;
      if(audioContext.state!=='running')throw new Error('Audio output unavailable');
      ticket.job=scheduleHarmonicNodes(audioContext,plan,audioContext.currentTime+.018);
      const name=String(plan.frequencyHz.toFixed(2))+' Hz';
      audioStatus('playing','最低模态 n='+plan.mode+' · '+name+'（原始乘频）',plan);
      const natural=await ticket.job.ended;
      if(activeAudio!==ticket||!root.open)return;
      activeAudio=null;
      if(natural)audioStatus('ended','试听结束 · n='+plan.mode+'，'+name,plan);
      else audioStatus('stopped','试听已停止。');
    }catch{
      if(activeAudio===ticket){activeAudio=null;audioStatus('unavailable','此浏览器暂不能试听，可继续核对草稿。');}
    }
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
    if(activeAudio)cancelAudio();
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

  get('sources').replaceChildren(...HARMONIC_NODES_SOURCES.map(({label,url,note})=>{
    const row=document.createElement('li'),a=document.createElement('a'),p=document.createElement('p');
    a.href=url;a.referrerPolicy='no-referrer';a.textContent=label;p.textContent=note;
    row.append(a,p);return row;
  }));
  get('case').replaceChildren(...cases.map(({id,label})=>option(id,label)));
  get('station').replaceChildren(...labels.map(([id,label],i)=>option(id,(i+1)+' · '+label)));
  get('case').addEventListener('change',()=>{
    const next=HARMONIC_NODES_CASES[get('case').value];
    if(!root.open||travel||!next||next===entry)return;
    cancelAudio('更换谱例，未试听。','idle');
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
    const next=writeHarmonicNodesDraft(entry.id,s.draft,s.arrival,s.choice);
    if(!next||s.draft===next){announce('当前工位的方案没有改动。');return;}
    cancelAudio(harmonicNodesPlan(entry.id,next)?'草稿已改，须重新点试听。':'草稿已改；写齐空弦与触点后可试听。');
    s.draft=next;s.grade=null;renderDraft();renderReceipt();update();
    announce(stationLabel(s.arrival)+'已写入：'+options().find(x=>x.id===s.choice).label+'。');
  });
  get('check').addEventListener('click',()=>{
    if(!root.open||travel)return;
    state().grade=gradeHarmonicNodesDraft(entry.id,state().draft);renderReceipt();
  });
  get('reset').addEventListener('click',()=>{
    if(!root.open||travel)return;
    cancelAudio('草稿已清空，未试听。','idle');
    cache.set(entry.id,make());hover=null;canvas.style.cursor='';renderCase();announce('已清空本例草稿。');
  });
  get('play').addEventListener('click',preview);
  get('stop').addEventListener('click',()=>cancelAudio());
  window.addEventListener('pagehide',()=>{if(activeAudio)cancelAudio();});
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
    cancelAudio('已合上工作台，试听停止。');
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

const root=globalThis.document?.querySelector('#ghn-annex');
const host=root?.querySelector('#ghn-host');
if(host)init(root,host);
