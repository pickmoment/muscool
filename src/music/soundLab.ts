import { lessonExample } from '../content/examples';
import type { Project, SectionId } from './model';
import { catalog } from './instruments';
import { autoBassline } from './bassline';
import { syncArrangement } from './arrangement';
import { CHORDS, type ChordId } from './chords';
import { newSong } from './song';

// Play the exact voicing used in the score, including inversions such as G.
export function unpackChord(chord: ChordId, bpm: number) {
  const song = newSong(-1, 2);
  song.bpm = bpm;
  const part = song.parts[0];
  const notes = CHORDS[chord].notes;
  const stride = Math.floor(16 / (notes.length + 1));
  notes.forEach((midi, i) => {
    part.melody[i * stride] = midi;
  });
  part.harmony.chords[1] = chord;
  return { song, stride };
}

type Knob = {
  label: string;
  initial: number;
  apply: (score: Project, value: number) => void;
} & (
  { choices: readonly string[] } | { min: number; max: number; display: (value: number) => string }
);

function choose(
  label: string,
  choices: readonly string[],
  apply: Knob['apply'],
  initial = 0,
): Knob {
  return { label, choices, initial, apply };
}

function ending(label: string, index: number, initial: number) {
  return choose(
    label,
    ['도', '레', '미', '솔', '라', '높은 도'],
    (p, i) => {
      p.melody[index] = [60, 62, 64, 67, 69, 72][i];
    },
    initial,
  );
}

function setHat(p: Project, interval: number) {
  p.drums.hat = p.drums.hat.map((_, step) => step % interval === 0);
}

const instruments = ['soft', 'bell', 'pluck', 'organ', 'flute', 'strings'] as const;
const triads = ['C', 'Am', 'F', 'G'] as const;
const colors = ['Csus2', 'Cm', 'C', 'Csus4'] as const;
const finalChords = ['G', 'Am', 'F', 'C'] as const;
const orders: [SectionId, SectionId][] = [
  ['A', 'A'],
  ['A', 'B'],
  ['B', 'A'],
  ['B', 'B'],
];
const contours = [
  [60, 64, 67, 72],
  [60, 67, 72, 64],
  [72, 64, 60, 67],
  [72, 67, 64, 60],
];
const kickPositions = [8, 7, 6, 9, 10];
const drumDensity = choose('하이햇 간격', ['한 칸', '두 칸', '네 칸'], (p, i) => setHat(p, 2 ** i));

// Each experiment starts with the audible notes of A. Every control owns its
// part of the score so a learner can change one variable and hold the others.
export const soundLabs: Record<
  string,
  {
    prompt: string;
    controls: Knob[];
    focus?: [number, number];
  }
