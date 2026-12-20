// Authored MusicGame rehearsal frame. Not extracted from a commercial score.
// part, sounding window, clef, written-to-concert transpose, player name/label.
// Ranges deliberately represent this composition's safe lesson window only.
const f=Object.freeze;
const c=(sign,line)=>f({sign,line});
const g=c('G',2), bass=c('F',4), alto=c('C',3), perc=c('percussion',null);
const t=(diatonic,chromatic,octaveChange=0)=>f({diatonic,chromatic,octaveChange});
const same=t(0,0), bb=t(-1,-2), horn=t(-4,-7), octaveBass=t(0,0,-1);
const chair=(id,name,shortName,family,clef,transpose,keyFifths,range,gain,pan)=>f({
  id,name,shortName,family,clef,transpose,keyFifths,range:range?f(range):null,gain,pan,
});

export const ORCHESTRA_SEATS=f([
  chair('P01','Flute 1','Fl. 1','woodwinds',g,same,0,[60,84],.15,-.46),
  chair('P02','Flute 2','Fl. 2','woodwinds',g,same,0,[60,84],.12,-.34),
  chair('P03','Oboe 1','Ob. 1','woodwinds',g,same,0,[58,81],.15,-.22),
  chair('P04','Oboe 2','Ob. 2','woodwinds',g,same,0,[58,81],.12,-.12),
  chair('P05','Clarinet 1 in B♭','Cl. 1','woodwinds',g,bb,2,[50,83],.15,.10),
  chair('P06','Clarinet 2 in B♭','Cl. 2','woodwinds',g,bb,2,[50,83],.12,.20),
  chair('P07','Bassoon 1','Bsn. 1','woodwinds',bass,same,0,[37,70],.12,.30),
  chair('P08','Bassoon 2','Bsn. 2','woodwinds',bass,same,0,[37,70],.11,.42),
  chair('P09','Horn 1 in F','Hn. 1','brass',g,horn,0,[46,72],.15,-.47),
  chair('P10','Horn 2 in F','Hn. 2','brass',g,horn,0,[46,72],.13,-.35),
  chair('P11','Trumpet 1 in B♭','Tpt. 1','brass',g,bb,2,[56,79],.13,-.19),
  chair('P12','Trumpet 2 in B♭','Tpt. 2','brass',g,bb,2,[56,79],.15,-.02),
  chair('P13','Tenor Trombone 1','Tbn. 1','brass',bass,same,0,[40,65],.12,.15),
  chair('P14','Tenor Trombone 2','Tbn. 2','brass',bass,same,0,[40,65],.12,.24),
  chair('P15','Bass Trombone','B. Tbn.','brass',bass,same,0,[35,62],.12,.34),
  chair('P16','Tuba','Tba.','brass',bass,same,0,[28,60],.11,.47),
  chair('P17','Timpani','Timp.','percussion',bass,same,0,[43,48],.14,.03),
  chair('P18','Suspended Cymbal','Sus. Cym.','percussion',perc,same,0,null,.09,.31),
  chair('P19','Violin I','Vln. I','strings',g,same,0,[55,88],.15,-.40),
  chair('P20','Violin II','Vln. II','strings',g,same,0,[55,86],.12,-.25),
  chair('P21','Viola','Vla.','strings',alto,same,0,[48,76],.12,.05),
  chair('P22','Cello','Vc.','strings',bass,same,0,[36,64],.13,.27),
  chair('P23','Double Bass','Cb.','strings',bass,octaveBass,0,[28,60],.12,.42),
]);

export const LEAD_IDS=f(['P01','P03','P05','P19']);
export const SUPPORT_IDS=f({
  woodwinds:f(['P06','P02']),
  brass:f(['P14','P10']),
  strings:f(['P21','P20']),
});
export const FAMILIES=f(['woodwinds','brass','percussion','strings']);
export const MOTIONS=f(['held','pulse']);

// Fixed per-chair support anchors exist outside all possible same-seat roles.
// The four foreground candidates only receive these notes in original lead rests.
const frames=(rows)=>f(rows.map(([partId,bars,offset,length,degree,center])=>f({
  partId,bars:f(bars),offset,length,degree,center,
})));
export const ORCHESTRA_FRAME=frames([
  ['P01',[7],2,1,2,74],
  ['P02',[1],7,1,2,72],
  ['P03',[2],2,1,2,67],
  ['P04',[1,5,9,13],3,2,1,64],
  ['P05',[10],3,1,2,60],
  ['P06',[2],7,1,2,58],
  ['P07',[2,6,10,14],2,2,0,48],
  ['P08',[0,4,8,12],0,2,2,46],
  ['P10',[4],7,1,1,63],
  ['P11',[7,11,14],4,2,2,69],
  ['P13',[3,7,11,15],6,2,0,52],
  ['P14',[5],7,1,2,53],
  ['P15',[4,8,12],0,4,0,45],
  ['P16',[7,11,15],4,4,0,38],
  ['P19',[9],3,1,2,64],
  ['P20',[6],7,1,1,65],
  ['P21',[7],7,1,2,58],
]);
