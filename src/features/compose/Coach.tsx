import { useEffect, useState, useMemo } from 'react';
import { Headphones, Lightbulb, Check, ArrowUpRight } from 'lucide-react';
import {
  coachChoice,
  coachTips,
  suggestion,
  lastNote,
  maxSongBars,
  partBars,
  partBarSteps,
  songBars,
} from '../../music/song';
import { hasAudibleMaterial } from '../../music/arrangement';
import { sounds } from '../../audio/score';
import type { Editor } from './Composer';

const options = { expectedOutputs: [{ type: 'text', languages: ['en'] }] };
type LocalModel = {
  availability: (opts: typeof options) => Promise<string>;
  create: (
    opts: typeof options,
  ) => Promise<{ prompt: (text: string) => Promise<string>; destroy: () => void }>;
};
const model = (globalThis as typeof globalThis & { LanguageModel?: LocalModel }).LanguageModel;
let capability: Promise<string> | undefined;
export default function Coach({ song, idx, part, offset, play, playing, change, notify }: Editor) {
  const [chosen, setChosen] = useState<number | null>(null),
    [ai, setAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const choice = chosen ?? coachChoice(part),
    tip = coachTips[choice],
    next = useMemo(() => suggestion(song, idx, choice), [song, idx, choice]);
  const size = partBarSteps(part);
  const sectionSize = size * partBars(part);
  const canAdd = songBars(song) + partBars(part) <= maxSongBars;
  const added = choice === 5;
  const target = next.parts[idx + (added ? 1 : 0)];
  const changedBar = useMemo(() => {
    if (choice === 5) return 0;
    if (next.bpm !== song.bpm) return 0;
    for (let tick = offset; tick < offset + sectionSize; tick++) {
      if (JSON.stringify(sounds(song, tick)) !== JSON.stringify(sounds(next, tick)))
        return Math.floor((tick - offset) / size);
    }
    return -1;
  }, [choice, song, offset, next, sectionSize, size]);
  const disabled = choice === 5 && !canAdd;
  const notes = part.melody.filter((n) => n !== null);
  const same = part.melody
    .slice(0, size)
    .every((n, i) => n === part.melody[i + size * (partBars(part) - 1)]);
  useEffect(() => {
    if (model) {
      capability ??= model.availability(options).catch(() => 'unavailable');
      void capability.then((v) => setAi(v === 'available'));
    }
  }, []);
  const ask = async () => {
    if (!model) return;
    setBusy(true);
    try {
      const session = await model.create(options);
      try {
        const text = await session.prompt(
          'Choose one useful next composition exercise. Return one digit only. 0 vary the melody, 1 simplify, 2 try minor chords, 3 add a cadence, 4 add energy' +
            (canAdd ? ', 5 add a response' : '') +
            '. Section data: ' +
            JSON.stringify({
              melody: part.melody,
              chords: part.harmony.chords,
              bpm: song.bpm,
              drumHits: Object.values(part.drums).flat().filter(Boolean).length,
            }),
        );
        if (!/^[0-5]$/.test(text.trim()) || (+text === 5 && !canAdd)) throw Error();
        setChosen(+text);
      } finally {
        session.destroy();
      }
    } catch {
      notify('기기 AI가 제안을 고르지 못했어요. 목록에서 직접 골라보세요.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mc-coach">
      <h3>
        <Lightbulb size={18} />
        작곡 도우미
      </h3>
      <p>
        {!notes.length
          ? '아직 멜로디가 비어 있어요.'
          : same
            ? '첫 마디와 끝 마디의 멜로디가 같아요.'
            : notes.length + '개 음으로 만든 ' + (idx + 1) + '번째 구간이에요.'}
      </p>
      <select
        aria-label="어떤 도움이 필요하세요?"
        value={choice}
        onChange={(e) => {
          if (playing.startsWith('coach')) play(playing);
          setChosen(+e.target.value);
        }}
      >
        {coachTips.map((t, i) => (
          <option key={i} value={i}>
            {t.label}
          </option>
        ))}
      </select>
      {disabled ? (
        <p>응답을 더할 마디가 부족해요. 곡의 길이를 줄인 뒤 다시 시도해 보세요.</p>
      ) : changedBar < 0 || !hasAudibleMaterial(target) ? (
        <p>이 구간에서는 차이가 잘 들리지 않아요. 다른 제안을 골라보세요.</p>
      ) : (
        <>
          <div className="mc-compare">
            {['현재', '제안'].map((label, i) => {
              const id = 'coach' + i;
              const start = offset + (added || choice === 2 ? 0 : changedBar * size);
              const end =
                choice === 2 || added
                  ? offset + sectionSize + (i && added ? sectionSize : 0)
                  : start + size;
              return (
                <button
                  key={id}
                  aria-pressed={playing === id}
                  onClick={() => play(id, i ? next : song, start, end)}
                >
                  <Headphones size={15} />
                  {playing === id ? '정지' : label + ' 듣기'}
                </button>
              );
            })}
          </div>
          <p>
            {choice === 0 && lastNote(part) < 0
              ? '비어 있는 마디에 짧은 가락을 넣었어요.'
              : tip.why}
          </p>
          <button
            className="mc-apply"
            onClick={() => {
              change(next, choice === 5 ? idx + 1 : idx);
              setChosen(null);
              notify('제안을 적용했어요. 되돌리기로 이전 소리로 돌아갈 수 있어요.');
            }}
          >
            <Check size={16} />이 제안 적용하기
          </button>
        </>
      )}
      <a href="#lessons">
        작곡 과정 둘러보기 <ArrowUpRight size={14} />
      </a>
      {ai && (
        <button className="mc-link" disabled={busy} onClick={() => void ask()}>
          {busy ? '추천을 고르고 있어요…' : '기기 AI로 연습 추천받기'}
        </button>
      )}
    </section>
  );
}
