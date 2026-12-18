import {BRIEFS,BARS,ORDERS,PITCHES,blankDraft,setNote,gradeScore,audioPlan,bassPitchForBar,demoDraft,pitchesName,exportComparison,parseComparison,SCORE_IMPORT_LIMIT} from './development-editor-model.js';
import {pivotAudio} from './pivot-composition-audio.js';
import {mountDevelopment} from './development-editor-scene.js';
const $=key=>document.getElementById('de-'+key);
const btn=(text,handler)=>{const el=document.createElement('button'); el.type='button';el.textContent=text;el.addEventListener('click',handler);return el;};
const sessions=Object.fromEntries(Object.keys(BRIEFS).map(id=>[id,{draft:blankDraft(),before:null,order:ORDERS[0],beforeOrder:null,bar:2,at:0,pitch:BRIEFS[id].tonic,length:2}]));
let room=BRIEFS.guide,active=-1,playback=null,revision=0,raf=0,barButtons=[],tickButtons=[];
const current=()=>sessions[room.id];
const score=()=>current().draft;
const stage=mountDevelopment($('canvas'),bar=>selectBar(bar));
if($('canvas').dataset.renderer==='unavailable'){$('canvas').hidden=true;$('fallback').hidden=false;}
const sound=pivotAudio();
const during=()=>Boolean(playback), noteList=()=>current().bar===0?room.theme:current().bar===1?room.answer:score()[current().bar];
function closest(ref,actual){return ref===actual?'选中':'未选中';}
for(let i=0;i<BARS;i++){
 $('bars').append(barButtons[i]=btn(String(i+1),()=>selectBar(i)));barButtons[i].dataset.bar=String(i);
 const opt=document.createElement('option');opt.value=String(i);opt.textContent='第 '+(i+1)+' 小节 · '+(i<2?'呈示／固定':i<6?'发展':'再现');$('bar-select').append(opt);
}
for(let i=0;i<8;i++){$('ticks').append(tickButtons[i]=btn(String(i+1),()=>selectTick(i)));tickButtons[i].dataset.tick=String(i);}
for(const value of PITCHES){const option=document.createElement('option');option.value=value;option.textContent=pitchesName(value);$('pitch').append(option);}
const notify=text=>$('notice').textContent=text;
const meta=()=>room.id==='guide'?'01 / GUIDED REVISION':'02 / INDEPENDENT REVISION';
const aria=(el,value)=>el.setAttribute('aria-pressed',String(value));
function renderScene(){stage.render({brief:room,score:playback?.draft??score(),selected:current().bar,active});}
function render(){
 const s=current(),fixed=s.bar<2,notes=noteList(),existing=notes.find(e=>e.at===s.at);
 $('tag').textContent=meta();$('brief-title').textContent=room.name;
 $('brief').textContent='4/4 · '+room.tempo+' BPM · 主音 '+pitchesName(room.tonic)+'。可移调 '+room.transpose.map(n=>(n>0?'+':'')+n).join(' 或 ')+' 半音；连接小节使用 '+room.close.map(pitchesName).join('、')+' 的任意八度。';
 $('example').hidden=room.id!=='guide';
 for(const id of ['guide','transfer']) aria($(id),room.id===id);
 $('bar-select').value=String(s.bar);$('order').value=s.order;$('pitch').value=String(s.pitch);$('length').value=String(s.length);
 $('pitch').disabled=fixed;$('length').disabled=fixed;$('write').disabled=fixed;
 $('remove').disabled=fixed||!existing;$('play-before').disabled=!s.before;$('export').disabled=!s.before;
 $('jump').textContent=(fixed?'查看':'编辑')+'第 '+(s.bar+1)+' 小节 ↓';
 $('selected').textContent='第 '+(s.bar+1)+' 小节'+(fixed?'（固定）':'')+' · 第 '+(s.at+1)+' 个八分位置'+(existing?' · '+pitchesName(existing.pitch)+' 持续 '+existing.length+' 个八分时值':' · 没有在这里起音的音符')+' · 固定伴奏 '+pitchesName(bassPitchForBar(room,s.bar));
 for(let i=0;i<BARS;i++){
  const b=barButtons[i],part=i<2?'呈示':i<6?'发展':'再现';
  b.setAttribute('aria-label','第 '+(i+1)+' 小节，'+part+'，'+closest(i,s.bar));aria(b,i===s.bar);
 }
 for(let i=0;i<8;i++){
  const b=tickButtons[i],n=notes.find(e=>e.at===i),held=notes.find(e=>i>e.at&&i<e.at+e.length);
  b.textContent=String(i+1)+(n?' · '+pitchesName(n.pitch):held?' · 延':'');
  b.setAttribute('aria-label','第 '+(i+1)+' 个八分位置，'+(n?pitchesName(n.pitch)+' 起音，时值 '+n.length:held?'前音延续':'无音')+'，'+closest(i,s.at));aria(b,i===s.at);
 }
 if(!during())renderScene();
}
function selectBar(i){
 current().bar=i;current().at=0;
 const n=noteList().find(e=>e.at===0);
 if(n){current().pitch=n.pitch;current().length=n.length;}
 render();
}
function selectTick(i){
 const s=current(),n=noteList().find(e=>e.at===i);
 s.at=i;if(n){s.pitch=n.pitch;s.length=n.length;}render();
}
function stop(message=null){
 ++revision;sound.stop();cancelAnimationFrame(raf);raf=0;playback=null;active=-1;
 if(message)$('audio').textContent=message;renderScene();
}
function clearGrade(){ $('checks').replaceChildren();delete $('checks').dataset.passed; }
function changeRoom(id){
 if(id===room.id)return;stop('未播放。');room=BRIEFS[id];clearGrade();notify('打开新委托。各场次的草稿在本页中各自保留。');render();
}
function write(remove=false){
 const s=current(); if(s.bar<2)return;
 const event=remove?null:{at:s.at,pitch:s.pitch,length:s.length};
 if(event&&event.at+event.length>8){notify('此音会越过小节。请缩短时值。本台不把越界自动截断。');return;}
 if(event&&noteList().some(e=>e.at!==s.at&&e.at<event.at+event.length&&event.at<e.at+e.length)){notify('此音与本小节另一个音重叠。请先清除冲突或改时值。');return;}
 const next=setNote(s.draft,s.bar,s.at,event);if(next===s.draft)return;
 stop('未播放。');s.draft=next;clearGrade();render();notify(remove?'已清除该起音。':'已写入 '+pitchesName(event.pitch)+'。');
}
const summaries=[
 ['合法时值与起音','在各小节的八个位置中写不重叠、不跨小节的音。'],
 ['第一段发展','按所选顺序检查位移／增值、原动机音程与相邻小节。'],
 ['第二段发展','交换另一种变形；改变实际音符，不只改变发展标签。'],
 ['再现','第 7 小节需回到原动机的音高、起音和时值。'],
 ['结束','第 8 小节前两拍至少有一个音；第 3 拍回原主音并持续至小节末。'],
];
function check(){
 const result=gradeScore(room,score(),current().order);const list=$('checks');list.textContent='';
 for(const [i,value] of [result.legal,result.first,result.second,result.return,result.finish].entries()){
  const cell=document.createElement('p'),[title,tip]=summaries[i];cell.textContent=(value?'✓ ':'○ ')+title+' · '+(value?'符合约束':tip);list.append(cell);
 }
 list.dataset.passed=String(result.pass);notify(result.pass?'本版符合这张八小节工单；艺术判断由你与导师另审。':'仍有未满足的写作条件。只显示问题所在，不填正确乐谱。');
}
async function play(kind){
 stop();const token=revision,s=current(),isGuide=kind==='example';
 const draft=isGuide?demoDraft(room):kind==='before'?s.before:score();
 if(!draft)return;
 const options=kind==='bar'?{single:s.bar}:kind==='source'?{fixed:true,count:2}:{};
 const plan=audioPlan(room,draft,options);const labels={bar:'当前小节',source:'原始两小节',current:'现在的手稿',before:'A 版手稿',example:'导练的一个写法'};
 $('audio').textContent='正在建立音频时钟…';
 try{
  const started=await sound.play(plan);if(token!==revision||!started)return;
  playback={draft,begin:started.begin,duration:plan.duration};$('audio').textContent='正在听：'+labels[kind]+'。';
  const frame=()=>{
   if(token!==revision)return;
   const elapsed=sound.now()-started.begin;
   if(elapsed>=plan.duration){stop('已播完：'+labels[kind]+'。');return;}
   const next=elapsed<0?-1:(options.single??Math.floor(elapsed/plan.unit));
   if(next!==active){active=next;renderScene();}
   raf=requestAnimationFrame(frame);
  };
  renderScene();frame();
 }catch{if(token===revision)stop('音频未能播放。可继续核对谱面，不应把此操作视为试听。');}
}
for(const id of ['guide','transfer'])$(id).addEventListener('click',()=>changeRoom(id));
for(const [id,kind] of [['play-source','source'],['play-bar','bar'],['play-before','before'],['play-current','current'],['example','example']])$(id).addEventListener('click',()=>play(kind));
$('jump').addEventListener('click',e=>{e.preventDefault();$('editor').focus({preventScroll:true});$('editor').scrollIntoView({block:'start'});});
$('stop').addEventListener('click',()=>stop('已停止；手稿不变。'));
$('bar-select').addEventListener('change',e=>selectBar(Number(e.target.value)));
$('pitch').addEventListener('change',e=>current().pitch=Number(e.target.value));
$('length').addEventListener('change',e=>current().length=Number(e.target.value));
$('order').addEventListener('change',e=>{current().order=e.target.value;clearGrade();notify('已更改核对顺序，谱面未被修改。');});
$('write').addEventListener('click',()=>write());$('remove').addEventListener('click',()=>write(true));$('grade').addEventListener('click',check);
$('save').addEventListener('click',()=>{
 const s=current();
 if(!s.draft.some(b=>b.length)){notify('先写一点音乐再保留 A 版。');return;}
 s.before=structuredClone(s.draft);s.beforeOrder=s.order;render();notify('已保留 A 版在本页；继续写的音不会覆盖它。');
});
$('export').addEventListener('click',()=>{
 const s=current();if(!s.before)return;
 const obj=exportComparison(room,s.before,s.draft,s.order,s.beforeOrder);
 const href=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));
 const a=Object.assign(document.createElement('a'),{href,download:'overtone-motif-'+room.id+'.json'});a.click();setTimeout(()=>URL.revokeObjectURL(href),1500);
 notify('已生成本地修订记录；不发送或上传。');
});

