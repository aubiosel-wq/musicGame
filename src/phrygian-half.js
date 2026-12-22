import {
  PHRYGIAN_CASES,PHRYGIAN_OPTIONS,createPhrygianDraft,evaluatePhrygian,phrygianNoteName,phrygianPlan,
} from './phrygian-half-model.js';
import {playPhrygian} from './phrygian-half-audio.js';
import {createPhrygianScene} from './phrygian-half-scene.js';

const el=id=>document.getElementById('ph-'+id);
const press=(node,on)=>node.setAttribute('aria-pressed',String(on));
const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const routeIds=['a','b','c'];
const stations={
  bass:{name:'低音坡道',field:'bass',prompt:'在第二格和第三格的低音坡道各取一个音。三条路线可能走同样一步，先记录实际听到和读到的距离。'},
  voicing:{name:'四声部架',field:'chord',prompt:'从低音到高音读第二格四部。低音一样，不代表和弦根音一样；把根音与转位当作独立证据。'},
  phrase:{name:'乐句门',field:'boundary',prompt:'查看本题的书面乐句括号。第三格是属和弦；看括号在此关门，还是把第四格的主和弦也包在同一乐句中。'},
};
const voices=['bass','tenor','alto','soprano'];
const voiceLabels=['低','次中','中','高'];
const classifications={
  phrygian:'这条路线是本题的弗里吉亚半终止。',
  ordinary:'这条路线停在属和弦，是半终止；不是本题的弗里吉亚类型。',
  continuous:'这条路线经过属和弦，但乐句还在向前；不是此处的半终止。',
};
const scopeLabels={route:'四声部',bass:'低音独听'};
const initialAudio='点试听才发声。';
const fresh=study=>({study,route:'a',station:'bass',draft:createPhrygianDraft(),submission:null,first:null,
  heard:Object.fromEntries(routeIds.map(id=>[id,{route:0,bass:0}]))});
const studies=new Map(PHRYGIAN_CASES.map(s=>[s.id,fresh(s)]));
let caseId='guide',context=null,active=null,epoch=0,transportState='idle';
const current=()=>studies.get(caseId);
const routeOf=state=>state.study.routes.find(r=>r.id===state.route);
const busy=()=>transportState==='starting'||transportState==='playing';
const laneLabel=scope=>scopeLabels[scope];
const scene=createPhrygianScene(el('stage'),{choose:selectStation,onMode(available){el('fallback').hidden=available;}});

