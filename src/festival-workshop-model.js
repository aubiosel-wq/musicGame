// Entirely fictional values and permission rules. This is not legal advice,
// a venue booking, a contract, or a transaction.
export const SLOT_MIN=20, SLOT_COUNT=9, START_MIN=14*60, BUDGET=1040;
const lock=Object.freeze;
const item=(id,data)=>lock({id,...data});
export const ROOMS=lock({
 river:item('river',{name:'河台主厅',fee:145,capacity:142,projection:true}),
 lane:item('lane',{name:'街角小厅',fee:75,capacity:64,projection:false}),
});
export const SHOWS=lock({
 trio:item('trio',{name:'弦光三重奏',fee:190,expected:54,length:2,setup:1,strike:0,crew:true,projection:false}),
 screen:item('screen',{name:'无声影像 × 配乐',fee:270,expected:92,length:2,setup:1,strike:1,crew:true,projection:true}),
 forum:item('forum',{name:'音乐家开放讲台',fee:130,expected:48,length:1,setup:0,strike:0,crew:false,projection:false}),
});
export const MEDIA=lock({
 none:item('none',{name:'无附加素材（只限现场）',fee:0,shows:lock(['trio','forum']),allow:lock(['room'])}),
 roomfilm:item('roomfilm',{name:'银幕包：仅现场版',fee:55,shows:lock(['screen']),allow:lock(['room'])}),
 streamfilm:item('streamfilm',{name:'银幕包：现场 + 直播',fee:105,shows:lock(['screen']),allow:lock(['room','stream'])}),
 rehearsalkit:item('rehearsalkit',{name:'内部版：只可排练',fee:25,shows:lock(['screen','trio']),allow:lock(['rehearsal'])}),
 roommusic:item('roommusic',{name:'委托现场片段',fee:40,shows:lock(['trio','forum']),allow:lock(['room'])}),
 streammusic:item('streammusic',{name:'委托现场 + 直播片段',fee:85,shows:lock(['trio','forum']),allow:lock(['room','stream'])}),
});
export const IDS=lock(Object.keys(SHOWS));
export function blankPlan(){
 return Object.fromEntries(IDS.map(id=>[id,{room:'',start:null,media:id==='screen'?'roomfilm':'none',stream:false,check:false}]));
}
export function stressPlan(){
 return {
 trio:{room:'river',start:2,media:'none',stream:true,check:false},
 screen:{room:'river',start:3,media:'rehearsalkit',stream:false,check:false},
 forum:{room:'lane',start:4,media:'none',stream:false,check:false},
 };
}
export function slotLabel(index){
 const minutes=START_MIN+index*SLOT_MIN;
 if(!Number.isFinite(minutes))return '—';
 return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
}
export function reservations(id,entry){
 const show=SHOWS[id];
 if(!show||!entry||!ROOMS[entry.room]||!Number.isInteger(entry.start))return null;
 return {id,room:entry.room,start:entry.start,end:entry.start+show.length,
  useFrom:entry.start-show.setup,useTo:entry.start+show.length+show.strike,crew:show.crew};
}
const overlap=(a,b)=>Math.max(a.useFrom,b.useFrom)<Math.min(a.useTo,b.useTo);
const issue=(code,ids,detail={})=>({code,ids,...detail});
export function costs(plan){
 const fees=IDS.reduce((v,k)=>v+SHOWS[k].fee,0);
 const venues=IDS.reduce((v,k)=>v+(ROOMS[plan?.[k]?.room]?.fee??0),0);
 const media=IDS.reduce((v,k)=>v+(MEDIA[plan?.[k]?.media]?.fee??0),0);
 const broadcast=IDS.reduce((v,k)=>v+(plan?.[k]?.stream?25:0),0);
 return {fees,venues,media,broadcast,total:fees+venues+media+broadcast,
 credit:BUDGET-fees-venues-media-broadcast};
}
export function validate(plan,phase='run'){
 const problems=[], rows=[];
 for(const id of IDS){
  const entry=plan?.[id],show=SHOWS[id],reserve=reservations(id,entry);
  if(!reserve){problems.push(issue('unscheduled',[id]));continue;}
  rows.push(reserve);
  const v=ROOMS[reserve.room];
  if(reserve.useFrom<0||reserve.useTo>SLOT_COUNT)problems.push(issue('boundary',[id],{from:reserve.useFrom,to:reserve.useTo}));
  if(show.expected>v.capacity)problems.push(issue('capacity',[id],{expected:show.expected,capacity:v.capacity}));
  if(show.projection&&!v.projection)problems.push(issue('projection',[id]));
  if(show.projection&&!entry.check)problems.push(issue('test',[id]));
  if(phase==='run'){
   const media=MEDIA[entry.media];
   if(!media||!media.shows.includes(id))problems.push(issue('media',[id]));
   else {
    if(!media.allow.includes('room'))problems.push(issue('room-scope',[id]));
    if(entry.stream&&!media.allow.includes('stream'))problems.push(issue('stream-scope',[id]));
   }
  }
 }
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j];
  if(overlap(a,b)){
   const info={from:Math.max(a.useFrom,b.useFrom),to:Math.min(a.useTo,b.useTo)};
   if(a.room===b.room)problems.push(issue('overlap',[a.id,b.id],info));
   if(a.crew&&b.crew)problems.push(issue('crew',[a.id,b.id],info));
  }
 }
 const budget=costs(plan);
 if(phase==='run'&&budget.credit<0)problems.push(issue('budget',[],{over:-budget.credit}));
 return {phase,problems,rows:rows.sort((a,b)=>a.useFrom-b.useFrom),budget,pass:!problems.length};
}
export function simulationEvents(report){
 return report.rows.flatMap(row=>{
  const blocked=report.problems.filter(p=>p.ids.includes(row.id)||(p.code==='budget'&&report.phase==='run'));
  const events=[];
  if(row.useFrom<row.start)events.push({at:row.useFrom,id:row.id,type:'setup',held:blocked.length>0});
  events.push({at:row.start,id:row.id,type:'show',held:blocked.length>0});
  if(row.end<row.useTo)events.push({at:row.end,id:row.id,type:'strike',held:blocked.length>0});
  return events;
 }).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
}
export function signature(plan){
 return JSON.stringify(IDS.map(id=>{const x=plan[id];return[x.room,x.start,x.media,x.stream,x.check];}));
}
