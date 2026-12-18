const define = (id,label,short,color,range) => Object.freeze({ id,label,short,color,range:Object.freeze(range) });
export const SECTIONS=Object.freeze([
  define('violin','小提琴','Vn','#f3c294',[55,91]),
  define('flute','长笛','Fl','#a6d8ff',[60,93]),
  define('viola','中提琴','Va','#ccb9ee',[48,77]),
  define('cello','大提琴','Vc','#aee3c6',[36,67]),
]);
export const PANS=Object.freeze([-.78,-.26,.26,.78]);
export const SHIFT=Object.freeze([-12,0,12]);
export const ROW_LOSS=Object.freeze([0,2,4]);
const frozenSetup=(rows)=>Object.freeze(rows.map(([seat,row,level,shift])=>Object.freeze({seat,row,level,shift})));
const phrase=(data)=>Object.freeze(data.map((track)=>Object.freeze(track)));
export const BRIEFS=Object.freeze({
  guided:Object.freeze({
    title:'晨曲 · 小提琴主奏',lead:0,tempo:104,
    goal:'让小提琴旋律清楚，中提琴承接内声部，大提琴留住低音；让长笛回应来自另一侧。移座、移八度和推子都会改变可听结果。',
    hint:'相同推子下，后排稍轻。主奏离中线不远，伴奏两侧展开；移低大提琴后，再比较小提琴与长笛的同音。',
    notes:phrase([[67,69,71,72,74,72,71,67],[72,null,74,null,76,74,null,72],[55,59,60,59,57,60,59,55],[43,43,48,48,45,45,43,43]]),
    initial:frozenSetup([[1,1,-14,-12],[1,1,-7,0],[2,0,-11,12],[3,2,-20,12]]),
    example:frozenSetup([[1,0,-8,0],[3,1,-15,0],[0,1,-14,0],[2,1,-14,0]]),
  }),
  transfer:Object.freeze({
    title:'晚风 · 长笛主奏',lead:1,tempo:116,
    goal:'主奏换成长笛，保持中心感；把大提琴放到后排并避免与主奏共用同一列。其余同样要清楚、可奏、不过度抢占主旋律。',
    hint:null,
    notes:phrase([[72,74,null,71,72,null,74,72],[76,74,72,71,69,71,72,74],[57,60,60,59,55,57,60,59],[45,45,48,48,43,43,45,43]]),
    initial:frozenSetup([[2,0,-8,0],[2,1,-16,-12],[3,0,-10,12],[2,0,-19,12]]),
  }),
});
const NOTE=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const noteName=(n)=>NOTE[n%12]+(Math.floor(n/12)-1);
export const pitchHz=(n)=>440*2**((n-69)/12);
export const dbGain=(db)=>10**(db/20);
export const effectiveDb=({level,row})=>level-ROW_LOSS[row];
export const posName=({seat,row})=>['左外','左内','右内','右外'][seat]+' / '+['前排','中排','后排'][row];
export const setupFor=(brief)=>brief.initial.map((s)=>({...s}));
export const shifted=(brief,index,shift)=>brief.notes[index].map((pitch)=>pitch===null?null:pitch+shift);
const notesOnly=(track)=>track.filter((note)=>note!==null);
export function gradeStage(brief,setup) {
  if (!Array.isArray(setup)||setup.length!==4||setup.some(({seat,row,level,shift}={})=>
    !Number.isInteger(seat)||seat<0||seat>3||!Number.isInteger(row)||row<0||row>2||
    !Number.isFinite(level)||level< -24||level> -6||!SHIFT.includes(shift))) {
    return {passed:false,checks:[{id:'input',pass:false,label:'四个声部都要有有效的位置、音区和推子'}]};
  }
  const checks=[];
  const add=(id,pass,label,detail='')=>checks.push({id,pass,label,detail});
  const lead=brief.lead, leadSeat=setup[lead];
  const tracks=setup.map(({shift},i)=>shifted(brief,i,shift));
  const levels=setup.map(effectiveDb);
  const group=setup.map((_,i)=>i).filter((i)=>i!==lead);
  const outOfRange=tracks.flatMap((track,i)=> {
    const [min,max]=SECTIONS[i].range;
    return notesOnly(track).some((note)=>note<min||note>max) ? [SECTIONS[i].label] : [];
  });
  add('ranges',!outOfRange.length,'声部处于本关可奏音域',outOfRange.join('、'));
  const seats=setup.map(({seat,row})=>seat+':'+row);
  add('chairs',new Set(seats).size===4,'四组不占用同一座位');
  add('center',[1,2].includes(leadSeat.seat)&&leadSeat.row<2,'主奏靠近中线且不在后排');
  const sides=group.map((i)=>PANS[setup[i].seat]);
  add('width',Math.min(...sides)<=-.26&&Math.max(...sides)>=.26&&Math.max(...sides)-Math.min(...sides)>=1,
    '支撑声部跨左右声场','两侧至少一组，不能全部挤在中间两列。');
  const leads=notesOnly(tracks[lead]);
  const bass=notesOnly(tracks[3]),viola=notesOnly(tracks[2]);
  add('register',Math.max(...bass)<=Math.min(...viola)-3&&Math.min(...leads)>=Math.min(...viola)+7,
    '低音、内声部与旋律有可辨别的音区',
    '大提琴全句应低于中提琴，主奏最低音比内声部最低音至少高纯五度。');
  const otherFloor=group.every((i)=>levels[i]>=-22);
  add('support',otherFloor,'伴奏不被压到听不清','支撑声部有效电平不得低于 −22 dB。');
  const clashes=[];
  const margins=leads.map(()=>0);
  let heard=0;
  for(const [step,pitch] of tracks[lead].entries()){
    if(pitch===null)continue;
    const playing=group.filter((i)=>tracks[i][step]!==null);
    const energy=playing.reduce((sum,i)=>sum+10**(levels[i]/10),0);
    margins[heard++]=energy ? levels[lead]-10*Math.log10(energy) : Infinity;
    for(const i of playing){
      const close=Math.abs(tracks[i][step]-pitch)<=2;
      const centeredTogether=Math.abs(PANS[setup[i].seat]-PANS[leadSeat.seat])<.53;
      if(close&&centeredTogether&&levels[lead]-levels[i]<10)clashes.push(i);
    }
  }
  const clearBeats=margins.filter((n)=>n>=2.5).length;
  add('balance',levels[lead]>=-12&&clearBeats>=Math.ceil(margins.length*.75),
    '多数主奏瞬间比合成伴奏更突出',clearBeats+'/'+margins.length+' 段达到 2.5 dB；主奏有效电平还需达到 −12 dB。');
  add('masking',clashes.length<=1,'避免近同音、近位置的叠加',
    [...new Set(clashes)].map((i)=>SECTIONS[i].label).join('、')||'未检测到近同音的近位遮蔽。');
  if(lead===1)add('rear',setup[3].row===2&&setup[3].seat!==leadSeat.seat,'大提琴在后排另一列');
  return {passed:checks.every(({pass})=>pass),checks,levels};
}
