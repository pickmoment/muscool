import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  FlaskConical,
  FolderHeart,
  Headphones,
  Leaf,
  Layers3,
  LayoutPanelLeft,
  LoaderCircle,
  Save,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import Studio from '../features/studio/Studio';
import Lessons from '../features/lessons/Lessons';
import { completedLessonCount, lessons } from '../content/lessons';
import Daily from '../features/lessons/Daily';
import Library from '../features/library/Library';
import { createProject, parseProject } from '../music/model';
import type { Project } from '../music/model';
import { storage } from '../storage/database';
import type { Progress } from '../storage/database';
import { useTransport } from '../audio/useTransport';
import { renderWav } from '../audio/engine';
import { dateKey, download } from '../shared/files';
import { Modal } from '../shared/Modal';
import { completeFirstSong, createFirstSong } from '../music/firstSong';
import type { FirstSongSession } from '../music/firstSong';
import { CourseEntry } from '../features/first-song';
import HarmonyPage from '../features/harmony/HarmonyPage';
import { completeSecondSong, createSecondSong } from '../music/secondSong';
import type { SecondSongSession } from '../music/secondSong';
import ArrangementPage from '../features/arrangement/ArrangementPage';
import { createArrangement, projectBars, syncArrangement } from '../music/arrangement';
import { completeThirdSong, createThirdSong } from '../music/thirdSong';
import type { ThirdSongSession } from '../music/thirdSong';

