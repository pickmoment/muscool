import { CHORDS } from '../../music/chords';
import { NOTE_NAMES } from '../../music/model';
import type { Project } from '../../music/model';
import { getSection } from '../../music/arrangement';
const noteLabel = (n: number) => (n === 72 ? '높은 도' : NOTE_NAMES[n]);

export function ExperimentSummary({ project }: { project: Project }) {
  const sections = project.arrangement
    ? (['A', 'B'] as const).map((id) => ({ label: `${id}구간`, section: getSection(project, id) }))
    : [{ label: '첫 마디', section: project }];
  return (
    <div className="lesson-pattern-summary">
      <p>
        <strong>{project.bpm} BPM</strong> ·{' '}
        {project.arrangement
          ? `8마디 · ${project.arrangement.order.join(' → ')}`
          : '4마디 실험 재료'}{' '}
        · {project.instrument === 'bell' ? '벨' : '부드러운 소리'} · 드럼 음량{' '}
        {Math.round(project.volumes.drums * 100)}%
      </p>
      {sections.map(({ label, section }) => (
        <div key={label}>
          <strong>
            {label}
            {project.arrangement ? ' 첫 마디' : ''}
          </strong>
          <div className="lesson-pattern-grid" aria-hidden="true">
            {(['kick', 'snare', 'hat'] as const).map((id) => (
              <div key={id}>
                <span>{id === 'kick' ? '킥' : id === 'snare' ? '스네어' : '하이햇'}</span>
                {section.drums[id].slice(0, 16).map((on, i) => (
                  <i key={i} className={`${on ? 'on' : ''} ${i % 4 === 0 ? 'beat-start' : ''}`} />
                ))}
              </div>
            ))}
          </div>
          <p className="lesson-pattern-text">
            첫 마디 드럼 횟수: 킥 {section.drums.kick.slice(0, 16).filter(Boolean).length} · 스네어{' '}
            {section.drums.snare.slice(0, 16).filter(Boolean).length} · 하이햇{' '}
            {section.drums.hat.slice(0, 16).filter(Boolean).length}
          </p>
          <p>
            첫 마디 선율:{' '}
            {section.melody
              .slice(0, 16)
              .filter((n): n is number => n !== null)
              .map((n) => (n === 72 ? '높은 도' : NOTE_NAMES[n]))
              .join(' → ') || '쉼'}
          </p>
          <p>
            마디별 끝음:{' '}
            {Array.from({ length: 4 }, (_, bar) => {
              const last = section.melody
                .slice(bar * 16, bar * 16 + 16)
                .filter((n): n is number => n !== null)
                .at(-1);
              return last === undefined ? '쉼' : noteLabel(last);
            }).join(' → ')}
          </p>
          <p>
            마디별 킥 횟수:{' '}
            {Array.from(
              { length: 4 },
              (_, bar) => section.drums.kick.slice(bar * 16, bar * 16 + 16).filter(Boolean).length,
            ).join(' → ')}
          </p>
          <p>
            네 마디 코드:{' '}
            {section.harmony.chords.map((id) => (id ? CHORDS[id].label : '쉼')).join(' → ')} ·
            베이스 {section.harmony.bass ? '켜짐' : '꺼짐'}
          </p>
        </div>
      ))}
      <p>패턴 그림은 첫 마디를 보여줘요. 뒤 마디의 변화는 전체 소리를 듣고 확인해요.</p>
    </div>
  );
}
