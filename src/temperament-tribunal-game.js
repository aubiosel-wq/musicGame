import {CASES,PAIRS,TOL_HZ,WITNESS_HZ,SECONDS,GAP,bounds,allowed,fromCents,cents,isLocked,livePitches,partials,beat,evaluate,playPlan} from './temperament-tribunal-model.js';
import {audioBench} from './temperament-tribunal-audio.js';
import {mountTribunal} from './temperament-tribunal-scene.js';
const $=id=>document.getElementById('tt-'+id);
const keys=Object.keys(PAIRS),titles={third:'大三度',fifth:'五度',chord:'全和弦'};
const data=Object.fromEntries(Object.entries(CASES).map(([id,c])=>[id,{take:'a',takes:{a:{...c.seed.a},b:{...c.seed.b}},claim:{third:'',fifth:''}}]));
let current='guide',view='third',playing=false,epoch=0,timer=0,focusFrom=null;
const c=()=>CASES[current],s=()=>data[current],bench=audioBench();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const p=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};
const n=x=>x.toFixed(3);
const press=(node,value)=>node.setAttribute('aria-pressed',String(value));
const stage=mountTribunal($('canvas'),(key,offset)=>tune(key,fromCents(c(),key,offset)));
if($('canvas').dataset.renderer==='unavailable'){$('canvas').hidden=true;$('fallback').hidden=false;}
const names=(brief,key)=>brief.rootName+' → '+brief.names[key];
function renderScene(){
 const b=c(),st=s();
 stage.render({brief:b,take:st.take,pitches:livePitches(b,st.take,st.takes[st.take]),view,playing:!reduced.matches&&playing});
}
function controls(skip=null,preserveInvalid=false,repair=null){
 const brief=c(),st=s(),freq=livePitches(brief,st.take,st.takes[st.take]);
 for(const key of keys){
  const lock=isLocked(brief,st.take,key),field=$(key+'-hz'),slider=$(key+'-cents');
  const [lo,hi]=bounds(brief,key);
  $(key+'-label').textContent=names(brief,key)+(lock?'（固定键，不调）':'');
  field.min=n(lo);field.max=n(hi);field.readOnly=lock;
  if(skip!==key&&(!preserveInvalid||key===repair||field.getAttribute('aria-invalid')!=='true')){field.value=n(freq[key]);field.removeAttribute('aria-invalid');}
  slider.value=cents(freq[key],brief.center[key]).toFixed(1);
  slider.setAttribute('aria-valuetext',n(freq[key])+' Hz');
  slider.disabled=$(key+'-down').disabled=$(key+'-up').disabled=lock;
  $(key+'-pos').textContent=lock?'固定键盘频率':'台架中心 '+n(brief.center[key])+' Hz';
 }
 for(const take of ['a','b'])press($(take),st.take===take);
 renderScene();
}
function calculations(){
 const be=c(),q=livePitches(be,'b',s().takes.b);
 $('math-lines').replaceChildren(...keys.map(key=>{
  const z=partials(be,key,q);
  return p('li',titles[key]+'：| '+n(z[0])+' − '+n(z[1])+' | = '+n(beat(be,key,q))+' Hz');
 }));
}
function route(){
 const b=c();
 for(const id of Object.keys(titles))press($('view-'+id),view===id);
 $('route').textContent=view==='chord'
  ?'全和弦路线：三个基音带同样配比的整数倍谐波。并没有用响度变化区分 A、B。'
  :names(b,view)+' · 这一路只让 '+PAIRS[view][0]+' 和 '+PAIRS[view][1]+' 次谐波同相开始、等振幅相加。';
 renderScene();
}
function describe(){
 const b=c(),st=s(),guide=b.id==='guide';
 $('docket').textContent=guide?'案卷一：A3 锚音的双案校准':'案卷二：C4 锚音与固定 E4';
 $('case').textContent=guide?'锚音和两个音名不变。分别调出纯比和十二平均律，然后用同一监听路线听差异。':'为同一 C4 分别写自由纯比与共演版本。共演的 E4 来自固定十二平均律键盘，不可移动；另一件乐器仍可独立调 G4。';
 $('terms').replaceChildren(p('li','A · '+b.labels.a+'：三度按 5:4，五度按 3:2。'),p('li','B · '+b.labels.b+'：'+(guide?'大三度和五度都按十二平均律。':'把 E4 保留在固定键盘的 '+n(b.seed.b.third)+' Hz；把 C4→G4 独立调到 3:2。不要为求三度无拍而移动固定键。')));
 $('coach').hidden=!guide;
 $('anchor').textContent='锚音 '+b.rootName+' = '+n(b.root)+' Hz · 不可调';
 $('a').textContent='A · '+b.labels.a;$('b').textContent='B · '+b.labels.b;
 for(const id of Object.keys(CASES))press($(id),current===id);
 for(const key of keys)$('claim-'+key).value=st.claim[key];
 controls();calculations();route();
}
function clear(text=''){
 const r=$('result');
 delete r.dataset.pass;delete r.dataset.pitches;delete r.dataset.evidence;
 r.textContent=text;$('feedback').replaceChildren();
}
function stop(msg,restore=false){
 const was=playing,focus=document.activeElement===$('stop');
 ++epoch;bench.stop();playing=false;clearTimeout(timer);timer=0;
 $('transport').hidden=true;
 if(msg)$('audio').textContent=msg;
 if(restore&&focus&&was&&focusFrom?.isConnected)focusFrom.focus({preventScroll:true});
 focusFrom=null;
 renderScene();
}
function tune(key,value,keepInput=false){
 const b=c(),st=s();
 if(isLocked(b,st.take,key)||!allowed(b,key,value))return false;
 if(playing)stop('声音已停止。重新试听可听见新频率。');
 st.takes[st.take][key]=Math.round(value*1000)/1000;
 controls(keepInput?key:null,true,key);
 calculations();clear();
 if(!keys.some(k=>k!==key&&$(k+'-hz').getAttribute('aria-invalid')==='true'))$('edit-status').textContent='';
 return true;
}
for(const id of Object.keys(CASES))$(id).addEventListener('click',()=>{
 if(id===current)return;
 stop('未播放。');current=id;view='third';
 $('math').open=false;$('edit-status').textContent='';
 clear();describe();
});
for(const take of ['a','b'])$(take).addEventListener('click',()=>{
 if(s().take===take)return;
 if(playing)stop('已换编辑方案，监听停止。');
 s().take=take;$('edit-status').textContent='';controls();
});
for(const key of keys){
 const hz=$(key+'-hz');
 hz.addEventListener('input',()=>{
  if(isLocked(c(),s().take,key))return;
  if(hz.validity.badInput||!tune(key,hz.valueAsNumber,true)){
   hz.setAttribute('aria-invalid','true');$('edit-status').textContent='请填入 '+hz.min+'–'+hz.max+' Hz 范围内的频率。';
   clear('有尚未录入的频率。');
   if(playing)stop('已停止：数字输入尚未完成。');
  }else hz.removeAttribute('aria-invalid');
 });
 $(key+'-cents').addEventListener('input',e=>tune(key,fromCents(c(),key,+e.target.value)));
 for(const [dir,mul] of [['down',-1],['up',1]])$(key+'-'+dir).addEventListener('click',()=>{
  const st=s(),v=st.takes[st.take][key]+mul*.005,[lo,hi]=bounds(c(),key);
  tune(key,Math.max(lo,Math.min(hi,v)));
 });
 $('claim-'+key).addEventListener('input',e=>{s().claim[key]=e.target.value;clear();});
}
for(const id of Object.keys(titles))$('view-'+id).addEventListener('click',()=>{
 if(id!==view&&playing)stop('已切换监听路由。再按播放聆听。');
 view=id;route();
});
function invalid(){
 if(keys.some(key=>$(key+'-hz').getAttribute('aria-invalid')==='true')){
  clear('请先完成调频数字输入，未录入的文字不参与播放或提交。');return true;
 }
 return false;
}
function inspect(){
 if(invalid())return;
 const b=c(),st=s(),claim=Object.fromEntries(keys.map(key=>[key,$('claim-'+key).valueAsNumber]));
 const g=evaluate(b,st.takes,claim);clear();
 const r=$('result');
 Object.assign(r.dataset,{pass:String(g.pass),pitches:String(g.pitches),evidence:String(g.evidence)});
 r.textContent=g.pass
  ? b.id==='guide'?'两案与证物均通过：平均律的大三度与五度都偏离了这里的纯比，但偏离的大小与方向不同。':'两案与证物均通过：固定 E4 与自由纯比要求不能同时成立，C4→G4 可以独立对齐。'
  :'两案或频率证物尚未就绪；请看具体频段。';
 const lines=[];
 for(const take of ['a','b'])for(const key of keys){
  const x=g.checks[take][key];if(x.pass)continue;
  lines.push(p('li',take.toUpperCase()+' · '+names(b,key)+(x.delta===null?' 没有有效频率。':'：'+(x.delta>0?'偏高 ':'偏低 ')+n(Math.abs(x.delta))+' Hz，许可 ±'+TOL_HZ.toFixed(3)+' Hz。')));
 }
 for(const key of keys){
  const x=g.w[key];if(!x.pass)lines.push(p('li','B · '+titles[key]+' 谐波差未对齐实际 B 案（许可 ±'+WITNESS_HZ.toFixed(2)+' Hz）。'));
 }
 if(g.pass){
  for(const key of keys){
   const q=partials(b,key,livePitches(b,'b',st.takes.b));
   lines.push(p('li','B · '+titles[key]+'：'+n(q[0])+' 和 '+n(q[1])+' Hz，差 '+n(g.w[key].real)+' Hz。'));
  }
 }
 $('feedback').replaceChildren(...lines);
}
async function listen(order){
 if(invalid())return;
 const trigger=document.activeElement,b=c(),st=s(),routeName=titles[view],plan=playPlan(b,st.takes,view,order);
 stop();const token=epoch;focusFrom=trigger;playing=true;$('transport').hidden=false;
 $('audio').textContent='正在启用音频…';renderScene();
 try{
  const start=await bench.play(plan);if(start===null||token!==epoch)return;
  const title=order.map(x=>x.toUpperCase()).join(' → ')+' · '+routeName;
  $('audio').textContent='正在播放 '+title+(order.length===2?'；两案之间有短暂停顿。':'。');
  let shown=-1;
  const tick=()=>{
   if(token!==epoch)return;
   const time=bench.now()-start;
   if(time>=plan.duration){stop('已播放到尾声：'+title+'。',true);return;}
   if(order.length>1){
    const now=time<SECONDS?0:time<SECONDS+GAP?1:2;
    if(now!==shown&&time>=0){
     shown=now;
     $('audio').textContent='A → B · '+routeName+' · '+['当前 A 案','短暂停顿','当前 B 案'][now]+'。';
    }
   }
   timer=setTimeout(tick,Math.min(180,Math.max(40,(plan.duration-time)*1000)));
  };
  tick();
 }catch{if(token===epoch)stop('声音不可用。可用书面计算和数字校验，但不记作听辨。',true);}
}
$('play').addEventListener('click',()=>listen([s().take]));$('ab').addEventListener('click',()=>listen(['a','b']));$('check').addEventListener('click',inspect);
$('stop').addEventListener('click',()=>stop('已停止；频率设置不变。',true));
window.addEventListener('pagehide',()=>stop());
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)stop('已切离页面，监听停止。');});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&playing&&!e.defaultPrevented&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing&&!e.target.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"]),dialog[open]')){
  e.preventDefault();stop('已停止；频率设置不变。',true);
 }
});
reduced.addEventListener?.('change',renderScene);
describe();
