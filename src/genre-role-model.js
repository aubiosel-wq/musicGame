// M418: original, silent comparison dossiers; source pages are references only.
// Keep the instrument name, the performing function and the reach of evidence separate.
const gagaku='https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/naritachi/';
const traditional='https://www2.ntj.jac.go.jp/dglib/contents/learn/edc29/';
const reference=(label,href)=>({label,href});
const sources={
  gakuso:reference('日本艺术文化振兴会 · 箏的奏法与角色',gagaku+'gakki/ge3.html'),
  kangen:reference('日本艺术文化振兴会 · 管絃编制与合奏分工',gagaku+'kangen/ka1.html'),
  placement:reference('日本艺术文化振兴会 · 管絃舞台布局',gagaku+'kangen/ka2.html'),
  voice:reference('日本艺术文化振兴会 · 声的表现／《笹の露》',traditional+'shiru/shikumi/senritsu/koe/index.html'),
  excerpt:reference('日本艺术文化振兴会 · 三曲《笹の露》演出节选题注',traditional+'tanoshimu/ensou/iroiro/sankyoku/index.html'),
  saiba:reference('日本艺术文化振兴会 · 歌谣与伴奏／催馬楽',gagaku+'gakki/na3.html'),
};
const option=(id,label)=>({id,label});
const panel=(title,text,sources)=>({title,text,sources});
const deepFreeze=(value)=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    for(const child of Object.values(value))deepFreeze(child);
    Object.freeze(value);
  }
  return value;
};
export const ROLE_STATIONS=deepFreeze([
  {id:'context',label:'名称与位置'},
  {id:'role',label:'表演角色'},
  {id:'boundary',label:'证据边界'},
]);
export const ROLE_CASES=deepFreeze({
  guide:{
    id:'guide',title:'导练：两份「箏」材料',
    prompt:'从 A、B 两台读取名称和分工，把一张判断牌放到每个工位。一般布局、整曲说明、特定演出节选不是同一种证据。',
    panels:[
      panel('A · 雅乐管絃','资料把管絃使用的箏称为乐箏（楽箏）。它与琵琶勾勒器乐合奏的拍节。现代管絃常见布局从前往后依次为打乐、弦乐、管乐，但会随场合改变。',[sources.gakuso,sources.kangen,sources.placement]),
      panel('B · 三曲《笹の露》','《三曲实演》的节选题注列有三絃、箏和尺八。另一页《声的表现》说手事是歌段之间的纯器乐间奏，并区分该页画面里的地歌三味线弹唱和整曲里另有的箏手弹唱段。',[sources.voice,sources.excerpt]),
    ],
    options:{
      context:[
        option('same-body','A、B 写作「箏」，可当作同一件乐箏，通用同一个舞台位置。'),
        option('local-identity','A 可标乐箏与常见弦乐中排；B 只按其题注标「箏」，不照搬 A 的器型与座位。'),
        option('no-position','A、B 的任何舞台位置都无法讨论。'),
      ],
      role:[
        option('beat-vs-interlude','A 的箏为合奏勾勒拍节；B 整曲的箏手另有弹唱段，手事本身是纯器乐间奏。'),
        option('same-profile','A、B 的箏只做同一件事：为整曲勾勒拍节，绝不进入弹唱角色。'),
        option('always-sings','B 整曲提到箏手弹唱，说明它在手事中也一直弹唱。'),
      ],
      boundary:[
        option('exact-chair','用 A 的一般舞台图填出 B 节选中箏手的确切座位。'),
        option('same-edition','有同名乐器与节选的出演名单，就能确定实际谱版。'),
        option('scope-hold','确认资料的具名角色；B 的确切座位、采用的谱版与片中弹唱秒点留待核实。'),
      ],
    },
  },
  transfer:{
    id:'transfer',title:'换卷：同为乐箏，中心转到哪里？',
    prompt:'仍是雅乐，这次 B 换成催馬楽。分别判断「名称保留」「节奏手法保留」和「舞台布局能否直接搬用」。',
    panels:[
      panel('A · 管絃的器乐合奏','管絃资料将箏列在弦乐组。它与琵琶协作勾勒拍节；说明图给出管絃常见的三排布局，不是每场的座次记录。',[sources.kangen,sources.placement]),
      panel('B · 催馬楽（さいばら）','名称页将管絃和催馬楽所用的箏都称为乐箏。歌谣资料以歌唱为中心，乐器伴奏；催馬楽的箏用和弦明确节奏，主唱边唱边打笏拍子。',[sources.gakuso,sources.saiba]),
    ],
    options:{
      context:[
        option('new-body','舞台中心换成主唱，B 的箏就不能再按资料称为乐箏。'),
        option('same-unit','A、B 都叫乐箏，所以可断定两场用了同一件实物。'),
        option('same-gakuso','两种编制资料都把这种箏称作乐箏；同名不认定同一件实物。'),
      ],
      role:[
        option('rhythm-vanishes','B 转以歌唱为中心，箏就不再明确节奏。'),
        option('rhythm-in-vocal','B 仍由箏以和弦明确节奏，但合奏任务是衬托歌唱，不是让箏成为主唱。'),
        option('same-center','A、B 的箏都能明确节奏，所以两者的演出中心必然相同。'),
      ],
      boundary:[
        option('seating-hold','可确认 B 的伴奏和主唱分工；不能从 A 的常见三排图推出 B 的实际座位。'),
        option('same-seating','有同名乐箏就把 A 的打、弦、管三排座位照搬给 B。'),
        option('absent-without-map','没有 B 的座位图，便不能确认任何伴奏分工。'),
      ],
    },
  },
});
const answer=deepFreeze({
  guide:{
    context:['local-identity','正确。先在 A 读取乐箏和一般布局；B 的出演题注只够确认登记的「箏」。','别用共享的「箏」字转借器型和座位，也别抹掉 A 已记载的常见布局。'],
    role:['beat-vs-interlude','正确。A 说器乐合奏中的拍节；B 同时有弹唱段与无歌手事，两者不能并为一种角色。','比较的是 A 的合奏分工与 B 的整曲分段。箏手能在曲中弹唱，不等于手事里有人声。'],
    boundary:['scope-hold','正确。来源有明确的角色描述，未给出这些对应到此节选的座位、谱版或秒点。','一般布局和出演名单不能证明某一场的座位、用谱或具体入点；把这些留作未核。'],
  },
  transfer:{
    context:['same-gakuso','正确。来源用同一个名称描述两种场合所用的箏；没有给两场演出匹配具体实物。','中心改变不要求更换器种名称；名称一致也不表示同一件实物。'],
    role:['rhythm-in-vocal','正确。节奏作用没有消失，但催馬楽把器乐放在歌唱的支持位置。','把「奏什么」和「为谁服务」分开。换为以歌唱为中心时，箏仍以和弦明确节奏。'],
    boundary:['seating-hold','正确。B 的角色有专门文字证据，A 的布置不是 B 的场次记录。','不要把 A 的舞台布局照搬到 B，也不要因为看不到座位就否认已写明的伴奏。'],
  },
});
const stationIds=ROLE_STATIONS.map(({id})=>id);
const owns=(obj,key)=>typeof key==='string'&&Object.hasOwn(obj,key);
const optionsFor=(caseId,stationId)=>owns(ROLE_CASES,caseId)&&owns(ROLE_CASES[caseId].options,stationId)
  ? ROLE_CASES[caseId].options[stationId] : null;
