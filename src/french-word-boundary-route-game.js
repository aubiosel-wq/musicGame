import {CASES,EDGE_GAP_MS,publicMeta,newDraft,put,grade,lexicalEvidence,auditionPlan} from './french-word-boundary-route-model.js';
import {mountFrenchBoundary,printedFrenchBoundary} from './french-word-boundary-route-scene.js';
import {frenchBoundaryAudio} from './french-word-boundary-route-audio.js';

const $=id=>document.getElementById('fwr-'+id);
const el=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n;};
const french=t=>{const n=el('span',t);n.lang='fr';return n;};
const withPhrase=(before,phrase,after)=>({before,phrase,after});
function writePhrase(n,{before,phrase,after}){
 // Keep the live-region node itself and its children when nothing was changed.
 if(n.textContent!==before+phrase+after)n.replaceChildren(before,french(phrase),after);
}
function text(id,t){
 const n=$(id);
 if(typeof t!=='string')writePhrase(n,t);
 else if(n.textContent!==t)n.textContent=t;
}
const option=(v,t)=>{const n=el('option',t);n.value=v;return n;};
const forced=matchMedia('(forced-colors: active)'),audio=frenchBoundaryAudio();
const words={link:'连诵标记','no-link':'明确不连诵'}, modes={bare:'固定底轨',reference:'合成参照',draft:'我的安排'};
const tracks={all:'全部',vowel:'固定元音计时音',piano:'独立琴声',bridge:'只听边界标记'};
const heard=new Set(),exposure=new Set();
try{for(const k of ['guide','transfer'])if(sessionStorage.getItem('fwr-lexical:'+k)==='yes')exposure.add(k);}catch{/* page-only fallback */}
let id='guide',score,meta,draft,selection,part='all',lexicalShown=false,unlocked=false,
 stage,away=false,frame=0,active=false,owner=null,rev=0,lastDrawn=null,lastLane=null;
