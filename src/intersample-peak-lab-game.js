import {getStudy,emptyDraft,update,measure,waveform,grade} from './intersample-peak-lab-model.js';
import {gainLabel,verdictLabel,pointLabel,mountPeakLab} from './intersample-peak-lab-scene.js';

const q=k=>document.getElementById('ipl-'+k),e=(tag,s)=>{const n=document.createElement(tag);if(s!=null)n.textContent=s;return n;};
const text=(k,s)=>{if(q(k).textContent!==s)q(k).textContent=s;};
const ids=['guide','transfer'],turns=new Map(ids.map(id=>[id,{draft:emptyDraft(id),passed:false}]));
const forced=matchMedia('(forced-colors: active)'),storeWaves=new Map(),storeMetrics=new Map();
const field={interval:'witness',gain:'gainDb',decision:'verdict'};
const action={interval:'witness',gain:'gain',decision:'verdict'};
const labels={interval:'峰间证据',gain:'交付增益',decision:'原始信号是否过上限'};
const side=v=>v==='left'?'左声道':'右声道';
const format=(v,u)=>Number.isFinite(v)?v.toFixed(2)+' '+u:'— '+u;
let id='guide',meta,take='a',channel='left',tool='interval',overlay=false,region=null,pending=null,stage,away=false,draftRows;
const turn=()=>turns.get(id),draft=()=>turn().draft,index=()=>meta.takes.findIndex(v=>v.id===take),saved=()=>draft().takes[index()];
const rawWave=()=>{
 const key=[id,take,channel].join(':');
 if(!storeWaves.has(key))storeWaves.set(key,waveform(id,index(),channel,0));
 return storeWaves.get(key);
};
const metric=gain=>{
 if(gain==null)return null;
 const key=[id,take,gain].join(':');
 if(!storeMetrics.has(key))storeMetrics.set(key,measure(id,index(),gain));
 return storeMetrics.get(key);
};
const choices=()=>tool==='gain'?meta.gainSteps:tool==='decision'?meta.verdicts:
 ['none',...Array.from({length:(meta.endFrame-meta.startFrame)*4+1},(_,i)=>'q'+(meta.startFrame*4+i))];
