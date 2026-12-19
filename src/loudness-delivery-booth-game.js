import {getStudy,emptyDraft,update,measure,auditionPlan,grade,envelope} from './loudness-delivery-booth-model.js';
import {mountLoudnessBooth,dbLabel,decisionLabel,windowLabel} from './loudness-delivery-booth-scene.js';
import {createBoothAudio} from './loudness-delivery-booth-audio.js';

const q=k=>document.getElementById('ldb-'+k);
const html=(type,text)=>{const e=document.createElement(type);if(text!=null)e.textContent=text;return e;};
const text=(k,t)=>{if(q(k).textContent!==t)q(k).textContent=t;};
const ids=['guide','transfer'],newTurn=id=>({draft:emptyDraft(id),passed:false}),turns=new Map(ids.map(id=>[id,newTurn(id)]));
const forced=matchMedia('(forced-colors: active)'),audio=createBoothAudio(),readings=new Map(),envelopes=new Map();
const field={gain:'gainDb',decision:'decision'},blank={lufs:null,samplePeakDbfs:null};
const format=(value,unit)=>Number.isFinite(value)?(value>0?'+':'')+value.toFixed(2)+' '+unit:'— '+unit;
let id='guide',meta,track='a',tool='gain',pending=null,windowId='all',stage,away=false,markRows;
let active=false,owner,listening=null,epoch=0;
const turn=()=>turns.get(id),draft=()=>turn().draft;
const which=()=>meta.tracks.findIndex(t=>t.id===track);
const current=()=>draft().tracks[which()];
const dataKey=(gain)=>id+':'+track+':'+gain;
function cache(map,fn,gain){
 const key=dataKey(gain);
 if(!map.has(key))map.set(key,fn(id,which(),gain));
 return map.get(key);
}
const meter=gain=>gain==null?null:cache(readings,measure,gain);
const energy=gain=>gain==null?[]:cache(envelopes,envelope,gain);
const choices=()=>tool==='gain'?meta.gainSteps:meta.designations;
const display=v=>tool==='gain'?dbLabel(v):decisionLabel(v);

