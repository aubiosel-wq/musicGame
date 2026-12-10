import { tone } from './audio.js';
import { clamp, noteName, pitchClass } from './music.js';
import {
  BAR_TICKS, lengthLabel, nextNoteId, noteIssue, openSpan, orderedNotes, PITCH_MAX,
  PITCH_MIN, positionLabel, snappedNote, VOICE_NAMES,
} from './score-model.js';
import { notationEditor, pitchAtStaff } from './score-notation.js';
import { escapeHtml, icon, segments, selectControl } from './ui.js';

const pitchCount = PITCH_MAX - PITCH_MIN + 1;
const pitches = Array.from({ length: pitchCount }, (_, index) => [PITCH_MIN + index, noteName(PITCH_MIN + index)]);
const positions = Array.from({ length: BAR_TICKS }, (_, index) => [index, positionLabel(index)]);
const lengths = Array.from({ length: BAR_TICKS }, (_, index) => [index + 1, lengthLabel(index + 1)]);
const rollStyle = ({ start, length, midi }) => `--note-start:${start};--note-length:${length};--note-row:${PITCH_MAX - midi}`;

export function createCompositionEditor(app, { section, theme, changed }) {
  let mode = 'both';
  let voice = 'upper';
  let lastRollTheme;
  let message = '';
  let draft = { start: 0, length: 4, midi: 72 };
  const selections = new Map();
  const undo = new Map();
  const selected = () => section().notes.find(({ id }) => id === selections.get(theme()));

  function playPitch(midi) {
    app.run(app.sound.oneShot((context, bus, time) => tone(context, bus, time, midi, { duration: .19, level: .14 })));
  }

  function choose(note, audition = true) {
    if (!note) return;
    selections.set(theme(), note.id);
    voice = note.voice;
    draft = { start: note.start, length: note.length, midi: note.midi };
    message = '';
    if (audition) playPitch(note.midi);
    app.refresh();
  }

  function remember() {
    const stack = undo.get(theme()) ?? [];
    stack.push(section().notes.map((note) => ({ ...note })));
    if (stack.length > 24) stack.shift();
    undo.set(theme(), stack);
  }

  function setNote(note, audition = false) {
    const issue = noteIssue(section(), note);
    if (issue) {
      message = issue;
      app.refresh();
      return;
    }
    const previous = section().notes.findIndex(({ id }) => id === note.id);
    remember();
    if (previous < 0) section().notes.push(note);
    else section().notes[previous] = note;
    selections.set(theme(), note.id);
    voice = note.voice;
    draft = { midi: note.midi, start: note.start, length: note.length };
    message = '';
    if (audition) playPitch(note.midi);
    changed();
  }

  function writeAt(start, midi) {
    const notes = orderedNotes(section(), voice);
    const existing = notes.find((note) => note.start <= start && start < note.start + note.length);
    if (existing) return choose(existing);
    const boundary = notes.find((note) => note.start > start)?.start ?? BAR_TICKS;
    setNote({ id: nextNoteId(section()), voice, midi, start, length: Math.min(draft.length, boundary - start) }, true);
  }

  function insert() {
    const note = { ...draft, id: nextNoteId(section()), voice };
    const candidate = noteIssue(section(), note) ? openSpan(section(), note) : note;
    if (candidate) return setNote(candidate, true);
    message = 'This voice is full. Shorten or delete a note to make space.';
    app.refresh();
  }

  function remove(note) {
    if (!note) return;
    remember();
    section().notes = section().notes.filter(({ id }) => id !== note.id);
    selections.delete(theme());
    message = 'Note deleted.';
    changed();
  }

  function pianoRoll() {
    const notes = orderedNotes(section());
    const current = selected();
    return `<section class="score-surface">
      <div class="score-surface-title"><h3>${icon('grid', 16)} Piano roll</h3><span>Click to write. Drag to move or resize at the right edge.</span></div>
      <div class="roll-scroll" data-scroll-key="roll" tabindex="0" aria-label="Piano roll for theme ${theme()}">
        <div class="roll-content" style="--pitch-count:${pitchCount}">
          <div class="roll-ruler"><span>4/4</span><div>${[1, 2, 3, 4].map((beat) => `<b>${beat}</b>`).join('')}</div></div>
          <div class="roll-rows">
            <div class="roll-keys" aria-hidden="true">${[...pitches].reverse().map(([midi, name]) => `
              <span class="${name.includes('♯') ? 'black' : ''} ${pitchClass(midi) === 0 ? 'octave' : ''}">${name}</span>`).join('')}</div>
            <div class="roll-grid" data-roll-grid>
              ${[...pitches].reverse().map(([midi, name]) => `<i aria-hidden="true" class="roll-row ${name.includes('♯') ? 'black' : ''}" style="--note-row:${PITCH_MAX - midi}"></i>`).join('')}
              <i class="roll-playhead" aria-hidden="true"></i>
              ${notes.map((note) => `<button type="button" class="roll-note" data-score-voice="${note.voice}" data-editor-note="${note.id}"
                data-action="score-select" data-value="${note.id}" aria-pressed="${current?.id === note.id}"
                aria-label="${escapeHtml(VOICE_NAMES[note.voice] + ' ' + noteName(note.midi) + ', ' + positionLabel(note.start) + ', ' + lengthLabel(note.length))}"
                style="${rollStyle(note)}"><span>${noteName(note.midi)}</span><i data-resize aria-hidden="true"></i></button>`).join('')}
            </div>
          </div>
        </div>
      </div>
    </section>`;
  }

  function view() {
    const note = selected();
    const controls = note ?? draft;
    const unlockedLengths = lengths.filter(([length]) => length <= BAR_TICKS - controls.start);
    return `<div class="compose-editor" data-compose-theme="${theme()}" data-active-voice="${voice}">
      <div class="score-toolbar">
        ${segments('score-mode', [['both', 'Both'], ['roll', 'Piano Roll'], ['notation', 'Notation']], mode, 'Score editor view')}
        ${segments('score-voice', [['upper', 'Melody'], ['lower', 'Counterline']], voice, 'Voice to edit')}
      </div>
      <div class="note-inspector">
        <div class="note-heading">
          <span class="note-indicator" data-score-voice="${voice}"></span>
          <strong>${note ? noteName(note.midi) + ' · ' + VOICE_NAMES[note.voice] : 'New ' + VOICE_NAMES[voice].toLowerCase() + ' note'}</strong>
          ${note ? '<button type="button" class="text-button" data-action="score-deselect">Deselect</button>' : ''}
        </div>
        <div class="note-fields">
          <div><span>PITCH</span>${selectControl('score-field', 'Note pitch', pitches, controls.midi, '', 'midi')}</div>
          <div><span>START</span>${selectControl('score-field', 'Note start', positions.slice(0, BAR_TICKS - controls.length + 1), controls.start, '', 'start')}</div>
          <div><span>LENGTH</span>${selectControl('score-field', 'Note duration', unlockedLengths, controls.length, '', 'length')}</div>
        </div>
        <div class="note-actions">
          <button type="button" class="button" data-action="score-add">${icon('plus', 15)} Add note</button>
          <button type="button" class="button" data-action="score-delete" ${note ? '' : 'disabled'}>${icon('x', 15)} Delete</button>
          <button type="button" class="icon-button" data-action="score-undo" aria-label="Undo note edit" title="Undo note edit" ${undo.get(theme())?.length ? '' : 'disabled'}>${icon('reset', 16)}</button>
        </div>
      </div>
      ${message ? `<p class="editor-message" role="status">${escapeHtml(message)}</p>` : ''}
      ${mode !== 'notation' ? pianoRoll() : ''}
      ${mode !== 'roll' ? `<section class="score-surface">
        <div class="score-surface-title"><h3>${icon('book', 16)} Notation</h3><span>Click a staff to write. Select a note to edit it above.</span></div>
        <div class="notation-scroll" data-scroll-key="staff" tabindex="0" aria-label="Notation for theme ${theme()}">${notationEditor(section(), theme(), note?.id ?? null)}</div>
      </section>` : ''}
    </div>`;
  }

  function action(name, value, element) {
    switch (name) {
      case 'score-mode': mode = value; return app.refresh();
      case 'score-voice':
        voice = value;
        selections.delete(theme());
        message = '';
        return app.refresh();
      case 'score-select': return choose(section().notes.find(({ id }) => id === Number(value)));
      case 'score-deselect': selections.delete(theme()); message = ''; return app.refresh();
      case 'score-add': return insert();
      case 'score-delete': return remove(selected());
      case 'score-undo': {
        const notes = undo.get(theme())?.pop();
        if (!notes) return;
        section().notes = notes;
        selections.delete(theme());
        message = 'Note edit undone.';
        return changed();
      }
      case 'score-field': {
        const field = element.dataset.value;
        const note = selected();
        if (note) return setNote({ ...note, [field]: Number(value) }, field === 'midi');
        draft = { ...draft, [field]: Number(value) };
        return app.refresh();
      }
      default: return;
    }
  }

  function bindRoll(grid) {
    let drag;
    let suppressClick = false;
    grid.addEventListener('pointerdown', (event) => {
      const element = event.target.closest('.roll-note');
      if (!element || event.button !== 0) return;
      const note = section().notes.find(({ id }) => id === Number(element.dataset.editorNote));
      const rect = grid.getBoundingClientRect();
      drag = {
        element, id: event.pointerId, x: event.clientX, y: event.clientY,
        beatWidth: rect.width / BAR_TICKS, rowHeight: rect.height / pitchCount,
        resize: Boolean(event.target.closest('[data-resize]')), note, moved: false,
      };
      grid.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    grid.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      const ticks = Math.round(dx / drag.beatWidth);
      const rows = Math.round(dy / drag.rowHeight);
      const note = drag.note;
      drag.moved = true;
      drag.candidate = drag.resize
        ? { ...note, length: clamp(note.length + ticks, 1, BAR_TICKS - note.start) }
        : snappedNote(note, note.start + ticks, note.midi - rows);
      drag.element.style.cssText = rollStyle(drag.candidate);
      drag.element.classList.toggle('blocked', Boolean(noteIssue(section(), drag.candidate)));
    });
    grid.addEventListener('pointerup', (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const { note, candidate, element } = drag;
      drag = null;
      suppressClick = true;
      element.focus({ preventScroll: true });
      if (candidate && (note.midi !== candidate.midi || note.start !== candidate.start || note.length !== candidate.length)) {
        setNote(candidate, note.midi !== candidate.midi);
      } else choose(note);
    });
    grid.addEventListener('pointercancel', () => {
      if (!drag) return;
      drag.element.style.cssText = rollStyle(drag.note);
      drag.element.classList.remove('blocked');
      drag = null;
    });
    grid.addEventListener('click', (event) => {
      if (suppressClick) {
        event.stopPropagation();
        return;
      }
      if (event.target.closest('.roll-note')) return;
      const rect = grid.getBoundingClientRect();
      const start = clamp(Math.floor((event.clientX - rect.left) * BAR_TICKS / rect.width), 0, BAR_TICKS - 1);
      const row = clamp(Math.floor((event.clientY - rect.top) * pitchCount / rect.height), 0, pitchCount - 1);
      writeAt(start, PITCH_MAX - row);
    });
  }

  function bindNotation(staves) {
    staves.addEventListener('click', (event) => {
      const mark = event.target.closest('[data-editor-note]');
      if (mark) {
        mark.focus({ preventScroll: true });
        choose(section().notes.find(({ id }) => id === Number(mark.dataset.editorNote)));
        return;
      }
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(staves.getScreenCTM().inverse());
      const { staffStart, staffWidth, staffUpper, staffLower, staffSplit } = staves.dataset;
      if (point.x < Number(staffStart) - 4 || point.y < 21) return;
      voice = point.y < Number(staffSplit) ? 'upper' : 'lower';
      const tick = clamp(Math.round((point.x - staffStart) * BAR_TICKS / staffWidth), 0, BAR_TICKS - 1);
      writeAt(tick, pitchAtStaff(point.y, Number(voice === 'upper' ? staffUpper : staffLower)));
    });
  }

  function keyboard(event) {
    const target = event.target.closest('[data-editor-note]');
    if (!target) return;
    const note = section().notes.find(({ id }) => id === Number(target.dataset.editorNote));
    let next;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight': {
        const delta = event.key === 'ArrowLeft' ? -1 : 1;
        next = event.shiftKey ? { ...note, length: clamp(note.length + delta, 1, BAR_TICKS - note.start) }
          : snappedNote(note, note.start + delta, note.midi);
        break;
      }
      case 'ArrowUp': next = snappedNote(note, note.start, note.midi + 1); break;
      case 'ArrowDown': next = snappedNote(note, note.start, note.midi - 1); break;
      case 'Backspace':
      case 'Delete': event.preventDefault(); remove(note); return;
      case 'Enter':
      case ' ':
        if (target.tagName.toLowerCase() === 'button') return;
        event.preventDefault();
        event.stopPropagation();
        choose(note);
        return;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (next.start !== note.start || next.length !== note.length || next.midi !== note.midi) setNote(next, next.midi !== note.midi);
  }

  function afterRender() {
    const root = document.querySelector('.compose-editor');
    const grid = root?.querySelector('[data-roll-grid]');
    const notation = root?.querySelector('[data-notation]');
    root?.addEventListener('keydown', keyboard);
    if (notation) bindNotation(notation);
    if (grid) {
      bindRoll(grid);
      const scroll = grid.closest('.roll-scroll');
      if (lastRollTheme !== theme()) {
        const existing = section().notes.map(({ midi }) => midi);
        const pitch = selected()?.midi ?? (existing.length ? (Math.max(...existing) + Math.min(...existing)) / 2 : 67);
        const rowHeight = grid.getBoundingClientRect().height / pitchCount;
        scroll.scrollTop = Math.max(0, (PITCH_MAX - pitch + .5) * rowHeight - scroll.clientHeight / 2);
      }
      const note = grid.querySelector('.roll-note[aria-pressed="true"]');
      if (note) {
        const viewport = scroll.getBoundingClientRect();
        const position = note.getBoundingClientRect();
        const ruler = 26;
        if (position.top < viewport.top + ruler) scroll.scrollTop += position.top - viewport.top - ruler - 2;
        else if (position.bottom > viewport.bottom) scroll.scrollTop += position.bottom - viewport.bottom + 4;
      }
    }
    lastRollTheme = grid ? theme() : undefined;
  }

  function replaceNotes(notes) {
    remember();
    section().notes = notes;
    selections.delete(theme());
    message = '';
    changed();
  }

  return { view, action, afterRender, replaceNotes };
}
