import {publicMeta,newDraft,put,grade,evidenceOptions,auditionPlan,symbolicEvidence} from './cadence-workshop-model.js';
import {mountCadenceWorkshop,printedCadenceWorkshop} from './cadence-workshop-scene.js';
import {cadenceAudio} from './cadence-workshop-audio.js';

const q=k=>document.getElementById('cad-'+k);
const el=(tag,text)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;return a;};
const write=(id,text)=>{if(q(id)&&q(id).textContent!==text)q(id).textContent=text;};
const choiceLabels={deceptive:'欺骗终止：当下仍是上一句的到达',evaded:'终止回避：当下转入后续',backward:'归入上一句，做暂时收束',forward:'归入后一句，形成新起点'};
const voiceLabels={bass:'低音',soprano:'高声部',inner:'内声部',all:'全奏'};
const gateNames={promised:'预期到达',actual:'本句实际收束',outcome:'第一处的处理',grouping:'第一处的归属',bassBefore:'低音 · 到达前',
 bassAt:'低音 · 到达时',sopranoBefore:'高声部 · 到达前',sopranoAt:'高声部 · 到达时',integrity:'数据完整',complete:'每项均已标记',bassTrajectory:'低音前后证据',sopranoTrajectory:'高声部前后证据'};
const tools=['promised','actual','outcome','grouping','bassBefore','bassAt','sopranoBefore','sopranoAt'];
const mark=k=>k==='promised'||k==='actual', classify=k=>k==='outcome'||k==='grouping';
const voiceOf=k=>k.startsWith('bass')?'bass':'soprano';
const audio=cadenceAudio(),forced=matchMedia('(forced-colors: active)'),states=new Map();
let id='guide',take='a',tool='promised',part='all',state,meta,pick,stage,printKey;
let active=false,away=false,owner,epoch=0,frame=0;
const draftRows=new Map();
let listedDraft,listedCase,listedTake;

function turn(caseId,takeId){
  const k=caseId+':'+takeId;
  if(!states.has(k))states.set(k,{draft:newDraft(caseId,takeId),listened:false,revealed:false,open:false,passed:false,raw:null});
  return states.get(k);
}
const evidence=()=>state.listened||state.revealed;
const tlabel=t=>meta.ticks.find(r=>r.tick===t)?.label??'未选择';
function pending(){return {tick:mark(tool)?state.draft[tool]:null,choice:classify(tool)?state.draft[tool]:null,
  event:mark(tool)||classify(tool)?null:state.draft[tool]};}
