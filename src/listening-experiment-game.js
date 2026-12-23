import{RATE,FACTORS,LABELS,RESPONSE,CASES,fmtHz,dB,measureClip,orderedPair,orderedPreview,freshDesign,designAudit}from'./listening-experiment-model.js';
import{mountListeningRoom}from'./listening-experiment-scene.js';
const get=k=>document.getElementById('le-'+k),mk=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
const opt=(v,t)=>{const e=mk('option',t);e.value=v;return e;};
const media=window.matchMedia('(prefers-reduced-motion: reduce)');
let mode='guide',unlocked=false,inspecting='current',ctx=null,bus=null,timer=0,switchTimer=0,serial=0,lighting=null;
const cases={guide:freshDesign(),transfer:freshDesign()},cache=new Map();
const c=()=>CASES[mode],d=()=>cases[mode],nodes=new Set(),patches=[],seats=[];
function pair(flags){
 const key=mode+':'+[...flags].sort().join(',');
 if(!cache.has(key)){const sounds=orderedPair(c(),flags);cache.set(key,{sounds,measures:sounds.map(measureClip)});}
 return cache.get(key);
}
function meterPair(id){
 if(id==='current')return pair(d().flags);
 const row=c().bank.find(x=>x.id===id);return row?pair(row.patch):pair(d().flags);
}
for(const [i,k]of FACTORS.entries()){
 const l=mk('label'),x=mk('input');l.className='le-flag';x.type='checkbox';x.id='le-flag-'+k;l.append(x,LABELS[k]);get('patch').append(l);patches[i]=x;
 x.addEventListener('change',()=>toggle(i));
}
for(let i=0;i<4;i++){
 const l=mk('label','席位 '+(i+1)),x=mk('select');x.id='le-seat-'+(i+1);x.append(opt('','未排'),opt('AB','A → B'),opt('BA','B → A'));l.append(x);get('seats').append(l);seats[i]=x;
 x.addEventListener('change',()=>changeSeat(i,x.value));
 get('seat-audition').append(opt(String(i),'席位 '+(i+1)));
}
get('seat-audition').addEventListener('change',draw);
const scene=mountListeningRoom(get('canvas'),a=>a.k==='patch'?toggle(a.i):changeSeat(a.i,{'':'AB',AB:'BA',BA:''}[d().order[a.i]]));
if(!scene.available){get('canvas').hidden=true;get('fallback').hidden=false;}
function paint(){
 get('canvas').dataset.leMotion=media.matches?'reduced':'static';
 scene.render({patch:FACTORS.map(f=>d().flags.includes(f)),order:d().order,audio:media.matches?null:lighting});
}
function stop(){
 ++serial;clearTimeout(timer);clearTimeout(switchTimer);lighting=null;
 for(const n of nodes)try{n.stop();}catch{}
 nodes.clear();get('stop').disabled=true;
}
function resetReport(){
 get('result').dataset.state='';get('result').textContent='设置已更新；验收将使用当前计划。';get('result-list').replaceChildren();
}
function toggle(i){
 const k=FACTORS[i],set=new Set(d().flags);
 if(set.has(k))set.delete(k);else set.add(k);
 const hadAudio=!get('stop').disabled;stop();d().flags=[...set];resetReport();draw();
 if(hadAudio)get('sound').textContent='新的线路改变了 B；旧的试听已停止。';
}
function changeSeat(i,order){d().order[i]=order;resetReport();draw();}
function draw(){
 for(const [i,k]of FACTORS.entries())patches[i].checked=d().flags.includes(k);
 for(const [i,x]of seats.entries())x.value=d().order[i];
 get('preview-seat').disabled=!d().order[Number(get('seat-audition').value)];
 paint();table();
}
function table(){
 const measures=meterPair(inspecting).measures,e=get('measures');e.replaceChildren();
 for(const [i,m]of measures.entries()){
  const card=mk('article');card.className='le-meter-cell';card.dataset.clip=i===0?'A':'B';card.append(mk('h3',i===0?'A · 参考样本':'B · 对照样本'),
   mk('p','总样本 '+m.seconds.toFixed(3)+' s · 有效声段 RMS '+dB(m.activeRms)+' dBFS · 整段 RMS '+dB(m.rms)+' dBFS'),
   mk('p','实测起音 '+m.events.map(x=>x.onset.toFixed(3)).join(' / ')+' s'),
   mk('p','实测基频 '+m.events.map(x=>fmtHz(x.hz)).join(' / ')+' Hz'),
   mk('p','实测二次谐波比 '+m.events.map(x=>x.h2.toFixed(2)).join(' / ')),
   mk('p','实测发声时值 '+m.events.map(x=>x.duration.toFixed(3)).join(' / ')+' s'));
  e.append(card);
 }
}
function setup(){
 const trial=c();inspecting='current';get('code').textContent=mode==='guide'?'01 / FIRST ISOLATION':'02 / NEW TARGET';
 get('title').textContent=trial.title;get('question').textContent='研究委托：只改变「'+LABELS[trial.target]+'」。保持其余信号条件一致，给四个席位配平初次出现位置，再分类样本库。';
 for(const k of Object.keys(CASES))get(k).setAttribute('aria-pressed',String(mode===k));get('transfer').disabled=!unlocked;
 get('meter').replaceChildren(opt('current','目前制作的 A/B'));
 const bank=get('bank');bank.replaceChildren();
 for(const [i,row]of trial.bank.entries()){
  const a=mk('article'),h=mk('h3','对照 '+row.id),l=mk('label','判断 '+row.id),s=mk('select'),tools=mk('div');tools.className='le-buttons';
  s.id='le-label-'+i;s.append(opt('','请选择'));for(const [k,x]of Object.entries(RESPONSE))s.append(opt(k,x));
  s.value=d().labels[i];s.addEventListener('change',()=>{d().labels[i]=s.value;resetReport();});
  const listen=mk('button','试听 A/B'),m=mk('button','送检查台');listen.type=m.type='button';
  listen.addEventListener('click',()=>void play(meterPair(row.id).sounds,'AB','对照 '+row.id));
  m.addEventListener('click',()=>{inspecting=row.id;get('meter').value=row.id;table();});
  l.append(s);tools.append(listen,m);a.append(h,l,tools);bank.append(a);get('meter').append(opt(row.id,'样本库 '+row.id));
 }
 get('meter').value=inspecting;get('seat-audition').value='0';
 get('sound').textContent='本地合成片段，固定总线增益；无录音和外部媒体。';
 resetReport();draw();
}
get('meter').addEventListener('change',()=>{inspecting=get('meter').value;table();});
for(const k of Object.keys(CASES))get(k).addEventListener('click',()=>{if(mode!==k&&(k!=='transfer'||unlocked)){stop();mode=k;setup();}});
get('reset').addEventListener('click',()=>{stop();cases[mode]=freshDesign();setup();});
get('check').addEventListener('click',()=>{
 const data=designAudit(c(),d()),list=get('result-list');list.replaceChildren();
 const s=mk('li',data.stimulus?'刺激：只改变了目标因素。':'刺激：不是目标因素的单独对照；请复查 A/B 的测量。');s.dataset.metric='stimulus';s.dataset.pass=String(data.stimulus);
 const o=mk('li','顺序：'+data.hist.AB+' AB / '+data.hist.BA+' BA'+(data.balance?'，已配平。':'，未配平。'));o.dataset.metric='balance';o.dataset.pass=String(data.balance);
 list.append(s,o);
 data.archival.forEach((yes,i)=>{const t=mk('li','样本库 '+c().bank[i].id+'：'+(yes?'分类一致。':'请复查目标及其他因素。'));t.dataset.metric=c().bank[i].id;t.dataset.pass=String(yes);list.append(t);});
 const el=get('result');el.dataset.state=data.pass?'pass':'retry';
 if(data.pass&&mode==='guide'){unlocked=true;get('transfer').disabled=false;}
 el.textContent=data.pass?(mode==='guide'?'刺激控制、顺序、样本分类均通过；月光舱已开放。':'新研究计划通过本关核对，不产生受试者结果或效应结论。'):'有未通过项。研究计划和音频不会被系统自动改写。';
});
function source(clip,t){
 const b=ctx.createBuffer(1,clip.samples.length,RATE);b.copyToChannel(clip.samples,0);
 const n=ctx.createBufferSource();n.buffer=b;n.connect(bus);nodes.add(n);
 n.onended=()=>{nodes.delete(n);n.disconnect();};n.start(t);
}
async function play(sounds,order,label){
 stop();const id=serial;lighting=order[0];paint();get('stop').disabled=false;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('audio unavailable');
  if(!ctx){ctx=new Audio();bus=ctx.createGain();bus.gain.value=.28;bus.connect(ctx.destination);}
  if(ctx.state!=='running')await ctx.resume();if(id!==serial)return;
  const t=ctx.currentTime+.105;
  const stream=order.length===1?[{letter:order,clip:sounds[order==='A'?0:1],at:0}]:orderedPreview(sounds,order);
  for(const n of stream)source(n.clip,t+n.at);
  const last=stream.at(-1);get('sound').textContent='播放 '+label+'。';
  if(stream.length===2)switchTimer=window.setTimeout(()=>{if(id===serial){lighting=last.letter;paint();}},(.105+last.at)*1000);
  const end=t+last.at+last.clip.samples.length/last.clip.rate;
  function done(){
   if(id!==serial)return;const remaining=end-ctx.currentTime;if(remaining>.017){timer=window.setTimeout(done,Math.max(25,remaining*1000));return;}
   stop();paint();get('sound').textContent=label+' · 播放完成。';
  }
  timer=window.setTimeout(done,(end-ctx.currentTime+.018)*1000);
 }catch{if(id!==serial)return;stop();paint();get('sound').textContent='无法播出合成片段；原始数字测量仍可检查。';}
}
for(const k of ['a','b','ab'])get(k).addEventListener('click',()=>void play(pair(d().flags).sounds,k.toUpperCase(),'当前 '+k.toUpperCase()));
get('preview-seat').addEventListener('click',()=>{
 const i=Number(get('seat-audition').value),o=d().order[i];if(o)void play(pair(d().flags).sounds,o,'席位 '+(i+1)+' · '+o);
});
function stopClick(){stop();paint();get('sound').textContent='试听已停止。';}
get('stop').addEventListener('click',stopClick);
media.addEventListener?.('change',paint);window.addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!get('stop').disabled)stopClick();});
setup();

