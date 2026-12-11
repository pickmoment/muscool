import './first-song.css';
import { ArrowRight, CheckCircle2, Clock3, Sprout } from 'lucide-react';
import type { FirstSongSession } from '../../music/firstSong';
export function CourseEntry({
  session,
  busy,
  onStart,
}: {
  session: FirstSongSession | null;
  busy: boolean;
  onStart: () => void;
}) {
  const continuing = session && session.step < 5;
  return (
    <section className="first-song-entry" aria-labelledby="first-song-entry-title">
      <span className="first-song-entry-icon">
        <Sprout size={26} strokeWidth={1.5} />
      </span>
      <div>
        <span className="section-kicker">YOUR FIRST SONG</span>
        <h2 id="first-song-entry-title">
          {continuing
            ? '만들던 첫 곡, 이어서 완성해 볼까요?'
            : session?.step === 5
              ? '첫 곡 완성! 다른 멜로디로 다시 해볼까요?'
              : '처음이라면, 10분 만에 나의 첫 곡.'}
        </h2>
        <p>리듬에 여백을 만들고, 멜로디를 반복하고, 끝음을 바꿔보세요.</p>
        <span className="course-entry-meta">
          {continuing ? (
            <>
              <CheckCircle2 size={12} /> {session.step} / 5단계 완료 · 진도와 작업이 보관되어 있어요
            </>
          ) : (
            <>
              <Clock3 size={12} /> 약 10분 · 악보 없이 · 4마디 음악 완성
            </>
          )}
        </span>
      </div>
      <button className="primary-button" disabled={busy} onClick={onStart}>
        {busy ? '준비 중…' : continuing ? '첫 곡 코스 이어하기' : '첫 곡 코스 시작'}
        <ArrowRight size={15} />
      </button>
    </section>
  );
}
