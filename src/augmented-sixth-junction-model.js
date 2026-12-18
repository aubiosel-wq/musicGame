// Original classroom realizations. No score, textbook examples or recordings are embedded.
export const SOURCES=Object.freeze({
  omt:'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_%28Gotham_et_al.%29/05%3A_Chromaticism/5.03%3A_Augmented_Sixth_Chords',
  mit:'https://ocw.mit.edu/courses/21m-302-harmony-and-counterpoint-ii-spring-2005/7ed29de4b4bf5b28f449b041f83e83b9_overofelechrharm.pdf#page=2',
  minnesota:'https://www.d.umn.edu/~jrubin1/JHR%20Theory%20Augmented%206.htm',
});
const freeze=Object.freeze;
export const FAMILIES=freeze(['italian','french','german']);
export const ROUTES=freeze(['direct','cad64']);
export const COLUMNS=freeze(['aug','bridge','dominant']);
export const VOICES=freeze(['bass','tenor','alto','soprano']);
const NAMES=freeze({C:0,D:2,E:4,F:5,G:7,A:9,B:11});
const ACC=freeze({'':0,'♭':-1,'♯':1,'♮':0});
const aliases=freeze({'#':'♯',b:'♭','♮':''});
const mod12=n=>((n%12)+12)%12;
const frequency=n=>440*2**((n-69)/12);

