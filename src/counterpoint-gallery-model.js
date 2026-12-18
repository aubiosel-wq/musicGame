// Bounded classroom exercise after Open Music Theory, "Composing a second-species counterpoint".
// https://openmusictheory.github.io/secondSpecies.html
// Openings, final octaves, and one dissonant passing tone are mission constraints,
// not a definition of contrapuntal artistry or of every historical school.
export const BEAT = .58;
export const INTERVALS = Object.freeze(['纯一度','小二度','大二度','小三度','大三度','纯四度','三全音','纯五度','小六度','大六度','小七度','大七度']);
const CONS = new Set([0,3,4,7,8,9]);
const PERFECT = new Set([0,7]);
const MAJOR = new Set([0,2,4,5,7,9,11]);
const modal = (n) => ((n%12)+12)%12;
const data = (id, title, key, tonic, cantus, spellings) => Object.freeze({
  id,title,key,tonic,cantus:Object.freeze(cantus),
  spellings:Object.freeze(spellings),
});
const NAT = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const STUDY = data('lantern','灯廊的两条路径','C 大调',48,[48,50,52,50,48],NAT);
export const TRANSFERS = Object.freeze([
  data('iris','虹膜展廊','D 大调',50,[50,54,55,52,50],['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']),
  data('glass','玻璃回廊','G 大调',43,[43,47,45,42,43],NAT),
  data('jade','翡翠密室','F 大调',53,[53,55,57,55,53],NAT),
  data('cinder','余烬长桥','E♭ 大调',51,[51,55,56,53,51],NAT),
]);

export function noteName(midi, item=STUDY) {
  return item.spellings[modal(midi)] + (Math.floor(midi / 12) - 1);
}

export function noteChoices(item) {
  const minimum=Math.min(...item.cantus)-2;
  const maximum=item.tonic+19;
  return Array.from({length:maximum-minimum+1},(_,i)=>i+minimum).filter(n=>MAJOR.has(modal(n-item.tonic)));
}

export function countSlots(item) { return item.cantus.length*2-1; }
export function cantusAt(item,index) { return item.cantus[Math.floor(index/2)]; }
export function isStrong(index) { return index%2===0; }
export function isConsonant(semitones) { return semitones>=0&&CONS.has(modal(semitones)); }
export function intervalName(semitones) {
  if(semitones===0)return '纯一度';
  if(semitones===12)return '纯八度';
  return (semitones<0?'反向 ':'')+(Math.abs(semitones)>12?'复音程 · ': '')+INTERVALS[modal(Math.abs(semitones))];
}
const isNote=(n)=>Number.isInteger(n);
const step=(n)=>Math.abs(n)===1||Math.abs(n)===2;
function sameMotion(a,b){return a!==0&&b!==0&&Math.sign(a)===Math.sign(b);}

export function assessCounterpoint(item,line) {
  const count=countSlots(item), last=count-1;
  const notes=Array.from({length:count},(_,i)=>isNote(line?.[i])?line[i]:null);
  const allowed=new Set(noteChoices(item)), problems=[], passing=[];
  const report=(code,index,related)=>problems.push({code,index,...(related===undefined?{}:{related})});
  for(let i=0;i<count;i++){
    const n=notes[i], cantus=cantusAt(item,i);
    if(n===null){report('blank',i);continue;}
    if(!allowed.has(n)){report('out-of-range',i);continue;}
    const interval=n-cantus;
    if(interval<=0){report('crossing',i);continue;}
    if(i===0&&interval!==7&&interval!==12)report('opening',i);
    if(i===last&&interval!==12)report('final-octave',i);
    if(i===last&&notes[i-1]!==null){
      const top=n-notes[i-1], low=cantus-cantusAt(item,i-1);
      if(!step(top)||!sameMotion(top,-low))report('cadence',i,i-1);
    }
    if(i>0&&notes[i-1]!==null&&Math.abs(n-notes[i-1])>7)report('large-leap',i,i-1);
    if(isStrong(i)){
      if(!isConsonant(interval))report('strong',i);
      if(i>=2&&notes[i-2]!==null){
        const precedingCantus=cantusAt(item,i-2), preceding=notes[i-2]-precedingCantus;
        if(preceding>0&&modal(preceding)===modal(interval)&&PERFECT.has(modal(interval))&&
          sameMotion(n-notes[i-2],cantus-precedingCantus))report('parallel',i,i-2);
      }
    }else if(!isConsonant(interval)&&notes[i-1]!==null&&notes[i+1]!==null){
      const previous=notes[i-1]-cantusAt(item,i-1), next=notes[i+1]-cantusAt(item,i+1);
      const into=n-notes[i-1], out=notes[i+1]-n;
      if(previous>0&&next>0&&isConsonant(previous)&&isConsonant(next)&&step(into)&&step(out)&&sameMotion(into,out)){
        passing.push(i);
      }else report('weak',i,i-1);
    }
  }
  const filled=notes.every(isNote);
  if(filled&&!passing.length)report('missing-passing',null);
  return { pass:filled&&!problems.length, filled, problems, passing };
}

export function playbackPlan(item,line,part='both',seconds=BEAT) {
  if(!['cantus','upper','both'].includes(part))throw new RangeError('Unknown part');
  const count=countSlots(item), events=[];
  if(part!=='upper')item.cantus.forEach((midi,i)=>events.push({midi,beat:i*2,beats:2,part:'cantus'}));
  if(part!=='cantus')for(let i=0;i<count;i++){
    if(isNote(line?.[i]))events.push({midi:line[i],beat:i,beats:i===count-1?2:1,part:'upper'});
  }
  return { events:events.sort((a,b)=>a.beat-b.beat), step:seconds, duration:(count+1)*seconds };
}

export function transferQueue(random=Math.random) {
  const values=TRANSFERS.slice();
  for(let i=values.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [values[i],values[j]]=[values[j],values[i]];
  }
  return values;
}
