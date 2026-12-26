import type { Kit } from '../music/hiphop';
import { defaultChords, defaultBass } from '../music/instruments';
import { note } from './timbres';
import { meditationBus } from './meditation';
import { sounds, scoreLength, stepSeconds } from './score';
import type { Score, Sound } from './score';
import { playbackCursor, type PlaybackRange } from './playbackCursor';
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
// Leave headroom after Web Audio's automatic compressor makeup gain.
const outputGain = 0.84;
const accompanimentGain = 2.05;
const bassGain = 1.15;
const defaultKickGain = 3.2;
const maxKickLevel = 1.45;
export const isolatedKickGain = 4.7;

export type { PlaybackRange } from './playbackCursor';

type Context = AudioContext | OfflineAudioContext;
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
    let previous = 0;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 16807) % 2147483647;
      // Round off the sharpest snare and hat transients once per buffer.
      const sample = (seed / 2147483647) * 2 - 1;
      data[i] = 0.75 * sample + 0.25 * previous;
      previous = sample;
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
  kit: Kit = 'classic',
) {
  if (volume <= 0) return;
  const punch = kit === 'punch';
  const tape = kit === 'tape';
  if (id === 'kick') {
    const kick = connectGain(context, out, Math.min(kickGain, maxKickLevel / kickVolume));
    const osc = context.createOscillator();
    // The first render block can otherwise start at the oscillator default (440 Hz).
    osc.frequency.value = punch ? 188 : tape ? 115 : 145;
    osc.frequency.setValueAtTime(osc.frequency.value, time);
    osc.frequency.exponentialRampToValueAtTime(
      punch ? 52 : tape ? 41 : 45,
      time + (punch ? 0.065 : 0.13),
    );
    osc.connect(
      envelope(
        context,
        kick,
        time,
        volume * 0.65,
        punch ? 0.18 : tape ? 0.24 : 0.22,
        punch ? 0.003 : 0.006,
      ),
    );
    osc.start(time);
    osc.stop(time + 0.25);
  } else {
    const source = context.createBufferSource();
    source.buffer = noise(context);
    if (tape) source.playbackRate.value = 0.75;
    const filter = context.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value =
      id === 'hat' ? (tape ? 5400 : punch ? 8300 : 7500) : tape ? 950 : punch ? 1800 : 1300;
    source.connect(filter);
    filter.connect(
      envelope(
        context,
        out,
        time,
        volume * (id === 'hat' ? 0.23 : 0.42),
        id === 'hat' ? (punch ? 0.032 : tape ? 0.067 : 0.045) : punch ? 0.17 : tape ? 0.105 : 0.13,
        punch ? 0.002 : 0.006,
      ),
    );
    source.start(time);
    source.stop(time + 0.2);
    if (id === 'snare') {
      const osc = context.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = punch ? 212 : tape ? 152 : 175;
      osc.connect(envelope(context, out, time, volume * 0.16, 0.09));
      osc.start(time);
      osc.stop(time + 0.12);
    }
  }
}
function limiterThreshold(levels: PlaybackLevels) {
  return -3 - 4.5 * (Math.max(1, ...Object.values(levels)) - 1);
}

function createOutput(context: Context, levels: PlaybackLevels, volume = playbackVolume) {
  const output = connectGain(context, playbackOutput(context), outputGain);
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = limiterThreshold(levels);
  limiter.knee.value = 3;
  limiter.ratio.value = 20;
  limiter.attack.value = 0;
  limiter.release.value = 0.08;
  limiter.connect(output);
  return { input: connectGain(context, limiter, volume), output, limiter };
}

function chordOutput(context: Context, destination: AudioNode) {
  // Leave room for the bass and soften stacked overtones on sustained chords.
  const low = context.createBiquadFilter();
  low.type = 'lowshelf';
  low.frequency.value = 180;
  low.gain.value = -4;
  const high = context.createBiquadFilter();
  high.type = 'highshelf';
  high.frequency.value = 850;
  high.gain.value = -5;
  low.connect(high);
  high.connect(destination);
  return low;
}

function createMix(
  context: Context,
  master: GainNode,
  levels: PlaybackLevels,
  { kickGain = defaultKickGain, solo }: Pick<PlaybackRange, 'kickGain' | 'solo'> = {},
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
    include,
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
  span: number,
  normal: number,
  lowered: number,
  hold: number,
  recovery: number,
) {
  // Finish before the next possible hit, even on a fast subdivided grid.
  level.setValueAtTime(normal, time);
  level.linearRampToValueAtTime(lowered, time + 0.004);
  level.setValueAtTime(lowered, time + Math.min(hold, span / 2));
  level.linearRampToValueAtTime(normal, time + Math.min(recovery, span));
}