> = {
  pulse: {
    prompt: '첫 박만 남기고 반복 듣기를 켜세요. 다음 쿵이 울리기 전에 넷까지 셀 수 있나요?',
    controls: [2, 3, 4].map((beat) =>
      choose(beat + '박', ['쿵', '쉼'], (p, i) => {
        p.drums.kick[(beat - 1) * 4] = i === 0;
      }),
    ),
  },
  tempo: {
    prompt:
      '손뼉이 1초에 한 번, 두 번 울리는 빠르기를 찾아보세요. 한 마디에 걸리는 시간도 확인해요.',
    controls: [
      {
        label: '빠르기',
        min: 50,
        max: 160,
        initial: 72,
        display: (n) => n + ' BPM · 한 마디 ' + (240 / n).toFixed(2) + '초',
        apply: (p, n) => {
          p.bpm = n;
        },
      },
    ],
  },
  subdivision: {
    prompt:
      '발은 네 박을 짚고 입으로만 칫을 따라 해요. 한 박을 넷으로 나눌 때도 발은 그대로 두세요.',
    controls: [choose('한 박의 칫', ['한 번', '두 번', '네 번'], (p, i) => setHat(p, 4 / 2 ** i))],
  },
  space: {
    prompt: '칫을 여덟 번만 쳐요. 고르게 흩어 놓을 때와 뒤쪽을 통째로 쉴 때를 비교하세요.',
    controls: [
      choose('하이햇', ['모든 칸', '한 칸씩 쉬기', '뒤 두 박 쉬기', '앞 두 박 쉬기'], (p, i) => {
        p.drums.hat = p.drums.hat.map(
          (_, step) => [true, step % 2 === 0, step % 16 < 8, step % 16 >= 8][i],
        );
      }),
    ],
  },
  backbeat: {
    prompt: '짝이 쿵과 겹칠 때, 사이를 채울 때 번갈아 손뼉을 쳐 보세요.',
    controls: [
      choose('스네어', ['쉼', '2·4박', '1·3박', '4박만'], (p, i) => {
        p.drums.snare = p.drums.snare.map((_, step) =>
          [[], [4, 12], [0, 8], [12]][i].includes(step % 16),
        );
      }),
    ],
  },
  syncopation: {
    prompt: '3박은 손으로 짚고 두 번째 쿵만 옮겨요. 쿵이 손보다 먼저 오나요, 나중에 오나요?',
    controls: [
      choose('두 번째 쿵', ['3박', '한 칸 앞', '두 칸 앞', '한 칸 뒤', '두 칸 뒤'], (p, i) => {
        p.drums.kick[8] = false;
        p.drums.kick[kickPositions[i]] = true;
      }),
    ],
  },
  'rhythm-variation': {
    prompt: '반복해서 들어보세요. 둘째 마디 마지막 쿵에서 첫 마디 첫 쿵까지 몇 칸이 남나요?',
    controls: [
      choose('둘째 마디에 쿵 추가', ['없음', '13칸', '14칸', '15칸', '16칸'], (p, i) => {
        if (i) p.drums.kick[16 + 11 + i] = true;
      }),
    ],
  },
  'rhythm-layers': {
    prompt: '세 소리를 모두 켰다가 한 줄씩 빼 보세요. 어떤 소리가 사라질 때 박을 놓치기 쉬운가요?',
    controls: [
      choose('함께 연주할 소리', ['쿵·짝', '쿵·짝·칫', '짝·칫', '쿵·칫', '칫'], (p, i) => {
        if (i) setHat(p, 2);
        if (i === 2 || i === 4) p.drums.kick.fill(false);
        if (i === 3 || i === 4) p.drums.snare.fill(false);
      }),
    ],
  },
  contour: {
    prompt: '네 음의 높이를 손으로 그리며 따라 불러요. 가장 높은 도는 몇 번째에 오나요?',
    controls: [
      choose('가락의 방향', ['오르기', '올랐다 내리기', '내렸다 오르기', '내리기'], (p, i) => {
        contours[i].forEach((n, k) => {
          p.melody[k * 4] = n;
        });
      }),
    ],
  },
  'steps-leaps': {
    prompt: '첫 도와 둘째 음 사이만 따라 불러 보세요. 반음 열두 개를 뛰면 한 옥타브 위의 도예요.',
    controls: [
      choose(
        '둘째 음과 첫 도의 거리',
        ['레 · 2반음', '미 · 4반음', '솔 · 7반음', '높은 도 · 12반음'],
        (p, i) => {
          p.melody[4] = [62, 64, 67, 72][i];
        },
      ),
    ],
  },
  motif: {
    prompt:
      '둘째 마디의 마지막 음을 먼저 예상해서 불러 보세요. 끝을 바꿔도 처음 세 음이 기억나나요?',
    controls: [ending('둘째 마디 끝음', 28, 2)],
  },
  home: {
    prompt: '끝음을 도에 두고 반주만 C에서 G로 바꿔 보세요. 같은 도가 두 화음에 모두 들어 있나요?',
    controls: [
      ending('끝음', 12, 1),
      choose('반주', ['없음', 'C', 'G'], (p, i) => {
        p.harmony.chords[0] = ([null, 'C', 'G'] as const)[i];
      }),
    ],
  },
  'chord-tones': {
    prompt:
      '높은 도를 계속 흥얼거리세요. 아래 화음에 도가 들어갈 때와 빠질 때 울림이 어떻게 달라지나요?',
    controls: [
      choose('도 아래의 화음', ['없음', ...triads], (p, i) => {
        p.harmony.chords[0] = i ? triads[i - 1] : null;
      }),
    ],
  },
  'major-minor': {
    prompt: '도와 솔 사이의 음만 옮겨요. 미♭에서 미로 가는 한 칸을 듣고, 레나 파로도 바꿔 보세요.',
    controls: [
      choose(
        '가운데 음',
        ['레 · sus2', '미♭ · 단3도', '미 · 장3도', '파 · sus4'],
        (p, i) => {
          p.harmony.chords[0] = colors[i];
        },
        2,
      ),
    ],
  },
  'chord-progression': {
    prompt: '첫 C 다음에 F–G–C를 붙여 보세요. 마지막 C만 Am으로 바꾸면 어디로 이어 가고 싶나요?',
    controls: [1, 2, 3].map((bar) =>
      choose(bar + 1 + '마디', triads, (p, i) => {
        p.harmony.chords[bar] = triads[i];
      }),
    ),
  },
  'bass-role': {
    prompt:
      '낮은 도를 두 마디에 걸쳐 반복하다 둘째 마디에서 솔로 따라가 보세요. 위의 C–G는 그대로예요.',
    controls: [
      choose('낮은 음', ['없음', '도 → 도', '도 → 솔'], (p, i) => {
        p.harmony.bass = i > 0;
        if (i === 1) p.bassline = autoBassline(p).map((n) => (n === null ? null : 36));
      }),
    ],
  },
  'repetition-contrast': {
    prompt: '뒤에서부터 하나씩 다른 음으로 바꿔요. 어디까지 바꿔도 같은 가락처럼 들리나요?',
    controls: [
      {
        label: '둘째 마디에서 바꿀 음',
        min: 0,
        max: 4,
        initial: 0,
        display: (n) => n + '개',
        apply: (p, n) =>
          [67, 69, 62, 60].forEach((pitch, i) => {
            if (i >= 4 - n) p.melody[16 + i * 4] = pitch;
          }),
      },
    ],
  },
  'question-answer': {
    prompt:
      '레로 묻고 도로 대답한 뒤, 두 끝음을 맞바꿔 보세요. 끝난 느낌이 어느 마디로 옮겨 가나요?',
    controls: [ending('질문 끝', 12, 1), ending('응답 끝', 28, 1)],
  },
  sections: {
    prompt:
      '4마디와 5마디를 이어 들어요. A는 도, B는 솔로 시작해요. 두 구간을 뒤집어도 경계가 들리나요?',
    controls: [
      choose(
        '구간 순서',
        orders.map((order) => order.join(' → ')),
        (p, i) => {
          p.arrangement!.order = [...orders[i]];
        },
      ),
    ],
    focus: [4, 5],
  },
  'intro-ending': {
    prompt:
      '첫 마디와 끝 마디를 따로 가볍게 만들어 보세요. 반복하면 끝에서 처음으로 넘어가는 순간도 들려요.',
    controls: [
      choose('첫 마디', ['모두 연주', '화음·베이스 쉬기', '드럼 쉬기'], (p, i) => {
        if (i === 1) p.harmony.chords[0] = null;
        if (i === 2) Object.values(p.drums).forEach((row) => row.fill(false, 0, 16));
      }),
      choose('끝 마디 드럼', ['모두 연주', '쿵만', '쉼'], (p, i) => {
        const drums = p.arrangement!.sections.B.drums;
        if (i) {
          drums.hat.fill(false, 48);
          drums.snare.fill(false, 48);
        }
        if (i === 2) drums.kick.fill(false, 48);
      }),
    ],
  },
  timbre: {
    prompt:
      '첫 도의 시작과 사라지는 꼬리에 집중하세요. 같은 길이의 음표라도 어떤 악기가 더 짧게 느껴지나요?',
    controls: [
      choose(
        '악기',
        instruments.map((id) => catalog[id].name),
        (p, i) => {
          p.instrument = instruments[i];
        },
      ),
    ],
  },
  'part-roles': {
    prompt:
      '모두 합쳐 들은 뒤 한 파트씩 빼 보세요. 박을 짚을 단서와 따라 부를 단서는 각각 어디에 있나요?',
    controls: [
      choose('쉬는 파트', ['멜로디', '없음', '드럼', '화음', '베이스'], (p, i) => {
        if (i)
          [60, 64, 67, 64].forEach((n, k) => {
            p.melody[k * 4] = p.melody[16 + k * 4] = n;
          });
        if (i === 2) p.volumes.drums = 0;
        if (i === 3) p.volumes.chords = 0;
        if (i === 4) p.volumes.bass = 0;
      }),
    ],
  },
  balance: {
    prompt:
      '하이햇 개수를 줄인 뒤 다시 채우고, 이번엔 드럼 음량만 내리세요. 어느 쪽에서 멜로디가 더 잘 들리나요?',
    controls: [
      drumDensity,
      {
        label: '드럼 음량',
        initial: 90,
        min: 5,
        max: 100,
        display: (n) => n + '%',
        apply: (p, n) => {
          p.volumes.drums = n / 100;
        },
      },
    ],
  },
  'complete-piece': {
    prompt:
      '마지막 코드와 끝음을 하나씩 바꿔 보세요. 7~8마디에서 고른 결말을 여덟 마디 전체로도 확인해요.',
    controls: [
      choose('마지막 코드', finalChords, (p, i) => {
        p.arrangement!.sections.B.harmony.chords[3] = finalChords[i];
      }),
      choose('끝음', ['레', '도', '미', '솔'], (p, i) => {
        p.arrangement!.sections.B.melody[60] = [62, 60, 64, 67][i];
      }),
    ],
    focus: [7, 8],
  },
};

export function labScore(id: string, values: number[]): Project {
  const score = lessonExample(id, 'a');
  soundLabs[id].controls.forEach((control, i) => control.apply(score, values[i]));
  return syncArrangement(score);
}
