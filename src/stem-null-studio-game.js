import {CASES,ROLES,GAINS,RATE,FPS,TICK,LIMIT,emptyPlan,setup,renderPlan,diffSigned,inspectSignals,cancellationDemo} from './stem-null-studio-model.js';
import {compareTrack,connectAudio,fileDownload,verifyExport} from './stem-null-studio-audio.js';
import {mountStemScene} from './stem-null-studio-scene.js';

const $=id=>document.getElementById(id), verdict=$('sn-verdict'), now=$('sn-now'), audit=$('sn-audit');
const state=Object.fromEntries(Object.values(CASES).map(c=>[c.id,{plan:emptyPlan(c),receipt:null}]));
const ctl=new Map();
let c=CASES.guide,selected='',focus=0,scene=null,ctx=null,started=null,raf=null,playing=0,revision=0,unlocked=false,unloaded=false;
let demo=null;
const current=()=>state[c.id];
const line=(node,text)=>{node.textContent=text;};
function draw(frame=focus){scene?.render({fixture:c,plan:current().plan,selected,frame});}
function status(mode,text){verdict.dataset.state=mode;line(verdict,text);}
function revealResult(result){
 const list=$('sn-file-list');
 list.replaceChildren();
 if(!result?.report)return;
 for(const [role,part] of Object.entries(result.files)){
  const row=document.createElement('div'),button=document.createElement('button'),hash=document.createElement('code');
  row.className='sn-file-row';button.type='button';button.dataset.download=role;
  button.textContent='保存 '+(ROLES[role]?.name||'总轨')+' WAV';
  button.addEventListener('click',()=>{
   if(current().receipt!==result)return;
   fileDownload(part.payload,part.name);
  });
  hash.textContent=part.byteLength+' 字节 / SHA-256 '+part.sha256;
  row.append(button,hash);list.append(row);
 }
 const button=document.createElement('button');button.type='button';button.dataset.download='receipt';
 button.textContent='保存身份回执 JSON';
 button.addEventListener('click',()=>{
  if(current().receipt===result)fileDownload(JSON.stringify(result.report,null,2)+'\n','overtone-'+c.id+'-receipt.json','application/json');
 });
 list.append(button);
}
function dismiss(){
 revision++;
 current().receipt=null;revealResult(null);
 audit.replaceChildren();status('ready','接线尚未验收。');
}
function patch(role,partial){
 if(!c.roles.includes(role))return;
 Object.assign(current().plan[role],partial);dismiss();draw();
 if(ctl.get(role)?.read)line(ctl.get(role).read,'');
 if(started||now.dataset.state==='loading')stop('已停止旧设置的试听。');
}
function choose(kind,id){
 if(kind==='source'){
  selected=id;line($('sn-route-status'),'已选 '+c.sources.find(s=>s.id===id)?.name+'。再点对应的轨道插座。');draw();return;
 }
 if(!selected){line($('sn-route-status'),'先选一个素材盒。');return;}
 const entry=ctl.get(id);
 if(!entry)return;
 patch(id,{source:selected});entry.source.value=selected;
 line($('sn-route-status'),c.sources.find(s=>s.id===selected).name+' → '+ROLES[id].name+'。');
}
const validOffset=input=>/^[+-]?\d+$/.test(input.value)&&Math.abs(Number(input.value))<=LIMIT?Number(input.value):NaN;
function renderControls(){
 const src=[['','未接线'],...c.sources.map(s=>[s.id,s.name])];
 ctl.clear();
 const item=(name,options,role,k)=>{
  const label=document.createElement('label'),select=document.createElement('select');label.append(name,select);
  select.id='sn-'+role+'-'+k;
  for(const [v,l] of options){const o=document.createElement('option');o.value=v;o.textContent=l;select.append(o);}
  select.value=String(current().plan[role][k]);select.addEventListener('change',()=>patch(role,{[k]:k==='sign'?Number(select.value):select.value}));
  return {label,select};
 };
 $('sn-routing').replaceChildren(...c.roles.map(role=>{
  const field=document.createElement('fieldset');field.className='sn-route';field.style.setProperty('--role',ROLES[role].hue);
  const title=document.createElement('legend');title.textContent=ROLES[role].name;field.append(title);
  const row=document.createElement('div');row.className='sn-selects';
  const source=item('接入素材',src,role,'source'),sgn=item('极性',[[1,'保持 +'],[-1,'翻转 −']],role,'sign'),gain=item('电平',[['half','×½'],['unit','×1'],['double','×2']],role,'gain');
  row.append(source.label,sgn.label,gain.label);field.append(row);
  const offset=document.createElement('div');offset.className='sn-offset';
  const label=document.createElement('label'),number=document.createElement('input');
  label.append('平移样本数（可负）',number);
  number.id='sn-'+role+'-offset';number.type='number';number.step='1';number.min=String(-LIMIT);number.max=String(LIMIT);
  number.value=String(current().plan[role].offset);number.setAttribute('inputmode','text');
  number.addEventListener('input',()=>{
   const n=validOffset(number);number.setAttribute('aria-invalid',String(!Number.isInteger(n)));patch(role,{offset:n});
  });
  offset.append(label,...[[-TICK,'−1 帧'],[-1,'−1 样本'],[1,'+1 样本'],[TICK,'+1 帧']].map(([by,label])=>{
   const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-label',ROLES[role].name+' '+label);
   b.dataset.nudge=String(by);
   b.addEventListener('click',()=>{
    const n=current().plan[role].offset;
    number.value=String(Math.max(-LIMIT,Math.min(LIMIT,(Number.isInteger(n)?n:0)+by)));
    number.setAttribute('aria-invalid','false');patch(role,{offset:Number(number.value)});
   });return b;
  }));
  field.append(offset);
  const btns=document.createElement('div');btns.className='sn-buttons';
  const read=document.createElement('p');read.className='sn-small';read.id='sn-'+role+'-reading';read.setAttribute('role','status');
  const mk=(text,op)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',op);return b;};
  btns.append(mk('量本轨与参考',()=>{
   const out=renderPlan(c,current().plan).stems[role],ref=setup(c).reference[role];
   const brief=({first,firstValue,peak})=>first===null?'无信号':first+' 样本 / '+(firstValue>0?'+':'')+firstValue+' 首值 / 峰值 '+peak;
   line(read,'本轨 '+brief(compareTrack(out))+'；参考 '+brief(compareTrack(ref))+'。');
  }),mk('单听本轨',()=>play('轨道 · '+ROLES[role].name,()=>renderPlan(c,current().plan).stems[role])),
  mk('单听参考轨',()=>play('参考轨 · '+ROLES[role].name,()=>setup(c).reference[role])));
  field.append(btns,read);ctl.set(role,{source:source.select,read});return field;
 }));
}
function stop(text='试听停止。'){
 playing++;
 if(raf!==null){cancelAnimationFrame(raf);raf=null;}
 const old=started;started=null;
 if(old){try{old.source.stop();old.source.disconnect();}catch{}}
 if(now){now.dataset.state='stopped';line(now,text);}
 draw();
}
function tick(token){
 if(token!==playing||!started||document.hidden)return;
 const time=Math.max(0,ctx.currentTime-started.at),frame=Math.min(c.frames-1,Math.floor((started.from/RATE+time)*FPS));
 if(started.frame!==frame){started.frame=frame;draw(frame);}
 raf=requestAnimationFrame(()=>tick(token));
}
async function play(label,get,fromMath=null){
 stop();
 const token=playing;
 const C=window.AudioContext||window.webkitAudioContext;
 now.dataset.state='loading';
 if(!C){stop('浏览器没有本地试听能力。仍可验收并导出。');return;}
 try{
  ctx??=new C();await ctx.resume();
  if(token!==playing||document.hidden)return;
  const pcm=get();
  if(token!==playing||document.hidden)return;
  const before=fromMath===null?focus:fromMath,from=Math.max(0,Math.min(c.length-1,Math.round(before*TICK)));
  started=connectAudio(ctx,pcm,from);
  started.source.onended=()=>{if(token===playing)stop('试听已结束。');};
  now.dataset.state='playing';line(now,'正在听 '+label+' · 从 F '+before+' 起');tick(token);
 }catch{if(token===playing)stop('暂时无法播放；验收不会改写文件。');}
}
function lead(name){
 if(name==='reference')return setup(c).master;
 const got=renderPlan(c,current().plan).master;
 return name==='difference'?diffSigned(got,setup(c).master).pcm:got;
}
function auditRows(result){
 const a=result.analysis,arr=[];
 if(!result.complete)arr.push('每条目标轨须接一个不同素材盒；样本位置、极性和电平有效后再封存。');
 for(const role of c.roles){
  const d=a.roles[role];
  arr.push(ROLES[role].name+'：'+(d.nonzero===0?'逐样本相等':'不相等 · '+d.nonzero+' 个采样有差，首差 '+d.first));
 }
 arr.push('总轨 − 参考：'+a.mixNull.nonzero+' 处非零；残差范围 '+a.mixNull.min+' → '+a.mixNull.max+'。');
 arr.push((result.report?'文件总轨':'候选总轨')+' − 带符号分轨和：'+a.stemSum.nonzero+' 处非零。');
 for(const g of a.guards){
  const leak=Object.entries(g.places).filter(([,at])=>at!==null).map(([role,at])=>(ROLES[role]?.name||'总轨')+' '+at);
  arr.push('静场 F '+g.from+'–'+g.to+'（不含右端）：'+(g.pass?'总轨和每条分轨均为零':'非零样本：'+leak.join(' / ')));
 }
 if(a.clips)arr.push('超出 PCM16 范围的总轨样本：'+a.clips+'，不会导出限幅文件。');
 audit.replaceChildren(...arr.map(t=>{const li=document.createElement('li');li.textContent=t;return li;}));
}
async function validate(){
 stop();dismiss();
 const token=revision,fixture=c,p=Object.fromEntries(c.roles.map(role=>[role,{...current().plan[role]}]));
 status('checking','正在复读候选文件和检查静场…');
 try{
  const result=await verifyExport(fixture,p);
  if(token!==revision||fixture!==c||unloaded)return;
  auditRows(result);
  if(!result.report){status('retry','尚不能封存为有效交付。请查看每条轨和静场的证据。');return;}
  current().receipt=result;revealResult(result);
  status('pass','通过：实际 WAV 的分轨、带符号总和、零残差和静场一致。');
  if(fixture.id==='guide'){unlocked=true;document.querySelector('[data-case=transfer]').disabled=false;}
 }catch{if(token===revision)status('retry','无法完成本地字节校验或散列；未封存任何文件。');}
}
function useDemo(){
 if(demo){demo=null;stop();renderDemo();return;}
 demo=cancellationDemo(c);
 const r=inspectSignals(c,demo.stems,demo.master);
 line($('sn-demo-result'),'反例：总轨对参考 '+r.mixNull.nonzero+' 处非零，第一静场分轨却有泄漏。静音不能只看总轨；这不是你的重建结果。');
 renderDemo();
}
function renderDemo(){
 $('sn-cancel-demo').setAttribute('aria-pressed',String(Boolean(demo)));
 for(const i of ['sn-demo-solo','sn-demo-master','sn-demo-result'])$(i).hidden=!demo;
}
function enter(id){
 if(id==='transfer'&&!unlocked)return;
 revision++;stop();focus=0;selected='';demo=null;c=CASES[id];renderDemo();
 for(const b of document.querySelectorAll('[data-case]'))b.setAttribute('aria-pressed',String(b.dataset.case===id));
 line($('sn-code'),c.code);line($('sn-stage-title'),c.title);
 line($('sn-guard-note'),'静场：'+c.gates.map(g=>'F '+g.from+'–'+g.to+'（右端不含）').join('、')+'。每条分轨也须静音，不能用互相抵消蒙混。');
 const sel=$('sn-focus');
 sel.replaceChildren(...[[0,'F 0 · 全段'],...c.shots.map(s=>[s.frame,'F '+s.frame+' · '+s.label]),...c.gates.map(g=>[g.from,'F '+g.from+' · 静场'])].map(([v,l])=>{
  const o=document.createElement('option');o.value=v;o.textContent=l;return o;
 }));
 renderControls();line($('sn-route-status'),'');audit.replaceChildren();status('ready','接线尚未验收。');
 revealResult(current().receipt);if(current().receipt)status('pass','此前已复读并封存当前设置的 WAV。');draw();
}
scene=mountStemScene($('sn-scene'),choose);if(!scene)$('sn-fallback').hidden=false;
document.querySelectorAll('[data-case]').forEach(b=>b.addEventListener('click',()=>enter(b.dataset.case)));
$('sn-focus').addEventListener('change',()=>{focus=Number($('sn-focus').value);stop();});
for(const [i,label] of [['reference','参考'],['candidate','重建'],['difference','带符号差轨']])$('sn-'+i).addEventListener('click',()=>play(label,()=>lead(i)));
$('sn-stop').addEventListener('click',()=>stop());
$('sn-check').addEventListener('click',validate);
$('sn-cancel-demo').addEventListener('click',useDemo);
$('sn-demo-solo').addEventListener('click',()=>{if(demo)play('抵消反例 · 泄漏单轨',()=>demo.stems[c.roles[0]],c.gates[0].from);});
$('sn-demo-master').addEventListener('click',()=>{if(demo)play('抵消反例 · 总轨',()=>demo.master,c.gates[0].from);});
function leave(){unloaded=true;revision++;stop();if(ctx&&ctx.state!=='closed')void ctx.suspend().catch(()=>{});}
window.addEventListener('pagehide',leave);
window.addEventListener('pageshow',()=>{unloaded=false;});
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else unloaded=false;});
enter('guide');
line(now,'试听不会自动开始。');