function scheduleStep(
  context: Context,
  { backing, accompaniment, parts, levels, kickGain, solo, include }: ReturnType<typeof createMix>,
  project: Score,
  step: number,
  stepTime: number,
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
    const time = stepTime + (sound.offset ?? 0) * stepSeconds(project);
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
        const span = sound.duration * stepSeconds(project);
        duck(backing.gain, time, span, 1, 1 - kickLevel * 0.32, 0.024, 0.065);
        const accompanimentLevel = accompanimentGain * (1 - kickLevel * 0.4);
        duck(accompaniment.gain, time, span, accompanimentGain, accompanimentLevel, 0.012, 0.048);
      }
      if (!selected) continue;
      const gain = volume ? kickLevel / (volume * levels.kick) : kickGain;
      drum(context, outputs.kick, sound.drum, time, sound.volume, gain, volume, sound.kit);
    } else if (sound.drum)
      drum(
        context,
        outputs[sound.drum],
        sound.drum,
        time,
        sound.volume,
        undefined,
        undefined,
        sound.kit,
      );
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
        sound.velocity ?? (part === 'chords' ? 70 : 80),
        (part === 'chords' || part === 'bass') &&
          ('parts' in project && project.meditation ? 'meditation' : true),
        ...(sound.sub ? [sound.sub] : []),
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
  private ambience?: ReturnType<typeof meditationBus>;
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
  async play(
    getProject: () => Score,
    onStep: (step: number) => void,
    range?: PlaybackRange,
    onEnded?: (completed: boolean) => void,
    onNatureError?: () => void,
  ) {
    this.stop();
    const generation = this.generation;
    const context = await this.ready();
    if (generation !== this.generation) return false;
    const { input, output, limiter } = createOutput(context, this.levels);
    this.output = output;
    const initial = getProject();
    const ambience =
      'parts' in initial && initial.meditation ? meditationBus(context, input) : undefined;
    this.ambience = ambience;
    const mix = { ...createMix(context, ambience?.input ?? input, this.levels, range), limiter };
    this.mix = mix;
    this.sections = range?.liveMix ? [] : undefined;
    const cursor = playbackCursor(getProject, range);
    let previousScore: Score | undefined;
    let previousBar = -1;
    let section: SectionMix | undefined;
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
          ambience
            ?.update(!bounds.solo && 'parts' in project ? project.meditation : undefined, time)
            ?.catch(() => {
              if (generation === this.generation) onNatureError?.();
            });
          mix.solo = bounds.solo;
          if (range?.liveMix) {
            // Let the last hit of A ring out while B is being scheduled.
            const fade = repeat ? Math.max(time - 0.03, context.currentTime) : context.currentTime;
            section = this.liveSection(project, bar, step, fade, range.arrangement);
          }
          previousBar = bar;
          previousScore = project;
        }
        if (!range?.natureOnly)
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
    if (this.context) this.ambience?.stop(this.context.currentTime);
    this.ambience = undefined;
    if (this.timer) clearInterval(this.timer);
    if (this.frame) cancelAnimationFrame(this.frame);
    this.queue = [];
    for (const out of [this.output, this.previewOutput]) {
      if (out && this.context) fadeOutput(this.context, out);
    }
    this.output = undefined;
    this.previewOutput = undefined;
    this.mix = undefined;
    this.sections = undefined;
  }
  async preview(
    midiOrDrum: number | DrumId,
    instrument: Instrument = 'soft',
    melody?: { volume: number; seconds: number; velocity?: number; sub?: Sound['sub'] },
    percussion?: { kit?: Kit; hits?: number; interval?: number },
  ) {
    const generation = this.generation;
    const context = await this.ready();
    if (generation !== this.generation) return;
    const time = context.currentTime + 0.01;
    const destination = playbackOutput(context);
    if (typeof midiOrDrum === 'number') {
      if (!melody) {
        note(context, destination, midiOrDrum, time, 0.6 * this.levels.melody, instrument);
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
        melody.volume * (melody.sub ? this.levels.bass : this.levels.melody),
        instrument,
        melody.seconds,
        melody.velocity,
        false,
        melody.sub,
      );
    } else if (midiOrDrum === 'kick') {
      if (this.levels.kick === 0) return;
      if (this.previewOutput) fadeOutput(context, this.previewOutput, 0.003);
      if (this.output) {
        const level = this.output.gain;
        holdGain(level, context.currentTime);
        level.setTargetAtTime(0.05, context.currentTime, 0.003);
        level.setTargetAtTime(outputGain, time + 0.024, 0.018);
      }
      const out = connectGain(context, destination, playbackVolume);
      this.previewOutput = out;
      drum(
        context,
        out,
        midiOrDrum,
        time,
        0.75,
        isolatedKickGain * this.levels.kick,
        undefined,
        percussion?.kit,
      );
    } else {
      for (let i = 0; i < (percussion?.hits ?? 1); i++)
        drum(
          context,
          destination,
          midiOrDrum,
          time + i * (percussion?.interval ?? 0),
          0.7 * this.levels[midiOrDrum] * (1 - i * 0.12),
          undefined,
          undefined,
          percussion?.kit,
        );
    }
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
        defaultChords,
        1.25,
        70,
        true,
      ),
    );
    if (kind === 'with-bass')
      note(
        context,
        connectGain(context, input, bassGain),
        chord.root,
        context.currentTime + 0.01,
        0.4 * this.levels.bass,
        defaultBass,
        1.1,
        80,
        true,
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

export function renderWav(project: Score, arranged = false, levels = defaultPlaybackLevels) {
  return renderOffline(project, arranged, levels);
}

export function renderStem(song: Song, id: StemId, levels: PlaybackLevels): Promise<Blob> {
  return renderOffline(song, false, levels, (sound) => {
    if (id === 'drums' ? !sound.drum : stemId(sound) !== id) return false;
    const part = playbackLayer(sound);
    return part === 'orchestra' || levels[part] > 0;
  });
}

async function renderOffline(
  project: Score,
  arranged: boolean,
  levels: PlaybackLevels,
  include?: SoundFilter,
) {
  return encodeWav(await renderBuffer(project, arranged, levels, include));
}

async function renderBuffer(
  project: Score,
  arranged: boolean,
  levels: PlaybackLevels,
  include?: SoundFilter,
  repeat = false,
) {
  const length = scoreLength(project, arranged);
  const secondsPerStep = stepSeconds(project);
  const context = new OfflineAudioContext(2, wavFrames(project, arranged), wavSampleRate);
  const { input, output } = createOutput(context, levels);
  let master = input;
  if (!include && 'parts' in project && project.meditation) {
    const ambience = meditationBus(context, input);
    await ambience.update(project.meditation, 0);
    master = ambience.input;
    if (!repeat) {
      output.gain.setValueAtTime(outputGain, length * secondsPerStep);
      output.gain.linearRampToValueAtTime(0, context.length / wavSampleRate);
    }
  }
  const mix = createMix(context, master, levels, {}, include);
  for (let step = 0; step < length; step++)
    scheduleStep(context, mix, project, step, step * secondsPerStep, arranged);
  if (repeat) {
    // Crossfade two takes of the opening so its attacks survive the overlap.
    const period = (context.length - wavSampleRate) / wavSampleRate;
    for (let step = 0; step < length && step * secondsPerStep < 1; step++)
      scheduleStep(context, mix, project, step, period + step * secondsPerStep, arranged);
  }
  return context.startRendering();
}

export async function renderMeditationWav(song: Song, minutes: number, levels: PlaybackLevels) {
  if (!song.meditation || !Number.isInteger(minutes) || minutes < 1 || minutes > 60)
    throw new RangeError('명상 음악과 재생 시간을 확인해 주세요.');
  const buffer = await renderBuffer(song, false, levels, undefined, true);
  return repeatWav(buffer, buffer.length - wavSampleRate, minutes * 60);
}

function writeHeader(view: DataView, channels: number, sampleRate: number, frames: number) {
  const bytes = frames * channels * 2;
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, 'RIFF');
  view.setUint32(4, bytes + 36, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, bytes, true);
}

