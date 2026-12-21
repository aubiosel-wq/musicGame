import {RESPONSE_DESIGN_CASES,RESPONSE_DESIGN_MODES,createResponseDesignDraft,gradeResponseDesign,getResponseDesignEvents,renderResponseDesign} from './response-design-model.js';

const el=id=>document.getElementById('rd-'+id);
const cases=['guide','transfer'];
const stationIndices=[0,1];
const stepIndices=Array.from({length:8},(_,i)=>i);
const modes=RESPONSE_DESIGN_MODES;
const modeIds=modes.map(item=>item.id);
const typeIds=['attack','hold','rest'];
const typeLabels={attack:'起音',hold:'延续',rest:'休止'};
const typeMarks={attack:'●',hold:'—',rest:'□'};
const modeShort={pads:'触控',keys:'键盘',dual:'双路',timed:'跟拍',auto:'代答'};
const compareScope={
  guide:'按四个等长格计：第 1 格发起并在下一格之前结束；第 2 格无声；第 3 格再次起音，连续延至第 4 格结束。',
  transfer:'按八个等长格计：第一声从第 1 格起并越过第 2 格；第 3 格无声。第二声从第 4 格起，越过第 5、6 格不再起音；第 7、8 格无声。',
};
const colors={
  attack:{top:'#594464',front:'#422e55',stroke:'#eeb5d5',ink:'#fff0f7'},
  hold:{top:'#325452',front:'#263c44',stroke:'#a9ead6',ink:'#e2fff6'},
  rest:{top:'#403f5c',front:'#2d2c4b',stroke:'#bbb2de',ink:'#f0edff'},
  empty:{top:'#343145',front:'#222137',stroke:'#8d819f',ink:'#ece5ff'},
};
let caseId='guide';
const states=Object.fromEntries(cases.map(id=>[id,{draft:createResponseDesignDraft(id),desk:0,step:0,receipt:null,first:null,attempts:0,previews:0}]));
const current=()=>states[caseId];
const item=()=>RESPONSE_DESIGN_CASES[caseId];
const string=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const pressed=(node,value)=>node.setAttribute('aria-pressed',String(value));
const selectedMode=()=>current().draft.routes[current().desk];
const hasDraftAudio=()=>getResponseDesignEvents(caseId,current().draft.steps).length>0;
const isBusy=()=>audioState==='loading'||audioState==='playing';
const forced=matchMedia('(forced-colors: active)');
const scenes={route:{canvas:el('route-stage'),fallback:el('route-fallback')},rhythm:{canvas:el('rhythm-stage'),fallback:el('rhythm-fallback')}};
for(const scene of Object.values(scenes)){
  scene.targets=[];
  try{scene.context=scene.canvas.getContext('2d');}catch{scene.context=null;}
}

let audioContext=null, activeSource=null, audioState='idle', token=0;
function dispose(stop){
  const source=activeSource;activeSource=null;
  if(!source)return;
  source.onended=null;
  if(stop)try{source.stop();}catch{/* Source may not yet have started. */}
  try{source.disconnect();}catch{/* Context already gone. */}
}
function markAudio(state,copy,kind=''){
  audioState=state;
  const status=el('playback');
  Object.assign(status.dataset,{state,kind});
  string(status,copy);
  if(!isBusy()&&document.activeElement===el('stop')){
    const next=hasDraftAudio()?el('play-draft'):el('step-'+current().step);
    next.focus({preventScroll:true});
  }
  pressed(el('play-draft'),isBusy());
  el('play-draft').disabled=!hasDraftAudio();
  el('stop').disabled=!isBusy();
}
function stopPlayback(copy){
  ++token;dispose(true);
  if(isBusy()){
    markAudio('stopped',copy,'draft');
    return true;
  }
  return false;
}
function renderAudioCount(){
  el('preview-count').dataset.count=String(current().previews);
  string(el('preview-count'),'本案草稿自然播完 '+current().previews+' 次；不计分。');
}
async function listen(){
  if(!hasDraftAudio())return;
  const version=++token,id=caseId,steps=current().draft.steps.slice();
  dispose(true);
  markAudio('loading','正在准备当前草稿……','draft');
  try{
    const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Context)throw new Error('No AudioContext');
    if(!audioContext||audioContext.state==='closed'){
      audioContext=new Context();
      audioContext.addEventListener('statechange',event=>{
        if(event.target===audioContext&&audioState==='playing'&&audioContext.state!=='running')
          stopPlayback('音频时钟已中断，未计为自然播完。');
      });
    }
    if(audioContext.state!=='running')await audioContext.resume();
    if(version!==token||id!==caseId)return;
    if(audioContext.state!=='running')throw new Error('AudioContext did not resume');
    const source=audioContext.createBufferSource();
    source.buffer=renderResponseDesign(audioContext,id,steps);
    source.connect(audioContext.destination);
    activeSource=source;
    source.onended=()=>{
      if(version!==token||source!==activeSource||id!==caseId)return;
      dispose(false);
      current().previews+=1;renderAudioCount();
      markAudio('complete','当前草稿已自然播完。试听与判分相互独立。','draft');
    };
    source.start();
    markAudio('playing','正在播放这些手写格子；没有播放原谱答案。','draft');
  }catch{
    if(version!==token)return;
    dispose(true);
    markAudio('unavailable','音频不可用。可在上方读原谱、下方读自己的草稿时序；未计为试听。','draft');
  }
}

