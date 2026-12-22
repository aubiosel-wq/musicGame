import { ROLE_CASES, ROLE_STATIONS, newRoleDraft, setRoleSlot, gradeRoleDraft } from './genre-role-model.js';

const PANEL_IDS = ['a','b'];
const STATION_STYLE = [
  { color:'#97e5d4', sides:['#315b63','#25434f'], name:'名称与位置' },
  { color:'#f4d69d', sides:['#65543e','#403c3f'], name:'表演角色' },
  { color:'#c9b3ed', sides:['#57496e','#3c3a56'], name:'证据边界' },
];

function hitBox(id,x,y,w,h){
  return {id,x,y,left:x-w/2,top:y-h/2,width:w,height:h};
}
export function roleStageGeometry(width,height){
  // One projected room: rear A/B plinths converge, nearer desks open toward the player.
  const yf=height-14, yh=50;
  const world=(x,depth)=>[width/2+x*(width-27)/(1+.63*depth), yf-(yf-yh)*depth];
  const panelGap=(width-27)*.62/(1+.63*.72);
  const deskGap=(width-27)*.34/(1+.63*.18);
  const panels=PANEL_IDS.map((id,i)=>{
    const [x,y]=world(i===0?-.31:.31,.72);
    return hitBox(id,x,y-4,Math.max(44,Math.min(120,width*.37,panelGap-8)),64);
  });
  const stations=ROLE_STATIONS.map(({id},i)=>{
    const [x,y]=world((i-1)*.34,.18);
    return hitBox(id,x,y-6,Math.max(44,Math.min(126,width*.27,deskGap-8)),62);
  });
  return {world,panels,stations};
}
const boxContains=(r,x,y)=>x>=r.left&&x<r.left+r.width&&y>=r.top&&y<r.top+r.height;
function shape(c,p,fill,stroke){
  c.beginPath();
  p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.stroke();}
}
function line(c,a,b,color,w=1){
  c.beginPath();c.moveTo(...a);c.lineTo(...b);c.strokeStyle=color;c.lineWidth=w;c.stroke();c.lineWidth=1;
}
function words(c,value,x,y,color='#ecf7f6',size=12,align='center',max){
  c.fillStyle=color;c.font='700 '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';
  if(max)c.fillText(value,x,y,max);else c.fillText(value,x,y);
}
function platform(c,r,colors,caption,sub,active,hover){
  const x=r.x,y=r.y,w=r.width,h=r.height;
  const rim=[
    [x-w*.45,y+10],[x+w*.45,y+10],[x+w*.35,y-20],[x-w*.35,y-20],
  ];
  const lit=active||hover;
  shape(c,[rim[0],rim[1],[rim[1][0],rim[1][1]+8],[rim[0][0],rim[0][1]+8]],colors.sides[0]);
  shape(c,[[rim[1][0],rim[1][1]+8],rim[1],rim[2],[rim[2][0],rim[2][1]+7]],colors.sides[1]);
  c.lineWidth=active?2:1;
  shape(c,rim,lit?colors.sides[0]:'#253a48',lit?colors.color:'#667f90');
  c.lineWidth=1;
  line(c,[x-w*.29,y+7],[x+w*.29,y+7],colors.color);
  words(c,caption,x,y-5,colors.color,w<76?12:14,'center',w*.76);
  words(c,sub,x,Math.min(r.top+h-5,y+27),lit?'#fff7e9':'#c3d4dc',10,'center',w*.96);
}
function draw(c,width,height,{active,focus,stations,pending,hover}){
  const g=roleStageGeometry(width,height);
  const bg=c.createLinearGradient(0,0,0,height);
  bg.addColorStop(0,'#263a49');bg.addColorStop(.48,'#132a37');bg.addColorStop(1,'#0d1a27');
  c.fillStyle=bg;c.fillRect(0,0,width,height);
  const {world}=g;
  const yTop=51, pA=world(-.51,.85),pB=world(.51,.85);
  // Recessed archive wall and floor strips share the same vanishing point.
  shape(c,[[pA[0],yTop],[pB[0],yTop],pB,pA],'#203647','#527180');
  shape(c,[pA,pB,world(.51,0),world(-.51,0)],'#1f3643','#627c88');
  for(let i=-3;i<=3;i++) line(c,world(i/6,.84),world(i/6,0),'#355362');
  for(const depth of [.12,.32,.53,.72]){
    line(c,world(-.5,depth),world(.5,depth),'#436071');
  }
  const selected=g.panels.find(p=>p.id===focus);
  const focusPalette={ color:'#f3cc90', sides:['#6e5440','#504235'] };
  const mutedPalette={ color:'#a9dbe5', sides:['#365967','#2b4552'] };
  shape(c,[[selected.x-28,53],[selected.x+28,53],[selected.x+selected.width*.49,selected.y+19],[selected.x-selected.width*.49,selected.y+19]],'#efd48624');
  for(const panel of g.panels){
    platform(c,panel,panel.id===focus?focusPalette:mutedPalette,panel.id.toUpperCase()+' · 证物',
      panel.id===focus?'正在查阅':'可切换',panel.id===focus,hover?.id===panel.id);
  }
  const deskFocus=g.stations.find(p=>p.id===active);
  for(const offset of [-6,6]) line(c,[selected.x+offset,selected.y+35],[deskFocus.x+offset,deskFocus.y-22],'#c2b693a0',1);
  const sealShapes=[
    [[-5,-5],[5,-5],[5,5],[-5,5]],
    [[0,-6],[6,0],[0,6],[-6,0]],
    [[0,-6],[6,5],[-6,5]],
  ];
  for(const [i,desk] of g.stations.entries()){
    const item=STATION_STYLE[i];
    const ordinal=stations[desk.id], queued=desk.id===active&&pending&&pending!==ordinal;
    const status=queued?'待送签 '+pending:ordinal?'已放签 '+ordinal:desk.id===active?'当前工位':'待放置';
    platform(c,desk,item,(i+1)+' · '+item.name,status,
      desk.id===active,hover?.id===desk.id);
    shape(c,sealShapes[i].map(([x,y])=>[desk.x+x,desk.y-23+y]),stations[desk.id]?item.color:'#172a36',item.color);
    if(ordinal)words(c,String(ordinal),desk.x,desk.y-22,'#142530',8);
  }
  words(c,width<290?'同名异职台':'同名异职台 / ARCHIVE GALLERY',13,20,'#eff8f6',12,'left',width*.66);
  words(c,'证物不等于实录',width-13,20,'#bdcbd3',10,'right',width*.4);
  return g;
}

