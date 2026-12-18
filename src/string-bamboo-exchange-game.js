import {STUDIES,STRINGS,FINGERS,HIRA,emptyTimeline,noteName,fingerByMask,sounding,editTimeline,assess,assessWitness,plan,witnessPlan} from './string-bamboo-exchange-model.js';
import {exchangeAudio} from './string-bamboo-exchange-audio.js';
import {mountExchange} from './string-bamboo-exchange-scene.js';
const $=id=>document.getElementById('sx-'+id);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const sessions=Object.fromEntries(Object.keys(STUDIES).map(id=>[id,{timeline:emptyTimeline(),at:0,span:1,mask:0,witness:{at:null,string:null}}]));
let id='guide',view='rail',running=null,raf=0,timer=0,version=0,active=-1;
const audio=exchangeAudio(),brief=()=>STUDIES[id],s=()=>sessions[id];
const stage=mountExchange($('canvas'),(place,i)=>{
 if(place==='rail')activate(i);
 if(place==='koto')write('koto','tone',i);
 if(place==='tube')toggleHole(i);
});
if($('canvas').dataset.renderer==='unavailable'){$('canvas').hidden=true;$('fallback').hidden=false;}
const option=(value,label)=>new Option(label,String(value));
const lineName={koto:'箏',tube:'尺八'};
const views={
 rail:'点一个八分格定位。上轨是箏，下轨是尺八；色块宽度是保留的时间，两个轨道同时从同一格起算。',
 koto:'点十三弦之一，将该弦写到当前时间格。桌上的筝柱仅示意当前定弦，不在这里重调。',
 tube:'点开／关捺孔；第五孔在背面，在右侧单列。配好孔位后用“写入该指位”确认。',
};
const modes={source:'源谱',koto:'箏草稿',tube:'尺八草稿',both:'双轨草稿',witness:'旧弦／新弦／尺八草稿'};
const buttons={ticks:[],strings:[],holes:[]};
const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
for(let i=0;i<10;i++){
 const el=document.createElement('button');el.type='button';el.dataset.tick=String(i);
 const lead=document.createElement('strong'),detail=document.createElement('span');
 lead.textContent='格 '+(i+1);el.append(lead,detail);el.addEventListener('click',()=>activate(i));
 $('ticks').append(el);buttons.ticks.push({el,detail});
}
for(const [i,label] of STRINGS.entries()){
 const el=document.createElement('button');el.type='button';el.dataset.string=String(i);el.textContent=label;
 el.setAttribute('aria-label','写 '+label+' 弦');el.addEventListener('click',()=>write('koto','tone',i));
 $('strings').append(el);buttons.strings.push(el);
}
for(let i=0;i<5;i++){
 const el=document.createElement('button');el.type='button';el.dataset.hole=String(i);
 el.addEventListener('click',()=>toggleHole(i));$('holes').append(el);buttons.holes.push(el);
}
$('witness-string').append(option('','未选'),...STRINGS.map((n,i)=>option(i,n+' 弦')));
const cell=(lane,at=s().at)=>s().timeline[lane].find(e=>e.at===at);
function terrain(){
 stage.render({view,brief:brief(),timeline:running?.timeline??s().timeline,selected:s().at,mask:s().mask,active:reduced.matches?-1:active,
  currentString:cell('koto')?.string,isWitness:s().witness.string});
}
function getLabel(lane,e){
 if(!e)return '—';
 if(e.kind==='rest')return '休止';
 if(e.kind==='hold')return '无同实音';
 if(lane==='koto')return STRINGS[e.string]+'弦 '+noteName(sounding(brief(),lane,e));
 const glyph=fingerByMask(e.mask)?.symbol??'图表外';
 return glyph+' '+noteName(sounding(brief(),lane,e));
}
function render(){
 const b=brief(),st=s();
 $('study').textContent=b.title;$('config').textContent=b.tuningName+' · 同管长乙音区 · '+b.tempo+' BPM';
 $('task').textContent=b.source==='koto'?'源谱是箏的弦号。保留写出的弦号，在对面给尺八安排同实音。':'源谱改为固定的尺八字谱。保留其指位，将同实音安排给这套新调弦的箏；如不能对上，明确标出。';
 $('source').replaceChildren(...b.entries.map(e=>{const p=document.createElement('p');p.textContent='格 '+(e.at+1)+' · '+e.glyph+' · '+e.span+' 格';return p;}));
 $('dictionaries').replaceChildren(...[
  '箏（'+b.tuningName+'）：'+STRINGS.map((str,i)=>str+' '+noteName(b.tuning[i])).join(' · '),
  '尺八（固定教材）：'+FINGERS.map(x=>x.symbol+' '+noteName(x.pitch)+'（'+(x.mask?'开 '+Array.from({length:5},(_,i)=>i+1).filter((_,i)=>x.mask&(1<<i)).join('、'):'全闭')+'）').join(' · '),
 ].map(label=>{const p=document.createElement('p');p.textContent=label;return p;}));
 for(const key of Object.keys(STUDIES))pressed($(key),key===id);
 for(const key of Object.keys(views))pressed($('view-'+key),key===view);
 $('stage-tip').textContent=views[view];
 $('selection').textContent='当前格 '+(st.at+1)+' · 箏：'+getLabel('koto',cell('koto'))+' · 尺八：'+getLabel('tube',cell('tube'));
 for(const [i,{el,detail}] of buttons.ticks.entries()){
  el.hidden=i>=b.length;pressed(el,st.at===i);
  const k=cell('koto',i),t=cell('tube',i);
  const label='箏 '+getLabel('koto',k)+'／尺八 '+getLabel('tube',t);
  detail.textContent=label;
  el.setAttribute('aria-label','时间格 '+(i+1)+' · '+label);
 }
 for(const [i,el] of buttons.strings.entries())pressed(el,cell('koto')?.string===i);
 for(const [i,el] of buttons.holes.entries()){
  const name=i===4?'背孔 5':i+1+' 孔',on=Boolean(st.mask&(1<<i));
  el.textContent=name+' · '+(on?'开':'闭');pressed(el,on);
 }
 $('span').value=String(st.span);$('witness').hidden=id!=='transfer';
 $('pin').textContent=st.witness.at===null?'把当前时间格钉为证据':'证据钉在格 '+(st.witness.at+1)+' · 改用当前格';
 $('witness-string').value=st.witness.string===null?'':String(st.witness.string);
 if(!running)terrain();
}
function stop(text=null){
 ++version;audio.stop();cancelAnimationFrame(raf);clearTimeout(timer);raf=timer=0;running=null;active=-1;
 delete document.body.dataset.playing;$('stop').setAttribute('aria-disabled','true');
 if(text)$('audio').textContent=text;
 terrain();
}
function activate(i){
 if(i<0||i>=brief().length)return;
 const st=s();st.at=i;st.span=cell('koto')?.span??cell('tube')?.span??1;st.mask=cell('tube')?.kind==='tone'?cell('tube').mask:0;
 render();
}
function toggleHole(i){s().mask^=1<<i;render();}
function invalidate(){
 delete $('result').dataset.passed;delete $('witness-result').dataset.passed;
 $('witness-result').textContent='';
}
function write(lane,kind,value=null){
 const st=s(),entry=kind===null?null:{kind,at:st.at,span:st.span,...(kind==='tone'?(lane==='koto'?{string:value}:{mask:st.mask}):{})};
 const out=editTimeline(brief(),st.timeline,lane,st.at,entry);
 if(out.error){$('result').textContent=out.error==='overlap'?'这个符号与邻近格重叠。先缩短或清除原起点。':'写入超出时间尺。请选择较短格数。';return;}
 if(document.body.dataset.playing)stop('草稿修改，旧试听已停止。');
 st.timeline=out.timeline;invalidate();render();
 $('result').textContent='已更新 '+lineName[lane]+'，格 '+(st.at+1)+'。'+(entry?.kind==='tone'&&lane==='tube'&&!fingerByMask(st.mask)?'这个指位不在本入门图表，试听不会为它发声。':'');
}
async function listen(mode){
 stop();
 const st=s(),data=brief(),key=version;
 if(mode==='witness'&&(st.witness.at===null||st.witness.string===null)){
  $('audio').textContent='先钉时间格，再选要对照的同号弦。';return;
 }
 const take=mode==='witness'?witnessPlan(data,st.timeline,st.witness):plan(data,st.timeline,mode);
 if(!take.events.length){$('audio').textContent='这个草稿还没有可播放的声音。';return;}
 document.body.dataset.playing='true';$('stop').setAttribute('aria-disabled','false');$('audio').textContent='正在启用声音…';
 try{
  const capture=await audio.play(take);
  if(key!==version||!capture)return;
  running={timeline:st.timeline};$('audio').textContent='正在播放：'+modes[mode]+'（合成示意）。';
  const frame=()=>{
   if(key!==version)return;
   const elapsed=audio.now()-capture.start;
   if(elapsed>=take.duration){stop('已播放至末尾：'+modes[mode]+'。');return;}
   if(reduced.matches||mode==='witness'){active=-1;timer=setTimeout(frame,Math.min(300,Math.max(70,(take.duration-elapsed)*1000)));return;}
   const at=Math.floor(elapsed/take.step);
   if(at!==active){active=at;terrain();}
   raf=requestAnimationFrame(frame);
  };
  terrain();frame();
 }catch{if(key===version)stop('声音不可用。可以展开乐器工作表并继续核对。');}
}
function switchStudy(k){
 if(k===id)return;
 stop('未播放。');id=k;view='rail';invalidate();$('result').textContent='已换委托；源谱和定弦已更新。';$('reference').open=false;render();
}
for(const key of Object.keys(STUDIES))$(key).addEventListener('click',()=>switchStudy(key));
for(const key of Object.keys(views))$('view-'+key).addEventListener('click',()=>{view=key;render();terrain();});
for(const key of ['source','koto','tube','both'])$('play-'+key).addEventListener('click',()=>listen(key));
for(const [button,lane,kind] of [['koto-rest','koto','rest'],['koto-hold','koto','hold'],['koto-clear','koto',null],['tube-write','tube','tone'],['tube-rest','tube','rest'],['tube-clear','tube',null]]){
 $(button).addEventListener('click',()=>write(lane,kind));
}
$('span').addEventListener('change',e=>{s().span=Number(e.target.value);});
$('check').addEventListener('click',()=>{
 const g=assess(brief(),s().timeline),term=x=>x?'一致':'需复查';
 $('result').dataset.passed=String(g.pass);
 $('result').textContent=(g.pass?'两轨通过本委托。':'两轨尚未一致。')+' 起点与格数：'+term(g.timing)+'；源谱动作：'+term(g.source)+'；接收轨对应：'+term(g.receiving)+'。';
});
$('reset').addEventListener('click',()=>{stop('未播放。');s().timeline=emptyTimeline();s().witness={at:null,string:null};s().span=1;s().mask=0;invalidate();$('result').textContent='本委托已清空。';render();});
$('pin').addEventListener('click',()=>{s().witness={...s().witness,at:s().at};delete $('witness-result').dataset.passed;$('witness-result').textContent='已钉当前格。';render();});
$('witness-string').addEventListener('change',event=>{s().witness={...s().witness,string:event.target.value===''?null:Number(event.target.value)};delete $('witness-result').dataset.passed;$('witness-result').textContent='已选择对照弦。';render();});
$('witness-play').addEventListener('click',()=>listen('witness'));
$('witness-check').addEventListener('click',()=>{
 const st=s(),g=assessWitness(brief(),st.timeline,st.witness),p=$('witness-result');
 p.dataset.passed=String(g.pass);
 p.textContent=g.pass?'证据成立：'+STRINGS[st.witness.string]+' 弦曾为 '+noteName(g.old)+'，今天为 '+noteName(g.now)+'。尺八同一指位仍为 '+noteName(g.pitch)+'；固定空弦记录为缺位而不是休止。':'证据不成立。核对钉住的管指位、缺位标记，以及同一根弦在两套调弦里的实音。';
});
$('stop').addEventListener('click',()=>{if(document.body.dataset.playing)stop('已停止；草稿不变。');});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing&&document.body.dataset.playing&&!e.target.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"]),dialog[open]')){
 e.preventDefault();stop('已停止；草稿不变。');
}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&document.body.dataset.playing)stop('已离开页面，试听停止。');});
window.addEventListener('pagehide',()=>stop());
render();