const allowed=(caseId,stationId,optionId)=>typeof optionId==='string'&&
  !!optionsFor(caseId,stationId)?.some(({id})=>id===optionId);
const draftShape=(draft)=>{
  if(!draft||typeof draft!=='object'||!([Object.prototype,null].includes(Object.getPrototypeOf(draft))))return false;
  return Reflect.ownKeys(draft).length===stationIds.length&&stationIds.every(id=>Object.hasOwn(draft,id));
};
export function newRoleDraft(){
  return Object.fromEntries(stationIds.map(id=>[id,null]));
}
export function setRoleSlot(caseId,draft,stationId,optionId){
  if(!owns(ROLE_CASES,caseId)||!stationIds.includes(stationId)||
    (optionId!==null&&!allowed(caseId,stationId,optionId)))return draft;
  const clean=draftShape(draft)
    ? Object.fromEntries(stationIds.map(id=>[id,allowed(caseId,id,draft[id])?draft[id]:null]))
    : newRoleDraft();
  clean[stationId]=optionId;
  return clean;
}
export function gradeRoleDraft(caseId,draft){
  const knownCase=owns(answer,caseId), shape=draftShape(draft);
  let ready=knownCase&&shape;
  const checks=Object.fromEntries(stationIds.map(id=>{
    const picked=shape&&allowed(caseId,id,draft[id]);
    ready&&=picked;
    const rule=knownCase?answer[caseId][id]:null;
    const ok=!!(picked&&draft[id]===rule[0]);
    const feedback=!knownCase?'档案卷不可用。':picked?rule[ok?1:2]:'先为这个工位放一张判断牌。';
    return [id,{ok,feedback}];
  }));
  return {ready,passed:ready&&stationIds.every(id=>checks[id].ok),checks};
}
