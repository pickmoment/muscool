import { tasks, training } from '../../content/workshop';
import type { Mode } from '../../content/workshop';
import { lessons } from '../../content/lessons';
import { useState } from 'react';
import { ArrowLeft, AudioLines, Drum, Ear, MoveUpRight, Waypoints } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import type { Project } from '../../music/model';
import ListeningDaily from './ListeningDaily';
import MelodyPractice from '../melody-practice/MelodyPractice';
import RhythmPractice from '../rhythm-practice/RhythmPractice';
export default function Daily({
  lessonId,
  transport,
  dates,
  onComplete,
  onStudio,
  onImport,
}: {
  lessonId?: string;
  transport: Transport;
  dates: string[];
  onComplete: () => void;
  onStudio: () => void;
  onImport: (project: Project) => Promise<boolean>;
}) {
  const lesson = lessons.find((l) => l.id === lessonId);
  const [mode, setMode] = useState<Mode>((lesson && tasks[lesson.id].practice) || 'pulse');
  return (
    <div className="learn-daily">
      <div className="mc-head">
        <div className="mc-line">
          <a
            className="mc-icon"
            aria-label={lesson ? '수업으로 돌아가기' : '수업 목록'}
            href={lesson ? '#lessons/' + lesson.id : '#lessons'}
          >
            <ArrowLeft size={19} />
          </a>
          <div className="mc-title">
            <h1>리듬 · 음감 연습</h1>
          </div>
        </div>
        {lesson && (
          <a className="mc-btn" href={'#lessons/' + lesson.id}>
            {lesson.title} 수업으로 돌아가기
          </a>
        )}
      </div>
      <div className="mc-stages" role="group" aria-label="오늘의 감각 훈련 선택">
        {[
          { id: 'pulse' as const, icon: AudioLines },
          { id: 'reproduce' as const, icon: Drum },
          { id: 'listen' as const, icon: Ear },
          { id: 'pitch' as const, icon: MoveUpRight },
          { id: 'contour' as const, icon: Waypoints },
        ].map(({ id, icon: Icon }) => (
          <button
            key={id}
            aria-pressed={mode === id}
            className={mode === id ? 'active' : ''}
            onClick={() => {
              transport.stop();
              setMode(id);
            }}
          >
            <Icon size={17} />
            {training[id]}
          </button>
        ))}
      </div>
      {mode === 'pitch' || mode === 'contour' ? (
        <MelodyPractice key={mode} kind={mode} transport={transport} onComplete={onComplete} />
      ) : mode === 'listen' ? (
        <ListeningDaily
          transport={transport}
          dates={dates}
          onComplete={onComplete}
          onStudio={onStudio}
        />
      ) : (
        <RhythmPractice
          key={mode}
          kind={mode}
          transport={transport}
          onComplete={onComplete}
          onImport={onImport}
        />
      )}
    </div>
  );
}
