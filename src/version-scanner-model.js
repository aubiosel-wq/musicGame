export const SOURCES={
  berlin:{name:'柏林 · 1722 巴赫亲笔本',holder:'Staatsbibliothek zu Berlin · Mus.ms. Bach P 415',date:'题页 1722',site:'https://digital.staatsbibliothek-berlin.de/werkansicht/?PPN=PPN813072077',rights:'柏林数字馆藏：Public Domain Mark 1.0',policy:'https://staatsbibliothek-berlin.de/de/digitalisierte-sammlungen',pages:{
    late:{label:'f. 3r（图像 0005）· 第一系统',url:'https://content.staatsbibliothek-berlin.de/dc/813072077-0005/full/full/0/default.jpg'},
    early:{label:'f. 2v（图像 0004）· 第二、三系统',url:'https://content.staatsbibliothek-berlin.de/dc/813072077-0004/full/full/0/default.jpg'},
  }},
  zurich:{name:'苏黎世 · Nägeli 早期印本',holder:'Zentralbibliothek Zürich · Mus 8002',date:'馆藏著录 [1800]',site:'https://www.e-rara.ch/zuz/content/titleinfo/9800013',rights:'e-rara：Public Domain Mark；复用请标注来源',policy:'https://www.e-rara.ch/zuz/content/titleinfo/9823130',pages:{
    late:{label:'印页 3（9823136）· 第一、二系统',url:'https://www.e-rara.ch/zuz/content/pageview/9823136'},
  }},
  yale:{name:'耶鲁 · 为 W. F. Bach 编的键盘笔记',holder:'Beinecke Library, Yale · Music Deposit 31',date:'扉页 1720 年开始编写',site:'https://collections.library.yale.edu/manifests/10991080',rights:'馆方开放阅览，具体影像有一般权利提示；此处仅链接',policy:'https://library.yale.edu/policies/reuse',pages:{
    early:{label:'fol. 14r（10991109）· 第三系统及下方圈出的补入',url:'https://collections.library.yale.edu/iiif/2/10991109/full/full/0/default.jpg'},
  }},
};
export const WORKS={846:'BWV 846 · C 大调前奏曲及其早期材料',847:'BWV 847 · C 小调前奏曲',942:'BWV 942 · C 大调小前奏曲'};
export const OBS={insertion:'对齐的两小节之间，这份文献多写了一整小节',shorthand:'这份文献在相应处用成组和弦二分音符简记，不是逐音展开',missing:'另一份文献在这一格也写了同一完整小节',tempo:'原件记录了特定录音的速度差异'};
const bass=(bar,midi,name)=>({bar,midi,name});
const form=(bar,form)=>({bar,form});
export const CASES=[
  {id:'late',title:'多出的一小节',sources:['berlin','zurich'],task:'找出哪一个证本在两段共有材料之间多出完整小节，在对齐台标出那一格。',scope:'本段只抄出每小节首次低音；分解织体、节奏与演奏法均省略。数字分别是各证本自行计数。',work:'846',attest:'zurich',slot:2,observation:'insertion',
   rows:{berlin:[bass(21,41,'F2'),bass(22,42,'F♯2'),null,bass(23,44,'A♭2'),bass(24,43,'G2')],
    zurich:[bass(21,41,'F2'),bass(22,42,'F♯2'),bass(23,43,'G2'),bass(24,44,'A♭2'),bass(25,43,'G2')]},
   proof:'巴赫亲笔本第 22 小节的 F♯2 后直接是第 23 小节的 A♭2。Nägeli 印本在它们之间有一小节以 G2 开始，因此其第 24 小节才对应亲笔本第 23 小节。只断定这份印本包含该小节，不归因于某位编辑。'},
  {id:'early',title:'逐音与简记的分岔',sources:['yale','berlin'],task:'在开头另一段，找到对照中首次出现柱状和弦二分音符简记（不逐音展开）的格。辨认文献和证据类型，不要凭听觉猜。',scope:'本段只复绘记谱形态：谱上横向展开 vs 分列二分音符音组。符头竖向排布是示意，不是音高、时值转写或可照奏的谱。耶鲁小节号按计入圈出补写的顺序。',work:'846',attest:'yale',slot:3,observation:'shorthand',
   rows:{yale:[form(4,'arp'),form(5,'arp'),form(6,'arp'),form(7,'stack'),form(8,'stack')],
     berlin:[form(4,'arp'),form(5,'arp'),form(6,'arp'),form(7,'arp'),form(8,'arp')]},
   proof:'耶鲁 fol. 14r 第三系统下方圈出的补入（计作第 7 小节）是紧凑的二分音符和弦音组，后面的格也继续简记。柏林 f. 2v 的对应位置仍逐音写出分解音型。证据是记谱方式，不代表应把和弦同时弹响。'},
];
export function classify(c,answer){
  const work=answer.work===c.work,source=answer.source===c.attest,slot=answer.slot===c.slot,observation=answer.observation===c.observation;
  return {work,source,slot,observation,passed:work&&source&&slot&&observation};
}
export const hz=m=>440*2**((m-69)/12);
export function sonify(c,source){
  return (c.rows[source]??[]).filter(r=>r?.midi!=null).map(({midi,bar},i)=>({at:i*.69,dur:.54,hz:hz(midi),midi,bar}));
}
