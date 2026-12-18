import {CASES,REGIONS,USES,LAYERS,REASONS,ROUTES,blank,summarize,assess,sample} from './rights-routing-desk-model.js';
import {mountDesk} from './rights-routing-desk-scene.js';
const $=id=>document.getElementById('rr-'+id),make=(e,t)=>{const n=document.createElement(e);if(t!=null)n.textContent=t;return n;};
let idx=0,doc=null,report=null,unlocked=false,drafts=CASES.map(blank),ctx,main,run=0,timer,nodes=[];
const caseAt=()=>CASES[idx],draft=()=>drafts[idx],controls={},drawers=[];
const scene=mountDesk($('canvas'),$('fallback'),s=>{
 if(s.layer)openDoc(s.layer,s.index,true);
 else route(s.route);
});
for(const [layer,title] of Object.entries(LAYERS)){
 const field=make('fieldset'),legend=make('legend',title),proofLabel=make('label','凭据编号'),reasonLabel=make('label','范围结论');
 const evidence=make('select'),reason=make('select');
 evidence.id='rr-'+layer+'-doc';reason.id='rr-'+layer+'-reason';
 reason.replaceChildren(new Option('待选择',''),...Object.entries(REASONS).map(([id,t])=>new Option(t,id)));
 evidence.addEventListener('change',()=>{draft()[layer].doc=evidence.value;clearResult();});
 reason.addEventListener('change',()=>{draft()[layer].reason=reason.value;clearResult();});
 proofLabel.append(evidence);reasonLabel.append(reason);field.append(legend,proofLabel,reasonLabel);$('layers').append(field);
 controls[layer]={evidence,reason};
 for(let i=0;i<2;i++){
  const b=make('button');b.type='button';b.id='rr-drawer-'+layer+'-'+i;
  b.addEventListener('click',()=>openDoc(layer,i,false));drawers.push({b,layer,i});$('drawers').append(b);
 }
}
const radios=[...$('route').querySelectorAll('input')];
for(const radio of radios)radio.addEventListener('change',()=>route(radio.value));
function paint(){
 for(const {b,layer,i} of drawers){
  const d=caseAt().docs[layer][i];
  b.textContent=LAYERS[layer]+' · '+d.id;
  b.setAttribute('aria-pressed',String(doc?.layer===layer&&doc.index===i));
  b.setAttribute('aria-label',LAYERS[layer]+' '+d.id+' '+d.title);
 }
 for(const [layer,{evidence,reason}] of Object.entries(controls)){
  evidence.value=draft()[layer].doc;reason.value=draft()[layer].reason;
 }
 for(const r of radios)r.checked=r.value===draft().route;
 $('next').hidden=!(report?.pass&&idx>0&&idx<CASES.length-1);
 $('transfer').disabled=!unlocked;
 scene.paint(caseAt(),doc,draft());
}
function clearResult(){report=null;$('feedback').hidden=true;paint();}
function route(value){draft().route=value;clearResult();}
function openDoc(layer,index,fromScene){
 doc={layer,index};const d=caseAt().docs[layer][index];
 $('doc-id').textContent=d.id+' · '+d.title;
 $('doc-meta').textContent=LAYERS[layer]+' ｜ 对象 '+d.object+' ｜ '+d.issuer;
 $('doc-text').textContent=summarize(d);$('open').hidden=false;
 if(fromScene){$('doc-id').tabIndex=-1;$('doc-id').focus();}
 paint();
}
$('file').addEventListener('click',()=>{
 if(!doc)return;draft()[doc.layer].doc=caseAt().docs[doc.layer][doc.index].id;clearResult();controls[doc.layer].reason.focus();
});
function reset(i){
 idx=i;doc=null;report=null;$('open').hidden=true;$('feedback').hidden=true;
 stop('可在需要时试听两份示例，调度以文本为准。');
 const c=caseAt(),r=c.request;
 $('title').textContent=(i?'独立卷宗 '+i+'/'+(CASES.length-1):'引导卷宗')+' · '+c.title;
 $('task').textContent=i?'逐层找对象相符且载明状态或范围的文件；比较用途、地点与日期，再选择调度。':'先辨明作品编号和指定母带。别只看曲名：另一份同曲录音的许可，不能覆盖申请里的指定版本。';
 $('request-data').replaceChildren(...[['作品／指定录音',r.work+' ／ '+r.master],['用途',USES[r.use]],['地点',REGIONS[r.region]],['日期',r.date]].flatMap(([k,v])=>[make('dt',k),make('dd',v)]));
 for(const [layer,{evidence}] of Object.entries(controls))evidence.replaceChildren(new Option('待选择',''),...c.docs[layer].map(d=>new Option(d.id+' · '+d.title,d.id)));
 $('guide').setAttribute('aria-pressed',String(!i));$('transfer').setAttribute('aria-pressed',String(Boolean(i)));
 paint();
}
$('clear').addEventListener('click',()=>{drafts[idx]=blank();clearResult();});
$('guide').addEventListener('click',()=>{if(idx){reset(0);$('title').focus();}});
$('transfer').addEventListener('click',()=>{if(unlocked&&!idx){reset(1);$('title').focus();}});
$('next').addEventListener('click',()=>{if(report?.pass&&idx>0&&idx<CASES.length-1){reset(idx+1);$('title').focus();}});
$('form').addEventListener('submit',ev=>{
 ev.preventDefault();report=assess(caseAt(),draft());
 if(report.pass&&!idx)unlocked=true;
 const incomplete=!draft().route||Object.keys(LAYERS).some(k=>!draft()[k].doc||!draft()[k].reason);
 $('result').textContent=report.pass?'演练核对通过：'+ROUTES[report.expectedRoute]:incomplete?'调度单还有空项':'需要复查凭据、范围或调度';
 const messages=Object.entries(report.layers).map(([k,j])=>{
  if(incomplete)return LAYERS[k]+'：'+(draft()[k].doc&&draft()[k].reason?'已填写，补齐后再一起核对。':'需要一个具体卷宗与一条范围结论。');
  if(!j.evidenceOk)return LAYERS[k]+'：这份卷宗不能判断申请对象的范围。查对象编号、签发者与是否列明范围。';
  if(!j.reasonOk)return LAYERS[k]+'：找对了卷宗，但范围结论不符。把该卷宗与申请的用途、地点和日期逐项对齐。';
  return LAYERS[k]+'：'+j.reference.id+' · '+REASONS[j.expected]+'。'+summarize(j.reference);
 });
 if(incomplete)messages.push('请完成整案调度，再核对。');
 else if(!report.routeOk)messages.push('两层都覆盖才能进入下一步；有一层不覆盖就暂缓。');
 else if(report.pass)messages.push('只记录模拟结论；没有发布内容或取得实际授权。');
 $('proof').replaceChildren(...messages.map(t=>make('li',t)));$('feedback').hidden=false;paint();$('result').focus({preventScroll:true});
});
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* native still works */}
function stop(msg){
 run++;clearTimeout(timer);for(const {o,g} of nodes){try{o.stop(ctx.currentTime);o.disconnect();g.disconnect();}catch{/* ended */}}
 nodes=[];$('stop').disabled=true;if(msg)$('audio').textContent=msg;
}
async function audition(take){
 stop();if($('mute').checked){$('audio').textContent='已静音。';return;}
 const stamp=run;
 try{
  if(!ctx||ctx.state==='closed'){
   const Audio=window.AudioContext||window.webkitAudioContext;
   ctx=new Audio();main=ctx.createGain();main.gain.value=.7;main.connect(ctx.destination);
  }
  if(ctx.state!=='running')await ctx.resume();if(stamp!==run)return;
  const t0=ctx.currentTime+.075,data=sample(caseAt(),take);
  for(const n of data){
   const when=t0+n.time,o=ctx.createOscillator(),g=ctx.createGain();
   o.type=n.type;o.frequency.value=n.hz;g.gain.setValueAtTime(.0001,when);
   g.gain.linearRampToValueAtTime(n.accent,when+.011);g.gain.exponentialRampToValueAtTime(.0001,when+n.duration);
   o.connect(g);g.connect(main);nodes.push({o,g});o.start(when);o.stop(when+n.duration+.004);
  }
  const last=data.at(-1);
  $('audio').textContent='示例 '+take+'：同一作品，分别合成的录音版本。';$('stop').disabled=false;
  timer=setTimeout(()=>{if(stamp===run)stop('试听已结束，以申请和文件编号为准。');},(last.time+last.duration+.13)*1000);
 }catch{if(stamp===run)stop('浏览器无法试听；卷宗练习不依赖音频。');}
}
$('take-a').addEventListener('click',()=>audition('A'));$('take-b').addEventListener('click',()=>audition('B'));
$('stop').addEventListener('click',()=>stop('已停止试听。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消静音。'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('已离开页面，试听停止。');});
window.addEventListener('pagehide',()=>stop());reset(0);
