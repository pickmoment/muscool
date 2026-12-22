import { useState } from 'react';
import { ArrowLeft, AudioLines, Drum, Ear, MoveUpRight, Waypoints } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import type { Project } from '../../music/model';
import ListeningDaily from './ListeningDaily';
import MelodyPractice from '../melody-practice/MelodyPractice';
import RhythmPractice from '../rhythm-practice/RhythmPractice';
import './lessons.css';
const training = {
  pulse: '박 따라 두드리기',
  reproduce: '리듬 따라 치기',
  listen: '같은 리듬 찾기',
  pitch: '높낮이 구별',
  contour: '멜로디 흐름 구별',
};
export default function Daily({
  transport,
  dates,
  onComplete,
  onStudio,
  onImport,
}: {
  transport: Transport;
  dates: string[];
  onComplete: () => void;
  onStudio: () => void;
  onImport: (project: Project) => Promise<boolean>;
}) {
  const [mode, setMode] = useState<keyof typeof training>('pulse');
  return (
    <div className="learn-daily">
      <div className="mc-head">
        <div className="mc-line">
          <a className="mc-icon" aria-label="배우기로 돌아가기" href="#lessons">
            <ArrowLeft size={19} />
          </a>
          <div className="mc-title">
            <h1>리듬 · 음감 연습</h1>
          </div>
        </div>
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
