import {CASES,VERSIONS,TICKS,noteName,tickSeconds,toggleBoundary,underlay,assess,makeAudioPlan} from './lyric-prosody-stage-model.js';
import {prosodyTransport} from './lyric-prosody-stage-audio.js';
import {mountProsody} from './lyric-prosody-stage-scene.js';
const $=id=>document.getElementById('lp-'+id);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const sessions=Object.fromEntries(Object.keys(CASES).map(id=>[id,{a:[0],b:[0],checked:{a:false,b:false},edit:'a'}]));
const example=Object.freeze([0,3,4,5,6,9,10]);
let lesson='guide', live=null, revision=0, raf=0, active=-1, timer=0;
const current=()=>sessions[lesson], brief=()=>CASES[lesson], draft=()=>current()[current().edit];
const sound=prosodyTransport();
const stage=mountProsody($('canvas'),i=>editBoundary(i));
if($('canvas').dataset.renderer==='unavailable'){$('canvas').hidden=true;$('fallback').hidden=false;}
const noteButtons=CASES.guide.notes.map((_,i)=>{
  const b=document.createElement('button');b.type='button';b.dataset.index=String(i);b.disabled=i===0;
  const n=document.createElement('strong'), sub=document.createElement('small');b.append(n,sub);
  b.addEventListener('click',()=>editBoundary(i));$('notes').append(b);return {b,n,sub};
});
const cv=(word,el)=>{el.setAttribute('aria-pressed',String(word));};
const counts=(caseData,start)=>underlay(caseData,start).length;
function draw(){
  stage.render({brief:brief(),boundaries:live?.boundaries??draft(),active:reduced.matches?-1:active});
}
function gradeVisible(result=null){
  $('checks').replaceChildren();
  if(!result){delete $('checks').dataset.passed;return;}
  for(const c of result.checks){
    const item=document.createElement('li');item.dataset.check=c.id;
    item.textContent=(c.pass?'通过：':'未满足：')+c.label;$('checks').append(item);
  }
  $('checks').dataset.passed=String(result.pass);
}
function render(){
  const s=current(), data=brief(), groups=underlay(data,draft()), all=s.checked.a&&s.checked.b;
  $('mode').textContent=lesson==='guide'?'01 / GUIDED':'02 / INDEPENDENT';
  $('case').textContent=data.title;$('text').textContent=data.text;
  $('clock').textContent=data.register+' · 4/4 · '+data.tempo+' BPM · 两小节';
  $('coach').hidden=lesson!=='guide';$('example').hidden=lesson!=='guide';
  for(const id of Object.keys(CASES))cv(lesson===id,$(id));
  $('contexts').replaceChildren(...VERSIONS.map(id=>{
    const wrapper=document.createElement('p'),english=document.createElement('span'),reading=data.readings[id];
    wrapper.append(id.toUpperCase()+' · '+reading.note);
    english.lang='en';english.textContent=reading.context;wrapper.append(english);return wrapper;
  }));
  for(const id of VERSIONS){
    cv(s.edit===id,$('edit-'+id));$('hear-'+id).disabled=counts(data,s[id])!==data.syllables.length;
  }
  $('active-context').textContent='当前 '+s.edit.toUpperCase()+'：'+data.readings[s.edit].note;
  $('count').textContent=groups.length+' / '+data.syllables.length+' 个音节起点';
  const atNote=new Map(groups.flatMap(g=>g.notes.map((_,i)=>[g.noteIndex+i,{g,newSyllable:i===0}])));
  for(const [i,{b,n,sub}] of noteButtons.entries()){
    const note=data.notes[i],{g,newSyllable}=atNote.get(i);
    n.textContent=(i+1)+' · '+noteName(note.pitch);sub.textContent=newSyllable?(g.syllable??'无后续音节'):'延续';
    const bar=Math.floor(note.at/8)+1;
    const measure=((note.at%8)/2+1).toLocaleString('zh-CN');
    b.setAttribute('aria-label','第 '+(i+1)+' 音，'+noteName(note.pitch)+'，第 '+bar+' 小节第 '+measure+' 拍，'+note.length+' 个八分时值，'+(newSyllable?'新音节 '+(g.syllable??'无对应音节'):'延续 '+(g.syllable??'无对应音节'))+(i===0?'，固定起点':''));
    b.dataset.start=String(newSyllable);if(i)cv(newSyllable,b);
  }
  $('underlay').textContent=groups.map(g=>(g.syllable??'［超出歌词］')+' '+(g.noteIndex+1)+(g.notes.length>1?'–'+(g.noteIndex+g.notes.length):'')).join('  ·  ');
  $('receipt').textContent=all?'同一句的两种剧情都通过排练工单。可分别比较 A 和 B。':s.checked.a?'A 已通过，B 尚未通过。':s.checked.b?'B 已通过，A 尚未通过。':'当前没有两稿对照回执。';
  if(!live)draw();
}
function stop(message=null){
  ++revision;sound.stop();cancelAnimationFrame(raf);clearTimeout(timer);raf=timer=0;live=null;active=-1;
  $('stop').disabled=true;delete document.body.dataset.playing;
  if(message)$('audio').textContent=message;
  draw();
}
function selectCase(id){
  if(id===lesson)return;stop('未播放。');lesson=id;gradeVisible();$('result').textContent='已打开新委托；各委托分开保留在当前页。';render();
}
function selectEdit(id){
  if(id===current().edit)return;stop('未播放。');current().edit=id;gradeVisible();$('result').textContent='已切换手稿。';render();
}
function editBoundary(i){
  const s=current(),next=toggleBoundary(brief(),draft(),i);
  if(next===draft())return;
  if(live||document.body.dataset.playing)stop('已停止试听；草稿已改变。');
  s[s.edit]=next;s.checked[s.edit]=false;gradeVisible();$('result').textContent='';render();
}
function submit(){
  const s=current(),result=assess(brief(),s.edit,draft());s.checked[s.edit]=result.pass;
  gradeVisible(result);$('result').textContent=result.pass?'该稿符合本剧情的有限唱词设置工单。':'仍有未满足项；未填写正确音符分界。';render();
}
async function audition(kind){
  stop();
  const t=revision,data=brief(),boundaries=kind==='tune'?null:kind==='example'?example:current()[kind];
  if(kind!=='tune'&&counts(data,boundaries)!==data.syllables.length)return;
  const plan=makeAudioPlan(data,boundaries);
  const label=kind==='tune'?'固定旋律（逐音）':kind==='example'?'导练 A 的一个写法':'手稿 '+kind.toUpperCase();
  $('audio').textContent='正在建立音频时钟…';$('stop').disabled=false;document.body.dataset.playing='true';
  try{
    const playing=await sound.play(plan);if(t!==revision||!playing)return;
    live={boundaries:boundaries??[]};
    $('audio').textContent='正在听：'+label+'（合成音，不是唱出的歌词）。';draw();
    const poll=()=>{
      if(t!==revision)return;
      const elapsed=sound.now()-playing.begin;
      if(elapsed>=plan.duration){const hadFocus=document.activeElement===$('stop');stop('已播完：'+label+'。');if(hadFocus)$('tune').focus({preventScroll:true});return;}
      if(reduced.matches){
        // No continuously moving visual cursor in reduced motion; one coarse end-time poll.
        const remaining=plan.duration-elapsed;timer=setTimeout(poll,120+Math.max(0,remaining*1000));return;
      }
      const tick=elapsed/tickSeconds(data);
      const next=data.notes.findIndex(n=>tick>=n.at&&tick<n.at+n.length);
      if(next!==active){active=next;draw();}
      raf=requestAnimationFrame(poll);
    };
    poll();
  }catch{if(t===revision)stop('音频未能播放。仍可检查唱词边界，不算完成真实试听。');}
}
for(const id of Object.keys(CASES))$(id).addEventListener('click',()=>selectCase(id));
for(const id of VERSIONS){$('edit-'+id).addEventListener('click',()=>selectEdit(id));$('hear-'+id).addEventListener('click',()=>audition(id));}
for(const id of ['tune','example'])$(id).addEventListener('click',()=>audition(id));
$('check').addEventListener('click',submit);
$('clear').addEventListener('click',()=>{const s=current();stop('未播放。');s[s.edit]=[0];s.checked[s.edit]=false;gradeVisible();$('result').textContent='已清空当前稿；另一个手稿不变。';render();});
$('stop').addEventListener('click',()=>{const hadFocus=document.activeElement===$('stop');stop('已停止；手稿不变。');if(hadFocus)$('tune').focus({preventScroll:true});});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&document.body.dataset.playing==='true'&&!e.target.closest?.('select,input,textarea,[contenteditable]:not([contenteditable="false"]),dialog[open]')){
  e.preventDefault();const hadFocus=document.activeElement===$('stop');stop('已停止；手稿不变。');if(hadFocus)$('tune').focus({preventScroll:true});
}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&document.body.dataset.playing==='true')stop('已切离页面；试听停止。');});
window.addEventListener('pagehide',()=>stop());
reduced.addEventListener?.('change',draw);
render();
