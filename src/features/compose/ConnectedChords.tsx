import { useMemo } from 'react';
import { Play, Square } from 'lucide-react';
import { backingStyles } from '../../music/backing';
import { CHORDS, chordAt } from '../../music/chords';
import { pitchName } from '../../music/pitches';
import { partBarSteps, type Part } from '../../music/song';
import { connectedVoicing } from '../../music/voiceLeading';
import type { Editor } from './Composer';

const prefix = 'compare-voicing-';

function firstDifference(part: Part) {
  for (let bar = 0; bar < part.harmony.chords.length; bar++) {
    const pattern = part.harmony.patterns?.[bar];
    if (
      pattern &&
      (!pattern.chords.length ||
        (pattern.chordMode ?? backingStyles[pattern.style].voicing) === 'power')
    )
      continue;
    for (const second of [false, true]) {
      const id = chordAt(part.harmony, bar, second);
      if (!id) continue;
      const original = CHORDS[id].notes;
      const connected = connectedVoicing(part, bar, second);
      if (connected.some((note, i) => note !== original[i]))
        return { bar, second, id, original, connected };
    }
  }
}

export default function ConnectedChords({ editor }: { editor: Editor }) {
  const { song, part, idx, offset, playing, play, edit, transport, notify } = editor;
  const active = !!part.harmony.connected;
  const difference = useMemo(
    () => firstDifference({ ...part, harmony: { ...part.harmony, connected: true } }),
    [part],
  );
  const size = partBarSteps(part);
  const last = difference?.bar ?? 0;
  const first = Math.max(0, last - 1);
  const number = offset / size + last + 1;

  function audition(connected: boolean) {
    const parts = [...song.parts];
    parts[idx] = { ...part, harmony: { ...part.harmony, connected } };
    play(
      prefix + (connected ? 'b' : 'a'),
      { ...song, parts },
      offset + first * size,
      offset + (last + 1) * size,
    );
  }

  function stop() {
    if (playing.startsWith(prefix)) transport.stop();
  }

  return (
    <details
      className="mc-details"
      onToggle={(event) => {
        if (!event.currentTarget.open) stop();
      }}
    >
      <summary>가까운 음으로 화음 연결{active && ' · 적용 중'}</summary>
      <p>이 구간에서 앞 화음과 가까운 자리로 화음의 음들을 옮겨요. 멜로디와 베이스는 그대로예요.</p>
      {difference ? (
        <>
          <p>
            {number}마디 {difference.second ? '후반' : '앞부분'}의 {difference.id} 화음을 들어
            보세요. {difference.original.map(pitchName).join(' · ')} →{' '}
            {difference.connected.map(pitchName).join(' · ')}
          </p>
          <div className="mc-chips" role="group" aria-label="화음 연결 비교">
            {(
              [
                ['a', 'A 원래 배치'],
                ['b', 'B 가까운 배치'],
              ] as const
            ).map(([id, name]) => {
              const listening = playing === prefix + id;
              return (
                <button key={id} aria-pressed={listening} onClick={() => audition(id === 'b')}>
                  {listening ? <Square size={14} /> : <Play size={14} />}
                  {name} {listening ? '정지' : '듣기'}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <p>
          현재 구간은 두 배치가 같아요. 서로 다른 화음을 연달아 넣어 보세요. 파워 코드는 원래 배치를
          유지해요.
        </p>
      )}
      <div className="mc-line">
        <button
          className="mc-link"
          onClick={(event) => {
            stop();
            const details = event.currentTarget.closest('details');
            if (details) details.open = false;
          }}
        >
          현재 설정 유지
        </button>
        <button
          className="mc-btn"
          disabled={!active && !difference}
          onClick={() => {
            stop();
            edit((draft) => {
              if (active) delete draft.harmony.connected;
              else draft.harmony.connected = true;
            });
            notify(
              active
                ? '이 구간을 원래 화음 배치로 돌렸어요.'
                : '이 구간의 화음을 가까운 음으로 연결했어요.',
            );
          }}
        >
          {active ? '화음 연결 해제' : '이 구간에 적용'}
        </button>
      </div>
    </details>
  );
}
