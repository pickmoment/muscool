import { useState } from 'react';
import { Play, Square } from 'lucide-react';
import type { Example } from '../../content/theory/types';
import { CHORDS, type ChordId } from '../../music/chords';
import { pitchName, roots } from '../../music/pitches';

const modes: Record<string, number[]> = {
  장음계: [0, 2, 4, 5, 7, 9, 11, 12],
  자연단음계: [0, 2, 3, 5, 7, 8, 10, 12],
  화성단음계: [0, 2, 3, 5, 7, 8, 11, 12],
  '가락단음계 상행': [0, 2, 3, 5, 7, 9, 11, 12],
  '메이저 펜타토닉': [0, 2, 4, 7, 9, 12],
  '마이너 펜타토닉': [0, 3, 5, 7, 10, 12],
  도리안: [0, 2, 3, 5, 7, 9, 10, 12],
  프리지안: [0, 1, 3, 5, 7, 8, 10, 12],
  리디안: [0, 2, 4, 6, 7, 9, 11, 12],
  믹솔리디안: [0, 2, 4, 5, 7, 9, 10, 12],
  로크리안: [0, 1, 3, 5, 6, 8, 10, 12],
};
const keys = ['C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'D♭', 'A♭', 'E♭', 'B♭', 'F'];
const spellings = [
  'C D E F G A B',
  'G A B C D E F♯',
  'D E F♯ G A B C♯',
  'A B C♯ D E F♯ G♯',
  'E F♯ G♯ A B C♯ D♯',
  'B C♯ D♯ E F♯ G♯ A♯',
  'F♯ G♯ A♯ B C♯ D♯ E♯',
  'D♭ E♭ F G♭ A♭ B♭ C',
  'A♭ B♭ C D♭ E♭ F G',
  'E♭ F G A♭ B♭ C D',
  'B♭ C D E♭ F G A',
  'F G A B♭ C D E',
];
export function Explorer({
  id,
  play,
  active,
}: {
  id: string;
  play: (ex: Example, id: string) => void;
  active: boolean;
}) {
  const chords = /^(04|05)/.test(id);
  const [root, setRoot] = useState(0);
  const [mode, setMode] = useState(
    id === '03-06'
      ? '자연단음계'
      : id === '03-07'
        ? '메이저 펜타토닉'
        : id === '10-01'
          ? '도리안'
          : '장음계',
  );
  const [quality, choose] = useState(id.startsWith('05') ? 'maj7' : '');
  const index = (root * 7) % 12;
  const chord = CHORDS[(roots[root] + quality) as ChordId];
  const notes = chords ? chord.notes.map((n) => n + 12) : modes[mode].map((n) => 60 + root + n);
  const major = mode === '장음계';
  const scaleNotes = major
    ? spellings[index] + ' ' + keys[index]
    : notes.map((n) => pitchName(n).slice(0, -1)).join(' ');
  const test = () =>
    play(
      {
        label: '탐색',
        score: notes.join(' ') + (chords ? ' ' + notes.join('+') + ' _ _' : ''),
        division: 2,
      },
      'explore',
    );
  return (
    <details className="th-explore" open={id === '03-09'}>
      <summary>{chords ? '코드 탐색기 · 근음과 종류 바꾸기' : '5도권과 음계 탐색기'}</summary>
      <div className="th-explorer">
        {!chords && (
          <div className="th-circle">
            {keys.map((key, i) => (
              <button
                key={key}
                aria-pressed={index === i}
                style={{
                  left: 50 + 41 * Math.sin((i * Math.PI) / 6) + '%',
                  top: 50 - 41 * Math.cos((i * Math.PI) / 6) + '%',
                }}
                onClick={() => setRoot((i * 7) % 12)}
              >
                {key}
              </button>
            ))}
            <b>
              {keys[index]}
              {major && (
                <small>
                  {index === 0
                    ? '조표 없음'
                    : index <= 6
                      ? '♯ ' + index + '개'
                      : '♭ ' + (12 - index) + '개'}
                </small>
              )}
            </b>
          </div>
        )}
        <div>
          <div className="th-flex">
            {chords ? (
              <>
                <select aria-label="근음" value={root} onChange={(e) => setRoot(+e.target.value)}>
                  {roots.map((name, n) => (
                    <option key={name} value={n}>
                      {name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="코드 종류"
                  value={quality}
                  onChange={(e) => choose(e.target.value)}
                >
                  {Object.entries(CHORDS)
                    .filter(([key]) => /^C(?!#)/.test(key))
                    .map(([key, c]) => (
                      <option key={key} value={key.slice(1)}>
                        {c.quality}
                      </option>
                    ))}
                </select>
              </>
            ) : (
              <select aria-label="음계 종류" value={mode} onChange={(e) => setMode(e.target.value)}>
                {Object.keys(modes).map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            )}
            <button onClick={test}>
              {active ? <Square size={14} /> : <Play size={14} />}
              {active ? '정지' : chords ? '펼쳐서 함께 듣기' : '음계 듣기'}
            </button>
          </div>
          <h3>{chords ? chord.label + ' · ' + chord.tones.join(' ') : scaleNotes}</h3>
          <p>
            {chords
              ? '실제 작업실의 코드 배치로 한 음씩 들은 뒤 함께 울려요. 가장 낮은 음이 근음과 다를 수도 있어요.'
              : '원에서 시작음을 고르세요. 시계 방향 한 칸은 완전5도 위예요. 장음계에서 조표를 확인하고 다른 음계와 비교해 보세요.'}
          </p>
          {!chords && !major && (
            <small>
              음이름은 건반과 같은 표기로 표시해요. 같은 소리를 다른 이름으로 적기도 해요.
            </small>
          )}
        </div>
      </div>
    </details>
  );
}
