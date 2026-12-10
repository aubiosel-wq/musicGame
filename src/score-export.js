import { PARTS } from './campaign-model.js';
import { BAR_TICKS, TICKS_PER_BEAT } from './score-model.js';
import { measureTokens, writtenPitch } from './score-notation.js';
import { escapeHtml } from './ui.js';

const programs = { Cello: 42, Harp: 46, Horn: 60, Bassoon: 70, Clarinet: 71, Flute: 73 };
const partTitle = (ensemble, index) => `${PARTS[index].name} – ${ensemble[index].instrument}`;
const utf8 = new TextEncoder();
const ppq = 480;
const pulse = ppq / TICKS_PER_BEAT;
const bytesFor = (number, width) => Array.from({ length: width }, (_, index) => (number >>> (8 * (width - index - 1))) & 255);

function delta(value) {
  const bytes = [value & 127];
  for (let remaining = value >>> 7; remaining; remaining >>>= 7) bytes.unshift((remaining & 127) | 128);
  return bytes;
}

const textMeta = (type, text) => {
  const bytes = utf8.encode(text);
  return [255, type, ...delta(bytes.length), ...bytes];
};

function chunk(name, contents) {
  return Uint8Array.from([...utf8.encode(name), ...bytesFor(contents.length, 4), ...contents]);
}

function track(events, end) {
  const contents = [];
  let tick = 0;
  [...events, { at: end, order: 2, data: [255, 47, 0] }]
    .sort((a, b) => a.at - b.at || (a.order ?? 0) - (b.order ?? 0))
    .forEach(({ at, data }) => {
      contents.push(...delta(at - tick), ...data);
      tick = at;
    });
  return chunk('MTrk', contents);
}

export function encodeMidi(score, title, bpm) {
  const finalTick = score.ticks * pulse;
  const conductor = [
    { at: 0, data: textMeta(3, title) },
    { at: 0, data: [255, 81, 3, ...bytesFor(Math.round(60000000 / bpm), 3)] },
    { at: 0, data: [255, 88, 4, 4, 2, 24, 8] },
    ...score.measures.map(({ slot, theme }) => ({ at: slot * BAR_TICKS * pulse, data: textMeta(6, theme ? 'Theme ' + theme : 'Rest') })),
  ];
  const tracks = PARTS.map(({ pan }, part) => {
    const { instrument, level } = score.ensemble[part];
    const events = [
      { at: 0, data: textMeta(3, partTitle(score.ensemble, part)) },
      { at: 0, data: [192 + part, programs[instrument]] },
      { at: 0, data: [176 + part, 7, Math.round(level * 127 / 100)] },
      { at: 0, data: [176 + part, 10, Math.round((1 + pan) * 63.5)] },
    ];
    score.measures.forEach(({ slot, events: notes }) => notes.forEach((note) => {
      if (note.part !== part) return;
      const start = (slot * BAR_TICKS + note.start) * pulse;
      events.push({ at: start, order: 1, data: [144 + part, note.midi, 92] });
      events.push({ at: start + note.length * pulse, order: -1, data: [128 + part, note.midi, 0] });
    }));
    return track(events, finalTick);
  });
  const header = chunk('MThd', [0, 1, 0, tracks.length + 1, ...bytesFor(ppq, 2)]);
  return new Blob([header, track(conductor, finalTick), ...tracks], { type: 'audio/midi' });
}

function xmlNote(token) {
  const pitch = token.note ? writtenPitch(token.note.midi) : null;
  const tied = Object.entries({ stop: token.tieStop, start: token.tieStart }).filter(([, active]) => active).map(([type]) => type);
  return `<note>
    ${pitch ? `<pitch><step>${pitch.step}</step>${pitch.alter ? '<alter>1</alter>' : ''}<octave>${pitch.octave}</octave></pitch>`
      : token.measureRest ? '<rest measure="yes"/>' : '<rest/>'}
    <duration>${token.length}</duration>
    ${tied.map((type) => `<tie type="${type}"/>`).join('')}<type>${token.type}</type>
    ${token.dot ? '<dot/>' : ''}${token.accidental ? `<accidental>${token.accidental}</accidental>` : ''}
    ${tied.length ? `<notations>${tied.map((type) => `<tied type="${type}"/>`).join('')}</notations>` : ''}
  </note>`;
}

export function musicXml(score, title, bpm) {
  const partList = PARTS.map((_, part) => {
    const id = 'P' + (part + 1);
    const { instrument, level } = score.ensemble[part];
    return `<score-part id="${id}"><part-name>${escapeHtml(partTitle(score.ensemble, part))}</part-name>
      <score-instrument id="${id}-I1"><instrument-name>${instrument}</instrument-name></score-instrument>
      <midi-instrument id="${id}-I1"><midi-channel>${part + 1}</midi-channel><midi-program>${programs[instrument] + 1}</midi-program>
        <volume>${level}</volume><pan>${PARTS[part].pan * 90}</pan>
      </midi-instrument></score-part>`;
  }).join('');
  const parts = PARTS.map((_, part) => `<part id="P${part + 1}">
    ${score.measures.map(({ slot, theme, events }) => `<measure number="${slot + 1}">
      ${slot === 0 ? `<attributes><divisions>${TICKS_PER_BEAT}</divisions><key><fifths>0</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef>${part === 2 ? '<sign>F</sign><line>4</line>' : '<sign>G</sign><line>2</line>'}</clef>
      </attributes>` : ''}
      ${part === 0 && theme ? `<direction placement="above"><direction-type><rehearsal>${theme}</rehearsal></direction-type></direction>` : ''}
      ${part === 0 && slot === 0 ? `<direction placement="above"><direction-type>
        <metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome>
      </direction-type><sound tempo="${bpm}"/></direction>` : ''}
      ${measureTokens(events.filter((event) => event.part === part)).map(xmlNote).join('')}
      ${slot === score.measures.length - 1 ? '<barline location="right"><bar-style>light-heavy</bar-style></barline>' : ''}
    </measure>`).join('')}
  </part>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  <work><work-title>${escapeHtml(title)}</work-title></work>
  <movement-title>${escapeHtml(title)}</movement-title>
  <identification><encoding><software>Overtone Music Academy</software></encoding></identification>
  <part-list>${partList}</part-list>
  ${parts}
</score-partwise>`;
}
