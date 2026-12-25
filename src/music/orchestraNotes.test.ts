import { describe, expect, it } from 'vitest';
import { sounds } from '../audio/score';
import { CHORDS } from './chords';
import { barGrid, divisions, signatures, type Signature } from './meter';
import type { Style, Voice } from './orchestra';
import { automaticAnswerNotes, orchestraNotes } from './orchestraNotes';
import { changeMeter, newSong, parseSong, type Part } from './song';

const grid = barGrid();
const backing: Style[] = ['pad', 'strings', 'strum', 'arp'];
const lines: Style[] = ['octave', 'third', 'answer', 'sub'];
function voices(part: Part, styles: Style[]) {
  part.orchestra = styles.map((style): Voice => ({
    style,
    instrument: 'soft',
    threshold: 0,
    volume: 65,
    muted: false,
    bars: part.harmony.chords.map(() => null),
  }));
  return part.orchestra;
}
function render(part: Part, g = grid) {
  return part.melody.flatMap((_, step) =>
    orchestraNotes(part, step, g).map((sound) => ({ ...sound, step })),
  );
}

describe('추가 악기 편곡', () => {
  it('코드가 없을 때는 곡의 장단조를 따르고 고음의 옥타브 선율을 함께 내린다', () => {
    const song = newSong(-1, 1);
    const p = song.parts[0];
    p.melody[0] = 60;
    p.melody[4] = 84;
    p.melody[8] = 85;
    voices(p, ['third', 'octave']);
    const pitch = (i: number, ch: number) => sounds(song, i).find((s) => s.channel === ch)?.midi;
    expect(pitch(0, 3)).toBe(64);
    song.minor = true;
    expect(pitch(0, 3)).toBe(63);
    expect([pitch(4, 4), pitch(8, 4)]).toEqual([72, 73]);
  });
  it('재료가 비면 쉬며 원본 파트 음량과 편성은 추가 성부에 상속하지 않는다', () => {
    const p = newSong(-1, 1).parts[0];
    p.volumes = { melody: 0, chords: 0, bass: 0, drums: 0 };
    p.texture = [{ energy: 0, layers: { melody: false, chords: false, bass: false } }];
    for (const group of [backing, lines]) {
      voices(p, group);
      expect(render(p)).toEqual([]);
    }
    p.melody[0] = 60;
    p.harmony = { chords: ['C'], bass: true };
    for (const group of [backing, lines]) {
      voices(p, group);
      const before = structuredClone(p);
      expect(new Set(render(p).map((n) => n.channel))).toEqual(new Set([3, 4, 5, 6]));
      expect(p).toEqual(before);
    }
  });

  it('같은 확장 화음에서 지속, 펼친 현악, 스트로크, 분산 화음의 음역과 리듬이 다르다', () => {
    const p = newSong(-1, 1).parts[0];
    p.harmony.chords[0] = 'Cm9';
    voices(p, backing);
    const notes = render(p);
    expect(notes.every((note) => CHORDS.Cm9.notes.some((t) => t % 12 === note.midi % 12))).toBe(
      true,
    );
    const sustained = notes.filter((n) => n.channel < 5);
    expect(sustained.every((n) => n.step === 0 && n.duration === 16)).toBe(true);
    const span = (channel: number) => {
      const row = sustained.filter((n) => n.channel === channel).map((n) => n.midi);
      return Math.max(...row) - Math.min(...row);
    };
    expect(span(4)).toBeGreaterThan(span(3));
    const guitar = notes.filter((n) => n.channel === 5);
    expect(guitar[0].midi).toBe(48);
    expect(guitar.some((n) => n.step === 1)).toBe(true);
    expect(notes.filter((n) => n.channel === 6).map((n) => n.step)).toEqual([
      0, 2, 4, 6, 8, 10, 12, 14,
    ]);
  });

  it('멜로디 어택의 강약, 화음의 장단3도와 이어진 음의 남은 길이를 따른다', () => {
    const p = newSong(-1, 2).parts[0];
    p.harmony.chords = ['Cm', 'C'];
    p.melody[14] = 60;
    p.lengths[14] = 8;
    p.melody[24] = 60;
    p.strengths[24] = 40;
    voices(p, ['octave', 'third']);
    p.energy = 100;
    const start = orchestraNotes(p, 14, grid);
    expect(start.map((n) => n.midi)).toEqual([72, 63]);
    expect(start[0].duration).toBe(8);
    expect(orchestraNotes(p, 16, grid, 14)).toEqual(start.map((n) => ({ ...n, duration: 6 })));
    const next = orchestraNotes(p, 24, grid);
    expect(next[1].midi).toBe(64);
    expect(next[0].volume).toBeCloseTo(start[0].volume / 2);
    p.orchestra![1].bars[1] = false;
    expect(orchestraNotes(p, 14, grid)[1].duration).toBe(2);
    expect(orchestraNotes(p, 16, grid, 14)).toHaveLength(1);
    p.orchestra![0].bars[0] = false;
    expect(orchestraNotes(p, 16, grid, 14)).toEqual([]);
  });

  it('응답 선율은 마디를 넘는 긴 음이 끝난 뒤 시작하고 다음 음을 침범하지 않는다', () => {
    const p = newSong(-1, 2).parts[0];
    p.harmony.chords = ['F', 'G'];
    p.melody[14] = 69;
    p.lengths[14] = 6;
    p.melody[23] = 67;
    p.lengths[23] = 9;
    voices(p, ['answer']);
    const n = render(p);
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ step: 20, duration: 3 });
    expect(CHORDS.G.notes.some((t) => t % 12 === n[0].midi % 12)).toBe(true);
  });

  it('파생 응답을 같은 소리로 고정한 뒤 원본 선율과 별도로 바꾸거나 비워 둘 수 있다', () => {
    const song = newSong(-1, 1);
    const p = song.parts[0];
    p.melody[0] = 60;
    p.harmony.chords[0] = 'C';
    const [v] = voices(p, ['answer']);
    const original = render(p);
    expect(original.length).toBeGreaterThan(0);
    v.answers = [automaticAnswerNotes(p, 0, grid, song)];
    expect(render(p)).toEqual(original);
    p.melody[0] = null;
    p.harmony.chords[0] = 'F';
    expect(render(p)).toEqual(original);
    v.answers[0]![0].midi = 72;
    expect(render(p)[0].midi).toBe(72);
    expect(render(parseSong(song).parts[0])).toEqual(render(p));
    v.bars[0] = false;
    expect(render(p)).toEqual([]);
    v.bars[0] = true;
    v.answers[0] = [];
    p.melody[0] = 60;
    expect(render(p)).toEqual([]);
    v.answers[0] = null;
    expect(render(p).length).toBeGreaterThan(0);
  });

  it('서브는 기본·패턴·직접 입력한 베이스를 한 옥타브 아래서 따라간다', () => {
    const p = newSong(-1, 1).parts[0];
    p.harmony = { chords: ['C'], bass: true };
    voices(p, ['sub']);
    const row = () => render(p).map((n) => [n.step, n.midi]);
    expect(row()).toEqual([
      [0, 24],
      [8, 24],
    ]);
    p.harmony.patterns = [{ style: 'pop-steady', chords: [], bass: [3, 8, 12] }];
    expect(row()).toEqual([
      [3, 24],
      [8, 24],
      [12, 24],
    ]);
    p.bassline = Array(16).fill(null);
    p.bassline[1] = 41;
    p.bassline[5] = 48;
    expect(row()).toEqual([
      [1, 29],
      [5, 36],
    ]);
    p.harmony.chords[0] = null;
    expect(row()).toEqual([
      [1, 29],
      [5, 36],
    ]);
  });

  it('마디 에너지, 수동 합류, 음소거와 볼륨이 각 성부에 독립적으로 적용된다', () => {
    const p = newSong(-1, 3).parts[0];
    p.harmony.chords.fill('C');
    p.texture = [{ energy: 0 }, { energy: 59 }, { energy: 60 }];
    const [a, b, c, d] = voices(p, backing);
    a.threshold = 60;
    a.bars[0] = true;
    b.muted = true;
    b.bars[1] = true;
    c.volume = 0;
    d.bars.fill(false);
    const notes = render(p);
    expect(notes.map((n) => n.step)).toEqual([0, 0, 0, 32, 32, 32]);
    expect(notes[3].volume).toBeGreaterThan(notes[0].volume);
    a.volume /= 2;
    expect(render(p)[0].volume).toBeCloseTo(notes[0].volume / 2);
  });

  it('모든 박자 및 해상도에서 마지막 큰박의 쉼과 음역·길이·채널을 지킨다', () => {
    for (const signature of Object.keys(signatures) as Signature[]) {
      for (const division of divisions) {
        const meter = { signature, division };
        const g = barGrid(meter);
        const p = changeMeter(newSong(-1, 2), meter)!.parts[0];
        p.harmony = { chords: ['G13', 'F#m7'], bass: true };
        p.dropout = true;
        const end = p.melody.length - g.beats.at(-1)!;
        p.melody[0] = 36;
        p.melody[g.steps] = 96;
        for (const group of [backing, lines]) {
          voices(p, group);
          const notes = render(p, g);
          expect(notes.length).toBeGreaterThan(0);
          expect(
            notes.every(
              (n) =>
                n.step + n.duration <= end &&
                n.duration > 0 &&
                Number.isInteger(n.duration) &&
                n.volume > 0 &&
                n.volume <= 1 &&
                n.channel >= 3 &&
                n.channel <= 6 &&
                n.midi >= 12 &&
                n.midi <= 96,
            ),
          ).toBe(true);
          const ended = new Map<string, number>();
          for (const n of notes) {
            const key = n.channel + '-' + n.midi;
            if ((ended.get(key) ?? 0) > n.step)
              throw Error('같은 음 중복 ' + signature + ' ' + division + ' ' + key);
            ended.set(key, n.step + n.duration);
          }
        }
        const [fixed] = voices(p, ['answer']);
        fixed.answers = [[], [{ at: 0, midi: 72, length: g.beats[0], strength: 59 }]];
        expect(render(p, g).map((note) => [note.step, note.midi])).toEqual(
          end > g.steps ? [[g.steps, 72]] : [],
        );
      }
    }
  });
});
