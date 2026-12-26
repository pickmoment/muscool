import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  CircleHelp,
  LibraryBig,
  MonitorDown,
  Music2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { storage } from '../storage/database';
import type { Progress, Work } from '../storage/database';
import { newSong, fromLesson } from '../music/song';
import type { Song } from '../music/song';
import { isCourseWork } from '../music/lessonTransfer';
import { useTransport } from '../audio/useTransport';
import { defaultPlaybackLevels, type PlaybackLevels } from '../audio/playbackLevels';
import { Modal } from '../shared/Modal';
import { ThemePicker } from './ThemePicker';
import { useInstallPrompt } from './useInstallPrompt';
import { dateKey } from '../shared/files';
import '../features/compose/compose.css';

const Start = lazy(() => import('../features/studio/Launcher'));
const Collection = lazy(() =>
  import('../features/compose/Collection').then(({ Collection }) => ({ default: Collection })),
);
const Journeys = lazy(() => import('../features/lessons/Journeys'));
const Lessons = lazy(() => import('../features/lessons/Lessons'));
const Theory = lazy(() => import('../features/theory/Theory'));
const Daily = lazy(() => import('../features/lessons/Daily'));
const Composer = lazy(() => import('../features/compose/Composer'));
const PlaybackSettings = lazy(() => import('./PlaybackSettings'));

