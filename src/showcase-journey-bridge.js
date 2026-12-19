import {JOURNEY_KEY,STOPS,nextShowcase,readShowcase,recordShowcase} from './showcase-journey-model.js';

const PAUSE_NOTE='showcase-route-note', RETURN_NOTE='showcase-return', SPACER='showcase-return-space';
const handlers=new Map();

// A room URL alone is not a live route. It must be the room's own route URL,
// use the local session token, and represent either the only next stop or a
// stop already recorded by the genuine transfer gate.
export function readShowcaseRoom(room){
  try{
    const stop=STOPS.find(candidate=>candidate.id===room);
    if(!stop||location.pathname!=='/'+stop.file)return null;
    const tokens=new URLSearchParams(location.search).getAll('showcase');
    if(tokens.length!==1)return null;
    const token=tokens[0],state=readShowcase(sessionStorage.getItem(JOURNEY_KEY));
    if(!state||state.token!==token)return null;
    const phase=state.done.includes(room)?'completed':nextShowcase(state)?.id===room?'current':null;
    return phase?{room,token,state,phase}:null;
  }catch{return null;}
}

// Local session progression only. This is neither a credential nor a saved grade.
export function awardShowcase(room){
  try{
    const scope=readShowcaseRoom(room);
    if(scope?.phase!=='current')return false;
    const next=recordShowcase(scope.state,scope.token,room);
    if(next.done.length!==scope.state.done.length+1)return false;
    sessionStorage.setItem(JOURNEY_KEY,JSON.stringify(next));
    const stored=readShowcaseRoom(room);
    if(stored?.phase!=='completed'||stored.token!==scope.token||stored.state.done.length!==next.done.length||
      !next.done.every((step,index)=>step===stored.state.done[index]))return false;
    syncRoom(room);
    return true;
  }catch{return false;}
}

export function restoreShowcase(room,{beforeLeaving}={}){
  if(handlers.has(room))return;
  handlers.set(room,beforeLeaving);
  const restore=()=>syncRoom(room);
  restore();
  window.addEventListener('pageshow',restore);
}

function remove(id){document.getElementById(id)?.remove();}
function syncRoom(room){
  const phase=readShowcaseRoom(room)?.phase;
  if(phase!=='current')remove(PAUSE_NOTE);
  if(phase!=='completed'){remove(RETURN_NOTE);remove(SPACER);}
  if(phase==='current')showNotice(room,false);
  if(phase==='completed')showNotice(room,true);
}
function showNotice(room,completed){
  const id=completed?RETURN_NOTE:PAUSE_NOTE;
  if(document.getElementById(id))return;
  const notice=document.createElement('aside');
  notice.id=id;
  notice.setAttribute('aria-label','登台路线');
  const link=document.createElement('a');
  link.href='/showcase-journey.html';link.rel='noopener';
  if(!completed)link.id='showcase-pause';
  link.textContent=completed?'本路线的独立练习已完成，返回登台路线 →':'暂停并返回登台路线';
  link.style.cssText='display:inline-flex;align-items:center;min-height:44px;color:#fff1b8;text-decoration:underline;overflow-wrap:anywhere';
  link.addEventListener('click',event=>{
    if(!event.defaultPrevented&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){
      handlers.get(room)?.();
    }
  });
  notice.append(link);
  if(completed){
    notice.style.cssText='position:fixed;z-index:10;inset:auto 0 0;padding:8px 12px;background:#263b49;color:#fff7db;border-top:1px solid #d0c499;text-align:center;box-shadow:0 -4px 15px #17212a86';
    const spacer=document.createElement('div');spacer.id=SPACER;spacer.style.height='70px';spacer.setAttribute('aria-hidden','true');
    document.body.append(spacer,notice);
    return;
  }
  notice.style.cssText='margin:.6rem 0 .95rem;padding:.25rem .75rem .55rem;background:#263b49;color:#fff7db;border:1px solid #9fb2bd;border-radius:.6rem;line-height:1.45';
  const copy=document.createElement('p');
  copy.style.cssText='color:inherit;margin:0;font-size:.85rem';
  copy.textContent=room==='tie-engraving'?'暂停不计为完成。已写谱面只在本标签页的同一路线恢复；试听和核对结果不保留。':
    '暂停不计为完成。本场进度不会写入路线记录；从路线重新进入后可再练习。';
  notice.append(copy);
  const main=document.querySelector('main');
  if(main?.firstElementChild)main.firstElementChild.after(notice);
  else (main??document.body).prepend(notice);
}
