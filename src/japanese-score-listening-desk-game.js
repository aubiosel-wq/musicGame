import {getStudy,emptyDraft,update,auditionPlan,recordAudition,grade} from './japanese-score-listening-desk-model.js';
import {createJapaneseScoreDeskAudio} from './japanese-score-listening-desk-audio.js';
import {DESK_BANK as BANK,projectJapaneseScoreDesk,hitJapaneseScoreDesk,drawJapaneseScoreDesk} from './japanese-score-listening-desk-scene.js';

const $=id=>document.getElementById('jsl-'+id),canvas=$('canvas'),audio=createJapaneseScoreDeskAudio(),
 forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const boards={a:'六段读谱桌 A',b:'越殿乐对读桌 B'};
const fields={a:['rScore','rAudio'],b:['eScore','eAudio','line','bed','witness']};
const labels={rScore:'筝曲谱本',rAudio:'筝曲录音',eScore:'雅乐谱本',eAudio:'雅乐演奏',line:'线声席',bed:'背景声席',witness:'听辨窗口'};
const scopes=['a-full','b-full','b-without-bed'],scopeNames={'a-full':'A 台同源拨弦','b-full':'B 台完整层次','b-without-bed':'B 台移去背景声层'};
const sk=['rScore','rAudio','eScore','eAudio'],pk=['line','bed'],ck=['date','performance','scope'];
const state=k=>({draft:emptyDraft(k),proofs:Object.fromEntries(scopes.map(scope=>[scope,null]))});
const sessions={guide:state('guide'),transfer:state('transfer')};
const set=(n,t)=>{if(n.textContent!==t)n.textContent=t;};
const current=()=>sessions[id];
const read=k=>sk.includes(k)?current().draft.sources[k]:pk.includes(k)?current().draft.seats[k]:current().draft.witness;
const boardScope=k=>k==='a'?'a-full':'b-full';
let id='guide',study=getStudy(id),board='a',field=fields.a[0],value=null,fieldBank=0,valueBank=0,
 unlocked=false,running=null,sequence=0,stage=null,projection=null,frame=0,pending=null,closed=false,muted=false;