function options(k,values,selected){
 const select=q(k),signature=JSON.stringify(values);
 if(select.dataset.options!==signature){
  select.dataset.options=signature;
  select.replaceChildren(...values.map(([value,label])=>{const o=html('option',label);o.value=String(value??'');return o;}));
 }
 const v=String(selected??'');if(select.value!==v)select.value=v;
}
function writeMeter(k,value){
 const root=q(k+'-meter'),signature=JSON.stringify(value);
 if(root.dataset.measure===signature)return;
 root.dataset.measure=signature;
 for(const [attr,v] of [['lufs',value?.lufs],['samplePeak',value?.samplePeakDbfs],['gated',value?.gatedBlocks]]){
  if(Number.isFinite(v))root.dataset[attr]=String(v);else delete root.dataset[attr];
 }
 if(value)root.dataset.safeToPlay=String(value.safeToPlay===true);else delete root.dataset.safeToPlay;
 root.parentElement.dataset.unsafe=String(value?.safeToPlay===false);
 const dl=html('dl');dl.append(html('dt','积分响度'),html('dd',format(value?.lufs,'LUFS')),
   html('dt','样本峰值'),html('dd',format(value?.samplePeakDbfs,'dBFS')));
 const p=html('p',value?(value.safeToPlay===false?'超出本关试听安全余量；只保留数值。':
   '门限纳入 '+value.gatedBlocks+' / '+value.availableBlocks+' 分析块。'):'选中不同增益可比较；未写值不计入回执。');
 root.replaceChildren(dl,p);
}
function drawRows(){
 if(markRows===draft())return;markRows=draft();
 q('rows').replaceChildren(...meta.tracks.map(({id:cid,label},i)=>{
  const s=draft().tracks[i],li=html('li',label+' · '+dbLabel(s.gainDb)+' · '+decisionLabel(s.decision));
  li.dataset.track=cid;if(s.gainDb!=null)li.dataset.gain=String(s.gainDb);if(s.decision!=null)li.dataset.decision=s.decision;
  return li;
 }));
}
const timeRange=()=>windowId==='all'?{offset:0,duration:meta.seconds}:{offset:+windowId,duration:2};
function windowEnergy(source,saved){
 const {offset,duration}=timeRange(),a=offset*1000,b=(offset+duration)*1000;
 const rows=[['原轨',source],['已写轨',saved]].map(([k,records])=>{
  const inWindow=records.filter(r=>r.fromMs<b&&r.toMs>a),pick=n=>{
   const v=inWindow.map(r=>r[n]).filter(Number.isFinite);return v.length?Math.max(...v):null;};
  return k+(inWindow.length?' · '+inWindow.length+' 个能量块；左块最大 RMS '+format(pick('rmsLeftDbfs'),'dBFS')+'，右 '+format(pick('rmsRightDbfs'),'dBFS')+'，块内样本峰 '+format(pick('peakDbfs'),'dBFS'):' 尚未写入增益。');
 });
 const k=q('energy'),key=rows.join('\n');if(k.dataset.energy!==key){k.dataset.energy=key;k.replaceChildren(...rows.map(v=>html('li',v)));}
}
function redraw(){
 const gain=current().gainDb,source=meter(0),saved=meter(gain),preview=tool==='gain'?meter(pending):null;
 for(const cid of ids)q(cid).setAttribute('aria-pressed',String(id===cid));
 q('transfer').disabled=id!=='transfer'&&!turns.get('guide').passed;
 options('track',meta.tracks.map(t=>[t.id,t.label]),track);
 q('tool').value=tool;q('window').value=windowId;
 const lab=q('value-label').firstElementChild,caption=tool==='gain'?'增益选择':'交付决定';if(lab.textContent!==caption)lab.textContent=caption;
 options('value',[[null,'未选／清空'],...choices().map(v=>[v,display(v)])],pending);
 q('play-source').disabled=source.safeToPlay!==true;
 q('play-draft').disabled=saved?.safeToPlay!==true;
 q('play-preview').disabled=preview?.safeToPlay!==true;
 text('selection',meta.tracks[which()].label+' · '+caption+' '+display(pending)+' · '+
  (pending===current()[field[tool]]?'与已写一致':'已预选，未经写入')+' · 时窗 '+windowLabel(windowId));
 writeMeter('source',source);writeMeter('draft',saved);writeMeter('preview',preview);drawRows();
 const src=energy(0),out=energy(gain);windowEnergy(src,out);
 if(!away&&!q('canvas').hidden)stage?.render({meta,index:which(),tool,pending,window:windowId,gain,sourceEnergy:src,draftEnergy:out,metrics:saved??blank});
}
function clear(){
 delete q('result').dataset.pass;text('result','');q('feedback').replaceChildren();
}
function setup(target){
 id=target;meta=getStudy(id);track=meta.tracks[0].id;tool='gain';windowId='all';pending=current().gainDb;markRows=null;
 clear();text('title',meta.title);
 text('brief','8 秒全段工单：积分响度 '+format(meta.targetLufs,'LUFS')+' ±'+meta.toleranceLu+' LU；样本峰值不得超过 '+format(meta.maxSamplePeakDbfs,'dBFS')+'。');
 redraw();
}
function stop(msg='',restore=false){
 epoch++;audio.stop();active=false;listening=null;
 if(restore&&document.activeElement===q('stop')&&owner?.isConnected)owner.focus({preventScroll:true});
 owner=null;q('stop').disabled=true;if(msg)text('audio',msg);
}
function change(k,v){
 if(k==='track'&&meta.tracks.some(t=>t.id===v)){
  if(track!==v){stop('已换节目，不自动播放。',true);track=v;pending=current()[field[tool]];}
 }else if(k==='tool'&&Object.hasOwn(field,v)){
  if(tool!==v&&listening==='preview')stop('已换操作，停止旧的增益预选试听。',true);
  tool=v;pending=current()[field[tool]];
 }else if(k==='value'&&(v==null||choices().includes(v))){
  if(pending!==v&&listening==='preview')stop('已改增益预选，旧试听停止；不会自动试听。',true);
  pending=v;
 }
 else if(k==='window'&&['all','0','2','4','6'].includes(v)){
  if(windowId!==v&&active)stop('已换试听时窗，不自动播放。',true);windowId=v;
 }else return;
 redraw();
}
for(const k of ['track','tool','window'])q(k).addEventListener('change',e=>change(k,e.currentTarget.value));
q('value').addEventListener('change',e=>change('value',e.currentTarget.value===''?null:tool==='gain'?Number(e.currentTarget.value):e.currentTarget.value));
q('commit').addEventListener('click',()=>{
 const now=draft(),next=update(id,now,{kind:tool,index:which(),value:pending});
 if(next!==now){
  turn().draft=next;turn().passed=false;clear();
  if(tool==='gain'&&listening&&listening!=='source')stop('已写增益改变，旧试听停止。',true);
 }
 pending=current()[field[tool]];redraw();
});
for(const cid of ids)q(cid).addEventListener('click',()=>{if(cid!==id&&!q(cid).disabled){stop('已换工单，不自动播放。');setup(cid);}});
q('reset').addEventListener('click',()=>{stop('已清空本场草稿。');turns.set(id,newTurn(id));setup(id);});
q('check').addEventListener('click',()=>{
 const g=grade(id,draft());turn().passed=g.pass;q('result').dataset.pass=String(g.pass);
 text('result',g.pass?'两份交付决定与全段数字测量均符合本工单。不认证真峰、听感、平台或广播交付。':
  '请分别核对积分响度、样本峰值余量与交付决定。试听片段不会改变全段指标。');
 q('feedback').replaceChildren(...g.tracks.map((row,i)=>{
  const li=html('li',meta.tracks[i].label+' · 响度窗口：'+(row.target?'符合':'未达')+' · 样本峰值余量：'+
   (row.headroom?'符合':'未达')+' · 交付决定：'+(row.decision?'符合':'需核对'));
  li.dataset.track=meta.tracks[i].id;li.dataset.target=String(row.target);li.dataset.headroom=String(row.headroom);li.dataset.decisionPass=String(row.decision);
  return li;
 }));redraw();
});
q('stop').addEventListener('click',()=>stop('监听已停止。',true));
q('muted').addEventListener('change',()=>{if(active)stop('静音设置改变，监听停止。',true);});
async function play(button,flavor){
 stop();
 if(q('muted').checked){text('audio','已静音；数值仍可比较。');return;}
 const gain=flavor==='source'?0:flavor==='preview'?(tool==='gain'?pending:null):current().gainDb;
 if(gain==null||meter(gain)?.safeToPlay!==true){text('audio','这个设置没有可安全监听的音频；仍可核对数值。');return;}
 const order=epoch,plan=auditionPlan(id,which(),gain),label=flavor==='source'?'原轨':flavor==='draft'?'已写增益':'未写预选';
 active=true;listening=flavor;owner=button;q('stop').disabled=false;text('audio','正在启动固定衰减监听。');
 try{
  const ok=await audio.play(plan,{...timeRange(),finished:done=>{
   if(order===epoch)stop(done?'所选时窗试听结束。监听电平不参与交付判分。':'试听中断。',true);
  }});
  if(order===epoch){if(ok)text('audio','正在监听 '+label+' · '+windowLabel(windowId)+'。原始样本测量不受监听衰减影响。');
   else stop('这个设置没有可安全监听的音频。',true);}
 }catch{if(order===epoch)stop('此设备暂不能监听；数值仍可核对。',true);}
}
for(const f of ['source','draft','preview'])q('play-'+f).addEventListener('click',e=>void play(e.currentTarget,f));
stage=mountLoudnessBooth(q('canvas'),{onPick:c=>change(c.kind,c.value),onPreview:s=>text('preview',s?'预选：'+s+'。':'')});
function present(){
 const fallback=forced.matches||!stage.available;q('canvas').hidden=fallback;q('fallback').hidden=!fallback;
 if(away||fallback)stage.suspend();else stage.resume();
}
function leave(){if(away)return;away=true;stage.suspend();stop('已离开交付舱，试听停止。');}
function arrive(){away=false;present();if(!document.hidden)redraw();}
addEventListener('pagehide',leave);addEventListener('pageshow',arrive);
document.addEventListener('visibilitychange',()=>document.hidden?leave():arrive());
forced.addEventListener?.('change',()=>{present();redraw();});
addEventListener('keydown',e=>{if(e.key==='Escape'&&active){e.preventDefault();stop('监听已停止。',true);}});
try{if(JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true)q('muted').checked=true;}catch{}
present();setup('guide');
