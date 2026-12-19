import {JOURNEY_KEY,STOPS,readShowcase,newShowcase,nextShowcase} from './showcase-journey-model.js';
import {mountShowcase} from './showcase-journey-scene.js';
import {TIE_DRAFT_KEY,belongsToTieDraft} from './showcase-tie-draft-model.js';
import {ARRANGEMENT_HANDOFF_KEY,belongsToArrangementHandoff,readArrangementHandoff} from './showcase-arrangement-handoff-model.js';
const $=id=>document.getElementById('sj-'+id);
const SOUNDCHECK='/showcase-soundcheck.html';
let state,available=true,preview=0;
const cards=[];
const scene=mountShowcase($('canvas'),inspect);
$('fallback').hidden=$('canvas').dataset.sjRenderer!=='unavailable';
function read(){
  try{state=readShowcase(sessionStorage.getItem(JOURNEY_KEY));}
  catch{available=false;state=null;}
  preview=Math.min(state?.done.length||0,STOPS.length-1);render();
}
function inspect(idx){preview=idx;render();}
function render(){
  const count=state?.done.length||0,next=nextShowcase(state),stop=STOPS[preview];
  $('context').textContent=next&&stop.id!==next.id?'预览席位 · 下一项仍是 '+next.title:next?'下一项排练':count===STOPS.length?'完成路线 · 回顾席位':'预览席位';
  $('title').textContent=stop.title+' · '+stop.verb;$('detail').textContent=stop.detail;
  $('progress').textContent=!available?'本浏览器不允许会话记录，仍可打开普通教室。':
    count===STOPS.length?'路线排练完成 · 3 / 3。本地路线记录不是证书。':'路线独立练习 '+count+' / '+STOPS.length;
  $('start').hidden=Boolean(state)||!available;
  const fallback=available?null:{...stop,href:'/'+stop.file};
  const current=next??fallback;
  $('enter').hidden=!current;
  const soundcheck=$('soundcheck');soundcheck.hidden=count!==STOPS.length;
  let own=null;
  if(count===STOPS.length)try{own=readArrangementHandoff(sessionStorage.getItem(ARRANGEMENT_HANDOFF_KEY),state,state.token);}catch{}
  soundcheck.href=own?SOUNDCHECK+'?showcase='+encodeURIComponent(state.token):SOUNDCHECK;
  soundcheck.textContent=own?'可选：带上配器去校音 →':'可选：最后校音 →';
  if(current){$('enter').href=current.href;$('enter').textContent=available?'进入 '+current.title+' →':'单独打开 '+current.title+' →';}
  else $('enter').removeAttribute('href');
  $('reset').disabled=!state;
  cards.forEach((button,i)=>{
    button.setAttribute('aria-pressed',String(i===preview));button.textContent='0'+(i+1)+' · '+STOPS[i].title+(i<count?' · 已完成':'');
  });
  scene.render({done:count,preview});
}
for(const [i] of STOPS.entries()){
  const card=document.createElement('button');card.type='button';card.dataset.stop=String(i);
  card.addEventListener('click',()=>inspect(i));$('steps').append(card);cards.push(card);
}
function cleanDraft(owner){
  for(const [key,belongs] of [[TIE_DRAFT_KEY,belongsToTieDraft],[ARRANGEMENT_HANDOFF_KEY,belongsToArrangementHandoff]]){
    try{if(belongs(sessionStorage.getItem(key),owner))sessionStorage.removeItem(key);}
    catch{/* failure cannot remove any other route's data */}
  }
}
$('start').addEventListener('click',()=>{
  try{
    if(readShowcase(sessionStorage.getItem(JOURNEY_KEY))){read();return;}
    const bytes=crypto.getRandomValues(new Uint8Array(12)),token=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
    state=newShowcase(token);sessionStorage.setItem(JOURNEY_KEY,JSON.stringify(state));preview=0;
  }catch{available=false;state=null;}
  render();
  if(!$('enter').hidden)$('enter').focus({preventScroll:true});
});
$('reset').addEventListener('click',()=>{
  try{
    const current=readShowcase(sessionStorage.getItem(JOURNEY_KEY));
    if(current&&current.token===state?.token){
      sessionStorage.removeItem(JOURNEY_KEY);
      if(sessionStorage.getItem(JOURNEY_KEY)===null)cleanDraft(current.token);
    }
  }catch{available=false;}
  read();if(!$('start').hidden)$('start').focus({preventScroll:true});
});
window.addEventListener('pageshow',()=>read());
read();
