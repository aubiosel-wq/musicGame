import {JOURNEY_KEY,readShowcase,recordShowcase} from './showcase-journey-model.js';
// Local session progression only. This is neither a credential nor a saved grade.
export function awardShowcase(room){
  try{
    const token=new URLSearchParams(location.search).get('showcase');
    if(!token)return false;
    const previous=readShowcase(sessionStorage.getItem(JOURNEY_KEY));
    const next=recordShowcase(previous,token,room);
    if(!next||!previous||next.done.length===previous.done.length)return false;
    sessionStorage.setItem(JOURNEY_KEY,JSON.stringify(next));
    showReturn();
    return true;
  }catch{return false;}
}
export function restoreShowcase(room){
  const restore=()=>{
    try{
      const token=new URLSearchParams(location.search).get('showcase');
      const state=readShowcase(sessionStorage.getItem(JOURNEY_KEY));
      if(token&&token===state?.token&&state.done.includes(room))showReturn();
    }catch{/* standalone room still works */}
  };
  restore();
  window.addEventListener('pageshow',restore);
}
function showReturn(){
    if(document.getElementById('showcase-return'))return;
    const notice=document.createElement('aside');notice.id='showcase-return';
    notice.setAttribute('role','region');notice.setAttribute('aria-label','登台路线');
    notice.style.cssText='position:fixed;z-index:10;inset:auto 0 0;padding:8px 12px;background:#263b49;color:#fff7db;border-top:1px solid #d0c499;text-align:center;box-shadow:0 -4px 15px #17212a86';
    const a=document.createElement('a');a.href='/showcase-journey.html';
    a.textContent='本路线的独立练习已完成，返回登台路线 →';
    a.style.cssText='display:inline-flex;align-items:center;min-height:44px;color:#fff1b8;text-decoration:underline';
    const spacer=document.createElement('div');spacer.style.height='70px';spacer.setAttribute('aria-hidden','true');
    notice.append(a);document.body.append(spacer,notice);
}
