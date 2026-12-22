import { describe, expect, it } from 'vitest';
import { develop, transformations, type Transformation } from '../development';
import { sectionLevel } from '../energy';
import { arrangeThemes, forms, type FormId } from '../forms';
import {
  changeMeter,
  drumOrder,
  maxSongBars,
  newSong,
  parseSong,
  songBars,
  withThemeLibrary,
} from '../song';
import {
  assemble,
  contour,
  durationTarget,
  fit,
  layout,
  naturalBars,
  placement,
  secondsPerBar,
  total,
} from './design';

function score() {
  const song = changeMeter(newSong(-1, 2), { signature: '7/8 (2+2+3)', division: 2 })!;
  song.tonic = 2;
  const p = song.parts[0];
  p.label = '첫 주제';
  p.melody[0] = 66;
  p.melody[18] = 71;
  p.lengths[18] = 5;
  p.strengths[18] = 95;
  p.bassline = Array(28).fill(null);
  p.bassline[0] = 38;
  p.bassline[16] = 45;
  p.harmony = {
    bass: true,
    chords: ['D', 'A'],
    patterns: [{ style: 'pop-steady', chords: [0, 8], bass: [0, 4] }, null],
  };
  for (const [i, id] of drumOrder.entries()) {
    p.drums[id][i] = true;
    p.drums[id][20 + i] = true;
  }
  p.texture = [
    { energy: 40, layers: { hat: false } },
    { energy: 80, layers: { snare: true } },
  ];
  const voice = { volume: 75, threshold: 55, muted: false };
  p.orchestra = [
    { ...voice, style: 'strings', instrument: 'violin', bars: [true, false] },
    { ...voice, style: 'arp', instrument: 'harp', bars: [null, true] },
  ];
  return withThemeLibrary(song);
}

