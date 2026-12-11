import { useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import {
  ArrowDownToLine,
  ArrowRight,
  AudioLines,
  Check,
  ChevronRight,
  Headphones,
  Layers3,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { CHORDS } from '../../music/chords';
import type { ChordId, ChordPreview } from '../../music/chords';
import type { Project } from '../../music/model';
import type { Transport } from '../../audio/useTransport';
import type { SecondSongSession } from '../../music/secondSong';
import { download } from '../../shared/files';
import { SecondSongCourse } from './SecondSongCourse';
import './harmony.css';

type Props = {
  project: Project;
  onChange: (p: Project) => void;
  transport: Transport;
  session: SecondSongSession | null;
  onSession: Dispatch<SetStateAction<SecondSongSession | null>>;
  onStart: () => void;
  busy: boolean;
  onSave: () => void;
  onLibrary: () => void;
  onExport: () => void;
  exporting: boolean;
  onUndo: () => void;
  canUndo: boolean;
};
const rootNames: Record<ChordId, string> = { C: '도', Cm: '도', F: '파', G: '솔', Am: '라' };
export default function HarmonyPage({
  project,
  onChange,
  transport,
  session,
  onSession,
  onStart,
  busy,
  onSave,
  onLibrary,
  onExport,
  exporting,
  onUndo,
  canUndo,
}: Props) {
  const course = session && session.project.id === project.id && !session.paused ? session : null;
  const guided = !!course && course.step < 5;
  const [bar, setBar] = useState(0);
  useEffect(() => {
    if (course) setBar(course.step >= 2 ? 3 : 0);
  }, [course?.step]);
  useEffect(() => {
    if (transport.playing && transport.step >= 0) setBar(Math.floor(transport.step / 16));
  }, [transport.playing, transport.step]);
  const edit = (next: Project) => {
    if (guided) transport.stop();
    onChange(next);
  };
  const setChord = (id: ChordId | null) => {
    const next = structuredClone(project);
    next.harmony.chords[bar] = id;
    edit(next);
    if (id && !transport.playing) transport.previewChord(id);
  };
  const chordId = project.harmony.chords[bar],
    chord = chordId ? CHORDS[chordId] : null;
  const toggle = () => {
    if (transport.playing) transport.stop();
    else void transport.start();
  };
  const listen = (id: ChordId, kind: ChordPreview) => transport.previewChord(id, kind);
  const progress = project.harmony.chords.filter(Boolean).length;
  return (
    <>
      {course ? (
        <SecondSongCourse
          session={course}
          project={project}
          onSession={onSession}
          onChange={onChange}
          transport={transport}
          onSave={onSave}
          onLibrary={onLibrary}
        />
      ) : (
        <section className="harmony-invite">
          <span className="harmony-invite-icon">
            <Layers3 size={28} strokeWidth={1.5} />
          </span>
          <div>
            <span className="section-kicker">YOUR SECOND SONG</span>
            <h2>
              {session && session.step < 5
                ? '만들던 반주, 이어서 완성해 볼까요?'
                : '내 멜로디에 반주를 붙이는 두 번째 코스.'}
            </h2>
            <p>C와 G로 반주 만들기 → 베이스 더하기 → 마지막 화음 바꾸기</p>
            <small>현재 작품을 별도로 보관하고 코스용 사본에서 만들어요.</small>
          </div>
          <button className="primary-button" onClick={onStart} disabled={busy}>
            {busy
              ? '준비 중…'
              : session && session.step < 5
                ? '두 번째 곡 코스 이어하기'
                : '두 번째 곡 코스 시작'}
            <ArrowRight size={15} />
          </button>
        </section>
      )}
      {!course && (
        <section className="harmony-hero">
          <div>
            <span className="eyebrow dark">SAME MELODY, NEW COLOURS</span>
            <h2>
              같은 멜로디,
              <br />
              다른 표정.
            </h2>
            <p>
              음이 겹치면 화음이, 낮은 음이 더해지면 기반이 생겨요.
              <br />네 마디에 어울리는 반주를 찾아보세요.
            </p>
          </div>
          <div className="chord-art" aria-hidden="true">
            <span>C</span>
            <span>E</span>
            <span>G</span>
            <i>한 음에서, 화음으로.</i>
          </div>
        </section>
      )}
      <div className="harmony-workspace">
        <section className="card harmony-editor" aria-label="화음 반주 편집기">
          <header>
            <div>
              <span className="section-kicker">CHORD & BASS PLAYGROUND</span>
              <h3>네 마디, 나만의 반주</h3>
              <p className="harmony-project-name">{project.name}</p>
            </div>
            <a href="#studio" className="text-button">
              리듬·멜로디 편집 <ChevronRight size={14} />
            </a>
          </header>
          <div className="chord-timeline" role="group" aria-label="반주 마디 선택">
            {project.harmony.chords.map((id, i) => (
              <button
                key={i}
                className={`${bar === i ? 'selected' : ''} ${transport.playing && Math.floor(transport.step / 16) === i ? 'sounding' : ''} ${guided && course!.step === 2 && i === 3 ? 'target-bar' : ''}`}
                aria-label={`반주 ${i + 1}마디 ${id ?? '쉼'} 선택`}
                aria-pressed={bar === i}
                onClick={() => {
                  transport.stop();
                  setBar(i);
                }}
              >
                <span>{String(i + 1).padStart(2, '0')} 마디</span>
                <strong>{id ?? '—'}</strong>
                <small>{id ? CHORDS[id].tones.join(' · ') : '반주 없이 쉬기'}</small>
                <i>{project.harmony.bass && id ? `베이스 · ${rootNames[id]}` : '베이스 없음'}</i>
              </button>
            ))}
          </div>
          <div className="chord-picker">
            <div>
              <h4>{bar + 1}마디에 놓을 코드를 골라보세요.</h4>
              <span>선택하면 구성음이 함께 울려요</span>
            </div>
            <div className="chord-pads" role="group" aria-label={`${bar + 1}마디 코드 선택`}>
              {(Object.keys(CHORDS) as ChordId[]).map((id) => (
                <button
                  key={id}
                  aria-label={`${bar + 1}마디에 ${id} 코드 놓기`}
                  aria-pressed={id === chordId}
                  className={id === chordId ? 'selected' : ''}
                  disabled={guided && !['C', 'G'].includes(id)}
                  onClick={() => setChord(id)}
                >
                  <strong>{id}</strong>
                  <small>{CHORDS[id].quality}</small>
                  <span>{CHORDS[id].tones.join(' · ')}</span>
                  {id === chordId && <Check size={12} />}
                </button>
              ))}
              <button
                aria-label={`${bar + 1}마디 반주 쉬기`}
                className={chordId === null ? 'selected' : ''}
                aria-pressed={chordId === null}
                onClick={() => setChord(null)}
              >
                <strong>—</strong>
                <small>쉼</small>
                <span>이 마디는 쉬기</span>
              </button>
            </div>
            {chord && (
              <div className="chord-description">
                <Music2 size={16} />
                <span>
                  <strong>{chord.label}</strong> · {chord.tones.join(' + ')}를 함께 연주해요.
                  {chordId === 'F' || chordId === 'G' || chordId === 'Am'
                    ? ' 음 사이의 이동을 줄이도록 구성음의 순서를 바꿨어요.'
                    : ''}
                </span>
                <button className="text-button" onClick={() => listen(chordId!, 'chord')}>
                  <Headphones size={13} /> 다시 듣기
                </button>
              </div>
            )}
          </div>
          <div className="bass-control">
            <div>
              <span className="bass-mark">
                <AudioLines size={20} />
              </span>
              <div>
                <strong>코드에 맞춰 자동 베이스</strong>
                <p>첫 번째·세 번째 박에 코드의 바탕음을 낮게 연주해요.</p>
              </div>
            </div>
            <label>
              <input
                aria-label="자동 베이스"
                type="checkbox"
                disabled={guided && course!.step === 0}
                checked={project.harmony.bass}
                onChange={(e) =>
                  edit({ ...project, harmony: { ...project.harmony, bass: e.target.checked } })
                }
              />
              <span>{project.harmony.bass ? '켜짐' : '꺼짐'}</span>
            </label>
          </div>
          <div className="harmony-mixer">
            {(['chords', 'bass'] as const).map((id) => (
              <label key={id}>
                <Volume2 size={14} />
                <span>{id === 'chords' ? '화음' : '베이스'}</span>
                <input
                  type="range"
                  aria-label={`${id === 'chords' ? '화음' : '베이스'} 음량`}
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
                <small>{Math.round(project.volumes[id] * 100)}%</small>
              </label>
            ))}
          </div>
          {!guided && (
            <div className="harmony-transport">
              <button className="primary-button" onClick={toggle}>
                {transport.playing ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}
                {transport.playing ? '전체 재생 정지' : '반주와 함께 재생'}
              </button>
              <label>
                빠르기{' '}
                <input
                  aria-label="반주 빠르기"
                  type="range"
                  min="50"
                  max="160"
                  value={project.bpm}
                  onChange={(e) => edit({ ...project, bpm: Number(e.target.value) })}
                />
                <strong>
                  {project.bpm} <small>BPM</small>
                </strong>
              </label>
            </div>
          )}
          <footer>
            <span>
              {guided
                ? '위의 A·B 버튼으로 차이를 비교해 보세요.'
                : '반주는 현재 작품의 리듬·멜로디와 함께 저장돼요.'}
            </span>
            <button
              className="text-button"
              disabled={!canUndo}
              onClick={() => {
                transport.stop();
                onUndo();
              }}
            >
              <RotateCcw size={13} /> 되돌리기
            </button>
            {!guided && (
              <button
                className="text-button"
                onClick={() =>
                  edit({ ...project, harmony: { chords: [null, null, null, null], bass: false } })
                }
              >
                반주 비우기
              </button>
            )}
          </footer>
        </section>
        <aside className="harmony-sidebar">
          <div className="harmony-note">
            <span className="section-kicker">LAYERS THAT WORK TOGETHER</span>
            <h3>
              멜로디를 감싸는
              <br />
              소리의 바탕.
            </h3>
            <p>
              화음은 음들이 만드는 관계를,
              <br />
              베이스는 낮은 음의 흐름을 더해요.
            </p>
            <div>
              <span>코드가 놓인 마디</span>
              <strong>
                {progress} <small>/ 4</small>
              </strong>
            </div>
            <div>
              <span>자동 베이스</span>
              <strong>{project.harmony.bass ? 'ON' : 'OFF'}</strong>
            </div>
            <button
              className="secondary-button"
              onClick={() => {
                const next = {
                  ...project,
                  harmony: { chords: ['C', 'G', 'C', 'G'] as ChordId[], bass: false },
                };
                edit(next);
              }}
              disabled={guided}
            >
              <Sparkles size={14} /> C–G 예시 놓기
            </button>
            <p className="harmony-context-note">
              장화음이 항상 밝고 단화음이 항상 슬픈 것은 아니에요. 느낌은 빠르기·리듬·음색과 함께
              만들어져요.
            </p>
          </div>
          <button className="export-card" disabled={exporting} onClick={onExport}>
            <span>
              <strong>{exporting ? '소리를 담고 있어요…' : '반주까지 담아 WAV 내보내기'}</strong>
              <small>리듬·멜로디·화음·베이스 전체</small>
            </span>
            <ArrowDownToLine size={19} />
          </button>
          <button
            className="text-button"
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
      <section className="harmony-discover">
        <div className="section-heading">
          <div>
            <span className="section-kicker">LISTEN TO THE DIFFERENCE</span>
            <h3>겹쳐 들으면, 무엇이 달라질까요?</h3>
          </div>
          <span>아래 듣기는 내 작품을 바꾸지 않아요</span>
        </div>
        <div className="harmony-experiments">
          <article className="card">
            <span>01 · 음의 겹침</span>
            <h4>한 음에서 화음으로</h4>
            <p>같은 도 위에 미와 솔이 겹쳐지면 어떻게 들리나요?</p>
            <div>
              <button onClick={() => listen('C', 'single')}>
                <Play size={13} /> 음 하나
              </button>
              <button onClick={() => listen('C', 'chord')}>
                <Play size={13} /> 도·미·솔
              </button>
            </div>
          </article>
          <article className="card">
            <span>02 · 장화음과 단화음</span>
            <h4>가운데 음 하나의 차이</h4>
            <p>도·미·솔의 미를 반음 낮추면 도·미♭·솔이 돼요.</p>
            <div>
              <button onClick={() => listen('C', 'chord')}>
                <Play size={13} /> C 장화음
              </button>
              <button onClick={() => listen('Cm', 'chord')}>
                <Play size={13} /> Cm 단화음
              </button>
            </div>
          </article>
          <article className="card">
            <span>03 · 저음의 역할</span>
            <h4>낮은 도를 더해보면</h4>
            <p>같은 화음에 낮은 바탕음이 더해지는 느낌을 비교해요.</p>
            <div>
              <button onClick={() => listen('C', 'chord')}>
                <Play size={13} /> 화음만
              </button>
              <button onClick={() => listen('C', 'with-bass')}>
                <Play size={13} /> 베이스 더하기
              </button>
            </div>
          </article>
        </div>
      </section>
    </>
  );
}
