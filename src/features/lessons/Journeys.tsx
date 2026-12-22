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
import { partBars, partStartBar, songBars, songLength, newSong } from '../../music/song';
import { plans, planFor, concepts, type Plan, type Scene } from '../../content/journeys';
import {
  examplePair,
  previewSong,
  studyWork,
  reviewDue,
  reviewWork,
  reviewPrompt,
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
  const [selected, setSelected] = useState('');
  const [bar, setBar] = useState(-1);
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
            이론과 실습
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
            save({ ...due, study: { ...study, review: (study.review ?? 0) + 1 } });
            start(reviewWork(study, due.song.id));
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
                      width: (Math.max(0, transport.step + 1) * 100) / [64, 128, 256][i] + '%',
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
                    <button className="mc-primary" onClick={() => start(studyWork(plan.id))}>
                      시작하기
                      <ArrowRight size={16} />
                    </button>
                  )}
                  <button className="mc-link" onClick={() => chooseSource(plan)}>
                    {work ? <Plus size={15} /> : <LibraryBig size={15} />}
                    {work ? '새로 시작' : '곡 가져오기'}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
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
          onClose={() => {
            setChoose(undefined);
            transport.stop();
          }}
        >
          <p>{choose.brief} 원본은 내 음악에 그대로 남아요.</p>
          <div className="jr-start">
            <button className="primary-button" onClick={() => start(studyWork(choose.id))}>
              {choose.id === 'walk' ? '출발 가락으로 시작' : '빈 곡으로 시작'}
            </button>
            <button
              className="secondary-button"
              onClick={() => start(studyWork(choose.id, previewSong(choose.id)))}
            >
              예시곡 사본으로 시작
            </button>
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
        </Modal>
      )}
    </div>
  );
}