type Samples = Pick<AudioBuffer, 'numberOfChannels' | 'length' | 'sampleRate' | 'getChannelData'>;

// Reuse one PCM cycle as Blob slices, even for an hour-long recording.
export function repeatWav(buffer: Samples, period: number, seconds: number) {
  const { numberOfChannels: channels, sampleRate } = buffer;
  const frames = Math.round(seconds * sampleRate);
  const stride = channels * 2;
  const header = new DataView(new ArrayBuffer(44));
  writeHeader(header, channels, sampleRate, frames);
  const overlap = Math.min(period, buffer.length - period);
  const samples = Array.from({ length: channels }, (_, i) => buffer.getChannelData(i));
  function pcm(start: number, length: number, fade = false) {
    const view = new DataView(new ArrayBuffer(length * stride));
    for (let i = 0; i < length; i++) {
      const position = start + i;
      const frame = position % period;
      const gain = fade
        ? Math.min(1, position / (3 * sampleRate), (frames - 1 - position) / (8 * sampleRate))
        : 1;
      for (let c = 0; c < channels; c++) {
        const row = samples[c];
        let value = row[frame];
        if (frame < overlap) {
          const amount = frame / overlap;
          value = row[period + frame] * (1 - amount) + value * amount;
        }
        view.setInt16(
          i * stride + c * 2,
          Math.round(Math.max(-1, Math.min(1, value * gain)) * 32767),
          true,
        );
      }
    }
    return new Blob([view]);
  }
  const intro = Math.min(frames, 3 * sampleRate);
  const end = Math.max(intro, frames - 8 * sampleRate);
  const parts: BlobPart[] = [header, pcm(0, intro, true)];
  if (end > intro) {
    const cycle = pcm(0, Math.min(period, end));
    for (let i = intro; i < end;) {
      const offset = i % period;
      const length = Math.min(end - i, period - offset);
      parts.push(cycle.slice(offset * stride, (offset + length) * stride));
      i += length;
    }
  }
  parts.push(pcm(end, frames - end, true));
  return new Blob(parts, { type: 'audio/wav' });
}

export function encodeWav(buffer: Samples) {
  const channels = buffer.numberOfChannels;
  const data = new ArrayBuffer(44 + buffer.length * channels * 2);
  const view = new DataView(data);
  writeHeader(view, channels, buffer.sampleRate, buffer.length);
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
