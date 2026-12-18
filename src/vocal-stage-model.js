// Original English prompt lines. Lexical pairs below describe the intended spoken
// reading for these prompts, not an automatic pronunciation or voice assessment.
const freeze = Object.freeze;
const syllable=(text,word,note)=>freeze({text,word,note});
const setup=(parts)=>freeze(parts.map(([length,accent=0,rest=0])=>freeze({length,accent:Boolean(accent),rest})));

export const TEXTS=freeze({
  guided:freeze({
    title:'灯灭以后', english:'When lanterns fade, we follow.', tempo:82,
    premise:'引导：读成轻声叙述。让 LAN 比 -terns 明显、FOL 比 -low 明显；“fade”落稳，逗号留换气空隙。',
    tokens:freeze([syllable('When',0,62),syllable('lan-',1,65),syllable('terns',1,64),syllable('fade,',2,62),
      syllable('we',3,60),syllable('fol-',4,64),syllable('low',4,62)]),
    lexical:freeze([freeze([1,2]),freeze([5,6])]), arrival:3, weak:freeze([0,4]), phraseBreak:3, span:freeze([10,15]),
    base:setup([[2],[2],[2],[2],[2],[2],[2]]),
    example:setup([[1],[2,1],[1],[3,1,1],[1],[2,1],[1]]),
  }),
  transfer:freeze({
    title:'过河之后', english:'Beyond the river, carry light.', tempo:92,
    premise:'迁移：按这句原创英语的自然词重音写一段朗读式旋律。让短语的指向清楚，在语意边界留下自然的空隙；没有示范答案。',
    tokens:freeze([syllable('Be-',0,62),syllable('yond',0,65),syllable('the',1,64),syllable('riv-',2,67),
      syllable('er,',2,65),syllable('car-',3,69),syllable('ry',3,67),syllable('light',4,65)]),
    lexical:freeze([freeze([1,0]),freeze([3,4]),freeze([5,6])]), arrival:7, weak:freeze([2]),
    phraseBreak:4, span:freeze([12,17]),
    base:setup([[2],[2],[2],[2],[2],[2],[2],[2]]),
  }),
});
export const beatSeconds=({tempo})=>60/tempo;
export const frequency=(note)=>440*2**((note-69)/12);
export const makeDraft=(text)=>text.base.map((part)=>({...part}));
export function rhythmPlan(text, settings){
  let cursor=0;
  const events=settings.map((entry,i)=>{
    const start=cursor,stop=start+entry.length;
    cursor=stop+entry.rest;
    return {...entry,start,stop,token:text.tokens[i],index:i};
  });
  return {events,total:cursor,seconds:beatSeconds(text)/2};
}
export const prominence=({length,accent,start})=>.70*length+(accent?1.05:0)+(start%8===0?.30:start%2===0?.12:0);
export function assessText(text,draft){
  if(!Array.isArray(draft)||draft.length!==text.tokens.length||draft.some((d)=>
    !d||![1,2,3].includes(d.length)||![0,1,2].includes(d.rest)||typeof d.accent!=='boolean')){
    return {passed:false,checks:[{id:'input',pass:false,label:'每个音节都需有有效时值、重音和休止设置'}]};
  }
  const {events,total}=rhythmPlan(text,draft);
  const checks=[];
  const add=(id,pass,label,detail='')=>checks.push({id,pass,label,detail});
  const lexicalFailures=text.lexical.filter(([full,weak])=>prominence(events[full])-prominence(events[weak])<.50-1e-6);
  add('lexical',!lexicalFailures.length,'双音节词的词重音方向清楚',
    lexicalFailures.map(([i,j])=>text.tokens[i].text+' / '+text.tokens[j].text).join('；'));
  const arrival=events[text.arrival];
  add('arrival',arrival.length>=2&&prominence(arrival)>=1.45,
    '短语焦点有可听见的落点','检查 '+arrival.token.text+' 的时值与强调。');
  const distractors=text.weak.filter((i)=>events[i].accent||events[i].length>2);
  add('light',!distractors.length,'提示语境中的轻音节不盖住词重音',
    distractors.map((i)=>text.tokens[i].text).join('、'));
  const broken=events.filter((e,i)=>e.rest>0&&text.tokens[i+1]?.word===e.token.word);
  add('word',!broken.length,'词内没有换气断裂',broken.map(({token})=>token.text).join('、'));
  const pause=events[text.phraseBreak]?.rest??0;
  add('breath',pause>=1&&events.every((e,i)=>!e.rest||i===text.phraseBreak),
    '语意边界有半拍或一拍换气；句内其他位置不另加休止',
    '请把空隙放在两个完整短语之间。');
  const [lo,hi]=text.span;
  add('budget',total>=lo&&total<=hi,'整体保持在短句的拍数预算内',
    '当前 '+total/2+' 拍；目标 '+lo/2+'–'+hi/2+' 拍。');
  return {passed:checks.every(({pass})=>pass),checks,total};
}
