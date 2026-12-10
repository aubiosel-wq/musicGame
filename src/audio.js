import { clamp, frequency } from './music.js';
import { downloadFile } from './download.js';

const noiseBuffers = new WeakMap();

function noiseBuffer(context) {
  if (!noiseBuffers.has(context)) {
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
    noiseBuffers.set(context, buffer);
  }
  return noiseBuffers.get(context);
}

function envelope(context, destination, time, peak, attack, decay, sustain = 0) {
  const gain = context.createGain();
  const height = Math.max(peak, 0.0001);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(height, time + attack);
  if (sustain) gain.gain.linearRampToValueAtTime(height * 0.74, time + attack + decay * sustain);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
  gain.connect(destination);
  return gain;
}

function noise(context, destination, time, { type, hz, q = 0.65, level, decay }) {
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = hz;
  filter.Q.value = q;
  source.buffer = noiseBuffer(context);
  source.connect(filter).connect(envelope(context, destination, time, level, 0.003, decay));
  source.start(time, Math.random() * 0.24);
  source.stop(time + decay + 0.015);
}

export function tone(context, destination, time, midi, options = {}) {
  const { wave = 'triangle', duration = 0.38, level = 0.16, reference = 440, attack = 0.012, hz, sustain } = options;
  const source = context.createOscillator();
  if (typeof wave === 'string') source.type = wave;
  else source.setPeriodicWave(wave);
  source.frequency.value = hz ?? frequency(midi, reference);
  source.connect(envelope(context, destination, time, level, attack, duration, sustain));
  source.start(time);
  source.stop(time + attack + duration + 0.025);
}

export function drum(context, destination, time, track, velocity = 1) {
  if (track === 0) {
    const source = context.createOscillator();
    source.frequency.setValueAtTime(149, time);
    source.frequency.exponentialRampToValueAtTime(43, time + 0.095);
    source.connect(envelope(context, destination, time, 0.62 * velocity, 0.004, 0.43));
    source.start(time);
    source.stop(time + 0.45);
    noise(context, destination, time, { type: 'lowpass', hz: 3000, level: 0.08 * velocity, decay: 0.021 });
  } else if (track === 1) {
    noise(context, destination, time, { type: 'bandpass', hz: 2000, level: 0.54 * velocity, decay: 0.23 });
    tone(context, destination, time, 55, { duration: 0.064, level: 0.16 * velocity, attack: 0.003 });
  } else if (track === 2) {
    noise(context, destination, time, { type: 'highpass', hz: 6500, level: 0.28 * velocity, decay: 0.075 });
  } else {
    [0, 0.012, 0.027].forEach((offset, index) => {
      noise(context, destination, time + offset, {
        type: 'bandpass', hz: 1740, q: 1.1, level: 0.39 * velocity, decay: index === 2 ? 0.18 : 0.035,
      });
    });
  }
}

export function click(context, destination, time, accent = false, level = 0.24) {
  tone(context, destination, time, accent ? 96 : 88, { wave: 'sine', attack: 0.003, duration: 0.11, level });
}

export function limiter(context, destination, level) {
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 18;
  compressor.ratio.value = 5;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.18;
  const output = context.createGain();
  output.gain.value = level;
  compressor.connect(output).connect(destination);
  return { input: compressor, output };
}

function disconnectBus(context, bus) {
  bus.gain.setTargetAtTime(0, context.currentTime, 0.008);
  setTimeout(() => bus.disconnect(), 80);
}

export function audioTime(context) {
  const stamp = context.getOutputTimestamp?.();
  if (stamp?.performanceTime > 0) {
    return clamp(stamp.contextTime + (performance.now() - stamp.performanceTime) / 1000, 0, context.currentTime);
  }
  return Math.max(0, context.currentTime - (context.outputLatency ?? 0));
}

export class SoundEngine {
  muted = false;

