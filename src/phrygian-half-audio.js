// Reuse the project's four-voice additive brush and exact-frame buffer
// playback. That renderer consumes only relative timing, MIDI and voice;
// it cannot see the route, case, chord name or phrase marking.
export {
  SIX_FOUR_RATE as PHRYGIAN_RATE,
  renderSixFourPCM as renderPhrygianPCM,
  playSixFour as playPhrygian,
} from './six-four-fork-audio.js';
