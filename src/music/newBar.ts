import { barContent, snapshotBar } from './barVersions';
import { autoBassline, secondBackingStep } from './bassline';
import { CHORDS, chordAt, setSecondChord } from './chords';
import { chordCandidates } from './measure';
import { barGrid, defaultMeter } from './meter';
import { inMajor, pitchName, pitchRows, relativeMajor } from './pitches';
import { barNotes, drumOrder, emptyPart, partBars, type Part, type Song } from './song';
import { chordPalette, triads } from './tonality';

export type NewBarMethod =
  'blank' | 'copy' | 'parts' | 'variation' | 'continue' | 'answer' | 'ending' | 'random';
export type BarLayer = 'melody' | 'drums' | 'chords' | 'bass';
export type NewBarOptions = {
  method: NewBarMethod;
  keep: BarLayer[];
  amount: number;
  seed: number;
};
export type NewBarCandidate = { measure: Part; title: string; reason: string };

const layers: BarLayer[] = ['melody', 'drums', 'chords', 'bass'];
const nearest = (pool: number[], target: number) =>
  pool.reduce((a, b) => (Math.abs(a - target) < Math.abs(b - target) ? a : b));

type Generation = Exclude<NewBarMethod, 'blank' | 'copy' | 'parts'>;

function describe(
  measure: Part,
  method: Generation,
  layer: BarLayer,
  style: number,
  notes: ReturnType<typeof barNotes>,
): NewBarCandidate {
  if (layer === 'chords') {
    const { chords, secondChords } = measure.harmony;
    const title = [chords[0], secondChords?.[0]].filter(Boolean).join(' → ') + ' 화음';
    return { measure, title, reason: '화음의 색깔이 어떻게 달라지는지 들어 보세요.' };
  }
  if (layer === 'drums') {
    const title = method === 'ending' ? '드럼에 쉼 주기' : '박자에 강세 주기';
    return { measure, title, reason: '드럼을 치는 위치를 바꿨어요.' };
  }
  if (layer === 'bass') {
    const title = ['첫 박에 무게', '두 박에 무게', '박마다 저음'][style];
    return { measure, title, reason: '화음의 바탕음으로 박을 짚어요.' };
  }
  if (method === 'variation' && notes.length) {
    const changed = notes.filter((n) => measure.melody[n.from] !== n.midi);
    const title = changed.length + '음 변형';
    const note = changed[0];
    const reason =
      pitchName(note.midi) +
      '에서 ' +
      pitchName(measure.melody[note.from]!) +
      '로 음높이를 바꿨어요.';
    return { measure, title, reason };
  }
  const title = {
    variation: ['올라가는 가락', '내려가는 가락', '돌아오는 가락'],
    continue: ['위로 잇기', '아래로 잇기', '돌아오는 가락'],
    answer: notes.length
      ? ['반대 방향으로', '낮게 답하기', '끝에서부터']
      : ['가볍게 답하기', '낮게 답하기', '반원 그리기'],
    ending: ['한 음으로 끝내기', '아래에서 마무리', '위에서 마무리'],
    random: ['가볍게 걷기', '짧게 튀기', '길게 잇기'],
  }[method][style];
  const reason = {
    variation: '빈 가락에 화음과 어울리는 음을 넣었어요.',
    continue: notes.length
      ? '앞 마디의 끝음 가까이에서 가락을 이어요.'
      : '화음에 맞춰 박마다 가락을 이어요.',
    answer: notes.length
      ? '앞 가락의 리듬을 따라 짧은 음으로 대답해요.'
      : '짧게 끊어 대답하는 가락이에요.',
    ending: '마지막 화음의 바탕음을 길게 남겨요.',
    random: '화음에 맞춰 음높이와 리듬을 새로 골랐어요.',
  }[method];
  return { measure, title, reason };
}

