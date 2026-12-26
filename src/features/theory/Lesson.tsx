import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Headphones,
  Play,
  Repeat2,
  Square,
} from 'lucide-react';
import { catalog, phases, type Entry } from '../../content/theory';
import type { Example } from '../../content/theory/types';
import type { Props } from './Theory';
import { compile, pitches, rows, sameMusic, timing, validExample } from './score';
import { Explorer } from './Explorer';
import { Lab, Roll, Staff } from './Lab';
import { reviewAt, type StudyRecord } from './progress';

export default function Lesson({
  item,
  progress,
  update,
  transport,
  compose,
}: Props & { item: Entry }) {
  const r = progress.entries?.[item.id] ?? {};
  const step = r.step ?? 0;
  const current = useRef(r);
  current.current = r;
  const [listening, listen] = useState(false);
  const [loop, repeat] = useState(false);
  const [ear, setEar] = useState<'A' | 'B'>();
  const [answer, setAnswer] = useState<string>();
  const [unknown, draw] = useState(() => (Math.random() < 0.5 ? 'A' : 'B'));
  const [reverse] = useState(() => Math.random() < 0.5);
  const draft = r.draft && validExample(r.draft) ? r.draft : item.b;
  const next = catalog[catalog.indexOf(item) + 1];
  const playing = transport.playingId;
  const head = useRef<HTMLHeadingElement>(null);
  function save(patch: StudyRecord) {
    current.current = { ...current.current, ...patch };
    update({ last: item.id, entries: { ...progress.entries, [item.id]: current.current } });
  }
  useEffect(() => {
    if (progress.last !== item.id || r.step === undefined) save({ step });
  }, [item.id]);
  function go(i: number) {
    transport.stop();
    save({ step: i });
    head.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  const at = (id: string, ex: Example) =>
    playing === id ? Math.floor(transport.step / timing(ex).stride) : -1;
  function play(ex: Example, id: string) {
    if (playing === id) {
      transport.stop();
      return;
    }
    const { song, end } = compile(ex);
    void transport.start(
      song,
      { start: 0, end, loop: loop && id !== 'X' && id !== 'explore' },
      undefined,
      id,
    );
  }
  function playBoth() {
    const a = compile(item.a);
    const b = compile(item.b);
    void transport.start(
      a.song,
      { start: 0, end: a.end, loop: false },
      () => {
        void transport.start(b.song, { start: 0, end: b.end, loop: false }, undefined, 'B');
      },
      'A',
    );
  }
  function player(ex: Example, id: string, label: string) {
    const active = playing === id;
    return (
      <button aria-pressed={active} onClick={() => play(ex, id)}>
        {active ? <Square size={15} /> : <Play size={15} />}
        {active ? '정지' : label}
      </button>
    );
  }
  function compare() {
    return (
      <>
        <div className="th-examples">
          {[item.a, item.b].map((ex, i) => {
            const id = i ? 'B' : 'A';
            return (
              <button key={id} aria-pressed={playing === id} onClick={() => play(ex, id)}>
                <span>
                  <b>{id}</b>
                  {ex.label}
                  {playing === id ? <Square size={17} /> : <Play size={17} />}
                </span>
                <Roll ex={ex} at={at(id, ex)} />
                <small>
                  {ex.meter && ex.meter + ' · '}
                  {ex.bpm ?? 96} BPM · 한 박 {ex.division ?? 1}칸
                </small>
              </button>
            );
          })}
        </div>
        <div className="th-flex">
          <button onClick={playBoth}>
            <Headphones size={16} />A → B 이어 듣기
          </button>
          <button
            aria-pressed={loop}
            onClick={() => {
              transport.stop();
              repeat(!loop);
            }}
          >
            <Repeat2 size={16} />한 예시 반복
          </button>
          {playing && (
            <button onClick={transport.stop}>
              <Square size={14} />
              정지
            </button>
          )}
        </div>
      </>
    );
  }
  function quiz() {
    const options = [item.answer, item.distractor];
    if (reverse) options.reverse();
    return (
      <>
        <h2>어느 예시가 들리나요?</h2>
        <div className="th-flex">
          <button
            className="th-solid"
            onClick={() => {
              listen(true);
              play(unknown === 'A' ? item.a : item.b, 'X');
            }}
          >
            <Headphones size={16} />
            {playing === 'X' ? '정지' : listening ? '다시 듣기' : '소리 듣기'}
          </button>
          {player(item.a, 'A', 'A 확인')}
          {player(item.b, 'B', 'B 확인')}
        </div>
        <div className="th-choices">
          {(['A', 'B'] as const).map((key) => (
            <button
              key={key}
              disabled={!listening}
              aria-pressed={ear === key}
              onClick={() => {
                setEar(key);
                save({ ear: key === unknown, earMiss: key !== unknown });
              }}
            >
              {key} · {key === 'A' ? item.a.label : item.b.label}
            </button>
          ))}
        </div>
        {ear && (
          <p role="status">
            {ear === unknown
              ? '맞았어요. ' + item.listen
              : '두 예시를 다시 듣고 비교해 보세요. ' + item.listen}
          </p>
        )}
        {ear === unknown && (
          <button
            onClick={() => {
              transport.stop();
              draw(Math.random() < 0.5 ? 'A' : 'B');
              listen(false);
              setEar(undefined);
            }}
          >
            한 번 더 출제
          </button>
        )}
        <hr />
        <h2>{item.question}</h2>
        <div className="th-choices">
          {options.map((o) => (
            <button
              key={o}
              aria-pressed={answer === o}
              onClick={() => {
                setAnswer(o);
                const ok = o === item.answer;
                save({ concept: ok, conceptMiss: !ok });
              }}
            >
              {o}
            </button>
          ))}
        </div>
        {answer && (
          <p role="status">
            {answer === item.answer ? '맞았어요. ' : '다시 골라 보세요. '}
            {item.why}
          </p>
        )}
        <small>
          청음 {r.ear ? '통과' : '도전 중'}　·　개념 {r.concept ? '통과' : '도전 중'}
        </small>
      </>
    );
  }
  const sounded = rows(draft).some((l) => l.some((t) => pitches(t).length));
  const ready = r.tried && r.concept && r.ear && r.applied;
  const reviewing = r.reviewing;
  const changed = !sameMusic(draft, item.b);
  const note = (
    <label className="th-note">
      내가 고른 소리와 그 이유
      <textarea
        placeholder="무엇을 바꿨고 어떻게 들렸나요?"
        maxLength={2000}
        rows={3}
        value={r.note ?? ''}
        onChange={(e) => save({ note: e.target.value })}
      />
    </label>
  );
  return (
    <>
      <header className="th-heading">
        <div>
          <small>
            {item.id}　·　{item.name}
          </small>
          <h1 tabIndex={-1} ref={head}>
            {item.title}
          </h1>
        </div>
        <button
          aria-label="북마크"
          aria-pressed={!!r.marked}
          onClick={() => save({ marked: !r.marked })}
        >
          <Bookmark size={18} fill={r.marked ? 'currentColor' : 'none'} />
        </button>
      </header>
      <nav className="th-steps" aria-label="강의 단계">
        {phases.map((phase, i) => (
          <button key={phase} aria-current={step === i ? 'step' : undefined} onClick={() => go(i)}>
            <span>{i + 1}</span>
            {phase}
          </button>
        ))}
      </nav>
      <article className="th-panel th-reader">
        {step === 0 && (
          <>
            <h2>{item.listen}</h2>
            {compare()}
            <p>가로는 시간, 세로는 음높이예요. 다른 색은 함께 울리는 두 번째 성부예요.</p>
          </>
        )}
        {step === 1 && (
          <>
            <h2>{item.term}</h2>
            <p className="th-prose">{item.explain}</p>
            {compare()}
            {(['03', '04', '05'].includes(item.course) || item.id === '10-01') && (
              <Explorer id={item.id} play={play} active={playing === 'explore'} />
            )}
            {['01-08', '01-09', '01-10'].includes(item.id) && (
              <>
                <h3>높은음자리표에서 음높이 읽기</h3>
                {[item.a, item.b].map((ex, i) => (
                  <div key={i}>
                    <small>
                      {i ? 'B' : 'A'} · {ex.label}
                    </small>
                    <Staff line={rows(ex)[0]} at={at(i ? 'B' : 'A', ex)} />
                  </div>
                ))}
              </>
            )}
          </>
        )}
        {(step === 2 || step === 4) && (
          <>
            <h2>{step === 2 ? item.experiment : item.mission}</h2>
            <p>
              {step === 2
                ? 'B를 복사했어요. 칸을 눌러 음을 고르고 바꿔 보세요.'
                : '실험한 악보로 시작해요. 더 긴 작업은 작곡하기에서 이어 가세요.'}
            </p>
            <div className="th-flex th-controls">
              {player(item.a, 'A', 'A 듣기')}
              {player(item.b, 'B', '원래 B')}
              <button className="th-solid" disabled={!sounded} onClick={() => play(draft, 'draft')}>
                {playing === 'draft' ? <Square size={15} /> : <Play size={15} />}
                {playing === 'draft' ? '정지' : '내 연주 듣기'}
              </button>
              <button
                aria-pressed={loop}
                onClick={() => {
                  transport.stop();
                  repeat(!loop);
                }}
              >
                <Repeat2 size={15} />
                반복
              </button>
              {r.tried && <small>실습 기록됨</small>}
            </div>
            <Lab
              original={item.b}
              draft={draft}
              transport={transport}
              at={at('draft', draft)}
              setDraft={(ex) => {
                transport.stop();
                save({
                  draft: ex,
                  tried: r.tried || !sameMusic(ex, item.b),
                  applied: !!r.applied && (!!r.finished || sameMusic(ex, draft)),
                });
              }}
            />
            {step === 4 && (
              <>
                <div className="th-flex">
                  <button
                    disabled={!sounded}
                    onClick={() => compose(compile(draft, item.term + ' 연습').song, item.id)}
                  >
                    작곡하기에서 사본 열기 <ArrowRight size={16} />
                  </button>
                  <button
                    disabled={!r.applied && (!r.tried || !sounded)}
                    aria-pressed={!!r.applied}
                    onClick={() => save({ applied: !r.applied })}
                  >
                    <Check size={16} />
                    {r.applied ? '응용 기록됨' : changed ? '이 소리로 과제 완성' : '과제 완성 기록'}
                  </button>
                </div>
                {!r.tried && <p>먼저 한 칸을 바꿔 소리를 실험한 뒤 과제 완성을 기록하세요.</p>}
                <p>
                  첫 음은 멜로디로, 겹친 음은 추가 악기의 응답 선율로 옮겨요. 사본의 편집은 강의에
                  반영되지 않아요.
                </p>
                {note}
              </>
            )}
          </>
        )}
        {step === 3 && quiz()}
        {step === 5 && (
          <>
            <h2>{item.term}</h2>
            <p className="th-prose">{item.explain}</p>
            <div className="th-flex">
              {player(item.b, 'B', 'B 듣기')}
              {sounded && player(draft, 'draft', '내 연주 듣기')}
            </div>
            <div className="th-flex">
              {(
                [
                  [2, r.tried, '실험에서 악보 바꾸기'],
                  [3, r.ear, '청음 맞히기'],
                  [3, r.concept, '개념 확인하기'],
                  [4, r.applied, '작곡 과제 완성하기'],
                ] as const
              ).map(([i, done, name]) => (
                <button key={name} onClick={() => go(i)}>
                  {done && <Check size={16} />}
                  {name}
                </button>
              ))}
            </div>
            {note}
            {r.finished && !reviewing ? (
              <>
                <p role="status">
                  학습 완료 · 다음 복습 {new Date(reviewAt(r)).toLocaleDateString('ko-KR')}
                </p>
                <button
                  onClick={() => {
                    setEar(undefined);
                    setAnswer(undefined);
                    listen(false);
                    draw(Math.random() < 0.5 ? 'A' : 'B');
                    save({ reviewing: true, ear: false, concept: false, step: 3 });
                    transport.stop();
                  }}
                >
                  다시 풀기
                </button>
              </>
            ) : (
              <>
                {!ready && <p>위에서 체크되지 않은 활동을 마치면 완료할 수 있어요.</p>}
                <button
                  className="th-solid"
                  disabled={!ready}
                  onClick={() => {
                    save({
                      finished: Date.now(),
                      reviews: r.finished ? (r.reviews ?? 0) + 1 : 0,
                      reviewing: false,
                    });
                  }}
                >
                  <Check size={16} />
                  {reviewing ? '복습 완료' : '학습 완료'}
                </button>
              </>
            )}
          </>
        )}
      </article>
      <footer className="th-footer">
        <button disabled={!step} onClick={() => go(step - 1)}>
          <ArrowLeft size={16} />
          이전
        </button>
        <a href={'#theory/' + item.course}>강의 목록</a>
        {step < 5 ? (
          <button className="th-solid" onClick={() => go(step + 1)}>
            {phases[step + 1]}
            <ArrowRight size={16} />
          </button>
        ) : (
          <a className="th-solid" href={next ? '#theory/' + next.id : '#theory'}>
            {next ? '다음 강의' : '전체 과정'}
            <ArrowRight size={16} />
          </a>
        )}
      </footer>
    </>
  );
}
