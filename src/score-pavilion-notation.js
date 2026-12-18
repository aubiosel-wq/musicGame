import { staffStep, staffRests } from './score-pavilion-model.js';

const BOTTOM = { treble: 94, bass: 190 };
const STAFF_GAP = 10;
const pitchY = (pitch, staff) => BOTTOM[staff] - STAFF_GAP * staffStep(pitch, staff) / 2;
const starts = [116, 365];
const xOf = (at) => starts[Math.floor(at / 4)] + 53 * (at % 4);
const lines = [0, 1, 2, 3, 4];
const treble = '<path class="sp-clef" d="M61 98c7 16-21 24-24 8-2-7 5-12 10-8 2 2 1 7-3 7-3 0-4-2-4-4 0 7 7 10 14 5 4-3 6-6 5-13l-13-47c-5-19 6-35 13-35 6 9 4 23-5 33-6 8-22 18-22 33 0 11 8 18 19 17 12-1 19-9 17-18-1-9-8-13-14-12-7 0-12 6-10 12 1 5 5 7 8 8-8 0-13-6-14-12-1-9 5-16 15-17 14-2 22 7 22 18 1 15-10 24-26 24-16 0-24-8-23-19 1-19 14-27 25-40 6-7 9-16 7-22-5 5-8 13-7 21l12 47z" transform="translate(8 14) scale(.74 .81)"/>';
const bass = '<path class="sp-clef" d="M35 163c-2-12 7-19 17-19 11 0 17 7 16 16-1 14-15 24-34 28 14-6 24-15 25-27 1-7-2-11-8-12-5-1-10 2-11 6 3-2 7-1 8 2 2 4-1 8-5 9-3 1-7-1-8-3z"/><circle class="sp-clef" cx="74" cy="152" r="2.6"/><circle class="sp-clef" cx="74" cy="162" r="2.6"/>';

function rest({ at, dur, staff }) {
  const x = dur === 4 ? xOf(at) + 70 : xOf(at);
  const y = BOTTOM[staff] - 20;
  if (dur >= 2) {
    return '<rect class="sp-rest" x="' + (x - 7) + '" y="' + (dur === 4 ? y - 10 : y - 4) +
      '" width="14" height="4.4" rx="1"/>';
  }
  if (dur === 1) return '<path class="sp-rest" d="M' + (x + 2) + ' ' + (y - 12) +
    'l-4 6 4 5-4 5c-3 5 3 8 5 5-5 0-5-4-2-5l4-3-4-6 3-7z"/>';
  return '<path class="sp-rest" d="M' + (x + 4) + ' ' + (y - 6) +
    'c-3 6-5 7-8 4-4-6 5-8 6-3l3-3 1 1-7 19-2-1z"/>';
}

function noteGlyph({ pitch, at, dur, staff }, index) {
  const x = xOf(at), y = pitchY(pitch, staff);
  const step = staffStep(pitch, staff);
  const ledgers = [];
  for (let pos = -2; pos >= step; pos -= 2) ledgers.push(BOTTOM[staff] - pos * 5);
  for (let pos = 10; pos <= step; pos += 2) ledgers.push(BOTTOM[staff] - pos * 5);
  const up = step < 4;
  const stemX = x + (up ? 7 : -7), end = y + (up ? -30 : 30);
  const flag = dur !== .5 ? '' : '<path class="sp-flag" d="M' + stemX + ' ' + end +
    (up ? 'c2 9 10 13 9 23-1-8-9-10-9-16z' : 'c-2-9 9-12 9-23-1 8-9 10-9 16z') + '"/>';
  return '<g class="sp-note" data-score-index="' + index + '">' +
    ledgers.map((line) => '<path class="sp-ledger" d="M' + (x - 11) + ' ' + line + 'h22"/>').join('') +
    '<path class="sp-stem" d="M' + stemX + ' ' + (y + (up ? -1 : 1)) + 'V' + end + '"/>' + flag +
    '<ellipse class="sp-head ' + (dur === 2 ? 'sp-open' : '') + '" cx="' + x + '" cy="' + y +
    '" rx="7.5" ry="4.75" transform="rotate(-16 ' + x + ' ' + y + ')"/>' +
    '</g>';
}

export function notationMarkup(phrase) {
  const sharpTreble = phrase.tonic === 'G' ? '<text class="sp-signature sp-signature-acc" x="76" y="62">♯</text>' : '';
  const sharpBass = phrase.tonic === 'G' ? '<text class="sp-signature sp-signature-acc" x="77" y="167">♯</text>' : '';
  const signatureX = phrase.tonic === 'G' ? 97 : 87;
  return '<svg class="sp-score-svg" viewBox="0 0 583 228" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">' +
    '<text x="26" y="24" class="sp-score-caption">♩ = ' + phrase.tempo + '</text><text x="534" y="24" class="sp-score-caption">4/4</text>' +
    '<path class="sp-brace" d="M22 53c-7 1-7 16-7 28v23c0 10-2 15-7 16 5 2 7 6 7 16v23c0 15 0 29 7 32"/>' +
    Object.values(BOTTOM).flatMap((y) => lines.map((line) =>
      '<path class="sp-staffline" d="M24 ' + (y - line * 10) + 'H567"/>')).join('') +
    '<path class="sp-barline" d="M26 54v136M337 54v136M562 54v136M567 54v136"/>' +
    treble + bass + sharpTreble + sharpBass +
    Object.values(BOTTOM).map((y) => '<text x="' + signatureX + '" y="' + (y - 23) +
      '" class="sp-signature">4</text><text x="' + signatureX + '" y="' + (y - 3) +
      '" class="sp-signature">4</text>').join('') +
    ['treble', 'bass'].flatMap((staff) => staffRests(phrase, staff).map(rest)).join('') +
    phrase.notes.map(noteGlyph).join('') +
    '<text x="115" y="218" class="sp-score-caption">01</text><text x="365" y="218" class="sp-score-caption">02</text></svg>';
}

export function descriptionOf({ pitch, at, dur, staff }) {
  const step = staffStep(pitch, staff);
  const name = staff === 'bass' ? '低音谱表' : '高音谱表';
  const durations = { '.5': '八分音符', '0.5': '八分音符', 1: '四分音符', 2: '二分音符' };
  let position;
  if (step >= 0 && step <= 8) position = step % 2 === 0 ? '第 ' + (step / 2 + 1) + ' 线' : '第 ' + ((step + 1) / 2) + ' 间';
  else {
    const offset = step < 0 ? -step : step - 8;
    position = (step < 0 ? '下方' : '上方') + '第 ' + Math.ceil(offset / 2) + (offset % 2 ? ' 间' : ' 加线');
  }
  return '第 ' + (Math.floor(at / 4) + 1) + ' 小节，第 ' + (at % 4 + 1) + ' 拍：' +
    name + position + '，' + durations[dur] + '。';
}
