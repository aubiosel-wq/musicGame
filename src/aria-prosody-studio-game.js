import {getStudy,emptyDraft,update,auditionPlan,recordingPlan,recordAudition,grade} from './aria-prosody-studio-model.js';
import {createAriaProsodyAudio} from './aria-prosody-studio-audio.js';
import {createTempoWitnessAudio} from './tempo-witness-archive-audio.js';
import {ONEILL_ARIA_REFERENCE} from './aria-prosody-media.js';
import {ARIA_LIFT_BANK as BANK,projectAriaProsodyStudio,hitAriaProsodyStudio,drawAriaProsodyStudio} from './aria-prosody-studio-scene.js';

const $=id=>document.getElementById('aps-'+id),canvas=$('canvas'),practice=createAriaProsodyAudio(),
 reference=createTempoWitnessAudio({recording:ONEILL_ARIA_REFERENCE}),forced=matchMedia('(forced-colors: active)'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
const fieldNames={'stress-syllable':'词汇重读词片','stress-note':'重读对应的谱音','join-note':'两元音所在谱音',
 first:'同音内先到词片',second:'同音内后到词片',mode:'这个音怎样持续',split:'首次起音后何时换色'};
const fieldPath={'stress-syllable':['stress','syllable'],'stress-note':['stress','note'],'join-note':['join','note'],
 first:['join','first'],second:['join','second'],mode:['join','mode'],split:['join','splitMs']};
const fields=Object.keys(fieldNames),tiedToNote=k=>k==='stress-note'||k==='join-note';
const fresh=k=>({draft:emptyDraft(k),proof:null,referenceProof:null}),cases={guide:fresh('guide'),transfer:fresh('transfer')};
const txt=(e,s)=>{if(e.textContent!==s)e.textContent=s;};
const pitch=n=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][n%12]+(Math.floor(n/12)-1);
let id='guide',study=getStudy(id),note=study.notes[0].id,field=fields[0],value=null,noteBank=0,valueBank=0,
 transferOpen=false,stage=null,projection=null,frame=0,recordingTimer=0,pointer=null,version=0,run=null,
 muted=false,leaving=false;