let pendingImport=null, importEpoch=0;
const importStatus=text=>$('import-status').textContent=text;
const scoreSize=part=>part?.reduce((n,bar)=>n+bar.length,0)??0;
const draftIdentity=state=>JSON.stringify([state.draft,state.before,state.order,state.beforeOrder]);
function clearImport(){
 ++importEpoch;pendingImport=null;$('import-file').value='';$('import-preview').hidden=true;$('import-summary').textContent='';
}
$('import-file').addEventListener('change',async(event)=>{
 const file=event.currentTarget.files?.[0],token=++importEpoch;
 pendingImport=null;$('import-preview').hidden=true;
 if(!file){importStatus('没有选中文件。');return;}
 if(file.size>SCORE_IMPORT_LIMIT){importStatus('修订文件过大；两份草稿都没有改动。');return;}
 try{
  const pack=parseComparison(await file.text());
  if(token!==importEpoch)return;
  const destination=sessions[pack.brief];
  pendingImport={pack,identity:draftIdentity(destination)};
  $('import-summary').textContent=BRIEFS[pack.brief].name+'：文件现稿 '+scoreSize(pack.draft)+' 音'+
   (pack.before?'、A 版 '+scoreSize(pack.before)+' 音':'、无 A 版')+'；当前此场次现稿 '+scoreSize(destination.draft)+' 音。';
  $('import-preview').hidden=false;importStatus('检查预览。尚未替换任何草稿。');
 }catch(error){
  if(token!==importEpoch)return;
  importStatus((error instanceof SyntaxError?'无法读取此 JSON。':error.message)+' 当前草稿仍在。');
 }
});
$('import-cancel').addEventListener('click',()=>{clearImport();importStatus('取消，草稿未改变。');$('import-file').focus();});
$('import-apply').addEventListener('click',()=>{
 if(!pendingImport)return;
 const {pack,identity}=pendingImport,destination=sessions[pack.brief];
 if(draftIdentity(destination)!==identity){clearImport();importStatus('预览后该场次已编辑，请重新选文件预览。');return;}
 stop('已停止试听，准备显示恢复的草稿。');
 Object.assign(destination,{draft:pack.draft,before:pack.before,order:pack.order,beforeOrder:pack.beforeOrder,bar:2,at:0});
 room=BRIEFS[pack.brief];clearImport();clearGrade();render();
 importStatus('已载入修订音符；尚未核对草稿，不沿用文件里的得分。');
 $('editor').focus({preventScroll:true});
});

document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('切出页面，试听已停止。');});
window.addEventListener('pagehide',()=>stop());
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&during())stop('已停止；手稿不变。');});
render();
