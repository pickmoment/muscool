import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowRight,
  AudioLines,
  Check,
  Copy,
  Drum,
  Layers3,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { Project, SectionId } from '../../music/model';
import type { Transport } from '../../audio/useTransport';
import type { ThirdSongSession } from '../../music/thirdSong';
import {
  audibleSectionKey,
  getSection,
  hasAudibleMaterial,
  selectSection,
  setArrangementOrder,
  updateSection,
  varySection,
} from '../../music/arrangement';
import { download } from '../../shared/files';
import { ThirdSongCourse } from './ThirdSongCourse';
import type { AuditionView } from './types';
import './arrangement.css';

type Props = {
  project: Project;
  onChange: (p: Project) => void;
  transport: Transport;
  session: ThirdSongSession | null;
  onSession: Dispatch<SetStateAction<ThirdSongSession | null>>;
  onCreate: () => void;
  onStart: () => void;
  busy: boolean;
  onSave: () => void;
  onLibrary: () => void;
  onExport: () => void;
  exporting: boolean;
  onUndo: () => void;
  canUndo: boolean;
};
export default function ArrangementPage({
  project,
  onChange,
  transport,
  session,
  onSession,
  onCreate,
  onStart,
  busy,
  onSave,
  onLibrary,
  onExport,
  exporting,
  onUndo,
  canUndo,
}: Props) {
  const [view, setView] = useState<AuditionView>({ order: null, section: 'A', label: '구간 듣기' });
  const course = session && session.project.id === project.id && !session.paused ? session : null;
  const guided = !!course && course.step < 4;
  const edit = (next: Project) => {
    transport.stop();
    onChange(next);
  };
  const arrangement = project.arrangement;
  const continuing = session && session.step < 4;
  const entry = (
    <section className="arr-invite">
      <span className="arr-invite-icon">
        <Layers3 size={28} />
      </span>
      <div>
        <span className="section-kicker">YOUR THIRD SONG</span>
        <h2>
          {continuing ? '만들던 8마디, 이어서 완성해 볼까요?' : '반복과 대비로 만드는 세 번째 곡.'}
        </h2>
        <p>A를 복사하고 → B를 변형하고 → 두 구간을 이어 들어요.</p>
        <small>원래 작품은 보관하고 사본에서 진행해요. 소리가 없으면 연습용 예시를 넣어요.</small>
      </div>
      <button className="primary-button" onClick={onStart} disabled={busy}>
        {busy ? '준비 중…' : continuing ? '세 번째 곡 코스 이어하기' : '세 번째 곡 코스 시작'}
        <ArrowRight size={15} />
      </button>
    </section>
  );
  if (!arrangement)
    return (
      <>
        {entry}
        <section className="arr-empty card">
          <span className="eyebrow dark">FROM A LOOP TO A SONG</span>
          <h2>
            네 마디의 아이디어를,
            <br />
            여덟 마디의 흐름으로.
          </h2>
          <div className="arr-empty-blocks" aria-hidden="true">
            <span>
              A<small>4 BARS</small>
            </span>
            <ArrowRight size={23} />
            <span>
              B<small>4 BARS</small>
            </span>
          </div>
          <p>
            지금 열려 있는 ‘{project.name}’을 A구간으로 보관하고
            <br />
            B구간을 복사해 다른 소리로 바꿔보세요.
          </p>
          <button className="primary-button" onClick={onCreate} disabled={busy}>
            현재 4마디로 자유 편곡 시작 <ArrowRight size={16} />
          </button>
          <small>현재 작품은 음악 노트에 보관하고 새로운 8마디 작품을 만들어요.</small>
        </section>
      </>
    );
  const active = arrangement.active,
    a = getSection(project, 'A'),
    b = getSection(project, 'B');
  const current = active === 'A' ? a : b;
  const different = audibleSectionKey(a) !== audibleSectionKey(b);
  const displayedOrder = transport.playing && view.order ? view.order : arrangement.order;
  const temporary =
    transport.playing && view.order && view.order.join('') !== arrangement.order.join('');
  const playheadSlot = view.order
    ? Math.floor(transport.step / 64)
    : displayedOrder.indexOf(view.section ?? active);
  const toggleFull = () => {
    if (transport.playing) transport.stop();
    else {
      setView({
        order: [...arrangement.order],
        section: null,
        label: `${arrangement.order.join('–')} 전체 8마디`,
      });
      void transport.start(undefined, { start: 0, end: 128, arrangement: true, loop: false });
    }
  };
  const playSection = () => {
    if (transport.playing) transport.stop();
    else {
      setView({ order: null, section: active, label: `${active}구간 4마디` });
      void transport.start(undefined, { start: 0, end: 64, loop: false });
    }
  };
  return (
    <>
      {course ? (
        <ThirdSongCourse
          session={course}
          project={project}
          onSession={onSession}
          onChange={onChange}
          transport={transport}
          onSave={onSave}
          onLibrary={onLibrary}
          onAudition={setView}
        />
      ) : (
        entry
      )}
      <div className="arr-workspace">
        <section className="card arr-editor" aria-label="8마디 구간 편곡기">
          <header>
            <div>
              <span className="section-kicker">ARRANGE YOUR LITTLE IDEAS</span>
              <h2>구간을 이어, 곡의 흐름을 만들어요.</h2>
              <p>{project.name}</p>
            </div>
            <span className="arr-length">
              8 <small>BARS</small>
            </span>
          </header>
          <div className="arr-order-heading">
            <strong>두 구간의 순서</strong>
            <span>
              {temporary
                ? `비교 듣기 중 · 저장된 배치는 ${arrangement.order.join('–')}`
                : '블록마다 A 또는 B를 고를 수 있어요'}
            </span>
          </div>
          <div className="arr-order">
            {displayedOrder.map((id, slot) => (
              <div
                className={`arr-block block-${id} ${transport.playing && playheadSlot === slot ? 'sounding' : ''}`}
                key={slot}
              >
                <div>
                  <span>{slot === 0 ? '앞 4마디' : '뒤 4마디'}</span>
                  <label>
                    <span className="sr-only">
                      {slot === 0 ? '앞 4마디 구간' : '뒤 4마디 구간'}
                    </span>
                    <select
                      aria-label={slot === 0 ? '앞 4마디 구간' : '뒤 4마디 구간'}
                      value={id}
                      onChange={(e) => {
                        const order = [...arrangement.order] as [SectionId, SectionId];
                        order[slot] = e.target.value as SectionId;
                        edit(setArrangementOrder(project, order));
                      }}
                    >
                      <option value="A">A 구간</option>
                      <option value="B">B 구간</option>
                    </select>
                  </label>
                </div>
                <div className="arr-mini-bars">
                  {[0, 1, 2, 3].map((bar) => (
                    <span
                      key={bar}
                      className={
                        transport.playing &&
                        playheadSlot === slot &&
                        Math.floor((transport.step % 64) / 16) === bar
                          ? 'current'
                          : ''
                      }
                    >
                      {slot * 4 + bar + 1}
                    </span>
                  ))}
                </div>
                <small>
                  {id === 'A' ? '처음의 아이디어' : different ? '달라진 아이디어' : 'A와 같은 재료'}
                </small>
              </div>
            ))}
          </div>
          <div className="arr-order-actions">
            <span>
              <span className="arr-dot" /> {displayedOrder.join(' → ')} · 4마디 + 4마디
            </span>
            <button
              className="text-button"
              disabled={arrangement.order[0] === arrangement.order[1]}
              onClick={() =>
                edit(setArrangementOrder(project, [arrangement.order[1], arrangement.order[0]]))
              }
            >
              <ArrowLeftRight size={13} /> 순서 바꾸기
            </button>
          </div>
          <div className="arr-section-heading">
            <strong>편집할 구간</strong>
            <span>A·B의 소리는 각각 보관돼요</span>
          </div>
          <div className="arr-sections" role="group" aria-label="편집할 구간 선택">
            {(['A', 'B'] as const).map((id) => {
              const section = id === 'A' ? a : b;
              return (
                <button
                  key={id}
                  className={`${active === id ? 'selected' : ''} section-${id}`}
                  aria-label={`${id}구간 편집 선택`}
                  aria-pressed={active === id}
                  onClick={() => edit(selectSection(project, id))}
                >
                  <b>{id}</b>
                  <span>
                    <strong>{id}구간 · 4마디</strong>
                    <small>
                      음표 {section.melody.filter((n) => n !== null).length}개 · 하이햇{' '}
                      {section.drums.hat.filter(Boolean).length}개
                    </small>
                    <small>
                      코드 {section.harmony.chords.filter(Boolean).length}마디 · 베이스{' '}
                      {section.harmony.bass ? 'ON' : 'OFF'}
                    </small>
                  </span>
                  {active === id && <Check size={17} />}
                </button>
              );
            })}
          </div>
          <div className="arr-variations">
            <div>
              <h3>{active}구간에 작은 변화 만들기</h3>
              <span>
                {guided && active === 'A'
                  ? '코스에서는 A를 유지하고 B를 바꿔보세요'
                  : '한 가지씩 바꾸고 전후를 들어보세요'}
              </span>
            </div>
            <div className="arr-variation-buttons">
              <button
                disabled={
                  (guided && active === 'A') ||
                  !current.drums.hat.some((on, i) => on && i % 4 !== 0)
                }
                onClick={() => edit(varySection(project, 'space'))}
              >
                <Drum size={16} />
                <strong>하이햇 덜어내기</strong>
                <small>박 사이에 여백 만들기</small>
              </button>
              <button
                disabled={(guided && active === 'A') || !current.melody.some((n) => n !== null)}
                onClick={() => edit(varySection(project, 'melody'))}
              >
                <Music2 size={16} />
                <strong>멜로디 끝음 바꾸기</strong>
                <small>마지막 음의 높이 바꾸기</small>
              </button>
              <button
                disabled={guided && active === 'A'}
                onClick={() => edit(varySection(project, 'chord'))}
              >
                <Layers3 size={16} />
                <strong>마지막 코드 바꾸기</strong>
                <small>C와 G로 끝맺음 비교</small>
              </button>
            </div>
            <div className="arr-edit-links">
              <a className="secondary-button" href="#studio">
                <Music2 size={14} /> {active}의 리듬·멜로디 직접 편집
              </a>
              <a className="secondary-button" href="#harmony">
                <Layers3 size={14} /> {active}의 코드·베이스 직접 편집
              </a>
            </div>
          </div>
          <div className="arr-transport">
            <div>
              <button className="primary-button" onClick={toggleFull}>
                {transport.playing ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}
                {transport.playing ? '재생 정지' : '전체 8마디 재생'}
              </button>
              <button className="secondary-button" onClick={playSection}>
                {active}구간만 듣기
              </button>
            </div>
            <label>
              빠르기{' '}
              <input
                type="range"
                aria-label="편곡 빠르기"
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
          <p className="arr-play-status" role="status">
            {transport.playing
              ? `${view.label} 듣는 중 · 끝나면 자동으로 멈춰요.`
              : '구간을 바꿔도 다른 구간의 편집 내용은 유지돼요.'}
          </p>
          <footer>
            <button
              className="text-button"
              onClick={() => {
                transport.stop();
                onUndo();
              }}
              disabled={!canUndo}
            >
              <RotateCcw size={13} /> 되돌리기
            </button>
            <button
              className="text-button"
              disabled={guided && active === 'B'}
              onClick={() => edit(updateSection(project, active === 'A' ? 'B' : 'A', current))}
            >
              <Copy size={13} /> {active}를 {active === 'A' ? 'B' : 'A'}에 복사
            </button>
          </footer>
        </section>
        <aside className="arr-aside">
          <div className="arr-note">
            <span className="section-kicker">REPETITION & CONTRAST</span>
            <h3>
              다시 들리는 것,
              <br />
              새롭게 들리는 것.
            </h3>
            <p>
              반복은 익숙함을 만들고,
              <br />
              대비는 새로운 방향을 만들어요.
            </p>
            <div>
              <span>A와 B</span>
              <strong>{different ? '다른 소리' : '같은 소리'}</strong>
            </div>
            <div>
              <span>저장할 순서</span>
              <strong>{arrangement.order.join('–')}</strong>
            </div>
            <p className="arr-note-small">
              작은 변화로도 충분해요. 소리가 꺼진 파트만 바꾸면 들리는 차이가 나지 않을 수 있어요.
            </p>
            {!hasAudibleMaterial(current) && (
              <p className="arr-note-small">
                현재 구간에 들리는 소리가 없어요. 직접 편집에서 음이나 음량을 더해보세요.
              </p>
            )}
          </div>
          <button className="export-card" onClick={onExport} disabled={exporting}>
            <span>
              <strong>{exporting ? '여덟 마디를 담고 있어요…' : '8마디 전체 WAV 내보내기'}</strong>
              <small>저장된 {arrangement.order.join('–')} 순서를 모두 담아요</small>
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
            구간 포함 작업 파일 백업 <ArrowDownToLine size={12} />
          </button>
        </aside>
      </div>
      <section className="arr-takeaway">
        <AudioLines size={22} />
        <div>
          <strong>지금은 두 구간, 다음에는 더 긴 이야기.</strong>
          <p>A–A의 반복과 A–B의 대비를 익히면 도입·전개·마무리로 흐름을 확장할 수 있어요.</p>
        </div>
        <Sparkles size={19} />
      </section>
    </>
  );
}