const phrase=lane=>meta.lanes.find(x=>x.id===lane)?.text??'';
function visible(){
 const native=stage?.available===false||forced.matches;
 $('canvas').hidden=native;$('fallback').hidden=!native;
 if(native)stage?.suspend?.();else if(!away)stage?.resume?.();
}
function reflect(){
 const s=selection;
 $('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));$('transfer').disabled=!unlocked;
 $('lane').value=s.lane;$('decision').value=s.decision??'';$('placement').value=s.startMs==null?'':String(s.startMs);
 $('placement').disabled=s.decision!=='link';$('part').value=part;
 $('commit').disabled=!s.decision||(s.decision==='link'&&s.startMs==null);
 $('lexical-toggle').setAttribute('aria-expanded',String(lexicalShown));$('lexical-panel').hidden=!lexicalShown;
 const t=s.decision==='no-link'?'不写入标记':s.startMs==null?'未定标记位置':s.startMs+'–'+(s.startMs+meta.markerMs)+' ms';
 text('selection',withPhrase('',phrase(s.lane),' · '+(words[s.decision]??'尚未选择')+' · '+t+'。必须点击写入才更改草稿。'));
 if(lastLane!==s.lane){
  const shown=printedFrenchBoundary(meta,s.lane);
  const line=el('li');writePhrase(line,shown.heading);
  $('score').replaceChildren(shown.svg);$('score-text').replaceChildren(line,...shown.description.slice(1).map(v=>el('li',v)));
  lastLane=s.lane;
 }
 if(draft!==lastDrawn){
  $('rows').replaceChildren(...meta.lanes.map(l=>{
   const n=draft.rows[l.id],w=n.startMs==null?'':n.startMs+'–'+(n.startMs+meta.markerMs)+' ms';
   const e=el('li');e.append(french(l.text),' · '+(words[n.decision]??'未写')+(w?' · '+w:''));e.dataset.lane=l.id;
   if(n.startMs!=null)e.dataset.start=String(n.startMs);return e;
  }));
  lastDrawn=draft;
 }
 if(!away)stage?.render({meta,draft,lane:s.lane,selection:{...s}});
}
function clearResult(){text('result','');delete $('result').dataset.pass;$('errors').replaceChildren();}
function stop(message='',giveFocus=false){
 rev++;audio.stop();active=false;
 if(giveFocus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;if(message)text('audio',message);
}
function setup(){
 score=CASES[id];meta=publicMeta(score);draft=newDraft(score);
 const first=meta.lanes[0].id;
 selection={lane:first,...draft.rows[first]};part='all';lexicalShown=false;heard.clear();
 lastLane=null;
 $('lane').replaceChildren(...meta.lanes.map(l=>{const n=option(l.id,l.text);n.lang='fr';return n;}));
 $('decision').replaceChildren(option('','选择连接或明确不连接'),...Object.entries(words).map(([a,b])=>option(a,b)));
 $('placement').replaceChildren(option('','选择标记开始时间'),...meta.detents.map(n=>option(String(n),n+' ms')));
 $('part').replaceChildren(...Object.entries(tracks).map(([a,b])=>option(a,b)));
 $('lexical-data').replaceChildren();
 text('title',meta.title);
 text('brief',(id==='guide'?'两条词组共用固定乐谱。标记不是实际发音，不能拖动声部起点。':'新时值、新词组。元音起点仍按原谱固定。')+' 本题时序：若写入标记，两端到原元音边缘各留 '+EDGE_GAP_MS.min+'–'+EDGE_GAP_MS.max+' ms；这不是通用演唱时值。');
 clearResult();reflect();
}
function chooseLane(lane){
 if(!meta.lanes.some(x=>x.id===lane))return;
 if(active)stop('换了词组，不会自动播放。');
 selection={lane,...draft.rows[lane]};reflect();
}
function chooseDecision(decision){
 selection={...selection,decision,startMs:decision==='link'?selection.startMs:null};
 reflect();
}
function chooseTick(startMs){
 if(!meta.detents.includes(startMs))return;
 selection={...selection,decision:'link',startMs};reflect();
}
$('lane').addEventListener('change',e=>chooseLane(e.currentTarget.value));
$('decision').addEventListener('change',e=>chooseDecision(e.currentTarget.value||null));
$('placement').addEventListener('change',e=>{
 const s=e.currentTarget.value;if(s===''){selection={...selection,startMs:null};reflect();}else chooseTick(Number(s));
});
$('commit').addEventListener('click',()=>{
 const {lane,decision,startMs}=selection;
 if(decision==='link'&&startMs!=null)draft=put(score,draft,{kind:'place',lane,startMs});
 else if(decision==='no-link')draft=put(score,draft,{kind:'decision',lane,decision});
 else return;
 if(active)stop('修改了当前词界，停止旧试听。');
 heard.delete(lane+':draft:all');clearResult();text('state','已写入这个词界；原谱音符、元音和独立琴声保持不变。');reflect();
});
$('part').addEventListener('change',e=>{
 if(active)stop('已换独听路由，不自动播放。');
 part=e.currentTarget.value;reflect();
});
for(const k of ['guide','transfer'])$(k).addEventListener('click',()=>{
 if(id===k||k==='transfer'&&!unlocked)return;
 stop('切换歌词和原谱，不自动播放。');id=k;setup();
});
$('reset').addEventListener('click',()=>{stop('已清空草稿，不自动播放。');setup();text('state','原谱保留。');});
async function hear(mode,button){
 stop();
 if($('muted').checked){text('audio','当前静音。仍可按词法和谱面核对，不记为完整试听。');return;}
 const lane=selection.lane,track=part;
 const plan=auditionPlan(score,draft,{mode,lane,part:track});
 if(!plan.events.length){text('audio','这个路由里没有声响。没有标记不等于已经完成比较。');return;}
 const epoch=rev,chosenPhrase=phrase(lane),before=modes[mode]+' · ',after=' · '+tracks[track];
 active=true;owner=button;$('stop').disabled=false;
 text('audio',withPhrase('正在启动：'+before,chosenPhrase,after+'。'));
 try{if(await audio.play(plan,({completed})=>{
  if(epoch!==rev)return;
  if(completed)heard.add(lane+':'+mode+':'+track);
  stop(completed?withPhrase(before,chosenPhrase,after+'播放完毕。'):'声音中断，未记为完整试听。',true);
 })&&epoch===rev)text('audio',withPhrase('正在试听：'+before,chosenPhrase,after+'。'));}
 catch{if(epoch===rev)stop('无法启动本地声音；可选择明确的词法核对。',true);}
}
for(const k of Object.keys(modes))$('play-'+k).addEventListener('click',e=>hear(k,e.currentTarget));
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('muted').addEventListener('change',()=>{if(active)stop('已停止。');});
$('lexical-toggle').addEventListener('click',()=>{
 lexicalShown=!lexicalShown;
 if(lexicalShown){
  const facts=lexicalEvidence(score);
  $('lexical-data').replaceChildren(...facts.lanes.map(x=>{
   const n=el('li'),soft=x.class==='h-muet';
   n.append(french(x.text),'：',french(soft?'h muet':'h aspiré'),
    (soft?'，允许本题的 '+words.link:'，'+words['no-link']+'，也不发 [h]')+'。');
   const a=el('a','原词核对');a.href=x.dictionary;a.rel='noreferrer';n.append(' ',a);return n;
  }));
  exposure.add(id);try{sessionStorage.setItem('fwr-lexical:'+id,'yes');}catch{/* page-local evidence retained */}
  clearResult();
 }else $('lexical-data').replaceChildren();
 reflect();
});
const errors={integrity:'输入完整性',explicit:'两个词界都作了明确决定',lexical:'词法类别',count:'整个乐句只有一个连诵标记',
 placement:'标记的实际边界位置',uncoveredVowel:'保留原元音起点、不覆盖它',blockedSilence:'禁止连诵的词界不插入标记'};
$('check').addEventListener('click',()=>{
 const notated=exposure.has(id);
 if(!notated&&!meta.lanes.every(l=>Object.keys(modes).every(m=>heard.has(l.id+':'+m+':all')))){
  text('result','请选「全部」并完整比较两条词组的固定底轨、合成参照和草稿，或明确展开词法核对。');return;
 }
 const r=grade(score,draft,{evidence:notated?'notated':'comparison'});
 $('result').dataset.pass=String(r.pass);
 text('result',(r.pass?'本题的词法选择与乐谱时点通过。':'还需核对实际词界和标记位置。')+
  (notated?' 本例为词法与谱面核对。':' 本轮完成合成对照播放，不验证实际听辨、发音或演唱。'));
 $('errors').replaceChildren(...Object.entries(r.checks).map(([k,v])=>el('li',(errors[k]??k)+'：'+(v?'符合':'请再核对'))));
 if(r.pass&&id==='guide'){unlocked=true;reflect();}
});
stage=mountFrenchBoundary($('canvas'),{onPreview:v=>text('preview',v?.notice||v?.text||'键盘预览：1 时间，2 决定。'),onPick:v=>{
 if(v.kind==='lane')chooseLane(v.lane);
 else if(v.kind==='decision'){if(v.lane&&selection.lane!==v.lane)chooseLane(v.lane);chooseDecision(v.decision);}
 else if(v.kind==='place'){if(v.lane&&selection.lane!==v.lane)chooseLane(v.lane);chooseTick(v.startMs);}
}});
function leave(){if(frame)cancelAnimationFrame(frame);frame=0;if(away)return;away=true;stage?.suspend?.();stop('离开时已停止，不会自动播放。');}
function shown(){away=false;visible();if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(!away&&!document.hidden)reflect();});}
addEventListener('pagehide',leave);addEventListener('pageshow',shown);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else shown();});
forced.addEventListener?.('change',visible);
addEventListener('keydown',e=>{if(e.key==='Escape'&&active){e.preventDefault();stop('已停止。',true);}});
try{if(JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true)$('muted').checked=true;}catch{/* no saved preference */}
visible();setup();

