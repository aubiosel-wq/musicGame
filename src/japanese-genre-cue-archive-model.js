// Original authored examples. No item is an archival score, transcription, or recorded performance.
export const GENRES=Object.freeze({g:'雅乐 · 管絃',j:'地歌 · 手事物切片'});
export const TAGS=Object.freeze({rest:'明确记有休止',unknown:'来源缺损 · 不得推定有声或无声',infer:'本地推定 · 不是谱写原文'});
export const VOICES=Object.freeze({reed:'篳篥／龙笛的旋律角色（合成代表）',wrap:'笙的包围声层（抽象合成）',frame:'乐琵琶／乐箏的拍节短拨（合成代表）',
 song:'歌的中性合成占位',sangen:'地歌三絃模型',koto:'装饰性箏模型',inference:'推定层（只有单独开启才发声）'});
export const hz=p=>440*2**((p-69)/12);
const freeze=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
const w=(id,genre,at,lane,text,tag,clip=null)=>({id,genre,at,lane,text,tag,clip});
export const CASES=freeze({
 guide:{id:'guide',name:'第一组 · 窗前两窗',
  g:{title:'管絃角色试片 · 遥光',size:12,unit:.39,need:[2,7],start:[1,2],end:[7,8],pulses:[0,4,8],
   reed:[[0,2.8,72],[3,1.85,74],[5,2.8,77],[8,3.78,74]],wrap:[60,62,69],frame:[48,50,47],seed:[2,5],marks:[1,4]},
  j:{title:'地歌角色试片 · 窗沿水滴',size:14,unit:.33,span:[4,10],seed:[2,7],
   song:[[0,1.45,67],[1.8,2.1,69],[4,1.85,72],[6,1.4,69],[8,1.65,67],[10,1.85,65],[12,1.8,67]],
   sangen:[[0,1.1,55],[2,.6,57],[4,.72,60],[5.2,.65,62],[6.5,.73,60],[8,.81,57],[9,.65,55],[10.4,.7,60],[12,.85,55]],
   koto:[[1.12,.6,74],[3.18,.8,76],[4.72,.5,76],[5.65,.66,77],[7.43,.66,74],[9.4,.55,77],[11,.66,72],[13,.66,71]]},
  exhibits:[
   w('g1','g',0,'笙模拟层','这份原创工单明记：「第 0 格保留休止，笙模拟层不要起声」。','rest'),
   w('g2','g',10,'单独打点附页','原练习副页边缘不可读。只有第 10 格的位置提示，记号是空白纸缺失，不是一个休止符。','unknown'),
   w('j3','j',8,'箏的可选回声','已知拨弦有“隔一格回应”的本地示意。这里另做一条可撤回的应答；它没有写在现有谱上。','infer',[8.28,.58,79]),
  ],
 },
 transfer:{id:'transfer',name:'第二组 · 远岸新切片',
  g:{title:'管絃角色试片 · 桥侧',size:14,unit:.31,need:[5,10],start:[4,5],end:[10,11],pulses:[1,6,11],
   reed:[[0,1.85,67],[2,2.85,69],[5,3.8,74],[9,2.85,72],[12,1.8,69]],wrap:[55,57,64],frame:[45,47,50],seed:[1,6],marks:[0,5,10]},
  j:{title:'地歌角色试片 · 转角',size:16,unit:.29,span:[6,12],seed:[4,9],
   song:[[0,1.7,65],[2,1.83,67],[4,1.77,70],[6,1.72,72],[8,1.75,69],[10,1.77,70],[12,1.82,67],[14,1.75,65]],
   sangen:[[0,.85,53],[2.1,.9,55],[4,.9,58],[6,.76,57],[7.3,.8,60],[8.4,.68,62],[9.6,.83,60],[10.8,.78,57],[12,.86,55],[14,.75,53]],
   koto:[[1.2,.7,70],[3.4,.65,74],[5.2,.55,70],[6.6,.6,74],[7.9,.6,77],[9,.57,76],[10.25,.6,74],[11.4,.52,72],[13,.55,70],[15.15,.55,72]]},
  exhibits:[
   w('g3','g',9,'节拍层的可选回声','只从这一份练习已知短拨，做一条不与原证据混同的局部补充，用来检验层次。稿上未写这一音。','infer',[9.38,.5,55]),
   w('j2','j',14,'箏装饰附页','这一格只有残缺的页框，装饰附页无法判读。现有三絃或歌声继续也不能证明附页写了什么。','unknown'),
   w('j1','j',8,'歌声层','这一份原创提示逐格写有「休」；第 8 格是歌的明确休止，仍有已知器乐。','rest'),
  ],
 },
});
const band=(p,size)=>Array.isArray(p)&&p.length===2&&p.every(t=>Number.isInteger(t)&&t>=0&&t<=size)&&p[1]>p[0]?p:null;
const equal=(a,b)=>a?.length===b.length&&a.every((x,i)=>x===b[i]);
export function read(c,d){
 const g=band(d.g?.band,c.g.size),j=band(d.j?.band,c.j.size),m=d.g?.marks??[];
 const overlap=Boolean(g&&g[0]>=c.g.start[0]&&g[0]<=c.g.start[1]&&g[1]>=c.g.end[0]&&g[1]<=c.g.end[1]&&g[0]<=c.g.need[0]&&g[1]>=c.g.need[1]);
 const pulse=equal([...m].sort((a,b)=>a-b),c.g.pulses);
 const curtain=Boolean(j&&equal(j,c.j.span));
 const proof=c.exhibits.map(x=>({id:x.id,pass:d.tags?.[x.id]===x.tag}));
 return {pass:overlap&&pulse&&curtain&&proof.every(x=>x.pass),overlap,pulse,curtain,proof};
}
export function initial(c){
 return {g:{band:[...c.g.seed],marks:[...c.g.marks]},j:{band:[...c.j.seed]},tags:{}};
}
export function moveBand(d,edge,t,size){
 if(!['a','b'].includes(edge)||!Number.isInteger(t))return [...d];
 const at=Math.max(0,Math.min(size,t));
 return edge==='a'?[Math.min(at,d[1]-1),d[1]]:[d[0],Math.max(at,d[0]+1)];
}
export function toggle(marks,at,size){
 if(!Number.isInteger(at)||at<0||at>=size)return [...marks];
 return marks.includes(at)?marks.filter(x=>x!==at):[...marks,at].sort((a,b)=>a-b);
}
export const overlap=(a,b,c,d)=>a<d&&c<b;
function spanSegments(a,b,gate){
 if(!gate||!overlap(a,b,...gate))return [[a,b]];
 return [[a,Math.min(b,gate[0])],[Math.max(a,gate[1]),b]].filter(([s,e])=>e>s+1e-9);
}
export const STEMS={g:['reed','wrap','frame','inference'],j:['song','sangen','koto','inference']};
export function audioPlan(c,genre,d,{mode='draft',scope='all',hypothesis=false}={}){
 const g=c[genre],events=[];
 const put=(voice,pitch,on,off)=>{
  if((scope==='all'||voice===scope)&&off>on)events.push({voice,pitch,on:on*g.unit,off:Math.min(g.size,off)*g.unit,tick:on});
 };
 const add=(v,arr)=>{for(const [at,len,p] of arr)put(v,p,at,at+len);};
 if(genre==='g'){
  add('reed',g.reed);
  const layer=mode==='reference'?g.need:band(d.g?.band,g.size);
  if(layer)for(const p of g.wrap)put('wrap',p,...layer);
  const marks=mode==='reference'?g.pulses:d.g?.marks??[];
  for(const t of [...new Set(marks)].filter(t=>Number.isInteger(t)&&t>=0&&t<g.size))put('frame',g.frame[t%g.frame.length],t,t+.46);
 }else{
  add('sangen',g.sangen);add('koto',g.koto);
  const gate=mode==='reference'?g.span:band(d.j?.band,g.size);
  for(const [on,len,p] of g.song)for(const [at,to] of spanSegments(on,on+len,gate))put('song',p,at,to);
 }
 // A known rest is realized by layer design. An unavailable source never gets its own oscillator.
 // Only the labeled local counterfactual can add audio; it does not change the immutable evidence version.
 if(mode!=='reference'&&hypothesis)for(const x of c.exhibits){
  if(x.genre===genre&&x.tag==='infer'&&d.tags?.[x.id]==='infer'){
   const [at,dur,p]=x.clip;put('inference',p,at,at+dur);
  }
 }
 return {events:events.sort((a,b)=>a.on-b.on),duration:g.size*g.unit,unit:g.unit};
}