for(const id of studies.keys())el(id).addEventListener('click',()=>selectCase(id));
for(const id of routeIds)el(id).addEventListener('click',()=>selectRoute(id));
for(const [id,{field}] of Object.entries(stations)){
  const select=el('choice-'+id);
  select.replaceChildren(new Option('尚未记录',''),...PHRYGIAN_OPTIONS[field].map(o=>new Option(o.label,o.id)));
  el(id).addEventListener('click',()=>selectStation(id));
  select.addEventListener('change',()=>{
    const state=current(),row=state.draft[state.route],value=select.value;
    if(state.station!==id||value===row[field]||
      (value!==''&&!PHRYGIAN_OPTIONS[field].some(p=>p.id===value)))return;
    row[field]=value;state.submission=null;renderDraft();renderReceipt();
  });
}
for(const scope of Object.keys(scopeLabels))el('play-'+scope).addEventListener('click',()=>listen(scope));
el('stop').addEventListener('click',()=>interrupt('已停止，未记为完整试听。'));
el('assess').addEventListener('click',()=>{
  const state=current(),result=evaluatePhrygian(caseId,state.draft);
  state.submission=result;if(result.complete)state.first??=result;
  renderReceipt();
});
el('reset').addEventListener('click',()=>{
  interrupt('已清空该曲例。');
  studies.set(caseId,fresh(current().study));
  el('hint').open=false;transport('idle',initialAudio);render();
});
addEventListener('pagehide',()=>interrupt('已离开，试听中止。'));
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)interrupt('页面已隐藏，试听中止。');
});
function selectStation(id){
  const state=current();
  if(id===state.station||!Object.hasOwn(stations,id))return;
  state.station=id;render();
}
function selectCase(id){
  if(id===caseId||!studies.has(id))return;
  const stopped=interrupt('切换曲例，试听中止。');
  caseId=id;el('hint').open=false;transport(stopped?'stopped':'idle',stopped?'切换曲例，试听中止。':initialAudio);render();
}
function selectRoute(id){
  const state=current();
  if(id===state.route||!routeIds.includes(id))return;
  const stopped=interrupt('切换路线，试听中止。');
  state.route=id;transport(stopped?'stopped':'idle',stopped?'切换路线，试听中止。':initialAudio);render();
}
function updateAudioFlags(){
  const state=current(),heard=state.heard[state.route];
  Object.assign(el('audio').dataset,{heard:String(heard.route+heard.bass),heardRoute:String(heard.route),heardBass:String(heard.bass)});
}
function transport(state,message,scope=''){
  const status=el('audio'),stop=el('stop');
  transportState=state;
  Object.assign(status.dataset,{state,scope});updateAudioFlags();
  for(const name of Object.keys(scopeLabels))press(el('play-'+name),busy()&&scope===name);
  if(!busy()&&document.activeElement===stop)el('play-'+(scope||'route')).focus({preventScroll:true});
  stop.disabled=!busy();text(status,message);
}
function detach(){
  const last=active;active=null;
  if(!last)return;
  last.source.removeEventListener('ended',last.finish);
  try{last.stop();}catch{/* callback is invalidated regardless of clock state */}
}
function interrupt(message){
  const scope=active?.scope??el('audio').dataset.scope;
  const wasBusy=busy();
  ++epoch;detach();
  if(wasBusy)transport('stopped',message,scope);
  return wasBusy;
}
async function listen(scope){
  const {route}=current(),id=caseId,ticket=++epoch;
  detach();transport('starting','准备试听：'+laneLabel(scope)+'。',scope);
  try{
    const plan=phrygianPlan(id,route,{lane:scope==='route'?'mix':'bass'});
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Audio)throw new Error('Audio is not available');
    if(!context||context.state==='closed'){
      const room=new Audio();context=room;
      room.addEventListener('statechange',()=>{
        if(context===room&&transportState==='playing'&&room.state!=='running')interrupt('音频时钟暂停，未记为完整试听。');
      });
    }
    const room=context;
    if(room.state!=='running')await room.resume();
    if(ticket!==epoch||caseId!==id||current().route!==route)return;
    if(room.state!=='running'||document.hidden)throw new Error('Audio is not active');
    const player=playPhrygian(room,plan,{gain:.82});
    const finish=()=>{
      if(ticket!==epoch||caseId!==id||current().route!==route||active?.source!==player.source)return;
      if(room.state!=='running'||document.hidden){interrupt('试听被中断，未记为完整试听。');return;}
      active=null;current().heard[route][scope]++;
      transport('ended',laneLabel(scope)+'已自然播完。试听不计分。',scope);
    };
    active={...player,scope,finish};
    player.source.addEventListener('ended',finish,{once:true});
    transport('playing','正在试听：'+laneLabel(scope)+'。',scope);
  }catch{
    if(ticket!==epoch)return;
    detach();transport('unavailable','音频不可用。可继续用低音、四声部和谱面括号核对。',scope);
  }
}
function card(label,value,{active=false,full=false,data={}}={}){
  const node=document.createElement('div'),name=document.createElement('small');
  node.className='ph-trace-card'+(full?' ph-full':'');if(active)node.dataset.active='true';
  Object.assign(node.dataset,data);name.textContent=label;node.append(name);
  if(typeof value==='string'){
    const strong=document.createElement('strong');strong.textContent=value;node.append(strong);
  }else node.append(value);
  return node;
}
function trace(){
  const state=current(),route=routeOf(state),{study,station}=state;
  const note=n=>phrygianNoteName(caseId,n);
  const context=card('调性与谱格',study.key+' · 每格 '+study.slotMs+' ms',{full:true});
  context.classList.add('ph-context');
  const cards=[context];
  if(station==='bass'){
    for(const [slot,label] of [[1,'第二格 · 低音'],[2,'第三格 · 低音']]){
      const midi=route.chords[slot][0];
      cards.push(card(label,note(midi),{active:true,data:{slot,voice:'bass',midi}}));
    }
  }else if(station==='voicing'){
    for(const [slot,title] of [[1,'第二格 · 先到的和弦'],[2,'第三格 · 属和弦']]){
      const readout=document.createElement('div');readout.className='ph-voice-reads';
      for(const [i,midi] of route.chords[slot].entries()){
        const n=document.createElement('span'),role=document.createElement('b');
        Object.assign(n.dataset,{slot,voice:voices[i],midi});role.textContent=voiceLabels[i];
        n.append(role,document.createTextNode(note(midi)));readout.append(n);
      }
      cards.push(card(title,readout,{active:slot===1}));
    }
  }else{
    const strip=document.createElement('ol');strip.className='ph-timeline';
    strip.setAttribute('aria-label','本例谱面乐句括号');
    for(const [slot,chord] of route.chords.entries()){
      const n=document.createElement('li'),metadata=document.createElement('small'),isEnd=route.phraseEndAfterSlot===slot;
      const inside=slot<=route.phraseEndAfterSlot;
      Object.assign(n.dataset,{slot,phrase:inside?'inside':'outside',phraseEnd:String(isEnd),rest:String(!chord)});
      metadata.textContent=isEnd?'括号止':inside?'括号内':'括号外';
      n.append(document.createTextNode(chord?(slot===2?'3 · V':slot===3?'4 · i':'格 '+(slot+1)):'4 · 休止'),metadata);strip.append(n);
    }
    cards.push(card('书面乐句括号（固定）',strip,{full:true,active:true}));
    cards.push(card('这四格是本题的书面分句', '即使听见间隙，也不能单凭它给其他谱例断句。',{full:true}));
  }
  el('trace').replaceChildren(...cards);
}
function renderDraft(){
  const state=current();
  for(const [id,row] of Object.entries(state.draft)){
    const node=el('draft-'+id);
    Object.assign(node.dataset,{bass:row.bass,voicing:row.chord,phrase:row.boundary,current:String(id===state.route)});
    const description=Object.values(stations).map(({field})=>PHRYGIAN_OPTIONS[field].find(v=>v.id===row[field])?.label??'未填');
    text(node,'路线 '+id.toUpperCase()+' · '+description.join(' / '));
  }
}
const marks=[['bass','bass','低音'],['voicing','chord','和弦'],['phrase','boundary','句界']];
function renderReceipt(){
  const {submission,first}=current(),receipt=el('receipt');
  Object.assign(receipt.dataset,{state:submission?(submission.passed?'pass':'retry'):'idle',first:first?(first.passed?'pass':'retry'):''});
  el('grades').hidden=!submission;
  for(const id of routeIds){
    const node=el('grade-'+id),result=submission?.rows.find(r=>r.id===id);
    for(const [key,field] of marks)node.dataset[key]=result?(result[field]?'1':'0'):'';
    node.dataset.pass=result?(result.passed?'1':'0'):'';
    if(result?.passed)node.dataset.classification=result.classification;else delete node.dataset.classification;
    text(node,result?'路线 '+id.toUpperCase()+' · '+marks.map(([,field,label])=>label+(result[field]?'相符':'需复核')).join('；')+'。'+
      (result.passed?classifications[result.classification]:''):'');
  }
  text(el('feedback'),!submission?'逐条路线检查三处证据，再核对。':!submission.complete?'尚有未填的证据栏；请在对应站位补齐。':
    submission.passed?'三条都核对通过：低音下行同样一步，不足以决定和弦类别或句界。':'回到标为需复核的站位，分开看低音、实际和弦和谱面句界。');
  el('first').hidden=!first;
  text(el('first'),first?'首次完整提交：'+(first.passed?'通过':'需复核')+'。随后修改不覆盖首次回执。':'');
}
function render(){
  const state=current(),{route,station,draft}=state;
  Object.assign(el('app').dataset,{case:caseId,route,station});
  for(const id of studies.keys())press(el(id),id===caseId);
  for(const id of routeIds)press(el(id),id===route);
  for(const [id,{field}] of Object.entries(stations)){
    const selected=station===id,select=el('choice-'+id);
    press(el(id),selected);select.disabled=!selected;select.closest('label').hidden=!selected;select.value=draft[route][field];
  }
  el('hint').hidden=caseId!=='guide';
  text(el('desk-title'),stations[station].name);text(el('prompt'),stations[station].prompt);
  text(el('legend'),'路线 '+route.toUpperCase()+' · 记录判读');
  trace();renderDraft();renderReceipt();updateAudioFlags();
  scene.render({route:routeOf(state),station,notation:midi=>phrygianNoteName(caseId,midi)});
}
render();
