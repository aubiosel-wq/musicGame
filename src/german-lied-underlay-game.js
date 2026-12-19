import {getStudy,emptyDraft,update,grade,auditionPlan} from './german-lied-underlay-model.js';
import {editorChoices,mountLiedUnderlay,noteName,printedLiedUnderlay,syllableText,tickName} from './german-lied-underlay-scene.js';
import {liedAudio} from './german-lied-underlay-audio.js';

const q=k=>document.getElementById('glu-'+k),putText=(k,t)=>{if(q(k).textContent!==t)q(k).textContent=t;};
const node=(type,text)=>{const e=document.createElement(type);if(text!=null)e.textContent=text;return e;};
const cases=['guide','transfer'],newTurn=id=>({draft:emptyDraft(id),passed:false,notebook:''});
const states=new Map(cases.map(id=>[id,newTurn(id)])),forced=matchMedia('(forced-colors: active)'),audio=liedAudio();
const modes={underlay:'音节落点',stress:'词重音',phrase:'导师讨论点'};
const allowedParts=['reference','annotation'];
let id='guide',meta,stage,tool='underlay',part='reference',selection,away=false,raf=0,active=false,epoch=0,owner,ink;
const state=()=>states.get(id),draft=()=>state().draft;
const row=(choiceList,v)=>choiceList.find(x=>x.value===v);
const firstIndex=()=>editorChoices(meta,tool,0).index[0]?.value??null;
const noteById=x=>meta.noteSlots.findIndex(n=>n.id===x);
function resetSelection(index=firstIndex()){
 const stress=draft().stresses[index];
 selection={index,value:tool==='underlay'?(draft().underlay[index]??null):tool==='stress'?stress?.syllableId??null:draft().phrase,
  anchor:tool==='stress'?(stress?.slotId??null):null};
}
function setOptions(key,list,chosen){
 const control=q(key),signature=JSON.stringify(list.map(({value,label})=>[value,label]));
 if(control.dataset.options!==signature){
  control.dataset.options=signature;
  control.replaceChildren(...list.map(({value,label})=>{const o=node('option',label);o.value=String(value??'');return o;}));
 }
 const v=String(chosen??'');if(control.value!==v)control.value=v;
}
function setFieldLabel(x,t){
 const label=q(x+'-label');if(label.firstChild.nodeValue!==t)label.firstChild.nodeValue=t;
}
function sameSaved(){
 const {index,value,anchor}=selection;
 if(tool==='underlay')return value===draft().underlay[index];
 if(tool==='phrase')return value===draft().phrase;
 return value===(draft().stresses[index]?.syllableId??null)&&anchor===(draft().stresses[index]?.slotId??null);
}
function labelSlot(n,i){
 return '谱位 '+(i+1)+' · '+tickName(meta,n.at)+'（格 '+n.at+' 至 '+n.end+'） · '+(n.attack?'起音 ':'只续响 ')+noteName(n.midi);
}
function paintRecord(){
 if(ink===draft())return;
 ink=draft();
 q('score').replaceChildren(printedLiedUnderlay(meta,draft()));
 const initial=meta.noteSlots[0]?.at??0;
 q('score-text').replaceChildren(...(initial?[node('li',tickName(meta,0)+'起，格 0 至 '+initial+' 是休止，不写音节。')]:[]),
  ...meta.noteSlots.map((n,i)=>node('li',labelSlot(n,i)+' · 草稿 '+syllableText(meta,draft().underlay[i]))));
 q('rows').replaceChildren(...meta.noteSlots.map((n,i)=>{
  const v=draft().underlay[i],li=node('li','谱位 '+(i+1)+'：'+syllableText(meta,v));
  li.dataset.slot=n.id;if(v!=null)li.dataset.syllable=v;
  return li;
 }),...meta.words.map((w,i)=>{
  const v=draft().stresses[i],li=node('li'),word=node('span',w.text);word.lang='de';
  li.dataset.word=w.id;if(v){li.dataset.stressSyllable=v.syllableId;li.dataset.stressSlot=v.slotId;}
  li.append(word,' · '+(w.stressRequired?(v?'词重音 '+syllableText(meta,v.syllableId)+' · 谱位 '+(noteById(v.slotId)+1):'词重音未写'):'单音节，不作词内重音选择'));
  return li;
 }));
}
function draw(){
 const {index,value,anchor}=selection,opts=editorChoices(meta,tool,index),needAnchor=tool==='stress',phrase=tool==='phrase';
 q('tool').value=tool;q('part').value=part;
 q('index').disabled=phrase;q('index-label').hidden=phrase;
 q('anchor').disabled=!needAnchor;q('anchor-label').hidden=!needAnchor;
 setFieldLabel('index',needAnchor?'选择单词':'选择谱位');
 setFieldLabel('value',phrase?'选择讨论点':needAnchor?'选词重读音节':'选择音节或续响');
 setOptions('index',opts.index,index);setOptions('value',opts.value,value);setOptions('anchor',opts.anchor,anchor);
 q('commit').disabled=needAnchor&&((value==null)!==(anchor==null));
 for(const cid of cases)q(cid).setAttribute('aria-pressed',String(id===cid));
 q('transfer').disabled=id!=='transfer'&&!states.get('guide').passed;
 const subject=tool==='underlay'?'谱位 '+(index+1):needAnchor?meta.words[index]?.text??'单词':'导师';
 const val=row(opts.value,value)?.short??'未选',at=needAnchor?' · '+(row(opts.anchor,anchor)?.short??'未选起音'):'';
 putText('selection',subject+' · '+modes[tool]+' '+val+at+' · '+(sameSaved()?'与当前草稿一致':'已预选，尚未写入')+(q('commit').disabled?'（还需音节或起音）':''));
 paintRecord();
 const written=meta.phraseChoices.find(o=>o.id===draft().phrase);
 putText('phrase-summary',written?written.text+' 只供导师讨论，不参与自动评分。':'未选择导师讨论点。此处不评分。');
 if(!away&&!q('canvas').hidden)stage?.render({meta,tool,draft:draft(),selection});
}
function showSource(){
 putText('title',meta.title);
 putText('brief',meta.key+' · '+meta.meterLabel+' · 1 格 '+meta.tickMs+' ms。'+
  (id==='guide'?'源谱起始休止保持空白。同音高的两个真实起音仍分别承载音节。':'不是较长音就更重。只续响的谱位保留原音源，不另给音节。'));
 const src=meta.source,description=node('span',src.label+' · '+src.edition+' · '+src.location+'。'+src.license+'。');
 q('source').replaceChildren(description);
 for(const [url,text] of [[src.url,'原谱版本资料'],[src.scoreUrl&&src.scoreUrl+'#page=1','原谱 PDF 第 1 页']]){
  if(!url)continue;
  const link=node('a',text);link.href=url;link.target='_blank';link.rel='noopener noreferrer';
  q('source').append(' ',link);
 }
 q('words').replaceChildren(...meta.words.map(w=>{
  const li=node('li'),word=node('span',w.text);word.lang='de';
  const sylls=node('span',w.syllables.map(s=>s.text).join(' · '));sylls.lang='de';
  li.append(word,' · '+w.gloss,node('br'),sylls);return li;
 }));
}
function clearFeedback(){
 delete q('result').dataset.pass;delete q('result').dataset.scope;
 putText('result','');q('feedback').replaceChildren();
}
function setup(cid){
 id=cid;meta=getStudy(cid);tool='underlay';part='reference';ink=null;resetSelection();
 if(q('mentor').value!==state().notebook)q('mentor').value=state().notebook;
 clearFeedback();showSource();draw();
}
function select(key,v){
 const opts=editorChoices(meta,tool,selection.index);
 if(!opts[key]?.some(k=>k.value===v))return;
 if(key==='index')resetSelection(v);else selection={...selection,[key]:v};
 draw();
}
function stop(text='',restore=false){
 epoch++;audio.stop();active=false;
 if(restore&&document.activeElement===q('stop')&&owner?.isConnected)owner.focus({preventScroll:true});
 owner=null;q('stop').disabled=true;
 if(text)putText('audio',text);
}
q('tool').addEventListener('change',e=>{
 const v=e.currentTarget.value;if(!Object.hasOwn(modes,v))return;
 tool=v;resetSelection();draw();
});
q('index').addEventListener('change',e=>select('index',Number(e.currentTarget.value)));
for(const k of ['value','anchor'])q(k).addEventListener('change',e=>select(k,e.currentTarget.value||null));
q('commit').addEventListener('click',()=>{
 if(q('commit').disabled)return;
 const {index,value,anchor}=selection,change=tool==='stress'?(value==null?null:{syllableId:value,slotId:anchor}):value;
 const old=draft(),next=update(id,old,{kind:tool,index,value:change});
 if(old!==next){
  state().draft=next;
  if(tool!=='phrase'){state().passed=false;clearFeedback();if(active&&part==='annotation')stop('已更改标记，停止旧稿试听。',true);}
 }
 resetSelection(index);draw();
});
for(const cid of cases)q(cid).addEventListener('click',()=>{if(id!==cid&&!q(cid).disabled){stop('已换谱例；不会自动试听。');setup(cid);}});
q('reset').addEventListener('click',()=>{stop('已清空本题草稿与本页笔记。');states.set(id,newTurn(id));setup(id);});
q('mentor').addEventListener('input',e=>{state().notebook=e.currentTarget.value.slice(0,320);});
q('check').addEventListener('click',()=>{
 const g=grade(id,draft());state().passed=g.pass;
 q('result').dataset.pass=String(g.pass);q('result').dataset.scope=g.scope;
 putText('result',g.pass?'书面音节及词重音落点符合本谱。乐句需导师复核，并未验证德语发音。':'音节、词重音身份和实际起音为独立证据，请分别核对。');
 const u=g.underlay.map((v,i)=>{
  const li=node('li','谱位 '+(i+1)+' · 音节或续响：'+(v?'符合本谱':'需核对'));li.dataset.underlayCheck=meta.noteSlots[i].id;
  li.dataset.correct=String(v);return li;
 });
 const w=g.stresses.flatMap((v,i)=>{
  if(!v.required)return [];
  const li=node('li',meta.words[i].text+' · 重读音节身份：'+(v.lexical?'符合':'需核对')+' · 实际起音位置：'+(v.anchor?'符合':'需核对'));
  li.dataset.stressCheck=meta.words[i].id;li.dataset.lexical=String(v.lexical);li.dataset.anchor=String(v.anchor);return [li];
 });
 q('feedback').replaceChildren(...u,...w);draw();
});
q('part').addEventListener('change',e=>{
 const v=e.currentTarget.value;if(!allowedParts.includes(v))return;
 part=v;if(active)stop('已更换试听轨道；不会自动播放。',true);
});
q('muted').addEventListener('change',()=>{if(active)stop('静音设置已改变，试听停止。',true);});
q('stop').addEventListener('click',()=>stop('已停止。',true));
q('play').addEventListener('click',async e=>{
 const button=e.currentTarget;stop();
 if(q('muted').checked){putText('audio','静音已开启。你仍可读谱和检查。');return;}
 const origin=epoch,isReference=part==='reference',plan=auditionPlan(id,draft(),{mode:part});
 active=true;owner=button;q('stop').disabled=false;
 putText('audio','正在启动合成时点参考，不播放发音。');
 try{
  if(await audio.play(plan,({completed})=>{
   if(origin===epoch)stop(completed?'试听完成。只有固定音与书面时点提示，未播放德语发音。':'试听中断。',true);
  })&&origin===epoch)putText('audio','正在试听'+(isReference?'固定的原谱音高与钟点':'固定原谱与草稿时点标记')+'；不是德语发音。');
 }catch{if(origin===epoch)stop('本设备暂不可试听；仍可读谱、写入和检查。',true);}
});
stage=mountLiedUnderlay(q('canvas'),{onPick:c=>select(c.kind,c.value),onPreview:t=>putText('preview',t?'预选：'+t+'。上方写入才生效。':'')});
function present(){
 const fallback=forced.matches||!stage.available;q('canvas').hidden=fallback;q('fallback').hidden=!fallback;
 if(away||fallback)stage.suspend();else stage.resume();
}
function leave(){
 if(raf)cancelAnimationFrame(raf);raf=0;if(away)return;
 away=true;stage.suspend();stop('已离开舞台，试听停止。');
}
function arrive(){
 away=false;present();if(raf)cancelAnimationFrame(raf);
 raf=requestAnimationFrame(()=>{raf=0;if(!away&&!document.hidden)draw();});
}
addEventListener('pagehide',leave);addEventListener('pageshow',arrive);
addEventListener('keydown',e=>{if(e.key==='Escape'&&active){e.preventDefault();stop('已停止。',true);}});
document.addEventListener('visibilitychange',()=>document.hidden?leave():arrive());
forced.addEventListener?.('change',()=>{present();draw();});
try{if(JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true)q('muted').checked=true;}catch{}
present();setup('guide');
