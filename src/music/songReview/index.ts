import {
  defaultPlaybackLevels,
  playbackParts,
  type PlaybackLevels,
} from '../../audio/playbackLevels';
import { voices } from '../instruments';
import { enabled } from '../orchestra';
import { pitchName } from '../pitches';
import { barPosition, drumOrder, partBars, type Song } from '../song';
import { material } from './material';
import { range, runs, scan, span, type Bar, type Finding, type Review } from './scan';
export type { Finding } from './scan';

function silence({ bars }: Review, findings: Finding[]) {
  const partial = bars.filter((b) => b.muted.size && b.hits.length);
  if (partial.length) {
    const names = playbackParts
      .filter(([id]) => partial.some((b) => b.muted.has(id)))
      .map(([, name]) => name);
    findings.push({
      ...span(partial[0], partial.at(-1)!),
      category: '편성',
      severity: '확인',
      target: 'mix',
      title: '소리 설정에서 꺼진 파트',
      detail:
        partial.length +
        '개 마디에서 ' +
        names.join(' · ') +
        ' 파트의 연주가 음량 0으로 설정돼 있어요.',
      advice: 'WAV에도 반영돼요. 이 파트를 함께 들으려면 소리 설정에서 음량을 올리세요.',
    });
  }
  for (const run of runs(bars, (b) => b.silence)) {
    const a = run[0],
      b = run.at(-1)!;
    const empty = a.silence === 'empty';
    const muted = a.silence === 'mix';
    const whole = bars.every((b) => !b.hits.length);
    findings.push({
      ...span(a, b),
      category: empty ? '구조' : '편성',
      severity: whole || !empty ? '확인' : '제안',
      target: empty ? 'notes' : muted ? 'mix' : 'texture',
      title: empty
        ? '연주할 음이 없는 마디'
        : muted
          ? '음량 설정으로 들리지 않는 마디'
          : '입력한 음이 합주에서 쉬어요',
      detail:
        range(a, b) +
        (empty
          ? '에서 연주되는 음이나 드럼 타격이 없어요.'
          : '에 음이 있지만 지금 설정으로는 모든 파트가 쉬어요.'),
      advice: empty
        ? whole
          ? '음표 하나나 드럼 한 박으로 시작해 보세요.'
          : '의도한 쉼인지 앞뒤와 함께 들어 보세요. 빈 마디를 채우려면 주제의 일부를 옮겨 보세요.'
        : muted
          ? '소리 설정과 구간 음량, 강약 곡선, 추가 악기의 음소거를 확인하세요.'
          : '마디별 합류와 쉼, 에너지, 마지막 한 박 쉼을 확인하세요.',
    });
  }
}

function orchestra({ sections, song }: Review, findings: Finding[]) {
  const gaps = sections.map((bars, i) => {
    const part = song.parts[i];
    if (!part.orchestra || !bars.some((b) => b.hits.length)) return { bars, summary: '' };
    const missing: string[] = [];
    for (const [j, v] of part.orchestra.entries()) {
      if (bars.some((b) => b.parts.has(3 + j)) || !bars.some((_, k) => enabled(part, v, k)))
        continue;
      const source =
        v.style === 'sub'
          ? '베이스'
          : v.style === 'answer'
            ? v.answers?.some((notes) => notes !== null)
              ? '응답 선율의 음'
              : '선율 뒤 여백'
            : v.style === 'octave' || v.style === 'third'
              ? '멜로디'
              : '코드';
      missing.push(j + 1 + '번 ' + voices[v.instrument].split(' · ')[0] + '(' + source + ')');
    }
    return { bars, summary: missing.join(', ') };
  });
  for (const group of runs(gaps, (g) => g.summary)) {
    const a = group[0].bars[0],
      b = group.at(-1)!.bars.at(-1)!;
    findings.push({
      ...span(a, b),
      category: '편성',
      severity: '확인',
      target: 'orchestra',
      title: '합류해도 연주할 음이 없는 악기',
      detail: range(a, b) + '에서 합류하도록 설정한 다음 악기의 연주가 없어요. ' + group[0].summary,
      advice: '괄호 안의 소재가 있는 마디에 합류시키거나, 다른 연주 방식으로 바꿔 보세요.',
    });
  }
}

function sameInstruments(a: Bar, b: Bar) {
  return (
    a.instruments.size === b.instruments.size &&
    [...a.instruments].every((k) => b.instruments.has(k))
  );
}