const weakEntry = document.querySelector('#fwe-open'), weakArea = document.querySelector('#fwe-root');
const originalBoundary = document.querySelector('#fwr-main'), boundarySkip = document.querySelector('.fwr-skip');
let weakBench = null, pendingBench = false, benchRevision = 0;
function closeWeakBench(focus = false) {
 benchRevision++;
 if (!weakBench || weakArea.hidden) return;
 weakBench.hide();
 originalBoundary.hidden = false;
 weakEntry.setAttribute('aria-expanded', 'false');
 boundarySkip.href = '#fwr-stage'; boundarySkip.textContent = '跳到词界轨道';
 if (focus) weakEntry.focus();
}
weakEntry.addEventListener('click', async () => {
 if (pendingBench || !weakArea.hidden) return;
 pendingBench = true;
 const ticket = ++benchRevision;
 stop('已停止原练习。');
 try {
  if (!weakBench) {
   const { mountFrenchWeakE } = await import('./french-weak-e-game.js');
   weakBench = mountFrenchWeakE(weakArea, { back: () => closeWeakBench(true) });
  }
  if (ticket !== benchRevision || document.hidden) return;
  originalBoundary.hidden = true;
  weakEntry.setAttribute('aria-expanded', 'true');
  boundarySkip.href = '#fwe-transport'; boundarySkip.textContent = '跳到弱 e 试听与编辑';
  weakBench.show({ inheritQuiet: $('muted').checked });
 } catch {
  closeWeakBench(false);
  originalBoundary.hidden = false;
  weakEntry.focus();
  text('state', '暂时不能打开弱 e 谱台；原练习仍可继续。');
 } finally { pendingBench = false; }
});
function coldWeakBench() {
 closeWeakBench(false);
 weakBench?.resetVisit();
}
addEventListener('pagehide', coldWeakBench);
addEventListener('pageshow', event => { if (event.persisted) coldWeakBench(); });
