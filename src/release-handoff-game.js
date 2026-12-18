import{CASES,LANES,ROLES,SLOTS,freshPlan,timeLabel,taskName,issueNames,auditHandoff,exportPractice}from'./release-handoff-model.js';
import{mountReleaseBoard}from'./release-handoff-scene.js';
const get=k=>document.getElementById('rh-'+k),mk=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
const opt=(v,t)=>{const e=mk('option',t);e.value=String(v);return e;};
const clone=x=>JSON.parse(JSON.stringify(x)),byMode={guide:{plan:freshPlan(CASES.guide),stack:[],i:0},transfer:{plan:freshPlan(CASES.transfer),stack:[],i:0}};
let mode='guide',unlocked=false,review=null;
const c=()=>CASES[mode],s=()=>byMode[mode],p=()=>s().plan,current=()=>c().tasks[s().i];
const editor=mountReleaseBoard(get('canvas'),a=>{
 if(a.k==='task'){s().i=a.i;draw();}
 else edit(next=>{next.tasks[current().id].at=a.i;});
});
if(!editor.available){get('canvas').hidden=true;get('fallback').hidden=false;}
const slots=()=>[opt('','未排'),...Array.from({length:SLOTS},(_,i)=>opt(i,timeLabel(i)+'（'+(i+1)+'号）'))];
const parseSlot=x=>x===''?null:Number(x);
for(const k of ['slot','alt-slot'])get(k).append(...slots());
function resetReview(text='计划已修改，需重新验收后才能导出。'){
 review=null;get('result').dataset.state='';get('result').textContent=text;get('results').replaceChildren();get('export').disabled=true;
}
function edit(update){
 const previous=clone(p());update(p());if(JSON.stringify(previous)===JSON.stringify(p()))return;
 s().stack.push(previous);if(s().stack.length>64)s().stack.shift();resetReview();draw();
}
function readLanes(select,choices,selected){
 select.replaceChildren(...Object.entries(choices).map(([k,v])=>opt(k,LANES[k]+' · '+v.cost+' 点')));select.value=selected;
}
function timing(){
 const a=get('timetable');a.replaceChildren();
 for(let i=0;i<SLOTS;i++){
  const cell=mk('article'),x=mk('h3',String(i+1)+' · '+timeLabel(i)),r=c().tasks.filter(t=>p().tasks[t.id].at===i);
  cell.append(x,mk('p',r.length?r.map(t=>t.name+'（'+LANES[p().tasks[t.id].lane]+'）').join('；'):'未分配'));
  a.append(cell);
 }
}
function draw(){
 const f=c(),t=current(),entry=p().tasks[t.id],impact=f.tasks.find(t=>t.id===f.outage.target);
 get('task').value=t.id;get('slot').value=entry.at??'';
 get('needs').textContent=(t.need.length?'前置：'+t.need.map(k=>taskName(f,k)).join('、')+'。':'没有其他任务前置。')+
  (t.start?'最早 '+timeLabel(t.start)+'。':'')+'占一格半日班组。';
 readLanes(get('lane'),t.ports,entry.lane);
 get('alt-slot').value=p().backup.at??'';readLanes(get('alt-lane'),impact.ports,p().backup.lane);
 get('undo').disabled=s().stack.length===0;get('transfer').disabled=!unlocked;
 for(const key of ['master','stems'])get(key).value=p().sources[key];
 for(const x of c().contributors)get('credit-'+x.id).value=p().credits[x.id];
 editor.render({id:f.tasks.map(t=>t.id),current:s().i,placement:p().tasks,cutoff:f.deadline});timing();
}
function setup(){
 const f=c();get('code').textContent=f.code;get('case-title').textContent=f.name;
 get('brief').textContent='预算 '+f.budget+' 模拟点。封存截止：'+(f.deadline===8?'第 4 天收工':'第 4 天下午班开始前')+'。选择工作窗与有授权的人员；这里没有真实支出。';
 get('outage').textContent=timeLabel(f.outage.start)+'主棚停用一班；备用按钮只改「'+taskName(f,f.outage.target)+'」的工作组与时点，其余任务不变。';
 get('material').textContent='已冻结的虚构工程版 '+f.version+'；母带与分组轨都须引用该版。旧版和草稿仍列出供核对。';
 for(const k of Object.keys(CASES))get(k).setAttribute('aria-pressed',String(k===mode));
 get('task').replaceChildren(...f.tasks.map((t,i)=>opt(t.id,(i+1)+' · '+t.name)));
 for(const k of ['master','stems'])get(k).replaceChildren(opt('','请选择'),...f.versions.map(x=>opt(x,x)));
 const box=get('contributors');box.replaceChildren();
 for(const x of f.contributors){
  const l=mk('label','批准记录：'+x.name+' · '+ROLES[x.role]),z=mk('select');z.id='rh-credit-'+x.id;z.append(opt('','未填角色'),...Object.entries(ROLES).map(([k,r])=>opt(k,r)));
  z.addEventListener('change',()=>edit(next=>{next.credits[x.id]=z.value;}));l.append(z);box.append(l);
 }
 resetReview(mode==='guide'?'可先完成基准排程，再针对公布的故障另选一条备用。':'新委托新增曲目信息校读；核对新的故障班与预算。');draw();
}
get('task').addEventListener('change',e=>{s().i=c().tasks.findIndex(t=>t.id===e.target.value);draw();});
get('slot').addEventListener('change',e=>edit(next=>{next.tasks[current().id].at=parseSlot(e.target.value);}));
get('lane').addEventListener('change',e=>edit(next=>{next.tasks[current().id].lane=e.target.value;}));
get('alt-slot').addEventListener('change',e=>edit(next=>{next.backup.at=parseSlot(e.target.value);}));
get('alt-lane').addEventListener('change',e=>edit(next=>{next.backup.lane=e.target.value;}));
for(const k of ['master','stems'])get(k).addEventListener('change',e=>edit(next=>{next.sources[k]=e.target.value;}));
for(const k of Object.keys(CASES))get(k).addEventListener('click',()=>{if(mode!==k&&(k!=='transfer'||unlocked)){mode=k;setup();}});
get('undo').addEventListener('click',()=>{if(s().stack.length){s().plan=s().stack.pop();resetReview('已撤销一步，重新验收后可导出。');draw();}});
get('reset').addEventListener('click',()=>edit(next=>Object.assign(next,freshPlan(c()))));
function report(r,key,box){
 const a=mk('article'),h=mk('h3',key==='base'?'基准排程':'故障备用排程'),u=mk('ul');a.dataset.report=key;a.dataset.pass=String(r.pass);
 const ready=r.ready===null?'未排封存':r.ready===8?'第 4 天收工':'在'+timeLabel(r.ready)+'开始前完工';
 a.append(h,mk('p','成本 '+r.spend+' / '+c().budget+' 模拟点 · '+ready+
  (r.margin===null?'':' · 剩余 '+r.margin+' 个半日窗')));
 if(!r.problems.length)u.append(mk('li','所有任务依赖、工作窗、截止与费用条件一致。'));
 for(const j of r.problems){
  const li=mk('li',issueNames[j.code]+(j.ids.length?'：'+j.ids.map(id=>taskName(c(),id)).join(' / '):''));li.dataset.code=j.code;u.append(li);
 }
 a.append(u);box.append(a);
}
get('check').addEventListener('click',()=>{
 const x=auditHandoff(c(),p()),out=get('results');review=x;out.replaceChildren();report(x.base,'base',out);report(x.stress,'stress',out);
 const receipt=get('result');receipt.dataset.state=x.pass?'pass':'retry';receipt.textContent='署名 '+x.credit.filter(Boolean).length+'/'+x.credit.length+' 项一致；母带版本'+(x.source.master?'一致':'需复核')+'；分组轨版本'+(x.source.stems?'一致':'需复核')+'。'+
  (x.pass?'基准与故障备用均通过本模拟校验，清单只供本机练习。':'请核对下方排程问题；未通过时不提供交付清单。');
 get('export').disabled=!x.pass;
 if(x.pass&&mode==='guide'){unlocked=true;get('transfer').disabled=false;}
});
get('export').addEventListener('click',()=>{
 if(!review?.pass)return;
 const manifest=exportPractice(c(),p());if(!manifest)return;
 const blob=new Blob([JSON.stringify(manifest,null,2)+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),a=mk('a');
 a.href=url;a.download='overtone-'+mode+'-practice-handoff.json';a.hidden=true;document.body.append(a);a.click();a.remove();
 window.setTimeout(()=>URL.revokeObjectURL(url),1000);
});
setup();
