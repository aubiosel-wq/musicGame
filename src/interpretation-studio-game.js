import {BEATS,REGIONS,STUDIES,ENVELOPES,compilePerformance,cumulative,regionTimes,scoreAnswers,evidenceCsv,tempoMidi,midiHz,noteName} from './interpretation-studio-model.js';
import {mountInterpretation} from './interpretation-studio-scene.js';
import {downloadFile} from './download.js';
const get=id=>document.getElementById('is-'+id),media=window.matchMedia('(prefers-reduced-motion: reduce)');
const labels={expand:'B 更长 · 拉长',compress:'B 更短 · 压缩',same:'等长'};
const status=get('status'),audioStatus=get('audio-status'),report=get('report'),readout=get('audit-rows'),total=get('total'),choices=get('choices');
let mode='guide',study=STUDIES[mode],region=0,heard=new Set(),result=null,first=null,revealed=false,reduced=media.matches;
let ctx=null,out=null,waves=new Map(),voices=new Set(),active=null,serial=0,doneTimer=0,raf=0;
const option=(v,t)=>{const e=document.createElement('option');e.value=String(v);e.textContent=t;return e;};
function fillSelect(select){
 select.append(option('','请选择'));
 for(const [v,label]of Object.entries(labels))select.append(option(v,label));
}
fillSelect(total);
for(const r of REGIONS){
 const b=document.createElement('button'),s=document.createElement('span');b.type='button';b.dataset.region=String(r.i);
 b.append(r.label,s);s.textContent='第 '+(r.i+1)+' 小节';b.addEventListener('click',()=>choose(r.i));get('regions').append(b);
 const f=document.createElement('label'),c=document.createElement('select');
 c.id='is-region-'+r.i;c.dataset.choice=String(r.i);f.htmlFor=c.id;
 f.append('第 '+(r.i+1)+' 小节 · '+r.label,c);fillSelect(c);choices.append(f);
 c.addEventListener('change',onEdit);
}
total.addEventListener('change',onEdit);
const setters=[...choices.querySelectorAll('select')];
function onEdit(){
 result=null;drawReport();
}
const visible=()=>mode==='guide'||revealed;
function message(s,k=''){status.textContent=s;status.dataset.state=k;}
function drawScene(){
 const time=active?.side&&ctx&&!reduced?(ctx.currentTime-active.when)*1000:null;
 get('canvas').dataset.isPhase=visible()?'evidence':'neutral';
 get('canvas').dataset.isMotion=reduced?'reduced':'full';
 scene.render({study,region,visible:visible(),side:visible()&&!reduced?active?.side:null,cursor:visible()?time:null});
}
function choose(i){
 if(!REGIONS[i])return;
 region=i;drawChoice();
}
function drawChoice(){
 for(const b of get('regions').children)b.setAttribute('aria-pressed',String(Number(b.dataset.region)===region));
 get('view').textContent='第 '+(region+1)+' 小节 · '+(visible()?'真实时间轨道':'中性谱面轨道');
 drawScene();
}
const scene=mountInterpretation(get('canvas'),choose);
if(!scene.available){get('canvas').hidden=true;get('fallback').hidden=false;}
const signed=n=>n>0?'+'+n:String(n);
function drawAudit(){
 const audit=get('audit');audit.hidden=!visible();
 // Do not populate the transfer timing ledger until the player deliberately unlocks review.
 readout.replaceChildren();
 if(!visible())return;
 const put=(a,b)=>{const d=document.createElement('dt'),e=document.createElement('dd');d.textContent=a;e.textContent=b;readout.append(d,e);};
 for(const r of REGIONS){
  const x=regionTimes(study,r.i);
  put('第 '+(r.i+1)+' 小节','A '+x.a0+'–'+x.a1+' ms（'+x.a+' ms） / B '+x.b0+'–'+x.b1+' ms（'+x.b+' ms） · Δ '+signed(x.delta)+' ms');
 }
 const [a,b]=study.versions.map(v=>cumulative(v.ms).at(-1));
 put('总时长','A '+a+' ms / B '+b+' ms · Δ '+signed(b-a)+' ms');
}
function drawReport(){
 const list=get('issues');list.replaceChildren();report.dataset.state=result?.pass?'pass':result?'retry':'';
 get('reveal').hidden=mode==='guide'||!first||revealed;
 if(!result){
  report.textContent='尚无当前回执。'+(mode==='transfer'&&first?' 首答仍保留，调整后可复盘。':'');
  return;
 }
 const count='标对 '+result.count+'/4 小节；总时长判断'+(result.whole?'正确。':'不符。');
 const record=mode==='transfer'?(result===first?' 本次为首答。':' 复盘不覆盖首答：'+first.count+'/4 小节，总时长'+(first.whole?'正确。':'不符。')):'';
 report.textContent=(result.pass?'时序核验通过。':'还有时序标注待核对。')+count+record;
 if(!visible())return;
 for(const p of result.parts){
  if(p.pass)continue;
  const li=document.createElement('li'),x=regionTimes(study,p.i);
  li.textContent='第 '+(p.i+1)+' 小节：'+labels[p.target]+'（Δ '+signed(x.delta)+' ms）。';li.dataset.issue=String(p.i);list.append(li);
 }
 if(!result.whole){const li=document.createElement('li');li.textContent='总时长：'+labels[result.global]+'。';li.dataset.total='true';list.append(li);}
}
function drawScore(){
 const root=get('score');root.replaceChildren();
 for(const r of REGIONS){
  const item=document.createElement('li'),n=study.notes.filter(n=>n.beat>=r.start&&n.beat<r.end);
  const voice=(v)=>n.filter(n=>n.voice===v).map(n=>noteName(n.pitch)+'〔拍 '+(1+n.beat-r.start)+'，时值 '+n.length+'〕').join(' · ');
  item.textContent='第 '+(r.i+1)+' 小节，旋律：'+voice('upper')+'；低音：'+voice('bass')+'。';
  root.append(item);
 }
}
function load(){
 study=STUDIES[mode];region=0;heard=new Set();result=null;first=null;revealed=false;
 for(const s of [...setters,total])s.value='';
 for(const m of ['guide','transfer'])get(m).setAttribute('aria-pressed',String(m===mode));
 get('case-code').textContent=study.code+' / '+study.key+' / 3/4';
 get('case-title').textContent=study.name;
 get('case-text').textContent=mode==='guide'?'查看 A/B 同一总起点的时间轨道；一拍更短不代表整个小节更短。':'新乐句与新音区；先完整听 A 和 B，再提交。验收前没有计时线、起音数据或听音进度。';
 audioStatus.textContent='两版用同一个谱面，相同的力度和发声包络。';
 message(mode==='guide'?'从整句试听，或比较所选小节。':'先完整听过两版；中途停止不算完成。');
 drawChoice();drawScore();drawAudit();drawReport();
}
for(const m of ['guide','transfer'])get(m).addEventListener('click',()=>{if(mode!==m){stop();mode=m;load();}});
get('grade').addEventListener('click',()=>{
 if(mode==='transfer'&&(!heard.has('A')||!heard.has('B'))){message('请先完整听完 A 和 B。','retry');return;}
 if(setters.some(i=>!i.value)||!total.value){message('请标注四个小节和整个乐句。','retry');return;}
 result=scoreAnswers(study,setters.map(s=>s.value),total.value);
 if(mode==='transfer'&&!first)first=result;
 message(result.pass?'通过。核验的是时间，不是演绎喜好。':'已登记回执；可重新试听再标注。',result.pass?'pass':'retry');
 drawReport();
});
get('reveal').addEventListener('click',()=>{
 if(mode==='transfer'&&first){revealed=true;message('已进入复盘；首次结果不会改写。');drawChoice();drawAudit();drawReport();}
});
get('reset').addEventListener('click',()=>{
 for(const c of [...setters,total])c.value='';
 result=null;drawReport();message('标注已清空。'+(first?'首次回执保留。':''));
});
let urls=new Set();
function share(blob,ext,tail){
 if(!visible())return;
 const {url}=downloadFile(blob,'overtone-'+study.id+'-'+tail,ext);urls.add(url);
 window.setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url);},60000);
}
get('csv').addEventListener('click',()=>share(new Blob([evidenceCsv(study)],{type:'text/csv;charset=utf-8'}),'csv','timing-audit'));
for(const side of ['A','B'])get('midi-'+side.toLowerCase()).addEventListener('click',()=>share(new Blob([tempoMidi(study,side)],{type:'audio/midi'}),'mid',side.toLowerCase()));
function stop(){
 ++serial;cancelAnimationFrame(raf);clearTimeout(doneTimer);
 if(ctx)for(const o of voices){try{o.stop(ctx.currentTime);}catch{}}
 voices.clear();active=null;
}
const tones={upper:[0,1,.47,.25,.11,.05],bass:[0,1,.23,.14,.06],edge:[0,1,.23]};
const pan={upper:.11,bass:-.13,edge:0};
function oscillator(e,start){
 const when=start+e.atMs/1000,o=ctx.createOscillator(),g=ctx.createGain(),s=ctx.createStereoPanner?.();
 if(!waves.has(e.voice)){
  const a=new Float32Array(tones[e.voice]);
  waves.set(e.voice,ctx.createPeriodicWave(new Float32Array(a.length),a));
 }
 o.setPeriodicWave(waves.get(e.voice));o.frequency.setValueAtTime(midiHz(e.pitch),when);
 g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(e.peak,when+e.attackMs/1000);
 g.gain.exponentialRampToValueAtTime(e.peak*e.sustain,when+e.decayMs/1000);
 g.gain.linearRampToValueAtTime(0,when+e.gateMs/1000);
 o.connect(g);if(s){s.pan.value=pan[e.voice];g.connect(s).connect(out);}else g.connect(out);
 voices.add(o);o.onended=()=>voices.delete(o);o.start(when);o.stop(when+(e.gateMs+2)/1000);
}
async function play(events,durationMs,label,side=null){
 stop();const id=serial,session=mode;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Audio not supported');
  if(!ctx){ctx=new Audio();out=ctx.createGain();out.gain.value=.84;out.connect(ctx.destination);}
  if(ctx.state!=='running')await ctx.resume();
  if(id!==serial)return;
  const when=ctx.currentTime+.08,end=when+durationMs/1000;
  for(const e of events)oscillator(e,when);
  active={side,when};drawScene();
  audioStatus.textContent='正在试听 '+label+'。'+(mode==='transfer'&&!revealed?'无播放位置提示。':'');
  const done=()=>{
   if(id!==serial)return;
   const remaining=end-ctx.currentTime;
   if(remaining>.025){doneTimer=window.setTimeout(done,Math.max(36,remaining*1000));return;}
   active=null;cancelAnimationFrame(raf);drawScene();
   if(side&&session===mode)heard.add(side);
   audioStatus.textContent=label+' · 已听完。';
  };
  const frame=()=>{if(id===serial&&active&&side&&visible()&&!reduced){drawScene();raf=requestAnimationFrame(frame);}};
  doneTimer=window.setTimeout(done,(end-ctx.currentTime+.030)*1000);
  if(side&&visible()&&!reduced)raf=requestAnimationFrame(frame);
 }catch{
  if(id!==serial)return;
  stop();drawScene();audioStatus.textContent='无法播放音频。请检查浏览器声音权限。';
 }
}
for(const side of ['A','B'])get('play-'+side.toLowerCase()).addEventListener('click',()=>{
 const audio=compilePerformance(study,side);void play(audio.events,audio.durationMs,'完整 '+side,side);
});
get('zoom').addEventListener('click',()=>{
 const a=compilePerformance(study,'A',region),b=compilePerformance(study,'B',region);
 const offset=a.durationMs+370,mark=(atMs)=>({atMs,pitch:83,voice:'edge',...ENVELOPES.edge});
 const events=[mark(0),...a.events,mark(a.durationMs),mark(offset),...b.events.map(n=>({...n,atMs:n.atMs+offset})),mark(offset+b.durationMs)];
 void play(events,offset+b.durationMs+60,'第 '+(region+1)+' 小节 A → B');
});
get('stop').addEventListener('click',()=>{stop();drawScene();audioStatus.textContent='试听已停止。';});
media.addEventListener?.('change',e=>{reduced=e.matches;drawScene();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active){stop();drawScene();audioStatus.textContent='页面已隐藏，试听停止。';}});
window.addEventListener('pagehide',()=>{stop();for(const url of urls)URL.revokeObjectURL(url);urls.clear();});
load();
