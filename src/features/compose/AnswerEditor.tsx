import { Plus, Trash2 } from 'lucide-react';
import type { AnswerNote } from '../../music/orchestra';
import { pitchName, pitchRows } from '../../music/pitches';

export default function AnswerEditor({
  bar,
  steps,
  automatic,
  fixed,
  setFixed,
}: {
  bar: number;
  steps: number;
  automatic: AnswerNote[];
  fixed: AnswerNote[] | null;
  setFixed: (notes: AnswerNote[] | null) => void;
}) {
  const positions = Array.from({ length: steps }, (_, i) => i);
  const taken = new Set(fixed?.map(({ at }) => at));
  const free = positions.find((at) => !taken.has(at));
  function save(notes: AnswerNote[]) {
    notes.sort((a, b) => a.at - b.at);
    setFixed(
      notes.map((note, i) => ({
        ...note,
        length: Math.min(note.length, (notes[i + 1]?.at ?? steps) - note.at),
      })),
    );
  }
  function alter(i: number, patch: Partial<AnswerNote>) {
    save(fixed!.map((note, j) => (i === j ? { ...note, ...patch } : note)));
  }
  return (
    <fieldset className="od-answer">
      <legend>{bar}마디 응답 선율</legend>
      <div className="od-tools">
        {fixed ? (
          <>
            <button
              type="button"
              disabled={free === undefined}
              onClick={() => {
                if (free === undefined) return;
                const note = { at: free, midi: fixed.at(-1)?.midi ?? 67, length: 1, strength: 59 };
                save([...fixed, note]);
              }}
            >
              <Plus size={15} />
              응답 음 추가
            </button>
            <button type="button" onClick={() => setFixed(null)}>
              고정 해제
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setFixed(automatic)}>
            이 마디 응답 고정
          </button>
        )}
      </div>
      {fixed ? (
        <>
          <p className="od-hint">멜로디나 화음을 고쳐도 이 마디의 응답은 유지돼요.</p>
          {fixed.length === 0 && <p className="od-hint">응답 음이 없는 마디예요.</p>}
          {fixed.length > 0 && (
            <div className="od-answer-notes" aria-label="고정 응답 음 목록">
              {fixed.map((note, i) => (
                <div className="od-answer-note" key={note.at}>
                  <label>
                    시작 칸
                    <select
                      aria-label={`${i + 1}번째 응답 음 시작 칸`}
                      value={note.at}
                      onChange={(e) => alter(i, { at: Number(e.target.value) })}
                    >
                      {positions.map((at) => (
                        <option key={at} value={at} disabled={at !== note.at && taken.has(at)}>
                          {at + 1}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    음높이
                    <select
                      aria-label={`${i + 1}번째 응답 음높이`}
                      value={note.midi}
                      onChange={(e) => alter(i, { midi: Number(e.target.value) })}
                    >
                      {pitchRows.map((midi) => (
                        <option key={midi} value={midi}>
                          {pitchName(midi)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    길이 (칸)
                    <select
                      aria-label={`${i + 1}번째 응답 음 길이`}
                      value={Math.min(note.length, (fixed[i + 1]?.at ?? steps) - note.at)}
                      onChange={(e) => alter(i, { length: Number(e.target.value) })}
                    >
                      {positions.slice(0, (fixed[i + 1]?.at ?? steps) - note.at).map((j) => (
                        <option key={j} value={j + 1}>
                          {j + 1}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    aria-label={`${i + 1}번째 응답 음 삭제`}
                    onClick={() => setFixed(fixed.filter((_, j) => j !== i))}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <p className="od-hint">
          {automatic.length
            ? `자동 응답 ${automatic.length}음 · 고정하면 한 음씩 고칠 수 있어요.`
            : '자동 응답이 없는 마디예요. 고정한 뒤 직접 음을 추가할 수 있어요.'}
        </p>
      )}
    </fieldset>
  );
}