const q=(root,id)=>root.querySelector('#genre-role-'+id);
function button(text,dataset){
  const e=document.createElement('button');e.type='button';e.textContent=text;Object.assign(e.dataset,dataset);return e;
}

function init(host,root){
  host.innerHTML=`
    <div class="genre-role-kicker">ARCHIVE GALLERY <span>·</span> 文献与角色</div>
    <h2 id="genre-role-title">同一个名称不等于同一种分工</h2>
    <p>切换 A／B 证物展台，分别核对<strong>名称与位置</strong>、<strong>表演角色</strong>、<strong>证据边界</strong>。选一张判断签，把它送入对应工位；三张都放好再核对。</p>
    <p class="genre-role-limitation">原创静音练习。台架是证物分工的示意，不是历史席位复原、录音、转谱、权利许可或真实听辨。</p>
    <div id="genre-role-cases" class="genre-role-row" role="group" aria-label="案卷"></div>
    <h3 id="genre-role-case-title"></h3><p id="genre-role-prompt"></p>
    <div class="genre-role-workshop">
      <section class="genre-role-room" aria-labelledby="genre-role-room-title">
        <h3 id="genre-role-room-title">A／B 证物展台</h3>
        <canvas id="genre-role-canvas" aria-hidden="true"></canvas>
        <p id="genre-role-fallback" class="genre-role-limitation" hidden>立体展台不可用。用 A／B 展台按钮、工位按钮和放置按钮，可完成同一份档案判断。</p>
        <div id="genre-role-panels" class="genre-role-row" role="group" aria-label="聚焦证物展台"></div>
        <div id="genre-role-sources" class="genre-role-evidence"></div>
      </section>
      <section class="genre-role-desk" aria-labelledby="genre-role-desk-title">
        <h3 id="genre-role-desk-title">选择工位，再送判断签</h3>
        <div id="genre-role-stations" class="genre-role-row" role="group" aria-label="判断工位"></div>
        <p id="genre-role-choice-title"></p>
        <div id="genre-role-options" class="genre-role-options" role="group" aria-labelledby="genre-role-choice-title"></div>
        <p class="genre-role-tip">画面辅助：点 A／B 切换焦点；点另一张桌子切换工位。选好签后，再点当前桌子可放置。</p>
        <div class="genre-role-row"><button id="genre-role-place" type="button" disabled>放入当前工位</button></div>
        <ol id="genre-role-draft" aria-label="各工位当前的判断签" aria-live="polite"></ol>
        <div class="genre-role-row">
          <button class="genre-role-submit" id="genre-role-check" type="button" disabled>核对三个判断</button>
          <button id="genre-role-reset" type="button">清空本卷</button>
        </div>
        <div id="genre-role-feedback" role="status" hidden></div>
      </section>
    </div>`;
  const get=id=>q(host,id);
  const c=get('canvas'), ctx=c.getContext('2d');
  const cases=Object.values(ROLE_CASES);
  const fresh=()=>({draft:newRoleDraft(),grade:null,station:ROLE_STATIONS[0].id,focus:'a',chip:null});
  const states=new Map(cases.map(model=>[model.id,fresh()]));
  let model=cases[0], geometry=null, hovered=null;
  const state=()=>states.get(model.id);
  const ordinal=(id,chip)=>model.options[id].findIndex(option=>option.id===chip)+1;
  if(!ctx){ c.hidden=true;get('fallback').hidden=false;get('fallback').dataset.renderer='native-fallback'; }

  function paint(){
    if(!ctx||!root.open) return;
    const {width,height}=c.getBoundingClientRect();
    if(!width||!height) return;
    const dpr=Math.min(window.devicePixelRatio||1,2), bw=Math.round(width*dpr), bh=Math.round(height*dpr);
    if(c.width!==bw)c.width=bw;
    if(c.height!==bh)c.height=bh;
    ctx.setTransform(bw/width,0,0,bh/height,0,0);
    const s=state(), stations=Object.fromEntries(ROLE_STATIONS.map(({id})=>[id,ordinal(id,s.draft[id])]));
    geometry=draw(ctx,width,height,{active:s.station,focus:s.focus,stations,pending:ordinal(s.station,s.chip),hover:hovered});
    c.dataset.renderer='perspective';
    c.dataset.roleCase=model.id;
    c.dataset.roleStation=state().station;
  }
  function mark(parent,key,active){
    for(const b of parent.children)b.setAttribute('aria-pressed',String(b.dataset[key]===active));
  }
  function renderPanels(){
    const group=get('sources');
    group.replaceChildren(...model.panels.map((panel,i)=>{
      const card=document.createElement('article');
      card.dataset.roleSource=PANEL_IDS[i];
      const heading=document.createElement('h4');
      heading.textContent=panel.title;
      const body=document.createElement('p');body.textContent=panel.text;
      const links=document.createElement('ul');links.setAttribute('aria-label','材料出处');
      for(const source of panel.sources){
        const li=document.createElement('li'), a=document.createElement('a');
        a.textContent=source.label;a.href=source.href;a.referrerPolicy='no-referrer';
        li.append(a);links.append(li);
      }
      card.append(heading,body,links);return card;
    }));
  }
  function renderOptions(){
    const station=ROLE_STATIONS.find(s=>state().station===s.id);
    get('choice-title').textContent=station.label+' · 选择判断签';
    get('options').replaceChildren(...model.options[station.id].map((option,i)=>{
      const b=button('',{roleOption:option.id});
      const code=document.createElement('span');
      code.className='genre-role-chip';code.textContent='签 '+(i+1);
      b.append(code,' '+option.label);
      b.addEventListener('click',()=>{
        if(!root.open)return;
        state().chip=option.id;updateControls();
      });
      return b;
    }));
  }
  function updateControls(){
    const s=state();
    mark(get('cases'),'roleCase',model.id);
    mark(get('panels'),'rolePanel',s.focus);
    mark(get('stations'),'roleStation',s.station);
    mark(get('options'),'roleOption',s.chip);
    for(const article of get('sources').children)article.dataset.focused=String(article.dataset.roleSource===s.focus);
    get('place').disabled=!s.chip;
    get('check').disabled=ROLE_STATIONS.some(({id})=>!s.draft[id]);
    paint();
  }
  function renderDraft(){
    const {draft,grade}=state(), list=get('draft'), feedback=get('feedback');
    const items=ROLE_STATIONS.map(({id,label})=>{
      const li=document.createElement('li');
      list.dataset[id]=draft[id]??'';
      const text=model.options[id].find(option=>option.id===draft[id])?.label;
      const head=document.createElement('strong');head.textContent=label+'：';
      li.append(head,text?'签 '+ordinal(id,draft[id])+' · '+text:'未放置');return li;
    });
    list.replaceChildren(...items);
    feedback.hidden=!grade;
    delete feedback.dataset.passed;
    if(!grade){feedback.replaceChildren();return;}
    feedback.dataset.passed=String(grade.passed);
    const heading=document.createElement('strong');
    heading.textContent=grade.passed?'三份判断可以一起归档':'有判断需要复核；保留已放置的签';
    const causes=document.createElement('ol');
    for(const {id,label} of ROLE_STATIONS){
      const verdict=grade.checks[id], li=document.createElement('li');
      li.dataset.roleVerdict=id;li.dataset.ok=String(verdict.ok);
      li.textContent=label+(verdict.ok?' · 相合：':' · 复核：')+verdict.feedback;
      causes.append(li);
    }
    feedback.replaceChildren(heading,causes);
  }
  function renderCase(){
    get('case-title').textContent=model.title;
    get('prompt').textContent=model.prompt;
    renderPanels();renderOptions();renderDraft();updateControls();
  }
  function choosePane(id){
    if(!root.open)return;
    state().focus=id;updateControls();
  }
  function chooseDesk(id){
    if(!root.open||state().station===id)return;
    state().station=id;
    state().chip=state().draft[id];
    renderOptions();updateControls();
  }
  function place(){
    const s=state();
    if(!root.open||!s.chip)return;
    const next=setRoleSlot(model.id,s.draft,s.station,s.chip);
    if(!next)return;
    s.draft=next;s.grade=null;
    renderDraft();updateControls();
  }
  for(const [i,entry] of cases.entries()){
    const b=button(i===0?'01 · 原创导练':'02 · 独立新卷',{roleCase:entry.id});
    b.addEventListener('click',()=>{
      if(!root.open||entry===model)return;
      hovered=null;model=entry;renderCase();
    });
    get('cases').append(b);
  }
  for(const id of PANEL_IDS){
    const b=button('聚焦 '+id.toUpperCase()+' 展台',{rolePanel:id});
    b.addEventListener('click',()=>choosePane(id));get('panels').append(b);
  }
  for(const [i,desk] of ROLE_STATIONS.entries()){
    const b=button((i+1)+' · '+desk.label,{roleStation:desk.id});
    b.addEventListener('click',()=>chooseDesk(desk.id));get('stations').append(b);
  }
  get('place').addEventListener('click',place);
  get('check').addEventListener('click',()=>{
    if(!root.open||get('check').disabled)return;
    state().grade=gradeRoleDraft(model.id,state().draft);
    renderDraft();updateControls();
  });
  get('reset').addEventListener('click',()=>{
    if(!root.open)return;
    states.set(model.id,fresh());renderCase();
  });
  function targetAt(event){
    if(!root.open||!geometry)return null;
    const rect=c.getBoundingClientRect(), x=event.clientX-rect.left, y=event.clientY-rect.top;
    const panel=geometry.panels.find(r=>boxContains(r,x,y));
    if(panel)return {pane:true,id:panel.id};
    const desk=geometry.stations.find(r=>boxContains(r,x,y));
    return desk?{pane:false,id:desk.id}:null;
  }
  c.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch')return;
    const target=targetAt(event);
    if(target?.id===hovered?.id)return;
    hovered=target;c.style.cursor=target?'pointer':'';paint();
  });
  c.addEventListener('pointerleave',()=>{
    if(hovered){hovered=null;c.style.cursor='';paint();}
  });
  c.addEventListener('click',event=>{
    const target=targetAt(event);
    if(!target)return;
    if(target.pane)choosePane(target.id);
    else if(target.id===state().station)place();
    else chooseDesk(target.id);
  });
  root.addEventListener('toggle',()=>{
    if(root.open)paint();else{hovered=null;geometry=null;c.style.cursor='';}
  });
  if(ctx&&globalThis.ResizeObserver)new ResizeObserver(()=>paint()).observe(c);
  else if(ctx)window.addEventListener('resize',paint);
  renderCase();
}

const room=globalThis.document?.querySelector('#m418'), host=room?.querySelector('#genre-role-host');
if(host)init(host,room);
