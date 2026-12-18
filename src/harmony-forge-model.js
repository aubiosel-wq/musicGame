const freeze = (object) => Object.freeze(object);
const voicing = (...values) => freeze(values);
const lesson = (data) => freeze({ ...data, choices: freeze(data.choices) });

export const PARTS = freeze([
  freeze({ label: '低音', short: 'B', color: '#eebd84' }),
  freeze({ label: '次中音', short: 'T', color: '#a9e1cb' }),
  freeze({ label: '中音', short: 'A', color: '#b3c9ff' }),
  freeze({ label: '高音', short: 'S', color: '#e7bafb' }),
]);

export const LESSONS = freeze({
  guided: lesson({
    label: 'C 大调', tonic: 0, source: voicing(43, 53, 59, 67), sample: voicing(48, 52, 60, 67),
    choices: [voicing(36, 41, 43, 48), voicing(50, 52, 53, 55), voicing(57, 59, 60, 62), voicing(64, 65, 67, 69)],
    title: '听见属七走向主和弦',
    task: '把前排草稿改成 C 大调主和弦。先听源和弦，再分别修改四个声部；琥珀色连线表示音高变化。',
    hint: '本关的 V7 省略五音。B3 上行到 C4，F3 下行到 E3；留住 G4，试试低音的两个 C。',
  }),
  transfer: lesson({
    label: 'G 大调', tonic: 7, source: voicing(50, 60, 66, 69),
    choices: [voicing(43, 48, 50, 55), voicing(57, 59, 60, 62), voicing(64, 66, 67, 69), voicing(67, 69, 72, 74)],
    title: '迁移：换调后重新解决',
    task: '在新的音区组出 G 大调主和弦。用耳朵比较低音路线；主和弦音正确，还不能保证声部进行正确。',
    hint: null,
  }),
});

export const pitchClass = (note) => (note % 12 + 12) % 12;
const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const noteName = (note) => NOTE_NAMES[pitchClass(note)] + (Math.floor(note / 12) - 1);
export const frequency = (note) => 440 * 2 ** ((note - 69) / 12);

export function parallelPerfects(source, target) {
  const faults = [];
  for (let low = 0; low < source.length; low++) {
    for (let high = low + 1; high < source.length; high++) {
      const a = target[low] - source[low];
      const b = target[high] - source[high];
      if (!a || !b || Math.sign(a) !== Math.sign(b)) continue;
      const size = pitchClass(source[high] - source[low]);
      if ((size === 0 || size === 7) && size === pitchClass(target[high] - target[low])) {
        faults.push({ low, high, size });
      }
    }
  }
  return faults;
}

export function checkCadence(lesson, target) {
  if (!Array.isArray(target) || target.length !== PARTS.length ||
      !lesson.choices.every((choices, index) => choices.includes(target[index]))) {
    return { passed: false, checks: [{ id: 'input', pass: false, label: '四个声部都需选择有效音高' }] };
  }
  const { source, tonic } = lesson;
  const triad = [tonic, pitchClass(tonic + 4), pitchClass(tonic + 7)];
  const end = target.map(pitchClass);
  const checks = [];
  const add = (id, pass, label, detail = '') => checks.push({ id, pass, label, detail });
  add('triad', end.every((pc) => triad.includes(pc)) && triad.every((pc) => end.includes(pc)),
    '主和弦含根音、三音、五音', '只有三个和弦音，并且三者都要出现。');
  add('bass', end[0] === tonic, '低音落在主音', '此题要求原位主和弦。');
  add('order', target.every((note, i) => i === 0 || note > target[i - 1]),
    '声部保持从低到高', '本题不使用声部交叉或同音重合。');
  add('space', target[2] - target[1] <= 12 && target[3] - target[2] <= 12,
    '相邻的上三个声部不超过八度', '次中音—中音、中音—高音都应保持在一个八度以内。');
  add('motion', target.every((note, i) => Math.abs(note - source[i]) <= 7),
    '各声部移动不超过纯五度', '这是本练习的移动预算，不是所有作品的普遍规则。');
  const leading = pitchClass(tonic - 1);
  const seventh = pitchClass(tonic + 5);
  const wrongLeading = source.flatMap((note, i) => pitchClass(note) === leading && target[i] !== note + 1 ?
    [PARTS[i].label + ' ' + noteName(note)] : []);
  const wrongSeventh = source.flatMap((note, i) => pitchClass(note) === seventh && target[i] !== note - 1 ?
    [PARTS[i].label + ' ' + noteName(note)] : []);
  add('leading', wrongLeading.length === 0, '导音上行半音', wrongLeading.join('、'));
  add('seventh', wrongSeventh.length === 0, '属七和弦的七音下行半音', wrongSeventh.join('、'));
  const parallels = parallelPerfects(source, target);
  add('parallels', parallels.length === 0, '没有平行五度或八度',
    parallels.map(({ low, high, size }) => PARTS[low].label + ' / ' + PARTS[high].label +
      (size === 0 ? '：平行八度' : '：平行五度')).join('；'));
  return { passed: checks.every(({ pass }) => pass), checks };
}
