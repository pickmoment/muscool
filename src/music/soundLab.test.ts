import { describe, expect, it } from 'vitest';
import { sounds } from '../audio/score';
import { lessonExample } from '../content/examples';
import { lessons } from '../content/lessons';
import { parseProject, type Project } from './model';
import { labScore, soundLabs } from './soundLab';

describe('소리 실험실', () => {
  for (const { id, bars } of lessons) {
    it(id + ' 실험은 A에서 출발하고 모든 선택이 실제 재생 범위에 반영된다', () => {
      const { controls, focus } = soundLabs[id];
      const [from, to] = focus ?? [1, bars];
      expect(from).toBeGreaterThanOrEqual(1);
      expect(to).toBeLessThanOrEqual(bars);
      const initial = controls.map((c) => c.initial);
      const signature = (p: Project) =>
        JSON.stringify([
          p.bpm,
          ...Array.from({ length: (to - from + 1) * 16 }, (_, i) =>
            sounds(p, (from - 1) * 16 + i, bars === 8),
          ),
        ]);
      expect(signature(labScore(id, initial))).toBe(signature(lessonExample(id, 'a')));
      expect(controls.length).toBeGreaterThan(0);
      controls.forEach((control, index) => {
        const all =
          'choices' in control
            ? control.choices.map((_, i) => i)
            : Array.from({ length: control.max - control.min + 1 }, (_, i) => control.min + i);
        expect(all).toContain(control.initial);
        const signatures = all.map((value) => {
          const p = labScore(
            id,
            initial.map((n, i) => (i === index ? value : n)),
          );
          expect(parseProject(p)).toEqual(p);
          return signature(p);
        });
        expect(new Set(signatures).size).toBe(all.length);
      });
    });
  }

  it('같은 화음 진행 아래에서 낮은 도를 유지하거나 도에서 솔로 이동한다', () => {
    const bass = (p: Project) =>
      [0, 8, 16, 24].map((i) => sounds(p, i).find((s) => s.channel === 2)?.midi);
    const pedal = labScore('bass-role', [1]);
    const roots = labScore('bass-role', [2]);
    expect(pedal.harmony.chords).toEqual(roots.harmony.chords);
    expect(bass(pedal)).toEqual([36, 36, 36, 36]);
    expect(bass(roots)).toEqual([36, 36, 43, 43]);
  });

  it('음량과 하이햇의 개수를 따로 조절한다', () => {
    const soft = labScore('balance', [0, 35]);
    const fewer = labScore('balance', [1, 90]);
    expect(soft.drums.hat.slice(0, 16).filter(Boolean)).toHaveLength(16);
    expect(fewer.drums.hat.slice(0, 16).filter(Boolean)).toHaveLength(8);
    expect([soft.volumes.drums, fewer.volumes.drums]).toEqual([0.35, 0.9]);
  });
});
