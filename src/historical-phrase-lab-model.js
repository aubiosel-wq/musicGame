const steps=[0,2,4,5,7,9,11];
const pc=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const noteMidi=(root,d)=>root+Math.floor(d/7)*12+steps[(d%7+7)%7];
export const noteName=m=>pc[(m%12+12)%12]+(Math.floor(m/12)-1);
export const midiHz=m=>440*2**((m-69)/12);
export const scoreLocation=i=>'第 '+(Math.floor(i/2)+1)+' 小节第 '+(i%2+1)+' 拍';
export const MODES=Object.freeze({
 literal:Object.freeze({name:'按谱面时值',part:.5}),
 mild:Object.freeze({name:'先长后短 · 58:42',part:.58}),
 clear:Object.freeze({name:'先长后短 · 66:34',part:.66})
});
export const OBSERVATIONS=Object.freeze({
 conjunct:'这里是相连的谱面等值级进八分音符组。',
 leap:'该拍的两个旋律音之间有跳进。',
 dotted:'该拍本来已经写成附点八分加十六分。',
 hold:'该拍写的是一个四分音符，不是两音。',
 rest:'该拍包含八分休止，不是连续发声的两音。',
 repeated:'该拍是相同音高重复，不是级进。',
 isolated:'这对是级进，但未连成本项目比较的连续四音组。'
});
export const SOURCES=Object.freeze({
 couperin:Object.freeze({title:'François Couperin · L’Art de toucher le clavecin · 1717 版',type:'一手材料',link:"https://fr.wikisource.org/wiki/Page:Couperin_-_L%27Art_de_toucher_le_clavecin_(1717).djvu/45",
  hint:'作者描述：有些连续级进的八分音符在谱上写成等值，但演奏中会形成长短。这里谈的是记写与演奏的差别。'}),
 baumont:Object.freeze({title:'Olivier Baumont · La Revue du Conservatoire · 2013',type:'现代阐释',link:'https://larevue.conservatoiredeparis.fr/index.php?id=608',
  hint:'现代研读提醒：旋律和伴奏要分开看；某些含跳进的旋律也可以有长短处理。不能把级进例子读成禁用跳进的通则。'}),
 realization:Object.freeze({title:'工作台音频 / 原创模拟',type:'实验产物',
  hint:'当前课堂中可重放的合成音频能说明操作改变了起音时间；它不是 18 世纪演奏的历史凭证。'})
});
const beat=(degrees,type='equal')=>Object.freeze({degrees:Object.freeze(degrees),type});
export const CASES=Object.freeze({
 guide:Object.freeze({id:'guide',title:'窗边练习',code:'WINDOW STUDY / 01',bpm:88,tonic:67,signature:'G 大调 · 2/4',
  score:Object.freeze([beat([0,1]),beat([2,3]),beat([4,7]),beat([6,5],'dotted'),beat([4],'hold'),beat([4,3]),beat([2,1]),beat([0,null],'rest')]),
  bass:Object.freeze([43,50,47,43])}),
 transfer:Object.freeze({id:'transfer',title:'回廊练习',code:'CORRIDOR STUDY / 02',bpm:108,tonic:65,signature:'F 大调 · 2/4',
  score:Object.freeze([beat([4,1]),beat([1,2]),beat([3,4],'dotted'),beat([3,2]),beat([1,0]),beat([0,0]),beat([1,2]),beat([3,4]),beat([5,null],'rest'),beat([6,7])]),
  bass:Object.freeze([41,46,41,46,48])})
});
const degreeStep=(a,b)=>Number.isInteger(a)&&Number.isInteger(b)&&Math.abs(a-b)===1;
const stepPair=c=>c?.type==='equal'&&degreeStep(c.degrees[0],c.degrees[1]);
export function identify(lesson,i){
 const cell=lesson.score[i];
 if(!cell)return null;
 if(cell.type==='dotted'||cell.type==='hold'||cell.type==='rest')return cell.type;
 const [a,b]=cell.degrees;
 if(a===b)return 'repeated';
 if(!degreeStep(a,b))return 'leap';
 const prev=lesson.score[i-1],next=lesson.score[i+1];
 return (stepPair(prev)&&degreeStep(prev.degrees[1],a))||(stepPair(next)&&degreeStep(b,next.degrees[0]))?'conjunct':'isolated';
}
export function writtenPhrase(lesson,i){
 const c=lesson.score[i];if(!c)return '';
 const n=c.degrees.map(d=>d==null?'休止':noteName(noteMidi(lesson.tonic,d)));
 if(c.type==='hold')return n[0]+' · 四分音符';
 if(c.type==='dotted')return n[0]+' · 附点八分 / '+n[1]+' · 十六分';
 return n[0]+' · 八分 / '+n[1]+' · 八分';
}
export function compile(lesson,annotations={},only=null){
 if(only!==null&&!lesson.score[only])return {bpm:lesson.bpm,beats:0,events:[]};
 const cells=only===null?lesson.score.map((_,i)=>i):[only],events=[];
 for(const i of cells){
  const c=lesson.score[i],offset=only===null?i:0;
  const set=Object.hasOwn(MODES,annotations?.[i])?MODES[annotations[i]]:MODES.literal;
  const part=c.type==='dotted'?.75:c.type==='equal'?set.part:c.type==='rest'?.5:1;
  for(const [n,d]of c.degrees.entries()){
   if(d===null)continue;
   events.push({cell:i,layer:'upper',beat:offset+(n===0?0:part),length:n===0?part:1-part,midi:noteMidi(lesson.tonic,d)});
  }
  if((only!==null||i%2===0)&&lesson.bass[Math.floor(i/2)]!=null){
   events.push({cell:i,layer:'bass',beat:offset,length:only===null?2:1,midi:lesson.bass[Math.floor(i/2)]});
  }
 }
 return {bpm:lesson.bpm,beats:cells.length,events:events.sort((a,b)=>a.beat-b.beat)};
}
export function gradeEvidence(lesson,annotations,notes){
 const checks={scope:false,support:false},issues=[];
 for(const kind of ['support','scope']){
  const item=notes?.[kind];
  if(!item||!Number.isInteger(item.i)||!lesson.score[item.i]){
   issues.push({kind,code:'missing',text:'请选择具体小节与拍，再保存证据卡。'});continue;
  }
  const type=identify(lesson,item.i),at=scoreLocation(item.i);
  if(item.source!=='couperin'){issues.push({kind,code:'source',text:at+'：此处要把可观察事实与指定一手材料相连。合成录音或现代释读不是这份史料。'});continue;}
  if(type!==item.observed){issues.push({kind,code:'observation',text:at+'：所选观察与谱面记写不符。'});continue;}
  if((kind==='support')!==(type==='conjunct')){issues.push({kind,code:'scope',text:at+'：所选片段与卡片的用途不符；区分例证与史料尚不能直接证明的情形。'});continue;}
  if(kind==='support'&&!['mild','clear'].includes(annotations?.[item.i])){
   issues.push({kind,code:'contrast',text:at+'：请在这处加一版可听的长短实验，再与原谱版做对照。两种比例都接受。'});continue;
  }
  checks[kind]=true;
 }
 return {pass:checks.support&&checks.scope,checks,issues};
}
