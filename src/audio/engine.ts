import { playTimbre } from './timbres';
import { isRecording, type Recording } from '../music/instruments';
import { sounds, scoreLength, stepSeconds } from './score';
import type { Score, Sound } from './score';
import { playbackCursor, type PlaybackRange } from './playbackCursor';
import type { Bank } from './samples';
import { playbackFrame } from '../music/arrangement';
import { CHORDS } from '../music/chords';
import type { ChordId, ChordPreview } from '../music/chords';
import type { DrumId, Instrument, MusicSection } from '../music/model';
import { barPosition, type Song } from '../music/song';
import {
  defaultPlaybackLevels,
  playbackParts,
  type PlaybackLevels,
  type PlaybackPart,
} from './playbackLevels';

const playbackVolume = 0.8;
const accompanimentGain = 2.7;
const bassGain = 1.35;
const defaultKickGain = 4;
const maxKickLevel = 1.8;
export const isolatedKickGain = 4.7;

export type { PlaybackRange } from './playbackCursor';

type Context = AudioContext | OfflineAudioContext;
type Sampler = Awaited<ReturnType<typeof import('./samples').prepareSamples>>;
async function samplerFor(context: Context, requests: Map<Recording, Set<number>>, bank?: Bank) {
  if (!requests.size) return;
  const { prepareSamples } = await import('./samples');
  return prepareSamples(context, requests, bank);
}
const auditionWarning = '녹음을 불러오지 못했어요. 샘플을 확인하고 다시 시도해 주세요.';
function playbackLayer(sound: Sound): PlaybackPart | 'orchestra' {
  if (sound.drum) return sound.drum;
  if (sound.channel >= 3) return 'orchestra';
  return sound.channel === 1 ? 'chords' : sound.channel === 2 ? 'bass' : 'melody';
}

const pitchedStems = ['melody', 'chords', 'bass', 'layer1', 'layer2', 'layer3', 'layer4'] as const;
export type StemId = PlaybackPart | (typeof pitchedStems)[number] | 'drums';
export function stemId(sound: Sound): Exclude<StemId, 'drums'> {
  return sound.drum ?? pitchedStems[sound.channel];
}
type SoundFilter = (sound: Sound) => boolean;

// Resolve pitches from the audible score so arpeggios, power chords and manual
// bass notes request the same recordings during playback and WAV rendering.
export function recordingRequests(score: Score, range?: PlaybackRange, include?: SoundFilter) {
  const requests = new Map<Recording, Set<number>>();
  if (!('parts' in score) && !range?.arrangement && !isRecording(score.instrument)) return requests;
  if (
    'parts' in score &&
    !score.parts.some(
      (p) =>
        isRecording(p.instrument) ||
        isRecording(p.chordInstrument ?? '') ||
        isRecording(p.bassInstrument ?? '') ||
        p.orchestra?.some((voice) => isRecording(voice.instrument)),
    )
  )
    return requests;
  const window = range?.liveRange?.() ?? range;
  const start = window ? Math.min(window.start, window.loopStart ?? window.start) : 0;
  const end = window?.end ?? scoreLength(score, range?.arrangement);
  for (let tick = start; tick < end; tick++) {
    const notes = sounds(
      score,
      tick,
      range?.arrangement,
      range?.liveMix ? unityVolumes : undefined,
      !!range?.audition && tick === window?.start,
    );
    for (const event of notes) {
      if (
        (window?.solo && playbackLayer(event) !== window.solo) ||
        !isRecording(event.instrument) ||
        (include && !include(event))
      )
        continue;
      const pitches = requests.get(event.instrument) ?? new Set<number>();
      pitches.add(event.midi);
      requests.set(event.instrument, pitches);
    }
  }
  return requests;
}
const peakKnee = 0.96;
const peakCurve = Float32Array.from({ length: 4097 }, (_, index) => {
  const sample = index / 2048 - 1;
  const magnitude = Math.abs(sample);
  if (magnitude <= peakKnee) return sample;
  const excess = magnitude - peakKnee;
  return Math.sign(sample) * (magnitude - excess ** 2 / (2 * (1 - peakKnee)));
});
const playbackOutputs = new WeakMap<Context, WaveShaperNode>();

