import { voices } from '../music/instruments';
import { defaultMeter } from '../music/meter';
import { partLabel, partRange, songBars, type Song } from '../music/song';
import { zipFiles } from '../shared/zip';
import { renderStem, renderWav, stemId, wavFrames, type StemId } from './engine';
import { renderMultitrackMidi } from './midi';
import type { PlaybackLevels } from './playbackLevels';
import { sounds } from './score';

const titles: Record<StemId, string> = {
  melody: '멜로디',
  chords: '화음',
  bass: '베이스',
  layer1: '추가 악기 1',
  layer2: '추가 악기 2',
  layer3: '추가 악기 3',
  layer4: '추가 악기 4',
  drums: '드럼',
  kick: '킥',
  snare: '스네어',
  hat: '하이햇',
};
export type Stem = {
  id: StemId;
  title: string;
  filename: string;
  instruments: string[];
  sections: number[];
};
export type Options = { mix: boolean; midi: boolean };
export type Progress = { done: number; total: number; label: string };
export type ExportResult = { blob: Blob; warnings: string[] };

function makeStem(id: StemId): Stem {
  const n = Object.keys(titles).indexOf(id) + 1;
  return {
    id,
    title: titles[id],
    filename: String(n).padStart(2, '0') + '-' + id + '.wav',
    instruments: [],
    sections: [],
  };
}

// Count actually scheduled attacks instead of assuming every written lane sounds.
// A slot can play different instruments in different sections of the same song.
export function availableStems(song: Song, levels: PlaybackLevels, split: boolean) {
  const rows = new Map<StemId, Stem>();
  for (const [idx, part] of song.parts.entries()) {
    const local = { ...song, parts: [part] };
    for (let tick = 0; tick < part.melody.length; tick++) {
      for (const event of sounds(local, tick)) {
        const lane = stemId(event);
        if (lane in levels && !levels[lane as keyof PlaybackLevels]) continue;
        const id = event.drum && !split ? 'drums' : lane;
        const row = rows.get(id) ?? makeStem(id);
        rows.set(id, row);
        if (row.sections.at(-1) !== idx) row.sections.push(idx);
        const name = event.drum
          ? titles[event.drum]
          : event.instrument === 'bass'
            ? '기본 베이스'
            : event.instrument === 'chords'
              ? '기본 화음'
              : voices[event.instrument];
        if (!row.instruments.includes(name)) row.instruments.push(name);
      }
    }
  }
  return [...rows.values()].sort((a, b) => a.filename.localeCompare(b.filename));
}

export function waveBytes(song: Song, count: number) {
  return count * (44 + wavFrames(song) * 4);
}

function notes(song: Song, stems: Stem[], options: Options, warnings: string[]) {
  const lines = [
    song.name,
    song.bpm + ' BPM · ' + (song.meter ?? defaultMeter).signature + ' · ' + songBars(song) + '마디',
    'WAV · 44.1 kHz · 16 bit · stereo · ' + wavFrames(song) + ' frames',
    '모든 WAV를 첫 마디의 같은 위치에 놓으세요. 앞부분의 쉼과 마지막 잔향 1초도 포함합니다.',
    '파일마다 리미터가 작동해 파트를 합친 소리와 전체 믹스가 다를 수 있습니다.',
    ...(options.mix
      ? ['00-mix.wav는 비교용입니다. 파트별 파일을 함께 재생할 때는 꺼 주세요.']
      : []),
    ...(options.midi
      ? [
          'song.mid는 곡 전체의 트랙 분리 MIDI입니다. WAV 선택 범위와 관계없이 전체 파트를 포함합니다.',
        ]
      : []),
    '',
    '파트별 파일',
    ...stems.map((s) => s.filename + ' · ' + s.title + ' · ' + s.instruments.join(', ')),
    '',
    '구간별 파일',
    ...song.parts.map(
      (p, i) =>
        partRange(song, i) +
        ' · ' +
        partLabel(p) +
        ' · ' +
        (stems
          .filter((s) => s.sections.includes(i))
          .map((s) => s.filename)
          .join(', ') || '쉼'),
    ),
    ...(warnings.length ? ['', '녹음 안내', ...warnings] : []),
  ];
  return new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/plain;charset=utf-8' });
}

// Render one file at a time so the browser need only schedule one audio graph.
// An in-flight OfflineAudioContext can finish after cancellation. Never deliver it.
export async function exportStems(
  song: Song,
  levels: PlaybackLevels,
  stems: Stem[],
  options: Options,
  signal: AbortSignal,
  report: (value: Progress) => void,
): Promise<ExportResult> {
  signal.throwIfAborted();
  if (!stems.length) throw Error('저장할 파트를 선택해 주세요.');
  const files: { name: string; blob: Blob }[] = [];
  const warnings = new Set<string>();
  const total = stems.length + Number(options.mix) + 1;
  async function render(stem?: Stem) {
    signal.throwIfAborted();
    const title = stem?.title ?? '전체 믹스';
    report({ done: files.length, total, label: title + ' 만드는 중' });
    signal.throwIfAborted();
    const warn = (message: string) => warnings.add(title + ' · ' + message);
    const blob = stem
      ? await renderStem(song, stem.id, levels, warn)
      : await renderWav(song, false, levels, warn);
    signal.throwIfAborted();
    files.push({ name: stem?.filename ?? '00-mix.wav', blob });
  }
  for (const stem of stems) await render(stem);
  if (options.mix) await render();
  report({ done: files.length, total, label: 'ZIP 묶는 중' });
  signal.throwIfAborted();
  if (options.midi) files.push({ name: 'song.mid', blob: renderMultitrackMidi(song) });
  files.push({ name: 'README.txt', blob: notes(song, stems, options, [...warnings]) });
  const blob = await zipFiles(files, signal);
  signal.throwIfAborted();
  return { blob, warnings: [...warnings] };
}