  async ready() {
    if (!this.context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) throw new Error('Web Audio is unavailable in this browser.');
      this.context = new Context();
      const output = limiter(this.context, this.context.destination, this.muted ? 0 : 0.72);
      this.input = output.input;
      this.output = output.output;
    }
    if (this.context.state === 'suspended' || this.context.state === 'interrupted') await this.context.resume();
    return this.context;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.context) this.output.gain.setTargetAtTime(muted ? 0 : 0.72, this.context.currentTime, 0.018);
  }

  async oneShot(play) {
    const context = await this.ready();
    play(context, this.input, context.currentTime + 0.012);
  }

  async preview(play, duration, stillCurrent = () => true) {
    const context = await this.ready();
    if (!stillCurrent()) return;
    this.stopPreview();
    const bus = context.createGain();
    bus.connect(this.input);
    const time = context.currentTime + 0.045;
    play(context, bus, time);
    const timer = setTimeout(() => {
      if (this.previewBus?.bus === bus) this.stopPreview();
    }, (duration + 0.14) * 1000);
    this.previewBus = { bus, timer };
    return time;
  }

  stopPreview() {
    if (!this.previewBus) return;
    clearTimeout(this.previewBus.timer);
    disconnectBus(this.context, this.previewBus.bus);
    this.previewBus = null;
  }

  clock(context, schedule, draw) {
    const bus = context.createGain();
    bus.connect(this.input);
    const queue = [];
    let next = context.currentTime + 0.085;
    let index = 0;
    let frame;

    const fill = () => {
      if (next < context.currentTime) next = context.currentTime + 0.016;
      while (next < context.currentTime + 0.12) {
        const length = schedule(context, bus, next, index);
        queue.push({ index, time: next });
        next += length;
        index++;
      }
    };

    const paint = () => {
      const now = audioTime(context);
      let current;
      while (queue[0]?.time <= now) current = queue.shift();
      if (current) draw(current.index);
      frame = requestAnimationFrame(paint);
    };

    fill();
    const timer = setInterval(fill, 24);
    frame = requestAnimationFrame(paint);
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(frame);
      disconnectBus(context, bus);
    };
  }

  async startOscillator(settings, stillCurrent) {
    const context = await this.ready();
    if (!stillCurrent()) return false;
    this.stopOscillator();
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(this.input);
    const primary = context.createOscillator();
    const secondary = context.createOscillator();
    const secondaryGain = context.createGain();
    secondaryGain.gain.value = 0;
    primary.connect(gain);
    secondary.connect(secondaryGain).connect(gain);
    primary.start();
    secondary.start();
    this.oscillator = { gain, primary, secondary, secondaryGain };
    this.updateOscillator(settings);
    return true;
  }

  updateOscillator({ wave, hz, amplitude, detune, mode, harmonic }) {
    if (!this.oscillator) return;
    const time = this.context.currentTime;
    const { gain, primary, secondary, secondaryGain } = this.oscillator;
    const beating = mode === 'Beating';
    const standing = mode === 'Standing wave';
    primary.type = beating || standing ? 'sine' : wave;
    primary.frequency.setTargetAtTime(standing ? hz * harmonic : hz, time, 0.02);
    secondary.frequency.setTargetAtTime(hz + detune, time, 0.02);
    gain.gain.setTargetAtTime(amplitude * (beating ? 0.11 : 0.21), time, 0.025);
    secondaryGain.gain.setTargetAtTime(beating ? 1 : 0, time, 0.02);
  }

  stopOscillator() {
    if (!this.oscillator) return;
    const { gain, primary, secondary } = this.oscillator;
    disconnectBus(this.context, gain);
    primary.stop(this.context.currentTime + 0.075);
    secondary.stop(this.context.currentTime + 0.075);
    this.oscillator = null;
  }
}

export function encodeWav(buffer) {
  const { numberOfChannels: channels, sampleRate, length } = buffer;
  const size = channels * length * 2;
  const bytes = new DataView(new ArrayBuffer(44 + size));
  const write = (offset, text) => [...text].forEach((char, index) => bytes.setUint8(offset + index, char.charCodeAt(0)));
  write(0, 'RIFF');
  bytes.setUint32(4, 36 + size, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  bytes.setUint32(16, 16, true);
  bytes.setUint16(20, 1, true);
  bytes.setUint16(22, channels, true);
  bytes.setUint32(24, sampleRate, true);
  bytes.setUint32(28, sampleRate * channels * 2, true);
  bytes.setUint16(32, channels * 2, true);
  bytes.setUint16(34, 16, true);
  write(36, 'data');
  bytes.setUint32(40, size, true);
  const samples = Array.from({ length: channels }, (_, channel) => buffer.getChannelData(channel));
  for (let frame = 0; frame < length; frame++) {
    for (let channel = 0; channel < channels; channel++) {
      const value = clamp(samples[channel][frame], -1, 1);
      bytes.setInt16(44 + (frame * channels + channel) * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true);
    }
  }
  return new Blob([bytes.buffer], { type: 'audio/wav' });
}

export async function renderWav(duration, title, schedule) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) throw new Error('Offline audio rendering is unavailable in this browser.');
  const sampleRate = 44100;
  const context = new Offline(2, Math.ceil(duration * sampleRate), sampleRate);
  const output = limiter(context, context.destination, .72);
  schedule(context, output.input);
  const audio = await context.startRendering();
  return { ...downloadFile(encodeWav(audio), title || 'Overtone Mix', 'wav'), duration: audio.duration };
}