function line(parent,tag,text=''){const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;}
function options(k){
 if(sk.includes(k))return study.sources;
 if(pk.includes(k))return study.seats;
 return study.windows;
}
function entityLabel(x){return x?.label??x?.title??x?.id??'';}
function fullLabel(k,v){
 if(v===null||v===undefined)return '尚未放牌';
 const option=options(k).find(x=>x.id===v);
 if(k==='witness'&&Number.isFinite(option?.startMs))return entityLabel(option)||option.startMs+'–'+option.endMs+' ms';
 return entityLabel(option)||String(v);
}
function shortLabel(k,v){
 if(v===null)return '待选';
 if(k==='witness')return String(v).toUpperCase();
 if(pk.includes(k))return v==='left'?'左席':v==='right'?'右席':String(v);
 const option=options(k).find(x=>x.id===v),i=study.sources.indexOf(option);
 return i>=0?String(i+1).padStart(2,'0'):String(v).slice(0,4);
}
function selector(el,options,selected,blank){
 const list=options.map(([k,s])=>new Option(s,String(k)));
 if(blank!==undefined)list.unshift(new Option(blank,''));
 const key=list.map(o=>o.value+'='+o.text).join('|');
 if(el.dataset.options!==key){el.replaceChildren(...list);el.dataset.options=key;}
 el.value=selected??'';
}
function banks(array){
 return Array.from({length:Math.ceil(array.length/BANK)},(_,i)=>[i,'第 '+(i+1)+' 组 · '+(1+i*BANK)+'–'+Math.min(array.length,(i+1)*BANK)]);
}
function inputs(){
 selector($('board'),Object.entries(boards),board);
 selector($('field'),fields[board].map(x=>[x,labels[x]]),field);
 selector($('value'),options(field).map((x,i)=>[x.id,sk.includes(field)?String(i+1).padStart(2,'0')+' · '+entityLabel(x):fullLabel(field,x.id)]),value,'预选一张牌');
 selector($('field-bank'),banks(fields[board]),String(fieldBank));selector($('value-bank'),banks(options(field)),String(valueBank));
 $('commit').disabled=value===null;$('clear').disabled=read(field)===null;
 $('active-bay').dataset.board=board;set($('active-bay'),'当前展台：'+boards[board]);
 set($('selection'),boards[board]+' · '+labels[field]+' · '+(value===null?'尚未预选':fullLabel(field,value))+'。只有放牌才改变草稿。');
}
function preview(k,v){
 value=options(k).some(x=>x.id===v)?v:null;
 valueBank=value===null?0:Math.floor(options(k).findIndex(x=>x.id===value)/BANK);
}
function sources(){
 const root=$('sources'),fragment=document.createDocumentFragment();
 const brief=line(fragment,'p',study.label+'。'+study.brief);
 brief.dataset.study=id;
 line(fragment,'p',study.seatingBrief);
 const goals=line(fragment,'p','本次须区分：'+Object.values(study.sourceBrief).join('、')+'。');goals.dataset.caseTargets=id;
 study.sources.forEach((s,i)=>{
  const d=line(fragment,'details');d.dataset.source=s.id;
  line(d,'summary',String(i+1).padStart(2,'0')+' · '+entityLabel(s));
  line(d,'p',s.detail);
  if(s.kind)line(d,'p','对象：'+(s.kind==='notation'?'谱本／记谱示例':'档案演出条目或原站演示'));
  if(typeof s.href==='string'&&/^https:\/\//.test(s.href)){
   const l=line(d,'a','在原出处查看 · 新窗口 ↗');l.href=s.href;l.target='_blank';l.rel='noopener noreferrer';l.referrerPolicy='no-referrer';
   l.addEventListener('click',()=>{if(running)stop('打开原出处，本台的原创模型已停止；外部链接不生成试听凭据。');});
  }
 });
 if(study.external?.length){
  const ext=line(fragment,'details');line(ext,'summary','另阅原机构的补充示例');
  for(const s of study.external){
   const row=line(ext,'p');line(row,'span',s.detail+' ');
   const l=line(row,'a',s.label+' ↗');l.href=s.href;l.target='_blank';l.rel='noopener noreferrer';l.referrerPolicy='no-referrer';
   l.addEventListener('click',()=>{if(running)stop('打开补充来源，本台原创试听已停。');});
  }
 }
 root.replaceChildren(fragment);
}
function nativeDraft(){
 const frag=document.createDocumentFragment();
 for(const k of Object.keys(boards)){
  const sec=line(frag,'section');sec.dataset.board=k;
  line(sec,'h3',boards[k]+' · 已放证据与分工（待核对）');
  for(const f of fields[k]){
   const v=read(f),row=line(sec,'p',labels[f]+'：'+fullLabel(f,v));row.dataset.field=f;row.dataset.value=v??'';
  }
 }
 $('drafts').replaceChildren(frag);
}
function claims(){
 const written=current().draft.claims,picks=[];
 for(const k of ck){
  selector($(k),study.claims[k].map(x=>[x.id,x.label]),written[k],'先选证据范围');
  const value=study.claims[k].find(x=>x.id===written[k]);if(value)picks.push(value.label);
 }
 set($('written-claim'),picks.length?'已写说明（待核对）：'+picks.join('；'):'尚未写入证据说明。');
 $('write-claim').disabled=!ck.every(x=>$(x).value);
}
function readProofs(){
 const g=grade(id,current().draft,current().proofs);
 const p=$('play-proof'),ok={};
 for(const s of scopes){ok[s]=!!g?.auditions?.[s];p.setAttribute('data-'+s,String(ok[s]));}
 set(p,'原创试听凭据 · '+scopes.map(s=>scopeNames[s]+(ok[s]?' 已播完':' 待完成')).join(' ｜ ')+'。外部链接没有播放凭据。');
}
function program(){
 const o=document.createDocumentFragment();
 for(const k of scopes){
  const plan=auditionPlan(id,current().draft,k),e=plan?.events??[];
  const s=line(o,'section');s.dataset.scope=k;s.dataset.pluck=String(e.filter(x=>x.stem==='pluck').length);
  s.dataset.line=String(e.filter(x=>x.stem==='line').length);s.dataset.bed=String(e.filter(x=>x.stem==='bed').length);
  s.dataset.linePan=e.find(x=>x.stem==='line')?.pan??'';s.dataset.bedPan=e.find(x=>x.stem==='bed')?.pan??'';
  line(s,'h3',scopeNames[k]);
  line(s,'p','当前原创模型：拨弦 '+s.dataset.pluck+' 击 · 线声 '+s.dataset.line+' 个事件 · 背景声 '+s.dataset.bed+' 个事件。');
 }
 $('program').replaceChildren(o);readProofs();
}
function transport(){
 for(const [id0,scope] of [['play-a','a-full'],['play-b','b-full'],['play-b-without-bed','b-without-bed']])
  $(id0).disabled=muted||!auditionPlan(id,current().draft,scope)?.events?.length;
 $('stop').disabled=!running;$('audio').dataset.active=String(!!running?.clock);$('audio').dataset.mode=running?.scope??'';
}
function draw(){
 if(!stage||closed||canvas.hidden)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const density=Math.max(1,Math.min(2,devicePixelRatio||1)),pw=Math.floor(w*density),ph=Math.floor(h*density);
 if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
 stage.setTransform(pw/w,0,0,ph/h,0,0);
 const o={fields:fields[board],values:options(field),fieldBank,valueBank};projection=projectJapaneseScoreDesk(w,h,o);
 const actual=running,tm=actual?.clock?.now();
 drawJapaneseScoreDesk(stage,projection,{board,field,value,plan:actual?.plan??auditionPlan(id,current().draft,boardScope(board)),
  playBoard:actual?.scope.startsWith('a-')?'a':actual?'b':null,
  playMs:!reduced.matches&&Number.isFinite(tm)&&tm>=0?tm:null,
  selectedWindow:study.windows.find(x=>x.id===current().draft.witness),seats:current().draft.seats,seatPoints:study.seats,
  fieldLabel:k=>labels[k],valueLabel:v=>shortLabel(field,v),summary:read(field)?'已放 '+(sk.includes(field)?'来源 '+shortLabel(field,read(field)):fullLabel(field,read(field))):'本槽还没有证据牌',
  written:Object.fromEntries(fields[board].map(k=>[k,read(k)])),
  boardReady:{a:fields.a.every(k=>read(k)),b:fields.b.every(k=>read(k))},
  stamps:{a:[read('rScore')?shortLabel('rScore',read('rScore')):null,read('rAudio')?shortLabel('rAudio',read('rAudio')):null],b:[read('eScore')?shortLabel('eScore',read('eScore')):null,read('eAudio')?shortLabel('eAudio',read('eAudio')):null]}});
}
function clearFrame(){if(frame)cancelAnimationFrame(frame);frame=0;}
function animate(){
 frame=0;if(!running?.clock||closed||document.hidden||reduced.matches||!stage)return;
 draw();frame=requestAnimationFrame(animate);
}
function mode(){
 clearFrame();pending=null;
 if(forced.matches)stage=null;else if(!stage){try{stage=canvas.getContext('2d');}catch{stage=null;}}
 canvas.hidden=!stage;$('fallback').hidden=!!stage;$('stage-keys').hidden=!stage;
 if(stage){draw();if(running?.clock&&!reduced.matches&&!closed&&!document.hidden)frame=requestAnimationFrame(animate);}
}
function stop(copy){
 sequence++;audio.stop();running=null;clearFrame();
 if(copy)set($('audio'),copy);
 transport();draw();
}
async function play(scope){
 if(muted||closed||document.hidden)return;
 const state=current(),plan=auditionPlan(id,state.draft,scope);
 if(!plan?.events?.length)return;
 stop();const r={plan,state,scope,token:sequence,clock:null};running=r;
 set($('audio'),'准备 '+scopeNames[scope]+'…');transport();draw();
 try{
  const clock=await audio.play(plan,({completed})=>{
   if(r!==running||r.token!==sequence)return;
   running=null;clearFrame();
   const done=completed===true&&r.clock&&state===current()&&!closed&&!document.hidden&&!muted;
   const proof=done?recordAudition(plan,true):null;
   if(proof)state.proofs[scope]=proof;
   set($('audio'),done?'已完整播放 '+scopeNames[scope]+'；此试听只有本台原创模型。':'本次已停，没有新的完整原创试听凭据。');
   readProofs();transport();draw();
  });
  if(r!==running||r.token!==sequence)return;
  if(!clock){stop('无法启动这次原创试听。');return;}
  r.clock=clock;set($('audio'),'正在听 '+scopeNames[scope]+'；不是馆藏或教案录音。');transport();draw();
  if(stage&&!reduced.matches)frame=requestAnimationFrame(animate);
 }catch{if(r===running&&r.token===sequence)stop('本次原创模型无法播放，没有新的完整凭据。');}
}
function clearResult(){
 const r=$('result');r.dataset.pass='';set(r,'');$('feedback').replaceChildren();
}
function chooseBoard(k){
 if(!Object.hasOwn(boards,k)||k===board)return;
 if(running&&!running.scope.startsWith(k+'-'))stop('已换展台，上一台的原创试听已暂停。');
 board=k;field=fields[k][0];fieldBank=0;preview(field,read(field));inputs();draw();
}
function chooseField(k){
 if(!fields[board].includes(k))return;
 field=k;fieldBank=Math.floor(fields[board].indexOf(k)/BANK);preview(k,read(k));inputs();draw();
}
function chooseValue(v){preview(field,v);inputs();draw();}
function write(v){
 if(v===read(field))return;
 const s=current(),kind=sk.includes(field)?'source':pk.includes(field)?'seat':'witness',
  updated=update(id,s.draft,{kind,slot:field,value:v});
 if(!updated)return;
 if(kind==='seat'&&running?.scope.startsWith('b-'))stop('B 台座位改了，已停止旧分工试听。');
 if(kind==='seat'){s.proofs['b-full']=null;s.proofs['b-without-bed']=null;}
 s.draft=updated;
 clearResult();preview(field,read(field));inputs();nativeDraft();program();transport();draw();
}
function writeClaims(){
 for(const k of ck)current().draft=update(id,current().draft,{kind:'claim',slot:k,value:$(k).value||null});
 clearResult();claims();readProofs();
}
function check(){
 const s=current(),g=grade(id,s.draft,s.proofs),r=$('result'),out=$('feedback');out.replaceChildren();
 if(!g)return;
 r.dataset.pass=String(g.pass);r.dataset.source=String(g.sourcePass);r.dataset.seating=String(g.seatingPass);r.dataset.witness=String(g.witnessPass);
 r.dataset.heard=String(g.heard);
 if(g.pass){
  set(r,id==='guide'?'这几件史料和原创建模的分工已分别对上；现在可换例。':'新一组来源、展台和听辨均已对上。不代表史料所指的真实演奏已经被本页核验。');
  if(id==='guide'){unlocked=true;$('transfer').disabled=false;}return;
 }
 set(r,g.complete?'这次比较还有来源、分工或说明没对上。':'请把两台的来源、座位、听辨窗口和限定说明写齐。');
 for(const [k,hint] of Object.entries({sourcePass:'回看两个谱本与两份演奏见证究竟对应哪一件来源',
 seatingPass:'检查本题指定的线声席与背景声席',
 witnessPass:id==='guide'?'找出 A 已止音、而完整 B 的线声与持续音簇贯穿的窗口':'先确认 A 与 B 的同一次拨弦贯穿窗口，再核对完整 B 的线声及持续音簇',
 datePass:'出版或文献年代既不是作品初创年代，也不是本页的创作来源',
 performancePass:'辨明单声部、局部演示和全体合奏的边界',
 scopePass:'这次原创结构不代表所有流派的传统坐法或声响',
 heard:'完整听完 A、当前完整 B、当前去背景声 B'}))if(g[k]===false)line(out,'li',hint+'。');
}
function useCase(k,force=false){
 if((k===id&&!force)||(k==='transfer'&&!unlocked))return;
 if(k!==id)stop('已换例；旧的合成提示已停止。');
 id=k;study=getStudy(k);board='a';field=fields.a[0];fieldBank=0;preview(field,read(field));
 $('guide').setAttribute('aria-pressed',String(k==='guide'));
 $('transfer').setAttribute('aria-pressed',String(k==='transfer'));$('transfer').disabled=!unlocked;
 clearResult();inputs();sources();nativeDraft();claims();program();transport();draw();
}
$('guide').onclick=()=>useCase('guide');$('transfer').onclick=()=>useCase('transfer');
$('board').onchange=()=>chooseBoard($('board').value);
$('field').onchange=()=>chooseField($('field').value);
$('value').onchange=()=>chooseValue($('value').value||null);
$('field-bank').onchange=()=>{fieldBank=Number($('field-bank').value);draw();};
$('value-bank').onchange=()=>{valueBank=Number($('value-bank').value);draw();};
$('commit').onclick=()=>{if(value!==null)write(value);};$('clear').onclick=()=>write(null);
for(const [k,v] of [['play-a','a-full'],['play-b','b-full'],['play-b-without-bed','b-without-bed']])$(k).onclick=()=>play(v);
$('check').onclick=check;
$('stop').onclick=()=>stop('已停止，本次不记作完整原创试听。');
$('mute').onchange=()=>{muted=$('mute').checked;if(muted)stop('已静音并停止当前原创模型。');else{set($('audio'),'静音已关，仍需主动播放。');transport();}};
$('reset').onclick=()=>{stop('已清空本次可写项目与原创试听记录。');sessions[id]=state(id);useCase(id,true);};
for(const k of ck)$(k).onchange=()=>{$('write-claim').disabled=!ck.every(x=>$(x).value);};
$('write-claim').onclick=writeClaims;
$('return-controls').addEventListener('click',e=>{e.preventDefault();$('value').focus();});
function hit(e){
 if(!projection)return null;const r=canvas.getBoundingClientRect();
 return hitJapaneseScoreDesk(projection,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 const t=e.isTrusted&&e.isPrimary&&e.button===0&&hit(e);pending=t?{t,id:e.pointerId,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 const a=pending;pending=null;if(!a||!e.isTrusted||e.pointerId!==a.id||Math.hypot(e.clientX-a.x,e.clientY-a.y)>12)return;
 const b=hit(e);if(!b||b.kind!==a.t.kind||b.value!==a.t.value)return;
 if(b.kind==='board')chooseBoard(b.value);else if(b.kind==='field')chooseField(b.value);else chooseValue(b.value);
});
for(const e of ['pointerleave','pointercancel','blur'])canvas.addEventListener(e,()=>{pending=null;});
canvas.addEventListener('keydown',e=>{
 if(!e.isTrusted||e.ctrlKey||e.metaKey||e.altKey)return;
 const d=e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1,pick=(a,i)=>a[Math.max(0,Math.min(a.length-1,i+d))];let f=null;
 if(e.key==='1'||e.key==='2')f=()=>chooseBoard(e.key==='1'?'a':'b');
 else if(e.key==='ArrowUp'||e.key==='ArrowDown')f=()=>chooseField(pick(fields[board],fields[board].indexOf(field)));
 else if(e.key==='ArrowLeft'||e.key==='ArrowRight')f=()=>chooseValue(pick(options(field),options(field).findIndex(k=>k.id===value)).id);
 else if(e.key==='Enter')f=()=>($('commit').disabled?$('value'):$('commit')).focus();
 if(f){e.preventDefault();f();}
});
forced.addEventListener('change',mode);reduced.addEventListener('change',mode);
if(globalThis.ResizeObserver)new ResizeObserver(()=>draw()).observe(canvas);
window.addEventListener('resize',draw,{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)stop('页面隐藏时停止了原创试听。');else if(!document.hidden)draw();});
window.addEventListener('pagehide',()=>{closed=true;pending=null;if(running)stop('离开时已停止原创模型。');});
window.addEventListener('pageshow',()=>{closed=false;mode();});
useCase(id,true);mode();