const nav = [
  ['make', '작곡하기', Music2],
  ['lessons', '배우기', BookOpen],
  ['library', '내 음악', LibraryBig],
] as const;
export default function App() {
  const [route, setRoute] = useState(location.hash.slice(1));
  const [path, id, guide] = route.split('/');
  const [works, setWorks] = useState<Work[]>([]);
  const [ready, setReady] = useState(false),
    [help, setHelp] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [levels, setLevels] = useState(defaultPlaybackLevels);
  const [progress, setProgress] = useState<Progress>({ lessons: [], dailyDates: [] });
  const [message, setMessage] = useState(''),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const notify = useCallback((s: string) => {
    setMessage(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(''), 4000);
  }, []);
  const install = useInstallPrompt(notify);
  const [fallback] = useState(() => newSong(0));
  const work = works.find((w) => w.song.id === id);
  const transport = useTransport(work?.song ?? fallback, notify, levels);
  const [saving, setSaving] = useState(0),
    [failed, setFailed] = useState(false);
  const openingCourse = path === 'edit' && work && isCourseWork(work) ? work : undefined;
  const current =
    path === 'daily' || path === 'lessons' || path === 'theory' || openingCourse
      ? 'lessons'
      : path === 'library'
        ? 'library'
        : 'make';
  useEffect(() => {
    let live = true;
    void Promise.all([storage.works(), storage.loadProgress(), storage.loadPlaybackLevels()])
      .then(([{ works, skipped }, record, storedLevels]) => {
        if (live) {
          setWorks(works);
          if (skipped)
            notify('현재 형식으로 읽을 수 없는 작품 ' + skipped + '개를 목록에서 제외했어요.');
          setProgress(record);
          setLevels(storedLevels);
        }
      })
      .catch(() => {
        if (live) {
          setFailed(true);
          notify('저장 공간을 열 수 없어요. 작업 파일을 내려받아 주세요.');
        }
      })
      .finally(() => {
        if (live) setReady(true);
      });
    const update = () => {
      transport.stop();
      setRoute(location.hash.slice(1));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => {
      live = false;
      window.removeEventListener('hashchange', update);
      clearTimeout(timer.current);
    };
  }, [notify, transport.stop]);
  useEffect(() => {
    if (!saving) return;
    const protect = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [saving]);
  const record = (value: Progress) => {
    setProgress(value);
    void storage.saveProgress(value).catch(() => notify('학습 기록을 저장하지 못했어요.'));
  };
  const changeLevels = (value: PlaybackLevels) => {
    setLevels(value);
    void storage.savePlaybackLevels(value).catch(() => notify('소리 설정을 저장하지 못했어요.'));
  };
  const save = (w: Work) => {
    setWorks((prev) => [w, ...prev.filter((v) => v.song.id !== w.song.id)]);
    setSaving((n) => n + 1);
    void storage
      .put(w)
      .then(() => setFailed(false))
      .catch(() => {
        setFailed(true);
        notify('이 기기에 저장하지 못했어요. 작업 파일을 내려받아 주세요.');
      })
      .finally(() => setSaving((n) => n - 1));
  };
  const create = (song: Song, free = false, editorTab?: Work['editorTab']) => {
    transport.stop();
    save({ song, part: 0, editorTab, stage: song.themes ? 2 : 0, versions: [], free });
    location.hash = 'edit/' + song.id;
  };
  const [lastOpened, setLastOpened] = useState<string>();
  useEffect(() => {
    if ((path === 'edit' || path === 'lessons') && id) setLastOpened(id);
  }, [path, id]);
  const active = works.find((w) => w.song.id === lastOpened) ?? works[0];
  const editing = !!(ready && work && path === 'edit' && !openingCourse);
  const navigation = (
    <nav aria-label="주 메뉴">
      {nav.map(([to, label, Icon]) => (
        <a key={to} href={'#' + to} aria-current={current === to ? 'page' : undefined}>
          <Icon size={17} />
          {label}
        </a>
      ))}
    </nav>
  );
  const actions = (
    <div className="mc-top-actions">
      {install && (
        <button className="mc-install" onClick={install} title="muscool 앱 설치">
          <MonitorDown size={18} aria-hidden="true" />앱 설치
        </button>
      )}
      <ThemePicker />
      <button
        className="mc-settings"
        aria-label="소리 설정"
        disabled={!ready}
        onClick={() => setSettingsOpen(true)}
      >
        <SlidersHorizontal size={18} />
        <span>소리 설정</span>
      </button>
      <button className="mc-help" onClick={() => setHelp(true)} aria-label="사용 안내">
        <CircleHelp size={18} />
        <span>사용 안내</span>
      </button>
    </div>
  );
  return (
    <div className={editing ? 'mc mc-editing' : 'mc'}>
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        본문으로 건너뛰기
      </a>
      {!editing && (
        <header className="mc-top">
          <div>
            <a href="#make" className="mc-logo" aria-label="muscool 홈">
              <img src="./favicon.svg" width={34} height={34} alt="" />
              muscool<span>.</span>
            </a>
            {navigation}
            {actions}
          </div>
        </header>
      )}
      <main id="main" tabIndex={-1}>
        <Suspense fallback={<p role="status">화면을 준비하고 있어요…</p>}>
          {!ready ? (
            <p role="status">음악을 준비하고 있어요…</p>
          ) : work &&
            ((path === 'edit' && !openingCourse) || (path === 'lessons' && work.study)) ? (
            <Composer
              key={route}
              menu={
                editing && (
                  <details
                    className="project-menu"
                    onBlur={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.currentTarget.open = false;
                        e.currentTarget.querySelector('summary')?.focus();
                      }
                    }}
                  >
                    <summary aria-label="주 메뉴">
                      <img src="./favicon.svg" width={28} height={28} alt="" />
                      <span>muscool.</span>
                      <ChevronDown size={14} />
                    </summary>
                    <div>
                      {navigation}
                      {actions}
                    </div>
                  </details>
                )
              }
              guide={guide}
              studying={path === 'lessons'}
              work={work}
              save={save}
              status={failed ? '저장 실패' : saving ? '저장 중' : '자동 저장됨'}
              transport={transport}
              notify={notify}
            />
          ) : current === 'lessons' ? (
            <>
              {path === 'theory' ? (
                <Theory
                  key={id}
                  id={id}
                  transport={transport}
                  progress={progress.theory ?? {}}
                  update={(theory) => record({ ...progress, theory })}
                  compose={(song, theoryId) => {
                    save({
                      song,
                      theoryId,
                      part: 0,
                      stage: 0,
                      editorTab: '멜로디',
                      free: true,
                      versions: [],
                    });
                    location.hash = 'edit/' + song.id;
                  }}
                />
              ) : path === 'daily' ? (
                <Daily
                  key={id}
                  lessonId={id}
                  transport={transport}
                  dates={progress.dailyDates}
                  onComplete={() =>
                    record({
                      ...progress,
                      dailyDates: [...new Set([...progress.dailyDates, dateKey()])],
                    })
                  }
                  onStudio={() => (location.hash = active ? 'edit/' + active.song.id : 'make')}
                  onImport={async (p) => {
                    create(fromLesson(p), true);
                    return true;
                  }}
                />
              ) : path === 'lessons' && id === 'projects' ? (
                <Journeys works={works} transport={transport} save={save} />
              ) : (
                <Lessons
                  works={works}
                  transport={transport}
                  save={save}
                  progress={progress}
                  record={record}
                  openingCourse={openingCourse}
                  activeId={id}
                  status={failed ? '저장 실패' : saving ? '저장 중' : '자동 저장됨'}
                />
              )}
            </>
          ) : path === 'library' ? (
            <Collection
              works={works}
              transport={transport}
              create={create}
              notify={notify}
              remove={async (song) => {
                try {
                  await storage.remove(song.id);
                  setWorks((prev) => prev.filter((w) => w.song.id !== song.id));
                } catch {
                  notify('작품을 삭제하지 못했어요.');
                }
              }}
            />
          ) : (
            <Start transport={transport} create={create} active={active} progress={progress} />
          )}
        </Suspense>
      </main>
      {message && (
        <div role="status" className="toast">
          <span>{message}</span>
          <button aria-label="알림 닫기" onClick={() => setMessage('')}>
            <X size={16} />
          </button>
        </div>
      )}
      {settingsOpen && (
        <Suspense fallback={<p role="status">소리 설정을 열고 있어요…</p>}>
          <PlaybackSettings
            levels={levels}
            onChange={changeLevels}
            transport={transport}
            sample={fallback}
            onClose={() => {
              if (transport.playingId === 'settings') transport.stop();
              setSettingsOpen(false);
            }}
          />
        </Suspense>
      )}
      {help && (
        <Modal title="작곡 작업실 사용법" onClose={() => setHelp(false)}>
          <ol className="help-list">
            <li>
              배우기 → 음악 이론에서 예시 두 가지를 듣고 음을 직접 바꿔 보세요. 실험한 악보를 새
              작품으로 열 수 있어요.
            </li>
            <li>
              배우기에서 8마디를 분해하거나 내 곡 미션을 골라 보세요. 반복 재생 중에 한 곳을 바꾸고
              수정 전과 번갈아 들을 수 있어요.
            </li>
            <li>
              건반, 허밍, 코드, 리듬 등 먼저 떠오른 요소를 고르세요. 빈 마디나 템플릿으로도 시작할
              수 있어요.
            </li>
            <li>
              주제 보관함에서 가락을 만드세요. 마디 테두리는 편집 위치, 세로선은 재생 위치, 밑줄은
              반복 범위예요. 상단에서 들을 범위를 고르고 재생하세요.
            </li>
            <li>
              후보 비교에서 현재 연주 A와 후보 B를 번갈아 들어보세요. 적용하기 전까지 악보는
              그대로예요. 변경한 음은 Ctrl 또는 ⌘와 Z를 함께 눌러 되돌릴 수 있어요.
            </li>
            <li>
              곡 구성에서는 원본의 사본을 편집해요. 구간을 끌어 순서를 바꾸고 연결 버튼으로 경계 두
              마디를 비교할 수 있어요.
            </li>
            <li>
              에너지 곡선의 점을 위아래로 끌어 반주의 밀도를 바꾸세요. 비어 있는 반주는 먼저 장르를
              적용하세요.
            </li>
            <li>
              믹스와 출력에서 음량을 조절하고 WAV, MIDI, 작업 파일을 저장하세요. 작품은 현재
              브라우저에 자동 저장돼요.
            </li>
          </ol>
          <button className="primary-button" onClick={() => setHelp(false)}>
            확인
          </button>
        </Modal>
      )}
    </div>
  );
}
