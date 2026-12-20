import {CASES,INSTRUMENTS,VOICE_LABEL,METERS,emptyDraft,pitchLabel,staffLocation,inspect,audition} from './orchestral-part-prep-model.js';
import {mountPartPrep} from './orchestral-part-prep-scene.js';
import {partPrepAudio} from './orchestral-part-prep-audio.js';
const $=n=>document.getElementById('opp-'+n);
const TOOLS=['map','rest','cue','switch','entry'];
const names={map:'累计拍格',rest:'整小节休止',cue:'提示来源',switch:'换管窗口',entry:'真正入口与两音'};
const tracks={master:'固定总谱',part:'我的发声部分',cue:'所引提示来源'};
const all=Object.fromEntries(Object.entries(CASES).map(([id,c])=>[id,{draft:emptyDraft(),barId:c.score.bars[0].id,tool:'map',pending:{},result:null}]));
const audio=partPrepAudio(),canvas=$('scene'),reduce=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
let mode='guide',playingTick=null,active=false,rev=0,frame=0,opener=null,activeClock=null,stagePaused=false,pageExited=false;
const c=()=>CASES[mode],s=()=>all[mode];
const set=(id,value)=>{$(id).value=value??'';};
const int=id=>$(id).valueAsNumber;
const tickOk=n=>Number.isInteger(n)&&n>=0&&n<c().end;
const durationOk=n=>Number.isInteger(n)&&n>=1&&n<=16;
const elem=(tag,t='')=>Object.assign(document.createElement(tag),{textContent:t});
const barName=id=>id==='pickup'?'弱起':id+' 小节';
const range=(a,b)=>`[${a}, ${b})`;
const status=t=>{$('draft-status').textContent=t;};
const stage=mountPartPrep(canvas,{onPick:pick,onStep:page});
if(!stage){$('scene').hidden=true;$('fallback').hidden=false;}
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional setting */}
const stageVisible=()=>!!stage&&!pageExited&&!document.hidden&&!forced.matches&&!canvas.hidden&&canvas.getClientRects().length>0&&getComputedStyle(canvas).visibility==='visible';
function suspendStage(){if(stage&&!stagePaused){stagePaused=true;stage.suspend();}}
function paint(){
 if(!stageVisible()){suspendStage();return;}
 const st=s();stage.render({tool:st.tool,barId:st.barId,score:c().score,draft:st.draft,pending:{...st.pending},playingTick});
 // While suspended, render only updates the stored state. Resume draws that state, not the old playhead.
 if(stagePaused){stagePaused=false;stage.resume();}
}
function cancelDraw(){if(frame)cancelAnimationFrame(frame);frame=0;playingTick=null;}
function drawPlayback(){
 frame=0;if(!activeClock||!stageVisible()||reduce.matches)return;
 const {plan,clock}=activeClock,at=plan.offset+Math.floor(clock.elapsed()/plan.step);
 if(at!==playingTick){playingTick=at;paint();}frame=requestAnimationFrame(drawPlayback);
}
function refreshDisplay(){
 if(!stageVisible()){suspendStage();cancelDraw();return;}
 if(reduce.matches)cancelDraw();
 paint();
 if(activeClock&&!reduce.matches&&!frame)frame=requestAnimationFrame(drawPlayback);
}
function noteSource(n){return `${VOICE_LABEL[n.voice]} · ${staffLocation(c(),n.start)} · ${pitchLabel(n.sounding)}`;}
function barOf(t){return c().score.bars.find(b=>t>=b.start&&t<b.end);}
function nodeOnSourceFromDraft(t){
 const id=s().barId,row=s().draft.map.find(x=>x.id===id),b=c().score.bars.find(x=>x.id===id);
 const local=t-row?.start;
 return b&&row&&local>=0&&local<b.end-b.start?b.start+local:null;
}
function selectedLengthOnSource(){
 const b=c().score.bars.find(b=>b.id===s().barId),n=int('map-length');
 return b&&n>0&&n<=b.end-b.start?b.start+n-1:null;
}
function selectRestBar(id){
 const st=s();
 if(!st.pending.restFrom||st.pending.restEndPicked){st.pending.restFrom=id;st.pending.restEndPicked=false;set('rest-first',id);set('rest-last',id);}
 else{st.pending.restEndPicked=true;set('rest-last',id);}
 status('已定位休止范围。按「夹入休止」才会写入。');
}
function hydrateMap(){
 const st=s(),n=st.draft.map.find(n=>n.id===st.barId);set('map-bar',st.barId);
 set('map-start',n?.start);set('map-length',n?.length);set('map-meter',n?.meter);
 if(st.tool==='map')st.pending.tick=selectedLengthOnSource();
}
function markers(){
 const bars=c().score.bars,i=bars.findIndex(b=>b.id===s().barId),b=bars[i];
 $('focus-bar').textContent=`${barName(b.id)} · ${METERS[b.meter]}${b.mark?' · 排练 '+b.mark:''}`;
 $('prev-bar').setAttribute('aria-disabled',String(i===0));$('next-bar').setAttribute('aria-disabled',String(i===bars.length-1));
}
function focusBar(id,hydrate=true){
 if(!c().score.bars.some(b=>b.id===id))return;
 const st=s();if(st.barId!==id){st.barId=id;if(hydrate)hydrateMap();}
 markers();paint();
}
function page(dir){
 const b=c().score.bars;const current=b.findIndex(x=>x.id===s().barId),next=b[current+dir];
 if(next)focusBar(next.id);
}
function tool(name){
 if(!TOOLS.includes(name))return;
 const st=s();st.tool=name;st.pending={};
 for(const t of TOOLS){$('tool-'+t).setAttribute('aria-pressed',String(t===name));$('panel-'+t).hidden=t!==name;}
 if(name==='map'){if($('map-bar').value!==st.barId)hydrateMap();st.pending.tick=selectedLengthOnSource();}
 if(name==='rest'&&$('rest-first').value)st.pending.restFrom=$('rest-first').value;
 if(name==='cue'&&$('cue-source').value)st.pending.sourceId=$('cue-source').value;
 if(name==='switch')st.pending.tick=nodeOnSourceFromDraft(int('switch-start'));
 if(name==='entry')st.pending.tick=nodeOnSourceFromDraft(int('entry-tick'));
 paint();
}
function pick(hit){
 if(!hit)return;
 if(hit.kind==='bar'){if(s().tool==='rest')selectRestBar(hit.id);focusBar(hit.id);return;}
 const st=s();
 if(hit.kind==='source'){
  if(st.tool!=='cue')return;
  const n=c().score.sources.find(x=>x.id===hit.id);if(!n)return;
  set('cue-source',n.id);st.pending.sourceId=n.id;status('已选来源，按「夹入来源提示」写入谱夹。');paint();return;
 }
 if(hit.kind!=='tick'||!tickOk(hit.tick))return;
 const b=barOf(hit.tick);
 if(!b)return;
 if(st.tool==='map'){
  // The locked staff exposes local counting, not the cumulative map answer.
  st.pending.tick=hit.tick;set('map-length',hit.tick-b.start+1);
  status('已从谱面选了段内长度。绝对起格要沿小节累计填写。');
 }else if(st.tool==='switch'||st.tool==='entry'){
  const map=st.draft.map.find(row=>row.id===b.id);
  if(!map)return status('先夹入这个小节的时间图，或在原生控件手算输入绝对格。');
  const absolute=map.start+(hit.tick-b.start);
  if(!tickOk(absolute))return status('当前时间图把这个格放到了总谱范围以外。');
  st.pending.tick=hit.tick;set(st.tool==='switch'?'switch-start':'entry-tick',absolute);
  status('已按你自己的时间图换算绝对格。按当前工具的「夹入」才会写入。');
 }
 paint();
}
function table(id,data){
 $(id).replaceChildren(...data.map(([head,...cells])=>{
  const row=elem('tr'),th=elem('th',head);th.scope='row';row.append(th,...cells.map(x=>elem('td',x)));return row;
 }));
}
function changeOptions(id,list,placeholder='请选择'){const old=$(id).value;$(id).replaceChildren(new Option(placeholder,''),...list.map(([label,value])=>new Option(label,String(value))));if(list.some(([,v])=>String(v)===old))set(id,old);}
function inputEntry(n=[]){
 for(let i=0;i<2;i++){set('entry-at-'+i,n[i]?.at);set('entry-length-'+i,n[i]?.length);set('entry-pitch-'+i,n[i]?.midi);}
}
function bindCase(){
 const x=c(),st=s(),{bars,own,sources}=x.score,$draft=st.draft;
 for(const k of Object.keys(CASES))$('mode-'+k).setAttribute('aria-pressed',String(k===mode));
 $('case-summary').textContent=`${x.title} · ${x.bpm} BPM · 每格一个八分音符`;
 $('brief').textContent='从弱起第一格算起；区间含开头、不含终点。总谱给的是段内格，要顺次相加才得到绝对格。提示须在换管后的第一声前最后两格内真正出现。前段已演奏的音乐留在原谱，提示音也不是本席新入口。';
 const maker=elem('a','Yamaha：B♭ 管与 A 管');maker.href='https://www.yamaha.com/en/musical_instrument_guide/clarinet/mechanism/mechanism005.html';
 const notation=elem('a','VSL：低音单簧管的记谱');notation.href='https://www.vsl.co.at/academy/woodwinds/bass-clarinet';
 $('switch-brief').replaceChildren(`排练字母 ${x.brief.mark} 起才允许换 ${INSTRUMENTS[x.brief.incoming].label}；标注 ${x.brief.switchLength} 格，从 ${x.brief.pins.join('、')} 格中选起点。整个窗口内本席不得发声，且须在排练提示窗开始前结束。时长是本关虚拟约定。`,
  ' 本例从实音到记谱：普通 B♭ 高 2 个半音，A 高 3 个半音；低音 B♭ 限定现代高音谱号，高 14 个半音。参阅 ',maker,' 与 ',notation,'。');
 $('coach').textContent=mode==='guide'?'导练：弱起只有一格。按谱上顺序累计，碰到排练字母或拍号改变就分开休止夹。先听提示来源，再单听新管的两音。':'迁移不沿用上一张谱夹。先查弱起和新的拍号顺序，再用本场真正响过的来源和新的换管安排。';
 table('master-bars',bars.map(b=>[barName(b.id),METERS[b.meter],(b.end-b.start)+' 格（段内）',b.mark||'—']));
 table('master-own',own.map(n=>[staffLocation(x,n.start)+' · '+(n.end-n.start)+' 格',pitchLabel(n.sounding),INSTRUMENTS[n.instrument].label]));
 table('master-sources',sources.map(n=>[VOICE_LABEL[n.voice],staffLocation(x,n.start)+' · '+(n.end-n.start)+' 格',pitchLabel(n.sounding)]));
 const barList=bars.map(b=>[barName(b.id),b.id]);for(const n of ['map-bar','rest-first','rest-last'])changeOptions(n,barList);
 const choices=Array.from({length:64},(_,k)=>[pitchLabel(k+29),k+29]);
 for(let j=0;j<2;j++)changeOptions('entry-pitch-'+j,choices,'选择含八度的记谱音');
 changeOptions('cue-source',sources.map(n=>[noteSource(n),n.id]));set('cue-source',$draft.cueIds[0]);
 set('rest-first',null);set('rest-last',null);
 for(const id of ['map-start','switch-start','entry-tick','entry-at-0','entry-at-1'])$(id).max=x.end-1;
 hydrateMap();set('switch-start',$draft.switch?.start);set('switch-length',$draft.switch?.length);set('switch-instrument',$draft.switch?.instrument);
 set('entry-tick',$draft.entranceAt);inputEntry($draft.written);
 markers();tool(st.tool);draftUI();showResult();
}
function list(id,data){$(id).replaceChildren(...data.map(([text,remove])=>{
 const item=elem('li',text);
 if(remove){const button=elem('button','撤下');button.type='button';button.setAttribute('aria-label','撤下 '+text);button.addEventListener('click',()=>{remove();});item.append(' ',button);}return item;
}));}
function draftUI(){
 const d=s().draft,bars=c().score.bars;
 list('map-list',bars.flatMap(b=>d.map.filter(n=>n.id===b.id).map(n=>[`${barName(n.id)} · 绝对格 ${n.start}，${n.length} 格 · ${METERS[n.meter]}`])));
 list('rest-list',d.restGroups.map((g,i)=>[`${barName(g.first)} → ${barName(g.last)}`,()=>{
  change('restGroups',s().draft.restGroups.filter((_,k)=>i!==k),'已撤下这枚休止夹。');$('rest-apply').focus({preventScroll:true});
 }]));
 list('cue-list',d.cueIds.map(id=>[noteSource(c().score.sources.find(n=>n.id===id))+'（不发为本席声音）']));
 $('switch-summary').textContent=d.switch?`${range(d.switch.start,d.switch.start+d.switch.length)} 格 → ${INSTRUMENTS[d.switch.instrument].label}`:'尚未夹入换管安排。';
 $('entry-summary').textContent=d.entranceAt===null?'尚未夹入入口与两音。':`换管后真入口：格 ${d.entranceAt}。`+d.written.map(n=>`格 ${n.at} · ${n.length} 格 · ${pitchLabel(n.midi)}`).join('；');
 $('play-cue').disabled=!d.cueIds.length;
 paint();
}
function change(key,value,text){
 if(active)stop('谱夹变化，旧试听已停止。');
 s().draft={...s().draft,[key]:value};s().result=null;showResult();draftUI();status(text);
}
function entryChange(clear=false){
 if(clear){set('entry-tick',null);inputEntry();s().pending.tick=null;}
 const entrance=int('entry-tick');
 const written=[0,1].map(i=>({at:int('entry-at-'+i),length:int('entry-length-'+i),midi:$('entry-pitch-'+i).value?Number($('entry-pitch-'+i).value):NaN}));
 if(!clear&&(!tickOk(entrance)||written.some(n=>!tickOk(n.at)||!durationOk(n.length)||!Number.isInteger(n.midi))))return status('请完整填写入口和两枚音的起格、长度与记谱音。');
 if(active)stop('谱夹变化，旧试听已停止。');
 s().draft={...s().draft,entranceAt:clear?null:entrance,written:clear?[]:written};s().result=null;showResult();draftUI();status(clear?'已撤下入口与两音。':'入口和两枚记谱音已写入。');
}
function hint(x){
 const b=x.id?barName(x.id):'',n=(x.i??0)+1,guide=mode==='guide',v=x.want;
 const by={
  'map-missing':()=>`${b}还未放进时间图。`,'map-duplicate':()=>`${b}只能出现一次。`,
  'map-start':()=>`${b}起格不对。${guide?'应从 '+v+' 开始。':'从弱起依次累计，不把弱起补成整小节。'}`,
  'map-length':()=>`${b}实际长度核对有误。${guide?'应为 '+v+' 格。':'检查这段拍号与实际小节长度。'}`,
  'map-meter':()=>`${b}拍号或弱起标法不对。${guide?'原谱为 '+METERS[v]+'。':''}`,
  'rest-order':()=> '休止夹的起止小节顺序无效。','rest-not-silent':()=>`${b}不是完整无声的小节。`,
  'rest-meter-cut':()=>`${b}前有拍号切口，必须另夹。`,'rest-mark-cut':()=>`排练字母 ${x.mark} 不能夹在同一条整休止中间。`,
  'rest-repeat':()=>`${b}被夹了两次。`,'rest-missing':()=>`还没有为 ${b}保留整休止。`,
  'cue-count':()=> '须夹入一个真正来自他声部的提示。', 'cue-window':()=> '这条提示不在入口前的最后两格内，或与本席真起音重叠。',
  'switch-missing':()=> '尚未留出换管窗口。','switch-instrument':()=> '换管目标和总谱要求不符。',
  'switch-pin':()=> '换管起点不是这个工作单的候选点。','switch-length':()=> '虚拟换管长度和工作单不符。',
  'switch-mark':()=>`换管不能早于排练字母 ${x.mark}。`,'switch-cue-overlap':()=> '换管须在最后的排练提示窗开始前完成。',
  'switch-own-overlap':()=> '换管压到本席必须真正发声的谱面区间。',
  'entry-first':()=>`标注的真入口不对。${guide?'本席起于格 '+v+'。':'别把别人的提示或只是持续的声音当作起音。'}`,
  'note-missing':()=>`还缺第 ${n} 枚新管音。`,'note-start':()=>`第 ${n} 音起格与原谱不符。`,
  'note-length':()=>`第 ${n} 音长度与原谱不符。`,'note-written':()=>`第 ${n} 音换算后的发声音高不符。${guide?'核对记谱 '+pitchLabel(v)+'，特别注意八度。':'按新乐器核对记谱音与实际八度。'}`,
 };
 return by[x.code]?.()??'这项还有未归入有效谱夹的数据。';
}
function showResult(){
 const r=s().result,output=$('result');$('feedback').replaceChildren();delete output.dataset.pass;
 if(!r){output.textContent='';return;}
 output.dataset.pass=String(r.pass);
 output.textContent=r.pass?'谱夹通过：五项互相独立的检查都一致。':`已核对 ${r.passed.length}/5 项。修正未通过的部分，不能以其它选项抵消。`;
 $('feedback').replaceChildren(...TOOLS.flatMap(t=>r.sections[t].length?r.sections[t].map(x=>elem('li',names[t]+'：'+hint(x))):[elem('li',names[t]+'：已核对。')]));
}
function stop(message='',restore=false){
 rev++;audio.stop();activeClock=null;active=false;cancelDraw();
 if(restore&&document.activeElement===$('stop')&&opener?.isConnected&&!opener.disabled)opener.focus({preventScroll:true});
 opener=null;$('stop').setAttribute('aria-disabled','true');if(message)$('audio').textContent=message;paint();
}
async function listen(which,button){
 stop();if($('muted').checked){$('audio').textContent='已静音，没有启动声音；可继续查总谱和编辑谱夹。';return;}
 const plan=audition(c(),s().draft,which);if(!plan){$('audio').textContent='先把一个来源夹进谱夹再单听。';return;}
 const ticket=rev;active=true;opener=button;$('stop').setAttribute('aria-disabled','false');$('audio').textContent=`准备试听：${tracks[which]}。`;
 try{
  const clock=await audio.play(plan,()=>{if(ticket===rev)stop(tracks[which]+'试听结束。',true);});
  if(!clock||ticket!==rev)return;
  $('audio').textContent=`正在试听：${tracks[which]}。`;
  activeClock={plan,clock};
  if(stageVisible()&&!reduce.matches)frame=requestAnimationFrame(drawPlayback);
 }catch{if(ticket===rev)stop('无法启动音频。仍可使用原谱、来源和分谱检查。',true);}
}
for(const id of Object.keys(CASES))$('mode-'+id).addEventListener('click',()=>{
 if(id===mode)return;stop('已切换总谱，试听需重新启动。');mode=id;status('已打开本场独立谱夹。');bindCase();
});
for(const t of TOOLS)$('tool-'+t).addEventListener('click',()=>tool(t));
$('prev-bar').addEventListener('click',()=>page(-1));$('next-bar').addEventListener('click',()=>page(1));
$('map-bar').addEventListener('change',()=>{if($('map-bar').value)focusBar($('map-bar').value);else hydrateMap();});
for(const [id,t] of [['map-length','map'],['switch-start','switch'],['entry-tick','entry']])$(id).addEventListener('input',()=>{
 if(s().tool===t){s().pending.tick=t==='map'?selectedLengthOnSource():nodeOnSourceFromDraft(int(id));paint();}
});
$('rest-first').addEventListener('change',()=>{s().pending.restFrom=$('rest-first').value;s().pending.restEndPicked=false;paint();});
$('cue-source').addEventListener('change',()=>{const id=$('cue-source').value,n=c().score.sources.find(n=>n.id===id);s().pending.sourceId=id;if(n)focusBar(barOf(n.start).id,false);else paint();});
$('map-apply').addEventListener('click',()=>{
 const id=$('map-bar').value,start=int('map-start'),length=int('map-length'),meter=$('map-meter').value;
 if(!id||!tickOk(start)||!durationOk(length)||!Object.hasOwn(METERS,meter))return status('请填完整的小节起格、长度和拍号。');
 change('map',[...s().draft.map.filter(n=>n.id!==id),{id,start,length,meter}],'已夹入该小节的时间记录。');
});
$('map-clear').addEventListener('click',()=>{const id=$('map-bar').value;change('map',s().draft.map.filter(n=>n.id!==id),'已撤下这一小节。');hydrateMap();paint();});
$('rest-apply').addEventListener('click',()=>{
 const first=$('rest-first').value,last=$('rest-last').value;
 if(!first||!last)return status('先选休止的第一及最后小节。');
 s().pending.restEndPicked=true; // next projected clip starts a new range, even after a native submission
 change('restGroups',[...s().draft.restGroups,{first,last}],'已夹入休止范围。');
});
$('rest-clear').addEventListener('click',()=>{s().pending={};set('rest-first',null);set('rest-last',null);change('restGroups',[],'已清空休止夹。');});
$('cue-apply').addEventListener('click',()=>{const id=$('cue-source').value;if(!c().score.sources.some(n=>n.id===id))return status('先选一个真正出现在总谱的来源。');change('cueIds',[id],'已夹入一个提示来源。本席发声不受提示影响。');});
$('cue-clear').addEventListener('click',()=>{set('cue-source',null);s().pending.sourceId=null;change('cueIds',[],'已撤下提示。');});
$('switch-apply').addEventListener('click',()=>{
 const start=int('switch-start'),length=int('switch-length'),instrument=$('switch-instrument').value;
 if(!tickOk(start)||!durationOk(length)||!Object.hasOwn(INSTRUMENTS,instrument))return status('请填写换管起格、时长与新管。');
 change('switch',{start,length,instrument},'已夹入换管窗口。');
});
$('switch-clear').addEventListener('click',()=>{for(const k of ['start','length','instrument'])set('switch-'+k,null);s().pending.tick=null;change('switch',null,'已撤下换管窗口。');});
$('entry-apply').addEventListener('click',()=>entryChange());$('entry-clear').addEventListener('click',()=>entryChange(true));
$('check').addEventListener('click',()=>{s().result=inspect(c(),s().draft);showResult();});
for(const t of Object.keys(tracks))$('play-'+t).addEventListener('click',e=>listen(t,e.currentTarget));
$('stop').addEventListener('click',()=>{if(active)stop('试听已停止。',true);});
$('muted').addEventListener('change',()=>{if(active)stop('试听已停止。');});
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&active&&!(e.target instanceof Element&&e.target.matches('select,input:not([type=checkbox]),textarea,[contenteditable]'))){e.preventDefault();stop('试听已停止。',true);}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){suspendStage();stop('试听已停止。');}else refreshDisplay();});
window.addEventListener('pagehide',()=>{pageExited=true;suspendStage();stop('试听已停止。');});
window.addEventListener('pageshow',()=>{pageExited=false;refreshDisplay();});
forced.addEventListener('change',refreshDisplay);reduce.addEventListener('change',refreshDisplay);
const sectionEntry=document.querySelector('#csr-open'), sectionRoot=document.querySelector('#csr-bench');
const originalMain=document.querySelector('#opp-main'), originalSkip=document.querySelector('.opp-skip');
let sectionBench=null, sectionOpening=false;
sectionEntry.addEventListener('click',async()=>{
 if(sectionOpening||!sectionRoot.hidden)return;
 sectionOpening=true;stop('试听已停止。');
 try{
  if(!sectionBench){
   const {mountClarinetSection}=await import('./clarinet-section-articulation-game.js');
   sectionBench=mountClarinetSection(sectionRoot,{leave:()=>{
    sectionBench.hide();originalMain.hidden=false;originalSkip.hidden=false;
    sectionEntry.setAttribute('aria-expanded','false');refreshDisplay();sectionEntry.focus();
   }});
  }
  if(document.hidden)return;
  stop();suspendStage();originalMain.hidden=true;originalSkip.hidden=true;
  sectionEntry.setAttribute('aria-expanded','true');sectionBench.show();
 }catch{
  sectionBench?.hide();originalMain.hidden=false;originalSkip.hidden=false;refreshDisplay();
  sectionEntry.setAttribute('aria-expanded','false');status('暂时无法打开二席接句台。');
 }finally{sectionOpening=false;}
});

bindCase();
