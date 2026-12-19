import {publicMeta,newDraft,put,grade,auditionPlan,noteName} from './fugue-answer-atelier-model.js';
import {mountFugueAnswer,printedFugueAnswer} from './fugue-answer-atelier-scene.js';
import {fugueAnswerAudio} from './fugue-answer-atelier-audio.js';
const q=k=>document.getElementById('faa-'+k),n=(tag,v)=>{const a=document.createElement(tag);if(v!=null)a.textContent=v;return a;},
 o=(v,t)=>{const a=n('option',t);a.value=v;return a;},set=(k,v)=>{if(q(k).textContent!==v)q(k).textContent=v;};
const audio=fugueAnswerAudio(),forced=matchMedia('(forced-colors: active)'),states=new Map(['guide','transfer'].map(k=>[k,{draft:newDraft(k),passed:false}]));
const voices={all:'三条轨',a:'A 源轨',b:'B 答题轨',c:'C 回归轨',answer:'B 答题',counter:'A 对题',carry:'B 承接'};
const fields={slot:'slot',pitch:'midi',launch:'launch',register:'register','answer-kind':'answerKind',witness:'witness'};
const labels={integrity:'草稿完整',complete:'写齐所有音',answerEntry:'B 答题的进入',answerKind:'答题类型',answerPitches:'答题音程',
 adjustmentWitness:'改变音程的位置',tonicHandoff:'答题与原主题尾音',counterMotif:'自写对题',counterpoint:'第二入口后的对位',
 carryTiming:'对题在 B 的承接时点',carryRegister:'对题在 B 的实际移位',carryCounterpoint:'承接后的对位',voiceContinuity:'旋律连接'};
