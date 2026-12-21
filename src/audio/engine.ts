import { sounds, scoreLength } from './score';
import type { Score } from './score';
import { CHORDS } from '../music/chords';
import type { ChordId, ChordPreview } from '../music/chords';
import type { DrumId, Instrument } from '../music/model';

export type PlaybackRange = { start: number; end: number; loop?: boolean; arrangement?: boolean };

type Context = AudioContext | OfflineAudioContext;
function envelope(
  context: Context,
  destination: AudioNode,
  time: number,
  volume: number,
  duration: number,
) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(Math.max(0.0001, volume), time + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  gain.gain.setValueAtTime(0, time + duration + 0.01);
  gain.connect(destination);
  return gain;
}
const noises = new WeakMap<Context, AudioBuffer>();
function noise(context: Context) {
  let buffer = noises.get(context);
  if (!buffer) {
    buffer = context.createBuffer(1, context.sampleRate * 0.3, context.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 16807) % 2147483647;
      data[i] = (seed / 2147483647) * 2 - 1;
    }
    noises.set(context, buffer);
  }
  return buffer;
}
export function drum(context: Context, out: AudioNode, id: DrumId, time: number, volume: number) {
  if (volume <= 0) return;
  if (id === 'kick') {
    const osc = context.createOscillator();
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(45, time + 0.13);
    osc.connect(envelope(context, out, time, volume * 0.65, 0.22));
    osc.start(time);
    osc.stop(time + 0.25);
  } else {
    const source = context.createBufferSource();
    source.buffer = noise(context);
    const filter = context.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = id === 'hat' ? 7500 : 1300;
    source.connect(filter);
    filter.connect(
      envelope(
        context,
        out,
        time,
        volume * (id === 'hat' ? 0.23 : 0.42),
        id === 'hat' ? 0.045 : 0.13,
      ),
    );
    source.start(time);
    source.stop(time + 0.2);
    if (id === 'snare') {
      const osc = context.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 175;
      osc.connect(envelope(context, out, time, volume * 0.16, 0.09));
      osc.start(time);
      osc.stop(time + 0.12);
    }
  }
}
export function note(
  context: Context,
  out: AudioNode,
  midi: number,
  time: number,
  volume: number,
  instrument: Instrument,
  duration = 0.35,
) {
  if (volume <= 0) return;
  const osc = context.createOscillator();
  osc.type = instrument === 'pluck' ? 'triangle' : 'sine';
  osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  const release = Math.max(0.08, duration);
  const gain = context.createGain();
  const peak = volume * (instrument === 'pluck' ? 0.24 : 0.29);
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(peak, time + 0.009);
  gain.gain.exponentialRampToValueAtTime(
    Math.max(0.0001, peak * (instrument === 'pluck' ? 0.035 : 0.18)),
    time + release * 0.77,
  );
  gain.gain.exponentialRampToValueAtTime(0.0001, time + release + 0.045);
  gain.connect(out);
  osc.connect(gain);
  osc.start(time);
  osc.stop(time + release + 0.06);
  if (instrument !== 'pluck') {
    const overtone = context.createOscillator();
    overtone.frequency.value = osc.frequency.value * (instrument === 'bell' ? 3.01 : 2);
    overtone.connect(
      envelope(
        context,
        out,
        time,
        volume * (instrument === 'bell' ? 0.1 : 0.038),
        Math.min(0.42, release),
      ),
    );
    overtone.start(time);
    overtone.stop(time + Math.min(0.42, release) + 0.03);
  }
}
function scheduleStep(
  context: Context,
  out: AudioNode,
  project: Score,
  step: number,
  time: number,
  arranged = false,
) {
  for (const sound of sounds(project, step, arranged)) {
    if (sound.drum) drum(context, out, sound.drum, time, sound.volume);
    else
      note(
        context,
        out,
        sound.midi,
        time,
        sound.volume,
        sound.instrument,
        (sound.duration * 15) / project.bpm,
      );
  }
}
export class AudioEngine {
  private context?: AudioContext;
  private output?: GainNode;
  private previewOutput?: GainNode;
  private timer?: ReturnType<typeof setInterval>;
  private frame?: number;
  private queue: { step: number; time: number }[] = [];
  private generation = 0;
  private async ready() {
    if (!this.context || this.context.state === 'closed') this.context = new AudioContext();
    if (this.context.state === 'suspended') await this.context.resume();
    return this.context;
  }
  async play(
    getProject: () => Score,
    onStep: (step: number) => void,
    range?: PlaybackRange,
    onEnded?: (completed: boolean) => void,
  ) {
    this.stop();
    const generation = this.generation;
    const context = await this.ready();
    if (generation !== this.generation) return false;
    const out = context.createGain();
    out.gain.value = 0.8;
    out.connect(context.destination);
    this.output = out;
    const end = range?.end ?? scoreLength(getProject(), range?.arrangement);
    let step = range?.start ?? 0;
    let time = context.currentTime + 0.05;
    let endsAt: number | undefined;
    let missedAudio = false;
    const tick = () => {
      if (endsAt !== undefined) return;
      // A backgrounded tab may delay timers. Skip missed notes instead of playing a burst.
      if (time < context.currentTime) {
        missedAudio = true;
        const secondsPerStep = 60 / getProject().bpm / 4;
        const missed = Math.ceil((context.currentTime + 0.02 - time) / secondsPerStep);
        const start = range?.start ?? 0;
        if (range?.loop === false && step + missed >= end) {
          endsAt = context.currentTime;
          return;
        }
        const length = end - start;
        step = start + ((step - start + missed) % length);
        time += missed * secondsPerStep;
      }
      while (time < context.currentTime + 0.12) {
        const project = getProject();
        scheduleStep(context, out, project, step, time, range?.arrangement);
        this.queue.push({ step, time });
        step++;
        time += 60 / project.bpm / 4;
        if (step >= end) {
          if (range?.loop === false) {
            endsAt = time;
            break;
          }
          step = range?.start ?? 0;
        }
      }
    };
    tick();
    this.timer = setInterval(tick, 25);
    const animate = () => {
      while (this.queue.length && this.queue[0].time <= context.currentTime)
        onStep(this.queue.shift()!.step);
      if (endsAt !== undefined && context.currentTime >= endsAt) {
        this.stop();
        onEnded?.(!missedAudio);
        return;
      }
      this.frame = requestAnimationFrame(animate);
    };
    this.frame = requestAnimationFrame(animate);
    return true;
  }
  stop() {
    this.generation++;
    if (this.timer) clearInterval(this.timer);
    if (this.frame) cancelAnimationFrame(this.frame);
    this.queue = [];
    for (const out of [this.output, this.previewOutput]) {
      if (!out || !this.context) continue;
      out.gain.cancelScheduledValues(this.context.currentTime);
      out.gain.setTargetAtTime(0, this.context.currentTime, 0.012);
      setTimeout(() => out.disconnect(), 80);
    }
    this.output = undefined;
    this.previewOutput = undefined;
  }
  async preview(midiOrDrum: number | DrumId, instrument: Instrument = 'soft') {
    const context = await this.ready();
    if (typeof midiOrDrum === 'number')
      note(context, context.destination, midiOrDrum, context.currentTime + 0.01, 0.6, instrument);
    else drum(context, context.destination, midiOrDrum, context.currentTime + 0.01, 0.7);
  }
  async previewChord(id: ChordId, kind: ChordPreview = 'chord') {
    this.stop();
    const generation = this.generation;
    const context = await this.ready();
    if (generation !== this.generation) return;
    const out = context.createGain();
    out.gain.value = 0.8;
    out.connect(context.destination);
    this.previewOutput = out;
    const chord = CHORDS[id];
    const notes = kind === 'single' ? [chord.notes[0]] : chord.notes;
    notes.forEach((midi) =>
      note(context, out, midi, context.currentTime + 0.01, 0.3, 'soft', 1.25),
    );
    if (kind === 'with-bass')
      note(context, out, chord.root, context.currentTime + 0.01, 0.4, 'pluck', 1.1);
  }
  dispose() {
    this.stop();
    void this.context?.close();
  }
}
export async function renderWav(project: Score, arranged = false) {
  const length = scoreLength(project, arranged);
  const duration = (length * 60) / project.bpm / 4 + 1;
  const context = new OfflineAudioContext(2, Math.ceil(44100 * duration), 44100);
  const master = context.createGain();
  master.gain.value = 0.8;
  master.connect(context.destination);
  for (let step = 0; step < length; step++)
    scheduleStep(context, master, project, step, (step * 60) / project.bpm / 4, arranged);
  return encodeWav(await context.startRendering());
}
export function encodeWav(
  buffer: Pick<AudioBuffer, 'numberOfChannels' | 'length' | 'sampleRate' | 'getChannelData'>,
) {
  const channels = buffer.numberOfChannels;
  const data = new ArrayBuffer(44 + buffer.length * channels * 2);
  const view = new DataView(data);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, 'RIFF');
  view.setUint32(4, data.byteLength - 8, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, data.byteLength - 44, true);
  const samples = Array.from({ length: channels }, (_, c) => buffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < buffer.length; i++)
    for (let c = 0; c < channels; c++) {
      const value = Math.max(-1, Math.min(1, samples[c][i]));
      view.setInt16(offset, value * (value < 0 ? 32768 : 32767), true);
      offset += 2;
    }
  return new Blob([data], { type: 'audio/wav' });
}
