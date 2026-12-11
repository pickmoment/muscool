import { useState } from 'react';
import { AudioLines, Drum, Ear, MoveUpRight, Waypoints } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import type { Project } from '../../music/model';
import ListeningDaily from './ListeningDaily';
import MelodyPractice from '../melody-practice/MelodyPractice';
import RhythmPractice from '../rhythm-practice/RhythmPractice';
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
  const [mode, setMode] = useState<'pulse' | 'reproduce' | 'listen' | 'pitch' | 'contour'>('pulse');
  return (
    <>
      <div className="daily-mode-nav" role="group" aria-label="오늘의 감각 훈련 선택">
        {[
          { id: 'pulse' as const, label: '박 따라 두드리기', icon: AudioLines },
          { id: 'reproduce' as const, label: '리듬 따라 치기', icon: Drum },
          { id: 'listen' as const, label: '같은 리듬 찾기', icon: Ear },
          { id: 'pitch' as const, label: '높낮이 구별', icon: MoveUpRight },
          { id: 'contour' as const, label: '멜로디 흐름 구별', icon: Waypoints },
        ].map(({ id, label, icon: Icon }) => (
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
            {label}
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
    </>
  );
}
