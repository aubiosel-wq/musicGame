// Falling cents use the same phase-continuous native oscillator envelopes as
// the preceding studio. A shorter event really ends that envelope; no mute
// click, extra attack, sound sample, or device/performer measurement is added.
export {renderKotoPress as renderKotoRelease,createKotoPressAudio as createKotoReleaseAudio,
 kotoPressPitchAt as kotoReleasePitchAt,KOTO_PRESS_HARMONICS as KOTO_RELEASE_HARMONICS} from './koto-press-studio-audio.js';