describe('곡 전체 구조 설계', () => {
  it('보관함이 없는 곡에서도 같은 구간을 복제하면 하나의 주제를 참조한다', () => {
    const song = newSong(-1, 2);
    const [r] = layout(song, 'current');
    const copy = assemble(song, [r, r])!;
    expect(copy.parts[1].theme).toBe(copy.parts[0].theme);
    expect(copy.parts[1].repeat).toBe(true);
    expect(copy.themes).toHaveLength(1);
  });
  it('4분음표 기준의 템포와 박자로 목표 시간을 가장 가까운 마디 수로 환산한다', () => {
    const song = { ...newSong(0), bpm: 120 };
    expect(secondsPerBar(song)).toBe(2);
    expect(durationTarget(song, 0)).toBe(0);
    expect(durationTarget(song, -1)).toBe(0);
    expect(durationTarget(song, 0.1)).toBe(1);
    expect(durationTarget(song, 8.9)).toBe(4);
    expect(durationTarget(song, 9)).toBe(5);
    for (const division of [1, 3, 8] as const) {
      const compound = { ...song, meter: { signature: '6/8' as const, division } };
      expect(secondsPerBar(compound)).toBe(1.5);
      expect(durationTarget(compound, 60)).toBe(40);
    }
    expect(secondsPerBar({ ...score(), bpm: 60 })).toBe(3.5);
  });

  it('잠긴 구간을 제외하고 비율에 맞춰 배분하며 짧은 도입도 한 마디 이상 보장한다', () => {
    const row = placement(newSong(0).parts[0]);
    const rows = [1, 4, 8].map((bars, i) => ({ ...row, bars, locked: i === 1 }));
    const sizes = (target: number) => fit(rows, target)?.map((r) => r.bars);
    expect(sizes(22)).toEqual([2, 4, 16]);
    expect(sizes(7)).toEqual([1, 4, 2]);
    expect(sizes(6)).toEqual([1, 4, 1]);
    expect(sizes(5)).toBeUndefined();
    for (let n = 6; n <= maxSongBars; n++) {
      const result = fit(rows, n)!;
      expect(total(result)).toBe(n);
      expect(result[1]).toEqual(rows[1]);
      expect(result.every((r) => r.bars >= 1 && Number.isInteger(r.bars))).toBe(true);
    }
    expect(rows.map((r) => r.bars)).toEqual([1, 4, 8]);
    expect(fit([row, row, row], 5)?.map((r) => r.bars)).toEqual([2, 2, 1]);
  });

  it('전부 잠그면 현재 길이만 허용하고 비어 있거나 잘못된 마디 수는 적용하지 않는다', () => {
    const song = newSong(0);
    const rows = [{ ...placement(song.parts[0]), locked: true }];
    expect(fit(rows, 4)).toEqual(rows);
    expect(fit(rows, 5)).toBeNull();
    expect(fit(rows, 3)).toBeNull();
    expect(fit([], 1)).toBeNull();
    expect(assemble(song, [])).toBeNull();
    for (const bars of [0, -1, 1.5, NaN, Infinity, maxSongBars + 1]) {
      expect(fit(layout(song, 'current'), bars)).toBeNull();
      expect(assemble(song, [{ ...rows[0], bars }])).toBeNull();
    }
    const full = { ...rows[0], bars: maxSongBars };
    expect(assemble(song, [full, ...rows])).toBeNull();
    expect(songBars(parseSong(assemble(song, [full])))).toBe(maxSongBars);
  });

  it('고조, 중반·후반 절정, 강약 교차를 배치하되 잠금과 단일 구간을 유지한다', () => {
    const rows = layout(score(), 'pop');
    const energies = (kind: Parameters<typeof contour>[1]) =>
      contour(rows, kind).map((r) => r.energy);
    expect(energies('rise')).toEqual([32, 49, 65, 82, 98]);
    expect(energies('arch')).toEqual([32, 65, 98, 65, 32]);
    expect(energies('late')).toEqual([32, 54, 76, 98, 32]);
    expect(energies('waves')).toEqual([32, 98, 32, 98, 32]);
    rows[2].locked = true;
    expect(energies('arch')).toEqual([32, 65, 72, 65, 32]);
    expect(contour(rows.slice(0, 1), 'late')).toEqual([rows[0]]);
    expect(contour([], 'arch')).toEqual([]);
    expect(rows.map((r) => r.energy)).toEqual([30, 55, 72, 98, 35]);
  });

  it('홀수 박자에서 모든 악기와 마디별 설정을 유지·축소·반복하고 복사본을 분리한다', () => {
    const song = score();
    const before = structuredClone(song);
    const [row] = layout(song, 'current');
    const p = row.seed;
    const next = assemble(song, [row, { ...row, bars: 1 }, { ...row, bars: 5 }])!;
    expect(next.parts[0]).toEqual(p);
    expect(next.parts.map((part) => part.repeat)).toEqual([undefined, true, true]);
    for (const [idx, bars] of [
      [1, 1],
      [2, 5],
    ]) {
      const part = next.parts[idx];
      function expected<T>(lane: T[], length = bars) {
        return [...lane, ...lane, ...lane].slice(0, length);
      }
      for (const key of ['melody', 'lengths', 'strengths', 'bassline'] as const)
        expect(part[key]).toEqual(expected(p[key]!, 14 * bars));
      for (const id of drumOrder) expect(part.drums[id]).toEqual(expected(p.drums[id], 14 * bars));
      expect(part.harmony.chords).toEqual(expected(p.harmony.chords));
      expect(part.harmony.patterns).toEqual(expected(p.harmony.patterns!));
      expect(part.texture).toEqual(expected(p.texture!));
      expect(part.orchestra).toEqual(p.orchestra!.map((v) => ({ ...v, bars: expected(v.bars) })));
    }
    expect(parseSong(JSON.parse(JSON.stringify(next)))).toEqual(next);
    const repeated = next.parts[2];
    repeated.texture![2]!.layers!.hat = true;
    repeated.harmony.patterns![2]!.bass.push(9);
    expect(repeated.texture![0]).toEqual(p.texture![0]);
    expect(repeated.harmony.patterns![0]).toEqual(p.harmony.patterns![0]);
    next.parts[0].orchestra![0].bars[0] = false;
    expect(next.themes).toEqual(before.themes);
    expect(song).toEqual(before);
  });

  it('줄인 구간 끝에서 걸친 음만 자르고 역할, 이름, 평균 에너지를 반영한다', () => {
    const song = score();
    const p = song.parts[0];
    p.melody[12] = 69;
    p.lengths[12] = 5;
    p.repeat = true;
    const row = placement(p);
    const next = assemble(song, [
      { ...row, bars: 1, role: '도입', label: '  ' },
      { ...row, energy: 30, label: '   새 이름  ' },
    ])!;
    const [intro, theme] = next.parts;
    expect(intro.lengths[12]).toBe(2);
    expect(intro.repeat).toBeUndefined();
    expect(intro.label).toBeUndefined();
    expect(intro.role).toBe('도입');
    expect(theme.label).toBe('새 이름');
    expect(theme.lengths[12]).toBe(5);
    expect(sectionLevel(theme)).toBe(30);
    expect(theme.texture?.map((t) => t?.layers)).toEqual(p.texture?.map((t) => t?.layers));
    expect(parseSong(next)).toEqual(next);
  });

  it('모든 형식에서 기존 주제 배치와 같은 순서, 역할, 변주와 에너지를 사용한다', () => {
    const song = score();
    song.parts[0].melody[0] = 72;
    const before = structuredClone(song);
    expect(layout(song, 'current')[0].seed.melody[0]).toBe(72);
    for (const form of Object.keys(forms) as FormId[]) {
      const next = assemble(song, layout(song, form))!;
      expect(next).toEqual(arrangeThemes(song, form));
      expect(parseSong(next)).toEqual(next);
    }
    expect(song).toEqual(before);
  });

  it('원래 조성을 적용한 변주 뒤에 길이를 조정하고 두 배 확대만 기본 마디 수를 늘린다', () => {
    const song = score();
    const before = structuredClone(song);
    const [row] = layout(song, 'current');
    for (const variation of Object.keys(transformations) as Transformation[]) {
      const variant = { ...row, variation };
      const bars = naturalBars(variant);
      expect(bars).toBe(variation === 'expand' ? 4 : 2);
      const next = assemble(song, [{ ...variant, bars }])!;
      expect(next.parts[0]).toEqual(develop(row.seed, variation, song.tonic));
      expect(parseSong(next)).toEqual(next);
    }
    const shortened = assemble(song, [{ ...row, variation: 'expand', bars: 3 }])!;
    expect(shortened.parts[0].harmony.chords).toEqual(['D', 'D', 'A']);
    expect(song).toEqual(before);
  });
});
