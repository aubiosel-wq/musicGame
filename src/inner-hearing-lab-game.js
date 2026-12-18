import {LESSONS,INPUTS,noteName,noteHz,transformed,gradeContinuation,cuePlayback,recoveryPlayback,motifPlayback,tonicPlayback} from './inner-hearing-lab-model.js';
import {mountHearing} from './inner-hearing-lab-scene.js';
const get=id=>document.getElementById('ih-'+id),media=window.matchMedia('(prefers-reduced-motion: reduce)');
const status=get('status'),audioStatus=get('audio'),resultText=get('result'),inputRoot=get('inputs');
const option=(v,text)=>{const e=document.createElement('option');e.value=String(v);e.textContent=text;return e;};
let mode='guide',lesson=LESSONS[mode],heard=false,first=null,last=null,revealed=false,active=null,source='cue';
let ctx=null,out=null,waves=new Map(),voices=new Set(),seq=0,timer=0;
const input=Array.from({length:3},(_,i)=>{
 const label=document.createElement('label'),select=document.createElement('select');select.id='ih-note-'+(i+1);label.htmlFor=select.id;
 select.append(option('','选择音名与八度'),...INPUTS.map(m=>option(m,noteName(m))));
 label.append('静默中的第 '+(i+1)+' 音',select);inputRoot.append(label);
 select.addEventListener('change',()=>{last=null;drawReports();});
 return select;
});
const responses=()=>input.map(e=>e.value===''?null:Number(e.value));
const message=(s,k='')=>{status.textContent=s;status.dataset.state=k;};
function renderStage(){
 get('canvas').dataset.ihPresentation='no-timing-cues';
 get('canvas').dataset.ihReduced=media.matches?'yes':'no';
 scene.render({active:source});
}
function controls(){
 get('cue').disabled=mode==='transfer'&&heard&&!first;
 get('motif').disabled=mode==='transfer'&&!first;
 get('unlock').hidden=!first||revealed;
}
function setup(){
 lesson=LESSONS[mode];heard=false;first=null;last=null;revealed=false;source='cue';
 for(const c of input)c.value='';
 for(const k of ['guide','transfer'])get(k).setAttribute('aria-pressed',String(mode===k));
 get('code').textContent=lesson.code+' / '+lesson.key+' / '+lesson.bpm+' BPM';
 get('case-title').textContent=lesson.name;get('rule').textContent=lesson.rule;
 get('rule-note').textContent=mode==='guide'?'可以先单听四音原型。先想相邻两音的距离，再从给出的重进音保留相同顺序。只填音高与八度。':
  '独立原型与整段重听在首答后开放。首次完整试听时，把倒序和整体移调的规则一起应用；只填音高与八度。';
 audioStatus.textContent='请戴耳机或打开音量。整段播放没有实时位置提示。';
 message(mode==='guide'?'可以先听原型或主音；提交前要听完含静默的整段。':'请先完整听一次，静默期间不要停止。');
 renderStage();drawReports();
}
function drawReports(){
 const list=get('positions');list.replaceChildren();get('review').hidden=!revealed;
 resultText.dataset.state=last?.pass?'pass':last?'retry':'';
 if(last){
  resultText.textContent=(last.pass?'续句吻合指定规则。':'还没有完全吻合。')+'音高与八度 '+last.correct+'/3。'+
   (last===first?' 这是首次记录。':' 复盘答题不会更改首答 '+first.correct+'/3。');
  if(revealed)for(const p of last.positions){
   const li=document.createElement('li');li.textContent='第 '+(p.i+1)+' 音：你填 '+(p.entered===null?'空白':noteName(p.entered))+'，规则音 '+noteName(p.target)+'。';
   list.append(li);
  }
 }else resultText.textContent=first?'当前输入尚未提交；首答仍保留为 '+first.correct+'/3。':'尚未提交。只核验指定规则的三音音高和八度。';
 if(revealed){
  const rule=transformed(lesson);
  const signed=rule.intervals.map(x=>x>=0?'+'+x:String(x)).join('、');
  get('attested').textContent='源原型 '+lesson.template.map(n=>noteName(n.pitch)).join('、')+'。'+(lesson.reverse?'倒序后的':'原顺序的')+
   '相邻间隔为 '+signed+' 半音；重进首音 '+noteName(lesson.anchor.pitch)+'。三音为 '+rule.answer.map(noteName).join('、')+
   '。原曲的和声收束为 '+lesson.cadence+'，它提供调性感，不代替本题指定的动机规则。';
 }else get('attested').textContent='';
 controls();
}
get('grade').addEventListener('click',()=>{
 if(!heard){message('先完整听完含静默的整段，再提交。','retry');return;}
 const grade=gradeContinuation(lesson,responses());
 if(!grade.complete){message('请填完三个音的音名和八度。','retry');return;}
 last=grade;if(!first)first=last;
 message(last.pass?'三个音都符合规则。':'首答或复盘已登记，可重听后再修改。',last.pass?'pass':'retry');
 drawReports();
});
get('clear').addEventListener('click',()=>{for(const c of input)c.value='';last=null;drawReports();message('已清空输入。'+(first?'首次回执仍保留。':''));});
get('unlock').addEventListener('click',()=>{if(first){revealed=true;drawReports();message('已开启对照复盘，首次回执不变。');}});
for(const k of ['guide','transfer'])get(k).addEventListener('click',()=>{if(k!==mode){stop();mode=k;setup();}});
function invoke(id){
 if(id==='cue'){
  if(mode==='transfer'&&heard&&!first){audioStatus.textContent='已完整听过一次；请提交首答，然后可重听。';return;}
  void play(cuePlayback(lesson),'整段含静默','cue');
 }else if(id==='tonic')void play(tonicPlayback(lesson),'主音参考','tonic');
 else if(id==='motif'){
  if(mode==='transfer'&&!first){audioStatus.textContent='迁移首答前，原型只在整段中出现；独立试听在提交后开放。';return;}
  void play(motifPlayback(lesson),'单独四音原型','motif');
 }
}
const scene=mountHearing(get('canvas'),invoke);
if(!scene.available){get('canvas').hidden=true;get('fallback').hidden=false;}
for(const k of ['cue','tonic','motif'])get(k).addEventListener('click',()=>invoke(k));
get('student').addEventListener('click',()=>{
 if(!revealed)return;
 if(responses().some(p=>p===null)){message('先在输入处填完三个音，才能听你的版本。','retry');return;}
 void play(recoveryPlayback(lesson,responses()),'我的续句版本','cue');
});
get('model').addEventListener('click',()=>{
 if(revealed)void play(recoveryPlayback(lesson,transformed(lesson).answer),'完整规则版','cue');
});
get('stop').addEventListener('click',()=>{stop();audioStatus.textContent='试听已停止；中断的整段不算完成。';});
const oscillatorProfile={
 lead:{harm:[0,1,.44,.19,.085,.042],amp:.163,pan:.06,attack:.013},
 bass:{harm:[0,1,.24,.092],amp:.095,pan:-.13,attack:.026},
 pad:{harm:[0,1,.23,.095,.043],amp:.049,pan:-.06,attack:.034}
};
function stop(){
 ++seq;clearTimeout(timer);
 if(ctx)for(const s of voices){try{s.stop(ctx.currentTime);}catch{}}
 voices.clear();active=null;
}
function schedule(ev,t0,bpm){
 const sec=60/bpm,when=t0+ev.at*sec,end=when+ev.len*sec,tone=oscillatorProfile[ev.voice],attack=Math.min(tone.attack,ev.len*sec*.20);
 const o=ctx.createOscillator(),g=ctx.createGain(),p=ctx.createStereoPanner?.();
 if(!waves.has(ev.voice)){
  const d=new Float32Array(tone.harm);
  waves.set(ev.voice,ctx.createPeriodicWave(new Float32Array(d.length),d));
 }
 o.setPeriodicWave(waves.get(ev.voice));o.frequency.setValueAtTime(noteHz(ev.pitch),when);
 g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(tone.amp,when+attack);
 g.gain.exponentialRampToValueAtTime(tone.amp*.47,Math.max(when+attack+.013,end-.041));
 g.gain.linearRampToValueAtTime(0,end);
 o.connect(g);if(p){p.pan.value=tone.pan;g.connect(p).connect(out);}else g.connect(out);
 voices.add(o);o.onended=()=>voices.delete(o);o.start(when);o.stop(end);
}
async function play(edition,label,role){
 stop();const id=seq,session=mode;source=role;renderStage();
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Web Audio unavailable');
  if(!ctx){ctx=new Audio();out=ctx.createGain();out.gain.value=.84;out.connect(ctx.destination);}
  if(ctx.state!=='running')await ctx.resume();
  if(id!==seq)return;
  const t=ctx.currentTime+.080,end=t+edition.beats*60/edition.bpm;
  // The cue object contains only audible context. In particular, no special branch schedules zero-gain target notes.
  for(const e of edition.events)schedule(e,t,edition.bpm);
  active={kind:edition.kind};audioStatus.textContent='正在试听：'+label+'。';
  const finish=()=>{
   if(id!==seq)return;
   const remaining=end-ctx.currentTime;
   if(remaining>.03){timer=window.setTimeout(finish,Math.max(40,remaining*1000));return;}
   active=null;if(session===mode&&edition.kind==='cue'){heard=true;controls();}
   audioStatus.textContent=label+' · 已听完。';
  };
  timer=window.setTimeout(finish,(end-ctx.currentTime+.034)*1000);
 }catch{
  if(id!==seq)return;
  stop();audioStatus.textContent='合成试听不可用。请检查浏览器声音权限。';
 }
}
media.addEventListener?.('change',renderStage);
window.addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active){stop();audioStatus.textContent='页面隐藏，试听已停止。';}});
setup();
