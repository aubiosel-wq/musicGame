import { FIELD_STUDIES } from './field-studies.js';
import { DISTRICTS, ATLAS_STORAGE, atlasRooms, placeRooms, readAtlas, updateAtlas } from './learning-atlas-model.js';
import { mountLearningAtlas } from './learning-atlas-scene.js';

const $=(name)=>document.getElementById('atlas-'+name);
const el={
  count:$('count'),prev:$('prev'),next:$('next'),trail:$('trail'),sector:$('sector'),
  room:$('room'),objective:$('objective'),prereq:$('prereq'),enter:$('enter'),bookmark:$('bookmark'),
  rehearsal:$('rehearsal'),record:$('record'),resume:$('resume'),empty:$('empty'),status:$('status'),
  list:$('districts'),marks:$('bookmarks'),noBookmarks:$('no-bookmarks'),clear:$('clear'),
};
const rooms=atlasRooms(FIELD_STUDIES),positions=placeRooms(rooms);
const byId=new Map(positions.map((room)=>[room.id,room]));
const districts=new Map(DISTRICTS.map((district)=>[district.id,district]));
let storageFailed=false,saved;
try{saved=localStorage.getItem(ATLAS_STORAGE);}catch{storageFailed=true;}
let state=readAtlas(saved,rooms);
let selected=byId.has(location.hash.slice(1))?location.hash.slice(1):state.last??positions[0]?.id;
const announce=(message)=>{el.status.textContent=message;};
const scene=mountLearningAtlas(document.querySelector('.atlas-canvas'),(id)=>select(id));
const two=(number)=>String(number).padStart(2,'0');

function makeLink(room,text){
  const a=document.createElement('a');
  a.href='/'+room.file;a.dataset.open=room.id;a.textContent=text;
  return a;
}
function makePreview(room){
  const button=document.createElement('button');
  button.type='button';button.className='atlas-button';button.dataset.preview=room.id;
  const no=document.createElement('span');no.textContent=two(room.rank);
  button.append(no,document.createTextNode(room.title));
  return button;
}
function createList(){
  for(const district of DISTRICTS){
    const occupied=positions.filter(({area})=>area===district.id);
    if(!occupied.length)continue;
    const block=document.createElement('section');
    block.className='atlas-district';block.style.setProperty('--district',district.color);
    const heading=document.createElement('h3');
    heading.textContent=district.name;block.append(heading);
    const list=document.createElement('ul');
    list.className='atlas-room-list';
    for(const room of occupied){
      const row=document.createElement('li');
      const button=makePreview(room);
      const link=makeLink(room,'进入');
      link.className='atlas-button';link.setAttribute('aria-label','进入 '+room.title);
      row.append(button,link);list.append(row);
    }
    block.append(list);el.list.append(block);
  }
}
function persist(action,id) {
  state=updateAtlas(state,action,id,rooms);
  try {
    if(action==='clear')localStorage.removeItem(ATLAS_STORAGE);
    else localStorage.setItem(ATLAS_STORAGE,JSON.stringify(state));
    storageFailed=false;
  }catch{storageFailed=true;}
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
function records(room){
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
  el.noBookmarks.hidden=Boolean(state.bookmarks.length);
  el.marks.replaceChildren(...state.bookmarks.map((id)=>{
    const item=document.createElement('li'),favorite=byId.get(id);
    item.append(makeLink(favorite,favorite.title));return item;
  }));
}
function render({layout=false}={}){
  const room=byId.get(selected);
  el.count.textContent=rooms.length+' 个已登记场景';
  el.prev.disabled=el.next.disabled=positions.length<2;
  if(!room){
    el.room.textContent='暂未登记场景';
    el.objective.textContent='只有已登记并可发布的工作室会出现在图谱中。';
    el.enter.hidden=el.bookmark.hidden=el.rehearsal.hidden=true;
    scene.render({rooms:positions,selected,state,suggestions:el.trail.checked});
    return;
  }
  if(layout){
    const district=districts.get(room.area);
    el.sector.textContent=two(room.rank)+' / '+district.name;
    el.sector.style.color=district.color;
    el.room.textContent=room.title;el.objective.textContent=room.focus;
    el.enter.href='/'+room.file;el.enter.dataset.open=room.id;
    el.enter.setAttribute('aria-label','进入 '+room.title);
    renderPrerequisites(room);
  }
  for(const button of el.list.querySelectorAll('[data-preview]'))
    button.setAttribute('aria-pressed',String(button.dataset.preview===selected));
  records(room);
  scene.render({rooms:positions,selected,state,suggestions:el.trail.checked});
}
function select(id){
  if(!byId.has(id)||id===selected)return;
  selected=id;
  try{history.replaceState(null,'','#'+id);}catch{/* user can still navigate */}
  render({layout:true});
  announce('已预览 '+byId.get(id).title+'。未记录为打开。');
}
function step(direction){
  if(positions.length<2)return;
  const i=positions.findIndex(({id})=>id===selected);
  select(positions[(i+direction+positions.length)%positions.length].id);
}
el.prev.addEventListener('click',()=>step(-1));
el.next.addEventListener('click',()=>step(1));
el.prev.parentElement.addEventListener('keydown',(event)=>{
  if(event.target===el.trail||event.altKey||event.ctrlKey||event.metaKey)return;
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();step(event.key==='ArrowLeft'?-1:1);}
});
el.trail.addEventListener('change',()=>render());
el.bookmark.addEventListener('click',()=>{persist('bookmark',selected);render();announce(state.bookmarks.includes(selected)?'已收藏。':'已取消收藏。');});
el.rehearsal.addEventListener('click',()=>{persist('rehearsal',selected);render();announce(state.rehearsals.includes(selected)?'已自记排练，不是通过记录。':'已取消自记排练。');});
el.clear.addEventListener('click',()=>{persist('clear');render();announce('已清除本页图谱记录，不影响场景成绩。');});
document.addEventListener('click',(event)=>{
  const preview=event.target.closest?.('[data-preview]');
  if(preview)select(preview.dataset.preview);
  const open=event.target.closest?.('a[data-open]');
  if(open&&byId.has(open.dataset.open)&&!event.defaultPrevented){
    persist('opened',open.dataset.open);
    // Keep the current link in the DOM until the browser performs navigation.
  }
});
window.addEventListener('hashchange',()=>select(location.hash.slice(1)));
window.addEventListener('pageshow',(event)=>{
  if(!event.persisted)return;
  try{state=readAtlas(localStorage.getItem(ATLAS_STORAGE),rooms);}catch{storageFailed=true;}
  render({layout:true});
});
createList();render({layout:true});