export function newBarCandidates(
  song: Song,
  idx: number,
  bar: number,
  options: NewBarOptions,
): NewBarCandidate[] {
  const part = song.parts[idx];
  if (!part || !Number.isInteger(bar) || bar < 0 || bar >= partBars(part)) return [];
  const { method, keep } = options;
  const meter = song.meter ?? defaultMeter;
  const grid = barGrid(meter);
  const { steps, starts } = grid;
  const source = snapshotBar(part, bar, meter);
  if (method === 'copy')
    return [
      { measure: source, title: '그대로 복사', reason: '강약과 추가 악기까지 그대로 옮겨요.' },
    ];

  const empty = emptyPart(source, 1, meter.division);
  empty.harmony.bass = source.harmony.bass;
  if (source.harmony.connected) empty.harmony.connected = true;
  // A missing or null orchestra slot can start an automatic voice after restore.
  if (source.orchestra)
    empty.orchestra = source.orchestra.map(({ answers, ...voice }) => ({
      ...voice,
      bars: [false],
    }));
  if (method === 'blank')
    return [{ measure: empty, title: '빈 마디', reason: '모든 파트를 비워 두었어요.' }];

  const originalBass = source.bassline ?? autoBassline(source, grid);
  function base(retain: BarLayer[]) {
    const measure = structuredClone(empty);
    if (retain.includes('melody')) {
      measure.melody = [...source.melody];
      measure.lengths = [...source.lengths];
      measure.strengths = [...source.strengths];
    }
    if (retain.includes('drums')) {
      measure.drums = structuredClone(source.drums);
      if (source.hatRolls) measure.hatRolls = [...source.hatRolls];
    }
    if (retain.includes('chords')) measure.harmony = structuredClone(source.harmony);
    // A written rest suppresses automatic bass when copying only the chords.
    // Conversely a locked bass must survive changes to both chord slots.
    if (retain.includes('bass')) {
      if (source.bassline || !retain.includes('chords')) measure.bassline = [...originalBass];
    } else if (autoBassline(measure, grid).some(Boolean)) {
      measure.bassline = Array(steps).fill(null);
    }
    return measure;
  }
  if (method === 'parts')
    return [{ measure: base(keep), title: '부분 복사', reason: '선택한 파트만 옮겨요.' }];

  const free = layers.filter((layer) => !keep.includes(layer));
  if (!free.length)
    return [
      {
        measure: base(keep),
        title: '네 파트 유지',
        reason: '바꾸고 싶은 파트의 고정을 풀어 주세요.',
      },
    ];

  const amount = Math.max(0, Math.min(100, options.amount)) / 100;
  const scale = pitchRows.filter((n) => inMajor(n, relativeMajor(song)));
  const notes = barNotes(source, 0);
  const last = notes.at(-1)?.midi ?? 64;
  const prior = chordAt(source.harmony, 0, true);
  const [home, , , fourth, fifth, sixth] = triads(song);
  const second = secondBackingStep(grid);
  // A single 3/8 beat still gives three eighth-note positions to play with.
  const pulse = starts.length > 1 ? starts : [0, steps / 3, (2 * steps) / 3];
  const middle = pulse[Math.floor(pulse.length / 2)];
  const offbeats = pulse.flatMap((step, i) => {
    const width = (pulse[i + 1] ?? steps) - step;
    return width > 1 ? [step + Math.floor(width / 2)] : [];
  });
  const ending = method === 'ending';
  const vary = method === 'variation';
  const filled = {
    melody: notes.length > 0,
    drums: drumOrder.some((id) => source.drums[id].some(Boolean)),
    chords: !!prior,
    bass: originalBass.some(Boolean),
  };
  const active = free.filter((layer) => filled[layer]);
  const palette =
    keep.includes('melody') && notes.length
      ? chordCandidates(notes, starts, [], song).map((c) => c.chord)
      : chordPalette(song).slice(0, 6);
  const changes = palette.filter((id) => id !== prior);
  const results: NewBarCandidate[] = [];
  const seen = new Set<string>();
  if (vary) seen.add(barContent(base(layers), meter));
  const seed = Math.abs(Math.trunc(options.seed));
  for (let attempt = 0; attempt < 9 && results.length < 3; attempt++) {
    const index = seed + attempt;
    const style = attempt % 3;
    const take = seed + Math.floor(attempt / 3);
    let state = Math.imul(index + 1, 2654435761);
    const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 2 ** 32;
    };
    // For small variations, change just one sounding layer. Raise the number
    // of affected layers and notes together as the slider moves to the right.
    const count = Math.max(1, Math.ceil(active.length * amount));
    const edit =
      vary && active.length
        ? Array.from({ length: count }, (_, i) => active[(attempt + i) % active.length])
        : free;
    const retain = layers.filter(
      (layer) =>
        !edit.includes(layer) ||
        (vary && filled[layer] && (layer === 'melody' || layer === 'drums')),
    );
    const measure = base(retain);
    const { harmony, drums } = measure;
    if (edit.includes('chords')) {
      if (ending) {
        harmony.chords[0] = home;
        if (style && second < steps) {
          harmony.chords[0] = [fifth, fourth, sixth][(take + style - 1) % 3];
          setSecondChord(harmony, 0, home);
        }
      } else {
        const next = prior === fifth ? home : prior === home ? fourth : fifth;
        harmony.chords[0] =
          method === 'continue' && style === 0 && !keep.includes('melody')
            ? next
            : method === 'answer' && !keep.includes('melody')
              ? [home, sixth, fourth][index % 3]
              : changes[index % changes.length];
      }
    }
    const chord = (step: number) => chordAt(harmony, 0, step >= second) ?? home;
    const root = (step: number) => CHORDS[chord(step)].root;
    const tones = (step: number) =>
      pitchRows.filter((p) => CHORDS[chord(step)].notes.some((n) => n % 12 === p % 12));

    if (edit.includes('melody')) {
      if (vary && notes.length) {
        const n = Math.max(1, Math.ceil(notes.length * amount));
        for (let i = 0; i < n; i++) {
          const { from, midi } = notes[(index + i) % notes.length];
          const direction = (take + style) % 2 ? -1 : 1;
          measure.melody[from] = nearest(
            scale.filter((p) => p !== midi),
            midi + direction * (1 + Math.round(4 * amount) + style * 2 + (take % 3)),
          );
        }
      } else {
        let onsets = pulse;
        if (ending) onsets = style === 0 ? [0] : [0, second < steps ? second : middle];
        else if (method === 'answer' && notes.length) onsets = notes.map((n) => n.from);
        else if (method === 'random' || style === 2)
          onsets = [...pulse, ...offbeats.filter(() => random() < amount)].sort((a, b) => a - b);
        const direction = style === 1 ? -1 : 1;
        const span = 2 + Math.round(6 * amount) + (take % 3);
        const goal = nearest(
          pitchRows.filter((n) => n % 12 === root(onsets.at(-1)!) % 12),
          last,
        );
        const sustain =
          method === 'random' ? [0.75, 0.45, 1][style] : method === 'answer' ? 0.6 : 1;
        for (const [i, step] of onsets.entries()) {
          const final = i === onsets.length - 1;
          const progress = i / Math.max(1, onsets.length - 1);
          let target =
            last + direction * span * (style === 2 ? Math.sin(progress * Math.PI) : progress);
          if (method === 'answer' && notes.length) {
            const echo = notes[style === 2 ? notes.length - i - 1 : i].midi;
            target = style === 0 ? last + notes[0].midi - echo : echo + direction * span;
          } else if (method === 'random') target = 65 + (random() * 2 - 1) * span;
          if (ending) target = goal + direction * span;
          const pool = !i || final || starts.includes(step) ? tones(step) : scale;
          measure.melody[step] = ending && final ? goal : nearest(pool, target);
          const gap = (onsets[i + 1] ?? steps) - step;
          measure.lengths[step] = Math.ceil(gap * sustain);
          measure.strengths[step] = starts.includes(step) ? 90 : 72;
        }
      }
    }

    if (edit.includes('drums')) {
      if (vary && filled.drums) {
        const row = drums[drumOrder[index % 3]];
        const at = Math.floor(random() * steps);
        for (let i = 0; i < 1 + Math.floor(amount * (pulse.length - 1)); i++) {
          const step = (at + pulse[i]) % steps;
          row[step] = !row[step];
        }
      } else if (ending) {
        drums.kick[0] = true;
        if (take % 2) drums.hat[0] = true;
        if (style === 1) drums.snare[0] = true;
        if (style === 2) drums.kick[middle] = true;
      } else {
        for (const [i, step] of pulse.entries()) {
          drums[i % 2 ? 'snare' : 'kick'][step] = true;
          drums.hat[step] = index % 3 === 1 || (index % 3 === 2 && i % 2 === 0);
        }
        for (const step of offbeats) if (random() < amount) drums.hat[step] = true;
      }
    }
    if (edit.includes('bass')) {
      const row = Array<number | null>(steps).fill(null);
      const hits = style === 0 ? [0] : style === 1 ? [0, middle] : pulse;
      for (const step of hits) {
        const lift = take % 2 ? step === 0 : step === middle && style === 2 && !ending;
        row[step] = root(step) + (lift ? 12 : 0);
      }
      if (ending && second < steps && style) row[second] = root(second);
      measure.bassline = row;
    }

    const key = barContent(measure, meter);
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(describe(measure, method, edit[0], style, notes));
  }
  return results;
}
