import { useState, useMemo } from 'react';
import { ArrowUpRight, Check, Headphones, Lightbulb, Square } from 'lucide-react';
import { sounds, type Sound } from '../../audio/score';
import type { PlaybackLevels } from '../../audio/playbackLevels';
import { pitchName } from '../../music/pitches';
import {
  coachChoice,
  coachProfile,
  coachTips,
  lastNote,
  melodyDuration,
  partBars,
  partBarSteps,
  suggestion,
  type Part,
  type Song,
} from '../../music/song';
import { layers } from '../../music/texture';
import type { Editor } from './Composer';
import { useLivePreview } from './useLivePreview';
import './coach.css';

function audible(event: Sound, levels: PlaybackLevels) {
  return event.channel >= 3 && !event.drum ? true : levels[event.drum ?? layers[event.channel]] > 0;
}

function comparisonBar(song: Song, part: Part, draft: Part, levels: PlaybackLevels) {
  const original = { ...song, parts: [part] };
  const candidate = { ...song, parts: [draft] };
  const size = partBarSteps(part);
  for (let i = 0; i < part.melody.length; i++) {
    const atStart = i % size === 0;
    const before = sounds(original, i, false, undefined, atStart).filter((e) => audible(e, levels));
    const after = sounds(candidate, i, false, undefined, atStart).filter((e) => audible(e, levels));
    if (JSON.stringify(before) !== JSON.stringify(after)) return Math.floor(i / size);
  }
  return -1;
}

function bassChanges(song: Song, before: Part, after: Part, bar: number) {
  const original = { ...song, parts: [before] };
  const candidate = { ...song, parts: [after] };
  const size = partBarSteps(before);
  const line = (score: Song, i: number) => sounds(score, i).filter((e) => e.channel === 2);
  for (let i = bar * size; i < (bar + 1) * size; i++) {
    if (JSON.stringify(line(original, i)) !== JSON.stringify(line(candidate, i))) return true;
  }
  return false;
}

function changeDescription(before: Part, after: Part, bar: number, choice: number) {
  if (choice === 5) return '가락을 닮은 응답 ' + partBars(before) + '마디 추가';
  const oldEnd = lastNote(before, bar);
  const newEnd = lastNote(after, bar);
  if (choice === 0) {
    if (oldEnd < 0) return '빈 마디에 짧은 가락 추가';
    return '끝음 ' + pitchName(before.melody[oldEnd]!) + ' → ' + pitchName(after.melody[oldEnd]!);
  }
  if (choice === 1) {
    if (oldEnd !== newEnd) return '끝음을 쉬어 다음 가락에 여백 만들기';
    if (oldEnd < 0 || melodyDuration(before, oldEnd) === melodyDuration(after, newEnd))
      return '마지막 박의 하이햇 쉬기';
    return (
      '끝음 길이 ' + melodyDuration(before, oldEnd) + '칸 → ' + melodyDuration(after, newEnd) + '칸'
    );
  }
  if (choice === 2) {
    return (
      '화음 ' +
      (before.harmony.chords[bar] ?? '없음') +
      ' → ' +
      after.harmony.chords[bar] +
      ' · 가락 유지'
    );
  }
  if (choice === 3) return '끝음 ' + pitchName(after.melody[newEnd]!) + '에 길게 머물기';
  const i = after.strengths.findIndex((strength, i) => strength !== before.strengths[i]);
  return pitchName(after.melody[i]!) + ' 세기 ' + before.strengths[i] + ' → ' + after.strengths[i];
}