// The distribution annex neither loads assets nor touches the parent lesson until opened.
const distributionRoom=get('main').querySelector('#ld-annex'),distributionHost=distributionRoom?.querySelector('#ld-host');
if(distributionRoom&&distributionHost){
 let requested=false;
 const openDistribution=()=>{
  if(!distributionRoom.open||requested)return;
  requested=true;
  const pending=mk('p','正在打开同均值分布台…');pending.setAttribute('role','status');
  distributionHost.replaceChildren(pending);
  const sheet=mk('link');
  sheet.rel='stylesheet';sheet.href=new URL('./listening-distribution.css',import.meta.url).href;
  const ready=new Promise((resolve,reject)=>{
   sheet.addEventListener('load',resolve,{once:true});
   sheet.addEventListener('error',reject,{once:true});
  });
  document.head.append(sheet);
  Promise.all([ready,import('./listening-distribution-game.js')])
   .then(([,room])=>room.mountListeningDistribution(distributionRoom,distributionHost))
   .catch(()=>{
    const note=mk('p','选练暂未加载，请刷新后重试。原听辨实验仍可使用。');
    note.setAttribute('role','status');distributionHost.replaceChildren(note);
   });
 };
 distributionRoom.addEventListener('toggle',openDistribution);
 openDistribution();
}
