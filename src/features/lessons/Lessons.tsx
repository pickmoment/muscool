import { useState } from 'react';
import Cover from '../compose/Cover';
import { lessonExample, lessonRange } from '../../content/examples';
import { ArrowRight, Check, Play, Square, Headphones, BookOpen } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { completedLessonCount, lessons, lessonUnits } from '../../content/lessons';
import { LessonDetail } from './LessonDetail';
import type { CourseProps } from './Workshop';
import './lessons.css';

export default function Lessons({
  activeId,
  onSelect,
  completed,
  onComplete,
  activeSongId,
  transport,
  ...courseProps
}: CourseProps & {
  activeId: string | null;
  onSelect: (id: string | null) => void;
  completed: string[];
  onComplete: (id: string) => void;
  activeSongId?: string;
  transport: Transport;
}) {
  const lesson = lessons.find((l) => l.id === activeId);
  const upcoming = lessons.find((l) => !completed.includes(l.id));
  const song = courseProps.course?.song;
  const count = completedLessonCount(completed);
  const [picked, setPicked] = useState<string>();
  const [preview, setPreview] = useState('');
  const selected = lessons.find((l) => l.id === picked) ?? lesson ?? upcoming ?? lessons[0];
  const unit = lessonUnits.find((u) => u.id === selected.unit)!;
  const items = lessons.filter((l) => l.unit === unit.id);
  const choose = (id: string) => {
    transport.stop();
    setPreview('');
    setPicked(id);
  };
  const open = (id: string | null) => {
    setPicked(id ?? lesson?.id);
    onSelect(id);
  };
  if (lesson)
    return (
      <LessonDetail
        {...courseProps}
        activeSongId={activeSongId}
        key={lesson.id}
        lesson={lesson}
        onSelect={open}
        completed={completed}
        onComplete={onComplete}
        transport={transport}
      />
    );
  return (
    <div className="mc-start learn-start">
      {song && (
        <a className="mc-resume" href={'#edit/' + song.id}>
          <Cover mood={song.mood} />
          <b>{song.name}</b>
          <span>
            이어서 만들기 <ArrowRight size={16} />
          </span>
        </a>
      )}
      <div className="mc-intro">
        <span>
          <BookOpen size={16} /> 첫 곡 배우기 · {count}/{lessons.length} 완료
        </span>
        <h1>오늘은 무엇을 배워 볼까요?</h1>
        <p>단원을 고르고 그림을 눌러 들어보세요. 배운 내용을 내 곡에 하나씩 더해요.</p>
      </div>
      {activeId && <p role="status">찾는 수업이 없어요. 아래에서 다시 골라주세요.</p>}
      <div className="mc-chips learn-units" role="group" aria-label="단원 선택">
        {lessonUnits.map((u, i) => (
          <button
            key={u.id}
            aria-pressed={u === unit}
            onClick={() =>
              choose((u.lessons.find((l) => !completed.includes(l.id)) ?? u.lessons[0]).id)
            }
          >
            {u.lessons.every((l) => completed.includes(l.id)) ? <Check size={15} /> : i + 1}{' '}
            {u.title}
          </button>
        ))}
      </div>
      <div className="mc-moods">
        {items.map((l, i) => {
          const playing = transport.playing && preview === l.id;
          const done = completed.includes(l.id);
          return (
            <button
              key={l.id}
              aria-pressed={l === selected}
              aria-label={l.title + (playing ? ' 정지' : ' 들어보기') + (done ? ' · 완료' : '')}
              onClick={() => {
                choose(l.id);
                if (!playing) {
                  setPreview(l.id);
                  void transport.start(lessonExample(l.id, 'b'), lessonRange(l));
                }
              }}
            >
              <div className="mc-poster">
                <Cover mood={i} />
                {l === selected && (
                  <span>
                    <Check size={16} strokeWidth={3} />
                  </span>
                )}
                <i>
                  {playing ? (
                    <Square size={16} fill="currentColor" />
                  ) : (
                    <Play size={18} fill="currentColor" />
                  )}
                </i>
              </div>
              <div className="mc-mood-label">
                <small>
                  {i + 1}강 · {l.minutes}분 {done && ' · 완료'}
                </small>
                <b>{l.title}</b>
                <span>{l.description}</span>
              </div>
            </button>
          );
        })}
      </div>
      <div className="mc-begin">
        <button className="mc-primary" onClick={() => open(selected.id)}>
          {completed.includes(selected.id)
            ? '다시 배우기'
            : courseProps.checked.includes(selected.id) || courseProps.course?.course?.[selected.id]
              ? '이어서 배우기'
              : '이 수업 시작하기'}{' '}
          <ArrowRight size={19} />
        </button>
        <a className="mc-link" href="#daily">
          <Headphones size={16} /> 리듬 · 음감 연습
        </a>
      </div>
    </div>
  );
}