function makeCase(id,key,times,ranges){
  return freeze({id,key,mode:'minor',bpm:null,times:freeze(times),seconds:times.at(-1),
    ranges:freeze(Object.fromEntries(VOICES.map((voice,i)=>[voice,freeze(ranges[i])]))),columns:COLUMNS,voices:VOICES});
}
export const CASES=freeze({
  guide:makeCase('guide','C小调',[0,.86,1.59,2.70],[[40,52],[45,65],[49,67],[59,79]]),
  transfer:makeCase('transfer','F小调',[0,.74,1.62,2.84],[[44,55],[50,69],[57,73],[64,84]]),
});
const DEGREES=new Map([
  [CASES.guide,freeze({one:'C',two:'D',flat3:'E♭',sharp4:'F♯',five:'G',flat6:'A♭',seven:'B',lowAug:'A♭2',highAug:'F♯4',lowV:'G2',highV:'G4'})],
  [CASES.transfer,freeze({one:'F',two:'G',flat3:'A♭',sharp4:'B',five:'C',flat6:'D♭',seven:'E',lowAug:'D♭3',highAug:'B4',lowV:'C3',highV:'C5'})],
]);
function spec(c){
  if(!DEGREES.has(c))throw new RangeError('Choose an original augmented-sixth study');
  return DEGREES.get(c);
}
export function publicMeta(c){spec(c);return c;}
const blank=()=>Object.fromEntries(VOICES.map(v=>[v,null]));
export const draft=()=>({family:null,route:null,aug:blank(),bridge:blank(),dominant:blank()});
export function parseNote(input){
  if(typeof input!=='string')return null;
  const matched=/^([A-G])([♯♭♮#b]?)([0-8])$/u.exec(input.trim());
  if(!matched)return null;
  const [,letter,raw,txt]=matched;
  const accidental=aliases[raw]??raw, octave=Number(txt), spelling=letter+accidental;
  return {note:spelling+txt, midi:(octave+1)*12+NAMES[letter]+ACC[accidental], spelling};
}
function maySound(c,v,n){
  return !!n&&n.midi>=c.ranges[v][0]&&n.midi<=c.ranges[v][1];
}
const shelves=new Map();
export function pitchOptions(c,voice){
  spec(c);
  if(!VOICES.includes(voice))throw new RangeError('Choose a written voice');
  if(!shelves.has(c))shelves.set(c,new Map());
  const cache=shelves.get(c);
  if(!cache.has(voice)){
    const notes=[];
    for(let o=0;o<=8;o++)for(const l of Object.keys(NAMES))for(const a of ['', '♭','♯']){
      const n=parseNote(l+a+o);
      if(maySound(c,voice,n))notes.push(freeze({note:n.note,midi:n.midi}));
    }
    cache.set(voice,freeze(notes.sort((a,b)=>a.midi-b.midi||a.note.localeCompare(b.note))));
  }
  return cache.get(voice);
}
function collectionFor(d,family){
  return [d.flat6,d.sharp4,d.one,{italian:d.one,french:d.two,german:d.flat3}[family]];
}
const dominantFor=d=>[d.five,d.seven,d.two,d.five];
const bridgeFor=d=>[d.five,d.one,d.flat3,d.five];
const sameBag=(left,right)=>left.length===right.length && [...left].sort().every((n,i)=>n===[...right].sort()[i]);
function fifthsBetween(a,b,from,to){
  const reports=[];
  for(let j=0;j<VOICES.length-1;j++)for(let k=j+1;k<VOICES.length;k++){
    const low=VOICES[j],high=VOICES[k],aa=a[low],ab=a[high],ba=b[low],bb=b[high];
    if(!aa||!ab||!ba||!bb)continue;
    const intervalBefore=ab.midi-aa.midi,intervalAfter=bb.midi-ba.midi;
    const motion=[ba.midi-aa.midi,bb.midi-ab.midi];
    if(intervalBefore>0&&intervalAfter>0&&mod12(intervalBefore)===7&&mod12(intervalAfter)===7&&motion[0]*motion[1]>0)
      reports.push({pair:[low,high],from,to,intervalBefore,intervalAfter,motion});
  }
  return reports;
}

export function grade(c,fill){
  const d=spec(c),model=fill??{};
  const checks={complete:true,spelling:true,voicing:true,family:true,outer:true,route:true,inside:true,fifths:true};
  const issues=[];
  function issue(check,code,column=null,voice,pair){
    checks[check]=false;
    issues.push({code,column,...(voice===undefined?{}:{voice}),...(pair===undefined?{}:{pair})});
  }
  const family=FAMILIES.includes(model.family)?model.family:null;
  if(!family)issue('family','choose-family');
  const route=ROUTES.includes(model.route)?model.route:null;
  if(!route)issue('route','choose-route');
  if(family&&route&&route!==(family==='german'?'cad64':'direct'))issue('route','classroom-route');
  const required=route==='cad64'||(route===null&&family==='german')?COLUMNS:['aug','dominant'];
  // A written middle column is not silently discarded in a direct exercise submission.
  if(route==='direct'&&VOICES.some(v=>model.bridge?.[v]!=null&&model.bridge[v]!==''))issue('route','classroom-route','bridge');
  const frames=Object.fromEntries(COLUMNS.map(id=>[id,blank()]));
  const collections={
    aug:family?collectionFor(d,family):[d.one,d.two,d.flat3,d.sharp4,d.flat6],
    bridge:bridgeFor(d),dominant:dominantFor(d),
  };
  for(const col of required){
    const expected=collections[col],midis=new Set(expected.map(s=>mod12(parseNote(s+'4').midi)));
    for(const v of VOICES){
      const raw=model[col]?.[v];
      if(raw==null||raw===''){issue('complete','missing-note',col,v);continue;}
      const n=parseNote(raw);
      if(!n){issue('spelling','invalid-note',col,v);continue;}
      frames[col][v]=n;
      if(!maySound(c,v,n))issue('voicing','voice-range',col,v);
      // Same sounding class but wrong written degree is a spelling failure, not an acoustic judgement.
      if(midis.has(mod12(n.midi))&&!expected.includes(n.spelling))issue('spelling','enharmonic-spelling',col,v);
    }
    for(let i=1;i<VOICES.length;i++){
      const prev=VOICES[i-1],v=VOICES[i],a=frames[col][prev],b=frames[col][v];
      if(!a||!b)continue;
      if(a.midi>=b.midi)issue('voicing','voice-crossing',col,v,[prev,v]);
      if(i>=2&&b.midi-a.midi>12)issue('voicing','upper-spacing',col,v,[prev,v]);
    }
  }
  const {aug,bridge,dominant}=frames;
  const fully=f=>VOICES.every(v=>f[v]!==null);
  const pcs=f=>VOICES.map(v=>f[v].spelling);
  if(family&&fully(aug)&&!sameBag(pcs(aug),collections.aug))issue('family','wrong-family','aug');
  if(required.includes('bridge')&&fully(bridge)&&!sameBag(pcs(bridge),collections.bridge))
    issue('route','cadential-structure','bridge');
  if(fully(dominant)&&!sameBag(pcs(dominant),collections.dominant))issue('inside','inside-resolution','dominant');
  const starts={bass:d.lowAug,soprano:d.highAug},stops={bass:d.lowV,soprano:d.highV};
  for(const v of Object.keys(starts)){
    if(aug[v]&&aug[v].note!==starts[v])issue('outer','outer-source','aug',v);
    const first=required.includes('bridge')?bridge:dominant;
    const col=required.includes('bridge')?'bridge':'dominant';
    if(first[v]&&(first[v].note!==stops[v]||(aug[v]&&first[v].midi-aug[v].midi!==(v==='bass'?-1:1))))
      issue('outer','outer-resolution',col,v);
    if(col==='bridge'&&dominant[v]&&dominant[v].note!==stops[v])issue('outer','outer-resolution','dominant',v);
  }
  const inner=['tenor','alto'];
  if(family==='italian'&&inner.every(v=>aug[v]&&dominant[v])){
    for(const v of inner){
      const a=aug[v],b=dominant[v],step=b.midi-a.midi;
      if(a.spelling!==d.one||!((b.spelling===d.seven&&step===-1)||(b.spelling===d.two&&step===2)))
        issue('inside','inside-resolution','dominant',v);
    }
  }else if((family==='french'||family==='german')&&inner.every(v=>aug[v]&&dominant[v])){
    for(const v of inner){
      const a=aug[v],b=dominant[v],step=b.midi-a.midi;
      if(family==='french'){
        if(!((a.spelling===d.one&&b.spelling===d.seven&&step===-1)||(a.spelling===d.two&&b.note===a.note)))
          issue('inside','inside-resolution','dominant',v);
      }else{
        if(!((a.spelling===d.one&&b.spelling===d.seven&&step===-1)||(a.spelling===d.flat3&&b.spelling===d.two&&step===-1)))
          issue('inside','inside-resolution','dominant',v);
        if(required.includes('bridge')&&bridge[v]&&bridge[v].note!==a.note)
          issue('inside','inside-resolution','bridge',v);
      }
    }
  }
  const directFifths=fifthsBetween(aug,dominant,'aug','dominant');
  const fifths=required.includes('bridge')?
    [...fifthsBetween(aug,bridge,'aug','bridge'),...fifthsBetween(bridge,dominant,'bridge','dominant')]:directFifths;
  for(const e of fifths)issue('fifths','parallel-fifths',e.to,undefined,e.pair);
  return {pass:Object.values(checks).every(Boolean),checks,issues,analysis:{fifths,directFifths}};
}

export function auditionPlan(c,fill,{mode='written',voices=VOICES}={}){
  spec(c);
  if(!['written','direct-compare'].includes(mode)||!Array.isArray(voices)||voices.some(v=>!VOICES.includes(v)))
    throw new RangeError('Choose written or direct comparison and valid voices');
  const d=fill??{};
  const direct=mode==='direct-compare'||d.route==='direct';
  const columns=[d.aug,direct?d.dominant:d.bridge,d.dominant];
  const events=[];
  for(const v of VOICES.filter(v=>voices.includes(v))){
    let last=null;
    for(const [i,col] of columns.entries()){
      const n=parseNote(col?.[v]);
      if(!maySound(c,v,n)){last=null;continue;}
      const start=c.times[i],end=c.times[i+1];
      // Equality is both exact spelling and register. A true held voice has only one source onset.
      if(last&&last.end===start&&last.note===n.note)last.end=end;
      else {
        last={voice:v,start,end,hz:frequency(n.midi),midi:n.midi,kind:'tone',note:n.note};
        events.push(last);
      }
    }
  }
  events.sort((a,b)=>a.start-b.start||VOICES.indexOf(a.voice)-VOICES.indexOf(b.voice));
  return {seconds:c.seconds,events};
}
