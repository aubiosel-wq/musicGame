import {BRIEFS,MONITOR_PAD,TOLERANCE_DB,buildProbe,digitalAt,inspectSoundcheck,loadFixture,toTrim,goalMatched} from './soundcheck-observatory-model.js';
import {mountObservatory} from './soundcheck-observatory-scene.js';
const get=id=>document.getElementById('sc-'+id),media=window.matchMedia('(prefers-reduced-motion: reduce)');
const handle=get('trim'),status=get('status'),outcome=get('result');
const archive=get('records'),fileStatus=get('file-status'),audioStatus=get('audio');
const assetBank=new Map(Object.entries(BRIEFS).map(([id,b])=>[id,buildProbe(b)]));
const option=(v,t)=>{const e=document.createElement('option');e.value=v;e.textContent=t;return e;};
const form={
 digital:{label:'数字采样峰值表的单位',options:{dbfs:'dBFS · 相对于数字满刻度',spl:'dB SPL · 物理声压级',lufs:'LUFS · 节目响度'}},
 physical:{label:'模拟声级计档案的单位',options:{dbfs:'dBFS · 相对于数字满刻度',spl:'dB SPL · 物理声压级',lufs:'LUFS · 节目响度'}},
 comparison:{label:'哪份模拟档案的测点读数更高？',options:{A:'测点 A',B:'测点 B',equal:'两份相同'}},
 missing:{label:'如果测点 C 只有数字峰值，它的物理声压呢？',options:{same:'与 A 的读数相同',convert:'从数字峰值可直接推出','not-known':'没有物理测量，声压未知'}},
 verdict:{label:'能否凭这些记录评估某个人的听力安全？',options:{fromdigital:'数字峰值足以判断',frombays:'比较这两份档案就够',insufficient:'不能，证据不适用且不充分'}}
};
const checks={
 digital:'前级数字峰值还没到工单指定的范围。',
 archive:'需要同一工单、当前参考电平下的 A、B 两张有效模拟档案。',
 units:'校对两个表的参照：数字满刻度与声压是不同量。',
 comparison:'只比较有记录的测点，用两张档案读数核对排序。',
 missing:'只有数字刻度、没有物理测量时，不能推出测点 C 的声压。',
 verdict:'两个虚构的测点读数不能用作某个人的听力安全判断。'
};
let mode='guide',brief=BRIEFS[mode],asset=assetBank.get(mode),trim=brief.preset,bay='A',readings={},result=null,first=null;
let ctx=null,preamp=null,monitor=null,source=null,serial=0;
const buffers=new Map();
for(const [id,{label,options}] of Object.entries(form)){
 const l=document.createElement('label'),s=document.createElement('select');s.id='sc-select-'+id;l.htmlFor=s.id;
 s.append(option('','请选择'),...Object.entries(options).map(([v,t])=>option(v,t)));l.append(label,s);get('choices').append(l);
 s.addEventListener('change',()=>{result=null;drawResult();});
}

