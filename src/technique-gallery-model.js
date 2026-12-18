const notes=a=>a.map(([at,midi,dur])=>({at,midi,dur}));
const series=(p,at,step)=>p.map((m,i)=>[at+i*step,m,step]);
export const FEATURES={answer:'较高声部以移高五度的动机开头作答',alberti:'低—高—中—高的分解和弦托住上方旋律',
  octave:'较低声部在低一八度复述动机开头',rests:'低音短起后休止，上方仍在运动',era:'只写“巴洛克”或“古典”，不指出音乐证据'};
export const MOVES={
  fuga:{title:'J. S. Bach · C 大调赋格 BWV 846',date:'《平均律键盘曲集》第一卷 · 1722 题页传统',
    source:'Nägeli 印本，Zentralbibliothek Zürich Mus 8002，印页 4，第一系统第 1–2 小节；Public Domain Mark',
    url:'https://www.e-rara.ch/zuz/content/pageview/9823137',record:'https://www.e-rara.ch/zuz/content/titleinfo/9823130',
    scope:'保留前两行听辨所需的中、高声部；第二小节后段进入的更低声部未抄录。',feature:'answer',beat:6,
    proof:'第 1 小节较低声部的 C4–D4–E4，在第 2 小节第 3 拍后半由较高声部以 G4–A4–B4 作答。起始轮廓与节奏相同，整体高五度。',
    low:notes([[.5,60,.5],[1,62,.5],[1.5,64,.5],[2,65,.75],[2.75,67,.125],[2.875,65,.125],[3,64,.5],[3.5,69,.5],[4,62,.5],[4.5,67,.75],
      [5.25,69,.25],[5.5,67,.25],[5.75,65,.25],[6,64,.25],[6.25,65,.25],[6.5,64,.25],[6.75,62,.25]]),
    high:notes(series([67,69,71],6.5,.5))},
  mozart:{title:'W. A. Mozart · C 大调奏鸣曲 K.545/I',date:'Allegro · 1788',
    source:'Mozarteum 数字版 Neue Mozart-Ausgabe IX/25/2，第 122 页第一系统第 1–2 小节；仅链接，不复用版面',
    url:'https://dme.mozarteum.at/DME/objs/ed/ucb20_197_122.jpg',record:'https://kv.mozarteum.at/en/work/sonata-in-c-for-clavier-6255',
    scope:'摘前两小节；省略力度、分句弧线与历史演奏细节。',feature:'alberti',beat:0,
    proof:'第 1 小节第 1 拍，左手 C4–G4–E4–G4 是低—高—中—高，同时右手拉住 C5；是这个位置的阿尔贝蒂低音，不是断代规则。',
    low:notes([...series([60,67,64,67,60,67,64,67],0,.5),...series([62,67,65,67,60,67,64,67],4,.5)]),
    high:notes([[0,72,2],[2,76,1],[3,79,1],[4,71,1.5],[5.5,72,.25],[5.75,74,.25],[6,72,1]])},
  clementi:{title:'Muzio Clementi · 小奏鸣曲 Op.36 No.1/I',date:'Spiritoso（所引印本）· 作品初版 1797',
    source:'Eastman / Sibley Music Library，G. Schirmer 10420，印页 3（PDF 第 3 页）第一系统第 1–2 小节；馆方标为公有领域',
    url:'https://urresearch.rochester.edu/fileDownloadForInstitutionalItem.action?itemFileId=26183&itemId=11491#page=3',record:'https://hdl.handle.net/1802/11819',
    scope:'摘前两小节；略去指法、连线与演奏法。',feature:'rests',beat:1,
    proof:'第 1 小节第 2 拍，左手 C3 的四分音结束后休止，右手继续 E5–C5。这个开头不是持续分解低音。此证据只描述所引谱段。',
    low:notes([[0,48,1],[4,48,1]]),high:notes([[0,72,1],[1,76,.5],[1.5,72,.5],[2,67,1],[3,67,1],[4,72,1],[5,76,.5],[5.5,72,.5],[6,67,1],[7,79,1]])},
  inventio:{title:'J. S. Bach · 第一首创意曲 BWV 772a（带三连音的修订亲笔）',date:'《创意曲与交响曲》· 1723 亲笔本',
    source:'Staatsbibliothek zu Berlin Mus.ms. Bach P 610，数字页 2［0002］第一系统第 1 小节；PDM 馆藏',
    url:'https://content.staatsbibliothek-berlin.de/dc/816856265-0002/full/full/0/default.jpg',record:'https://digital.staatsbibliothek-berlin.de/werkansicht?PPN=PPN816856265',
    scope:'只抄有证据的两个动机头 C–D–E–F；两处之后的三连音及其他声部内容省略，未抄处不是原谱休止。',feature:'octave',beat:2,
    proof:'第 1 小节第 3 拍内，左手从 C3–D3–E3–F3 重述右手 C4–D4–E4–F4。音程轮廓相同、低一八度，不是和弦低—高—中—高。',
    high:notes(series([60,62,64,65],.25,.25)),low:notes(series([48,50,52,53],2.25,.25)),beats:4},
};
export const LESSONS=[{title:'看答句和伴奏',moves:['fuga','mozart']},{title:'新的谱段，新的证据',moves:['clementi','inventio']}];
export const beatName=i=>'第 '+(Math.floor(i/4)+1)+' 小节第 '+(i%4+1)+' 拍';
export const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const pitchName=n=>names[n%12]+(Math.floor(n/12)-1);
export function assess(lesson,answers){
  const results=lesson.moves.map(id=>{
    const w=MOVES[id],a=answers[id]??{},feature=a.feature===w.feature,beat=a.beat===w.beat;
    return {id,feature,beat,passed:feature&&beat};
  });
  return {results,passed:results.every(r=>r.passed)};
}
export function events(id,voice='both',step=.59){
  const w=MOVES[id];
  return ['high','low'].filter(v=>voice==='both'||voice===v).flatMap(v=>w[v].map(n=>({...n,voice:v,when:n.at*step,length:n.dur*step,hz:440*2**((n.midi-69)/12)}))).sort((a,b)=>a.at-b.at);
}
