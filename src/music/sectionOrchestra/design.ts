import type { Instrument } from '../instruments';
import { maxVoices, type Voice, type Style } from '../orchestra';
import { partBars, type Part, type Song } from '../song';

export const roles: Record<
  Style,
  { title: string; instrument: Instrument; threshold: number; volume: number; hint: string }
> = {
  pad: {
    title: '패드 지속음',
    instrument: 'pad',
    threshold: 25,
    volume: 40,
    hint: '코드를 긴 화음으로 받쳐요.',
  },
  strings: {
    title: '스트링 화음',
    instrument: 'strings',
    threshold: 55,
    volume: 46,
    hint: '코드의 구성음을 현악 합주로 펼쳐요.',
  },
  strum: {
    title: '기타 스트럼',
    instrument: 'guitar',
    threshold: 40,
    volume: 52,
    hint: '기타 줄을 쓸듯이 코드의 음을 이어서 연주해요.',
  },
  arp: {
    title: '아르페지오',
    instrument: 'harp',
    threshold: 35,
    volume: 46,
    hint: '코드의 음을 하나씩 나누어 연주해요.',
  },
  octave: {
    title: '옥타브 더블링',
    instrument: 'violin',
    threshold: 75,
    volume: 42,
    hint: '멜로디를 한 옥타브 간격으로 겹쳐요.',
  },
  third: {
    title: '3도 화성',
    instrument: 'clarinetLive',
    threshold: 55,
    volume: 45,
    hint: '멜로디에 화음을 고려한 보조 선율을 붙여요.',
  },
  answer: {
    title: '응답 선율',
    instrument: 'fluteLive',
    threshold: 35,
    volume: 50,
    hint: '멜로디가 쉰 자리에 짧은 답을 넣어요.',
  },
  sub: {
    title: '서브 베이스',
    instrument: 'soft',
    threshold: 80,
    volume: 44,
    hint: '직접 쓴 베이스나 자동 베이스의 저음을 보강해요.',
  },
};
export function createVoice(style: Style, bars: number): Voice {
  const { instrument, threshold, volume } = roles[style];
  return { style, instrument, threshold, volume, muted: false, bars: Array(bars).fill(null) };
}

type Spec = [Style, Instrument, number];
export const presets: Record<string, Spec[]> = {
  '팝 밴드': [
    ['strum', 'guitar', 30],
    ['pad', 'pad', 50],
    ['third', 'electric', 65],
    ['octave', 'strings', 85],
  ],
  어쿠스틱: [
    ['arp', 'guitar', 20],
    ['answer', 'clarinetLive', 40],
    ['strings', 'cello', 65],
  ],
  시네마틱: [
    ['pad', 'strings', 20],
    ['arp', 'harp', 40],
    ['answer', 'fluteLive', 55],
    ['octave', 'violin', 75],
  ],
  일렉트로닉: [
    ['pad', 'pad', 25],
    ['arp', 'pluck', 45],
    ['octave', 'lead', 70],
    ['sub', 'soft', 80],
  ],
  '멜로디 듀오': [
    ['answer', 'fluteLive', 0],
    ['third', 'clarinetLive', 55],
  ],
};
export function ensemble(name: string, bars: number) {
  return presets[name].map(([style, instrument, threshold]) => ({
    ...createVoice(style, bars),
    instrument,
    threshold,
  }));
}
export function suggest(part: Part, list: Voice[]) {
  const prefer: Style[] = part.harmony.chords.some(Boolean)
    ? ['strings', 'arp', 'pad', 'strum']
    : part.melody.some(Boolean)
      ? ['octave', 'third', 'answer']
      : ['sub'];
  const style =
    [...prefer, ...(Object.keys(roles) as Style[])].find(
      (key) => !list.some((v) => v.style === key),
    ) ?? 'pad';
  return createVoice(style, partBars(part));
}

function same(a: Voice, b: Voice) {
  return (
    a.style === b.style &&
    a.instrument === b.instrument &&
    a.volume === b.volume &&
    a.threshold === b.threshold &&
    a.muted === b.muted &&
    a.bars.every((n, i) => n === b.bars[i]) &&
    JSON.stringify(a.answers) === JSON.stringify(b.answers)
  );
}
// A section-specific entry has no fixed equivalent in sections of other lengths.
// Copy the instrumentation and thresholds there, letting their own curves lead.
export function arrange(song: Song, idx: number, list: Voice[], all: boolean) {
  if (list.length > maxVoices || list.some((v) => v.bars.length !== partBars(song.parts[idx])))
    throw Error('추가 악기와 마디 수를 확인하세요.');
  let count = 0;
  const parts = song.parts.map((part, i) => {
    if (!all && i !== idx) return part;
    const orchestra = list.map(({ bars, answers, ...v }) => ({
      ...v,
      bars: i === idx ? [...bars] : Array(partBars(part)).fill(null),
      ...(i === idx && answers && { answers: structuredClone(answers) }),
    }));
    const original = part.orchestra ?? [];
    if (original.length === list.length && original.every((v, j) => same(v, orchestra[j])))
      return part;
    count++;
    const next = { ...part };
    if (orchestra.length) next.orchestra = orchestra;
    else delete next.orchestra;
    return next;
  });
  return { draft: count ? { ...song, parts } : song, count };
}
export function isolate(song: Song, idx: number, slot: number) {
  const part = song.parts[idx];
  const parts = [...song.parts];
  parts[idx] = {
    ...part,
    volumes: { melody: 0, drums: 0, bass: 0, chords: 0 },
    orchestra: part.orchestra?.map((v, i) => (i === slot ? v : { ...v, muted: true })),
  };
  return { ...song, parts };
}
