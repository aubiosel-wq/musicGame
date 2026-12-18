const SCALE=[0,2,4,5,7,9,11];
const NAMES={C:['C','D','E','F','G','A','B'],G:['G','A','B','C','D','E','F♯'],F:['F','G','A','B♭','C','D','E']};
export const CASES=[
 {name:'水晶拱桥',key:'C',root:60,bass:[62,60],beats:4,unit:4,prepare:2,resolve:2,bpm:102,voice:'triangle'},
 {name:'雾中拱廊',key:'G',root:55,bass:[60,62],beats:3,unit:4,prepare:2,resolve:2,bpm:84,voice:'sine'},
 {name:'晨光回声',key:'F',root:53,bass:[58,57],beats:2,unit:2,prepare:1,resolve:1,bpm:74,voice:'triangle'},
];
const fromDegree=(c,n)=>c.root+12*Math.floor(n/7)+SCALE[(n%7+7)%7];
export function degree(c,midi){
 for(let i=-14;i<=21;i++)if(fromDegree(c,i)===midi)return i;
 return null;
}
export function note(c,midi){
 if(!Number.isInteger(midi))return '未填写';
 const k=degree(c,midi);return k===null?'非本调音名':NAMES[c.key][(k%7+7)%7]+(Math.floor(midi/12)-1);
}
export function pool(c){
 const start=Math.min(...c.bass);
 for(let n=0;n<21;n++)if(fromDegree(c,n)>start)return Array.from({length:8},(_,j)=>fromDegree(c,n+j));
 return [];
}
export const blank=()=>({notes:[null,null,null],tie:false});
export function sanitize(c,s){
 const legal=pool(c);return {notes:Array.from({length:3},(_,i)=>legal.includes(s?.notes?.[i])?s.notes[i]:null),tie:s?.tie===true};
}
const consonance=new Set([3,4,7,8,9,12]),resolutionFor={5:[3,4],10:[8,9],11:[8,9]};
export function label(n){
 return ({0:'纯一度',1:'小二度',2:'大二度',3:'小三度',4:'大三度',5:'纯四度',6:'增四／减五度',7:'纯五度',8:'小六度',9:'大六度',10:'小七度',11:'大七度',12:'纯八度',13:'小九度',14:'大九度'})[n]??(n===null?'未填写':n<0?'声部交叉':'超出本练习的单音程范围');
}
export function grade(c,s){
 const {notes:[p,d,r],tie}=sanitize(c,s),[a,b]=c.bass;
 const intervals=[p===null?null:p-a,d===null?null:d-b,r===null?null:r-b];
 const prep=consonance.has(intervals[0]),linked=tie&&p!==null&&p===d;
 const pair=resolutionFor[intervals[1]],accent=Array.isArray(pair);
 const down=d!==null&&r!==null&&degree(c,d)-degree(c,r)===1&&[1,2].includes(d-r);
 const end=Boolean(pair?.includes(intervals[2]))&&down;
 return {pass:prep&&linked&&accent&&end,prep,linked,accent,down,end,intervals,kind:accent?(intervals[1]===5?'4–3':'7–6'):null};
}
export function positions(c){return [c.prepare,c.beats,c.beats+c.resolve];}
export function length(c){return c.beats*2;}
export function take(c,s,mode='draft'){
 const {notes:[p,d,r],tie}=sanitize(c,s),[t0,t1,t2]=positions(c),end=length(c);
 const n=(voice,midi,beat,until)=>({voice,midi,beat,until,hz:440*2**((midi-69)/12),type:voice==='bass'?'sine':c.voice});
 const low=[n('bass',c.bass[0],0,t1),n('bass',c.bass[1],t1,end)];
 if(mode==='bass')return low;
 const high=[],merge=p!==null&&p===d&&(mode==='tied'||(mode==='draft'&&tie));
 if(p!==null)high.push(n('upper',p,t0,merge?t2:t1));
 if(!merge&&d!==null)high.push(n('upper',d,t1,t2));
 if(r!==null)high.push(n('upper',r,t2,end));
 return [...low,...high].sort((a,b)=>a.beat-b.beat||(a.voice==='bass'?-1:1));
}
