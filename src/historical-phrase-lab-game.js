import {CASES,MODES,OBSERVATIONS,SOURCES,compile,gradeEvidence,identify,midiHz,scoreLocation,writtenPhrase} from './historical-phrase-lab-model.js';
import {mountHistorical} from './historical-phrase-lab-scene.js';
const get=id=>document.getElementById('hp-'+id),media=window.matchMedia('(prefers-reduced-motion: reduce)');
const option=(v,text)=>{const o=document.createElement('option');o.value=String(v);o.textContent=text;return o;};
const labels={support:'例证',scope:'边界'},kinds=Object.keys(labels);
const sourceNames={couperin:'1717 · 一手材料',baumont:'2013 · 现代阐释',realization:'A/B · 原创合成'};
const slot=get('slot'),timing=get('timing'),kind=get('kind'),source=get('source'),observation=get('observation'),status=get('status');
let view='guide',lesson=CASES[view],selected=0,sourceView='couperin',annotations={},evidence={},result=null,reduced=media.matches;
let audio=null,out=null,wave=null,bassWave=null,voices=new Set(),running=null,serial=0,raf=0,timer=0;
for(const [k,v] of Object.entries(MODES))timing.append(option(k,v.name));
for(const [k,v] of Object.entries(SOURCES)){
 source.append(option(k,v.type+' · '+v.title));
 const b=document.createElement('button');b.type='button';b.dataset.source=k;b.textContent=sourceNames[k];b.addEventListener('click',()=>openSource(k));get('sources').append(b);
}
observation.append(option('','选择可根据谱面核对的观察'));
for(const [k,v] of Object.entries(OBSERVATIONS))observation.append(option(k,v));
function message(s,t=''){status.textContent=s;status.dataset.state=t;}
function paint(){
 const cursor=running?.visual&&!reduced&&audio?(audio.currentTime-running.when)*lesson.bpm/60:null;
 get('canvas').dataset.hpMotion=reduced?'reduced':'full';
 scene.render({lesson,selected,source:sourceView,annotations,evidence,frame:cursor});
}
function populate(){
 const buttons=get('beats'),ledger=get('score-ledger');buttons.replaceChildren();slot.replaceChildren();ledger.replaceChildren();
 buttons.style.setProperty('--hp-count',lesson.score.length);
 for(const [i]of lesson.score.entries()){
  const b=document.createElement('button'),a=document.createElement('span'),s=document.createElement('strong');
  b.type='button';b.dataset.beat=String(i);a.textContent='M'+(Math.floor(i/2)+1);s.textContent=String(i%2+1);b.append(a,s);
  b.addEventListener('click',()=>choose(i));buttons.append(b);slot.append(option(i,scoreLocation(i)));
  const li=document.createElement('li');li.textContent=scoreLocation(i)+'：'+writtenPhrase(lesson,i);ledger.append(li);
 }
}
function drawSelection(){
 slot.value=String(selected);timing.value=annotations[selected]||'literal';
 timing.disabled=lesson.score[selected].type!=='equal';
 get('location').textContent=scoreLocation(selected);
 get('written').textContent='谱面：'+writtenPhrase(lesson,selected);
 for(const b of get('beats').children){
  const i=Number(b.dataset.beat);
  b.setAttribute('aria-pressed',String(i===selected));
  b.setAttribute('aria-label',scoreLocation(i)+'，'+writtenPhrase(lesson,i)+(annotations[i]?'，B 版已加注':''));
 }
 const hint=get('hint');hint.hidden=view!=='guide';
 hint.textContent=view==='guide'?'引导观察：'+OBSERVATIONS[identify(lesson,selected)]+(timing.disabled?' 这个拍位沿用原有记写。':''):'';
 paint();
}
function choose(i){
 if(!Number.isInteger(i)||!lesson.score[i])return;
 selected=i;drawSelection();
}
function viewSource(){
 const item=SOURCES[sourceView],link=get('source-link');
 get('source-title').textContent=item.title+' / '+item.type;get('source-summary').textContent=item.hint;
 if(item.link){link.hidden=false;link.href=item.link;}
 else{link.hidden=true;link.removeAttribute('href');}
 for(const b of get('sources').children)b.setAttribute('aria-pressed',String(b.dataset.source===sourceView));
 paint();
}
function openSource(k){
 if(!Object.hasOwn(SOURCES,k))return;
 sourceView=k;source.value=k;viewSource();
}
function drawEvidence(){
 const boxes=get('evidence'),errors=get('errors'),outcome=get('result');boxes.replaceChildren();errors.replaceChildren();
 for(const k of kinds){
  const item=evidence[k],li=document.createElement('li');
  li.textContent=labels[k]+'：'+(item?scoreLocation(item.i)+' · '+SOURCES[item.source].type+' · '+OBSERVATIONS[item.observed]:'尚未保存。');
  boxes.append(li);
 }
 outcome.dataset.state=result?.pass?'pass':result?'retry':'';
 outcome.textContent=result?(result.pass?'两张证据卡通过。已核验谱面和一手来源，不为演奏风格打分。':'证据卡需要补正。'):'尚未提交。两种长短比例都可作为可听实验。';
 for(const x of result?.issues||[]){
  const li=document.createElement('li');li.dataset.reason=x.code;li.textContent=labels[x.kind]+'：'+x.text;errors.append(li);
 }
 paint();
}
const scene=mountHistorical(get('canvas'),choose,openSource);
if(!scene.available){get('canvas').hidden=true;get('fallback').hidden=false;}
function load(){
 lesson=CASES[view];selected=0;annotations={};evidence={};result=null;
 kind.value='support';observation.value='';source.value='couperin';sourceView='couperin';
 for(const k of ['guide','transfer'])get(k).setAttribute('aria-pressed',String(k===view));
 get('case-code').textContent=lesson.code+' / '+lesson.bpm+' BPM / '+lesson.signature;
 get('case-title').textContent=lesson.title;
 get('case-text').textContent=view==='guide'?'观察原谱并试听。任选一处有明确史料依据的位置做 A/B，再找一处史料例子不能直接推出的谱面。':'新调与新速度。找连续四个等值级进八分音符作为实验例证，再找一个边界；不标记具体位置。';
 get('audio-status').textContent='A 按原谱时值；B 保留原谱，在你选择的拍内改变两个音的时序。';
 populate();drawSelection();viewSource();drawEvidence();message('选择一个具体的拍位，把依据保存为例证或边界卡。');
}
for(const k of ['guide','transfer'])get(k).addEventListener('click',()=>{if(view!==k){stop();view=k;load();}});
slot.addEventListener('change',()=>choose(Number(slot.value)));
source.addEventListener('change',()=>openSource(source.value));
timing.addEventListener('change',()=>{
 if(lesson.score[selected].type!=='equal')return;
 if(timing.value==='literal')delete annotations[selected];else annotations[selected]=timing.value;
 if(running){stop();get('audio-status').textContent='B 已改动；请重新试听。';}
 result=null;drawEvidence();drawSelection();message('已更改 B 的这一拍；原始谱面与 A 不变。');
});
get('attach').addEventListener('click',()=>{
 if(!observation.value){message('先选择这处谱面上的具体观察。','retry');return;}
 const which=kind.value;evidence[which]={i:selected,source:source.value,observed:observation.value};
 result=null;drawEvidence();message('已保存'+labels[which]+'卡：'+scoreLocation(selected)+'。');
});
get('submit').addEventListener('click',()=>{
 result=gradeEvidence(lesson,annotations,evidence);drawEvidence();
 message(result.pass?'两张证据卡已通过。':'下方回执指出要复核的证据。',result.pass?'pass':'retry');
});
get('reset').addEventListener('click',()=>{stop();load();message('已重置当前实验。');});
function stop(){
 ++serial;clearTimeout(timer);cancelAnimationFrame(raf);
 if(audio)for(const v of voices){try{v.stop(audio.currentTime);}catch{}}
 voices.clear();running=null;
}
function voice(e,start,bpm){
 const time=60/bpm,on=start+e.beat*time,dur=e.length*time,low=e.layer==='bass',peak=low?.095:.165;
 const osc=audio.createOscillator(),gain=audio.createGain(),p=audio.createStereoPanner?.();
 osc.setPeriodicWave(low?bassWave:wave);osc.frequency.setValueAtTime(midiHz(e.midi),on);
 const end=Math.max(.028,dur-.010),drop=Math.max(.021,end-.028);
 gain.gain.setValueAtTime(0,on);gain.gain.linearRampToValueAtTime(peak,on+.010);
 gain.gain.exponentialRampToValueAtTime(peak*(low?.35:.19),on+drop);
 gain.gain.linearRampToValueAtTime(0,on+end);
 osc.connect(gain);
 if(p){p.pan.value=low?-.20:.12;gain.connect(p).connect(out);}else gain.connect(out);
 voices.add(osc);osc.onended=()=>voices.delete(osc);osc.start(on);osc.stop(on+end+.003);
}
async function play(piece,label,visual=false){
 stop();const id=serial,listen=get('audio-status');
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Audio unavailable');
  if(!audio){audio=new Audio();out=audio.createGain();out.gain.value=.83;out.connect(audio.destination);
   wave=audio.createPeriodicWave(new Float32Array(8),new Float32Array([0,1,.54,.32,.23,.14,.09,.057]));
   bassWave=audio.createPeriodicWave(new Float32Array(5),new Float32Array([0,1,.26,.13,.05]));
  }
  if(audio.state!=='running')await audio.resume();
  if(id!==serial)return;
  const when=audio.currentTime+.072,end=when+piece.beats*60/piece.bpm;
  for(const e of piece.events)voice(e,when,piece.bpm);
  running={visual,when};paint();listen.textContent='正在试听：'+label+'。';
  const completion=()=>{
   if(id!==serial)return;
   const left=end-audio.currentTime;
   if(left>.030){timer=window.setTimeout(completion,Math.max(40,left*1000));return;}
   running=null;cancelAnimationFrame(raf);paint();listen.textContent=label+' · 完成。';
  };
  timer=window.setTimeout(completion,(end-audio.currentTime+.045)*1000);
  const spin=()=>{if(id===serial&&running&&visual&&!reduced){paint();raf=requestAnimationFrame(spin);}};
  if(visual&&!reduced)raf=requestAnimationFrame(spin);
 }catch{
  if(id===serial){stop();paint();listen.textContent='合成试听不可用。仍可使用原谱和证据归档。';}
 }
}
get('listen-a').addEventListener('click',()=>void play(compile(lesson),'A · 原谱时值',true));
get('listen-b').addEventListener('click',()=>void play(compile(lesson,annotations),'B · 我的实验',true));
get('pair').addEventListener('click',()=>{
 const a=compile(lesson,{},selected),b=compile(lesson,annotations,selected),offset=1.72;
 void play({bpm:a.bpm,beats:offset+b.beats,events:[...a.events,...b.events.map(e=>({...e,beat:e.beat+offset}))]},scoreLocation(selected)+'的 A → B');
});
get('stop').addEventListener('click',()=>{stop();paint();get('audio-status').textContent='试听已停止。';});
media.addEventListener?.('change',e=>{reduced=e.matches;paint();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running){stop();paint();get('audio-status').textContent='页面已隐藏，试听停止。';}});
window.addEventListener('pagehide',stop);
load();