function opts(k,rows,selected){
  const input=q(k),key=JSON.stringify(rows);
  if(input.dataset.domain!==key){input.replaceChildren(...rows.map(([v,t])=>{const o=el('option',t);o.value=v;return o;}));input.dataset.domain=key;}
  const value=selected==null?'':String(selected); if(input.value!==value)input.value=value;
}
function showPrint(){
  const current=[state.draft,state.open,state.raw];
  if(printKey?.every((v,i)=>v===current[i]))return;
  printKey=current;
  const paper=printedCadenceWorkshop(meta,state.draft,state.open?state.raw:null);
  if(paper?.svg)q('score').replaceChildren(paper.svg);
  if(paper?.description)q('score-text').replaceChildren(...paper.description.map(s=>el('li',s)));
  q('notation-data').replaceChildren(...(state.open?state.raw.events.map(e=>{
    const item=el('li',voiceLabels[e.role]+' '+e.id.toUpperCase()+' · '+e.note+' · '+tlabel(e.at)+'起，持续 '+(e.endTick-e.at)+' 格');
    item.dataset.event=e.id;item.dataset.voice=e.role;return item;
  }):[]));
}
function showDraftRows(d){
  if(d===listedDraft&&meta.id===listedCase&&take===listedTake)return;
  const list=q('rows');
  if(!list)return;
  if(!draftRows.size)list.replaceChildren(...tools.map(k=>{
    const item=el('li');item.dataset.field=k;draftRows.set(k,item);return item;
  }));
  // Preselection, audio status and opening notation do not change committed
  // rows. Keep each list item's identity even when its written value changes.
  for(const [k,item] of draftRows){
    const v=d[k],label=v==null?'未选':mark(k)?tlabel(v):classify(k)?choiceLabels[v]:
      evidenceOptions(meta.id,take,voiceOf(k)).find(x=>x.id===v)?.label??'未选';
    const text=gateNames[k]+'：'+label;
    if(item.textContent!==text)item.textContent=text;
    if(v==null){if(item.hasAttribute('data-value'))item.removeAttribute('data-value');}
    else if(item.dataset.value!==String(v))item.dataset.value=String(v);
  }
  listedDraft=d;listedCase=meta.id;listedTake=take;
}
function reflect(){
  const d=state.draft,open=evidence(),setting=classify(tool),pin=mark(tool);
  for(const k of ['guide','transfer'])q(k).setAttribute('aria-pressed',String(id===k));
  q('transfer').disabled=id!=='transfer'&&!publicMeta('guide').takes.every(({id:takeId})=>turn('guide',takeId).passed);
  opts('take',meta.takes.map(v=>[v.id,v.label]),take);
  q('tool').value=tool;q('part').value=part;
  q('notation-toggle').textContent=state.open?'收起原始逐音时点':'打开原始逐音时点';
  opts('tick',[['','选择时间格'],...(pin?meta.ticks.map(x=>[String(x.tick),x.label]):[])],pick.tick);
  opts('choice',[['','请选择'],...(setting?(tool==='outcome'?['deceptive','evaded']:['backward','forward']).map(v=>[v,choiceLabels[v]]):[])],pick.choice);
  const options=!pin&&!setting&&open?evidenceOptions(id,take,voiceOf(tool)):[];
  const eventLabel=event=>options.find(x=>x.id===event)?.label??'未选择';
  opts('event',[['','选择原谱事件'],...options.map(x=>[x.id,x.label])],pick.event);
  q('tick').disabled=!pin;q('choice').disabled=!setting;
  q('event').disabled=pin||setting||!open;q('commit').disabled=!pin&&!setting&&!open;
  q('check').disabled=!open;
  q('play-promised').disabled=!open||d.promised==null;
  q('play-actual').disabled=!open||d.actual==null;
  q('notation-toggle').setAttribute('aria-expanded',String(state.open));
  q('notation-panel').hidden=!state.open;
  if(q('inspect'))write('inspect',open?'可按时间和声部查原谱事件；事件编号并非答案。':'完整听完一次全奏，或主动打开静默谱面后，才可查取事件证据。');
  const value=pin?pick.tick:setting?pick.choice:pick.event;
  const label=pin?tlabel(value):setting?(choiceLabels[value]??'未选择'):eventLabel(value);
  write('selection',gateNames[tool]+' · '+label+' · '+(d[tool]===value?'与当前标记一致':'尚未写入'));
  showDraftRows(d);
  showPrint();
  if(!away&&!q('canvas').hidden)stage?.render({meta,draft:d,tool,selection:pick,options:pin||setting?undefined:options,raw:state.open?state.raw:null});
}
function clear(){
  delete q('result').dataset.pass;delete q('result').dataset.evidence;
  write('result','');q('errors').replaceChildren();
}
function stop(message='',restore=false){
  epoch++;audio.stop();active=false;
  if(restore&&document.activeElement===q('stop')&&owner?.isConnected)owner.focus({preventScroll:true});
  owner=null;q('stop').disabled=true;if(message)write('audio',message);
}
function setup(){
  meta=publicMeta(id);state=turn(id,take);tool='promised';part='all';pick=pending();printKey=null;
  clear();write('title',meta.title);
  write('brief',meta.key+' · '+meta.meter+'/4。先用整段全奏定位第一次预期的到达，再分开标记实际收束、第一处的乐句归属和两条声部证据。');
  reflect();
}
function change(k,value){
  if(k==='tick'&&mark(tool))pick={...pick,tick:value};
  else if(k==='choice'&&classify(tool))pick={...pick,choice:value};
  else if(k==='event'&&!mark(tool)&&!classify(tool)&&evidence())pick={...pick,event:value};
  else return;
  reflect();
}
q('tool').addEventListener('change',e=>{const v=e.currentTarget.value;if(tools.includes(v)){tool=v;pick=pending();reflect();}});
q('tick').addEventListener('change',e=>change('tick',e.currentTarget.value===''?null:Number(e.currentTarget.value)));
for(const key of ['choice','event'])q(key).addEventListener('change',e=>change(key,e.currentTarget.value||null));
q('commit').addEventListener('click',()=>{
  const edit=mark(tool)?{kind:'marker',marker:tool,tick:pick.tick}:tool==='outcome'?{kind:'outcome',outcome:pick.choice}:
    tool==='grouping'?{kind:'grouping',grouping:pick.choice}:evidence()?{kind:'evidence',voice:voiceOf(tool),edge:tool.endsWith('Before')?'before':'at',eventId:pick.event}:null;
  if(!edit)return;
  const next=put(id,state.draft,edit);
  if(next!==state.draft){state.draft=next;state.passed=false;clear();}
  pick=pending();reflect();
});
for(const k of ['guide','transfer'])q(k).addEventListener('click',()=>{
  if(id===k||q(k).disabled)return;
  stop('已换谱例，不自动播放。');id=k;take=publicMeta(id).takes[0].id;setup();
});
q('take').addEventListener('change',e=>{
  const candidate=e.currentTarget.value;
  if(candidate===take||!meta.takes.some(v=>v.id===candidate))return;
  stop('已换版本，不自动播放。');take=candidate;setup();
});
q('reset').addEventListener('click',()=>{
  const {revealed,raw}=state;
  stop(revealed?'已清空标记；看过的谱面仍按辅助练习记。':'已清空本版本的标记与试听凭据。');
  states.set(id+':'+take,{draft:newDraft(id,take),listened:false,revealed,open:false,passed:false,raw});setup();
});
q('part').addEventListener('change',e=>{part=e.currentTarget.value;if(active)stop('已更改声部，不自动播放。',true);});
q('muted').addEventListener('change',()=>{if(active)stop('静音设置改变，已停止。',true);});
q('stop').addEventListener('click',()=>stop('已停止。',true));
q('notation-toggle').addEventListener('click',()=>{
  if(!state.open){
    stop('已主动打开静默谱面，不自动播放。',true);
    state.raw??=symbolicEvidence(id,take);state.revealed=true;clear();
  }
  state.open=!state.open;
  reflect();
});
async function play(button,anchor){
  stop();
  if(q('muted').checked){write('audio','当前静音；可主动打开谱面。本轮不会记作听辨。');return;}
  if(anchor&&!evidence())return;
  const pin=anchor?state.draft[anchor]:null;
  if(anchor&&pin==null)return;
  const range=anchor?{startTick:Math.max(0,pin-2),endTick:Math.min(meta.tickCount,pin+3)}:{};
  const plan=auditionPlan(id,{take,part,...range}),counts=!anchor&&part==='all',token=epoch,seat=state;
  document.dispatchEvent(new Event('cad-start-audio'));
  active=true;owner=button;q('stop').disabled=false;write('audio','正在启动试听。');
  try{
    if(await audio.play(plan,({completed})=>{
      if(token!==epoch||state!==seat)return;
      if(completed&&counts)seat.listened=true;
      stop(completed?(counts?'完整全奏已播放。可查取事件并核对标记。':'分轨或选段播放结束，不记作完整全奏。'):'音频中断，不记作完整全奏。',true);
      reflect();
    })&&token===epoch)write('audio','正在试听'+voiceLabels[part]+'。');
  }catch{if(token===epoch)stop('本设备无法启动所选试听；可主动打开谱面。',true);}
}
document.addEventListener('phg-start-audio',()=>{
  if(active)stop('已切换到乐句共享接点台的试听。',true);
});
q('play').addEventListener('click',e=>void play(e.currentTarget,null));
for(const k of ['promised','actual'])q('play-'+k).addEventListener('click',e=>void play(e.currentTarget,k));
q('check').addEventListener('click',()=>{
  if(!evidence())return;
  const g=grade(id,state.draft,{evidence:state.revealed?'notated':'playback-comparison'});
  const receipt=state.revealed?'score-assisted':'full-source-listened';
  q('result').dataset.pass=String(g.pass);q('result').dataset.evidence=receipt;
  const cues=[];
  if(!g.checks.promised)cues.push('先听属和声建立的预期位置，不要用最后一个音代替。');
  if(!g.checks.actual||!g.checks.grouping)cues.push('问落点是前一句的结尾，还是后一句的起点；不要只数停顿。');
  if(!g.checks.bassTrajectory||!g.checks.sopranoTrajectory)cues.push('前后各选一条真正发声的原谱事件；连着响的音不是下一格重新起音。');
  if(g.pass)cues.push(state.draft.grouping==='forward'?
    '第一处的高声部转入后续，收束推迟；低音换和弦本身不能决定乐句归属。':
    '第一处仍结束前一句，但落点由替代和弦支撑；这是暂时的收束，不等于正格终止。');
  q('errors').replaceChildren(...Object.entries(g.checks).map(([k,v])=>el('li',(gateNames[k]??k)+'：'+(v?'符合本题':'需核对'))),
    ...cues.map(text=>el('li',text)));
  state.passed=g.pass;
  write('result',(g.pass?'两处时点、乐句归属与四条声部证据符合本题。':'预期到达、实际收束、归属及声部证据需分别核对。')+
   (state.revealed?' 本版本为谱面辅助。':' 本版本已完整播放原声，不等于真人听辨认证。'));
  reflect();
});
stage=mountCadenceWorkshop(q('canvas'),{onPreview:v=>write('preview',v?.text??''),onPick:v=>{
  if(v&&['tick','choice','event'].includes(v.kind))change(v.kind,v[v.kind]);
}});
function present(){
  const fallback=forced.matches||!stage?.available;q('canvas').hidden=fallback;q('fallback').hidden=!fallback;
  if(fallback||away)stage?.suspend?.();else stage?.resume?.();
}
function leave(){
  if(frame)cancelAnimationFrame(frame);frame=0;
  if(away)return;away=true;stage?.suspend?.();stop('离开场景，已停止。');
}
function shown(){away=false;present();if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(!away&&!document.hidden)reflect();});}
addEventListener('pagehide',leave);addEventListener('pageshow',shown);
document.addEventListener('visibilitychange',()=>document.hidden?leave():shown());
forced.addEventListener?.('change',()=>{present();if(!away)reflect();});
addEventListener('keydown',e=>{if(e.key==='Escape'&&active){e.preventDefault();stop('已停止。',true);}});
try{if(JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true)q('muted').checked=true;}catch{}
present();setup();

// Keep the optional room off the base path and load it on a native disclosure.
const hingeRoom=document.getElementById('phg-room'),hingeHost=document.getElementById('phg-host');
if(hingeRoom&&hingeHost){
  let hingeRequested=false;
  const openHinge=()=>{
    if(!hingeRoom.open||hingeRequested)return;
    hingeRequested=true;
    hingeHost.replaceChildren(el('p','正在打开乐句共享接点台…'));
    const sheet=document.createElement('link');
    sheet.rel='stylesheet';sheet.href=new URL('./phrase-hinge.css',import.meta.url).href;
    const styleReady=new Promise((done,fail)=>{
      sheet.addEventListener('load',done,{once:true});
      sheet.addEventListener('error',fail,{once:true});
    });
    document.head.append(sheet);
    Promise.all([styleReady,import('./phrase-hinge-game.js')]).then(([,hinge])=>hinge.mountPhraseHinge(hingeRoom,hingeHost))
      .catch(()=>{
        const status=el('p','选练暂未加载，请刷新后重试。原终止练习仍可使用。');
        status.setAttribute('role','status');hingeHost.replaceChildren(status);
      });
  };
  hingeRoom.addEventListener('toggle',openHinge);
  openHinge();
}