function path(g,points,{fill,stroke,width=1}={}){
  g.beginPath();g.moveTo(points[0][0],points[0][1]);
  for(const [x,y] of points.slice(1))g.lineTo(x,y);
  g.closePath();
  if(fill){g.fillStyle=fill;g.fill();}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
}
function line(g,x1,y1,x2,y2,color,w=1){
  g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.lineWidth=w;g.strokeStyle=color;g.stroke();
}
function caption(g,text,x,y,{size=12,color='#f7edf8',weight=650,max=150,font='system-ui'}={}){
  g.fillStyle=color;g.font=weight+' '+size+'px '+font;g.textAlign='center';g.textBaseline='middle';g.fillText(text,x,y,max);
}
function setTargets(scene,targets){
  scene.targets=targets;
  scene.canvas.dataset.targets=JSON.stringify(targets);
}
function frame(scene,title,render){
  const {canvas,context:g}=scene;
  const fallback=!g||forced.matches;
  canvas.hidden=fallback;scene.fallback.hidden=!fallback;
  if(fallback){setTargets(scene,[]);canvas.dataset.links='[]';return;}
  const {width:w,height:h}=canvas.getBoundingClientRect();
  if(w<16||h<16){setTargets(scene,[]);canvas.dataset.links='[]';return;}
  const dpr=Math.min(2,globalThis.devicePixelRatio||1);
  const pw=Math.round(w*dpr),ph=Math.round(h*dpr);
  if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
  g.setTransform(pw/w,0,0,ph/h,0,0);
  g.clearRect(0,0,w,h);
  const sky=g.createLinearGradient(0,0,w,h);
  sky.addColorStop(0,'#2d2643');sky.addColorStop(1,'#151923');
  g.fillStyle=sky;g.fillRect(0,0,w,h);
  const horizon=w*.38, floor=w*.06, yTop=h*.21, yBottom=h-7;
  path(g,[[horizon,yTop],[w-horizon,yTop],[w-floor,yBottom],[floor,yBottom]],{fill:'#29263a',stroke:'#5f527f'});
  for(let i=0;i<=12;i++){
    const ratio=i/12;
    line(g,horizon+(w-2*horizon)*ratio,yTop,floor+(w-2*floor)*ratio,yBottom,'#493e63');
  }
  for(let i=1;i<=8;i++){
    const t=(i/8)**1.7,y=yTop+(yBottom-yTop)*t,x=horizon+(floor-horizon)*t;
    line(g,x,y,w-x,y,'#584975');
  }
  caption(g,title,w/2,16,{size:10,color:'#f7d29e',weight:750,max:w-20});
  setTargets(scene,render(g,w,h));
}
function solid(g,x,y,w,h,palette,active){
  const lift=9,dx=Math.min(7,w*.11),t=y-h/2,b=y+h/2,l=x-w/2,r=x+w/2;
  path(g,[[l,b],[r,b],[r+dx,b-lift],[l+dx,b-lift]],{fill:'#201e2c'});
  path(g,[[r,t],[r+dx,t-lift],[r+dx,b-lift],[r,b]],{fill:'#191822',stroke:palette.stroke});
  path(g,[[l,t],[l+dx,t-lift],[r+dx,t-lift],[r,t]],{fill:palette.top,stroke:palette.stroke});
  path(g,[[l,t],[r,t],[r,b],[l,b]],{fill:palette.front,stroke:active?'#fff0af':palette.stroke,width:active?2.5:1});
}
function routeScene(g,w,h){
  const moduleY=h*.365;
  const moduleX=id=>{
    const ix=modeIds.indexOf(id);
    return w*.105+ix*(w*.79/(modeIds.length-1));
  };
  const deskWidth=Math.max(44,Math.min(126,w*.31));
  const targets=stationIndices.map((i)=>({id:String(i),x:w*(i===0?.26:.74),y:h*.76,w:deskWidth,h:53}));
  const deskColors=['#b8eeda','#f4b4d0'],links=[];
  targets.forEach(({x,y},i)=>{
    const mode=current().draft.routes[i];if(!mode)return;
    links.push([mode,String(i)]);
    const sx=moduleX(mode),sy=moduleY+14,join=h*(i===0?.535:.605),dx=x+(i===0?-8:8);
    g.beginPath();g.moveTo(sx,sy);g.lineTo(sx,join-6);g.quadraticCurveTo(sx,join,sx+(dx-sx)*.24,join);
    g.lineTo(sx+(dx-sx)*.79,join);g.quadraticCurveTo(dx,join,dx,join+6);g.lineTo(dx,y-20);
    g.lineWidth=6;g.strokeStyle='#211d30';g.stroke();
    g.lineWidth=2.4;g.strokeStyle=deskColors[i];g.stroke();
  });
  modes.forEach(({id})=>{
    const x=moduleX(id);
    solid(g,x,moduleY,Math.min(72,w*.165),31,colors.empty,false);
    caption(g,modeShort[id],x,moduleY+1,{size:11,max:w*.149});
  });
  targets.forEach(({x,y,w:bw,h:bh},i)=>{
    solid(g,x,y,bw,bh,colors[i===0?'hold':'attack'],current().desk===i);
    caption(g,'课桌 '+(i+1),x,y-8,{size:14,max:bw-7});
    caption(g,current().draft.routes[i]?modeShort[current().draft.routes[i]]+' · 已接':'未接线',x,y+10,{size:11,color:deskColors[i],max:bw-7});
  });
  scenes.route.canvas.dataset.links=JSON.stringify(links);
  return targets;
}
function rhythmScene(g,w,h){
  const steps=current().draft.steps,n=steps.length,targets=[],links=[];
  for(let i=0;i<n;i++){
    const row=n>4&&i>=4?1:0,col=i%4;
    const width=Math.max(44,Math.min(96,w*.168));
    targets.push({id:String(i),x:w*(.145+col*.235),y:h*(n>4?(row?.80:.39):.62),w:width,h:44});
  }
  const stepMs=item().stepMs;
  for(const event of getResponseDesignEvents(caseId,steps)){
    const first=event.onsetMs/stepMs;
    const end=first+event.durationMs/stepMs;
    for(let index=first;index<end-1;index++){
      const from=targets[index],to=targets[index+1];
      links.push([from.id,to.id]);
      if(index!==3){
        line(g,from.x+from.w*.35,from.y+7,to.x-to.w*.35,to.y+7,'#b1e6da',4);
        continue;
      }
      // One sustained event continues onto the next row. Draw the turnaround
      // between rows only if the audio/event model has this exact boundary.
      const mid=(from.y+to.y)/2+1,right=w-8,left=8;
      g.beginPath();g.moveTo(from.x+from.w*.3,from.y+7);
      g.lineTo(right,from.y+7);g.lineTo(right,mid);g.lineTo(left,mid);
      g.lineTo(left,to.y+7);g.lineTo(to.x-to.w*.3,to.y+7);
      g.lineWidth=3;g.strokeStyle='#b1e6da';g.lineJoin='round';g.stroke();
    }
  }
  targets.forEach(({x,y,w:bw,h:bh},i)=>{
    const type=steps[i]??'empty',palette=colors[type];
    solid(g,x,y,bw,bh,palette,current().step===i);
    caption(g,String(i+1)+(typeMarks[type]?' '+typeMarks[type]:''),x,y-7,{size:13,max:bw-5,color:palette.ink});
    caption(g,typeLabels[type]||'空白',x,y+9,{size:10,max:bw-5,color:palette.ink});
  });
  scenes.rhythm.canvas.dataset.links=JSON.stringify(links);
  return targets;
}
const draw=()=>{frame(scenes.route,'ROUTING FLOOR',routeScene);frame(scenes.rhythm,'RHYTHM BENCH',rhythmScene);};
function connectCanvas(scene,choose){
  scene.canvas.addEventListener('click',event=>{
    const bounds=scene.canvas.getBoundingClientRect(),x=event.clientX-bounds.left,y=event.clientY-bounds.top;
    const target=scene.targets.find(t=>Math.abs(x-t.x)<=t.w/2&&Math.abs(y-t.y)<=t.h/2);
    if(target)choose(Number(target.id));
  });
}
function renderRoutes(){
  const {draft,desk}=current();
  el('desk-selected').dataset.index=String(desk);
  string(el('desk-selected'),'已选：课桌 '+(desk+1)+' · '+item().stations[desk].label);
  for(const i of stationIndices){
    const {label,need}=item().stations[i];
    pressed(el('desk-'+i),desk===i);
    string(el('desk-title-'+i),'课桌 '+(i+1)+' · '+label);
    string(el('desk-need-'+i),need);
    const mode=modes.find(row=>row.id===draft.routes[i]);
    const assignment=el('route-'+i);assignment.dataset.mode=mode?.id??'';
    string(assignment,mode?'当前：'+mode.label:'尚未接线');
  }
  for(const id of modeIds)pressed(el('mode-'+id),selectedMode()===id);
}
function renderSteps(){
  const {draft,step}=current();
  el('step-selected').dataset.index=String(step);
  string(el('step-selected'),'已选：第 '+(step+1)+' 格 · '+(typeLabels[draft.steps[step]]??'空白'));
  for(const i of stepIndices){
    const button=el('step-'+i);button.hidden=i>=draft.steps.length;
    pressed(button,step===i);
    button.dataset.value=draft.steps[i]??'';
    string(button,(i+1)+' · '+(typeLabels[draft.steps[i]]??'空白'));
  }
  for(const type of typeIds)pressed(el('value-'+type),draft.steps[step]===type);
  const events=getResponseDesignEvents(caseId,draft.steps);
  const eventText=events.map(({onsetMs,durationMs})=>onsetMs+' ms 起，延续 '+durationMs+' ms').join('；');
  string(el('draft-line'),events.length?'草稿声音：'+eventText+'。':'草稿目前没有起音。没有前声的延续和空白格不会发声。');
  el('play-draft').disabled=events.length===0;
}
function renderReceipt(){
  const {receipt,first,attempts,draft}=current();
  const ready=draft.routes.every(Boolean)&&draft.steps.every(Boolean);
  const visible=result=>result===undefined?'':String(result);
  const out=el('result');
  out.dataset.state=receipt?(receipt.passed?'passed':'revise'):'unsubmitted';
  out.dataset.passed=visible(receipt?.passed);out.dataset.rhythm=visible(receipt?.rhythm);
  for(const i of stationIndices){
    out.setAttribute('data-access-'+i,visible(receipt?.access[i]));
    out.setAttribute('data-authorship-'+i,visible(receipt?.authorship[i]));
    out.setAttribute('data-route-'+i,visible(receipt?.routes[i]));
    if(receipt)string(el('evidence-'+i),
       '课桌 '+(i+1)+'：所需方式'+(receipt.access[i]?'可用':'未满足')+'；'+(receipt.authorship[i]?'由作答者亲自写入。':'系统代填，不能作独立证据。'));
  }
  el('submit').disabled=!ready;
  el('evidence').hidden=!receipt;
  if(receipt)string(el('evidence-rhythm'),receipt.rhythm?
    '草稿保留了原谱的起音位置、持续与休止。':
    '草稿改变了起音、持续或休止；声音占满同样的格数也不一定相同。');
  string(el('feedback'),receipt
    ?'第 '+attempts+' 次核对 · '+(receipt.passed?'两张课桌均可独立回应，节奏目标也保留。':'请分别核对接线路径和节奏结果。')
    :ready?'两张课桌与各格均已填写，可核对。':'先接两张课桌，再填写每个节奏格。');
  el('first').hidden=!first;
  if(first)string(el('first'),'本案首次核对：'+(first.passed?'通过':'未通过')+'；后续修改不覆盖。');
}
function render(){renderRoutes();renderSteps();renderReceipt();renderAudioCount();draw();}
function chooseDesk(i){if(!stationIndices.includes(i))return;current().desk=i;renderRoutes();draw();}
function chooseStep(i){if(i<0||i>=current().draft.steps.length)return;current().step=i;renderSteps();draw();}
function editRoute(id){
  const state=current();
  if(state.draft.routes[state.desk]===id)return;
  state.draft.routes[state.desk]=id;
  state.receipt=null;
  render();
}
function editStep(value){
  const state=current();
  if(state.draft.steps[state.step]===value)return;
  const stopped=stopPlayback('草稿已改动，先前播放未计为完成。');
  state.draft.steps[state.step]=value;state.receipt=null;
  if(!stopped)markAudio('idle','草稿已改动。主动按下试听才播放，不计分。');
  render();
}
function setCase(id){
  if(!cases.includes(id))return;
  if(caseId!==id)stopPlayback('已换例，先前播放未计为完成。');
  caseId=id;el('main').dataset.case=id;
  for(const key of cases)pressed(el(key),id===key);
  string(el('title'),item().title);
  string(el('goal'),item().goal);
  string(el('reference-scores'),compareScope[id]);
  string(el('reference-clock'),'相邻格起点间隔 '+item().stepMs+' ms。可按自己的操作速度写，试听才会使用这个间隔。');
  el('reference').open=false;
  markAudio('idle','主动按下试听才播放，不计入工单分数。');
  render();
}
for(const {id,label,detail} of modes){
  const control=el('mode-'+id);string(control.querySelector('strong'),label);string(control.querySelector('span'),detail);
  control.addEventListener('click',()=>editRoute(id));
}
el('mode-clear').addEventListener('click',()=>editRoute(null));
for(const id of cases)el(id).addEventListener('click',()=>{if(id!==caseId)setCase(id);});
for(const i of stationIndices)el('desk-'+i).addEventListener('click',()=>chooseDesk(i));
for(const i of stepIndices)el('step-'+i).addEventListener('click',()=>chooseStep(i));
for(const type of typeIds)el('value-'+type).addEventListener('click',()=>editStep(type));
el('value-clear').addEventListener('click',()=>editStep(null));
el('play-draft').addEventListener('click',listen);
el('stop').addEventListener('click',()=>stopPlayback('已停止，未计为自然播完。'));
el('submit').addEventListener('click',()=>{
  const state=current();
  if(!state.draft.routes.every(Boolean)||!state.draft.steps.every(Boolean))return;
  state.receipt=gradeResponseDesign(caseId,state.draft);state.attempts+=1;
  if(!state.first)state.first=state.receipt;
  renderReceipt();
});
el('reset').addEventListener('click',()=>{
  const state=current(),stopped=stopPlayback('已重置；未播完的试听不计完成。');
  state.draft=createResponseDesignDraft(caseId);state.desk=0;state.step=0;state.receipt=null;
  if(!stopped)markAudio('idle','已重置当前草稿，保留首次核对和自然播放记录。');
  render();
});
connectCanvas(scenes.route,chooseDesk);connectCanvas(scenes.rhythm,chooseStep);
if(globalThis.ResizeObserver){
  const watcher=new ResizeObserver(draw);
  for(const scene of Object.values(scenes))watcher.observe(scene.canvas.parentElement);
}else addEventListener('resize',draw);
forced.addEventListener?.('change',draw);
addEventListener('pagehide',()=>stopPlayback('已离开，未计为自然播完。'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPlayback('页面不可见，试听已经取消。');});
setCase('guide');
