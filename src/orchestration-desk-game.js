import {ARTICULATIONS,BRIEFS,DYNAMICS,INSTRUMENT_IDS,INSTRUMENTS,ROLES,ROLE_IDS,copyPlan,draftFor,eventsFor,inspectScore,midiHertz,pitchName} from './orchestration-desk-model.js';
import {mountDesk} from './orchestration-desk-scene.js';
const get=k=>document.getElementById('od-'+k),doc=document;
const fields={inst:get('instrument'),oct:get('register'),art:get('articulation'),dyn:get('dynamic'),written:get('written')};
const controls={guide:get('guide'),transfer:get('transfer')},audioStatus=get('audio-status'),status=get('status'),verdict=get('verdict');
const roleButtons=Array.from(doc.querySelectorAll('[data-od-role]'));
const media=window.matchMedia('(prefers-reduced-motion: reduce)');
let chosen='guide',selected='lead',score=draftFor(),reference=copyPlan(score),result=null,reduced=media.matches;
let context,out,oscillators=new Set(),waves=new Map(),live=null,serial=0,raf=0,finishId=0;
const option=(value,label)=>{const e=doc.createElement('option');e.value=String(value);e.textContent=label;return e;};
fields.inst.append(...INSTRUMENT_IDS.map(k=>option(k,INSTRUMENTS[k].name)));
fields.art.append(...Object.keys(ARTICULATIONS).map(k=>option(k,ARTICULATIONS[k].label)));
fields.dyn.append(...Object.keys(DYNAMICS).map(k=>option(k,k)));
const brief=()=>BRIEFS[chosen];
const partsOf=stuff=>Object.fromEntries(ROLE_IDS.map(k=>[k,eventsFor(brief(),k,stuff[k])]));
function renderScene(){
 get('canvas').dataset.odMotion=reduced?'reduced':'full';
 const stuff=live?.score??score;
 scene.render({score:stuff,parts:live?.parts??partsOf(stuff),selected,bpm:brief().bpm,frame:live&&!reduced&&context?context.currentTime-live.begin:null,audition:live?.events});
 get('deck-live').textContent=live?'试听 '+live.side+' · '+(live.solo==='all'?'合奏':ROLES[live.solo].label):'工作稿 B';
}
function statusText(text,kind=''){
 status.textContent=text;status.dataset.state=kind;
}
function refreshEditor(){
 const r=score[selected],i=INSTRUMENTS[r.inst],events=eventsFor(brief(),selected,r);
 get('console-title').textContent=ROLES[selected].label+' · '+ROLES[selected].en;
 for(const k of ['inst','oct','art','dyn'])fields[k].value=String(r[k]);
 for(const o of fields.art.options)o.disabled=o.value==='pizzicato'&&r.inst!=='viola'&&r.art!=='pizzicato';
 for(const b of roleButtons)b.setAttribute('aria-pressed',String(b.dataset.odRole===selected));
 if(!events.length)return;
 const first=events[0].pitch,firstStr=pitchName(first);
 fields.written.replaceChildren(option('','请选择谱面音名与八度'));
 for(let n=first-12;n<=first+13;n++)fields.written.append(option(n,pitchName(n)));
 fields.written.value=r.written==null?'':String(r.written);
 const read=document.createElement('strong');read.textContent=firstStr;
 get('first').replaceChildren('首音实音：',read,'。谱面输入不改变实际播放的实音。');
 const min=Math.min(...events.map(e=>e.pitch)),max=Math.max(...events.map(e=>e.pitch));
 get('window').textContent='当前实音 '+pitchName(min)+' 到 '+pitchName(max)+' · 教学窗口 '+pitchName(i.window[0])+' 到 '+pitchName(i.window[1])+' · 舒适区 '+pitchName(i.center[0])+' 到 '+pitchName(i.center[1])+'。';
 const hint=get('guide-hint');hint.hidden=chosen==='transfer';
 hint.textContent=i.partOffset===2?'引导：B♭ 单簧管的谱面 C 听起来为 B♭。从实音向上移大二度来写。':i.partOffset===7?'引导：F 圆号的谱面 C 听起来为 F。现代分谱从实音向上移纯五度来写。':'引导：此处使用实音记谱，谱面音与实音相同。';
}
function renderLedger(){
 const list=get('ledger'),showWritten=Boolean(result?.pass);
 get('ledger-note').textContent=ROLES[selected].label+' · 从第 1 拍开始计数。'+(showWritten?'每项为 实音 → 谱面；谱面可作分谱校对。':'列出实音与谱面原始时值；验收通过后解锁全线谱面。');
 list.replaceChildren();
 const events=eventsFor(brief(),selected,score[selected]);
 for(const e of events){
  const tag=doc.createElement('li'),b=doc.createElement('b'),s=doc.createElement('span'),duration=doc.createElement('span');
  tag.className='od-note-tag';b.textContent='起拍 '+(e.beat+1);s.textContent=pitchName(e.pitch)+(showWritten?' → '+pitchName(e.written):'');duration.textContent='时值 '+e.len+' 拍';
  tag.append(b,s,duration);list.append(tag);
 }
}
function refreshReport(){
 const list=get('issues');list.replaceChildren();verdict.dataset.state=result?.pass?'pass':result?'fail':'';
 if(!result){verdict.textContent='还没有提交当前稿。工单接受多种可行配器。';return;}
 const m=result.worstDb==null?'没有可比较的同时发音采样。':'最弱处的前景相对幅度：'+(result.worstDb>=0?'+':'')+result.worstDb.toFixed(1)+' dB（模拟）。';
 verdict.textContent=(result.pass?'三条分谱与合奏通过本工单。':'待修：'+result.issues.length+' 条可定位的问题。')+' '+m;
 for(const x of result.issues){
  const item=doc.createElement('li');item.textContent=(x.role?ROLES[x.role].label+'：':'总谱：')+x.detail;
  item.dataset.code=x.code;list.append(item);
 }
}
function updateSession(){
 const b=brief();get('brief-code').textContent=b.code+' / '+b.bpm+' BPM';get('brief-title').textContent=b.label;
 get('brief-text').textContent=b.brief;
 get('brief-limits').textContent=b.limits+' 合奏时前景与回应相差至少 '+b.leadSpace+' 半音。';
 for(const k in controls)controls[k].setAttribute('aria-pressed',String(k===chosen));
 refreshEditor();refreshReport();renderLedger();renderScene();
}
function silence(){
 ++serial;cancelAnimationFrame(raf);clearTimeout(finishId);
 if(context)for(const voice of oscillators){try{voice.stop(context.currentTime);}catch{}}
 oscillators.clear();live=null;
}
function invalidate(msg){
 silence();result=null;statusText(msg);
 audioStatus.textContent='工作稿 B 已更新；参考稿 A 未改变。';
 refreshEditor();refreshReport();renderLedger();renderScene();
}
function assign(inst){
 if(score[selected].inst===inst)return;
 const old=score[selected];
 score[selected]={...old,inst,written:null};
 invalidate('已分配 '+INSTRUMENTS[inst].name+'。请重新核对首音分谱。');
}
const scene=mountDesk(get('canvas'),assign);
if(!scene.available){get('canvas').hidden=true;get('fallback').hidden=false;}
fields.inst.addEventListener('change',()=>assign(fields.inst.value));
fields.oct.addEventListener('change',()=>{
 score[selected].oct=Number(fields.oct.value);score[selected].written=null;
 invalidate('实音音区已修改。请重填首音分谱。');
});
fields.art.addEventListener('change',()=>{
 score[selected].art=fields.art.value;invalidate('奏法已修改。');
});
fields.dyn.addEventListener('change',()=>{
 score[selected].dyn=fields.dyn.value;invalidate('力度已修改。');
});
fields.written.addEventListener('change',()=>{
 score[selected].written=fields.written.value===''?null:Number(fields.written.value);
 invalidate('已更新谱面首音；以上实音保持不变。');
});
for(const b of roleButtons)b.addEventListener('click',()=>{
 selected=b.dataset.odRole;refreshEditor();renderLedger();renderScene();
});
function load(k){
 if(chosen===k)return;
 silence();chosen=k;selected='lead';score=draftFor(k);reference=copyPlan(score);result=null;
 statusText(k==='transfer'?'这是新的工单与乐句。移调提示已收起。':'引导中可以随时核对移调方向。');
 audioStatus.textContent='A 与 B 起初都是此工单的草稿，改动 B 后可以试听对比。';updateSession();
}
for(const k in controls)controls[k].addEventListener('click',()=>load(k));
get('reset').addEventListener('click',()=>{score=draftFor(chosen);invalidate('工作稿已重置；保留参考稿 A。');});
get('submit').addEventListener('click',()=>{
 result=inspectScore(brief(),score);
 statusText(result.pass?'通过。三条线的谱面已解锁。':'当前稿未通过。下方回执列出可定位的问题。',result.pass?'pass':'fail');
 refreshReport();renderLedger();
});
get('pin').addEventListener('click',()=>{
 silence();reference=copyPlan(score);renderScene();audioStatus.textContent='已保存当前 B 为 A。可继续改动 B，再用同一试听范围对比。';
});
get('stop').addEventListener('click',()=>{silence();renderScene();audioStatus.textContent='试听已停止。';});
get('solo').addEventListener('change',()=>{silence();renderScene();audioStatus.textContent='已改变试听范围。';});
function wave(id){
 if(!waves.has(id)){
  const harm=INSTRUMENTS[id].harmonics;
  waves.set(id,context.createPeriodicWave(new Float32Array(harm.length+1),new Float32Array([0,...harm])));
 }
 return waves.get(id);
}
function synthesize(e,t0){
 const o=context.createOscillator(),g=context.createGain(),p=context.createStereoPanner?.(),t=t0+e.at;
 o.setPeriodicWave(wave(e.inst));o.frequency.setValueAtTime(midiHertz(e.pitch),t);
 g.gain.setValueAtTime(0,t);
 g.gain.linearRampToValueAtTime(e.peak,t+e.rise);
 g.gain.linearRampToValueAtTime(e.peak*e.hold,t+e.sound);
 g.gain.linearRampToValueAtTime(0,t+e.sound+e.release);
 o.connect(g);
 if(p){p.pan.value=ROLES[e.role].pan;g.connect(p).connect(out);}else g.connect(out);
 oscillators.add(o);o.onended=()=>oscillators.delete(o);
 o.start(t);o.stop(t+e.sound+e.release+.002);
}
async function play(side){
 silence();const own=serial;
 const solo=get('solo').value,stuff=copyPlan(side==='A'?reference:score),parts=partsOf(stuff);
 const all=(solo==='all'?ROLE_IDS:[solo]).flatMap(r=>parts[r]),events=all.filter(e=>e.playable);
 if(!events.length){renderScene();audioStatus.textContent='这个试听范围没有可发声的音，请检查乐器范围与奏法。';return;}
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)throw new Error('No Web Audio');
  if(!context){context=new Audio();out=context.createGain();out.gain.value=.11;out.connect(context.destination);}
  if(context.state!=='running')await context.resume();
  if(own!==serial)return;
  const begin=context.currentTime+.065,end=Math.max(brief().beats*60/brief().bpm,...events.map(e=>e.at+e.sound+e.release));
  for(const e of events)synthesize(e,begin);
  live={score:stuff,parts,events,solo,side,begin,end};
  audioStatus.textContent='试听 '+side+'：'+(solo==='all'?'合奏':ROLES[solo].label)+'。'+(events.length!==all.length?'超范围或不支持的 '+(all.length-events.length)+' 个音保持静音。':'');
  renderScene();
  const done=()=>{
   if(own!==serial)return;
   const remaining=begin+end-context.currentTime;
   if(remaining>.035){finishId=window.setTimeout(done,Math.max(40,remaining*1000));return;}
   cancelAnimationFrame(raf);live=null;renderScene();audioStatus.textContent='试听 '+side+' 完成。';
  };
  const display=()=>{if(own!==serial||!live||reduced)return;renderScene();raf=requestAnimationFrame(display);};
  finishId=window.setTimeout(done,(end+.08)*1000);
  if(!reduced)raf=requestAnimationFrame(display);
 }catch(error){
  if(own!==serial)return;
  silence();renderScene();audioStatus.textContent='无法播放合成声；请检查浏览器的声音权限。实音表与验收仍可用。';
 }
}
get('listen-a').addEventListener('click',()=>void play('A'));
get('listen-b').addEventListener('click',()=>void play('B'));
media.addEventListener?.('change',e=>{reduced=e.matches;silence();renderScene();});
doc.addEventListener('visibilitychange',()=>{if(doc.hidden&&live){silence();renderScene();audioStatus.textContent='页面隐藏，试听已停止。';}});
window.addEventListener('pagehide',()=>{silence();});
updateSession();