type Page = 'studio' | 'harmony' | 'arrangement' | 'daily' | 'lessons' | 'library';
const navigation = [
  { id: 'daily' as const, name: '오늘의 감각', english: 'DAILY PRACTICE', icon: Sun },
  { id: 'studio' as const, name: '음악 실험실', english: 'PLAY & DISCOVER', icon: FlaskConical },
  { id: 'harmony' as const, name: '화음·베이스', english: 'CHORD & BASS', icon: Layers3 },
  {
    id: 'arrangement' as const,
    name: '편곡 실험실',
    english: 'REPETITION & CONTRAST',
    icon: LayoutPanelLeft,
  },
  { id: 'lessons' as const, name: '작은 수업', english: 'LITTLE LESSONS', icon: BookOpen },
  { id: 'library' as const, name: '내 음악 노트', english: 'MY COLLECTION', icon: FolderHeart },
];
function readRoute(): { page: Page; lesson: string | null } {
  const [path, lesson] = location.hash.slice(1).split('/');
  return {
    page: navigation.some((n) => n.id === path) ? (path as Page) : 'studio',
    lesson: path === 'lessons' ? (lesson ?? null) : null,
  };
}
export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [project, setProject] = useState(createProject);
  const [projects, setProjects] = useState<Project[]>([]);
  const [firstSong, setFirstSong] = useState<FirstSongSession | null>(null);
  const [courseBusy, setCourseBusy] = useState(false);
  const [secondSong, setSecondSong] = useState<SecondSongSession | null>(null);
  const [backingBusy, setBackingBusy] = useState(false);
  const [thirdSong, setThirdSong] = useState<ThirdSongSession | null>(null);
  const [arrangementBusy, setArrangementBusy] = useState(false);
  const [progress, setProgress] = useState<Progress>({ lessons: [], dailyDates: [] });
  const [history, setHistory] = useState<Project[]>([]);
  const [ready, setReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saving' | 'saved' | 'error'>('saved');
  const [toast, setToast] = useState('');
  const [saveOpen, setSaveOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const notify = useCallback((text: string) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 5500);
  }, []);
  const transport = useTransport(project, notify);
  const persistWorkspace = (
    next: Project,
    first = firstSong,
    second = secondSong,
    third = thirdSong,
  ) =>
    storage.saveWorkspace(
      next,
      first && first.project.id === next.id ? { ...first, project: next } : first,
      second && second.project.id === next.id ? { ...second, project: next } : second,
      third && third.project.id === next.id ? { ...third, project: next } : third,
    );
  useEffect(() => {
    let live = true;
    void Promise.allSettled([
      storage.loadDraft(),
      storage.listProjects(),
      storage.loadProgress(),
      storage.loadFirstSong(),
      storage.loadSecondSong(),
      storage.loadThirdSong(),
    ]).then((results) => {
      if (!live) return;
      const [draft, saved, learned, course, backing, arranged] = results;
      if (draft.status === 'fulfilled' && draft.value) setProject(draft.value);
      if (saved.status === 'fulfilled') setProjects(saved.value);
      if (learned.status === 'fulfilled') setProgress(learned.value);
      if (course.status === 'fulfilled') setFirstSong(course.value);
      if (backing.status === 'fulfilled') setSecondSong(backing.value);
      if (arranged.status === 'fulfilled') setThirdSong(arranged.value);
      if (results.some((r) => r.status === 'rejected'))
        notify(
          '저장된 데이터를 일부 불러오지 못했어요. 작품 파일을 내보내 안전하게 보관해 주세요.',
        );
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [notify]);
  useEffect(() => {
    const hashChange = () => {
      transport.stop();
      setRoute(readRoute());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', hashChange);
    return () => window.removeEventListener('hashchange', hashChange);
  }, [transport.stop]);
  useEffect(() => {
    setFirstSong((current) =>
      current && current.project.id === project.id && current.project !== project
        ? { ...current, project }
        : current,
    );
    setSecondSong((current) =>
      current && current.project.id === project.id && current.project !== project
        ? { ...current, project }
        : current,
    );
    setThirdSong((current) =>
      current && current.project.id === project.id && current.project !== project
        ? { ...current, project }
        : current,
    );
  }, [project]);
  useEffect(() => {
    if (!ready) return;
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      void persistWorkspace(
        project,
        firstSong && firstSong.project.id === project.id ? { ...firstSong, project } : firstSong,
      )
        .then(() => setSaveStatus('saved'))
        .catch(() => {
          setSaveStatus('error');
          notify('자동 저장하지 못했어요. 내 음악 노트에서 파일로 보관해 주세요.');
        });
    }, 450);
    return () => clearTimeout(timer);
  }, [project, firstSong, secondSong, thirdSong, ready, notify]);
  useEffect(() => {
    if (ready)
      void storage
        .saveProgress(progress)
        .catch(() => notify('학습 기록을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.'));
  }, [progress, ready, notify]);
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  const navigate = (page: Page, lesson?: string) => {
    transport.stop();
    location.hash = lesson ? `${page}/${lesson}` : page;
  };
  const change = (next: Project) => {
    setHistory((previous) => [...previous.slice(-39), structuredClone(project)]);
    setProject(syncArrangement({ ...next, updatedAt: Date.now() }));
  };
  const refreshProjects = async () => {
    const list = await storage.listProjects();
    setProjects(list);
  };
  const archiveCurrent = async () => {
    if (history.length > 0) {
      await storage.saveProject({ ...project, updatedAt: Date.now() });
      await refreshProjects();
    }
  };
  const replaceProject = async (next: Project, preserve = true, destination: Page = 'studio') => {
    transport.stop();
    try {
      if (preserve) await archiveCurrent();
      await persistWorkspace(
        next,
        firstSong && firstSong.project.id === next.id ? { ...firstSong, project: next } : firstSong,
      );
      setProject(next);
      setHistory([]);
      navigate(destination);
    } catch {
      notify('작업을 보관하지 못했어요. 파일로 내보낸 뒤 다시 시도해 주세요.');
    }
  };
  const save = async () => {
    if (!saveName.trim()) return;
    setSaving(true);
    const next = { ...project, name: saveName.trim(), updatedAt: Date.now() };
    try {
      await storage.saveProject(next);
      const nextCourse = firstSong ? completeFirstSong(firstSong, next) : null;
      const nextBacking = secondSong ? completeSecondSong(secondSong, next) : null;
      const nextArranged = thirdSong ? completeThirdSong(thirdSong, next) : null;
      await persistWorkspace(
        next,
        nextCourse && nextCourse.project.id === next.id
          ? { ...nextCourse, project: next }
          : nextCourse,
        nextBacking,
        nextArranged,
      );
      await refreshProjects();
      setProject(next);
      setFirstSong(nextCourse);
      setSecondSong(nextBacking);
      setThirdSong(nextArranged);
      setSaveOpen(false);
      notify('내 음악 노트에 작품을 저장했어요.');
    } catch {
      notify('작품을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.');
    } finally {
      setSaving(false);
    }
  };
  const importProject = async (file: File) => {
    try {
      if (file.size > 100_000) throw new Error('작품 파일은 100KB 이하여야 해요.');
      const parsed = parseProject(JSON.parse(await file.text()));
      const next = { ...parsed, id: crypto.randomUUID(), updatedAt: Date.now() };
      await archiveCurrent();
      await storage.saveProject(next);
      await persistWorkspace(
        next,
        firstSong && firstSong.project.id === next.id ? { ...firstSong, project: next } : firstSong,
      );
      await refreshProjects();
      setProject(next);
      setHistory([]);
      navigate(
        next.arrangement ? 'arrangement' : next.harmony.chords.some(Boolean) ? 'harmony' : 'studio',
      );
      notify('작품을 가져왔어요. 이어서 만들어보세요.');
    } catch (e) {
      notify(
        e instanceof SyntaxError
          ? 'JSON 작품 파일을 읽을 수 없어요.'
          : e instanceof Error
            ? e.message
            : '작품을 가져오지 못했어요.',
      );
    }
  };
  const openLessonExample = async (next: Project) => {
    transport.stop();
    try {
      // A restored draft may have no undo history and must still be archived.
      await storage.saveProject(project);
      await refreshProjects();
      await replaceProject(
        next,
        false,
        next.arrangement ? 'arrangement' : next.harmony.chords.some(Boolean) ? 'harmony' : 'studio',
      );
    } catch {
      notify('현재 작품을 보관하지 못해 수업 재료를 열지 못했어요. 다시 시도해 주세요.');
    }
  };
  const importTappedRhythm = async (next: Project): Promise<boolean> => {
    transport.stop();
    try {
      await storage.saveProject(project);
      await persistWorkspace(next);
      await refreshProjects();
      setProject(next);
      setHistory([]);
      navigate('studio');
      notify('두드린 리듬을 새 작품으로 열었어요. 이전 작품은 음악 노트에 보관했어요.');
      return true;
    } catch {
      notify('현재 작품을 보관하지 못했어요. 리듬 훈련 결과에서 다시 시도해 주세요.');
      return false;
    }
  };
  const startCourse = async () => {
    if (courseBusy) return;
    setCourseBusy(true);
    transport.stop();
    try {
      const nextCourse =
        firstSong && firstSong.step < 5 ? { ...firstSong, paused: false } : createFirstSong();
      if (nextCourse.project.id !== project.id) {
        await storage.saveProject(project);
        await refreshProjects();
      }
      await persistWorkspace(nextCourse.project, nextCourse);
      setProject(nextCourse.project);
      setFirstSong(nextCourse);
      setHistory([]);
      navigate('studio');
    } catch {
      notify(
        '현재 작업을 보관하지 못해 코스를 열지 못했어요. 파일로 백업한 뒤 다시 시도해 주세요.',
      );
    } finally {
      setCourseBusy(false);
    }
  };
  const startSecondCourse = async () => {
    if (backingBusy) return;
    setBackingBusy(true);
    transport.stop();
    try {
      const nextCourse =
        secondSong && secondSong.step < 5
          ? { ...secondSong, paused: false }
          : createSecondSong(project);
      if (nextCourse.project.id !== project.id) {
        await storage.saveProject(project);
        await refreshProjects();
      }
      await persistWorkspace(nextCourse.project, firstSong, nextCourse);
      setProject(nextCourse.project);
      setSecondSong(nextCourse);
      setHistory([]);
      navigate('harmony');
    } catch {
      notify(
        '현재 작업을 보관하지 못해 반주 코스를 열지 못했어요. 파일로 백업한 뒤 다시 시도해 주세요.',
      );
    } finally {
      setBackingBusy(false);
    }
  };
  const startArrangement = async (guided: boolean) => {
    if (arrangementBusy) return;
    setArrangementBusy(true);
    transport.stop();
    try {
      const nextCourse = guided
        ? thirdSong && thirdSong.step < 4
          ? { ...thirdSong, paused: false }
          : createThirdSong(project)
        : thirdSong;
      const next = guided ? nextCourse!.project : createArrangement(project);
      if (next.id !== project.id) {
        await storage.saveProject(project);
        await refreshProjects();
      }
      await persistWorkspace(next, firstSong, secondSong, nextCourse);
      setProject(next);
      setThirdSong(nextCourse);
      setHistory([]);
      navigate('arrangement');
    } catch {
      notify(
        '현재 작품을 보관하지 못해 편곡을 시작하지 못했어요. 작업 파일을 백업한 뒤 다시 시도해 주세요.',
      );
    } finally {
      setArrangementBusy(false);
    }
  };
  const undo = () => {
    const previous = history.at(-1);
    if (previous) {
      setProject({ ...previous, updatedAt: Date.now() });
      setHistory((h) => h.slice(0, -1));
    }
  };
  const openSave = () => {
    transport.stop();
    setSaveName(project.name);
    setSaveOpen(true);
  };
  const exportWav = async (arranged = false) => {
    setExporting(true);
    try {
      download(await renderWav(project, arranged), `${project.name}.wav`);
      notify(`${arranged ? projectBars(project) : 4}마디 음악을 WAV 파일로 내보냈어요.`);
    } catch {
      notify('오디오 파일을 만들지 못했어요. 다시 시도해 주세요.');
    } finally {
      setExporting(false);
    }
  };
  const activeNavigation = navigation.find((n) => n.id === route.page)!;
  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
          document.getElementById('main')?.scrollIntoView();
        }}
      >
        본문으로 건너뛰기
      </a>
      <aside className="sidebar">
        <a className="brand" href="#studio" aria-label="muscool 음악 실험실">
          <span className="brand-icon">
            <AudioLines size={22} strokeWidth={2.6} />
          </span>
          muscool<span className="brand-period">.</span>
        </a>
        <div className="sidebar-tagline">누구나, 음악을 만드는 감각.</div>
        <div className="nav-label">MY MUSIC JOURNEY</div>
        <nav aria-label="주 메뉴">
          {navigation.map(({ id, name, icon: Icon }) => (
            <a
              key={id}
              href={`#${id}`}
              className={`nav-item ${route.page === id ? 'active' : ''}`}
              aria-current={route.page === id ? 'page' : undefined}
            >
              <Icon size={19} strokeWidth={1.7} />
              <span>{name}</span>
              {route.page === id && <span className="nav-active-dot" />}
              {id === 'library' && projects.length > 0 && (
                <span className="nav-count">{projects.length}</span>
              )}
            </a>
          ))}
        </nav>
        <div className="sidebar-journey">
          <div>
            <span className="journey-icon">
              <Leaf size={19} />
            </span>
            <span>조금씩 자라는 음악 감각</span>
          </div>
          <p>
            <b>{completedLessonCount(progress.lessons)}</b> / {lessons.length}개의 작은 발견
          </p>
          <div className="progress-track">
            <span
              style={{
                width: `${(completedLessonCount(progress.lessons) / lessons.length) * 100}%`,
              }}
            />
          </div>
          <a href="#lessons">
            나의 배움 이어가기 <ArrowRight size={13} />
          </a>
        </div>
        <div className="sidebar-bottom">
          <div className="headphone-note">
            <Headphones size={18} />
            <p>
              이어폰을 끼면
              <br />더 잘 들릴 거예요.
            </p>
          </div>
          <button onClick={() => setHelpOpen(true)}>
            <CircleHelp size={16} /> muscool 사용 안내 <ChevronRight size={14} />
          </button>
          <span className="sidebar-copyright">A LITTLE MUSIC, EVERY DAY.</span>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            나의 음악 여정 <ChevronRight size={13} />
            <strong>{activeNavigation.name}</strong>
          </div>
          <div className="topbar-right">
            <span className="local-badge">
              <span /> 나의 작은 음악 공간
            </span>
            <span className="avatar">m.</span>
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          <div className="page-heading">
            <div>
              <span className="page-overline">{activeNavigation.english}</span>
              <h1>
                {activeNavigation.name}
                <span className="title-dot">.</span>
              </h1>
            </div>
            {route.page === 'studio' || route.page === 'harmony' || route.page === 'arrangement' ? (
              <div className="heading-actions">
                <span className={`save-status ${saveStatus}`} role="status">
                  {saveStatus === 'saving' ? (
                    <LoaderCircle size={13} className="spin" />
                  ) : saveStatus === 'saved' ? (
                    <Check size={13} />
                  ) : (
                    <CircleHelp size={13} />
                  )}
                  {saveStatus === 'saving'
                    ? '저장 중'
                    : saveStatus === 'saved'
                      ? '자동 저장됨'
                      : '저장 확인 필요'}
                </span>
                <button className="primary-button" disabled={!ready} onClick={openSave}>
                  <Save size={15} /> 작품 저장
                </button>
              </div>
            ) : (
              <span className="page-heading-note">
                <Sparkles size={15} /> 작은 발견이 음악이 되는 곳
              </span>
            )}
          </div>
          {ready &&
            project.arrangement &&
            (route.page === 'studio' || route.page === 'harmony') && (
              <div className="arr-editing-banner">
                <div>
                  <strong>
                    편곡 {project.arrangement.active}구간의 4마디 재료를 편집하고 있어요.
                  </strong>
                  <p>
                    이 화면의 재생과 WAV 출력은 선택 구간이에요. 전체 8마디는 편곡 실험실에서
                    들어보세요.
                  </p>
                </div>
                <a href="#arrangement">
                  전체 편곡으로 <ArrowRight size={14} />
                </a>
              </div>
            )}
          {!ready ? (
            <div className="loading-screen">
              <LoaderCircle className="spin" size={28} />
              <p>나의 음악 공간을 준비하고 있어요.</p>
            </div>
          ) : route.page === 'studio' ? (
            <Studio
              project={project}
              onChange={change}
              transport={transport}
              onLesson={(id) => navigate('lessons', id)}
              onExport={() => void exportWav()}
              exporting={exporting}
              onUndo={() => {
                const previous = history.at(-1);
                if (previous) {
                  setProject({ ...previous, updatedAt: Date.now() });
                  setHistory((h) => h.slice(0, -1));
                }
              }}
              canUndo={history.length > 0}
              notify={notify}
              courseSession={firstSong}
              courseBusy={courseBusy}
              onStartCourse={() => void startCourse()}
              course={
                firstSong && firstSong.project.id === project.id && !firstSong.paused
                  ? {
                      session: firstSong,
                      onSessionChange: setFirstSong,
                      onChange: change,
                      onSave: openSave,
                      onLibrary: () => navigate('library'),
                      transport,
                    }
                  : null
              }
            />
          ) : route.page === 'harmony' ? (
            <HarmonyPage
              project={project}
              onChange={change}
              transport={transport}
              session={secondSong}
              onSession={setSecondSong}
              onStart={() => void startSecondCourse()}
              busy={backingBusy}
              onSave={openSave}
              onLibrary={() => navigate('library')}
              onExport={() => void exportWav()}
              exporting={exporting}
              onUndo={undo}
              canUndo={history.length > 0}
            />
          ) : route.page === 'arrangement' ? (
            <ArrangementPage
              project={project}
              onChange={change}
              transport={transport}
              session={thirdSong}
              onSession={setThirdSong}
              onCreate={() => void startArrangement(false)}
              onStart={() => void startArrangement(true)}
              busy={arrangementBusy}
              onSave={openSave}
              onLibrary={() => navigate('library')}
              onExport={() => void exportWav(true)}
              exporting={exporting}
              onUndo={undo}
              canUndo={history.length > 0}
            />
          ) : route.page === 'lessons' ? (
            <>
              {!route.lesson && (
                <CourseEntry
                  session={firstSong}
                  busy={courseBusy}
                  onStart={() => void startCourse()}
                />
              )}
              <Lessons
                activeId={route.lesson}
                onSelect={(id) => navigate('lessons', id ?? undefined)}
                completed={progress.lessons}
                onComplete={(id) =>
                  setProgress((p) => ({ ...p, lessons: [...new Set([...p.lessons, id])] }))
                }
                onApply={(p) => void openLessonExample(p)}
                transport={transport}
              />
            </>
          ) : route.page === 'daily' ? (
            <Daily
              transport={transport}
              dates={progress.dailyDates}
              onComplete={() =>
                setProgress((p) => ({
                  ...p,
                  dailyDates: [...new Set([...p.dailyDates, dateKey()])],
                }))
              }
              onStudio={() => navigate('studio')}
              onImport={importTappedRhythm}
            />
          ) : (
            <Library
              projects={projects}
              onOpen={(p) => {
                if (p.id === project.id)
                  navigate(
                    p.arrangement
                      ? 'arrangement'
                      : p.harmony.chords.some(Boolean)
                        ? 'harmony'
                        : 'studio',
                  );
                else
                  void replaceProject(
                    p,
                    true,
                    p.arrangement
                      ? 'arrangement'
                      : p.harmony.chords.some(Boolean)
                        ? 'harmony'
                        : 'studio',
                  );
              }}
              onDelete={async (id) => {
                try {
                  await storage.deleteProject(id);
                  if (id === project.id) {
                    setProject({ ...project, id: crypto.randomUUID() });
                    setHistory([]);
                  }
                  await refreshProjects();
                  notify('작품을 삭제했어요.');
                } catch {
                  notify('삭제하지 못했어요. 다시 시도해 주세요.');
                }
              }}
              onImport={importProject}
              onNew={() => void replaceProject(createProject())}
            />
          )}
          <footer className="page-footer">
            <span className="footer-brand">muscool.</span>
            <span>음악은, 해보는 것부터.</span>
            <span>
              MADE FOR YOUR FIRST NOTE <Leaf size={12} />
            </span>
          </footer>
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          <span>{toast}</span>
          <button aria-label="알림 닫기" onClick={() => setToast('')}>
            <X size={16} />
          </button>
        </div>
      )}
      {saveOpen && (
        <Modal title="이 음악에 이름을 지어주세요." onClose={() => setSaveOpen(false)}>
          <p>지금의 작은 아이디어를 내 음악 노트에 담아둘게요.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <label className="form-label" htmlFor="project-name">
              작품 이름
            </label>
            <input
              className="name-input"
              id="project-name"
              maxLength={60}
              required
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
            />
            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setSaveOpen(false)}>
                취소
              </button>
              <button
                className="primary-button"
                disabled={saving || !saveName.trim()}
                type="submit"
              >
                {saving ? '저장 중…' : '내 음악 노트에 저장'}
                <Save size={15} />
              </button>
            </div>
          </form>
        </Modal>
      )}
      {helpOpen && (
        <Modal title="나의 첫 음악 실험실, muscool." onClose={() => setHelpOpen(false)}>
          <p>악보를 몰라도 괜찮아요. 소리를 듣고, 바꾸고, 나만의 음악을 만들어보세요.</p>
          <ol className="help-list">
            <li>
              <strong>한 칸씩 눌러보세요.</strong> 리듬 칸을 누르면 소리가 켜지거나 꺼져요.
              멜로디에서는 칸의 높이가 음의 높낮이예요.
            </li>
            <li>
              <strong>네 마디를 이어보세요.</strong> 마디별로 다르게 만들거나 ‘전체에 복사’를 눌러
              반복할 수 있어요.
            </li>
            <li>
              <strong>내 음악을 보관하세요.</strong> 현재 작업은 자동 저장돼요. ‘작품 저장’을 누르면
              음악 노트에 담겨요.
            </li>
          </ol>
          <div className="lesson-principle">
            <CircleHelp size={20} />
            <p>
              작품과 학습 기록은 현재 브라우저에만 저장돼요. 브라우저 데이터를 지우면 사라지므로
              작품을 JSON으로 내보내 보관해 주세요. 소리는 재생 버튼을 누른 뒤 시작돼요.
            </p>
          </div>
          <button className="primary-button" onClick={() => setHelpOpen(false)}>
            좋아요, 시작해볼게요 <ArrowRight size={16} />
          </button>
        </Modal>
      )}
    </div>
  );
}
