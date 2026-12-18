import{MODES,COUNTS,freshPatch,patchSize,patchAccent,pulsePlan,scorePatch,countName,routeScore}from'./pulse-chamber-model.js';
import{mountPulseChamber}from'./pulse-chamber-scene.js';
const get=k=>document.getElementById('pc-'+k),media=window.matchMedia('(prefers-reduced-motion: reduce)');
const select=[],patches={guide:freshPatch(),transfer:freshPatch()};
let mode='guide',unlocked=false,passed=false,phase=null;
let ctx=null,bus=null,serial=0,timer=0,animation=0,nodes=new Set(),active=false;
const selected=()=>patches[mode],brief=()=>MODES[mode];
const create=(tag,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e;};
const opt=(v,txt)=>{const e=create('option',txt);e.value=String(v);return e;};
for(let b=0;b<4;b++){
 const box=create('label','第 '+(b+1)+' 拍的击点'),s=create('select');s.id='pc-beat-'+(b+1);box.htmlFor=s.id;
 for(const n of COUNTS)s.append(opt(n,n+' · '+countName(n)));
 s.addEventListener('change',()=>size(b,Number(s.value)));box.append(s);get('tools').append(box);select.push(s);
}
const scene=mountPulseChamber(get('canvas'),e=>{
 if(e.kind==='size')size(e.b,e.n);
 else {const a=selected().accent;accent(a?.[0]===e.b&&a?.[1]===e.j?null:[e.b,e.j]);}
});
if(!scene.available){get('canvas').hidden=true;get('fallback').hidden=false;}
function paint(){
 get('canvas').dataset.pcMotion=media.matches?'reduced':'full';
 scene.render({mode,patch:selected(),passed,phase:media.matches?null:phase});
}
const report=(txt,state='')=>{get('verdict').textContent=txt;get('verdict').dataset.state=state;};
function draw(){
 const p=selected(),rows=routeScore(p),form=get('accent'),board=get('ledger');
 board.replaceChildren();form.replaceChildren(opt('','不放重音'));
 rows.forEach((row,b)=>{
  select[b].value=String(p.groups[b]);
  const cell=create('article'),h=create('h3','第 '+(b+1)+' 拍 · '+countName(p.groups[b])),x=create('p');
  row.forEach((v,i)=>{
   if(i)x.append(' / ');
   const k=v.label+(v.accent?'（重）':'');
   x.append(v.accent?create('strong',k):k);
   form.append(opt(b+':'+i,'第 '+(b+1)+' 拍的第 '+(i+1)+' 击，'+v.label));
  });
  cell.append(h,x);board.append(cell);
 });
 form.value=p.accent?.join(':')||'';
 const beat=60/brief().tempo;get('total').textContent='每拍 '+(beat*1000).toFixed(1)+' ms（展示值，经四舍五入）；一圈 '+(4*beat).toFixed(3)+' s。线路从第 4 拍末直接折返第 1 拍。';
 paint();
}
function setup(){
 const k=brief();
 for(const id of ['guide','transfer'])get(id).setAttribute('aria-pressed',String(id===mode));
 get('transfer').disabled=!unlocked;get('code').textContent=k.code;get('title').textContent=k.title;
 get('request').textContent='从第 1 到第 4 拍，分别安装 '+k.groups.join('、')+' 个等距击点。只把第 '+(k.accent[0]+1)+' 拍的第 '+(k.accent[1]+1)+' 击设为线路重音。第一击都在本拍拍头。';
 get('clock').textContent='♩ = '+k.tempo+' BPM · 4 × ♩';
 get('audio').textContent='试听以两圈连续呈现，低声的参照在每拍起点，不随击点数量改变。';
 report(mode==='guide'?'先试改一拍，比较 A 与 B；验收引导后开放铜穹顶委托。':'根据新的书面要求组装，不会替你标示应选的击点。');
 draw();
}
function stop(){
 ++serial;clearTimeout(timer);cancelAnimationFrame(animation);phase=null;active=false;
 get('stop').disabled=true;
 for(const n of nodes)try{n.stop();}catch{}
 nodes.clear();
}
function edited(){
 const wasPlaying=active;stop();passed=false;
 report('线路已改，验收将使用当前排布。');
 if(wasPlaying)get('audio').textContent='线路改变，旧试听已停止。';
 draw();
}
function size(b,n){if(selected().groups[b]!==n){patches[mode]=patchSize(selected(),b,n);edited();}}
function accent(a){patches[mode]=patchAccent(selected(),a);edited();}
get('accent').addEventListener('change',e=>accent(e.target.value?e.target.value.split(':').map(Number):null));
for(const id of ['guide','transfer'])get(id).addEventListener('click',()=>{
 if(mode===id||id==='transfer'&&!unlocked)return;
 stop();mode=id;passed=false;setup();
});
get('reset').addEventListener('click',()=>{patches[mode]=freshPatch();edited();});
get('check').addEventListener('click',()=>{
 const result=scorePatch(selected(),brief());passed=result.pass;
 const groups=(result.correct===4?'4/4 拍编组正确':'编组 '+result.correct+'/4 正确'),accent=result.accent?'重音正确':'重音位置不符合委托';
 const hint=mode==='guide'&&!result.pass?'。再核对书面槽位顺序；第一个击点记为拍头。':'。';
 const extra=result.pass?(mode==='guide'?'铜穹顶委托已开放。':'新线路已验收。相同拍长容纳了不同击点数。'):'';
 report(groups+'，'+accent+'；固定四分拍网格'+(result.grid?'正确':'未通过')+hint+extra,result.pass?'pass':'retry');
 if(mode==='guide'&&result.pass){unlocked=true;get('transfer').disabled=false;}
 paint();
});
function sound(e,lead){
 const t=lead+e.at,o=ctx.createOscillator(),g=ctx.createGain(),ref=e.kind==='grid',life=ref?.083:.059;
 o.type=ref?'sine':'triangle';o.frequency.setValueAtTime(e.hz,t);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(e.amp,t+.005);
 g.gain.exponentialRampToValueAtTime(.0002,t+life-.008);g.gain.linearRampToValueAtTime(0,t+life);
 o.connect(g).connect(bus);nodes.add(o);
 o.onended=()=>{nodes.delete(o);o.disconnect();g.disconnect();};o.start(t);o.stop(t+life);
}
async function listen(kind){
 stop();const id=serial;active=true;get('stop').disabled=false;
 const label={reference:'A · 固定四分拍',layered:'B · 当前线路与四分拍',line:'当前线路独听'}[kind];
 const plan=pulsePlan(selected(),brief().tempo,{grid:kind!=='line',line:kind!=='reference'});
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Web Audio unavailable');
  if(!ctx){ctx=new Audio();bus=ctx.createGain();bus.gain.value=.24;bus.connect(ctx.destination);}
  if(ctx.state!=='running')await ctx.resume();if(id!==serial)return;
  const lead=ctx.currentTime+.115,end=lead+plan.duration;
  for(const e of plan.events)sound(e,lead);
  get('audio').textContent='正在试听 '+label+'，两圈无额外停顿。';
  const drawProgress=()=>{
   if(id!==serial||media.matches)return;
   const t=ctx.currentTime-lead;phase=t>=0&&ctx.currentTime<end?t/plan.quarter:null;paint();
   animation=requestAnimationFrame(drawProgress);
  };
  if(!media.matches)animation=requestAnimationFrame(drawProgress);
  const done=()=>{
   if(id!==serial)return;
   const rest=end-ctx.currentTime;if(rest>.014){timer=window.setTimeout(done,Math.max(29,rest*1000));return;}
   stop();paint();get('audio').textContent=label+' · 两圈完整播放。';
  };
  timer=window.setTimeout(done,(end-ctx.currentTime+.025)*1000);
 }catch{
  if(id!==serial)return;stop();paint();get('audio').textContent='目前无法播放合成声；仍可使用时间清单和验收。';
 }
}
for(const id of ['reference','layered','line'])get(id).addEventListener('click',()=>void listen(id));
function stopClick(){stop();paint();get('audio').textContent='试听已停止。';}
get('stop').addEventListener('click',stopClick);
media.addEventListener?.('change',paint);window.addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)stopClick();});
setup();
