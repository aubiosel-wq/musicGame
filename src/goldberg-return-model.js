import sources from './goldberg-return-media.json' with {type:'json'};
const freeze = Object.freeze;
export const TAKES = freeze({
  open: freeze({id:'open', title:'开场 · Aria', symbol:'A', total:sources.sources.open.durationMs/1000, tint:'#f0bd78'}),
  return: freeze({id:'return', title:'回归 · Aria da capo', symbol:'B', total:sources.sources.return.durationMs/1000, tint:'#9fe1d9'})
});
export const TAKE_IDS = freeze(Object.keys(TAKES));
const track = (take, round, marks) => {
  const id=take+'-'+round, clip=sources.clips[id];
  const keys=clip.anchors.map(ms=>marks.indexOf(ms));
  if(keys.some(i=>i<0)||clip.from>=marks[0]||clip.to<=marks.at(-1))throw new RangeError(id+' invalid source ledger');
  return freeze({id:take,round,from:clip.from,to:clip.to,marks:freeze(marks),keys:freeze(keys),
    asset:'./assets/goldberg-return/'+id+'.flac'});
};
export const ROUNDS = freeze({
  guide: freeze({
    id:'guide', number:'01', title:'对齐开头', loc:'第 1 小节第 1 拍 → 第 2 小节第 1 拍',
    cue:'先找第一击（高音 G、低音 G），再找下一小节换成高音 A、低音 F♯ 的落点。选点后可以从该点前一点试听。',
    score:freeze(['m. 1 · 拍 1 / G5 ＋ G3','m. 2 · 拍 1 / A5 ＋ F♯3']),
    tracks:freeze({
      open:track('open','guide',[1780,3300,4520,5780,6160]),
      return:track('return','guide',[380,1920,3480,4740,5180])
    })
  }),
  cadence: freeze({
    id:'cadence', number:'02', title:'迁移到末尾终止', loc:'第 32 小节第 1 拍 → 第 32 小节第 3 拍',
    cue:'这是另一处谱位。先找末小节落在低音 G3 的第一拍，再找落低一个八度的 G2 第三拍。不要沿用开头的游标。',
    score:freeze(['m. 32 · 拍 1 / 低音 G3','m. 32 · 拍 3 / 低音 G2']),
    tracks:freeze({
      open:track('open','cadence',[291060,291460,292320,293040,294740]),
      return:track('return','cadence',[156420,156820,157760,158180,159960])
    })
  })
});
export const blankPins = () => ({open:[null,null],return:[null,null]});
export const msText = ms => (ms/1000).toFixed(2)+' 秒';
export function placePin(round, pins, take, endpoint, mark) {
  if(!TAKE_IDS.includes(take)||![0,1].includes(endpoint)
      ||!Number.isInteger(mark)||!round.tracks[take].marks[mark])return pins;
  return {...pins, [take]:pins[take].map((p,i)=>i===endpoint?freeze({round:round.id,take,mark}):p)};
}
export function checkRound(round,pins){
  const check={},span={},issues=[];
  for(const id of TAKE_IDS){
    const pair=pins?.[id]||[],t=round.tracks[id];
    check[id]=[0,1].map(i=>pair[i]?.round===round.id&&pair[i]?.take===id&&pair[i]?.mark===t.keys[i]);
    if(check[id].every(Boolean)) span[id]=t.marks[pair[1].mark]-t.marks[pair[0].mark];
    else issues.push(id);
  }
  return {check,span,issues,pass:!issues.length};
}
export function compareSpans(guide,cadence){
  const a=checkRound(ROUNDS.guide,guide),b=checkRound(ROUNDS.cadence,cadence);
  if(!a.pass||!b.pass)return null;
  return freeze({guide:freeze(a.span),cadence:freeze(b.span),
    guideOrder:Math.sign(a.span.open-a.span.return),cadenceOrder:Math.sign(b.span.open-b.span.return)});
}
const phrase = freeze({a:freeze([67,71,74,69]),b:freeze([76,72,71,67])});
export const BEAT_MS=500;
export function repeatControl(repeats){
  const paths=repeats?['a','a','b','b']:['a','b'];
  const events=paths.flatMap((p,j)=>phrase[p].map((midi,i)=>({atMs:(j*4+i)*BEAT_MS,midi})));
  return {paths,events,beatMs:BEAT_MS,totalMs:events.length*BEAT_MS};
}
