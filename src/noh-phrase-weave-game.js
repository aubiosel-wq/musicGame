import {ROUNDS,SCOPE,SOURCES,publicMeta,candidateActions,draft,baselinePlan,changedPlan,grade,textEvidence,reviewEvidence} from './noh-phrase-weave-model.js';
import {mountNoh} from './noh-phrase-weave-scene.js';
import {nohAudio,localPlan} from './noh-phrase-weave-audio.js';
const $=id=>document.getElementById('nw-'+id);
const el=(tag,t)=>Object.assign(document.createElement(tag),{textContent:t});
const state=Object.fromEntries(['guide','transfer'].map(id=>[id,{hearing:{answer:draft(),rec:new Set()},text:{answer:draft()}}]));
const adm={hearing:false,text:false},forced=matchMedia('(forced-colors: active)'),audio=nohAudio(),canvas=$('canvas');
let mode='guide',lane='hearing',phase='before',take='A',marker='moved',busy=false,revision=0,owner=null,outOfView=document.hidden;
const r=()=>ROUNDS[mode],meta=()=>publicMeta(r()),s=()=>state[mode][lane],answer=()=>s().answer;
const phases={before:'原始',probe:'调整后'},markerName={moved:'受到影响',held:'同处仍不变'};
const display = t=>Number.isFinite(t)?t.toFixed(2):'—';
const explain={
 'choose-following-take':'还没辨别哪个版本的短音移动与共同敲击变形有关。',
 'need-truly-moved-witness':'请标出实际移动的内部短音，并核对调整后的绝对时刻。只有邻近敲击也明显移动才算证据。',
 'need-local-still-witness':'请在另一个版本找同样处于变化区、却保留原来发音时刻的短音。两头原本没变的位置不算。',
};
const scope=document.createElement('details'),srcs=el('p','官方出处：'),list=document.createElement('ul');
list.append(...SCOPE.map(x=>el('li',x)));
for(const [label,key] of [['日本艺术文化振兴会 · 能乐节奏','japanArtsRhythm'],['国立能乐堂 · 表演说明','nationalNohTheatre'],['囃子的乐器','hayashiContext'],['东京艺术大学 · 邦乐','geidai2026']]){
 const link=el('a',label);link.href=SOURCES[key];srcs.append(link,'　');
}
scope.append(el('summary','读能乐语境与本室模拟边界'),list,srcs);$('brief').after(scope);
const stage=mountNoh(canvas,{onPick(a){
 if(a.kind==='phase')choosePhase(a.phase);
 else if(a.kind==='take')chooseTake(a.take);
 else if(a.kind==='time')flag(marker,{take:a.take,observedAt:nearest(a.seconds)});
},onStep(delta){moveTime(delta);}});
function presentation(){
 const visual=!!stage&&!forced.matches;canvas.hidden=!visual;$('fallback').hidden=visual;
 if(!visual||outOfView)stage?.suspend();
 draw();if(visual&&!outOfView)stage.resume();
}
forced.addEventListener?.('change',presentation);
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional preference */}
function draw(){
 if(!stage||outOfView||canvas.hidden)return;
 const a=answer(),pair={};
 for(const k of ['moved','held']){
  const q=a[k];pair[k]=q&&['A','B'].includes(q.take)&&Number.isFinite(q.observedAt)?{...q}:null;
 }
 stage.render({seconds:meta().seconds,take,phase,activeMarker:marker,markers:pair});
}
function nearest(seconds){
 if(!Number.isFinite(seconds))return null;
 const times=candidateActions(r()).times;
 return times[Math.round(Math.max(0,Math.min(meta().seconds,seconds))*20)];
}
function clearGrade(){
 $('result').textContent='';delete $('result').dataset.pass;delete $('result').dataset.route;
 $('errors').replaceChildren();
}
function flag(which,patch){
 if(!Object.hasOwn(markerName,which))return;
 const a=answer(),f={take:null,token:null,observedAt:null,...a[which],...patch};
 if(f.take!==null&&!['A','B'].includes(f.take))return;
 if(f.token!==null&&!candidateActions(r()).tokens.includes(f.token))return;
 if(f.observedAt!==null&&(!Number.isFinite(f.observedAt)||f.observedAt<0||f.observedAt>meta().seconds))return;
 a[which]=f;clearGrade();update();
 $('state').textContent=markerName[which]+'证据：'+(f.take??'未选版本')+' · '+(f.token!==null?'第 '+f.token+' 个短音':'未选短音')+' · '+display(f.observedAt)+' 秒。';
}
function moveTime(delta){
 const f=answer()[marker];if(!Number.isFinite(f?.observedAt))return;
 flag(marker,{observedAt:nearest(f.observedAt+delta*.05)});
}
function stop(msg='',returnFocus=false){
 ++revision;audio.stop();busy=false;
 if(returnFocus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;if(msg)$('audio').textContent=msg;
}
function choosePhase(candidate){
 if(!Object.hasOwn(phases,candidate)||phase===candidate)return;
 stop('共同参照已切换，不自动播放。');phase=candidate;update();
}
function chooseTake(candidate){
 if(!['A','B'].includes(candidate)||take===candidate)return;
 stop('已换试听版本，不自动播放。');take=candidate;update();
}
function update(){
 const a=answer(),also=a[marker];
 for(const id of ['guide','transfer'])$(id).setAttribute('aria-pressed',String(id===mode));
 $('transfer').disabled=!adm[lane];
 for(const id of ['before','probe'])$(id).setAttribute('aria-pressed',String(phase===id));
 for(const v of ['A','B'])$('take-'+v.toLowerCase()).setAttribute('aria-pressed',String(v===take));
 for(const id of ['moved','held']){
  $('marker-'+id).setAttribute('aria-pressed',String(marker===id));
  $(id+'-take').value=a[id]?.take??'';$(id+'-token').value=a[id]?.token??'';
  $(id+'-time').value=Number.isFinite(a[id]?.observedAt)?display(a[id].observedAt):'';
 }
 $('following').value=a.followingTake??'';
 $('location').textContent=take+' · '+phases[phase]+' · 当前放置「'+markerName[marker]+'」证据。';
 $('reference').disabled=lane==='text';
 $('local').disabled=lane==='text'||!also?.take||!Number.isFinite(also.observedAt)||also.observedAt>=meta().seconds;
 for(const id of ['earlier','later'])if($(id))$(id).disabled=!Number.isFinite(also?.observedAt);
 draw();
}
function settings(){
 const which=lane==='text';
 $('brief').textContent=(mode==='guide'?'导练':'独立换例')+' · '+meta().seconds.toFixed(2)+' 秒。A、B 调整前同源；切到调整后，敲击用同样的局部变形。判断哪版短音随之移动，哪版在参照变化处保持发音时刻。'+
  (which?' 当前仅阅读时间证据，不计听辨。':' 无需即时按键；每个见证可反复试听标记附近。');
 $('text-mode').setAttribute('aria-pressed',String(which));
 const raw=$('text-evidence');raw.hidden=!which;raw.replaceChildren();
 if(which)for(const packet of textEvidence(r()).takes){
  const box=el('section','');box.append(el('h3','版本 '+packet.take));
  for(const id of ['before','probe']){
   const data=packet[id],fmt=x=>x.map(n=>n.id+'：'+display(n.at)+' 秒').join('；');
   box.append(el('p',phases[id]+'敲击：'+fmt(data.pulse)),el('p',phases[id]+'短音：'+fmt(data.tokens)));
  }
  raw.append(box);
 }
 for(const id of ['following','moved-take','held-take'])
  $(id).replaceChildren(new Option('先选版本',''),...['A','B'].map(x=>new Option(x,x)));
 for(const id of ['moved-token','held-token'])
  $(id).replaceChildren(new Option('先选短音',''),...candidateActions(r()).tokens.map(k=>new Option('第 '+k+' 个短音',k)));
 for(const id of ['moved-time','held-time'])$(id).max=String(meta().seconds);
 update();
}
async function listen(isLocal,button){
 stop();
 if(lane!=='hearing'||$('muted').checked){$('audio').textContent='未启动声音；可以转入独立文字读证。';return;}
 const arm=isLocal?answer()[marker]?.take:take,at=isLocal?answer()[marker]?.observedAt:null;
 if(!arm)return;
 const which=phase,plan=(which==='before'?baselinePlan:changedPlan)(r(),{take:arm});
 const rendered=isLocal?localPlan(plan,at):plan;
 if(!rendered)return;
 const rev=revision,current=s(),label=arm+' 版 · '+phases[which]+(isLocal?'短窗（额外高音标记是你选的时刻）':'整段');
 busy=true;owner=button;$('stop').disabled=false;$('audio').textContent='正在启动：'+label+'。';
 try{
  if(await audio.play(rendered,()=>{
   if(rev!==revision)return;
   if(!isLocal&&current===s())current.rec.add(which+':'+arm);
   stop(label+'播放结束。',true);
  })&&rev===revision) $('audio').textContent='正在试听：'+label+'。';
 }catch{if(rev===revision)stop('音频未能启动；可转入独立读证。',true);}
}
for(const id of ['guide','transfer'])$(id).addEventListener('click',()=>{
 if(id===mode||id==='transfer'&&!adm[lane])return;
 stop('已切换例题，不自动播放。');mode=id;phase='before';take='A';marker='moved';
 clearGrade();$('state').textContent='';settings();
});
for(const id of ['before','probe'])$(id).addEventListener('click',()=>choosePhase(id));
for(const id of ['A','B'])$('take-'+id.toLowerCase()).addEventListener('click',()=>chooseTake(id));
for(const k of ['moved','held']){
 $('marker-'+k).addEventListener('click',()=>{marker=k;update();});
 $(k+'-take').addEventListener('change',e=>flag(k,{take:e.currentTarget.value||null}));
 $(k+'-token').addEventListener('change',e=>flag(k,{token:e.currentTarget.value===''?null:Number(e.currentTarget.value)}));
 $(k+'-time').addEventListener('change',e=>flag(k,{observedAt:e.currentTarget.value===''?null:nearest(Number(e.currentTarget.value))}));
}
$('earlier')?.addEventListener('click',()=>moveTime(-1));
$('later')?.addEventListener('click',()=>moveTime(1));
$('following').addEventListener('change',e=>{answer().followingTake=e.currentTarget.value||null;clearGrade();});
$('reference').addEventListener('click',e=>listen(false,e.currentTarget));
$('local').addEventListener('click',e=>listen(true,e.currentTarget));
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('muted').addEventListener('change',()=>{if(busy)stop('已停止。');});
$('text-mode').addEventListener('click',()=>{
 stop('已切换评估方式，不自动播放。');lane=lane==='hearing'?'text':'hearing';
 if(mode==='transfer'&&!adm[lane])mode='guide';
 phase='before';take='A';marker='moved';clearGrade();$('state').textContent='';settings();
});
$('reset').addEventListener('click',()=>{
 stop('本草稿已清空。');s().answer=draft();clearGrade();$('state').textContent='另一条评估路线不受影响。';settings();
});
$('check').addEventListener('click',()=>{
 clearGrade();
 if(lane==='hearing'){
  const c=s().rec;
  if(!(c.has('before:A')||c.has('before:B'))||!c.has('probe:A')||!c.has('probe:B')){
   $('result').textContent='先完整听一个原始版本，以及调整后的 A 和 B。短窗与提前停止不计整段播放。';return;
  }
 }
 const report=grade(r(),answer());
 $('result').dataset.route=lane;$('result').dataset.pass=String(report.pass);
 if(!report.pass){
  $('result').textContent='请再比较共同敲击的局部移动，并核对两种证据。';
  $('errors').replaceChildren(...report.issues.map(x=>el('li',explain[x])));return;
 }
 const e=reviewEvidence(r()),a=answer(),m=e.witnesses.find(w=>w.token===a.moved.token),h=e.witnesses.find(w=>w.token===a.held.token);
 $('result').textContent=(lane==='text'?'文字读证':'听辨操作')+'通过。'+e.followingTake+' 版第 '+m.token+' 个短音由 '+display(m.before)+' 到 '+display(m.movedAt)+' 秒；'+
  e.heldTake+' 版第 '+h.token+' 个短音仍在 '+display(h.heldAt)+' 秒，尽管邻近实际敲击移动。独立不等于演错。';
 if(mode==='guide'){adm[lane]=true;$('transfer').disabled=false;}
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&busy){e.preventDefault();stop('已停止。',true);}});
const leave=()=>{if(outOfView)return;const msg=busy?'离开画面，试听已停止。':'尚未试听。';outOfView=true;stage?.suspend();stop(msg);};
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else{outOfView=false;presentation();}});
addEventListener('pagehide',leave);
addEventListener('pageshow',()=>{outOfView=false;presentation();});
presentation();settings();
