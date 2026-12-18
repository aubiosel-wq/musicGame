import {openSpecialistPaths} from './atlas-specialist-paths.js';

export function mountSpecialistPanel(availableRooms){
 const el=id=>document.getElementById('atlas-specialist-'+id);
 const select=el('select'),goal=el('aim'),links=el('links'),shell=el('panel');
 if(!shell||!select||!goal||!links)return;
 const lanes=openSpecialistPaths(availableRooms),byRoom=new Map(availableRooms.map(x=>[x.id,x]));
 if(!lanes.length){shell.hidden=true;return;}
 const lanesById=new Map(lanes.map(x=>[x.id,x]));
 for(const {id,title,rooms} of lanes){
  const opt=document.createElement('option');opt.value=id;opt.textContent=id+' · '+title+'（'+rooms.length+'）';select.append(opt);
 }
 function render(){
  const lane=lanesById.get(select.value);
  goal.textContent=lane?.aim??'选择一个专业方向，查看已经开放的试点；无需先修成绩。';
  links.hidden=!lane;
  links.replaceChildren(...(lane?.rooms??[]).map(({id,focus})=>{
   const room=byRoom.get(id),li=document.createElement('li'),preview=document.createElement('button'),a=document.createElement('a'),p=document.createElement('p');
   preview.type='button';preview.className='atlas-button';preview.dataset.preview=id;preview.dataset.specialistPreview='true';
   preview.textContent='预览 '+room.title;
   a.href='/'+room.file;a.className='atlas-button';a.dataset.open=id;
   a.textContent='进入';a.setAttribute('aria-label','进入 '+room.title+'（专业试点）');
   p.textContent=focus;
   li.append(preview,a,p);return li;
  }));
 }
 select.addEventListener('change',render);render();
}
