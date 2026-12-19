import {getStudy,emptyDraft,update,auditionPlan,recordAudition,grade} from './koto-lineage-gallery-model.js';
import {createKotoLineageGalleryAudio} from './koto-lineage-gallery-audio.js';
import {GALLERY_FIELDS,GALLERY_LABELS,projectKotoLineageGallery,hitKotoLineageGallery,drawKotoLineageGallery} from './koto-lineage-gallery-scene.js';

const $=id=>document.getElementById('klg-'+id);
const canvas=$('canvas'),audio=createKotoLineageGalleryAudio(),forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const ids=['a','b'],claimKeys=['workDate','origin','session','scope'],claimNames={workDate:'作品年代',origin:'作者与传承范围',session:'本件录音日期',scope:'这套展签能说到哪里'},
 voices={koto:'拨弦色标',shakuhachi:'吹管色标',violin:'弦振色标',score:'刊本段落提示'};
const context={guide:[
 ['宫城会 · 宫城道雄与《春の海》','https://miyagikai.gr.jp/about/'],
 ['日本国立国会图书馆展览 · 作品背景','https://www.ndl.go.jp/kaleido/entry/24/1.html'],
 ],transfer:[
 ['日本艺术文化振兴会文化资料库 · 箏曲与段物','https://www2.ntj.jac.go.jp/dglib/contents/learn/edc29/kiku/genre/sankyoku/soukyoku/index.html'],
 ['日本国立国会图书馆展览 · 传承及起源边界','https://www.ndl.go.jp/kaleido/entry/24/1.html'],
 ]};
const blank=k=>({draft:emptyDraft(k),receipts:{a:null,b:null}}),states={guide:blank('guide'),transfer:blank('transfer')};
let id='guide',study=getStudy(id),board='a',item=null,field=GALLERY_FIELDS[0],choice=null,seatBank=0,focusPanel='item',
 sent=0,run=null,leaving=false,muted=false,openTransfer=false,stage=null,project=null,frame=0,held=null;