function form({ sections, bars, grid, song }: Review, findings: Finding[]) {
  const repeats = runs(sections, (section) =>
    section.some((b) => b.hits.length) ? JSON.stringify(section.map((b) => b.hits)) : undefined,
  );
  for (const run of repeats) {
    if (run.length < 2) continue;
    const a = run[0][0],
      b = run.at(-1)!.at(-1)!;
    if (b.index - a.index < 3) continue;
    findings.push({
      ...span(a, b),
      category: '구조',
      severity: '제안',
      target: 'structure',
      title: '같은 구간이 연속으로 들려요',
      repeat: true,
      detail:
        range(a, b) +
        '에서 ' +
        run[0].length +
        '마디의 연주와 음색, 세기가 ' +
        run.length +
        '개 구간에 걸쳐 같아요.',
      advice:
        '반복에 변화를 주고 싶다면 두 번째 구간의 끝 두 박만 바꾸거나 악기를 하나씩 합류시켜 보세요.',
    });
  }
  let contrast = false;
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1].at(-1)!,
      b = sections[i][0];
    if (!a.hits.length || !b.hits.length) continue;
    const exit = a.lines.at(-1),
      entry = b.lines[0];
    const leap =
      exit && entry && exit.at + exit.duration >= grid.starts.at(-1)! && entry.at < grid.beats[0]
        ? Math.abs(exit.midi - entry.midi)
        : 0;
    const shift = Math.abs(b.level - a.level) >= 40 && Math.abs(b.parts.size - a.parts.size) >= 2;
    if (!song.parts[i - 1].dropout && (leap > 12 || shift)) {
      findings.push({
        ...span(a, b),
        category: '연결',
        severity: '제안',
        target: 'transition',
        title: leap > 12 ? '구간 경계에서 멜로디가 크게 뛰어요' : '경계에서 편성이 크게 바뀌어요',
        detail:
          range(a, b) +
          ' 사이에 ' +
          (leap > 12
            ? '선율이 ' +
              pitchName(exit!.midi) +
              ' → ' +
              pitchName(entry!.midi) +
              '로 ' +
              leap +
              '반음 이동해요.'
            : '에너지가 ' +
              a.level +
              '% → ' +
              b.level +
              '%, 연주 파트가 ' +
              a.parts.size +
              '개 → ' +
              b.parts.size +
              '개로 바뀌어요.'),
        advice:
          leap > 12
            ? '강한 시작을 살리거나, 두 음 사이를 잇는 경과음을 비교해 보세요.'
            : '급격한 변화를 강조하거나, 한 마디 연결구로 미리 다음 구간의 리듬을 들려주세요.',
      });
    }
    if (
      song.parts[i].role === '후렴' &&
      song.parts[i - 1].role !== '후렴' &&
      !song.parts[i - 1].dropout &&
      a.level === b.level &&
      sameInstruments(a, b) &&
      !contrast &&
      leap <= 12
    ) {
      contrast = true;
      const drums = a.hits.some((hit) => hit.drum);
      findings.push({
        ...span(a, b),
        category: '구조',
        severity: '제안',
        target: 'texture',
        title: '후렴도 같은 편성으로 시작해요',
        ...(drums && { drumRestBar: a.index }),
        detail:
          range(a, b) +
          '에서 에너지 ' +
          b.level +
          '%와 연주 파트 ' +
          b.parts.size +
          '개가 그대로 이어져요.',
        advice: drums
          ? `${a.index + 1}마디의 드럼을 쉬면 후렴 첫 박이 더 또렷하게 들리는지 비교해 보세요.`
          : '후렴 시작을 강조하려면 앞 구간에서 연주하는 악기 하나를 잠시 쉬게 해 보세요.',
      });
    }
  }
  if (
    !contrast &&
    sections.length >= 2 &&
    bars.length >= 8 &&
    !findings.some((f) => f.category === '구조')
  ) {
    const a = bars[0],
      b = bars.at(-1)!;
    const levels = bars.map((bar) => bar.level);
    const low = Math.min(...levels),
      high = Math.max(...levels);
    if (a.hits.length && low + 5 >= high && bars.every((bar) => sameInstruments(a, bar)))
      findings.push({
        ...span(a, b),
        category: '구조',
        severity: '제안',
        target: 'texture',
        title: '곡 전체의 편성과 에너지가 일정해요',
        detail:
          bars.length +
          '마디 내내 같은 ' +
          a.parts.size +
          '개 파트가 연주하고 에너지의 최고·최저 차이는 ' +
          (high - low) +
          '%p예요.',
        advice: '점진적인 변화를 원하면 첫 구간의 에너지를 낮춰 뒤 구간과 비교해 보세요.',
      });
  }
}

export function reviewDraft(song: Song, item: Finding): Song | null {
  if (item.drumRestBar === undefined) return null;
  const position = barPosition(song, item.drumRestBar);
  if (!position) return null;
  const { idx, bar } = position;
  const part = song.parts[idx];
  const texture = part.texture ? [...part.texture] : Array<null>(partBars(part)).fill(null);
  const previous = texture[bar];
  if (drumOrder.every((drum) => previous?.layers?.[drum] === false)) return null;
  texture[bar] = {
    ...previous,
    layers: { ...previous?.layers, kick: false, snare: false, hat: false },
  };
  const parts = [...song.parts];
  parts[idx] = { ...part, texture };
  return { ...song, parts };
}

export function review(song: Song, levels: PlaybackLevels = defaultPlaybackLevels): Finding[] {
  const data = scan(song, levels);
  const findings: Finding[] = [];
  silence(data, findings);
  orchestra(data, findings);
  form(data, findings);
  material(data, findings);
  return findings.sort(
    (a, b) =>
      Number(b.severity === '확인') - Number(a.severity === '확인') ||
      Number(b.drumRestBar !== undefined) - Number(a.drumRestBar !== undefined) ||
      a.start - b.start,
  );
}