const display=v=>tool==='gain'?gainLabel(v):tool==='decision'?verdictLabel(v):v==='none'?'没有峰间越线':v==null?'未写':side(channel)+' · '+pointLabel(Number(v.slice(1)));
function pendingSaved(){
 const v=saved()[field[tool]];
 return tool!=='interval'?v:v&&v!=='none'?v.channel===channel?'q'+v.quarterIndex:null:v;
}
function payload(){
 return tool==='interval'&&pending!=null&&pending!=='none'?{channel,quarterIndex:Number(pending.slice(1))}:pending;
}
function opt(k,rows,sel){
 const n=q(k),sig=JSON.stringify(rows);
 if(n.dataset.domain!==sig){
  n.dataset.domain=sig;n.replaceChildren(...rows.map(([v,t])=>{const o=e('option',t);o.value=String(v??'');return o;}));
 }
 const s=String(sel??'');if(n.value!==s)n.value=s;
}
function meter(k,name,m){
 const n=q(k+'-meter'),show=overlay&&m!=null;
 const key=JSON.stringify([m?.samplePeakDbfs,show?m.truePeakDbtp:null,m?.sampleMarginDb,show?m.truePeakMarginDb:null]);
 if(n.dataset.render===key)return;n.dataset.render=key;
 if(m)n.dataset.samplePeak=String(m.samplePeakDbfs);else delete n.dataset.samplePeak;
 if(show)n.dataset.truePeak=String(m.truePeakDbtp);else delete n.dataset.truePeak;
 const dl=e('dl');
 dl.append(e('dt','样本峰值'),e('dd',format(m?.samplePeakDbfs,'dBFS')),
  e('dt','估计峰值（4×）'),e('dd',show?format(m.truePeakDbtp,'dBTP'):(m?'重建未显示':'— dBTP')));
 n.replaceChildren(e('strong',name),dl);
}
function showRaw(w){
 const list=q('samples'),cur=JSON.stringify([id,take,channel,region]);
 if(list.dataset.render!==cur){
  list.dataset.render=cur;
  list.replaceChildren(...w.samples.filter(n=>region==null||n.frame>=region&&n.frame<=region+1).map(n=>{
   const el=e('li','原样点 '+n.frame+' · 幅值 '+n.value.toFixed(5));el.dataset.frame=String(n.frame);return el;
  }));
 }
 const estimates=q('reconstruction'),key=overlay?cur:'';
 if(estimates.dataset.render!==key){
  estimates.dataset.render=key;
  estimates.replaceChildren(...(overlay?w.reconstructed.filter(n=>region==null||n.frame>=region&&n.frame<=region+1).map(n=>{
   const li=e('li',pointLabel(n.quarterIndex)+' · 估计幅值 '+n.value.toFixed(5));li.dataset.quarter=String(n.quarterIndex);li.dataset.between=String(n.isBetween);return li;
  }):[]));
 }
}
function writeRows(){
 if(draftRows===draft())return;draftRows=draft();
 q('rows').replaceChildren(...meta.takes.map((t,i)=>{
  const d=draft().takes[i],w=d.witness,caption=w==='none'?'无峰间越线':w?side(w.channel)+' '+pointLabel(w.quarterIndex):'未写';
  const li=e('li',t.label+' · '+caption+' · '+gainLabel(d.gainDb)+' · '+verdictLabel(d.verdict));
  li.dataset.take=t.id;
  if(d.gainDb!=null)li.dataset.gain=String(d.gainDb);
  if(d.verdict!=null)li.dataset.verdict=d.verdict;
  if(w!=null)li.dataset.witness=w==='none'?w:w.channel+':q'+w.quarterIndex;
  return li;
 }));
}
function redraw(){
 const w=rawWave(),regions=Array.from({length:meta.endFrame-meta.startFrame},(_,i)=>meta.startFrame+i);
 for(const t of ids)q(t).setAttribute('aria-pressed',String(t===id));
 q('transfer').disabled=id!=='transfer'&&!turns.get('guide').passed;
 opt('take',meta.takes.map(t=>[t.id,t.label]),take);
 opt('region',[[null,'整个窗口'],...regions.map((v,i)=>[v,'段 '+(i+1)+'：'+v+'–'+(v+1)])],region);
 q('channel').value=channel;q('tool').value=tool;
 const label=q('value-label').firstElementChild;if(label.textContent!==labels[tool])label.textContent=labels[tool];
 opt('value',[[null,'未选／清空'],...choices().map(v=>[v,display(v)])],pending);
 q('overlay').setAttribute('aria-pressed',String(overlay));text('overlay',overlay?'隐藏重建':'显示重建');
 text('selection',meta.takes[index()].label+' · '+side(channel)+' · '+labels[tool]+' '+display(pending)+' · '+
  (JSON.stringify(payload())===JSON.stringify(saved()[field[tool]])?'与草稿一致':'尚未写入')+(overlay?' · 重建已显示':' · 仅显示样本'));
 meter('source','原始信号（0 dB）',metric(0));meter('draft','已经写入的交付增益',metric(saved().gainDb));showRaw(w);writeRows();
 if(!away&&!q('canvas').hidden)stage?.render({meta,wave:w,tool,pending,region,channel,take,overlay});
}
function clear(){
 delete q('result').dataset.pass;delete q('result').dataset.scope;text('result','');q('feedback').replaceChildren();
}
function setup(study){
 id=study;meta=getStudy(id);take=meta.takes[0].id;tool='interval';channel='left';overlay=false;region=null;pending=pendingSaved();draftRows=null;
 clear();text('title',meta.title);
 text('brief','48 kHz 双声道原始校准；4×估计取样至 192 kHz。交付估计峰值上限 '+format(meta.ceilingDbtp,'dBTP')+
   '，最低保留线 '+format(meta.minDeliveryDbtp,'dBTP')+'。图只显示中心片段，峰值汇总来自完整校准。');
 redraw();
}
function change(k,v){
 if(k==='take'&&meta.takes.some(t=>t.id===v)){
  if(v!==take){take=v;overlay=false;region=null;pending=pendingSaved();}
 }else if(k==='tool'&&Object.hasOwn(field,v)){tool=v;pending=pendingSaved();}
 else if(k==='channel'&&meta.channels.includes(v)){channel=v;if(tool==='interval')pending=pendingSaved();}
 else if(k==='region'&&(v==null||Number.isInteger(v)&&v>=meta.startFrame&&v<meta.endFrame))region=v;
 else if(k==='value'&&(v==null||choices().includes(v)))pending=v;
 else return;
 redraw();
}
for(const k of ['take','tool','channel'])q(k).addEventListener('change',ev=>change(k,ev.currentTarget.value));
q('region').addEventListener('change',ev=>change('region',ev.currentTarget.value===''?null:Number(ev.currentTarget.value)));
q('value').addEventListener('change',ev=>change('value',ev.currentTarget.value===''?null:tool==='gain'?Number(ev.currentTarget.value):ev.currentTarget.value));
q('overlay').addEventListener('click',()=>{overlay=!overlay;redraw();});
q('commit').addEventListener('click',()=>{
 const old=draft(),next=update(id,old,{kind:action[tool],index:index(),value:payload()});
 if(next!==old){turn().draft=next;turn().passed=false;clear();}
 pending=pendingSaved();redraw();
});
for(const cid of ids)q(cid).addEventListener('click',()=>{if(cid!==id&&!q(cid).disabled)setup(cid);});
q('reset').addEventListener('click',()=>{turns.set(id,{draft:emptyDraft(id),passed:false});setup(id);});
q('check').addEventListener('click',()=>{
 const g=grade(id,draft());turn().passed=g.pass;q('result').dataset.pass=String(g.pass);q('result').dataset.scope=g.scope;
 text('result',g.pass?'两份信号的峰间证据与增益均符合本工单。重建是 4× 模型估计，不认证设备或真实交付。':
 '请分别核对原轨是否过线、峰间证据、增益后的估计上限和最低保留线。');
 q('feedback').replaceChildren(...g.takes.map((r,i)=>{
  const li=e('li',meta.takes[i].label+' · 原始是否越线：'+(r.verdict?'符合':'需核对')+' · 峰间证据：'+(r.witness?'符合':'需核对')+
   ' · 增益后估计上限：'+(r.ceiling?'符合':'未达')+' · 最低保留线：'+(r.retained?'符合':'未达'));
  li.dataset.take=meta.takes[i].id;li.dataset.verdictPass=String(r.verdict);li.dataset.witnessPass=String(r.witness);li.dataset.ceiling=String(r.ceiling);li.dataset.retained=String(r.retained);
  return li;
 }));redraw();
});
stage=mountPeakLab(q('canvas'),{onPick:c=>change(c.kind,c.value),onPreview:s=>text('preview',s?'预选：'+s+'。尚未写入。':'')});
function present(){
 const fallback=forced.matches||!stage.available, canvas=q('canvas');
 const restoreFocus=fallback&&document.activeElement===canvas;
 if(restoreFocus)q('controls').focus();
 canvas.hidden=fallback;q('fallback').hidden=!fallback;q('stage-keys').hidden=fallback;
 if(q('stage').dataset.ready==='true')q('stage').dataset.renderer=fallback?'native':'canvas';
 if(away||fallback)stage.suspend();else stage.resume();
}
function leave(){if(away)return;away=true;stage.suspend();}
function arrive(){away=false;present();if(!document.hidden)redraw();}
addEventListener('pagehide',leave);addEventListener('pageshow',arrive);
document.addEventListener('visibilitychange',()=>document.hidden?leave():arrive());
forced.addEventListener?.('change',()=>{present();redraw();});
present();setup('guide');
const stageShell=q('stage');
q('loading').hidden=true;
stageShell.dataset.renderer=q('canvas').hidden?'native':'canvas';
stageShell.dataset.ready='true';
stageShell.setAttribute('aria-busy','false');
