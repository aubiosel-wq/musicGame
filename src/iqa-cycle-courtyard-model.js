export const COUNT=16;
export const KINDS=Object.freeze(['','dum','tak','ornament']);
const pattern=(id,title,arabic,name,dum,tak,bg)=>Object.freeze({
 id,title,arabic,name,bg,dum:Object.freeze(dum),tak:Object.freeze(tak),
});
export const PATTERNS=Object.freeze({
 masmudi:pattern('masmudi','Masmudi Kabir','مصمودي كبير','大马斯穆迪',[0,2,8],[6,12,14],'ochre'),
 wahda:pattern('wahda','Wahda Kabira','وحدة كبيرة','瓦赫达大周期',[0,8],[3,6,12],'lapis'),
});
export const CHOICES=Object.freeze(Object.keys(PATTERNS));
export const EMPTY=()=>Array(COUNT).fill('');
const exact=n=>Number.isInteger(n)&&n>=0&&n<COUNT;
export function skeleton(p){
 const strokes=EMPTY();for(const n of p.dum)strokes[n]='dum';for(const n of p.tak)strokes[n]='tak';return strokes;
}
export const FORMS=Object.freeze([
 Object.freeze({id:'wind',title:'回廊回声',tempo:84,cycles:3,p:'masmudi',add:Object.freeze([3,11])}),
 Object.freeze({id:'shade',title:'长窗下的驻留',tempo:93,cycles:3,p:'wahda',add:Object.freeze([5,13,15])}),
 Object.freeze({id:'court',title:'灯下试奏',tempo:93,cycles:3,p:'masmudi',add:Object.freeze([7,13])}),
 Object.freeze({id:'archive',title:'侧席排练',tempo:84,cycles:3,p:'wahda',add:Object.freeze([1,9,11])}),
]);
export function orderTrials(random=Math.random){
 const out=[1,2,3,0];
 for(let i=out.length-1;i>0;i--){const n=Math.floor(random()*(i+1));[out[i],out[n]]=[out[n],out[i]];}
 return out;
}
export function projected(p,extra=[]){
 const score=skeleton(p);for(const at of extra)if(exact(at)&&score[at]==='')score[at]='ornament';
 return score;
}
export function setMark(seq,at,mark){
 if(!exact(at)||!KINDS.includes(mark))return null;
 const out=Array.from({length:COUNT},(_,i)=>KINDS.includes(seq?.[i])?seq[i]:'');
 out[at]=mark;return out;
}
export function remapOne(strokes,at){
 if(!exact(at))return null;
 return setMark(strokes,at,KINDS[(KINDS.indexOf(strokes?.[at])+1)%KINDS.length]);
}
export function grade(p,draft,markChoice,decorated=true){
 const want=skeleton(p),bad=[];
 if(!Array.isArray(draft)||draft.length!==COUNT)bad.push({type:'length'});
 const extras=[];
 for(let i=0;i<COUNT;i++){
  const a=draft?.[i],w=want[i];
  if(!KINDS.includes(a)){bad.push({type:'invalid',i});continue;}
  if(w&&a!==w)bad.push({type:'wrong-anchor',i});
  if(!w&&a==='ornament')extras.push(i);
  if(!w&&(a==='dum'||a==='tak'))bad.push({type:'new-anchor',i});
 }
 if((decorated&&extras.length>3)||(!decorated&&extras.length))bad.push({type:'ornaments',count:extras.length});
 if(markChoice!==p.id)bad.push({type:'identity'});
 return {pass:bad.length===0,issues:bad,extras};
}
export function transport(strokes,tempo,cycles=2,{count=4}={}){
 if(!Array.isArray(strokes)||strokes.length!==COUNT||Array.from(strokes).some(s=>!KINDS.includes(s)))return null;
 if(!Number.isFinite(tempo)||tempo<60||tempo>144||!Number.isInteger(cycles)||cycles<1||cycles>4)return null;
 if(!Number.isInteger(count)||count<0||count>8)return null;
 const step=30/tempo,duration=(cycles*COUNT+count)*step,events=[];
 for(let i=0;i<count;i+=2)events.push({when:i*step,mark:'click',i:i-count,cycle:-1});
 for(let c=0;c<cycles;c++)for(let at=0;at<COUNT;at++){
  const mark=strokes[at];if(mark)events.push({when:(c*COUNT+at+count)*step,mark,i:at,cycle:c});
 }
 return {events,duration,step,count,cycles};
}
