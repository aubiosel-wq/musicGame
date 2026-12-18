import {SLOT_MIN,SLOT_COUNT,BUDGET,ROOMS,SHOWS,MEDIA,IDS,blankPlan,stressPlan,slotLabel,costs,validate,simulationEvents,signature} from './festival-workshop-model.js';
import {mountFestival} from './festival-workshop-scene.js';
const $=id=>document.getElementById('fw-'+id);
const make=(tag,text,attrs={})=>{const el=document.createElement(tag);if(text!==null)el.textContent=text;for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;};
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const scopes={room:'现场',stream:'直播',rehearsal:'仅内部排练'};
const eventLabel={setup:'架台 / 设备检查',show:'演出',strike:'撤场'};
let scene,plan=blankPlan(),selected='trio',lastRehearsal=null,pointer=null,anim=0;
function say(t){if($('status').textContent!==t)$('status').textContent=t;}
function draw(){scene?.render({plan,selected,pointer,reduced:reduced.matches});}
function mount(){
 scene=mountFestival($('canvas'),(room,start,id)=>{if(IDS.includes(id))selected=id;place(room,start);});
 $('canvas').hidden=!scene.available;$('fallback').hidden=scene.available;
}
function build(){
 const rooms=Object.values(ROOMS),media=Object.values(MEDIA);
 $('room').replaceChildren(make('option','待安排',{value:''}),...rooms.map(v=>make('option',v.name+' · '+v.capacity+' 座 · '+v.fee+' 点',{value:v.id})));
 $('time').replaceChildren(make('option','待安排',{value:''}),...Array.from({length:SLOT_COUNT},(_,i)=>make('option',slotLabel(i),{value:i})));
 $('media').replaceChildren(...media.map(v=>make('option',v.name+' · '+v.fee+' 点',{value:v.id})));
 $('programs').replaceChildren(...IDS.map(id=>{
  const b=make('button',null,{type:'button',draggable:'true','data-program':id,'aria-pressed':'false'});
  b.append(make('b',SHOWS[id].name),make('span','待安排'));
  b.addEventListener('click',()=>{selected=id;render();});
  b.addEventListener('dragstart',e=>{e.dataTransfer?.setData('application/x-overtone-show',id);if(e.dataTransfer)e.dataTransfer.effectAllowed='move';selected=id;render();});
  return b;
 }));
}
function render(){
 const event=SHOWS[selected],entry=plan[selected],m=MEDIA[entry.media];
 $('title').textContent=event.name;
 $('description').textContent='预计 '+event.expected+' 位 · 演出 '+event.length*SLOT_MIN+' 分钟 · 架台 '+event.setup*SLOT_MIN+
  ' 分钟 · 撤场 '+event.strike*SLOT_MIN+' 分钟。'+(event.crew?'占用共享技术员。':'不占用共享技术员。')+(event.projection?'需要投影和试映时格。':'');
 $('deck-label').textContent='正在安排：'+event.name;
 $('room').value=entry.room;$('time').value=entry.start===null?'':String(entry.start);$('media').value=entry.media;
 $('stream').checked=entry.stream;$('test').checked=entry.check;$('test-label').hidden=!event.projection;
 $('scope').textContent='范围：'+m.allow.map(x=>scopes[x]).join(' + ')+'；适用：'+m.shows.map(id=>SHOWS[id].name).join('、')+'。';
 for(const b of $('programs').children){
  const id=b.dataset.program,assignment=plan[id];
  b.setAttribute('aria-pressed',String(id===selected));
  b.lastChild.textContent=assignment.room&&assignment.start!==null?ROOMS[assignment.room].name+' '+slotLabel(assignment.start):'待安排';
 }
 const b=costs(plan);
 const pairs=[['节目基础费用',b.fees],['场地费用',b.venues],['素材费用',b.media],['模拟直播操作',b.broadcast],['总费用 / '+BUDGET,b.total],['剩余',b.credit]];
 $('costs').replaceChildren(...pairs.flatMap(([k,v])=>[make('dt',k),make('dd',String(v)+' 点',{'data-over':String(k==='剩余'&&v<0)})]));
 draw();
}
function clearReport(){
 clearInterval(anim);pointer=null;
 $('summary').textContent='安排已更改；请重新走台，再模拟公开运行。';
 $('issues').replaceChildren();$('events').replaceChildren();
}
function place(room,start){
 if(!ROOMS[room]||!Number.isInteger(start)||start<0||start>=SLOT_COUNT)return;
 plan[selected].room=room;plan[selected].start=start;clearReport();render();
 say('已安排 '+SHOWS[selected].name+'：'+ROOMS[room].name+' '+slotLabel(start)+'。');
}
const join=(ids)=>ids.map(id=>SHOWS[id].name).join(' / ');
function explain(p){
 const n=join(p.ids),span=p.from!==undefined?slotLabel(p.from)+'–'+slotLabel(p.to):'';
 const message=({
  unscheduled:'未选择场地与起始时格。',boundary:'准备、演出或撤场超出活动场段：'+span+'。',
  capacity:'预计 '+p.expected+' 人，但场地只有 '+p.capacity+' 座。',
  projection:'该场地没有节目要求的投影设备。',test:'未锁定开始前的试映准备时格。',
  media:'这份模拟素材不适用于该节目。','room-scope':'当前素材范围不包含公开现场。','stream-scope':'当前素材范围不包含直播。',
  overlap:'同场地占用重叠 '+span+'（含准备及撤场）。',crew:'唯一共享技术员冲突 '+span+'。',
  budget:'超出固定虚构预算 '+p.over+' 点。',prerequisite:'此版本尚未通过排练走台，公开模拟保持冻结。',
 })[p.code];
 return (n?n+'：':'')+(message??'本工单有未分类失败。');
}
function showReport(phase){
 clearInterval(anim);pointer=null;
 let report=validate(plan,phase);
 if(phase==='rehearsal')lastRehearsal={key:signature(plan),pass:report.pass};
 const same=lastRehearsal?.key===signature(plan)&&lastRehearsal.pass;
 if(phase==='run'&&!same)report={...report,pass:false,problems:[{code:'prerequisite',ids:[]},...report.problems]};
 const title=phase==='rehearsal'?'排练走台':'公开运行模拟';
 const text=report.pass
  ?title+'通过。'+(phase==='rehearsal'?'人员、场地与试映安排通过；公开运行还要核对用途和预算。':'用途和预算也通过。这只是虚构方案，没有任何外部操作。')
  :title+'未通过，共 '+report.problems.length+' 项。受影响场次以「暂缓」展示。';
 $('summary').textContent=text;
 $('issues').replaceChildren(...report.problems.map(i=>make('li',explain(i))));
 const events=simulationEvents(report);
 const rows=events.map(e=>{
  const held=e.held||phase==='run'&&!same;
  return make('li',slotLabel(e.at)+' · '+SHOWS[e.id].name+' · '+eventLabel[e.type]+(held?' · 暂缓':' · '+(phase==='rehearsal'?'可走台':'模拟可执行')),
   {'data-held':String(held),'data-slot':e.at});
 });
 $('events').replaceChildren(...rows);
 if(!reduced.matches&&rows.length){
  const active=[...new Set(events.map(e=>e.at))];let tick=0;
  const go=()=>{
   if(tick>=active.length){clearInterval(anim);pointer=null;for(const r of rows)r.dataset.current='false';draw();return;}
   pointer=active[tick++];
   for(const r of rows)r.dataset.current=String(Number(r.dataset.slot)===pointer);draw();
  };
  go();anim=setInterval(go,280);
 }
 say(text);
}
function set(name,value){plan[selected][name]=value;clearReport();render();}
$('room').addEventListener('change',()=>set('room',$('room').value));
$('time').addEventListener('change',()=>set('start',$('time').value===''?null:Number($('time').value)));
$('media').addEventListener('change',()=>set('media',$('media').value));
$('stream').addEventListener('change',()=>set('stream',$('stream').checked));
$('test').addEventListener('change',()=>set('check',$('test').checked));
$('check').addEventListener('click',()=>showReport('rehearsal'));$('run').addEventListener('click',()=>showReport('run'));
$('example').addEventListener('click',()=>{plan=stressPlan();selected='screen';lastRehearsal=null;clearReport();render();say('已载入冲突示例。先走台检查，再查看公开运行会冻结什么。');});
$('reset').addEventListener('click',()=>{plan=blankPlan();selected='trio';lastRehearsal=null;clearReport();render();say('排程工作台已清空。节目基础费用仍是固定的。');});
reduced.addEventListener?.('change',()=>{if(reduced.matches){clearInterval(anim);pointer=null;for(const r of $('events').children)r.dataset.current='false';}draw();});
window.addEventListener('pagehide',()=>{clearInterval(anim);scene?.dispose();});
window.addEventListener('pageshow',e=>{if(e.persisted){mount();render();}});
build();mount();render();