const current=()=>cases[id],read=k=>{const [a,b]=fieldPath[k];return current().draft[a][b];};
const options=k=>{
 if(k==='stress-note'||k==='join-note')return study.notes.map(n=>({id:n.id,label:n.id.toUpperCase()+' · '+pitch(n.midi)}));
 let q={first:study.joinChoices??study.tokens,second:study.joinChoices??study.tokens,mode:study.modeOptions,
  split:study.splitOptions,'stress-syllable':study.stressChoices}[k]??[];
 if(k==='split')q=q.map(o=>typeof o==='number'?{id:o,label:o+' ms'}:o);
 return q;
};
const short=(k,v)=>{
 if(v===null)return '待选';
 if(tiedToNote(k))return v.toUpperCase();
 if(k==='split')return v+' ms';
 if(k==='mode')return {continuous:'一击',reattack:'重起',unsplit:'不换色'}[v]??v;
 return options(k).find(o=>o.id===v)?.shortLabel??options(k).find(o=>o.id===v)?.label??String(v);
};
function append(root,tag,s=''){const n=document.createElement(tag);n.textContent=s;root.append(n);return n;}
function link(root,href,s){
 if(typeof href!=='string'||!/^https:\/\//.test(href))return;
 const a=append(root,'a',s);a.href=href;a.target='_blank';a.rel='noopener noreferrer';
}
function select(el,entries,v,placeholder){
 const list=entries.map(([k,s])=>new Option(s,String(k)));
 if(placeholder!==undefined)list.unshift(new Option(placeholder,''));
 const key=list.map(o=>o.value+'='+o.text).join('|');
 if(el.dataset.list!==key){el.replaceChildren(...list);el.dataset.list=key;}
 el.value=v===null?'':String(v);
}
function banks(a){return Array.from({length:Math.ceil(a.length/BANK)},(_,i)=>[i,'第 '+(i+1)+' 组 · '+(i*BANK+1)+'–'+Math.min(a.length,(i+1)*BANK)]);}
function inputs(){
 select($('note'),study.notes.map(n=>[n.id,n.id.toUpperCase()+' · '+pitch(n.midi)+' · '+n.text]),note);
 select($('field'),Object.entries(fieldNames),field);
 select($('value'),options(field).map(o=>[o.id,o.label]),value,'选择后才可写入');
 select($('note-bank'),banks(study.notes),noteBank);select($('value-bank'),banks(options(field)),valueBank);
 $('commit').disabled=value===null;$('clear').disabled=read(field)===null;
 txt($('selection'),note.toUpperCase()+' · '+fieldNames[field]+' · '+(value===null?'尚未预放':'预放 '+short(field,value))+'（写入才生效）');
}
function preview(k,v){
 value=options(k).some(o=>o.id===v)?v:null;
 if(value!==null)valueBank=Math.floor(options(k).findIndex(o=>o.id===value)/BANK);
 else valueBank=0;
}
function chooseField(k){
 if(!fields.includes(k))return;
 field=k;
 if(tiedToNote(k)&&read(k)!==null)note=read(k);
 preview(k,tiedToNote(k)?note:read(k));noteBank=Math.floor(study.notes.findIndex(n=>n.id===note)/BANK);
 inputs();draw();
}
function chooseNote(k){
 const i=study.notes.findIndex(n=>n.id===k);if(i<0)return;
 note=k;noteBank=Math.floor(i/BANK);
 if(tiedToNote(field))preview(field,k);
 inputs();draw();
}
function chooseValue(k){
 if(tiedToNote(field)&&k!==null)chooseNote(k);else{preview(field,k);inputs();draw();}
}
function source(){
 const root=$('score');root.replaceChildren();
 txt($('brief'),study.title+' · '+study.meter+'。'+(id==='guide'?
  '原谱提供书写的词片与谱位；不要拿录音时钟代替这张教学谱。':
  '这段是项目原创的留出练习，换一组词片和时值，不套用导练的数字。'));
 const list=append(root,'ul');
 for(const n of study.notes){
  const row=append(list,'li',n.id.toUpperCase()+' · '+pitch(n.midi)+' · '+n.text+' · '+n.atMs+' → '+(n.atMs+n.durationMs)+' ms');
  row.dataset.note=n.id;row.dataset.atMs=n.atMs;row.dataset.midi=n.midi;
 }
 if(id==='guide'){
  const p=append(root,'p','谱位摘自 '+study.source.location+'；'+study.source.attribution+'。这不是 Sain 录音所用谱本的确认。 ');
  link(p,study.source.href,'查看所据版本 ↗');
  p.append(' ｜ ');link(p,study.source.scoreUrl,'打开该版公版原谱 ↗');
 }
 for(const r of study.references??[]){const p=append(root,'p');link(p,r.href,r.title+' ↗');}
}
function written(){
 const ul=append(document.createDocumentFragment(),'ul'),d=current().draft;
 for(const [k,name] of Object.entries(fieldNames)){
  const w=read(k),item=append(ul,'li',name+'：'+(w===null?'未写':short(k,w)));
  item.dataset.field=k;item.dataset.value=w??'';
 }
 $('draft').replaceChildren(ul);
 const pane=$('comparison'),plan=auditionPlan(id,d,'draft'),noteId=d.join.note;
 const join=noteId?plan?.events?.filter(e=>e.voice==='vowel'&&e.noteId===noteId)??[]:[];
 const count=join.length;
 pane.dataset.note=noteId??'';pane.dataset.attacks=String(count);pane.dataset.segmentCount=String(join.reduce((n,e)=>n+e.segments.length,0));
 pane.dataset.switchAtMs=plan?.join?.switchAtMs??'';pane.dataset.nextAtMs=plan?.join?.nextAtMs??'';
 pane.replaceChildren();
 append(pane,'p',count?'按当前写入的合成事件：此谱音有 '+count+' 次起音；分色标记共 '+pane.dataset.segmentCount+' 段。':'尚未写出可试听的同音元音轨。');
 proofUI();
}
function proofUI(){
 const p=$('play-proof'),v=!!current().proof;
 p.dataset.draftComplete=String(v);
 txt(p,v?'当前写入的原创合成已完整播放。固定谱点和专业录音不计入词谱核对。':'完整听辨：当前写入尚未播完。固定谱点和专业录音不计入词谱核对。');
}
function mediaInfo(){
 const root=$('recording-credit');root.replaceChildren();
 append(root,'strong',ONEILL_ARIA_REFERENCE.title);
 append(root,'p',ONEILL_ARIA_REFERENCE.credit+' '+ONEILL_ARIA_REFERENCE.changes);
 append(root,'p','录音发行资料与谱面所列的作品作者归属不完全一致。本练习不裁定作者，也不据此标注歌者的元音边界。');
 link(root,ONEILL_ARIA_REFERENCE.sourcePage,'录音原出处 ↗');root.append(' ｜ ');link(root,ONEILL_ARIA_REFERENCE.license,ONEILL_ARIA_REFERENCE.licenseLabel+' ↗');
}
function recordingOptions(){
 const s=current(),meta=study.reference,o=study.referenceOptions,show=id==='guide'&&!!s.referenceProof&&!!meta;
 $('reference-check').hidden=!show;
 if(!show)return;
 for(const [k,key] of [['contour','referenceContour'],['scope','referenceScope']]){
  select($('reference-'+k),o[k].map(o=>[o.id,o.label]),s.draft[key],'选择此范围内的比较');
 }
 txt($('reference-evidence'),'本谱版 '+meta.writtenMidi.map(pitch).join(' → ')+'；录音可辨音高中心 '+meta.observedPitchCentresMidi.map(m=>pitch(m).replace('E♭','D♯')).join(' → ')+'。这里没有逐词、逐元音或准确时间戳的匹配。');
 const picks=[o.contour.find(x=>x.id===s.draft.referenceContour),o.scope.find(x=>x.id===s.draft.referenceScope)].filter(Boolean);
 txt($('reference-result'),picks.length?'已写对照（待核对）：'+picks.map(x=>x.label).join('；'):'还未提交录音对照。');
 $('write-reference').disabled=!$('reference-contour').value||!$('reference-scope').value;
}
function writeReference(){
 const s=current(),a=$('reference-contour').value,b=$('reference-scope').value;
 if(id!=='guide'||!s.referenceProof||!a||!b)return;
 s.draft=update(id,s.draft,{kind:'reference-contour',value:a});
 s.draft=update(id,s.draft,{kind:'reference-scope',value:b});
 clearResult();recordingOptions();proofUI();
}
function availability(){
 const aud=$('audio'),rec=$('recording-status'),local=run&&run.mode!=='recording',media=run?.mode==='recording';
 $('stop').disabled=!local;$('recording-stop').disabled=!media;
 $('play-fixed').disabled=muted;$('play-draft').disabled=muted||!auditionPlan(id,current().draft,'draft')?.events.length;
 $('play-recording').disabled=muted||id!=='guide';$('recording').hidden=id!=='guide';
 aud.dataset.active=String(!!local&&!!run.clock);aud.dataset.mode=local?run.mode:'';
 rec.dataset.active=String(media&&!!run.clock);rec.dataset.durationMs=media&&run.clock?String(run.clock.durationMs):'';
 rec.dataset.complete=String(id==='guide'&&!!current().referenceProof);
}
function draw(){
 if(!stage||leaving||canvas.hidden)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const d=Math.max(1,Math.min(2,devicePixelRatio||1)),pw=Math.floor(w*d),ph=Math.floor(h*d);
 if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
 stage.setTransform(pw/w,0,0,ph/h,0,0);
 projection=projectAriaProsodyStudio(w,h,{study,noteBank,valueBank,values:options(field)});
 const active=run?.mode==='recording'?null:run,t=active?.clock?.now(),dft=current().draft;
 const lifted={};
 if(dft.stress.note&&dft.stress.syllable)lifted[dft.stress.note]=short('stress-syllable',dft.stress.syllable);
 if(dft.join.note&&(dft.join.first||dft.join.second))lifted[dft.join.note]=[dft.join.first,dft.join.second].filter(Boolean).map(k=>short('first',k)).join('~');
 drawAriaProsodyStudio(stage,projection,{study,note,value,written:lifted,plan:active?.plan??auditionPlan(id,dft,'draft'),
  playMs:!reduce.matches&&Number.isFinite(t)&&t>=0?t:null,noteLabel:n=>n.id.toUpperCase(),valueLabel:v=>short(field,v)});
}
function clearLoop(){if(frame)cancelAnimationFrame(frame);frame=0;}
function clearMediaTick(){if(recordingTimer)clearInterval(recordingTimer);recordingTimer=0;}
function loop(){
 frame=0;if(leaving||document.hidden||reduce.matches||!stage||!run?.clock||run.mode==='recording')return;
 draw();frame=requestAnimationFrame(loop);
}
function chooseMode(){
 clearLoop();pointer=null;
 if(forced.matches)stage=null;else if(!stage){try{stage=canvas.getContext('2d');}catch{stage=null;}}
 canvas.hidden=!stage;$('fallback').hidden=!!stage;$('stage-keys').hidden=!stage;
 draw();if(stage&&run?.clock&&run.mode!=='recording'&&!document.hidden&&!leaving&&!reduce.matches)frame=requestAnimationFrame(loop);
}
function stop(message,mediaMessage){
 version++;const prev=run;run=null;
 practice.stop();reference.stop();clearLoop();clearMediaTick();
 if(prev?.mode==='recording'&&mediaMessage)txt($('recording-status'),mediaMessage);
 if(message)txt($('audio'),message);
 availability();draw();
}
async function playLocal(mode){
 if(muted||leaving||document.hidden)return;
 const state=current(),plan=auditionPlan(id,state.draft,mode);
 if(!plan?.events.length)return;
 stop(null,'已停止专业录音参考；它不在合成谱的时钟上。');
 const a={mode,state,plan,token:version,clock:null};run=a;
 txt($('audio'),'准备原创合成试听…');availability();draw();
 try{
  const clock=await practice.play(plan,({completed})=>{
   if(run!==a||version!==a.token)return;
   run=null;clearLoop();
   const ok=completed===true&&a.clock&&current()===state&&!leaving&&!document.hidden&&!muted,
    proof=ok?recordAudition(plan,true):null;
   if(proof)state.proof=proof;
   txt($('audio'),ok?(proof?'已完整试听当前写入。':mode==='fixed'?'已听完固定谱点（不计当前写入）。':'播完了合成提示；当前牌还未写完，不计核对。'):'试听已中断；没有新的完整凭据。');
   proofUI();availability();draw();
  });
  if(run!==a||version!==a.token)return;
  if(!clock){stop('声音设备未就绪；没有新的核对凭据。');return;}
  a.clock=clock;txt($('audio'),mode==='fixed'?'正在听固定的钢琴谱点。':'正在听当前写入的合成词谱。');
  availability();draw();if(stage&&!reduce.matches)frame=requestAnimationFrame(loop);
 }catch{if(run===a&&version===a.token)stop('无法启动原创合成试听；没有新的完整凭据。');}
}
async function playRecording(){
 if(id!=='guide'||muted||leaving||document.hidden)return;
 stop('原创合成已停。专业录音使用另一条独立时钟。');
 const s=current(),plan=recordingPlan(id,s.draft);
 if(!plan||plan.recording?.sha256!==ONEILL_ARIA_REFERENCE.sha256||plan.recording?.path!==ONEILL_ARIA_REFERENCE.path)return;
 const p=$('recording-progress'),status=$('recording-status'),a={mode:'recording',token:version,clock:null};
 run=a;p.value=0;
 txt(status,'准备独立录音参考…');availability();
 try{
  const clock=await reference.play(plan,({completed})=>{
   if(run!==a||a.token!==version)return;
   run=null;clearMediaTick();
   const natural=completed===true&&a.clock&&s===current()&&!leaving&&!document.hidden&&!muted;
   const proof=natural?recordAudition(plan,true):null;
   if(proof){p.value=1;s.referenceProof=proof;}
   txt(status,natural?'已播完整个录音参考。请另写录音对照；此试听不计作原创词谱试听。':'录音参考停止或设备中断。');
   recordingOptions();availability();draw();
  });
  if(run!==a||a.token!==version)return;
  if(!clock){stop(null,'录音参考未就绪。');return;}
  a.clock=clock;
  txt(status,'正在听原速录音参考；进度条只对应这一段录音。');availability();
  recordingTimer=setInterval(()=>{
   const t=clock.now();if(run===a&&Number.isFinite(t))p.value=Math.max(0,Math.min(1,t/clock.durationMs));
  },120);
 }catch{if(run===a&&a.token===version)stop(null,'无法播放该录音参考；没有对齐或替代词谱。');}
}
function clearResult(){
 const el=$('result');txt(el,'');el.dataset.pass='';el.dataset.rehearsal='';el.dataset.reference='';$('feedback').replaceChildren();
}
function write(v){
 const before=read(field);
 if(before===v)return;
 const state=current(),draft=update(id,state.draft,{kind:field,value:v});
 if(!draft)return;
 const [a,b]=fieldPath[field];if(draft[a][b]===before)return;
 if(run?.mode==='draft')stop('写入已变，上一份合成试听停止。请听当前版本。');
 state.draft=draft;state.proof=null;
 preview(field,v);clearResult();inputs();written();availability();draw();
}
function check(){
 const s=current(),g=grade(id,s.draft,s.proof,s.referenceProof),res=$('result'),out=$('feedback');
 out.replaceChildren();if(!g)return;
 res.dataset.pass=String(g.pass);res.dataset.rehearsal=String(g.rehearsalPass);res.dataset.reference=String(g.referencePass);
 if(g.pass){
  txt(res,id==='guide'?'词谱写入与独立录音的证据范围均已对上。现在可独立换谱。':'已对上本题写定的词位、重音、同音内颜色切换和时刻。不是演唱评分。');
  if(id==='guide'){transferOpen=true;$('transfer').disabled=false;}return;
 }
 txt(res,g.rehearsalPass?'原创词谱已对上，独立录音对照还有未完成或不相符的部分。':'原创词谱还未对齐。录音参考不能代替所写的试听。');
 if(!g.heard)append(out,'li','请把当前原创词谱各项写齐，再完整听一次当前合成。');
 if(!g.lexicalPass||!g.anchorPass)append(out,'li','分别检查重读词片和它挂到的谱音。');
 if(!g.slotPass||!g.pairPass)append(out,'li','重新对齐承载两个词片的那个谱音，并检查词片先后。');
 if(!g.continuityPass||!g.splitPass)append(out,'li','区分连续换色与再次起音；两个颜色都要在同一音内有足够的窗口。');
 if(g.referenceRequired&&!g.referencePass){
  if(!g.referenceHeard)append(out,'li','另行听完整段独立录音参考。');
  else if(!g.referenceComplete)append(out,'li','写完独立录音的音高关系与证据边界。');
  else {
   if(!g.referenceContourPass)append(out,'li','只比较录音开头的四个音高中心，分别判断实际音高和相对变化。');
   if(!g.referenceScopePass)append(out,'li','不要用音高中心反推精确音节边界，或给后一个词组下结论。');
  }
 }
}
function useCase(k,force=false){
 if((k===id&&!force)||(k==='transfer'&&!transferOpen))return;
 if(k!==id)stop('已换原创练习谱；上一个合成试听停止。','换谱时停止专业录音参考。');
 id=k;study=getStudy(k);note=study.notes[0].id;field=fields[0];noteBank=0;
 preview(field,read(field));
 $('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));$('transfer').disabled=!transferOpen;
 clearResult();inputs();source();written();recordingOptions();availability();draw();
}
$('guide').onclick=()=>useCase('guide');$('transfer').onclick=()=>useCase('transfer');
$('note').onchange=()=>chooseNote($('note').value);$('field').onchange=()=>chooseField($('field').value);
$('value').onchange=()=>chooseValue($('value').value===''?null:options(field).find(o=>String(o.id)===$('value').value)?.id??null);
$('note-bank').onchange=()=>{noteBank=Number($('note-bank').value);draw();};
$('value-bank').onchange=()=>{valueBank=Number($('value-bank').value);draw();};
$('commit').onclick=()=>{if(value!==null)write(value);};$('clear').onclick=()=>write(null);
for(const k of ['fixed','draft'])$('play-'+k).onclick=()=>playLocal(k);
$('play-recording').onclick=playRecording;
$('stop').onclick=()=>stop('已停止；本次没有新的完整词谱凭据。');
$('recording-stop').onclick=()=>stop(null,'已主动停止专业录音参考。');
 for(const k of ['contour','scope'])$('reference-'+k).onchange=()=>{$('write-reference').disabled=!$('reference-contour').value||!$('reference-scope').value;};
 $('write-reference').onclick=writeReference;
$('mute').onchange=()=>{muted=$('mute').checked;if(muted)stop('已静音并停止播放。','静音停止了专业录音。');else{txt($('audio'),'静音已取消；仍需主动播放。');availability();}};
$('check').onclick=check;
$('reset').onclick=()=>{stop('这张原创练习谱和听辨已清空。','清空时停止专业录音。');cases[id]=fresh(id);useCase(id,true);};
$('return-controls').addEventListener('click',e=>{e.preventDefault();$('value').focus();});
function hit(e){
 if(!projection)return null;
 const r=canvas.getBoundingClientRect();
 return hitAriaProsodyStudio(projection,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 const t=e.isTrusted&&e.isPrimary&&e.button===0&&hit(e);pointer=t?{t,id:e.pointerId,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 const a=pointer;pointer=null;if(!a||!e.isTrusted||e.pointerId!==a.id||Math.hypot(e.clientX-a.x,e.clientY-a.y)>12)return;
 const b=hit(e);if(!b||b.kind!==a.t.kind||b.value!==a.t.value)return;
 if(b.kind==='note')chooseNote(b.value);else chooseValue(b.value);
});
for(const e of ['pointerleave','pointercancel','blur'])canvas.addEventListener(e,()=>{pointer=null;});
canvas.addEventListener('keydown',e=>{
 if(!e.isTrusted||e.altKey||e.metaKey||e.ctrlKey)return;
 const o=options(field),d=e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1,pick=(a,i)=>a[Math.max(0,Math.min(a.length-1,i+d))];let f=null;
 if(e.key==='ArrowUp'||e.key==='ArrowDown')f=()=>chooseNote(pick(study.notes,study.notes.findIndex(x=>x.id===note)).id);
 if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&o.length)f=()=>chooseValue(pick(o,o.findIndex(x=>x.id===value)).id);
 if(e.key==='Enter')f=()=>($('commit').disabled?$('value'):$('commit')).focus();
 if(f){e.preventDefault();f();}
});
forced.addEventListener('change',chooseMode);reduce.addEventListener('change',chooseMode);
if(globalThis.ResizeObserver)new ResizeObserver(()=>draw()).observe(canvas);
window.addEventListener('resize',draw,{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&run)stop('页面隐藏时已停。','页面隐藏时录音已停。');else if(!document.hidden)draw();});
window.addEventListener('pagehide',()=>{leaving=true;pointer=null;if(run)stop('离开时已停。','离开时录音已停。');});
window.addEventListener('pageshow',()=>{leaving=false;chooseMode();});
useCase(id,true);mediaInfo();chooseMode();
