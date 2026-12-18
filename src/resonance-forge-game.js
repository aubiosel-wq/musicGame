import {TRIADS,QUALITIES,TONES,ROOTS,SLOTS,TEST_BEFORE,noteName,hertz,triadFromRoot,classify,buildNotes,newTrialSet,scoreSet,contrastAtReview,soundPlan} from './resonance-forge-model.js';
import {mountResonance} from './resonance-forge-scene.js';
const get=id=>document.getElementById('rf-'+id),media=window.matchMedia('(prefers-reduced-motion: reduce)');
const status=get('audio'),buildStatus=get('build-status'),testStatus=get('test-status');
const o={goal:get('goal'),root:get('root'),middle:get('middle'),high:get('high'),solo:get('solo')};
const option=(v,t)=>{const e=document.createElement('option');e.value=String(v);e.textContent=t;return e;};
let mode='train',goal='major',root=ROOTS[0],sizes=[0,3,7],selected=1,lit=null;
let deck=null,answers=[],heard=false,verdict=null,reviewIndex=0;
let ctx=null,bus=null,waves=new Map(),nodes=new Set(),serial=0,timer=0,busy=false;
for(const k of QUALITIES)o.goal.append(option(k,TRIADS[k].label));
for(const n of ROOTS)o.root.append(option(n,noteName(n)));
for(const [i,k]of [[1,'middle'],[2,'high']])for(let n=SLOTS[i][0];n<=SLOTS[i][1];n++)o[k].append(option(n,n+' 半音'));
for(const q of QUALITIES){
 const b=document.createElement('button');b.type='button';b.dataset.quality=q;b.textContent=TRIADS[q].label;
 b.addEventListener('click',()=>lock(q));get('qualities').append(b);
}
const pitches=()=>buildNotes(root,sizes);
const current=()=>deck?.[answers.length];
const bmsg=(s,k='')=>{buildStatus.textContent=s;buildStatus.dataset.state=k;};
function paint(){
 get('canvas').dataset.rfPhase=mode==='test'?'blind':mode;
 get('canvas').dataset.rfMotion=media.matches?'reduced':'static';
 // The blind scene receives neither notes nor a playback state.
 scene.render(mode==='train'?{mode,selected,sizes,listening:media.matches?null:lit}:{mode:'blind'});
}
function select(i){if(mode==='train'){selected=i;o.solo.value=String(i);paint();}}
function edit(i,n){
 if(mode!=='train'||!SLOTS[i]||sizes[i]===n||!Number.isInteger(n)||n<SLOTS[i][0]||n>SLOTS[i][1])return;
 stop();sizes=[...sizes];sizes[i]=n;drawBuild();bmsg('声部 '+(i+1)+' 调到锚音以上 '+n+' 半音。请试听 B。');
}
const scene=mountResonance(get('canvas'),select,edit);
if(!scene.available){get('canvas').hidden=true;get('fallback').hidden=false;}
function drawBuild(){
 [o.goal.value,o.root.value,o.middle.value,o.high.value,o.solo.value]=[goal,root,sizes[1],sizes[2],selected].map(String);
 get('builder-info').textContent='B 的三个音：'+pitches().map(noteName).join(' · ')+'。3D 高度用于调半音，不是乐器校准。';paint();
}
function drawDeck(){
 const k=current();get('position').textContent=verdict?'12 题均已锁定。答案与逐题试听见下方复盘。':k?'第 '+k.id+' / '+deck.length+' 题。听完当前三音，再选一项锁定首答。':'';
 get('blind-play').disabled=!k||busy;
 for(const b of get('qualities').children)b.disabled=!k||!heard||busy;
 get('review').hidden=mode!=='test'||!verdict;
}
function explanation(){
 const t=deck[reviewIndex],q=TRIADS[t.quality],p=contrastAtReview(t),entered=verdict.rows[reviewIndex].answered;
 get('explain').textContent='选择：'+TRIADS[entered].label+'。规则：'+q.label+'的两个相邻三度是 '+q.intervals.join(' 和 ')+' 半音。原题音高（由低到高）：'+t.pitches.map(noteName).join('、')+'。'+
  (t.quality==='augmented'?'三个音级对称；对照只选一个方便的起点，不把它当唯一根音。':'对照把相同音级改成以 '+noteName(p.root)+' 为根的密集三度叠置。');
}
function drawReview(){
 const ul=get('subtotals'),sel=get('review-trial');ul.replaceChildren();sel.replaceChildren();
 if(!verdict){get('result').textContent='';get('explain').textContent='';return;}
 get('result').dataset.state=verdict.pass?'pass':'retry';
 get('result').textContent='这组首次作答 '+verdict.correct+'/'+deck.length+'。每题首答已锁定，复盘只供比较。';
 for(const q of QUALITIES){
  const x=verdict.totals[q],li=document.createElement('li');li.textContent=TRIADS[q].label+'：'+x.correct+'/'+x.n;
  li.dataset.quality=q;ul.append(li);
 }
 for(const x of verdict.rows)sel.append(option(x.id-1,'第 '+x.id+' 题：'+TRIADS[x.answered].label+' → '+TRIADS[x.expected].label));
 sel.value=String(reviewIndex);explanation();
}
function newBank(){
 const a=new Uint32Array(1);
 if(globalThis.crypto?.getRandomValues)globalThis.crypto.getRandomValues(a);else a[0]=Date.now()>>>0;
 deck=newTrialSet(a[0]);answers=[];heard=false;verdict=null;reviewIndex=0;
 testStatus.textContent='先听第 1 题，复盘前不显示正确性。';drawDeck();drawReview();
}
function stage(){
 for(const k of ['train','test'])get(k).setAttribute('aria-pressed',String(k===mode));
 for(const k of ['construction','train-controls'])get(k).hidden=mode!=='train';
 for(const k of ['auditory','test-controls'])get(k).hidden=mode!=='test';
 get('code').textContent=mode==='train'?'BUILD / 01':'CLOSED FORGE / 02';
 get('title').textContent=mode==='train'?'改变一个音、重听整个和弦':'闭箱听辨 · 12 题';
 get('brief').textContent=mode==='train'?'试听目标 A，再移动 B 的两个可调声部。锚音相同，单听可以检查改的是哪一个音。':'听三音合响，为每题锁定第一个选择。听辨时不显示音高、转位或灯光线索。';
 get('stage-info').textContent=mode==='train'?'半音位置可见':'闭箱 · 无视觉线索';
 get('stage-note').textContent=mode==='train'?'拖动右边两个共鸣柱的音栓或用表单调半音；点柱子可选为独听声部。':'闭箱画面在每题及播放中都相同。和弦音同时起响；不要求辨认根音。';
 if(mode==='train'){get('review').hidden=true;status.textContent='试听 A 的目标，再单独检查 B 的声部。';drawBuild();}
 else {if(!deck)newBank();status.textContent=verdict?'整组已完，可逐题复盘。':'按钮会播放三个同响的音；播放后再选择。';drawDeck();if(verdict)drawReview();paint();}
}
for(const k of ['train','test'])get(k).addEventListener('click',()=>{if(mode!==k){stop();mode=k;stage();}});
o.goal.addEventListener('change',()=>{stop();goal=o.goal.value;drawBuild();bmsg('新目标已选。先听参考 A。');});
o.root.addEventListener('change',()=>{stop();root=Number(o.root.value);drawBuild();bmsg('锚音已变，B 的相对间隔未变。');});
o.middle.addEventListener('change',()=>edit(1,Number(o.middle.value)));
o.high.addEventListener('change',()=>edit(2,Number(o.high.value)));
o.solo.addEventListener('change',()=>select(Number(o.solo.value)));
get('check-build').addEventListener('click',()=>{
 const made=classify(pitches()).quality,rule=TRIADS[goal];
 bmsg(made===goal?'B 已造出'+rule.label+'：原位相邻两个三度相隔 '+rule.intervals.join(' 和 ')+' 半音。':
  'B '+(made?'目前是'+TRIADS[made].label:'没有组成三个可按三度叠置的不同音级')+'。目标两段距离为 '+rule.intervals.join(' 和 ')+' 半音；再听 A/B。',made===goal?'pass':'retry');
});
function lock(q){
 if(mode!=='test'||!current()||!heard||busy||!QUALITIES.includes(q))return;
 answers.push(q);heard=false;
 if(answers.length===deck.length){
  verdict=scoreSet(deck,answers);testStatus.textContent='整组完成。下方开放每题 A/B、首答与结构说明。';status.textContent='原题和弦可以在复盘重听。';drawReview();
 }else{testStatus.textContent='上一题已锁定，尚未公布答案。';status.textContent='准备好后，播放新的三音和弦。';}
 drawDeck();paint();if(!verdict)get('blind-play').focus({preventScroll:true});
}
function stop(){
 ++serial;clearTimeout(timer);busy=false;lit=null;
 for(const o of nodes){try{o.stop();}catch{}}
 nodes.clear();
}
function note(n,start){
 const t=start+n.start,o=ctx.createOscillator(),g=ctx.createGain();
 if(!waves.has(n.timbre)){
  const a=new Float32Array(TONES[n.timbre]);waves.set(n.timbre,ctx.createPeriodicWave(new Float32Array(a.length),a));
 }
 o.setPeriodicWave(waves.get(n.timbre));o.frequency.setValueAtTime(hertz(n.pitch),t);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.11,t+.025);
 g.gain.exponentialRampToValueAtTime(.055,t+n.seconds-.088);g.gain.linearRampToValueAtTime(0,t+n.seconds);
 o.connect(g).connect(bus);
 o.onended=()=>{nodes.delete(o);o.disconnect();g.disconnect();};nodes.add(o);o.start(t);o.stop(t+n.seconds);
}
async function play(plan,label,trial=null,highlight=null){
 stop();const id=serial;busy=true;lit=highlight;if(mode==='test')drawDeck();paint();
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Web Audio unavailable');
  if(!ctx){ctx=new Audio();bus=ctx.createGain();bus.gain.value=.18;bus.connect(ctx.destination);}
  if(ctx.state!=='running')await ctx.resume();if(id!==serial)return;
  const t=ctx.currentTime+TEST_BEFORE,end=t+plan.duration;for(const n of plan.notes)note(n,t);
  status.textContent='正在试听 '+label+'。';
  const done=()=>{
   if(id!==serial)return;
   const rest=end-ctx.currentTime;if(rest>.028){timer=window.setTimeout(done,Math.max(38,rest*1000));return;}
   busy=false;lit=null;
   if(trial&&trial===current()&&mode==='test'){heard=true;testStatus.textContent='已听完。选择一项即锁定首答。';}
   status.textContent=label+' · 已听完。';if(mode==='test')drawDeck();paint();
  };
  timer=window.setTimeout(done,(end-ctx.currentTime+.032)*1000);
 }catch{
  if(id!==serial)return;
  stop();if(mode==='test')drawDeck();paint();status.textContent='无法播放合成音。请恢复后重试；未听完不记录选择。';
 }
}
function stopClick(){stop();if(mode==='test')drawDeck();paint();status.textContent='试听已停止。';}
get('stop').addEventListener('click',stopClick);get('review-stop').addEventListener('click',stopClick);
get('ref').addEventListener('click',()=>{if(mode==='train')void play(soundPlan(triadFromRoot(root,goal),'glass'),'A · 目标和弦');});
get('built').addEventListener('click',()=>{if(mode==='train')void play(soundPlan(pitches(),'glass'),'B · 你的和弦',null,'all');});
get('single').addEventListener('click',()=>{if(mode==='train')void play(soundPlan(pitches(),'glass',{solo:selected}),'B · 单声部',null,selected);});
get('arpegg').addEventListener('click',()=>{if(mode==='train')void play(soundPlan(pitches(),'glass',{arpeggio:true}),'B · 逐个音');});
get('blind-play').addEventListener('click',()=>{const q=current();if(mode==='test'&&q&&!busy)void play(soundPlan(q.pitches,q.timbre),'当前和弦',q);});
get('review-trial').addEventListener('change',()=>{reviewIndex=Number(get('review-trial').value);explanation();});
get('review-a').addEventListener('click',()=>{if(verdict){const t=deck[reviewIndex];void play(soundPlan(t.pitches,t.timbre),'复盘 A · 原题');}});
get('review-b').addEventListener('click',()=>{if(verdict){const t=deck[reviewIndex];void play(soundPlan(contrastAtReview(t).comparison,t.timbre,{arpeggio:true}),'复盘 B · 逐个听三度叠置');}});
get('new').addEventListener('click',()=>{if(mode==='test'&&verdict){stop();newBank();stage();}});
media.addEventListener?.('change',paint);window.addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&busy)stopClick();});
stage();