const active=()=>states[id],row=()=>active().draft.boards.find(x=>x.id===board);
const set=(el,s)=>{if(el.textContent!==s)el.textContent=s;};
const title=k=>'展台 '+k.toUpperCase();
function optionLabel(k,x){return study.choices[k]?.find(v=>v.id===x)?.label??'尚未写入';}
function partLabel(k,x){
 if(x==='none'&&k==='instrument')return '此展件未列另一声部乐器';
 if(k==='editorCredit'&&x==='wakahara')return '若原孤山〔訳／译谱〕';
 if(k==='editorCredit'&&x==='chemet')return 'Renée Chemet〔改编〕';
 if(x==='none')return '此展件未列此角色';
 return optionLabel(k,x);
}
function create(root,tag,copy=''){const a=document.createElement(tag);a.textContent=copy;root.append(a);return a;}
function link(root,href,copy){
 if(typeof href!=='string'||!/^https:\/\//.test(href))return;
 const a=create(root,'a',copy);a.href=href;a.target='_blank';a.rel='noopener noreferrer';
}
function select(el,o,v,placeholder){
 const options=o.map(([k,s])=>new Option(s,String(k)));
 if(placeholder!==undefined)options.unshift(new Option(placeholder,''));
 const key=options.map(x=>x.value+'='+x.text).join('|');
 if(el.dataset.list!==key){el.replaceChildren(...options);el.dataset.list=key;}
 el.value=v===null?'':String(v);
}
function controls(){
 select($('board'),ids.map(k=>[k,title(k)]),board);
 select($('item'),study.items.map(i=>[i.id,i.archiveId+' · '+i.title]),item,'先选馆藏展件');
 select($('role'),GALLERY_FIELDS.map(k=>[k,GALLERY_LABELS[k]]),field);
 select($('actor'),study.choices[field].map(o=>[o.id,partLabel(field,o.id)]),choice,'先选牌面内容');
 $('seat-bank').value=String(seatBank);
 $('write-item').disabled=item===null;
 $('commit').disabled=choice===null;
 const exact=study.items.find(x=>x.id===item);
 set($('selection'),title(board)+' · '+(exact?'预选 '+exact.archiveId:'待选展件')+' · '+GALLERY_LABELS[field]+'：'+(choice===null?'待选':partLabel(field,choice))+'。预选不等于写入。');
}
function sourceCards(){
 const frag=document.createDocumentFragment();
 for(const s of study.items){
  const d=create(frag,'details'),cap=s.archiveId+' · '+s.title;
  d.dataset.item=s.id;d.dataset.archiveId=s.archiveId;
  create(d,'summary',cap);
  const tails=[s.carrier,s.bibId?'书目 '+s.bibId:null,s.pid?'PID '+s.pid:null].filter(Boolean);
  create(d,'p',tails.length?'馆藏定位：'+tails.join(' · '):'查阅馆藏详情。');
  if(s.detail)create(d,'p',s.detail);
  create(d,'p','载体：'+partLabel('zone',s.zone)+'；出版记录：'+partLabel('publication',s.publication)+'；本件范围：'+partLabel('coverage',s.coverage)+'。');
  const attribution=['workCredit','kotoCredit','partnerCredit','editorCredit','instrument'].filter(k=>s[k]!==undefined&&s[k]!==null);
  create(d,'p',attribution.map(k=>GALLERY_LABELS[k]+'：'+partLabel(k,s[k])).join(' ｜ '));
  if(s.digitizedAt)create(d,'p','数字化或复制记录：'+s.digitizedAt+'；不写作原版出版年。');
  if(s.zone==='record'&&s.sessionDate===null)create(d,'p','该目录没有确认录音场次日，出版记录不等于录音场次。');
  link(d,s.href,'打开国立国会图书馆出处 ↗');
 }
 const refs=create(frag,'details');create(refs,'summary','查阅作品背景与传承边界');
 create(refs,'p',id==='guide'?'宫城会资料载《春の海》于 1929 年创作；国立国会图书馆专题说明次年御题的背景。':'国立国会图书馆专题保留传统归属，也谈到前身，不能从一张唱片或印刷项确证作品起源。');
 for(const [copy,url] of context[id]){
  const p=create(refs,'p');link(p,url,copy+' ↗');
 }
 $('sources').replaceChildren(frag);
 set($('brief'),study.work+' · '+study.title+'。'+(id==='guide'
  ?'将两件实际唱片单面分别布展，而不是把同一作品的全长写在一张卡上。保持原筝席，再比较此次档案里的管乐和改编小提琴角色。'
  :'把出版信息写明的刊本与年代仅列为世纪的唱片分别布展。留出传承来源尚未知的空间，同时保留目录记载并区分译谱者和演奏者。'));
}
function currentFacets(){
 const frag=document.createDocumentFragment(),out=document.createDocumentFragment();
 for(const b of active().draft.boards){
  const s=create(frag,'section');s.dataset.board=b.id;s.dataset.item=b.item??'';
  const doc=study.items.find(x=>x.id===b.item);
  create(s,'h3','我的'+title(b.id)+' · 待核对');
  create(s,'p','已挂档号：'+(doc?doc.archiveId+' · '+doc.title:'未写'));
  for(const key of GALLERY_FIELDS){
   s.dataset[key]=b[key]??'';
   const p=create(s,'p',GALLERY_LABELS[key]+'：'+(b[key]===null?'未写':partLabel(key,b[key])));
   p.dataset.field=key;p.dataset.value=b[key]??'';
  }
  const plan=auditionPlan(id,active().draft,b.id),t=create(out,'section');
  t.dataset.board=b.id;t.dataset.eventCount=String(plan?.events.length??0);
  t.dataset.voices=[...new Set((plan?.events??[]).map(e=>e.voice))].join(' ');
  t.dataset.sections=(plan?.events??[]).filter(e=>e.section!==null).map(e=>e.section).join(' ');
  create(t,'h3',title(b.id)+' · 当前教学模型');
  create(t,'p',plan?.events.length?(id==='guide'?
   '自编两条短声线 · ':'六格结构示意（原创），非作品旋律、实际节拍或录音 · ')
   +([...(new Set(plan.events.map(e=>voices[e.voice])))].join(' 与 ')):'还没有可发声的模型席位。');
 }
 $('drafts').replaceChildren(frag);$('program').replaceChildren(out);
}
function claimsForm(){
 const shelf=$('claims'),c=active().draft.claim;
 if(!shelf.children.length)for(const k of claimKeys){
  const l=create(shelf,'label',claimNames[k]),p=create(l,'select');p.id='klg-'+k;
 }
 for(const k of claimKeys)select($(k),study.claims[k].map(o=>[o.id,o.label]),c[k],'选择有证据的展签');
 const details=claimKeys.map(k=>study.claims[k].find(o=>o.id===c[k])?.label).filter(Boolean);
 set($('written-claim'),details.length?'待核对展签：'+details.join('；'):'还没写任何展签结论。');
}
function flagProof(){
 const r=active().receipts,t=$('play-proof');
 t.dataset.aComplete=String(!!r.a);t.dataset.bComplete=String(!!r.b);
 set(t,'教学模型的实际完整播放｜ A：'+(r.a?'已播完':'待播')+'；B：'+(r.b?'已播完':'待播')+'。这不是历史录音凭据。');
}
function transport(){
 for(const k of ids)$('play-'+k).disabled=muted||!(auditionPlan(id,active().draft,k)?.events.length);
 $('stop').disabled=!run;$('audio').dataset.active=String(!!run?.clock);$('audio').dataset.mode=run?.board??'';
}
function redraw(){
 if(!stage||leaving||canvas.hidden)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const d=Math.max(1,Math.min(2,devicePixelRatio||1)),pw=Math.floor(w*d),ph=Math.floor(h*d);
 if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
 stage.setTransform(pw/w,0,0,ph/h,0,0);
 const v={study,seatBank,board,item,field,draft:active().draft},mt=run?.clock?.now();
 project=projectKotoLineageGallery(w,h,v);
 drawKotoLineageGallery(stage,project,{...v,plan:run?.plan??auditionPlan(id,active().draft,board),
  playBoard:run?.board??null,playMs:!reduced.matches&&Number.isFinite(mt)&&mt>=0?mt:null});
}
function animate(){
 frame=0;if(!run?.clock||leaving||document.hidden||reduced.matches||!stage)return;
 redraw();frame=requestAnimationFrame(animate);
}
function clearFrame(){if(frame)cancelAnimationFrame(frame);frame=0;}
function resolveMode(){
 clearFrame();held=null;
 if(forced.matches)stage=null;else if(!stage){try{stage=canvas.getContext('2d');}catch{stage=null;}}
 canvas.hidden=!stage;$('fallback').hidden=!!stage;$('stage-keys').hidden=!stage;
 if(stage){redraw();if(run?.clock&&!reduced.matches&&!leaving&&!document.hidden)frame=requestAnimationFrame(animate);}
}
function stop(copy){
 sent++;audio.stop();run=null;clearFrame();if(copy)set($('audio'),copy);
 transport();redraw();
}
async function play(k){
 if(leaving||document.hidden||muted)return;
 const state=active(),plan=auditionPlan(id,state.draft,k);
 if(!plan?.events.length)return;
 stop();const r={token:sent,plan,board:k,state,clock:null};run=r;
 set($('audio'),'准备 '+title(k)+' 的原创合成提示。');transport();redraw();
 try{
  const clock=await audio.play(plan,({completed})=>{
   if(r!==run||r.token!==sent)return;
   run=null;clearFrame();
   const natural=r.clock&&state===active()&&!leaving&&!muted&&!document.hidden&&completed===true;
   const proof=natural?recordAudition(plan,true):null;
   if(proof)state.receipts[k]=proof;
   set($('audio'),natural?'已完整播放 '+title(k)+(proof?' 的当前写入模型。':' 的合成试听；此展台尚未写完整，不计本案凭据。'):'本次试听中断，没有新凭据。');
   flagProof();transport();redraw();
  });
  if(r!==run||r.token!==sent)return;
  if(!clock){stop('音频设备未就绪，没有新凭据。');return;}
  r.clock=clock;set($('audio'),'正在听 '+title(k)+' 的原创合成提示（无馆藏声音）。');transport();redraw();
  if(stage&&!reduced.matches)frame=requestAnimationFrame(animate);
 }catch{if(r===run&&r.token===sent)stop('这次无法试听原创模型，没有新凭据。');}
}
function clearFeedback(){
 const r=$('result');r.dataset.pass='';set(r,'');$('feedback').replaceChildren();
}
function chooseBoard(k){
 if(!ids.includes(k)||k===board)return;
 board=k;item=row().item;choice=row()[field];controls();redraw();
}
function chooseItem(v){
 focusPanel='item';item=study.items.some(i=>i.id===v)?v:null;controls();redraw();
}
function chooseField(v){
 if(!GALLERY_FIELDS.includes(v))return;
 focusPanel='field';field=v;seatBank=Math.floor(GALLERY_FIELDS.indexOf(v)/4);choice=row()[field];controls();redraw();
}
function chooseValue(v){
 focusPanel='field';choice=study.choices[field].some(i=>i.id===v)?v:null;controls();redraw();
}
function write(k,value){
 if(value===null||row()[k]===value)return;
 const s=active(),draft=update(id,s.draft,{board,kind:k,value}),now=draft?.boards.find(x=>x.id===board);
 if(!now||now[k]===row()[k])return;
 if(run?.board===board)stop('该展台写入已改，停止旧的合成试听。');
 s.draft=draft;s.receipts[board]=null;
 clearFeedback();controls();currentFacets();flagProof();transport();redraw();
}
function writeClaim(){
 for(const k of claimKeys)active().draft=update(id,active().draft,{kind:k,value:$(k).value||null});
 clearFeedback();claimsForm();flagProof();
}
function check(){
 const g=grade(id,active().draft,active().receipts),res=$('result'),list=$('feedback');
 if(!g)return;
 res.dataset.pass=String(g.pass);list.replaceChildren();
 if(g.pass){
  set(res,id==='guide'?'两张唱片档号、角色及单面范围均已核对。只限本案馆藏，不外推其他流派的编制、谱式或演法。现在可独立布展。':
   '刊本与唱片证据已分开核对。保留目录署名，不把起源写成确证，也不外推其他流派的编制、谱式或演法。');
  if(id==='guide'){openTransfer=true;$('transfer').disabled=false;}
  return;
 }
 set(res,g.complete?'目前还有展品、角色或者展签没有对上。':'先补完两座展台和四项展签，然后听完各自教学模型。');
 if(!g.pairPass)create(list,'li','分别选两个不同的实际馆藏档号，不能复制同一件展品。');
 for(const b of g.boards){
  const missing=Object.entries({itemPass:'档号对应用途',rolesPass:'署名与改编／译谱',zonePass:'媒介',publicationPass:'给定出版记录',coveragePass:'本件范围',heard:'完整的当前合成试听'})
   .filter(([k])=>b[k]===false).map(([,v])=>v);
  if(missing.length)create(list,'li',title(b.id)+'：重新核对 '+missing.join('、')+'。');
 }
 if(!g.claimPass)create(list,'li','展签要区分作品日期、来源可确证范围及未确认的录音日期。');
}
function switchStudy(k,force=false){
 if((k===id&&!force)||(k==='transfer'&&!openTransfer))return;
 if(k!==id)stop('已换展册，上一模型已停。');
 id=k;study=getStudy(id);board='a';field=GALLERY_FIELDS[0];seatBank=0;focusPanel='item';item=row().item;choice=row()[field];
 for(const k of ['guide','transfer'])$(k).setAttribute('aria-pressed',String(k===id));
 $('transfer').disabled=!openTransfer;clearFeedback();controls();sourceCards();currentFacets();claimsForm();flagProof();transport();redraw();
}
$('guide').onclick=()=>switchStudy('guide');$('transfer').onclick=()=>switchStudy('transfer');
$('board').onchange=()=>chooseBoard($('board').value);$('item').onchange=()=>chooseItem($('item').value);
$('role').onchange=()=>chooseField($('role').value);$('actor').onchange=()=>chooseValue($('actor').value);
$('seat-bank').onchange=()=>{seatBank=Number($('seat-bank').value);redraw();};
$('write-item').onclick=()=>write('item',item);$('commit').onclick=()=>write(field,choice);
for(const k of ids)$('play-'+k).onclick=()=>play(k);
$('mute').onchange=()=>{muted=$('mute').checked;if(muted)stop('已静音并停止试听。');else{set($('audio'),'静音已关。选择试听才发声。');transport();}};
$('stop').onclick=()=>stop('已停止，本次不计入完整试听。');
$('reset').onclick=()=>{stop('本套展册的写入与本地试听凭据已清空。');states[id]=blank(id);switchStudy(id,true);};
$('write-claim').onclick=writeClaim;$('check').onclick=check;
$('return-controls').addEventListener('click',e=>{e.preventDefault();$('actor').focus();});
function target(e){
 if(!project)return null;const r=canvas.getBoundingClientRect();
 return hitKotoLineageGallery(project,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 const t=e.isTrusted&&e.isPrimary&&e.button===0&&target(e);held=t?{t,id:e.pointerId,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 const a=held;held=null;if(!a||!e.isTrusted||e.pointerId!==a.id||Math.hypot(e.clientX-a.x,e.clientY-a.y)>12)return;
 const b=target(e);if(!b||b.kind!==a.t.kind||b.value!==a.t.value)return;
 if(b.kind==='board')chooseBoard(b.value);else if(b.kind==='item')chooseItem(b.value);else if(b.kind==='field')chooseField(b.value);
});
for(const e of ['pointerleave','pointercancel','blur'])canvas.addEventListener(e,()=>{held=null;});
canvas.addEventListener('keydown',e=>{
 if(!e.isTrusted||e.altKey||e.metaKey||e.ctrlKey)return;
 const n=e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1,t=(a,k)=>a[Math.max(0,Math.min(a.length-1,k+n))];let call=null;
 if(e.key==='1'||e.key==='2')call=()=>chooseBoard(e.key==='1'?'a':'b');
 if(e.key==='ArrowUp'||e.key==='ArrowDown')call=()=>chooseItem(t(study.items,study.items.findIndex(x=>x.id===item)).id);
 if(e.key==='ArrowLeft'||e.key==='ArrowRight')call=()=>chooseField(t(GALLERY_FIELDS,GALLERY_FIELDS.indexOf(field)));
 if(e.key==='Enter')call=()=>(focusPanel==='field'?(choice!==null?$('commit'):$('actor')):(item!==null?$('write-item'):$('item'))).focus();
 if(call){e.preventDefault();call();}
});
reduced.addEventListener('change',resolveMode);forced.addEventListener('change',resolveMode);
if(globalThis.ResizeObserver)new ResizeObserver(()=>redraw()).observe(canvas);
window.addEventListener('resize',()=>redraw(),{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&run)stop('页面已隐藏，试听已停止。');else if(!document.hidden)redraw();});
window.addEventListener('pagehide',()=>{leaving=true;held=null;if(run)stop('离开时停止了试听。');});
window.addEventListener('pageshow',()=>{leaving=false;resolveMode();});
switchStudy(id,true);resolveMode();
