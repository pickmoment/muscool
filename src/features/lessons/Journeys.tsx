import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Drum,
  Headphones,
  Play,
  Plus,
  Square,
  LibraryBig,
  RotateCcw,
  ChevronRight,
  Music2,
} from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { barGrid } from '../../music/meter';
import {
  partBars,
  partStartBar,
  songBars,
  songLength,
  newSong,
  maxSongBars,
} from '../../music/song';
import { plans, planFor, concepts, soloPlan, type Plan, type Scene } from '../../content/journeys';
import {
  examplePair,
  previewSong,
  studyWork,
  reviewDue,
  reviewWork,
  reviewPrompt,
  independentWork,
  windowChoices,
  windowSong,
  windowWork,
} from '../../music/journey';
import type { Work } from '../../storage/database';
import Cover from '../compose/Cover';
import { Modal } from '../../shared/Modal';
import './journeys.css';

export function Examples({ step, transport }: { step: Scene; transport: Transport }) {
  return (
    <div className="jr-examples">
      {step.listen.map((label, i) => {
        const id = 'example-' + step.topic + i;
        const playing = transport.playingId === id;
        return (
          <button
            key={label}
            className="mc-btn"
            aria-pressed={playing}
            onClick={() => {
              if (playing) {
                transport.stop();
                return;
              }
              const { a, b, size } = examplePair(step.topic);
              const sample = i ? b : a;

              void transport.start(sample, { start: 0, end: size, loop: false }, undefined, id);
            }}
          >
            {playing ? (
              <Square size={13} fill="currentColor" />
            ) : (
              <Play size={13} fill="currentColor" />
            )}
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function Theory({ transport }: { transport: Transport }) {
  const [query, search] = useState('');
  const [open, toggle] = useState(false);
  const results = concepts.filter((s) =>
    (s.term + ' ' + s.theory).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <button
        className="mc-btn"
        onClick={() => {
          transport.stop();
          toggle(true);
        }}
      >
        <BookOpen size={16} />
        이론 찾아보기
      </button>
      {open && (
        <Modal
          title="소리로 익히는 음악 이론"
          onClose={() => {
            transport.stop();
            toggle(false);
            search('');
          }}
        >
          <input
            className="name-input"
            placeholder="박, 화음, 악센트…"
            aria-label="이론 검색"
            value={query}
            onChange={(e) => {
              transport.stop();
              search(e.target.value);
            }}
          />
          <div className="jr-terms">
            {results.map((s) => (
              <details
                name="theory"
                key={s.topic}
                onToggle={(e) => {
                  if (!e.currentTarget.open) transport.stop();
                }}
              >
                <summary>{s.term}</summary>
                <p>{s.theory}</p>
                <Examples step={s} transport={transport} />
                <p>{s.challenge}</p>
              </details>
            ))}
            {!results.length && <p>검색어를 줄이거나 다른 말로 찾아보세요.</p>}
          </div>
        </Modal>
      )}
    </>
  );
}

type Props = { works: Work[]; transport: Transport; save: (work: Work) => void };
export default function Journeys({ works, transport, save }: Props) {
  const [choose, setChoose] = useState<Plan>();
  const [soloReview, setSoloReview] = useState<Work>();
  const [selected, setSelected] = useState('');
  const [bar, setBar] = useState(-1);
  const [previewLength, setPreviewLength] = useState(1);
  const source = works.find((w) => w.song.id === selected)?.song;
  const studies = works.filter((w) => w.study).sort((a, b) => b.song.updatedAt - a.song.updatedAt);
  const recent = studies.find((w) => !w.song.finished);
  const due = studies.find(
    (w) =>
      w.song.finished &&
      reviewDue(w.study!) &&
      !studies.some((r) => r.study?.reviewOf === w.song.id && !r.song.finished),
  );
  const start = (work: Work) => {
    transport.stop();
    save(work);
    location.hash = 'lessons/' + work.song.id;
  };
  const startReview = (original: Work, practice: Work) => {
    const study = original.study!;
    save({ ...original, study: { ...study, review: (study.review ?? 0) + 1 } });
    start(practice);
  };
  const chooseSource = (plan: Plan) => {
    transport.stop();
    setChoose(plan);
    setSelected(works[0]?.song.id ?? '');
    setBar(-1);
  };
  return (
    <div className="jr-home">
      <div className="jr-heading">
        <div>
          <b className="jr-kicker">
            <Headphones size={15} />
            <a href="#lessons">배우기</a> / 작품 만들기
          </b>
          <h1>어떤 음악을 완성해 볼까요?</h1>
          <p>그림을 눌러 먼저 들어보세요. 어느 곡부터 시작해도 좋아요.</p>
        </div>
        <div className="mc-line">
          <a className="mc-btn" href="#lessons">
            <BookOpen size={16} />
            작곡 수업
          </a>
          <a className="mc-btn" href="#theory">
            음악 이론
          </a>
          <Theory transport={transport} />
        </div>
      </div>
      {recent && (
        <a className="jr-resume" href={'#lessons/' + recent.song.id}>
          <Cover mood={recent.song.mood} />
          <div>
            <small>
              {recent.study!.reviewOf
                ? '혼자 해 보기'
                : planFor(recent.study!.course).steps[recent.study!.step].title}
            </small>
            <b>{recent.song.name}</b>
          </div>
          <span>
            이어서 만들기 <ArrowRight size={16} />
          </span>
        </a>
      )}
      {due && (
        <button
          className="jr-review"
          onClick={() => {
            const study = due.study!;
            if (study.course === 'solo') {
              setSoloReview(due);
              chooseSource(soloPlan);
            } else startReview(due, reviewWork(study, due.song.id));
          }}
        >
          <RotateCcw size={17} />
          혼자 해 보기 · {reviewPrompt(due.study!)}
          <ChevronRight size={17} />
        </button>
      )}
      <div className="jr-cards">
        {plans.map((plan, i) => {
          const on = transport.playingId === plan.id;
          const work = studies.find(
            (w) => w.study?.course === plan.id && !w.study.reviewOf && !w.song.finished,
          );
          return (
            <article key={plan.id}>
              <button
                className="jr-cover"
                aria-label={plan.title + (on ? ' 정지' : ' 예시 듣기')}
                aria-pressed={on}
                onClick={() => {
                  if (on) {
                    transport.stop();
                    return;
                  }

                  const s = previewSong(plan.id);
                  setPreviewLength(songLength(s));
                  void transport.start(
                    s,
                    { start: 0, end: songLength(s), loop: false },
                    undefined,
                    plan.id,
                  );
                }}
              >
                <Cover mood={plan.cover} />
                <span>
                  0{i + 1}　{plan.bars}
                </span>
                <i>
                  {on ? (
                    <Square size={17} fill="currentColor" />
                  ) : (
                    <Play size={18} fill="currentColor" />
                  )}
                </i>
                {on && (
                  <em
                    style={{
                      width: (Math.max(0, transport.step + 1) * 100) / previewLength + '%',
                    }}
                  />
                )}
              </button>
              <div className="jr-copy">
                <small>{plan.focus}</small>
                <h2>{plan.title}</h2>
                <p>{plan.brief}</p>
                <div className="jr-actions">
                  {work ? (
                    <a className="mc-primary" href={'#lessons/' + work.song.id}>
                      이어서 만들기
                      <ArrowRight size={16} />
                    </a>
                  ) : (
                    <button
                      className="mc-primary"
                      onClick={() =>
                        plan.id === 'window' ? chooseSource(plan) : start(studyWork(plan.id))
                      }
                    >
                      {plan.id === 'window' ? '비교하고 시작' : '시작하기'}
                      <ArrowRight size={16} />
                    </button>
                  )}
                  {(work || plan.id !== 'window') && (
                    <button className="mc-link" onClick={() => chooseSource(plan)}>
                      {work ? <Plus size={15} /> : <LibraryBig size={15} />}
                      {work ? '새로 시작' : '곡 가져오기'}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <button className="jr-resume jr-solo" onClick={() => chooseSource(soloPlan)}>
        <Music2 size={22} />
        <div>
          <b>독립 작곡</b>
          <small>{soloPlan.brief}</small>
        </div>
        <span>
          새 작품 <ArrowRight size={16} />
        </span>
      </button>
      {studies.some((w) => w.song.finished) && (
        <details className="jr-shelf">
          <summary>작품별 성장 기록</summary>
          {studies
            .filter((w) => w.song.finished)
            .map(({ song, study }) => (
              <a key={song.id} className="jr-record" href={'#lessons/' + song.id}>
                <b>{song.name}</b>
                <small>
                  {study!.reviewOf ? '혼자 해 보기' : planFor(study!.course).title} ·{' '}
                  {songBars(song)}마디
                  {(study!.reviewOf || study!.course === 'solo') &&
                    (study!.helped.length
                      ? ' · 참고한 도움 ' + study!.helped.length + '단계'
                      : ' · 수업 도움 없이 완성')}
                </small>
                {study!.reflection && <p>{study!.reflection}</p>}
              </a>
            ))}
        </details>
      )}
      <div className="jr-other">
        <a href="#daily">
          <Drum size={20} />
          <b>리듬 · 음감 연습</b>
          <ChevronRight size={16} />
        </a>
        <button
          onClick={() => {
            const song = newSong(-1, 1);
            save({ song, versions: [], part: 0, stage: 0, free: true });
            location.hash = 'edit/' + song.id;
          }}
        >
          <Music2 size={20} />
          <b>빈 곡으로 자유 작곡</b>
          <ChevronRight size={16} />
        </button>
      </div>
      {studies.length > 0 && (
        <details className="jr-shelf">
          <summary>배우기에서 만든 곡 · {studies.length}</summary>
          {studies.map((w) => (
            <a key={w.song.id} className="mc-line" href={'#lessons/' + w.song.id}>
              {w.song.name}
              <small>
                {w.song.finished ? '완성' : planFor(w.study!.course).steps[w.study!.step].label} ·{' '}
                {new Date(w.song.updatedAt).toLocaleDateString('ko-KR')}
              </small>
            </a>
          ))}
        </details>
      )}
      {choose && (
        <Modal
          title={choose.title}
          focusFirstButton={choose.id === 'window'}
          onClose={() => {
            setChoose(undefined);
            setSoloReview(undefined);
            transport.stop();
          }}
        >
          {choose.id === 'solo' ? (
            <>
              {soloReview && <p>{reviewPrompt(soloReview.study!)}</p>}
              <SoloStart
                start={(work) => {
                  if (soloReview) {
                    work.study!.reviewOf = soloReview.song.id;
                    work.study!.independentTask = reviewPrompt(soloReview.study!);
                    startReview(soloReview, work);
                  } else start(work);
                }}
              />
            </>
          ) : (
            <>
              <p>{choose.brief} 원본은 내 음악에 그대로 남아요.</p>
              <div className="jr-start">
                {choose.id === 'window' ? (
                  <WindowStart start={start} transport={transport} />
                ) : (
                  <>
                    <button className="primary-button" onClick={() => start(studyWork(choose.id))}>
                      {choose.id === 'walk' ? '출발 가락으로 시작' : '빈 곡으로 시작'}
                    </button>
                    <button
                      className="secondary-button"
                      onClick={() => start(studyWork(choose.id, previewSong(choose.id)))}
                    >
                      예시곡 사본으로 시작
                    </button>
                  </>
                )}
                {source && (
                  <>
                    <label>
                      내 음악에서 고르기
                      <select
                        value={selected}
                        onChange={(e) => {
                          setSelected(e.target.value);
                          setBar(-1);
                          transport.stop();
                        }}
                      >
                        {works.map((w) => (
                          <option key={w.song.id} value={w.song.id}>
                            {w.song.name} · {songBars(w.song)}마디
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      가져올 범위
                      <select
                        value={bar}
                        onChange={(e) => {
                          setBar(+e.target.value);
                          transport.stop();
                        }}
                      >
                        <option value={-1}>전체 곡 사본</option>
                        {source.parts.flatMap((p, i) =>
                          Array.from({ length: partBars(p) }, (_, j) => (
                            <option
                              key={partStartBar(source, i) + j}
                              value={partStartBar(source, i) + j}
                              disabled={
                                !p.melody
                                  .slice(
                                    j * barGrid(source.meter).steps,
                                    (j + 1) * barGrid(source.meter).steps,
                                  )
                                  .some(Boolean)
                              }
                            >
                              {partStartBar(source, i) + j + 1}마디 멜로디
                              {choose.id === 'walk' ? ' · 네 번 반복' : ''}
                            </option>
                          )),
                        )}
                      </select>
                    </label>
                    <button
                      className="secondary-button"
                      onClick={() => start(studyWork(choose.id, source, bar < 0 ? undefined : bar))}
                    >
                      선택한 음악으로 시작
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}

function SoloStart({ start }: { start: (w: Work) => void }) {
  const [scene, setScene] = useState('');
  const [bars, setBars] = useState('8');
  const [lead, setLead] = useState('멜로디');
  return (
    <form
      className="jr-start"
      onSubmit={(e) => {
        e.preventDefault();
        if (scene.trim()) start(independentWork({ scene: scene.trim(), bars: Number(bars), lead }));
      }}
    >
      <label>
        들려주고 싶은 장면
        <input
          required
          maxLength={60}
          value={scene}
          onChange={(e) => setScene(e.target.value)}
          placeholder="예를 들면 비가 그친 아침"
        />
      </label>
      <label>
        곡 길이 (1~{maxSongBars}마디)
        <input
          type="number"
          required
          min={1}
          max={maxSongBars}
          value={bars}
          onChange={(e) => setBars(e.target.value)}
        />
      </label>
      <label>
        중심 파트
        <select value={lead} onChange={(e) => setLead(e.target.value)}>
          {['멜로디', '드럼', '화음', '베이스'].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <button className="primary-button" disabled={!scene.trim()}>
        빈 곡으로 시작
      </button>
    </form>
  );
}

function WindowStart({ start, transport }: { start: (w: Work) => void; transport: Transport }) {
  const [choices, setChoices] = useState(() => windowChoices.map(() => false));
  return (
    <>
      <p>같은 구간을 두 번 들어 보세요. ‘선택’을 눌러야 내 버전이 바뀌어요.</p>
      {windowChoices.map(({ label, from, to, options }, i) => (
        <div key={label}>
          <b>
            {from}~{to}마디 · {label}
          </b>
          <div className="jr-examples">
            {options.map((option, j) => {
              const id = 'window-' + i + '-' + j;
              const active = transport.playingId === id;
              const selected = choices[i] === !!j;
              const next = choices.map((v, k) => (k === i ? !!j : v));
              return (
                <div className="jr-choice" key={option}>
                  <button
                    className="mc-btn"
                    aria-pressed={active}
                    onClick={() => {
                      if (active) transport.stop();
                      else
                        void transport.start(
                          windowSong(next),
                          { start: (from - 1) * 16, end: to * 16, loop: false },
                          undefined,
                          id,
                        );
                    }}
                  >
                    {active ? <Square size={14} /> : <Play size={14} />}
                    {option}
                  </button>
                  <button
                    className="mc-btn"
                    aria-label={option + ' 선택'}
                    aria-pressed={selected}
                    onClick={() => {
                      transport.stop();
                      setChoices(next);
                    }}
                  >
                    {j ? 'B' : 'A'} {selected ? '선택됨' : '선택'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      <button
        className="secondary-button"
        onClick={() => {
          const s = windowSong(choices);
          if (transport.playingId === 'window-full') transport.stop();
          else
            void transport.start(
              s,
              { start: 0, end: songLength(s), loop: false },
              undefined,
              'window-full',
            );
        }}
      >
        {transport.playingId === 'window-full' ? '멈추기' : '내 선택으로 전체 듣기'} ·{' '}
        {choices.map((c) => (c ? 'B' : 'A')).join('')}
      </button>
      <button className="primary-button" onClick={() => start(windowWork(choices))}>
        13~15마디 가락 비우고 시작
      </button>
      <button className="secondary-button" onClick={() => start(windowWork(choices, false))}>
        선택한 예시 그대로 시작
      </button>
    </>
  );
}