let id='guide',part='all',tool='answer',turn,meta,pick,stage,printed,away=false,frame=0,epoch=0,owner,active=false;
const nm=m=>Number.isFinite(m)?noteName(m):'未写',signed=x=>x==null?'未选':(x>0?'+':'')+x+' 半音';
function time(t){if(t==null)return '未选';const k=t%meta.frameTicks;return '第 '+(1+Math.floor(t/meta.frameTicks))+' 小节第 '+(1+Math.floor(k/2))+' 拍'+(k%2?'后半':'');}
const slots=()=>tool==='answer'?meta.answerSlots:tool==='counter'?meta.counterSlots:[];
function pending(slot=0){
 const d=turn.draft;return {slot,midi:d[tool]?.[slot]??null,launch:tool==='transfer'?d.carryAt:d.answerAt,
 register:d.carryShift,answerKind:d.answerKind,witness:d.witness};
}
function opts(k,values,blank,fmt){
 const rows=[['',blank],...values.map(v=>[String(v),fmt(v)])],key=JSON.stringify(rows),e=q(k);
 if(e.dataset.domain!==key){e.dataset.domain=key;e.replaceChildren(...rows.map(([v,t])=>o(v,t)));}
}
function reflect(){
 const d=turn.draft,p=pick,ink=tool==='answer'||tool==='counter',launch=tool==='answer'||tool==='transfer';
 for(const k of ['guide','transfer'])q(k).setAttribute('aria-pressed',String(k===id));q('transfer').disabled=id!=='transfer'&&!states.get('guide').passed;
 q('tool').value=tool;q('part').value=part;
 opts('slot',slots().map((_,i)=>i),'选择原谱格',i=>'第 '+(i+1)+' 音 · '+(tool==='counter'?time(meta.frameTicks+slots()[i].offset):'相对格 '+slots()[i].offset));
 opts('pitch',ink?(tool==='answer'?meta.answerPitches:meta.counterPitches):[],'未写',nm);
 opts('launch',launch?(tool==='answer'?meta.answerEntries:meta.carryEntries):[],'选择进入',time);
 opts('register',tool==='transfer'?meta.carryShifts:[],'选择移位',signed);
 opts('witness',['none',...meta.answerSlots.map((_,i)=>i)],'未选证据',w=>w==='none'?'没有变化音符':'B 答题第 '+(w+1)+' 音');
 for(const [k,f] of Object.entries(fields))q(k).value=p[f]==null?(k==='answer-kind'?'unset':''):String(p[f]);
 q('slot').disabled=q('pitch').disabled=!ink;q('launch').disabled=!launch;q('register').disabled=tool!=='transfer';
 for(const k of ['answer-kind','witness'])q(k).disabled=tool!=='witness';
 const saved=ink?(p.midi===d[tool][p.slot]&&(tool!=='answer'||p.launch===d.answerAt)):tool==='transfer'?
  p.launch===d.carryAt&&p.register===d.carryShift:p.answerKind===d.answerKind&&p.witness===d.witness;
 set('selection',(ink?'第 '+(p.slot+1)+' 音 · '+nm(p.midi)+(tool==='answer'?' · B 进入 '+time(p.launch):''):
 tool==='transfer'?'B 承接 · '+time(p.launch)+' · '+signed(p.register):
 (p.answerKind==='real'?'实答题':p.answerKind==='tonal'?'调性答题':'未选类型')+' · '+(p.witness==='none'?'没有受改的音':p.witness==null?'未标证据':'B 第 '+(p.witness+1)+' 音'))+' · '+(saved?'草稿一致':'未写入'));
 if(printed!==d){printed=d;const paper=printedFugueAnswer(meta,d);q('score').replaceChildren(paper.svg);q('score-text').replaceChildren(...paper.description.map(s=>n('li',s)));
 q('rows').replaceChildren(...['answer','counter'].flatMap(k=>d[k].map((m,i)=>{
  const r=n('li',(k==='answer'?'B 答题':'A 对题')+' · 第 '+(i+1)+' 音 · '+nm(m));r.dataset.lane=k;r.dataset.slot=i;if(m!=null)r.dataset.midi=m;return r;
 })),n('li','B 答题：'+time(d.answerAt)),n('li','B 承接：'+time(d.carryAt)+' · '+signed(d.carryShift)));}
 if(!away&&!q('canvas').hidden)stage?.render({meta,draft:d,tool,selection:pick});
}
function pickField(k,v){if(k==='slot'){if(!slots()[v])return;pick={...pick,slot:v,midi:turn.draft[tool][v]};}else pick={...pick,[k]:v};reflect();}
function stopper(t='',focus=false){epoch++;audio.stop();active=false;if(focus&&document.activeElement===q('stop')&&owner?.isConnected)owner.focus({preventScroll:true});owner=null;q('stop').disabled=true;if(t)set('audio',t);}
function clear(){set('result','');delete q('result').dataset.pass;q('errors').replaceChildren();}
function setup(){meta=publicMeta(id);turn=states.get(id);tool='answer';part='all';printed=null;pick=pending();clear();
 q('part').replaceChildren(...Object.entries(voices).map(([k,v])=>o(k,v)));
 set('title',meta.title);set('brief',meta.key+' · '+meta.meter+'/4。固定 A 的原主题和尾音，再写 B 答题；当 C 回归时，让 B 在正确音区继续同一个自写对题。');reflect();}
q('tool').addEventListener('change',e=>{tool=e.currentTarget.value;pick=pending();reflect();});
for(const [input,k] of Object.entries(fields))q(input).addEventListener('change',e=>{const v=e.currentTarget.value;
 pickField(k,v===''||v==='unset'?null:v==='real'||v==='tonal'||v==='none'?v:Number(v));});
