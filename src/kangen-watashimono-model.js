// Original diagnostic pitch rails. These are not scores or excerpts of Gagaku repertoire.
const freeze = Object.freeze;
const option = (id,label) => freeze({id,label});

export const SCOPE =
  '检验固定半音差的音轨是原创诊断例，不是《越天乐》或其他雅乐的谱例，也不表现真实调律。历史判断须另查日本艺术文化振兴会的资料，不能从游戏轨道推断。';
export const SOURCES = freeze([
  freeze({id:'rule',title:'日本艺术文化振兴会：时之声与渡物',
    url:'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/naritachi/kangen/on2.html'}),
  freeze({id:'versions',title:'日本艺术文化振兴会：《越天乐》三个调子的关系',
    url:'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/sakuhin/kangen/s1.html'}),
]);

const rail = (id,title,prompt,source,target,claimPrompt,claimOptions) =>
  freeze({id,title,prompt,source:freeze(source),target:freeze(target),claimPrompt,
    claimOptions:freeze(claimOptions)});

export const CASES = freeze([
  rail('guide','导练',
    '找出最能解释这对音轨的固定半音差。按相同位置，用目标音高减原轨音高；再标出不符合这个差值的位置，或选「没有」。',
    [62,64,67,69,67,62],[67,70,72,74,72,67],
    '日本艺术文化振兴会的管絃教材怎样描述渡物中呂与律的关系？',[
      option('unrestricted-families','呂与律之间通常可以互换，分组不限制渡物。'),
      option('usual-not-universal','一般在呂内或律内转换；这个原则不等于给每个音同加固定半音。'),
      option('uniform-within-family','呂内或律内的转换通常只需给每个音同加固定半音。'),
    ]),
  rail('transfer','独立换例',
    '换一组音轨，重新找出能解释最多对应位置的固定半音差，再核验是否有偏离点。',
    [71,74,76,74,72,71],[64,67,69,66,65,64],
    '依据《越天乐》资料，哪条是关于三个调子版本的有据判断？',[
      option('hyojo-led-sequence','平调是已确定的原版，黄钟调与盘涉调依次由它移出。'),
      option('all-three-usual','三个版本的旋律关系均已由渡物的通常规则解释。'),
      option('origin-order-unresolved','盘涉调与黄钟调符合通常解释；平调差异大，版本顺序与由来未定。'),
    ]),
  rail('control','独立核对',
    '对新的一组音轨逐位检验。若所有对应位置都符合相同差值，就选「没有」；不要假定每组都有偏离。',
    [65,68,70,69,67,65],[68,71,73,72,70,68],
    '只依据这一组原创练习轨，报告可以得出什么结论？',[
      option('uniform-toy-not-general','可判断这组练习是否等距平移，不能据此判断真实雅乐的调律或版本源流。'),
      option('infer-mode-family','可从移位量判断练习对应呂还是律，但不能分辨具体曲名。'),
      option('generalize-to-new-rails','可将本组的验证推广到轮廓相同的其他练习，不必重查内部各点。'),
    ]),
]);

export const SHIFT_CHOICES = freeze(Array.from({length:25},(_,i)=>i-12));
export const emptyDraft = () => ({shift:null,exception:null,claim:null});

// Every authored case has one modal signed difference, with either one dissenting position or none.
// A plausible wrong mode/sign, the position of a previous exception, and a claim extrapolated from
// the numeric exercise are separate foils; no one branch can earn the others' points.
const expectedClaims = freeze({
  guide:'usual-not-universal',
  transfer:'origin-order-unresolved',
  control:'uniform-toy-not-general',
});
const keys = new Map(CASES.map(c => {
  const delta = c.target.map((n,i)=>n-c.source[i]);
  const counts = new Map();
  for(const n of delta) counts.set(n,(counts.get(n) ?? 0)+1);
  const [[shift,n],next] = [...counts].sort((a,b)=>b[1]-a[1]);
  if(n<delta.length-1 || next?.[1]===n || !SHIFT_CHOICES.includes(shift)){
    throw new RangeError('Original rail needs a unique fixed shift and at most one outlier');
  }
  return [c.id,freeze({shift,exception:delta.findIndex(n=>n!==shift)+1,claim:expectedClaims[c.id]})];
}));

export function grade(caseId,draft) {
  const key = keys.get(caseId);
  if(!key) throw new RangeError('Select an original pitch-rail case');
  const d = draft ?? emptyDraft();
  const checks = {shift:d.shift===key.shift,exception:d.exception===key.exception,claim:d.claim===key.claim};
  const feedback = {
    shift: checks.shift ? '固定差值吻合。' : '逐个用目标减原轨，比较哪一个带正负号的差值出现得最多。',
    exception: checks.exception ? '偏离点记录吻合。' : '逐位核对差值是否一致；折线方向相同，不代表每一处差值都相同。',
    claim: checks.claim ? '这条结论符合所用证据的范围。' : '区分音轨里的数字、资料明确说明的关系，以及资料没有定论的事项。',
  };
  return {passed:checks.shift && checks.exception && checks.claim,checks,feedback};
}
