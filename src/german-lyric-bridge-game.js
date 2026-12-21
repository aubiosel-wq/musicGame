import {getStudy,emptyDraft,update,grade,auditionPlan} from './german-lyric-bridge-model.js';
import {mountScene} from './german-lyric-bridge-scene.js';
import {cadenceAudio} from './cadence-workshop-audio.js';
const q=k=>document.getElementById('glb-'+k),n=(tag,text)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;return a;};
const set=(k,text)=>{if(q(k).textContent!==text)q(k).textContent=text;};
const german=(word,tag='span')=>{const node=n(tag,word);node.lang='de';return node;};
const writeWord=(k,before,word,after)=>{
 const el=q(k);
 if(el.textContent!==before+word+after||el.querySelector('span[lang="de"]')?.textContent!==word)
  el.replaceChildren(before,german(word),after);
};
const fields={ipa:'首元音',carry:'跨线方式',bridge:'辅音入口'};
const labels={ipa:x=>'['+x+']',carry:x=>x==='continue'?'同一音节继续':'在连音线处重新起音',bridge:x=>'格 '+x};
const kinds=Object.keys(fields),ids=['guide','transfer'],rows=new Map(ids.map(id=>[id,{draft:emptyDraft(id),passed:false}]));
const engine=cadenceAudio(),forced=matchMedia('(forced-colors: active)');
let id='guide',meta=getStudy(id),index=0,kind='ipa',pending=null,stage,frame=0,away=false,sounding=false,epoch=0,owner;
const turn=()=>rows.get(id),draft=()=>turn().draft,own=()=>draft().rows[index][kind];
const display=(k,x)=>x==null?'未选':labels[k](x);
const lineNames={score:'soprano',piano:'bass',mark:'inner'};
function option(k,list,value){
 const e=q(k),s=JSON.stringify(list);if(e.dataset.signature!==s){
  e.dataset.signature=s;e.replaceChildren(...list.map(([v,text,lang])=>{const o=n('option',text);o.value=String(v);if(lang)o.lang=lang;return o;}));
 }
 if(e.value!==String(value??''))e.value=String(value??'');
}
function draw(){
 q('kind').value=kind;
 option('word',meta.parts.map((p,i)=>[i,p.word,'de']),index);
 set('word-gloss','所选词义：'+meta.parts[index].gloss+'。');
 const choices=kind==='ipa'?meta.options:kind==='carry'?meta.carry:Array.from({length:meta.tickCount},(_,i)=>i);
 option('choice',[['','未选'],...choices.map(v=>[v,display(kind,v)])],pending);
 for(const k of ids)q(k).setAttribute('aria-pressed',String(id===k));
 q('transfer').disabled=id!=='transfer'&&!rows.get('guide').passed;
 set('title',meta.title);set('brief',meta.meter+'/4 · 一格是十六分音符（'+meta.tickMs+' ms），两行均约定自己的辅音交接窗。');
 writeWord('selection','',meta.parts[index].word,' · '+fields[kind]+' '+display(kind,pending)+' · '+(pending===own()?'与当前草稿一致':'已预选，尚未写入'));
 q('rows').replaceChildren(...meta.parts.map((p,i)=>{
  const d=draft().rows[i],li=n('li');
  li.dataset.word=String(i);
  if(i===index)li.setAttribute('aria-current','true');
  for(const k of kinds)if(d[k]!=null)li.dataset[k]=String(d[k]);
  const word=german(p.word,'strong');
  li.append(word,' · '+p.gloss+'。第一音节起于格 '+p.at+'，在格 '+p.tie+' 跨小节持续；第二音节固定在格 '+p.next+'。'+
    '['+p.consonant+'] 交接窗为格 '+p.bridgeLo+'–'+p.bridgeHi+'。草稿：'+kinds.map(k=>fields[k]+' '+display(k,d[k])).join('；')+'。');
  return li;
 }));
 if(!away&&!q('canvas').hidden)stage?.render({meta,index,kind,draft:draft(),pending});
}
function resetFeedback(){delete q('result').dataset.pass;set('result','');q('feedback').replaceChildren();}
function stop(text='',restore=false){
 epoch++;engine.stop();sounding=false;
 if(restore&&document.activeElement===q('stop')&&owner?.isConnected)owner.focus({preventScroll:true});
 owner=null;q('stop').disabled=true;if(text)set('audio',text);
}
function choose(k,v){
 if(k==='lane'){
  if(v!==index){if(sounding)stop('换了词语，不自动播放。',true);index=v;pending=own();}
 }else if(k==='kind'){kind=v;pending=own();}
 else if(k===kind)pending=v;
 draw();
}
q('word').addEventListener('change',e=>choose('lane',Number(e.currentTarget.value)));
q('kind').addEventListener('change',e=>choose('kind',e.currentTarget.value));
q('choice').addEventListener('change',e=>{
 const v=e.currentTarget.value;choose(kind,v===''?null:kind==='bridge'?Number(v):v);
});
q('commit').addEventListener('click',()=>{
 const d=draft(),next=update(id,d,{index,kind,value:pending});
 if(next!==d){
  turn().draft=next;turn().passed=false;resetFeedback();
  if(sounding&&kind!=='ipa')stop('时点草稿已改，旧试听停止。',true);
 }
 pending=own();draw();
});
function setup(target){
 id=target;meta=getStudy(id);index=0;kind='ipa';pending=own();resetFeedback();draw();
}
for(const k of ids)q(k).addEventListener('click',()=>{
 if(k!==id&&!q(k).disabled){stop('换了排练稿，不自动播放。');setup(k);}
});
q('reset').addEventListener('click',()=>{stop('已清空本题。');rows.set(id,{draft:emptyDraft(id),passed:false});setup(id);});
q('check').addEventListener('click',()=>{
 const g=grade(id,draft());turn().passed=g.pass;
 q('result').dataset.pass=String(g.pass);
 set('result',g.pass?'两条书面元音、跨线和时位均符合本谱。没有评估发音。':'三类证据分别核对。正确 IPA 不代表时点正确。');
 q('feedback').replaceChildren(...g.rows.map((r,i)=>{
  const li=n('li');
  li.append(german(meta.parts[i].word),' · '+
   (r.ipa?'首元音符合':'首元音需复核')+' · '+(r.carry?'延音线续住':'勿在同音延音线重新起音')+' · '+
   (r.bridge?'入口符合此稿':!r.afterTie?'在延音线之后才做交接':!r.beforeNext?'勿覆盖下一音节的固定谱位':'入口请在这一行的交接窗内')+'。');
  return li;
 }));
 draw();
});
async function play(button,mode){
 stop();
 if(q('muted').checked){set('audio','已静音：可直接读谱，书面判分照常。');return;}
 const token=epoch,plan=auditionPlan(id,draft(),{index,mode}),name=meta.parts[index].word;
 const output={...plan,events:plan.events.map(e=>({...e,role:lineNames[e.line]}))};
 owner=button;sounding=true;q('stop').disabled=false;set('audio','正在启动音符与时点代理，不发音。');
 try{
  if(await engine.play(output,({completed})=>{if(token===epoch)stop(completed?'时点播放结束；不是德语发音。':'试听中断。',true);})&&token===epoch)
   writeWord('audio','正在试听 ',name,' 的'+(mode==='reference'?'固定原谱':'书面稿时点')+'；没有人声。');
 }catch{if(token===epoch)stop('此设备暂不可试听，仍可读谱和核对。',true);}
}
q('source').addEventListener('click',e=>void play(e.currentTarget,'reference'));
q('preview').addEventListener('click',e=>void play(e.currentTarget,'annotation'));
q('stop').addEventListener('click',()=>stop('已停止。',true));
q('muted').addEventListener('change',()=>{if(sounding)stop('静音设置改变，试听停止。',true);});
stage=mountScene(q('canvas'),{onPick:c=>choose(c.kind,c.value),onPreview:text=>{
 if(meta.parts.some(p=>p.word===text))writeWord('hover','舞台焦点：',text,'');
 else set('hover',text?'舞台焦点：'+text:'');
}});
function present(){
 const fallback=forced.matches||!stage.available;q('canvas').hidden=fallback;q('fallback').hidden=!fallback;
 if(away||fallback)stage.suspend();else stage.resume();
}
function leave(){if(frame)cancelAnimationFrame(frame);frame=0;if(away)return;away=true;stage.suspend();stop('离开场景，试听停止。');}
function arrive(){away=false;present();if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(!away&&!document.hidden)draw();});}
addEventListener('pagehide',leave);addEventListener('pageshow',arrive);
document.addEventListener('visibilitychange',()=>document.hidden?leave():arrive());
forced.addEventListener?.('change',()=>{present();draw();});
addEventListener('keydown',e=>{if(e.key==='Escape'&&sounding){e.preventDefault();stop('已停止。',true);}});
present();setup('guide');
