import { playbackFrame, playbackLength } from '../music/arrangement';
import { CHORDS, backingNotes } from '../music/chords';
import type { ChordId, ChordPreview } from '../music/chords';
import type { DrumId, Instrument, Project } from '../music/model';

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
  const release = instrument === 'bell' ? 0.8 : duration;
  osc.connect(envelope(context, out, time, volume * 0.3, release));
  osc.start(time);
  osc.stop(time + release + 0.03);
  if (instrument === 'bell') {
    const overtone = context.createOscillator();
    overtone.frequency.value = osc.frequency.value * 3;
    overtone.connect(envelope(context, out, time, volume * 0.06, 0.3));
    overtone.start(time);
    overtone.stop(time + 0.33);
  }
}
function scheduleStep(
  context: Context,
  out: AudioNode,
  project: Project,
  step: number,
  time: number,
  arranged = false,
) {
  const frame = playbackFrame(project, step, arranged);
  if (!frame) return;
  project = { ...project, ...frame.section };
  step = frame.step;
  (['kick', 'snare', 'hat'] as DrumId[]).forEach((id) => {
    if (project.drums[id][step]) drum(context, out, id, time, project.volumes.drums);
  });
  const backing = backingNotes(project.harmony, step);
  if (backing) {
    const beat = 60 / project.bpm;
    backing.chord.forEach((midi) =>
      note(context, out, midi, time, project.volumes.chords * 0.45, 'soft', beat * 1.7),
    );
    if (backing.bass !== null)
      note(context, out, backing.bass, time, project.volumes.bass * 0.7, 'pluck', beat * 1.2);
  }
  const midi = project.melody[step];
  if (midi !== null)
    note(
      context,
      out,
      midi,
      time,
      project.volumes.melody,
      project.instrument,
      (60 / project.bpm) * 0.7,
    );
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
    getProject: () => Project,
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
    const end = range?.end ?? playbackLength(getProject(), range?.arrangement);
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
export async function renderWav(project: Project, arranged = false) {
  const length = playbackLength(project, arranged);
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