q('commit').addEventListener('click',()=>{
 const d=turn.draft,p=pick;let next=d;
 const apply=x=>{next=put(id,next,x);};
 if(tool==='answer'){apply({kind:'entry',lane:'answer',at:p.launch});apply({kind:'pitch',lane:'answer',slot:p.slot,midi:p.midi});}
 else if(tool==='counter')apply({kind:'pitch',lane:'counter',slot:p.slot,midi:p.midi});
 else if(tool==='transfer'){apply({kind:'entry',lane:'carry',at:p.launch});apply({kind:'carry-shift',semitones:p.register});}
 else {apply({kind:'answer-kind',answerKind:p.answerKind});apply({kind:'witness',witness:p.witness});}
 if(d!==next){turn.draft=next;turn.passed=false;clear();if(active&&tool!=='witness')stopper('已修改发声草稿，旧试听停止。');}reflect();
});
for(const k of ['guide','transfer'])q(k).addEventListener('click',()=>{if(id!==k&&!q(k).disabled){stopper('换了独立谱例，不自动播放。');id=k;setup();}});
q('reset').addEventListener('click',()=>{stopper('本题草稿已清空。');states.set(id,{draft:newDraft(id),passed:false});setup();});
q('part').addEventListener('change',e=>{part=e.currentTarget.value;if(active)stopper('换试听声部，不自动播放。');});
q('muted').addEventListener('change',()=>{if(active)stopper('静音设置改变，已停止。');});
q('stop').addEventListener('click',()=>stopper('已停止。',true));
q('play').addEventListener('click',async e=>{
 const button=e.currentTarget;stopper();if(q('muted').checked){set('audio','当前静音。可走谱面路径；本题不验证听辨。');return;}
 const plan=auditionPlan(id,turn.draft,{part});if(!plan.events.length){set('audio','当前轨道没有可发声的草稿。');return;}
 const token=epoch,label=voices[part];active=true;owner=button;q('stop').disabled=false;set('audio','正在启动：'+label+'。');
 try{if(await audio.play(plan,({completed})=>{if(token===epoch)stopper(completed?label+'播放结束。':'音频中断，已停止。',true);})&&token===epoch)set('audio','正在试听：'+label+'。');}
 catch{if(token===epoch)stopper('不能启动试听，谱面仍可用。',true);}
});
q('check').addEventListener('click',()=>{
 const g=grade(id,turn.draft),rows=Object.entries(g.checks).map(([k,v])=>n('li',(labels[k]??k)+'：'+(v?'符合':'需核对')));
 if(g.answer.entryBassMidi!=null&&g.answer.entryTopMidi!=null)rows.push(n('li','答题进入处：A '+nm(g.answer.entryBassMidi)+' ／ B '+nm(g.answer.entryTopMidi)+' · '+g.answer.onsetInterval+' 半音。'));
 const why={'missing-or-overlapping-note':'缺音或发声重叠','local-dissonance':'本题此处音程不能成立','parallel-perfect':'平行完全音程','similar-into-perfect':'同向进入本题限制的完全音程'};
 for(const a of [g.second,g.third])for(const issue of a.issues.slice(0,3)){const w=a.rows.find(r=>r.tick===issue.tick);rows.push(n('li',time(issue.tick)+' · '+why[issue.code]+(w?.bassMidi!=null&&w?.upperMidi!=null?'；实音 '+nm(w.bassMidi)+'／'+nm(w.upperMidi):'')));}
 q('result').dataset.pass=String(g.pass);q('errors').replaceChildren(...rows);turn.passed=g.pass;
 set('result',g.pass?'答题、固定尾音、自写对题与移入证据符合本题，不认证真实写作或演奏。':'答题进入、原主题尾音和移入对题要分别核对。');reflect();
});
stage=mountFugueAnswer(q('canvas'),{onPreview:v=>set('preview',v?.text??''),onPick:v=>{
 const k=v.kind==='pitch'?'midi':v.kind==='answer-kind'?'answerKind':v.kind;if(k in pick)pickField(k,v[k]);
}});
function present(){const fallback=forced.matches||!stage?.available;q('canvas').hidden=fallback;q('fallback').hidden=!fallback;if(fallback)stage?.suspend?.();else if(!away)stage?.resume?.();}
function leave(){if(frame)cancelAnimationFrame(frame);frame=0;if(away)return;away=true;stage?.suspend?.();stopper('离开场景，已停止。');}
function shown(){away=false;present();if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(!away&&!document.hidden)reflect();});}
addEventListener('pagehide',leave);addEventListener('pageshow',shown);document.addEventListener('visibilitychange',()=>document.hidden?leave():shown());
forced.addEventListener?.('change',()=>{present();if(!away)reflect();});
addEventListener('keydown',e=>{if(e.key==='Escape'&&active){e.preventDefault();stopper('已停止。',true);}});
try{if(JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true)q('muted').checked=true;}catch{}
present();setup();
