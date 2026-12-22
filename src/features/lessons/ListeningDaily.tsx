import { useEffect, useState } from 'react';
import { ArrowRight, Check, Ear, Play, RefreshCw, Square } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { isolatedKickGain } from '../../audio/engine';
import { createProject } from '../../music/model';
import { dateKey } from '../../shared/files';
export default function ListeningDaily({
  transport,
  dates,
  onComplete,
  onStudio,
}: {
  transport: Transport;
  dates: string[];
  onComplete: () => void;
  onStudio: () => void;
}) {
  const key = dateKey();
  const seed = [...key].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const target = seed % 3;
  const patterns = [
    [0, 4, 8, 12],
    [0, 3, 8, 11],
    [0, 6, 8, 14],
  ];
  const [listening, setListening] = useState<string | null>(null);
  const [answer, setAnswer] = useState<number | null>(null);
  const [heard, setHeard] = useState<string[]>([]);
  useEffect(() => () => transport.stop(), [transport.stop]);
  const play = (id: string, pattern: number[]) => {
    if (listening === id && transport.playing) {
      transport.stop();
      setListening(null);
      return;
    }
    const p = createProject();
    Object.values(p.drums).forEach((row) => row.fill(false));
    pattern.forEach((s) => {
      p.drums.kick[s] = true;
    });
    p.bpm = 86;
    setListening(id);
    setHeard((previous) => [...new Set([...previous, id])]);
    void transport.start(p, { start: 0, end: 16, kickGain: isolatedKickGain });
  };
  const completed = dates.includes(key);
  return (
    <>
      <div className="daily-layout">
        <section className="card daily-card">
          <div className="daily-card-header">
            <span className="pill">오늘의 감각 · 리듬 기억하기</span>
            <span>{new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })}</span>
          </div>
          <div className="ear-art">
            <Ear size={58} strokeWidth={1.3} />
            <span />
            <span />
          </div>
          <h3>
            방금 들은 리듬,
            <br />
            다시 찾을 수 있나요?
          </h3>
          <p>
            기준 리듬을 듣고, 같은 리듬의 번호를 골라보세요.
            <br />
            빠르기와 소리는 같고, 소리가 나오는 위치가 달라요.
          </p>
          <button
            className="primary-button reference-play"
            onClick={() => play('reference', patterns[target])}
          >
            {listening === 'reference' && transport.playing ? (
              <Square size={16} />
            ) : (
              <Play size={16} fill="currentColor" />
            )}{' '}
            기준 리듬 듣기
          </button>
          <div className="daily-options">
            {patterns.map((pattern, i) => (
              <div key={i} className={answer === i ? (i === target ? 'correct' : 'incorrect') : ''}>
                <button
                  className="listen-option"
                  onClick={() => play(String(i), pattern)}
                  aria-label={`선택지 ${i + 1} 듣기`}
                >
                  {listening === String(i) && transport.playing ? (
                    <Square size={16} />
                  ) : (
                    <Play size={16} />
                  )}
                  <span>리듬 {i + 1}</span>
                </button>
                <button
                  className="choose-option"
                  aria-label={`리듬 ${i + 1} 정답 선택`}
                  disabled={!heard.includes('reference') || !heard.includes(String(i))}
                  onClick={() => {
                    setAnswer(i);
                    if (i === target) {
                      transport.stop();
                      onComplete();
                    }
                  }}
                >
                  {answer === i && i === target ? <Check size={18} /> : '선택'}
                </button>
              </div>
            ))}
          </div>
          {answer !== null && (
            <div className={`answer-feedback ${answer === target ? 'correct' : ''}`} role="status">
              <strong>
                {answer === target ? '같은 리듬을 찾았어요!' : '조금 달라요. 다시 들어볼까요?'}
              </strong>
              <p>
                {answer === target
                  ? '소리 사이의 간격을 기억해냈어요. 내일도 새로운 마음으로 들어보세요.'
                  : '첫 소리 뒤에 얼마나 쉬는지 손으로 박을 짚으며 들어보세요.'}
              </p>
            </div>
          )}
          <button
            className="text-button daily-reset"
            onClick={() => {
              transport.stop();
              setAnswer(null);
              setHeard([]);
              setListening(null);
            }}
          >
            <RefreshCw size={14} /> 다시 듣기
          </button>
        </section>
        <aside>
          <div className="mission-card">
            <h3>{completed ? '오늘도 귀가\n한 뼘 자랐어요.' : '잘 듣는 것도\n연습이 되니까.'}</h3>
            <p>
              지금까지 <strong>{dates.length}일</strong> 동안
              <br />
              소리에 귀 기울였어요.
            </p>
            <div className="daily-week" aria-label="최근 7일 연습 기록">
              {Array.from({ length: 7 }, (_, i) => {
                const d = new Date();
                d.setDate(d.getDate() - 6 + i);
                const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                return (
                  <span key={i} className={dates.includes(date) ? 'done' : ''} title={date}>
                    {dates.includes(date) ? (
                      <Check size={13} />
                    ) : (
                      ['일', '월', '화', '수', '목', '금', '토'][d.getDay()]
                    )}
                  </span>
                );
              })}
            </div>
            <button onClick={onStudio}>
              내 리듬도 만들어볼까요? <ArrowRight size={15} />
            </button>
          </div>
        </aside>
      </div>
    </>
  );
}
