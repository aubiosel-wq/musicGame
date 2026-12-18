import {PRACTICE_ROOMS,PRACTICE_PREFIX,createPracticeCandidate,discardPracticeCandidate,
 readPracticeReceipts,savePracticeReceipt,clearPracticeReceipts} from './practice-receipt-model.js';

const phaseLabel={guide:'引导练习',transfer:'独立换例'};
const routeLabel={'completed-comparison':'播放时钟完成比较','numeric-reference':'查看数字证据','notated-reference':'查看谱面证据'};
const resultLabel={matched:'符合本轮规则','needs-revision':'本轮需再核对'};
const date=new Intl.DateTimeFormat('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
const local=()=>{try{return localStorage;}catch{return null;}};
function say(element,value){if(element.textContent!==value)element.textContent=value;}
function handoff(status,owned){
 if(!owned)return;
 status.tabIndex=-1;
 status.focus({preventScroll:true});
}

export function mountRoomReceipt({room,button,status}){
 let pending=null;
 function reset(){
  if(pending)discardPracticeCandidate(pending);
  pending=null;button.disabled=true;say(status,'不会自动保存。每间房的两种练习各保留主动保存的最后一条结果。');
 }
 function offer(phase,report,attempted){
  reset();pending=createPracticeCandidate(room,phase,report,{attempted});
  if(!pending)return;
  button.disabled=false;say(status,'这次已经检查。可以主动保存结果到本浏览器，但不是能力认证。');
 }
 button.addEventListener('click',event=>{
  if(!event.isTrusted||!pending)return;
  const owned=button.ownerDocument.activeElement===button;
  const result=savePracticeReceipt(local(),pending);
  if(result.status==='saved'){
   pending=null;button.disabled=true;
   say(status,'已保存在本浏览器：'+phaseLabel[result.record.phase]+' · '+resultLabel[result.record.result]+'。不上传，也不改变解锁。');
   handoff(status,owned);
  }else if(result.status==='unavailable'){
   say(status,'浏览器没能保存。检查结果仍在本页；可再次主动尝试。');
  }else{
   reset();say(status,'没有保存；需要重新完成一次检查。');
  }
 });
 reset();
 return {offer,reset};
}

export function mountAtlasReceipts({panel,list,status,clear}){
 let selected=null, signature='';
 function draw(room,notice){
  selected=PRACTICE_ROOMS.includes(room)?room:null;
  panel.hidden=!selected;
  if(!selected){signature='';return;}
  const value=readPracticeReceipts(local(),selected);
  const next=JSON.stringify({selected,value});
  if(signature!==next){
   signature=next;
   list.replaceChildren(...value.records.map(record=>{
    const item=document.createElement('li');item.dataset.phase=record.phase;
    item.textContent=phaseLabel[record.phase]+' · '+routeLabel[record.route]+' · '+resultLabel[record.result]+' · 保存于 '+date.format(new Date(record.savedAt));
    return item;
   }));
   clear.disabled=value.records.length===0&&value.unreadable.length===0;
  }
  const state=value.status==='unavailable'?'浏览器存储暂不可用。':
   value.unreadable.length?'有不兼容的本地记录；不会按通过展示。可以只清除本室记录。':
   value.records.length?'这些是你主动保存的本地回执，不是学分或能力认证。':'没有主动保存的本室检查结果。';
  say(status,notice||state);
 }
 clear.addEventListener('click',event=>{
  if(!event.isTrusted||!selected)return;
  const owned=clear.ownerDocument.activeElement===clear;
  const result=clearPracticeReceipts(local(),selected);
  draw(selected,result.status==='cleared'?'已清除本室练习回执，不影响收藏、其他房间或进度。':
   '浏览器没能清除全部本室回执；其他记录未动。');
  if(result.status==='cleared')handoff(status,owned);
 });
 addEventListener('storage',e=>{if(selected&&(e.key===null||e.key.startsWith(PRACTICE_PREFIX+selected+':')))draw(selected);});
 addEventListener('pageshow',()=>{if(selected)draw(selected);});
 return {show:room=>draw(room)};
}