export function playbackOutput(context: Context) {
  let output = playbackOutputs.get(context);
  if (!output) {
    output = context.createWaveShaper();
    output.curve = peakCurve;
    output.connect(context.destination);
    playbackOutputs.set(context, output);
  }
  return output;
}

export function connectGain(context: Context, destination: AudioNode, volume: number) {
  const gain = context.createGain();
  gain.gain.value = volume;
  gain.connect(destination);
  return gain;
}

export function createVoiceGain(
  context: Context,
  destination: AudioNode,
  time: number,
  peak: number,
  attack: number,
) {
  // Source start and automation can round to different samples. Silence the
  // default gain of 1 so a noise burst cannot leak through before the ramp.
  const gain = connectGain(context, destination, 0);
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(peak, time + attack);
  return gain;
}

function envelope(
  context: Context,
  destination: AudioNode,
  time: number,
  volume: number,
  duration: number,
  attack = 0.006,
) {
  const gain = createVoiceGain(context, destination, time, Math.max(0.0001, volume), attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  gain.gain.linearRampToValueAtTime(0, time + duration + 0.01);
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
export function drum(
  context: Context,
  out: AudioNode,
  id: DrumId,
  time: number,
  volume: number,
  kickGain = defaultKickGain,
  kickVolume = volume,
) {
  if (volume <= 0) return;
  if (id === 'kick') {
    const kick = connectGain(context, out, Math.min(kickGain, maxKickLevel / kickVolume));
    const osc = context.createOscillator();
    // The first render block can otherwise start at the oscillator default (440 Hz).
    osc.frequency.value = 145;
    osc.frequency.setValueAtTime(osc.frequency.value, time);
    osc.frequency.exponentialRampToValueAtTime(45, time + 0.13);
    osc.connect(envelope(context, kick, time, volume * 0.65, 0.22));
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
  instrument: Instrument | 'bass' | 'chords',
  duration = 0.35,
  sampler?: Sampler,
  velocity = 80,
  requireSamples = false,
) {
  if (volume <= 0) return;
  if (isRecording(instrument)) {
    if (sampler?.play(out, instrument, midi, time, volume, duration, velocity) || requireSamples)
      return;
    instrument = 'soft';
  }
  if (
    instrument !== 'bass' &&
    instrument !== 'chords' &&
    instrument !== 'soft' &&
    instrument !== 'pluck' &&
    instrument !== 'bell'
  )
    return playTimbre(context, out, instrument, midi, time, volume, duration);
  const bass = instrument === 'bass';
  const chords = instrument === 'chords';
  const plucked = instrument === 'pluck';
  const osc = context.createOscillator();
  osc.type = plucked ? 'triangle' : 'sine';
  osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  const release = Math.max(0.015, bass ? Math.min(duration, 0.42) : duration);
  const attack = Math.min(bass ? 0.014 : chords ? 0.045 : 0.009, release * 0.6);
  const tail = Math.min(0.045, release * 0.55);
  const peak = volume * (bass ? 0.25 : plucked ? 0.24 : 0.29);
  const decayLevel = bass ? 0.065 : plucked ? 0.035 : 0.18;
  const gain = createVoiceGain(context, out, time, peak, attack);
  gain.gain.exponentialRampToValueAtTime(
    Math.max(0.0001, peak * decayLevel),
    time + release * 0.77,
  );
  gain.gain.exponentialRampToValueAtTime(0.0001, time + release + tail);
  gain.gain.linearRampToValueAtTime(0, time + release + tail + 0.01);
  osc.connect(gain);
  osc.start(time);
  osc.stop(time + release + tail + 0.015);
  if (!plucked) {
    const bell = instrument === 'bell';
    const harmonics = bass
      ? [
          { multiple: 2, strength: 0.16, decay: 0.32 },
          { multiple: 3, strength: 0.085, decay: 0.18 },
        ]
      : [{ multiple: bell ? 3.01 : 2, strength: bell ? 0.1 : 0.038, decay: 0.42 }];
    for (const { multiple, strength, decay } of harmonics) {
      const overtone = context.createOscillator();
      overtone.frequency.value = osc.frequency.value * multiple;
      const overtoneRelease = Math.min(decay, release);
      overtone.connect(
        envelope(
          context,
          out,
          time,
          volume * strength,
          overtoneRelease,
          Math.min(bass ? 0.014 : chords ? 0.04 : 0.006, overtoneRelease * 0.6),
        ),
      );
      overtone.start(time);
      overtone.stop(time + overtoneRelease + 0.03);
    }
  }
}
function limiterThreshold(levels: PlaybackLevels) {
  return -1 - 4.5 * (Math.max(1, ...Object.values(levels)) - 1);
}

function createOutput(context: Context, levels: PlaybackLevels, volume = playbackVolume) {
  const output = connectGain(context, playbackOutput(context), 1);
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = limiterThreshold(levels);
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0;
  limiter.release.value = 0.08;
  limiter.connect(output);
  return { input: connectGain(context, limiter, volume), output, limiter };
}

function chordOutput(context: Context, destination: AudioNode) {
  const filter = context.createBiquadFilter();
  filter.type = 'lowshelf';
  filter.frequency.value = 170;
  filter.gain.value = -3;
  filter.connect(destination);
  return filter;
}

function createMix(
  context: Context,
  master: GainNode,
  levels: PlaybackLevels,
  {
    kickGain = defaultKickGain,
    solo,
    requireSamples,
  }: Pick<PlaybackRange, 'kickGain' | 'solo' | 'requireSamples'> = {},
  sampler?: Sampler,
  include?: SoundFilter,
) {
  const backing = connectGain(context, master, 1);
  const accompaniment = connectGain(context, master, accompanimentGain);
  const bass = connectGain(context, accompaniment, bassGain);
  const parts = {
    kick: connectGain(context, master, levels.kick),
    snare: connectGain(context, backing, levels.snare),
    hat: connectGain(context, backing, levels.hat),
    melody: connectGain(context, backing, levels.melody),
    chords: connectGain(context, chordOutput(context, accompaniment), levels.chords),
    bass: connectGain(context, bass, levels.bass),
  };
  return {
    backing,
    accompaniment,
    parts,
    levels,
    kickGain,
    solo,
    sampler,
    include,
    requireSamples,
  };
}

type SectionVolumes = MusicSection['volumes'];
type SectionMix = { volumes: SectionVolumes; parts: Record<PlaybackPart, GainNode> };
const unityVolumes = { drums: 1, melody: 1, chords: 1, bass: 1 };
const volumeLayer: Record<PlaybackPart, keyof SectionVolumes> = {
  melody: 'melody',
  kick: 'drums',
  snare: 'drums',
  hat: 'drums',
  chords: 'chords',
  bass: 'bass',
};

function createSectionMix(context: Context, outputs: SectionMix['parts'], volumes: SectionVolumes) {
  const gain = (part: PlaybackPart) =>
    connectGain(context, outputs[part], volumes[volumeLayer[part]]);
  return {
    volumes: { ...volumes },
    parts: {
      melody: gain('melody'),
      kick: gain('kick'),
      snare: gain('snare'),
      hat: gain('hat'),
      chords: gain('chords'),
      bass: gain('bass'),
    },
  };
}

function adjustVolume(
  section: SectionMix,
  layer: keyof SectionVolumes,
  volume: number,
  time: number,
) {
  section.volumes[layer] = volume;
  for (const [name] of playbackParts) {
    if (volumeLayer[name] !== layer) continue;
    const gain = section.parts[name].gain;
    holdGain(gain, time);
    gain.setTargetAtTime(volume, time, 0.01);
  }
}

function duck(
  level: AudioParam,
  time: number,
  normal: number,
  lowered: number,
  hold: number,
  recovery: number,
) {
  level.setValueAtTime(normal, time);
  level.linearRampToValueAtTime(lowered, time + 0.004);
  level.setValueAtTime(lowered, time + hold);
  level.linearRampToValueAtTime(normal, time + recovery);
}

function scheduleStep(
  context: Context,
  {
    backing,
    accompaniment,
    parts,
    levels,
    kickGain,
    solo,
    sampler,
    include,
    requireSamples,
  }: ReturnType<typeof createMix>,
  project: Score,
  step: number,
  time: number,
  arranged = false,
  section?: SectionMix,
  slice?: Pick<PlaybackRange, 'start' | 'end'>,
) {
  const outputs = section?.parts ?? parts;
  for (const sound of sounds(
    project,
    step,
    arranged,
    section && unityVolumes,
    slice?.start === step,
  )) {
    const part = playbackLayer(sound);
    if (solo && solo !== part) continue;
    // The kick still drives gain automation in the other stems, even though
    // the kick oscillator itself is only rendered into kick and kit files.
    const selected = !include || include(sound);
    if (!selected && sound.drum !== 'kick') continue;
    if (sound.drum === 'kick') {
      if (levels.kick === 0) continue;
      const volume = sound.volume * (section?.volumes.drums ?? 1);
      const requestedGain = kickGain * levels.kick;
      const kickLevel = Math.min(maxKickLevel, volume * requestedGain);
      if (kickLevel > 0) {
        duck(backing.gain, time, 1, Math.max(0.1, 1 - kickLevel * 0.45), 0.024, 0.065);
        const accompanimentLevel = accompanimentGain * Math.max(0.06, 1 - kickLevel * 0.53);
        duck(accompaniment.gain, time, accompanimentGain, accompanimentLevel, 0.012, 0.048);
      }
      if (!selected) continue;
      const gain = volume ? kickLevel / (volume * levels.kick) : kickGain;
      drum(context, outputs.kick, sound.drum, time, sound.volume, gain, volume);
    } else if (sound.drum) drum(context, outputs[sound.drum], sound.drum, time, sound.volume);
    else
      note(
        context,
        // Extra voices already carry their individual levels. Route them
        // through the shared kick ducking and limiter, bypassing base faders.
        part === 'orchestra' ? backing : outputs[part],
        sound.midi,
        time,
        sound.volume,
        sound.instrument,
        Math.min(sound.duration, (slice?.end ?? Infinity) - step) * stepSeconds(project),
        sampler,
        sound.velocity ?? (part === 'chords' ? 70 : 80),
        requireSamples,
      );
  }
}

function holdGain(gain: AudioParam, time: number) {
  if (typeof gain.cancelAndHoldAtTime === 'function') gain.cancelAndHoldAtTime(time);
  else {
    const value = gain.value;
    gain.cancelScheduledValues(time);
    gain.setValueAtTime(value, time);
  }
}

function fadeOutput(context: AudioContext, out: GainNode, fade = 0.03) {
  const time = context.currentTime;
  holdGain(out.gain, time);
  out.gain.linearRampToValueAtTime(0, time + fade);
  setTimeout(() => out.disconnect(), 80);
}

export class AudioEngine {
  constructor(private readonly warn?: (message: string) => void) {}
  private context?: AudioContext;
  private output?: GainNode;
  private mix?: ReturnType<typeof createMix> & { limiter: DynamicsCompressorNode };
  private sections?: SectionMix[];
  private levels = defaultPlaybackLevels;
  private previewOutput?: GainNode;
  private timer?: ReturnType<typeof setInterval>;
  private frame?: number;
  private queue: { step: number; time: number; loopHeard?: boolean }[] = [];
  private generation = 0;
  private audition = 0;
  private bank?: Bank;
  setPlaybackLevels(levels: PlaybackLevels) {
    this.levels = levels;
    if (!this.mix || !this.context) return;
    const time = this.context.currentTime;
    this.mix.levels = levels;
    this.mix.limiter.threshold.setTargetAtTime(limiterThreshold(levels), time, 0.01);
    for (const [part] of playbackParts)
      this.mix.parts[part].gain.setTargetAtTime(levels[part], time, 0.01);
  }
  setSectionVolume(index: number, layer: keyof SectionVolumes, volume: number) {
    const section = this.sections?.[index];
    if (!section || !this.context) return;
    adjustVolume(section, layer, volume, this.context.currentTime);
  }
  private liveSection(project: Score, bar: number, step: number, time: number, arranged = false) {
    if (!this.sections || !this.mix || !this.context) return;
    const index = 'parts' in project ? barPosition(project, bar)?.idx : Math.floor(step / 64);
    if (index === undefined) return;
    const volumes =
      'parts' in project
        ? project.parts[index].volumes
        : playbackFrame(project, step, arranged)?.section.volumes;
    if (!volumes) return;
    const section = (this.sections[index] ??= createSectionMix(
      this.context,
      this.mix.parts,
      volumes,
    ));
    for (const layer of Object.keys(volumes) as (keyof SectionVolumes)[]) {
      if (section.volumes[layer] !== volumes[layer])
        adjustVolume(section, layer, volumes[layer], time);
    }
    return section;
  }
  private async ready() {
    if (!this.context || this.context.state === 'closed') this.context = new AudioContext();
    if (this.context.state === 'suspended') await this.context.resume();
    return this.context;
  }
  async prepareAudition(score: Score, range: PlaybackRange) {
    const ticket = ++this.audition;
    const { context, bank, mix } = this;
    if (!context || !bank || !mix) return false;
    // All samplers for this playback read one bank. Even a synth-only session
    // needs its sampler attached before the caller publishes the new score.
    try {
      const sampler = await samplerFor(context, recordingRequests(score, range), bank);
      if (ticket !== this.audition || this.mix !== mix) return false;
      if (sampler?.warning) {
        this.warn?.(auditionWarning);
        return false;
      }
      if (sampler) mix.sampler = sampler;
      return true;
    } catch {
      if (ticket === this.audition && this.mix === mix) this.warn?.(auditionWarning);
      return false;
    }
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
    const initial = getProject();
    const bank: Bank = new Map();
    const requested = recordingRequests(initial, range);
    const sampler = await samplerFor(context, requested, bank);
    if (generation !== this.generation) return false;
    if (sampler?.warning && range?.requireSamples) {
      this.warn?.(auditionWarning);
      return false;
    }
    if (sampler?.warning) this.warn?.(sampler.warning);
    this.bank = bank;
    const { input, output, limiter } = createOutput(context, this.levels);
    this.output = output;
    const mix = { ...createMix(context, input, this.levels, range, sampler), limiter };
    this.mix = mix;
    this.sections = range?.liveMix ? [] : undefined;
    const cursor = playbackCursor(getProject, range);
    let previousScore = initial;
    let previousBar = -1;
    let section: SectionMix | undefined;
    const prepareBar = (project: Score, step: number, size: number, end: number) => {
      // A live edit can introduce a new pitch or instrument. Decode only the
      // upcoming material, sharing the session bank even across A/B switches.
      // Pending samples fall back to a synth, never blocking the audio clock.
      const wanted = recordingRequests(project, {
        ...range,
        liveRange: undefined,
        solo: mix.solo,
        start: step,
        loopStart: undefined,
        end: Math.min(end, step + size * 2),
      });
      for (const [instrument, pitches] of wanted) {
        const seen = requested.get(instrument) ?? new Set<number>();
        for (const midi of pitches) {
          if (seen.has(midi)) pitches.delete(midi);
          else seen.add(midi);
        }
        requested.set(instrument, seen);
        if (!pitches.size) wanted.delete(instrument);
      }
      if (!wanted.size) return;
      void samplerFor(context, wanted, bank)
        .then((next) => {
          if (generation !== this.generation || !next) return;
          mix.sampler = next;
          if (next.warning) this.warn?.(range?.requireSamples ? auditionWarning : next.warning);
        })
        .catch(() => {
          if (generation === this.generation)
            this.warn?.(
              range?.requireSamples
                ? auditionWarning
                : '새 녹음을 불러오지 못해 건반 소리로 대신해요.',
            );
        });
    };
    let time = context.currentTime + 0.05;
    let endsAt: number | undefined;
    let missedAudio = false;
    let skipped = 0;
    const tick = () => {
      if (endsAt !== undefined) return;
      // A backgrounded tab may delay timers. Skip missed notes instead of playing a burst.
      if (time < context.currentTime) {
        missedAudio = true;
        const secondsPerStep = stepSeconds(getProject());
        const missed = Math.ceil((context.currentTime + 0.02 - time) / secondsPerStep);
        skipped += missed;
        time += missed * secondsPerStep;
      }
      while (time < context.currentTime + 0.12) {
        const next = cursor.next(skipped);
        if (generation !== this.generation) return;
        if (!next) {
          endsAt = time;
          break;
        }
        const { score: project, step, window: bounds, repeat } = next;
        const bar = Math.floor(step / bounds.size);
        const changed = previousScore !== project;
        if (changed || bar !== previousBar || bounds.solo !== mix.solo || repeat) {
          mix.solo = bounds.solo;
          if (project !== initial || range?.liveRange) {
            const start = Math.max(bar * bounds.size, Math.min(bounds.start, bounds.loopStart));
            prepareBar(project, start, bounds.size, bounds.end);
          }
          if (range?.liveMix) {
            // Let the last hit of A ring out while B is being scheduled.
            const fade = repeat ? Math.max(time - 0.03, context.currentTime) : context.currentTime;
            section = this.liveSection(project, bar, step, fade, range.arrangement);
          }
          previousBar = bar;
          previousScore = project;
        }
        scheduleStep(
          context,
          mix,
          project,
          step,
          time,
          range?.arrangement,
          section,
          range?.audition ? bounds : undefined,
        );
        this.queue.push({ step, time, loopHeard: repeat ? !missedAudio : undefined });
        if (repeat) missedAudio = skipped > 0;
        skipped = 0;
        time += stepSeconds(project);
      }
    };
    tick();
    if (generation !== this.generation) return false;
    this.timer = setInterval(tick, 25);
    const animate = () => {
      while (this.queue.length && this.queue[0].time <= context.currentTime) {
        const due = this.queue.shift()!;
        if (due.loopHeard !== undefined) range?.onLoopHeard?.(due.loopHeard);
        if (generation !== this.generation) return;
        onStep(due.step);
        if (generation !== this.generation) return;
      }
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
      if (out && this.context) fadeOutput(this.context, out);
    }
    this.output = undefined;
    this.previewOutput = undefined;
    this.mix = undefined;
    this.bank = undefined;
    this.sections = undefined;
  }
  async preview(
    midiOrDrum: number | DrumId,
    instrument: Instrument = 'soft',
    melody?: { volume: number; seconds: number; velocity?: number },
  ) {
    const generation = this.generation;
    const context = await this.ready();
    if (generation !== this.generation) return;
    const sampler =
      typeof midiOrDrum === 'number' && isRecording(instrument)
        ? await samplerFor(context, new Map([[instrument, new Set([midiOrDrum])]]))
        : undefined;
    if (generation !== this.generation) return;
    if (sampler?.warning) this.warn?.(sampler.warning);
    const time = context.currentTime + 0.01;
    const destination = playbackOutput(context);
    if (typeof midiOrDrum === 'number') {
      if (!melody) {
        note(
          context,
          destination,
          midiOrDrum,
          time,
          0.6 * this.levels.melody,
          instrument,
          undefined,
          sampler,
        );
        return;
      }
      if (this.previewOutput) fadeOutput(context, this.previewOutput, 0.01);
      const { input, output } = createOutput(context, this.levels);
      this.previewOutput = output;
      note(
        context,
        input,
        midiOrDrum,
        time,
        melody.volume * this.levels.melody,
        instrument,
        melody.seconds,
        sampler,
        melody.velocity,
      );
    } else if (midiOrDrum === 'kick') {
      if (this.levels.kick === 0) return;
      if (this.previewOutput) fadeOutput(context, this.previewOutput, 0.003);
      if (this.output) {
        const level = this.output.gain;
        holdGain(level, context.currentTime);
        level.setTargetAtTime(0.05, context.currentTime, 0.003);
        level.setTargetAtTime(1, time + 0.024, 0.018);
      }
      const out = connectGain(context, destination, playbackVolume);
      this.previewOutput = out;
      drum(context, out, midiOrDrum, time, 0.75, isolatedKickGain * this.levels.kick);
    } else drum(context, destination, midiOrDrum, time, 0.7 * this.levels[midiOrDrum]);
  }
  async previewChord(id: ChordId, kind: ChordPreview = 'chord') {
    const generation = this.generation;
    const context = await this.ready();
    if (generation !== this.generation) return;
    if (this.previewOutput) fadeOutput(context, this.previewOutput, 0.01);
    const { input, output } = createOutput(
      context,
      this.levels,
      playbackVolume * accompanimentGain,
    );
    this.previewOutput = output;
    const chord = CHORDS[id];
    const chords = chordOutput(context, input);
    const notes = kind === 'single' ? [chord.notes[0]] : chord.notes;
    notes.forEach((midi) =>
      note(
        context,
        chords,
        midi,
        context.currentTime + 0.01,
        0.3 * this.levels.chords,
        'chords',
        1.25,
      ),
    );
    if (kind === 'with-bass')
      note(
        context,
        connectGain(context, input, bassGain),
        chord.root,
        context.currentTime + 0.01,
        0.4 * this.levels.bass,
        'bass',
        1.1,
      );
  }
  dispose() {
    this.stop();
    void this.context?.close();
  }
}
const wavSampleRate = 44100;
export function wavFrames(project: Score, arranged = false): number {
  const duration = scoreLength(project, arranged) * stepSeconds(project) + 1;
  return Math.ceil(wavSampleRate * duration);
}

export function renderWav(
  project: Score,
  arranged = false,
  levels = defaultPlaybackLevels,
  warn?: (message: string) => void,
) {
  return renderOffline(project, arranged, levels, warn);
}

export function renderStem(
  song: Song,
  id: StemId,
  levels: PlaybackLevels,
  warn?: (message: string) => void,
): Promise<Blob> {
  return renderOffline(song, false, levels, warn, (sound) => {
    if (id === 'drums' ? !sound.drum : stemId(sound) !== id) return false;
    const part = playbackLayer(sound);
    return part === 'orchestra' || levels[part] > 0;
  });
}

async function renderOffline(
  project: Score,
  arranged: boolean,
  levels: PlaybackLevels,
  warn?: (message: string) => void,
  include?: SoundFilter,
) {
  const length = scoreLength(project, arranged);
  const secondsPerStep = stepSeconds(project);
  const context = new OfflineAudioContext(2, wavFrames(project, arranged), wavSampleRate);
  const sampler = await samplerFor(
    context,
    recordingRequests(project, { start: 0, end: length, arrangement: arranged }, include),
  );
  if (sampler?.warning) warn?.(sampler.warning);
  const mix = createMix(context, createOutput(context, levels).input, levels, {}, sampler, include);
  for (let step = 0; step < length; step++)
    scheduleStep(context, mix, project, step, step * secondsPerStep, arranged);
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