const readingsNow=()=>digitalAt(asset,trim),currentAnswers=()=>Object.fromEntries(Object.keys(form).map(k=>[k,get('select-'+k).value]));
const minus=(n,dp=0)=>n.toFixed(dp).replace(/^-/, '−');
function message(s,k=''){status.textContent=s;status.dataset.state=k;}
function paint(){
 get('canvas').dataset.scMotion=media.matches?'reduced':'full';
 scene.render({brief,trim,bay,readings,digital:readingsNow(),playing:Boolean(source)&&!media.matches});
}
function choose(k){
 bay=k;
 for(const b of ['A','B'])get('bay-'+b.toLowerCase()).setAttribute('aria-pressed',String(b===k));
 const s=brief.bays[k];
 get('station').textContent='测点 '+k+' · '+s.gain+' · 情境距离 '+s.distance.toFixed(1)+' m。外部条件只标记档案，不改变这里的试听。';
 paint();
}
function drawDigital(){
 const d=readingsNow();
 handle.value=String(trim);handle.setAttribute('aria-valuetext',minus(trim)+' dB 相对数字增益');
 get('trim-value').textContent=minus(trim)+' dB';get('digital').textContent=minus(d.dbfs,1)+' dBFS';
 get('digital').dataset.inGoal=String(goalMatched(brief,d));paint();
}
function drawArchive(){
 archive.replaceChildren();
 for(const k of ['A','B']){
  const d=document.createElement('dt'),v=document.createElement('dd'),rec=readings[k];
  d.textContent='测点 '+k+' / SIM';
  v.textContent=rec?rec.level.toFixed(1)+' dB SPL · LZeq,1s · 虚构档案 '+rec.ref+'（数字参考 '+minus(rec.trim)+' dB 增益）':'尚无模拟记录。';
  archive.append(d,v);
 }
 paint();
}
function drawResult(){
 const list=get('issues');list.replaceChildren();outcome.dataset.state=result?.pass?'pass':result?'retry':'';
 if(!result){outcome.textContent='尚无本轮判断。数字等级与声压记录会分开核对。'+(first?'迁移首答已保留。':'');return;}
 const n=Object.values(result.checks).filter(Boolean).length;
 outcome.textContent=(result.pass?'完成。':'还有证据未核对。')+' '+n+'/6 项判断成立。'+
  (mode==='transfer'?(result===first?' 这是首次判断。':' 复盘不覆盖首答的 '+Object.values(first.checks).filter(Boolean).length+'/6。'):'');
 for(const [k,valid] of Object.entries(result.checks)){
  const li=document.createElement('li');li.dataset.check=k;li.dataset.pass=String(valid);
  if(valid){
   const text={digital:'数字峰值在工单范围内。',archive:'A/B 是同一参考设置的两份独立模拟记录。',units:'采样峰值是 dBFS，档案声压级是 dB SPL。',comparison:'测点 '+result.comparison+' 的虚构记录较高；没有归因给单独的距离或增益。',missing:'C 的物理声压没有记录，仍未知。',verdict:'没有足够、适用的数据给出个人听力安全结论。'};
   li.textContent=text[k];
  }else li.textContent=checks[k];
  list.append(li);
 }
}
function updateTrim(value){
 const next=toTrim(value);if(next===trim)return;
 trim=next;result=null;
 if(source&&ctx)preamp.gain.setTargetAtTime(readingsNow().factor,ctx.currentTime,.013);
 if(Object.keys(readings).length)fileStatus.textContent=trim!==brief.inputTrim?'显示的是旧档案快照。当前数字位置没有模拟测量记录，不计算新声压。':'现在回到档案的参考数字位置。显示的仍是虚构记录。';
 drawDigital();drawResult();
}
const scene=mountObservatory(get('canvas'),choose,updateTrim);
if(!scene.available){get('canvas').hidden=true;get('fallback').hidden=false;}
handle.addEventListener('input',()=>updateTrim(Number(handle.value)));
for(const k of ['A','B'])get('bay-'+k.toLowerCase()).addEventListener('click',()=>choose(k));
function clear(resetFirst=true){
 stop();brief=BRIEFS[mode];asset=assetBank.get(mode);trim=brief.preset;readings={};result=null;if(resetFirst)first=null;
 for(const m of ['guide','transfer'])get(m).setAttribute('aria-pressed',String(m===mode));
 get('code').textContent=brief.code+' / '+(mode==='guide'?'GUIDED':'NEW FILE');
 get('title').textContent=brief.title;
 get('brief').textContent='把数字采样峰值对准 '+minus(brief.goal)+' dBFS（课堂容差 ±'+TOLERANCE_DB.toFixed(2)+' dB），然后调阅同一参考位的两张模拟声压记录。';
 for(const k of Object.keys(form))get('select-'+k).value='';
 fileStatus.textContent=mode==='guide'?'先把数字峰值对准工单范围，再分别读取 A 和 B。':'这次试音素材、目标数字峰值、两地的外部条件和档案比较都换了。';
 audioStatus.textContent='试听默认不播放。短合成声与外部情境完全分离。';
 choose('A');drawDigital();drawArchive();drawResult();message('按工单设数字表，再查虚构测点。');
}
for(const m of ['guide','transfer'])get(m).addEventListener('click',()=>{if(m!==mode){mode=m;clear();}});
get('reset').addEventListener('click',()=>clear(false));
get('record').addEventListener('click',()=>{
 const value=loadFixture(brief,bay,trim);
 if(!value.ok){
  fileStatus.textContent='这个数字位置没有模拟声压记录。仅有 dBFS 时声压未知，不会换算。';return;
 }
 readings[bay]=value.record;result=null;
 fileStatus.textContent='已调阅 '+value.record.ref+'。这是虚构校准记录，未从本机读取或计算声压。';
 drawArchive();drawResult();
});
get('submit').addEventListener('click',()=>{
 const answer=currentAnswers();
 if(Object.values(answer).some(x=>!x)){message('请填写五项判断，再验收。','retry');return;}
 result=inspectSoundcheck(brief,asset,trim,readings,answer);
 if(mode==='transfer'&&!first)first=result;
 message(result.pass?'通过。结论只覆盖数字样本与虚构档案。':'回执指出需要补齐的证据。',result.pass?'pass':'retry');drawResult();
});
function stop(){
 ++serial;
 if(source){try{source.stop();}catch{}source=null;}
}
function fileBuffer(){
 if(!buffers.has(brief.id)){
  const buffer=ctx.createBuffer(1,asset.data.length,asset.sampleRate);
  buffer.copyToChannel(asset.data,0);
  buffers.set(brief.id,buffer);
 }
 return buffers.get(brief.id);
}
async function audition(){
 stop();const task=serial;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Audio unavailable');
  if(!ctx){ctx=new Audio();preamp=ctx.createGain();monitor=ctx.createGain();monitor.gain.value=MONITOR_PAD;preamp.connect(monitor).connect(ctx.destination);}
  if(ctx.state!=='running')await ctx.resume();if(task!==serial)return;
  const voice=ctx.createBufferSource();source=voice;voice.buffer=fileBuffer();
  preamp.gain.cancelScheduledValues(ctx.currentTime);preamp.gain.setValueAtTime(readingsNow().factor,ctx.currentTime);
  voice.connect(preamp);voice.onended=()=>{voice.disconnect();if(task!==serial)return;source=null;paint();audioStatus.textContent='短合成声已结束；没有本机声压读数。';};
  voice.start(ctx.currentTime+.035);paint();
  audioStatus.textContent='正在试听数字信号。A/B 的虚构外部条件不会改变这个声音路径。';
 }catch{
  if(task===serial){stop();paint();audioStatus.textContent='无法试听。仍可用数字读数与模拟档案完成工单。';}
 }
}
get('play').addEventListener('click',()=>void audition());
get('stop').addEventListener('click',()=>{stop();paint();audioStatus.textContent='已停止试听。';});
media.addEventListener?.('change',paint);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&source){stop();paint();audioStatus.textContent='页面隐藏，试听停止。';}});
window.addEventListener('pagehide',stop);
clear();
