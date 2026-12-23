import { FIELD_STUDIES } from './field-studies.js';
import { ATLAS_STORAGE, atlasRooms, makeAtlasDistricts } from './learning-atlas-model.js';
import { loadAtlasRecords, writeAtlasRecord } from './atlas-local-records-model.js';
import { mountLearningAtlas } from './learning-atlas-scene.js';
import { mountSpecialistPanel } from './atlas-specialist-panel.js';
import { mountAtlasReceipts } from './practice-receipt-ui.js';
import { attachedPractices, searchAtlasWithAttachments, searchMatchedAnnex } from './atlas-attached-practices.js';
import { ATLAS_SEARCH_PAGE_SIZE, createAtlasSearchReturnPolicy, sameTabAtlasActivation } from './atlas-search-return-model.js';

const $=(name)=>document.getElementById('atlas-'+name);
const practiceReceipts=mountAtlasReceipts({panel:$('practice-receipts'),list:$('practice-list'),status:$('practice-status'),clear:$('practice-clear')});
const el={
  count:$('count'),mapName:$('map-name'),pageLabel:$('page-label'),pages:$('pages'),pagePrev:$('page-prev'),pageNext:$('page-next'),
  search:$('search'),searchResults:$('search-results'),searchHelp:$('search-help'),searchClear:$('search-clear'),searchMore:$('search-more'),
  picker:$('map-districts'),jump:$('jump'),prev:$('prev'),next:$('next'),trail:$('trail'),sector:$('sector'),
  room:$('room'),objective:$('objective'),prereq:$('prereq'),enter:$('enter'),bookmark:$('bookmark'),
  rehearsal:$('rehearsal'),record:$('record'),resume:$('resume'),resumeHeading:$('resume-heading'),empty:$('empty'),status:$('status'),
  list:$('districts'),marks:$('bookmarks'),noBookmarks:$('no-bookmarks'),clear:$('clear'),
};
const rooms=atlasRooms(FIELD_STUDIES),courts=makeAtlasDistricts(rooms);
const attached={panel:$('attached'),list:$('attached-list')};
let displayedAttachments;
const displayedLocators=new Map();
const districtById=new Map(courts.map((court)=>[court.id,court]));
const byId=new Map(courts.flatMap(({pages})=>pages.flat()).map((room)=>[room.id,room]));
const districtSelection=new Map();
const courtButtons=new Map();
const searchableRooms=[...byId.values()];
const find=(query)=>searchAtlasWithAttachments(searchableRooms,query);
const searchReturn=createAtlasSearchReturnPolicy(searchableRooms,find,attachedPractices);
let searchLimit=ATLAS_SEARCH_PAGE_SIZE,renderedSearch='';
let previewLaunch=null,returnGuard;
const local=()=>{try{return localStorage;}catch{return null;}};
let {state,storageFailed}=loadAtlasRecords(local(),rooms);
let activeSpread=null,displayedSelection,displayedBookmarks;
let selected=byId.has(location.hash.slice(1))?location.hash.slice(1):state.last??courts[0]?.pages[0][0].id;
const announce=(message)=>{el.status.textContent=message;};
const scene=mountLearningAtlas(document.querySelector('.atlas-canvas'),(id)=>select(id));
const two=(number)=>String(number).padStart(2,'0');
const departure=document.createElement('div');
departure.className='atlas-departure';
departure.setAttribute('role','status');
departure.setAttribute('aria-atomic','true');
document.body.append(departure);
let departureLink,departureTimer;
function clearDeparture(){
  clearTimeout(departureTimer);
  if(departureLink)departureLink.removeAttribute('data-atlas-departing');
  departureLink=null;
  departure.removeAttribute('data-state');
  departure.textContent='';
}
function announceDeparture(link,room,event){
  // Do not imply this tab is leaving for new-tab/window, download, or modifier activation.
  const target=(link.target||document.querySelector('base[target]')?.target||'_self').toLowerCase();
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||target!=='_self'||link.hasAttribute('download'))return;
  const dest=new URL(link.href);
  if(dest.origin!==location.origin||dest.pathname!=='/'+room.file)return;
  clearDeparture();
  departureLink=link;
  departureLink.dataset.atlasDeparting='true';
  departure.dataset.state='opening';
  departure.textContent='正在进入「'+room.title+'」…';
  // If navigation was canceled or the server never replied, leave every link usable.
  departureTimer=setTimeout(clearDeparture,6500);
}

