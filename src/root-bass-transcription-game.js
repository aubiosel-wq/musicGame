import {publicMeta,newDraft,put,grade,auditionPlan,symbolicEvidence,noteName,spellingOptions} from './root-bass-transcription-model.js';
import {mountRootBass,printedRootBass} from './root-bass-transcription-scene.js';
import {rootBassAudio} from './root-bass-transcription-audio.js';
const $=key=>document.getElementById('rbt-'+key), forced=matchMedia('(forced-colors: active)'), audio=rootBassAudio();
const el=(t,v)=>{const n=document.createElement(t);if(v!=null)n.textContent=v;return n;};
const opt=(v,t)=>{const n=el('option',t);n.value=v;return n;};
const txt=(k,t)=>{if($(k).textContent!==t)$(k).textContent=t;};
const names={bass:'实音低音',root:'根音'},rels={same:'不变',moves:'变化'};
const drafts=new Map(), blank=(id,take,notation=false)=>({draft:newDraft(id,take),passed:false,source:false,dual:false,notation});
for(const id of ['guide','transfer'])for(const take of ['a','b'])drafts.set(id+':'+take,blank(id,take));
let id='guide',take='a',turn,meta,pick,tool='pins',part='all',scope='all',stage,oldDraft,away=false,frame=0,epoch=0,playing=false,owner;
const fullyGuided=()=>['a','b'].every(t=>drafts.get('guide:'+t).passed);
function selected(role=pick?.role??'bass',slot=pick?.slot??0,pair=pick?.pair??0){
 const x=turn.draft.pins[slot][role];return {role,slot,pair,midi:x?.midi??null,spelling:x?.spelling??null,relation:turn.draft.relations[pair][role]};
}
function name(m,s,role){return m==null?'未写':role==='bass'?noteName(m,s??undefined):(s??spellingOptions(m).join('／'))+'（听用 '+noteName(m,s??undefined)+'）';}
function opts(k,arr,placeholder,label){
 const n=$(k),signature=JSON.stringify(arr);if(n.dataset.signature===signature)return;n.dataset.signature=signature;
 n.replaceChildren(opt('',placeholder),...arr.map(x=>opt(String(x),label(x))));
}
function reflect(){
 const d=turn.draft,p=pick,pins=tool==='pins',x=d.pins[p.slot][p.role];
 for(const k of ['guide','transfer'])$(k).setAttribute('aria-pressed',String(k===id));$('transfer').disabled=id!=='transfer'&&!fullyGuided();
 opts('pitch',pins?(p.role==='bass'?meta.bassPitches:meta.rootPitches):[],'未写',m=>noteName(m));
 opts('spelling',p.midi==null?[]:spellingOptions(p.midi),'选写法',s=>s);
 for(const [k,v] of Object.entries({tool,slot:p.slot,role:p.role,pitch:p.midi,spelling:p.spelling,pair:p.pair,relation:p.relation,take,part,'audition-scope':scope}))$(k).value=v==null?'':String(v);
 for(const k of ['slot','pitch'])$(k).disabled=!pins;for(const k of ['pair','relation','audition-scope'])$(k).disabled=pins&&k!=='audition-scope'||!pins&&k==='audition-scope';
 $('spelling').disabled=!pins||p.midi==null;
 const saved=pins?p.midi===(x?.midi??null)&&p.spelling===(x?.spelling??null):p.relation===d.relations[p.pair][p.role];
 txt('selection',(pins?meta.slots[p.slot].label+' · '+names[p.role]+' '+name(p.midi,p.spelling,p.role):meta.pairs[p.pair].label+' · '+names[p.role]+' '+(rels[p.relation]??'未选'))+' · '+(saved?'草稿一致':'未写入'));
 if(d!==oldDraft){
  oldDraft=d;const paper=printedRootBass(meta,d);
  $('score').replaceChildren(paper.svg);$('score-text').replaceChildren(...paper.description.map(v=>el('li',v)));
  $('rows').replaceChildren(...d.pins.map(({bass,root},i)=>{
   const n=el('li',meta.slots[i].label+' · 低音 '+name(bass?.midi,bass?.spelling,'bass')+' · 根音 '+name(root?.midi,root?.spelling,'root'));
   n.dataset.slot=String(i);if(bass)n.dataset.bass=bass.midi;if(root)n.dataset.root=root.midi;return n;
  }),...d.relations.map((v,i)=>{
   const n=el('li',meta.pairs[i].label+' · 低音 '+(rels[v.bass]??'未选')+' · 根音 '+(rels[v.root]??'未选'));n.dataset.pair=String(i);return n;
  }));
 }
 if(!away&&!$('canvas').hidden)stage?.render({meta,draft:d,tool,selection:pick});
}
function stop(t='',focus=false){
 epoch++;audio.stop();playing=false;
 if(focus&&document.activeElement===$('stop')&&owner?.isConnected)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;if(t)txt('audio',t);
}
function clear(){txt('result','');delete $('result').dataset.pass;$('errors').replaceChildren();}
function notation(open){
 $('notation-toggle').setAttribute('aria-expanded',String(open));$('notation-panel').hidden=!open;$('notation-data').replaceChildren();
 if(open){turn.notation=true;$('notation-data').replaceChildren(...symbolicEvidence(id,take).rows.map(r=>el('li',meta.slots[r.slot].label+' · '+r.atMs+'–'+r.endMs+'ms · '+r.notes.map(n=>n.name).join(' / '))));}
}
function setup(){
 meta=publicMeta(id);turn=drafts.get(id+':'+take);tool='pins';part='all';scope='all';oldDraft=null;pick=selected('bass',0,0);
 $('slot').replaceChildren(...meta.slots.map((s,i)=>opt(String(i),s.label)));$('pair').replaceChildren(...meta.pairs.map((s,i)=>opt(String(i),s.label)));
 $('play-tone').setAttribute('aria-label','试听参考音 '+meta.reference.name);txt('title',meta.title);
 txt('brief',meta.key+' · 标定音 '+meta.reference.name+'。每次三音齐奏，记下实际最低音与推断根音，再分别判断两组的变化。');
 clear();notation(false);reflect();
}
function choose(k,v){
 if(k==='role')pick=selected(v);
 else if(k==='slot'&&meta.slots[v]){
  if(scope==='slot'&&playing&&v!==pick.slot)stop('换了局部试听位置，不自动播放。');
  pick={...selected(pick.role,v),relation:pick.relation};
 }else if(k==='pair'&&meta.pairs[v])pick={...pick,pair:v,relation:turn.draft.relations[v][pick.role]};
 else if(k==='midi')pick={...pick,midi:v,spelling:spellingOptions(v).includes(pick.spelling)?pick.spelling:null};
 else if(['spelling','relation'].includes(k))pick={...pick,[k]:v};
 reflect();
}
for(const k of ['role','slot','pair','pitch','spelling','relation'])$(k).addEventListener('change',e=>{
 const key=k==='pitch'?'midi':k,v=e.currentTarget.value;
 choose(key,v===''?null:['slot','pair','midi'].includes(key)?Number(v):v);
});
$('tool').addEventListener('change',e=>{
 tool=e.currentTarget.value;pick=selected();
 if(tool==='relations'&&scope==='slot'){scope='all';if(playing)stop('成对比较使用全段，不自动播放。');}
 reflect();
});
$('commit').addEventListener('click',()=>{
 const {slot,role,midi,spelling,pair,relation}=pick,d=turn.draft,isPin=tool==='pins';
 const changed=put(id,d,isPin?{kind:'pin',slot,role,midi,spelling}:{kind:'relation',pair,role,relation});
 if(d===changed)return;
 if(isPin&&(d.pins[slot][role]?.midi??null)!==midi){turn.dual=false;if(playing)stop('发声草稿已修改，旧试听停止。');}
 turn.draft=changed;turn.passed=false;clear();reflect();
});
for(const k of ['guide','transfer'])$(k).addEventListener('click',()=>{if(id!==k&&!$(k).disabled){stop('换了题组，不自动播放。');id=k;take='a';setup();}});
$('take').addEventListener('change',e=>{const v=e.currentTarget.value;if(['a','b'].includes(v)&&v!==take){stop('换了原声录例，不自动播放。');take=v;setup();}});
$('reset').addEventListener('click',()=>{stop('本录例的草稿已清空。');drafts.set(id+':'+take,blank(id,take,turn.notation));setup();});
$('notation-toggle').addEventListener('click',()=>notation($('notation-toggle').getAttribute('aria-expanded')!=='true'));
for(const [mode,k] of Object.entries({source:'play-source',draft:'play-draft',reference:'play-tone'}))$(k).addEventListener('click',async e=>{
 const button=e.currentTarget;stop();
 if($('muted').checked){txt('audio','当前静音。可明确打开原始谱面走记谱路径，不验证听辨。');return;}
 const track=mode==='draft'?part:'all',slot=mode==='reference'||scope==='all'?null:pick.slot;
 const plan=auditionPlan(id,turn.draft,{take,mode,part:track,slot});
 if(!plan.events.length){txt('audio','还没有可发声的自写音。');return;}
 const token=epoch,S=turn,eligible=slot===null&&mode==='draft'&&track==='all'&&S.draft.pins.every(x=>x.bass&&x.root);
 const label=(mode==='reference'?'标定音 '+meta.reference.name:mode==='source'?'原声全部声部':track==='all'?'我写的两条轨':'我写的'+names[track])+(slot===null?'':' · '+meta.slots[slot].label);
 owner=button;playing=true;$('stop').disabled=false;txt('audio','正在启动：'+label+'。');
 try{if(await audio.play(plan,({completed})=>{
  if(token!==epoch)return;
  if(completed&&slot===null){if(mode==='source')S.source=true;if(eligible)S.dual=true;}
  stop(completed?label+'播放结束。':'音频中断，已停止。',true);
 })&&token===epoch)txt('audio','正在试听：'+label+'。');}
 catch{if(token===epoch)stop('不能启动试听；仍可走记谱路径。',true);}
});
for(const k of ['part','audition-scope'])$(k).addEventListener('change',e=>{const v=e.currentTarget.value;if(k==='part')part=v;else scope=v;if(playing)stop('更改试听选项，不自动播放。');});
$('muted').addEventListener('change',()=>{if(playing)stop('静音选项改变，已经停止。');});
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('check').addEventListener('click',()=>{
 const heard=!turn.notation&&!$('muted').checked&&turn.source&&turn.dual;
 if(!turn.notation&&!heard){$('result').dataset.pass='false';$('errors').replaceChildren();txt('result','核对前请完整播放该录例原声和当前两条草稿，或明确打开原始谱面走记谱路径。');return;}
 const g=grade(id,turn.draft,{evidence:heard?'audio-comparison':'notated'});turn.passed=g.pass;$('result').dataset.pass=String(g.pass);
 const rows=g.rows.map(r=>el('li',meta.slots[r.slot].label+' · 低音'+(r.bassMidi?'音高符合':r.bassClass?'音级符合，八度需再核对':'实际音高需核对')+' · 根音'+(r.rootClass?'音级符合':'音级需核对')+
  (r.bassSpelling===false||r.rootSpelling===false?' · 书写名称需按本调或展示谱核对；不是声音差异。':'')));
 rows.push(...g.comparisons.map(r=>el('li',meta.pairs[r.pair].label+' · '+Object.keys(names).map(k=>{
  const anchored=meta.pairs[r.pair].slots.every(i=>g.rows[i][k==='bass'?'bassMidi':'rootClass']);return names[k]+'：'+(r.grounded[k]?'判断与两音一致':anchored?'关系需核对':'先写准用来比较的两个音');
 }).join(' · '))));
 $('errors').replaceChildren(...rows);
 const done=['a','b'].filter(t=>drafts.get('guide:'+t).passed).length;
 txt('result',g.pass?'此录例写谱及关系符合。'+(id==='guide'?' 导练已通过 '+done+'/2 个录例。':'')+(turn.notation?' 本录例已用记谱路径。':' 原声和自己的全段草稿都已播放；软件不验证听辨。'):'两条轨独立核对。正确的低音，不保证根音也正确。');
 reflect();
});
stage=mountRootBass($('canvas'),{onPick:v=>v.kind==='pitch'?choose('midi',v.midi):choose(v.kind,v[v.kind]),onPreview:v=>txt('preview',v?.text??'')});
function present(){const fallback=forced.matches||!stage?.available;$('canvas').hidden=fallback;$('fallback').hidden=!fallback;if(fallback)stage?.suspend?.();else if(!away)stage?.resume?.();}
function leave(){if(frame)cancelAnimationFrame(frame);frame=0;if(away)return;away=true;stage?.suspend?.();stop('离开场景，已停止。');}
function shown(){away=false;present();if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(!away&&!document.hidden)reflect();});}
addEventListener('pagehide',leave);addEventListener('pageshow',shown);
document.addEventListener('visibilitychange',()=>document.hidden?leave():shown());forced.addEventListener?.('change',()=>{present();if(!away)reflect();});
addEventListener('keydown',e=>{if(e.key==='Escape'&&playing){e.preventDefault();stop('已停止。',true);}});
try{if(JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true)$('muted').checked=true;}catch{}
present();setup();
