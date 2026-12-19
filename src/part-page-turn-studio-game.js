import {getStudy,emptyDraft,update,grade,secondsAtTick,auditionPlan,rehearsalPlan} from './part-page-turn-studio-model.js';
import {tickLabel,printedPartPage,mountPageTurnStudio} from './part-page-turn-studio-scene.js';
import {createPageTurnAudio} from './part-page-turn-studio-audio.js';

const q=k=>document.getElementById('pts-'+k),elem=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
const put=(k,text)=>{if(q(k).textContent!==text)q(k).textContent=text;};
const cases=['guide','transfer'],stateOf=id=>({draft:emptyDraft(id),passed:false});
const states=new Map(cases.map(id=>[id,stateOf(id)])),forced=matchMedia('(forced-colors: active)'),audio=createPageTurnAudio();
const fields={break:'afterMeasure',turn:'tick'};
let id='guide',meta,stage,hinge=0,tool='break',pending=null,away=false,epoch=0,owner,active=null,drillPage=1,interim=null;
let shownDraft=null,printedPage='',pages=[];
const state=()=>states.get(id),draft=()=>state().draft,selected=()=>draft().turns[hinge][fields[tool]];
const showSeconds=t=>t==null?'未写':t.toFixed(3)+' 秒';
const valueName=v=>v==null?'未写':tool==='break'?'第 '+v+' 小节之后':tickLabel(meta,v)+' · '+showSeconds(secondsAtTick(id,v));
const legal=v=>v==null||tool==='break'&&meta.boundaries.some(b=>b.afterMeasure===v)||tool==='turn'&&meta.turnSlots.some(s=>s.tick===v);
function setValue(){
 const domain=tool==='break'?meta.boundaries.map(b=>b.afterMeasure):meta.turnSlots.map(s=>s.tick);
 const o=q('value'),cache=id+':'+tool;
 if(o.dataset.domain!==cache){
  o.dataset.domain=cache;o.replaceChildren(...[null,...domain].map(v=>{const r=elem('option',valueName(v));r.value=String(v??'');return r;}));
 }
 if(o.value!==String(pending??''))o.value=String(pending??'');
 const label=q('value-label').firstElementChild,caption=tool==='break'?'页末小节':'从原谱开始的时点';
 if(label.textContent!==caption)label.textContent=caption;
}
function assignPages(){
 if(shownDraft===draft())return;
 shownDraft=draft();printedPage='';pages=grade(id,draft()).pages;
 q('rows').replaceChildren(...draft().turns.map((turn,i)=>{
  const li=elem('li','翻页 '+(i+1)+' · '+(turn.afterMeasure==null?'页界未写':'小节 '+turn.afterMeasure+' 后')+
   ' · '+(turn.tick==null?'时点未写':'格 '+turn.tick+'（'+showSeconds(secondsAtTick(id,turn.tick))+'）'));
  li.dataset.turn=String(i);if(turn.afterMeasure!=null)li.dataset.break=String(turn.afterMeasure);if(turn.tick!=null)li.dataset.tick=String(turn.tick);
  return li;
 }));
 q('pages').replaceChildren(...(pages.length?pages.map((p,i)=>{
  const n=elem('section');n.className='pts-page-mini';n.dataset.page=String(i+1);
  n.dataset.first=String(p.firstMeasure);n.dataset.last=String(p.lastMeasure);n.dataset.load=String(p.load);
  const title=elem('strong','页 '+(i+1)+' · 第 '+p.firstMeasure+'–'+p.lastMeasure+' 小节 · 版面载量 '+p.load);
  n.append(title,printedPartPage(meta,p.firstMeasure,p.lastMeasure));return n;
 }):[elem('p','请先按时间顺序写两道页界，再查看三页。')]));
}
function paintPage(){
 const current=pages[drillPage-1],next=interim!=null,key=[id,drillPage,current?.firstMeasure,current?.lastMeasure].join(':');
 q('spread').dataset.page=String(drillPage);q('spread').dataset.turning=String(next);
 put('active-page',next?'正在由第 '+drillPage+' 页翻到下一页':'第 '+drillPage+' 页'+
  (current?' · 第 '+current.firstMeasure+'–'+current.lastMeasure+' 小节':' · 页界尚未完整'));
 if(printedPage!==key){
  printedPage=key;
  q('active-score').replaceChildren(current?printedPartPage(meta,current.firstMeasure,current.lastMeasure):elem('span','待写入有序的页界'));
 }
}
function draw(){
 for(const k of cases)q(k).setAttribute('aria-pressed',String(id===k));
 q('transfer').disabled=id!=='transfer'&&!states.get('guide').passed;
 q('hinge').value=String(hinge);q('tool').value=tool;setValue();
 q('rehearse').disabled=!draft().turns.every(t=>t.afterMeasure!=null&&t.tick!=null);
 put('selection','翻页 '+(hinge+1)+' · '+(tool==='break'?'纸页边界':'预约开始')+' '+valueName(pending)+' · '+(pending===selected()?'与草稿一致':'已预选，尚未写入'));
 assignPages();q('print').disabled=pages.length!==3;paintPage();
 if(!away&&!q('canvas').hidden)stage?.render({meta,draft:draft(),hinge,tool,pending,page:drillPage,turning:interim!=null});
}
function showSource(){
 put('title',meta.title);
 put('brief',meta.instrument+' · '+meta.keyLabel+' · '+meta.meter+' · '+meta.tempoSegments.map(s=>'格 '+s.tick+' 起四分音符 ♩ = '+s.bpm).join('；')+
  '。每页载量上限 '+meta.pageCapacity+'；本练习翻页 '+showSeconds(meta.turnSeconds)+'，回位 '+showSeconds(meta.settleSeconds)+'。');
 q('source-rows').replaceChildren(...meta.measures.map(m=>{
  const starts=meta.part.filter(n=>n.startTick>=m.startTick&&n.startTick<m.endTick).map(n=>n.pitch+'（格 '+n.startTick+'–'+n.endTick+'）');
  const holds=meta.part.filter(n=>n.startTick<m.startTick&&n.endTick>m.startTick).map(n=>n.pitch+' 延续到格 '+n.endTick);
  const cues=meta.cues.filter(c=>c.tick>=m.startTick&&c.tick<m.endTick).map(c=>'提示 '+c.label+'：格 '+c.tick);
  const li=elem('li','小节 '+m.number+' · 版面 '+m.load+' · '+([...holds,...starts,...cues].join('、')||'全小节无新奏音')+'。');
  li.dataset.measure=String(m.number);return li;
 }));
}
function clear(){
 delete q('result').dataset.pass;delete q('result').dataset.layout;delete q('result').dataset.timing;
 put('result','');q('feedback').replaceChildren();
}
function stop(msg='',restore=false){
 epoch++;audio.stop();active=null;interim=null;
 if(restore&&document.activeElement===q('stop')&&owner?.isConnected)owner.focus({preventScroll:true});
 owner=null;q('stop').disabled=true;if(msg)put('audio',msg);
}
function setup(k){
 id=k;meta=getStudy(id);hinge=0;tool='break';pending=selected();drillPage=1;interim=null;shownDraft=null;printedPage='';
 put('trial','排练未启动。');q('trial').removeAttribute('data-event');q('trial').removeAttribute('data-turn');
 clear();showSource();draw();
}
function select(k,v){
 if(k==='hinge'&&(v===0||v===1)){hinge=v;pending=selected();}
 else if(k==='tool'&&Object.hasOwn(fields,v)){tool=v;pending=selected();}
 else if(k==='value'&&legal(v))pending=v;
 else return;
 draw();
}
q('hinge').addEventListener('change',e=>select('hinge',Number(e.currentTarget.value)));
q('tool').addEventListener('change',e=>select('tool',e.currentTarget.value));
q('value').addEventListener('change',e=>select('value',e.currentTarget.value===''?null:Number(e.currentTarget.value)));
q('commit').addEventListener('click',()=>{
 if(pending!==selected()){
  state().draft=update(id,draft(),{kind:tool,index:hinge,value:pending});state().passed=false;clear();
  if(active==='rehearse')stop('写入有变，旧翻页排练已经停止。',true);
  drillPage=1;interim=null;put('trial','使用当前草稿安排下一次排练。');q('trial').removeAttribute('data-event');q('trial').removeAttribute('data-turn');
 }
 pending=selected();draw();
});
for(const k of cases)q(k).addEventListener('click',()=>{if(k!==id&&!q(k).disabled){stop('已换谱例，不自动播放。');setup(k);}});
q('reset').addEventListener('click',()=>{stop('已清空本题草稿。');states.set(id,stateOf(id));setup(id);});
q('check').addEventListener('click',()=>{
 const g=grade(id,draft());state().passed=g.pass;
 q('result').dataset.pass=String(g.pass);q('result').dataset.layout=String(g.pageLayoutPass);q('result').dataset.timing=String(g.turnTimingPass);
 put('result',g.pass?'三页容量及两次翻页符合此谱练习。真实上台仍需自行排练。':'纸页是否放得下、翻页是否够时间，要分开核对。');
 const details=g.pages.map((v,i)=>{
  const li=elem('li','第 '+(i+1)+' 页 · 载量 '+v.load+'/'+meta.pageCapacity+' · '+(v.pass?'容量符合':'该页超出容量'));
  li.dataset.page=String(i+1);li.dataset.load=String(v.load);li.dataset.pass=String(v.pass);return li;
 });
 if(!g.breakOrderPass)details.push(elem('li','纸页边界未写齐或次序错误。'));
 const checks=g.turns.map((v,i)=>{
  const time=v.turnStartSeconds==null?'尚未预约':'开始 '+showSeconds(v.turnStartSeconds)+'｜翻完 '+showSeconds(v.turnEndSeconds)+
   '｜恢复 '+showSeconds(v.readySeconds)+'｜下一提示 '+showSeconds(v.nextCueSeconds);
  const li=elem('li','翻页 '+(i+1)+' · '+time+'；'+
   (v.boundarySplitsTie?'边界切开持音。':!v.withinRest?'动作不在这处实际休止内。':!v.turnClearOfSound?'翻页与固定原音相撞。':
    !v.endsBeforeCue?'尚未在下一提示前恢复。':!v.ordered||v.overlapsOtherTurn?'两次翻页时点冲突。':'本练习的手部时序符合。'));
  for(const [key,value] of Object.entries({turn:i,pass:v.pass,clockPass:v.clockPass,withinRest:v.withinRest,endsBeforeCue:v.endsBeforeCue,tie:v.boundarySplitsTie}))li.dataset[key]=String(value);
  return li;
 });
 q('feedback').replaceChildren(...details,...checks);draw();
});
function speakTrial(kind,index,words){
 const n=q('trial');n.dataset.event=kind;n.dataset.turn=String(index);put('trial',words);
}
function showMark(m){
 if(m.kind==='begin'){
  if(!pages.length||drillPage!==m.index+1||interim!=null){
   speakTrial('conflict',m.index,'第 '+(m.index+1)+' 次预约到点，但当前纸页次序或同时动作冲突。分谱不跳页，原声继续。');
   draw();return;
  }
  interim=m.index;
  speakTrial('begin',m.index,'正在翻第 '+(m.index+1)+' 张纸。'+(m.usable?'':'这是有冲突的草稿动作，原始节拍仍固定。'));
 }else if(m.kind==='turn'&&interim===m.index){
  interim=null;drillPage=m.index+2;speakTrial('turn',m.index,'已到第 '+drillPage+' 页，仍需回位。');
 }else if(m.kind==='ready'&&drillPage===m.index+2&&interim==null){
  speakTrial('ready',m.index,'第 '+(m.index+1)+' 次翻页恢复余量已过。');
 }
 draw();
}
function markers(plan){
 return plan.turns.flatMap(t=>t.startMs==null?[]:[
  {atMs:t.startMs,order:2,kind:'begin',index:t.index,usable:t.usable},
  {atMs:t.endMs,order:0,kind:'turn',index:t.index,usable:t.usable},
  {atMs:t.readyMs,order:1,kind:'ready',index:t.index,usable:t.usable},
 ]);
}
async function play(button,flavor){
 stop();
 if(q('muted').checked){put('audio','静音已开启；可继续读谱、写入与检查。');return;}
 if(flavor==='rehearse'&&q('rehearse').disabled)return;
 const plan=flavor==='source'?auditionPlan(id):rehearsalPlan(id,draft()),at=epoch;
 drillPage=1;interim=null;q('trial').removeAttribute('data-event');q('trial').removeAttribute('data-turn');
 put('trial',flavor==='source'?'原谱试听不自动翻页。':'按已写的手部时点排练，纸页不改变任何原音。');
 active=flavor;owner=button;q('stop').disabled=false;put('audio','正在启动固定原谱合成音。');draw();
 try{
  if(await audio.play(plan,{markers:flavor==='rehearse'?markers(plan):[],onMarker:m=>{if(at===epoch)showMark(m);},finished:done=>{
   if(at!==epoch)return;stop(done?'原谱播放完成。':'试听中断，旧翻页计时已停止。',true);draw();
  }})&&at===epoch)put('audio',flavor==='source'?'正在听原谱，不模拟翻页。':'正在用同一原谱时钟排练翻页。');
 }catch{if(at===epoch){stop('此设备暂不能试听；草稿和书面检查仍可用。',true);draw();}}
}
q('play-source').addEventListener('click',e=>void play(e.currentTarget,'source'));
q('rehearse').addEventListener('click',e=>void play(e.currentTarget,'rehearse'));
q('stop').addEventListener('click',()=>{stop('试听和翻页排练已停止。',true);draw();});
q('print').addEventListener('click',()=>{
 if(pages.length!==3)return;
 if(active){stop('准备打印，已停止旧排练。');draw();}
 window.print();
});
q('muted').addEventListener('change',()=>{if(active){stop('静音设置改变，已停止。',true);draw();}});
stage=mountPageTurnStudio(q('canvas'),{onPick:v=>select('value',v),onPreview:s=>put('preview',s?'预选：'+s+'。尚未写入。':'')});
function present(){
 const fallback=forced.matches||!stage.available;q('canvas').hidden=fallback;q('fallback').hidden=!fallback;
 if(away||fallback)stage.suspend();else stage.resume();
}
function leave(){if(away)return;away=true;stage.suspend();stop('离开分谱台，声音和翻页计时已停止。');draw();}
function arrive(){away=false;present();if(!document.hidden)draw();}
addEventListener('pagehide',leave);addEventListener('pageshow',arrive);
document.addEventListener('visibilitychange',()=>document.hidden?leave():arrive());
forced.addEventListener?.('change',()=>{present();draw();});
addEventListener('keydown',ev=>{if(ev.key==='Escape'&&active){ev.preventDefault();stop('试听和翻页排练已停止。',true);draw();}});
try{if(JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true)q('muted').checked=true;}catch{}
present();setup('guide');