function makeLink(room,text){
  const a=document.createElement('a');
  a.href='/'+room.file;a.dataset.open=room.id;a.textContent=text;
  return a;
}
function makePreview(room){
  const button=document.createElement('button');
  button.type='button';button.className='atlas-button';button.dataset.preview=room.id;
  button.setAttribute('aria-label',two(room.rank)+' · '+room.title);
  const no=document.createElement('span');no.className='atlas-room-no';no.textContent=two(room.rank);no.setAttribute('aria-hidden','true');
  const name=document.createElement('span');name.className='atlas-room-title';name.textContent=room.title;
  button.append(no,name);
  return button;
}
function createPicker(){
  el.count.textContent=rooms.length+' 个已登记场景';
  for(const district of courts){
    const button=document.createElement('button');
    button.type='button';button.className='atlas-button atlas-district-button';
    button.style.setProperty('--district',district.color);button.dataset.district=district.id;
    button.append(document.createTextNode(district.name));
    const count=document.createElement('span');count.textContent=district.count;
    button.append(count);el.picker.append(button);courtButtons.set(district.id,button);
    button.addEventListener('click',()=>select(districtSelection.get(district.id)??district.pages[0][0].id));
    const group=document.createElement('optgroup');group.label=district.name;
    for(const room of district.pages.flat()){
      const option=document.createElement('option');option.value=room.id;option.textContent=two(room.rank)+' · '+room.title;
      group.append(option);
    }
    el.jump.append(group);
  }
}
function updateSearch(added=false) {
  const query=el.search.value.trim(),results=find(query);
  const elective=searchMatchedAnnex(query);
  const visible=results.slice(0,searchLimit);
  renderedSearch=query;
  el.searchHelp.hidden=el.searchClear.hidden=!query;
  el.searchResults.hidden=!visible.length;
  el.searchMore.hidden=visible.length>=results.length;
  el.searchHelp.textContent=!query?'':visible.length
    ? '找到 '+results.length+' 个开放场景，显示 '+visible.length+' 个。'
    : '没有匹配的开放场景。可换个词，或按名称浏览。';
  if(!added)el.searchResults.replaceChildren();
  for(const room of visible.slice(added?el.searchResults.children.length:0)){
    const row=document.createElement('li'),preview=makePreview(room);
    const desc=document.createElement('small');desc.textContent=room.focus;
    if(elective?.roomId===room.id){
      desc.dataset.atlasElective='';
      desc.textContent='室内选练：'+elective.title+' · 预览场景可定位入口。';
      desc.id='atlas-elective-'+room.id;
      preview.setAttribute('aria-describedby',desc.id);
    }
    preview.classList.add('atlas-search-preview');preview.dataset.searchPreview='true';
    const link=makeLink(room,'进入');link.className='atlas-button';
    link.setAttribute('aria-label','进入 '+room.title);
    row.append(preview,link,desc);el.searchResults.append(row);
  }
}
function replaceSearchReturn(value){
  if(value===undefined)return;
  try{history.replaceState(value,'');}catch{/* Native navigation still works. */}
}
function clearSearchReturn(cancelPreview=true){
  if(cancelPreview)previewLaunch=null;
  replaceSearchReturn(searchReturn.clear(history.state));
}
function rememberSearchPreview(id){
  const href=location.href;
  const token=searchReturn.rememberPreview({href,id,query:el.search.value,limit:searchLimit,selection:selected});
  previewLaunch=token?{token,href}:null;
}
el.search.addEventListener('input',(event)=>{
  // A redundant synthetic event is not an edit; it cannot collapse the
  // expanded results that an actual preview is waiting to open from.
  if(!event.isTrusted&&renderedSearch===el.search.value.trim())return;
  clearSearchReturn(event.isTrusted);searchLimit=ATLAS_SEARCH_PAGE_SIZE;updateSearch();
});
el.searchClear.addEventListener('click',()=>{clearSearchReturn();el.search.value='';searchLimit=ATLAS_SEARCH_PAGE_SIZE;updateSearch();el.search.focus();});
el.searchMore.addEventListener('click',()=>{
  clearSearchReturn();
  const next=el.searchResults.children.length;
  searchLimit+=ATLAS_SEARCH_PAGE_SIZE;updateSearch(true);
  el.searchResults.children[next]?.querySelector('button')?.focus();
});
function createSpread(district,spread){
  el.list.style.setProperty('--district',district.color);
  const list=document.createElement('ul');
  list.className='atlas-room-list';
  for(const room of spread){
    const row=document.createElement('li');
    const button=makePreview(room);
    const link=makeLink(room,'进入');
    link.className='atlas-button';link.setAttribute('aria-label','进入 '+room.title);
    row.append(button,link);list.append(row);
  }
  el.list.replaceChildren(list);
}
function persist(action,id) {
  ({state,storageFailed}=writeAtlasRecord(local(),rooms,state,action,id));
}
function renderPrerequisites(room){
  const caption=document.createElement('p');
  caption.textContent=room.before.length?'建议先练（并非限制）':'可直接开始。不要求先通过其他场景。';
  el.prereq.replaceChildren(caption);
  if(!room.before.length)return;
  const list=document.createElement('ul');
  for(const id of room.before){
    const before=byId.get(id);
    const item=document.createElement('li');item.append(makePreview(before));list.append(item);
  }
  el.prereq.append(list);
}
function updateBookmarkList(ids){
  const current=new Map([...el.marks.children].map(item=>[item.firstElementChild.dataset.open,item]));
  const active=document.activeElement;
  const focused=el.marks.contains(active)?active.closest('li'):null;
  const desired=ids.map(id=>{
    if(current.has(id)){
      const item=current.get(id);current.delete(id);return item;
    }
    const item=document.createElement('li'),favorite=byId.get(id);
    item.append(makeLink(favorite,favorite.title));return item;
  });
  for(const item of current.values())item.remove();
  // Reorder the other nodes around a retained focused bookmark. Moving that
  // node itself can blur it, even if it still points at the same room.
  const pinned=desired.indexOf(focused);
  function place(start,end,before){
    for(let i=end-1;i>=start;i--){
      const item=desired[i];
      if(item.parentNode!==el.marks||item.nextElementSibling!==before)el.marks.insertBefore(item,before);
      before=item;
    }
  }
  place(pinned+1,desired.length,null);
  if(pinned>=0)place(0,pinned,focused);
  return Boolean(focused&&pinned<0);
}
function records(room){
  const resumeFocused=document.activeElement===el.resume;
  const priorResume=el.resume.dataset.open;
  const mark=state.bookmarks.includes(room.id),rehearsal=state.rehearsals.includes(room.id);
  el.bookmark.textContent=mark?'取消收藏':'收藏';
  el.bookmark.setAttribute('aria-pressed',String(mark));
  el.rehearsal.textContent=rehearsal?'取消自记排练':'自记已排练';
  el.rehearsal.setAttribute('aria-pressed',String(rehearsal));
  const labels=[
    state.visits.includes(room.id)?'从图谱打开过':'未从图谱打开',
    rehearsal?'自记已排练':'未自记排练',
  ];
  if(storageFailed)labels.push('浏览器存储不可用，记录仅在本页临时保留');
  el.record.textContent=labels.join(' · ');
  const last=byId.get(state.last);
  el.resume.hidden=!last;el.empty.hidden=Boolean(last);
  if(last){
    el.resume.href='/'+last.file;el.resume.dataset.open=last.id;
    el.resume.textContent='重新打开：'+last.title;
  }
  const bookmarkKey=state.bookmarks.join('/');
  let bookmarkFocusLost=false;
  if(bookmarkKey!==displayedBookmarks){
    displayedBookmarks=bookmarkKey;
    el.noBookmarks.hidden=Boolean(state.bookmarks.length);
    bookmarkFocusLost=updateBookmarkList(state.bookmarks);
  }
  if(bookmarkFocusLost||(resumeFocused&&last?.id!==priorResume)){
    el.resumeHeading.tabIndex=-1;
    el.resumeHeading.focus();
  }
}
function renderRecordsAndMap(room,spread,color){
  records(room);
  scene.render({rooms:spread,selected,state,suggestions:el.trail.checked,color});
}
function renderAttached(room){
  const practices=attachedPractices(room);
  if(practices===displayedAttachments)return;
  displayedAttachments=practices;
  displayedLocators.clear();
  attached.panel.hidden=practices.length===0;
  attached.list.replaceChildren(...practices.map(practice=>{
    const row=document.createElement('li'),name=document.createElement('h4'),brief=document.createElement('p'),link=document.createElement('a');
    name.textContent=practice.title;brief.textContent=practice.summary;
    link.className='atlas-button';link.href=practice.href;link.rel='noreferrer';
    link.dataset.atlasAttachment=practice.launcher;
    if(practice.openDirect === true){
      link.dataset.atlasOpenDirect='true';
      link.textContent='打开选练 →';
      link.setAttribute('aria-label','打开选练：'+practice.title);
    }else{
      link.textContent='定位到附室入口 →';
      link.setAttribute('aria-label','定位到'+practice.title+'的入口');
      displayedLocators.set(practice.launcher,link);
    }
    link.setAttribute('aria-describedby','atlas-attached-note');
    // Deliberately no data-open: the signpost never credits a visit.
    row.append(name,brief,link);return row;
  }));
}
function currentLocator(launcher){
  const link=displayedLocators.get(launcher);
  const practice=attachedPractices(byId.get(selected)).find(p=>p.launcher===launcher&&p.openDirect!==true);
  if(!link||!practice||!attached.list.contains(link)||link.dataset.atlasAttachment!==launcher||
    link.hasAttribute('data-open')||link.hasAttribute('data-atlas-open-direct')||
    link.closest('[hidden],[inert]')||!link.getClientRects().length||getComputedStyle(link).visibility!=='visible'||
    link.href!==new URL(practice.href,location.href).href)return null;
  // Restore only a unique current node made by this room card, not a copied
  // or stale signpost with the same launcher attribute.
  const matches=[...attached.list.querySelectorAll('a[data-atlas-attachment]')]
    .filter(candidate=>candidate.dataset.atlasAttachment===launcher);
  return matches.length===1?link:null;
}
function render(){
  const room=byId.get(selected);
  practiceReceipts.show(room?.id);
  if(!room){
    renderAttached(null);
    el.room.textContent='暂未登记场景';
    el.objective.textContent='只有已登记并可发布的工作室会出现在图谱中。';
    el.enter.hidden=el.bookmark.hidden=el.rehearsal.hidden=el.pages.hidden=el.trail.parentElement.hidden=true;
    el.prev.disabled=el.next.disabled=el.jump.disabled=true;
    scene.render({rooms:[],selected,state,suggestions:false});
    return;
  }
  const district=districtById.get(room.area),spread=district.pages[room.page];
  if(spread!==activeSpread){
    activeSpread=spread;
    el.mapName.textContent=district.name;
    el.mapName.style.color=district.color;
    el.pageLabel.textContent='分区 '+(room.page+1)+' / '+district.pages.length+' · '+spread.length+' 门廊';
    el.pages.hidden=district.pages.length<2;
    el.prev.disabled=el.next.disabled=district.count<2;
    for(const [id,button] of courtButtons)button.setAttribute('aria-pressed',String(id===room.area));
    createSpread(district,spread);
  }
  if(selected!==displayedSelection){
    displayedSelection=selected;
    districtSelection.set(district.id,room.id);
    el.jump.value=room.id;
    el.sector.textContent=two(room.rank)+' / '+district.name+(room.specialist?' / '+room.specialist.id+' 专业试点':'');
    el.sector.style.color=district.color;
    el.room.textContent=room.title;el.objective.textContent=room.focus;
    el.enter.href='/'+room.file;el.enter.dataset.open=room.id;
    el.enter.setAttribute('aria-label','进入 '+room.title);
    renderPrerequisites(room);
    renderAttached(room);
    for(const button of el.list.querySelectorAll('[data-preview]'))
      button.setAttribute('aria-pressed',String(button.dataset.preview===selected));
  }
  renderRecordsAndMap(room,spread,district.color);
}
function select(id,{syncHash=false}={}){
  // A separate room-selection action supersedes a preview route, even when
  // the visitor selects that same room again from the map or chooser.
  if(syncHash&&id===selected&&(!previewLaunch||previewLaunch.href===location.href))return false;
  previewLaunch=null;
  if(!byId.has(id)||id===selected){
    if(!syncHash&&searchReturn.restore(history.state,location.href)?.focus)clearSearchReturn();
    return false;
  }
  selected=id;
  const cleared=searchReturn.clear(history.state);
  try{history.replaceState(cleared===undefined?history.state:cleared,'','#'+id);}catch{/* user can still navigate */}
  render();
  const room=byId.get(id),district=districtById.get(room.area);
  announce(district.name+'，分区 '+(room.page+1)+' / '+district.pages.length+'。已预览 '+room.title+'，未记录为打开。');
  return true;
}
function step(direction,page=false){
  const room=byId.get(selected);
  if(!room)return;
  const {pages}=districtById.get(room.area);
  if(page){
    select(pages[(room.page+direction+pages.length)%pages.length][0].id);
    return;
  }
  const members=pages.flat(),index=members.indexOf(room);
  select(members[(index+direction+members.length)%members.length].id);
}
el.jump.addEventListener('change',()=>select(el.jump.value));
el.prev.addEventListener('click',()=>step(-1));
el.next.addEventListener('click',()=>step(1));
el.pagePrev.addEventListener('click',()=>step(-1,true));
el.pageNext.addEventListener('click',()=>step(1,true));
el.prev.parentElement.addEventListener('keydown',(event)=>{
  if(event.target===el.trail||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();step(event.key==='ArrowLeft'?-1:1);}
});
el.trail.addEventListener('change',()=>render());
el.bookmark.addEventListener('click',()=>{
  persist('bookmark',selected);render();
  const changed=state.bookmarks.includes(selected)?'已收藏。':'已取消收藏。';
  announce(changed+(storageFailed?'更改仅在此页临时保留。':''));
});
el.rehearsal.addEventListener('click',()=>{
  persist('rehearsal',selected);render();
  const changed=state.rehearsals.includes(selected)?'已自记排练，不是通过记录。':'已取消自记排练。';
  announce(changed+(storageFailed?'更改仅在此页临时保留。':''));
});
el.clear.addEventListener('click',()=>{
  persist('clear');render();
  announce(storageFailed?'只清除了此页的临时记录；浏览器存储暂不可用，无法确认本地记录已清除。':
    '已清除本页图谱记录，不影响场景成绩。');
});
document.addEventListener('click',(event)=>{
  const preview=event.target.closest?.('[data-preview]');
  if(preview){
    const moved=el.prereq.contains(preview);
    const id=preview.dataset.preview;
    const searchPreview=preview.dataset.searchPreview==='true'&&el.searchResults.contains(preview)&&
      !el.searchResults.hidden&&!preview.hidden;
    const changed=select(id);
    if(searchPreview&&event.isTrusted&&!event.defaultPrevented&&event.button===0&&
      !event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey){
      rememberSearchPreview(id);
    }
    if((changed&&moved)||preview.dataset.searchPreview||preview.dataset.specialistPreview)el.room.focus();
  }
  const link=event.target.closest?.('a[href]');
  // Only a genuine same-tab result entry, or a room CTA / closed-practice
  // signpost reached through a verified search preview, sets a Back target.
  // Do not change the link, add a history entry, or touch the persisted visit rules.
  if(link&&sameTabAtlasActivation(event,link)){
    const details={href:location.href,destination:link.href,id:link.dataset.open,
      query:el.search.value,limit:searchLimit,selection:selected};
    const launcher=link.dataset.atlasAttachment;
    const captured=el.searchResults.contains(link)&&!el.searchResults.hidden
      ? searchReturn.capture(history.state,details)
      : link===el.enter&&!link.hidden&&previewLaunch
        ? searchReturn.capturePreviewLaunch(history.state,previewLaunch.token,details)
        : previewLaunch&&launcher&&link===currentLocator(launcher)
          ? searchReturn.capturePracticeLaunch(history.state,previewLaunch.token,{...details,id:selected,launcher})
          : undefined;
    previewLaunch=null;
    if(captured!==undefined)replaceSearchReturn(captured);
    else clearSearchReturn();
  }
  if(link&&byId.has(link.dataset.open)&&!event.defaultPrevented){
    persist('opened',link.dataset.open);
    announceDeparture(link,byId.get(link.dataset.open),event);
    // Keep the current link in the DOM and let native navigation start immediately.
  }
});
window.addEventListener('hashchange',(event)=>{
  if(event.newURL===location.href)select(location.hash.slice(1),{syncHash:true});
});
window.addEventListener('pagehide',(event)=>{
  clearDeparture();
  if(event.isTrusted){previewLaunch=null;returnGuard?.abort();}
});
window.addEventListener('storage',(event)=>{
  if(!event.isTrusted||(event.key!==ATLAS_STORAGE&&event.key!==null))return;
  const storage=local();
  if(!storage||event.storageArea!==storage)return;
  // One or more changes can already be queued; never replay an older event
  // value over a newer write. The page's search and navigation stay local.
  ({state,storageFailed}=loadAtlasRecords(storage,rooms,state));
  const room=byId.get(selected),district=room&&districtById.get(room.area);
  if(district)renderRecordsAndMap(room,district.pages[room.page],district.color);
});
window.addEventListener('pageshow',(event)=>{
  clearDeparture();
  if(event.persisted){
    ({state,storageFailed}=loadAtlasRecords(local(),rooms,state));
    render();
  }
  if(!event.isTrusted)return;
  if(!event.persisted&&performance.getEntriesByType('navigation')[0]?.type!=='back_forward'){
    clearSearchReturn(false); // Fresh entries cannot import a prior memo; an early live preview is independent.
    return;
  }
  const href=location.href;
  if(!searchReturn.restore(history.state,href))return;
  returnGuard?.abort();
  const guard=returnGuard=new AbortController();
  let interacted=false;
  const cancel=(input)=>{if(input.isTrusted)interacted=true;};
  for(const type of ['pointerdown','keydown','click','input','change','wheel'])
    document.addEventListener(type,cancel,{capture:true,signal:guard.signal});
  // Defer until the browser has restored the entry's own scroll/form state.
  setTimeout(()=>{
    if(guard.signal.aborted)return;
    guard.abort();
    returnGuard=null;
    if(interacted||location.href!==href)return;
    const memo=searchReturn.restore(history.state,href);
    if(!memo)return;
    const focusRoom=memo.focus==='room-enter',focusPractice=memo.focus==='practice-link';
    const beforeSelection=selected;
    selected=memo.selection;render();
    const locator=focusPractice?currentLocator(memo.launcher):null;
    if(focusPractice&&!locator){
      // A still-valid history record is not a license to restore a foreign
      // control. Leave the visitor's query and prior selection alone.
      if(selected!==beforeSelection){selected=beforeSelection;render();}
      return;
    }
    el.search.value=memo.query;searchLimit=memo.limit;
    // A warm Back can keep the actual link and focus; rebuild only if needed.
    const query=memo.query.trim();
    if(renderedSearch!==query||el.searchResults.children.length!==Math.min(memo.limit,find(query).length))updateSearch();
    const link=focusRoom?el.enter:focusPractice?locator:
      el.searchResults.querySelector('a[data-open="'+memo.id+'"]');
    if(!link||el.searchResults.hidden)return;
    if(focusRoom&&(link.closest('[hidden]')||!link.getClientRects().length||link.dataset.open!==memo.id||
      link.href!==new URL('/'+byId.get(memo.id).file,href).href))return;
    if(focusRoom||focusPractice)rememberSearchPreview(memo.id);
    link.focus({preventScroll:true});
    // Keep the prior scroll when its focus ring fits; nearest alone can pin
    // the link to a viewport edge and cut off the keyboard focus outline.
    const reveal=()=>{
      if(document.activeElement!==link)return;
      const bounds=link.getBoundingClientRect(),gutter=8;
      if(bounds.top<gutter||bounds.bottom>window.innerHeight-gutter)
        link.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    };
    reveal();
    requestAnimationFrame(reveal);
  },0);
});
function restorePracticeReturn(){
  const url=new URL(location.href);
  const originPractice=url.searchParams.getAll('return-practice');
  if(originPractice.length!==1)return;
  // Only an explicitly requested, registered direct-open practice may restore
  // focus. Other fragments (including the skip link) retain native behavior.
  const room=byId.get(url.hash.slice(1));
  if(!attachedPractices(room).some(p=>p.openDirect === true&&p.launcher===originPractice[0]))return;
  url.searchParams.delete('return-practice');
  try{history.replaceState(history.state,'',url);}catch{/* focus still works without history access */}
  el.room.focus({preventScroll:true});
  el.room.scrollIntoView({block:'center',behavior:'instant'});
}
createPicker();mountSpecialistPanel([...byId.values()]);render();restorePracticeReturn();
