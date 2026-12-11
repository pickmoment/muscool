import { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowRight,
  AudioLines,
  Check,
  ChevronDown,
  Copy,
  Drum,
  Headphones,
  Lightbulb,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import {
  analyzeProject,
  copyBar,
  createProject,
  melodyPreset,
  NOTE_NAMES,
  NOTE_ROWS,
} from '../../music/model';
import type { DrumId, Project } from '../../music/model';
import { download } from '../../shared/files';
import { lessons } from '../../content/lessons';
import { CourseEntry } from '../first-song';
import { FirstSongCourse } from '../first-song';
import type { CourseControls } from '../first-song';
import type { FirstSongSession } from '../../music/firstSong';
import { lastMelodyIndex } from '../../music/firstSong';
import { firstSongSteps } from '../../content/firstSong';

type Props = {
  project: Project;
  onChange: (p: Project) => void;
  transport: Transport;
  onLesson: (id: string) => void;
  onExport: () => void;
  exporting: boolean;
  onUndo: () => void;
  canUndo: boolean;
  notify: (text: string) => void;
  course: CourseControls | null;
  courseSession: FirstSongSession | null;
  courseBusy: boolean;
  onStartCourse: () => void;
};
const drumLabels: { id: DrumId; name: string; english: string; mark: string }[] = [
  { id: 'kick', name: '킥', english: 'Kick', mark: '●' },
  { id: 'snare', name: '스네어', english: 'Snare', mark: '≋' },
  { id: 'hat', name: '하이햇', english: 'Hi-hat', mark: '×' },
];
export default function Studio({
  project,
  onChange,
  transport,
  onLesson,
  onExport,
  exporting,
  onUndo,
  canUndo,
  notify,
  course,
  courseSession,
  courseBusy,
  onStartCourse,
}: Props) {
  const guided = !!course && course.session.step < 5;
  const guideStep = course ? firstSongSteps[Math.min(course.session.step, 4)] : null;
  const courseStep = course?.session.step;
  useEffect(() => {
    if (courseStep !== undefined && courseStep < 5) {
      const guide = firstSongSteps[Math.min(courseStep, 4)];
      setMode(guide.mode);
      setBar(guide.bar);
    }
  }, [courseStep]);
  const edit = (next: Project) => {
    if (guided) transport.stop();
    onChange(next);
  };
  const [mode, setMode] = useState<'rhythm' | 'melody'>('rhythm');
  const [bar, setBar] = useState(0);
  const [allBars, setAllBars] = useState(true);
  const [tempo, setTempo] = useState(String(project.bpm));
  useEffect(() => setTempo(String(project.bpm)), [project.bpm]);
  const [mixer, setMixer] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const { playing, step, start, stop, preview } = transport;
  const stats = analyzeProject(project);
  useEffect(() => {
    if (playing && step >= 0) setBar(Math.floor(step / 16));
  }, [playing, step]);
  const toggle = () => {
    if (playing) stop();
    else void start(undefined, allBars ? undefined : { start: bar * 16, end: bar * 16 + 16 });
  };
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (
        guided ||
        e.code !== 'Space' ||
        e.repeat ||
        (e.target as HTMLElement).closest('input,select,textarea,button,[role="dialog"]')
      )
        return;
      e.preventDefault();
      toggle();
    };
    document.addEventListener('keydown', handle);
    return () => document.removeEventListener('keydown', handle);
  });
  const hit = (id: DrumId, s: number) => {
    const next = structuredClone(project);
    const index = bar * 16 + s;
    next.drums[id][index] = !next.drums[id][index];
    edit(next);
    if (next.drums[id][index] && !playing) preview(id);
  };
  const putNote = (note: number, s: number) => {
    const next = structuredClone(project);
    const index = bar * 16 + s;
    next.melody[index] = next.melody[index] === note ? null : note;
    edit(next);
    if (next.melody[index] && !playing) preview(note);
  };
  const clear = () => {
    const next = structuredClone(project);
    if (mode === 'rhythm')
      Object.values(next.drums).forEach((row) => row.fill(false, bar * 16, bar * 16 + 16));
    else next.melody.fill(null, bar * 16, bar * 16 + 16);
    edit(next);
    notify(
      `${bar + 1}마디의 ${mode === 'rhythm' ? '리듬' : '멜로디'}를 비웠어요. 되돌리기로 복원할 수 있어요.`,
    );
  };
  const preset = () => {
    const next = structuredClone(project);
    if (mode === 'melody') next.melody = melodyPreset();
    else next.drums = createProject().drums;
    edit(next);
    notify(`${mode === 'rhythm' ? '기본 비트' : '멜로디 예시'}를 4마디에 넣었어요.`);
  };
  const randomize = () => {
    const next = structuredClone(project);
    if (mode === 'rhythm') {
      for (let s = 0; s < 16; s++) {
        next.drums.kick[bar * 16 + s] = s === 0 || s === 8 || (s % 2 === 0 && Math.random() < 0.15);
        next.drums.snare[bar * 16 + s] = s === 4 || s === 12;
        next.drums.hat[bar * 16 + s] = s % 2 === 0 || Math.random() < 0.2;
      }
    } else
      for (let s = 0; s < 16; s++)
        next.melody[bar * 16 + s] =
          s % 4 === 0 ? NOTE_ROWS[Math.floor(Math.random() * NOTE_ROWS.length)] : null;
    edit(next);
    notify(`${bar + 1}마디에 새로운 아이디어를 만들었어요.`);
  };
  return (
    <>
      {course ? (
        <FirstSongCourse {...course} project={project} />
      ) : (
        <CourseEntry session={courseSession} busy={courseBusy} onStart={onStartCourse} />
      )}
      {!course && (
        <section className="studio-hero">
          <div className="hero-copy">
            <span className="eyebrow">
              <span className="tiny-dot" /> LET’S MAKE SOME MUSIC
            </span>
            <h2>
              생각은 잠시 끄고,
              <br />
              감각을 켜볼까요<span>?</span>
            </h2>
            <p>
              한 칸을 누르는 순간, 음악이 시작돼요.
              <br className="desktop-break" /> 정답은 없어요. 마음에 드는 소리를 찾아보세요.
            </p>
            <button className="hero-link" onClick={() => setShowGuide((v) => !v)}>
              처음이라면, 이렇게 해보세요 <ArrowRight size={15} />
            </button>
          </div>
          <div className="sound-art" aria-hidden="true">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="orbit orbit-three" />
            <span className="art-star star-one">✳</span>
            <span className="art-star star-two">✦</span>
            <div className={`record ${playing ? 'spinning' : ''}`}>
              <div className="record-groove" />
              <div className="record-label">
                <AudioLines size={42} strokeWidth={1.5} />
              </div>
            </div>
            <div className="art-caption">
              <span /> YOUR SOUND, YOUR RULES
            </div>
            <span className="art-note">♪</span>
          </div>
        </section>
      )}
      {showGuide && (
        <div className="guide-banner">
          <Lightbulb size={22} />
          <div>
            <strong>세 가지만 해보세요.</strong>
            <p>
              ① 칸을 눌러 소리를 켜고 끄세요. ② 재생을 눌러 들어보세요. ③ 멜로디 탭에서 음을 더한 뒤
              작품을 저장하세요.
            </p>
          </div>
          <button className="text-button" onClick={() => setShowGuide(false)}>
            접기
          </button>
        </div>
      )}
      <div className="workspace-layout">
        <section
          className={`editor-card card ${guided ? 'guided-editor' : ''}`}
          id="music-editor"
          aria-label="음악 편집기"
        >
          <div className="editor-heading">
            <div>
              <span className="section-kicker">YOUR PLAYGROUND</span>
              <h3>
                작은 아이디어가 음악이 되는 곳<span className="live-badge">LIVE</span>
              </h3>
            </div>
            {!guided && (
              <button
                className={`icon-button ${mixer ? 'selected' : ''}`}
                aria-label="믹서 설정"
                aria-expanded={mixer}
                onClick={() => setMixer((v) => !v)}
              >
                <SlidersHorizontal size={19} />
              </button>
            )}
          </div>
          {guided && guideStep && (
            <div className="course-editor-hint" id="course-grid-hint">
              <Lightbulb size={16} />
              <p>{guideStep.hint}</p>
              <span>
                {guideStep.bar + 1}마디 · {guideStep.mode === 'rhythm' ? '하이햇 줄' : '멜로디'}
              </span>
            </div>
          )}
          <div className="editor-tabs" role="tablist" aria-label="편집할 요소">
            <button
              role="tab"
              aria-selected={mode === 'rhythm'}
              disabled={guided && guideStep?.mode !== 'rhythm'}
              className={mode === 'rhythm' ? 'active' : ''}
              onClick={() => setMode('rhythm')}
            >
              <Drum size={17} /> 리듬 만들기
            </button>
            <button
              role="tab"
              aria-selected={mode === 'melody'}
              disabled={guided && guideStep?.mode !== 'melody'}
              className={mode === 'melody' ? 'active' : ''}
              onClick={() => setMode('melody')}
            >
              <Music2 size={17} /> 멜로디 얹기 <span className="tab-dot" />
            </button>
          </div>
          {mixer && !guided && (
            <div className="mixer-panel">
              {(['drums', 'melody'] as const).map((id) => (
                <label key={id}>
                  <Volume2 size={16} />
                  {id === 'drums' ? '드럼' : '멜로디'}
                  <input
                    aria-label={`${id === 'drums' ? '드럼' : '멜로디'} 음량`}
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={project.volumes[id]}
                    onChange={(e) =>
                      edit({
                        ...project,
                        volumes: { ...project.volumes, [id]: Number(e.target.value) },
                      })
                    }
                  />
                  <span>{Math.round(project.volumes[id] * 100)}%</span>
                </label>
              ))}
            </div>
          )}
          <div className="sequence-toolbar">
            <div className="bar-tabs" role="group" aria-label="마디 선택">
              {[0, 1, 2, 3].map((b) => (
                <button
                  key={b}
                  className={bar === b ? 'active' : ''}
                  aria-pressed={bar === b}
                  disabled={guided && course!.session.step < 3 && b !== guideStep?.bar}
                  onClick={() => {
                    stop();
                    setBar(b);
                  }}
                >
                  <span>{String(b + 1).padStart(2, '0')}</span> 마디
                </button>
              ))}
            </div>
            <span className="time-signature">
              4/4 <span>·</span> {mode === 'rhythm' ? '16 STEP' : 'C PENTATONIC'}
            </span>
          </div>
          <div className="sequencer-scroll">
            <div className={`sequencer ${mode}`}>
              <div className="beat-labels">
                <span />
                {Array.from({ length: 16 }, (_, s) => (
                  <span key={s} className={s % 4 === 0 ? 'main-beat' : ''}>
                    {s % 4 === 0 ? `${s / 4 + 1}` : '·'}
                  </span>
                ))}
              </div>
              {mode === 'rhythm'
                ? drumLabels.map(({ id, name, english, mark }) => (
                    <div className={`sequence-row ${id}`} key={id}>
                      <button
                        className="track-label"
                        onClick={() => preview(id)}
                        aria-label={`${name} 소리 듣기`}
                      >
                        <span className="drum-mark">{mark}</span>
                        <span>
                          <strong>{name}</strong>
                          <small>{english}</small>
                        </span>
                      </button>
                      {Array.from({ length: 16 }, (_, s) => (
                        <button
                          key={s}
                          aria-label={`${bar + 1}마디 ${name} ${s + 1}번째 칸`}
                          aria-pressed={project.drums[id][bar * 16 + s]}
                          className={`step ${guided && course!.session.step === 0 && id === 'hat' && bar === 0 && [2, 6].includes(s) ? 'course-target' : ''} ${Math.floor(s / 4) % 2 ? 'alternate' : ''} ${project.drums[id][bar * 16 + s] ? 'on' : ''} ${step === bar * 16 + s ? 'current' : ''}`}
                          onClick={() => hit(id, s)}
                        >
                          {project.drums[id][bar * 16 + s] && <span />}
                        </button>
                      ))}
                    </div>
                  ))
                : NOTE_ROWS.map((n, i) => (
                    <div className="sequence-row note-row" key={n}>
                      <button
                        className="track-label piano-key"
                        onClick={() => preview(n)}
                        aria-label={`${NOTE_NAMES[n]} ${n === 72 ? '높은 음' : ''} 듣기`}
                      >
                        <strong>{NOTE_NAMES[n]}</strong>
                        <small>{['C5', 'A4', 'G4', 'E4', 'D4', 'C4'][i]}</small>
                      </button>
                      {Array.from({ length: 16 }, (_, s) => (
                        <button
                          key={s}
                          className={`step ${guided && course!.session.step === 2 && bar * 16 + s === lastMelodyIndex(course!.session.baseline) ? 'course-target' : ''} ${Math.floor(s / 4) % 2 ? 'alternate' : ''} ${project.melody[bar * 16 + s] === n ? 'on' : ''} ${step === bar * 16 + s ? 'current' : ''}`}
                          aria-label={`${bar + 1}마디 ${s + 1}번째 칸 ${NOTE_NAMES[n]} ${n === 72 ? '높은 음' : ''}`}
                          aria-pressed={project.melody[bar * 16 + s] === n}
                          onClick={() => putNote(n, s)}
                        >
                          {project.melody[bar * 16 + s] === n && <span />}
                        </button>
                      ))}
                    </div>
                  ))}
            </div>
          </div>
          {guided && (
            <p className="course-scroll-hint">칸을 좌우로 밀어서 한 마디 전체를 볼 수 있어요.</p>
          )}
          <div className="sequence-tools">
            <span>
              <span className="legend-dot" />{' '}
              {mode === 'rhythm' ? '칸을 눌러 리듬을 채워보세요' : '위로 갈수록 높은 음이에요'}
            </span>
            <div>
              {!guided && (
                <button
                  className="text-button"
                  onClick={() => {
                    edit(copyBar(project, bar, mode));
                    notify('현재 마디를 나머지 마디에도 복사했어요.');
                  }}
                >
                  <Copy size={13} /> 전체에 복사
                </button>
              )}
              <button className="text-button" onClick={clear}>
                마디 비우기
              </button>
            </div>
          </div>
          {mode === 'melody' && !guided && (
            <label className="instrument-select">
              멜로디 음색{' '}
              <select
                value={project.instrument}
                onChange={(e) =>
                  edit({ ...project, instrument: e.target.value as Project['instrument'] })
                }
              >
                <option value="soft">포근한 신스</option>
                <option value="bell">맑은 벨</option>
                <option value="pluck">통통한 플럭</option>
              </select>
              <ChevronDown size={14} />
            </label>
          )}
          {!guided && (
            <div className="transport">
              <div className="play-group">
                <button
                  className={`play-button ${playing ? 'playing' : ''}`}
                  onClick={toggle}
                  aria-label={playing ? '재생 정지' : '음악 재생'}
                >
                  {playing ? (
                    <Pause size={19} fill="currentColor" />
                  ) : (
                    <Play size={19} fill="currentColor" />
                  )}
                </button>
                <div className="tempo-control">
                  <label htmlFor="tempo">TEMPO</label>
                  <div>
                    <input
                      id="tempo"
                      aria-label="빠르기 BPM"
                      type="number"
                      min="50"
                      max="160"
                      value={tempo}
                      onBlur={() => {
                        const n = Math.round(Number(tempo));
                        const bpm = Math.min(
                          160,
                          Math.max(50, Number.isFinite(n) ? n : project.bpm),
                        );
                        setTempo(String(bpm));
                        if (bpm !== project.bpm) onChange({ ...project, bpm });
                      }}
                      onChange={(e) => {
                        setTempo(e.target.value);
                        const n = Number(e.target.value);
                        if (Number.isInteger(n) && n >= 50 && n <= 160)
                          edit({ ...project, bpm: n });
                      }}
                    />
                    <span>BPM</span>
                  </div>
                </div>
                <input
                  className="tempo-slider"
                  aria-label="빠르기 조절"
                  type="range"
                  min="50"
                  max="160"
                  value={project.bpm}
                  onChange={(e) => edit({ ...project, bpm: Number(e.target.value) })}
                />
              </div>
              <label className="loop-toggle">
                <input
                  type="checkbox"
                  checked={allBars}
                  onChange={(e) => {
                    stop();
                    setAllBars(e.target.checked);
                  }}
                />
                <span className="switch" />
                4마디 이어 듣기
              </label>
            </div>
          )}
          <div className="editor-footer">
            {!guided ? (
              <span className="keyboard-hint">
                <kbd>space</kbd> 재생 / 정지
              </span>
            ) : (
              <span className="guided-play-hint">위의 A·B 버튼으로 비교해서 들어보세요</span>
            )}
            <div>
              <button
                className="text-button"
                onClick={() => {
                  if (guided) stop();
                  onUndo();
                }}
                disabled={!canUndo}
                aria-label="되돌리기"
              >
                <RotateCcw size={14} />
              </button>
              {!guided && (
                <button className="text-button" onClick={preset}>
                  <Sparkles size={14} /> 예시 불러오기
                </button>
              )}
              {!guided && (
                <button className="text-button" onClick={randomize}>
                  <Shuffle size={14} /> 새 아이디어
                </button>
              )}
            </div>
          </div>
        </section>
        <aside className="studio-aside">
          {guided && guideStep ? (
            <div className="mission-card course-map">
              <span className="section-kicker">ONE IDEA, FOUR BARS</span>
              <h3>
                작은 반복에
                <br />
                변화 한 방울.
              </h3>
              <p>
                같은 아이디어를 세 번 들려주고,
                <br />
                마지막에 작은 변화를 만들어요.
              </p>
              <div className="course-map-bars">
                {[0, 1, 2, 3].map((b) => (
                  <div key={b} className={b === guideStep.bar ? 'selected' : ''}>
                    <span>{b + 1}마디</span>
                    <strong>{b === 3 && course!.session.step >= 2 ? 'A′' : 'A'}</strong>
                    <small>
                      {b === 3 && course!.session.step >= 2 ? '끝음 바꾸기' : '같은 아이디어'}
                    </small>
                  </div>
                ))}
              </div>
              <button
                onClick={() =>
                  onLesson(
                    course!.session.step === 0
                      ? 'space'
                      : course!.session.step === 1
                        ? 'motif'
                        : 'home',
                  )
                }
              >
                관련 원리 살펴보기 <ArrowRight size={15} />
              </button>
              <p className="course-resume-note">다른 페이지를 둘러봐도 코스 진도는 보관돼요.</p>
            </div>
          ) : (
            <div className="mission-card">
              <div className="aside-top">
                <span className="section-kicker">A LITTLE CHALLENGE</span>
                <span className="challenge-icon">
                  <Sparkles size={17} />
                </span>
              </div>
              <span className="pill">첫 번째 미션</span>
              <h3>
                덜어내면,
                <br />더 들리는 것들.
              </h3>
              <p>
                하이햇 소리 2개를 지워보세요.
                <br />
                리듬의 느낌이 어떻게 달라지나요?
              </p>
              <div className="mission-steps">
                <span className={project.drums.hat.filter(Boolean).length < 32 ? 'done' : ''}>
                  {project.drums.hat.filter(Boolean).length < 32 ? <Check size={12} /> : '1'}
                </span>
                <span>하이햇에 여백 만들기</span>
              </div>
              <div className="mission-steps">
                <span className={stats.notes > 0 ? 'done' : ''}>
                  {stats.notes > 0 ? <Check size={12} /> : '2'}
                </span>
                <span>나만의 멜로디 얹기</span>
              </div>
              <button onClick={() => onLesson('space')}>
                원리 알아보기 <ArrowRight size={15} />
              </button>
            </div>
          )}
          <div className="tip-card">
            <span className="tip-icon">
              <Headphones size={18} />
            </span>
            <div>
              <strong>귀 기울여 들어보세요</strong>
              <p>
                킥은 심장처럼, 스네어는 손뼉처럼.
                <br />각 소리의 역할을 느껴보세요.
              </p>
            </div>
          </div>
          <button className="export-card" onClick={onExport} disabled={exporting}>
            <span>
              <strong>{exporting ? '소리를 담고 있어요…' : '내 음악, 파일로 간직하기'}</strong>
              <small>4마디 전체를 WAV로 내보내요</small>
            </span>
            <ArrowDownToLine size={20} />
          </button>
          <button
            className="text-button backup-button"
            onClick={() =>
              download(
                new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
                `${project.name}.muscool.json`,
              )
            }
          >
            작업 파일(.json) 백업하기 <ArrowDownToLine size={12} />
          </button>
        </aside>
      </div>
      <a className="harmony-studio-link" href="#harmony">
        <span>
          <Music2 size={17} /> 멜로디에 코드와 베이스를 더해볼까요?
        </span>
        <ArrowRight size={16} />
      </a>
      <section className="next-section">
        <div className="section-heading">
          <div>
            <span className="section-kicker">A SMALL STEP, A NEW SENSE</span>
            <h3>만들다 궁금해졌다면</h3>
          </div>
          <span>짧게 배우고, 바로 써먹어요</span>
        </div>
        <div className="mini-lessons">
          {lessons
            .filter((l) => l.category === mode)
            .map((lesson, i) => (
              <button className="mini-lesson" key={lesson.id} onClick={() => onLesson(lesson.id)}>
                <span className={`lesson-symbol symbol-${i}`}>
                  {i === 0 ? (
                    <AudioLines size={22} />
                  ) : i === 1 ? (
                    <Music2 size={22} />
                  ) : (
                    <VolumeX size={22} />
                  )}
                </span>
                <div>
                  <small>
                    LESSON {lesson.number} <span>· {lesson.minutes}분</span>
                  </small>
                  <strong>{lesson.title}</strong>
                </div>
                <ArrowRight size={16} />
              </button>
            ))}
        </div>
      </section>
    </>
  );
}