export default function Coach({
  song,
  idx,
  part,
  bar,
  offset,
  transport,
  playing,
  change,
  notify,
  themesOnly = false,
}: Editor & { themesOnly?: boolean }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [decision, setDecision] = useState<'keep' | 'apply' | null>(null);
  const { levels, stop } = transport;
  const recommended = useMemo(() => coachChoice(part, song, levels), [part, song, levels]);
  const choice = chosen ?? recommended;
  const tip = coachTips[choice];
  const profile = useMemo(() => coachProfile(part, song, levels), [part, song, levels]);
  const next = useMemo(() => suggestion(song, idx, choice, bar), [song, idx, choice, bar]);
  const added = choice === 5;
  const full = added && next.parts.length === song.parts.length;
  const changedBar = useMemo(() => {
    if (!added) return comparisonBar(song, part, next.parts[idx], levels);
    if (full) return -1;
    const reply = next.parts[idx + 1];
    const score = { ...next, parts: [reply] };
    return reply.melody.some((_, i) => sounds(score, i).some((e) => audible(e, levels))) ? 0 : -1;
  }, [added, full, song, part, next, idx, levels]);
  const editBar = choice === 3 ? partBars(part) - 1 : bar;
  const size = partBarSteps(part);
  const startBar = added ? 0 : Math.max(0, changedBar - 1);
  const endBar = added ? partBars(part) : Math.min(partBars(part), editBar + 2);
  const start = offset + startBar * size;
  const end = offset + endBar * size;
  const canCompare = decision === null && !full && changedBar >= 0;
  const bassChanged = useMemo(
    () =>
      (choice === 2 || choice === 3) &&
      levels.bass > 0 &&
      bassChanges(song, part, next.parts[idx], editBar),
    [choice, levels.bass, song, part, next, idx, editBar],
  );
  const listen = useLivePreview(transport, {
    'coach-original':
      (canCompare && { score: song, range: { start, end, audition: true } }) || null,
    'coach-candidate':
      (canCompare && {
        score: next,
        range: { start, end: end + (added ? part.melody.length : 0), audition: true },
      }) ||
      null,
  });
  const range = [offset / size + startBar + 1, offset / size + endBar];
  return (
    <section className="mc-coach">
      <h3>
        <Lightbulb size={18} />
        작곡 도우미
      </h3>
      <p>
        {profile.notes
          ? `소리 나는 마디에서 ${profile.perBeat.toFixed(1)}음/박 · ${Math.round(profile.coverage * 100)}% 동안 가락이 이어져요.`
          : '이 구간에 들리는 멜로디가 없어요.'}
        {profile.repeats && ' 같은 가락이 반복돼요.'}
      </p>
      <label className="mc-coach-intent">
        어떤 소리를 원하세요?
        <select
          value={choice}
          onChange={(e) => {
            if (playing.startsWith('coach-')) stop();
            setChosen(Number(e.target.value));
            setDecision(null);
          }}
        >
          {coachTips.map((item, i) =>
            themesOnly && i === 5 ? null : (
              <option key={item.label} value={i}>
                {item.label}
              </option>
            ),
          )}
        </select>
      </label>
      {decision ? (
        <p role="status">
          {decision === 'keep' ? '원본을 유지했어요.' : '수정안을 적용했어요.'}{' '}
          <button className="mc-coach-link" onClick={() => setDecision(null)}>
            다시 비교
          </button>
        </p>
      ) : full ? (
        <p>응답을 붙일 마디가 부족해요.</p>
      ) : !canCompare ? (
        <p>이 마디에서는 들리는 차이가 없어요. 다른 마디나 제안을 골라 보세요.</p>
      ) : (
        <>
          <div className="mc-coach-change">
            <strong>
              {added
                ? changeDescription(part, next.parts[idx + 1], 0, choice)
                : `${offset / size + editBar + 1}마디 · ${changeDescription(part, next.parts[idx], editBar, choice)}`}
            </strong>
            <p>
              {tip.why}
              {bassChanged && ' 베이스 소리도 함께 바뀌어요.'}
            </p>
            <small>
              {range[0] === range[1] ? range[0] : range.join('–')}마디 듣기
              {added && ' · 수정안은 응답까지'}
            </small>
          </div>
          <div className="mc-compare" role="group" aria-label="가락 비교">
            {(['coach-original', 'coach-candidate'] as const).map((id, i) => (
              <button key={id} aria-pressed={playing === id} onClick={() => listen(id)}>
                {playing === id ? <Square size={15} /> : <Headphones size={15} />}
                {i ? '수정안' : '원본'} {playing === id ? '정지' : '듣기'}
              </button>
            ))}
          </div>
          <div className="mc-coach-actions">
            <button
              className="secondary-button"
              onClick={() => {
                if (playing.startsWith('coach-')) stop();
                setDecision('keep');
              }}
            >
              원본 유지
            </button>
            <button
              className="mc-apply"
              onClick={() => {
                stop();
                change(next, added ? idx + 1 : idx, added ? 0 : editBar);
                setDecision('apply');
                notify('수정안을 적용했어요. 되돌리기로 원본을 다시 불러올 수 있어요.');
              }}
            >
              <Check size={16} />
              수정안 적용
            </button>
          </div>
        </>
      )}
      <a href="#lessons">
        작곡 과정 둘러보기 <ArrowUpRight size={14} />
      </a>
    </section>
  );
}
