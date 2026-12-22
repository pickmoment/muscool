import { afterEach, describe, expect, it, vi } from 'vitest';
import { voices } from '../music/instruments';
import { newSong } from '../music/song';
import { renderStem, renderWav, wavFrames } from './engine';
import { defaultPlaybackLevels as levels } from './playbackLevels';
import { availableStems, exportStems, waveBytes, type Progress } from './stemExport';

vi.mock('./engine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./engine')>()),
  renderStem: vi.fn(),
  renderWav: vi.fn(),
}));
afterEach(() => {
  vi.resetAllMocks();
});

function example() {
  const song = newSong(-1, 1);
  const part = song.parts[0];
  part.label = '도입';
  part.melody[0] = 60;
  part.instrument = 'upright';
  part.drums.kick[0] = part.drums.snare[4] = part.drums.hat[6] = true;
  part.harmony = { chords: ['C'], bass: true };
  part.orchestra = [
    { instrument: 'violin', style: 'octave', volume: 65, threshold: 0, muted: false, bars: [null] },
  ];
  part.orchestra.push({ ...part.orchestra[0], muted: true });
  const next = structuredClone(part);
  next.instrument = 'pluck';
  next.label = '전개';
  next.orchestra![0].instrument = 'fluteLive';
  next.drums.kick.fill(false);
  song.parts.push(next);
  return song;
}

async function unpack(blob: Blob) {
  const zip = new DataView(await blob.arrayBuffer());
  const files = new Map<string, Blob>();
  let pos = 0;
  while (zip.getUint32(pos, true) === 0x04034b50) {
    const size = zip.getUint32(pos + 18, true);
    const end = pos + 30 + zip.getUint16(pos + 26, true);
    const name = await blob.slice(pos + 30, end).text();
    const start = end + zip.getUint16(pos + 28, true);
    files.set(name, blob.slice(start, start + size));
    pos = start + size;
  }
  return files;
}

describe('파트별 WAV 묶음', () => {
  it('구간별 악기 교체와 실제 연주 위치를 추적하고 무음은 제외한다', () => {
    const song = example();
    const rows = availableStems(song, levels, false);
    expect(rows.map((r) => r.id)).toEqual(['melody', 'chords', 'bass', 'layer1', 'drums']);
    expect(rows[0].instruments).toEqual([voices.upright, voices.pluck]);
    expect(rows[3].instruments).toEqual([voices.violin, voices.fluteLive]);
    expect(rows[3].sections).toEqual([0, 1]);
    const split = availableStems(song, { ...levels, melody: 0, bass: 0 }, true);
    expect(split.map((r) => r.id)).toEqual(['chords', 'layer1', 'kick', 'snare', 'hat']);
    expect(split[2].sections).toEqual([0]);
    expect(
      availableStems(song, { ...levels, snare: 0, hat: 0 }, false).at(-1)?.instruments,
    ).toEqual(['킥']);
    expect(availableStems(newSong(-1, 1), levels, false)).toEqual([]);
    expect(waveBytes(song, 3)).toBe(3 * (44 + 4 * wavFrames(song)));
  });
  it('선택한 WAV, 비교용 믹스, 전체 MIDI와 중복 없는 녹음 안내를 기록한다', async () => {
    const song = example();
    const rows = availableStems(song, levels, true).filter((r) => r.id === 'kick');
    vi.mocked(renderStem).mockImplementation(async (_, id, __, warn) => {
      warn?.('녹음 경고');
      warn?.('녹음 경고');
      return new Blob([id]);
    });
    vi.mocked(renderWav).mockResolvedValue(new Blob(['mix']));
    const progress: Progress[] = [];
    const { blob, warnings } = await exportStems(
      song,
      levels,
      rows,
      { mix: true, midi: true },
      new AbortController().signal,
      (p) => progress.push(p),
    );
    expect(progress.map((p) => [p.done, p.total])).toEqual([
      [0, 3],
      [1, 3],
      [2, 3],
    ]);
    expect(warnings).toEqual(['킥 · 녹음 경고']);
    const files = await unpack(blob);
    expect([...files.keys()]).toEqual([rows[0].filename, '00-mix.wav', 'song.mid', 'README.txt']);
    expect(await files.get(rows[0].filename)!.text()).toBe('kick');
    expect(await files.get('00-mix.wav')!.text()).toBe('mix');
    const midi = files.get('song.mid')!;
    expect(await midi.slice(0, 4).text()).toBe('MThd');
    expect(new DataView(await midi.arrayBuffer()).getUint16(8)).toBe(1);
    const notes = await files.get('README.txt')!.text();
    expect(notes).toContain(song.bpm + ' BPM · 4/4 · 2마디');
    expect(notes).toContain('1마디 · 도입 · ' + rows[0].filename);
    expect(notes).toContain('2마디 · 전개 · 쉼');
    expect(notes.match(/녹음 경고/g)).toHaveLength(1);
  });
  it('기본 설정에서는 선택된 파일과 안내만 포함한다', async () => {
    const song = example();
    const rows = availableStems(song, levels, false).slice(0, 1);
    vi.mocked(renderStem).mockResolvedValue(new Blob(['melody']));
    const { blob } = await exportStems(
      song,
      levels,
      rows,
      { mix: false, midi: false },
      new AbortController().signal,
      vi.fn(),
    );
    const files = await unpack(blob);
    expect([...files.keys()]).toEqual([rows[0].filename, 'README.txt']);
    expect(renderWav).not.toHaveBeenCalled();
  });
  it('선택이 비었거나 이미 중단된 작업은 시작하지 않는다', async () => {
    const song = example();
    const ctrl = new AbortController();
    const options = { mix: true, midi: true };
    await expect(exportStems(song, levels, [], options, ctrl.signal, vi.fn())).rejects.toThrow(
      '선택',
    );
    ctrl.abort();
    await expect(
      exportStems(song, levels, availableStems(song, levels, true), options, ctrl.signal, vi.fn()),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(renderStem).not.toHaveBeenCalled();
    expect(renderWav).not.toHaveBeenCalled();
  });
  it.each(['렌더링', 'ZIP'])(
    '%s 도중 중단하면 다음 파일이나 최종 묶음을 만들지 않는다',
    async (stage) => {
      const song = example();
      const ctrl = new AbortController();
      const rows = availableStems(song, levels, false);
      vi.mocked(renderStem).mockImplementation(async () => {
        if (stage === '렌더링') ctrl.abort();
        return new Blob(['audio']);
      });
      await expect(
        exportStems(song, levels, rows, { mix: false, midi: true }, ctrl.signal, (p) => {
          if (p.done === rows.length) ctrl.abort();
        }),
      ).rejects.toMatchObject({ name: 'AbortError' });
      expect(renderStem).toHaveBeenCalledTimes(stage === '렌더링' ? 1 : rows.length);
    },
  );
});
