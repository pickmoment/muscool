import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  BookOpen,
  CircleHelp,
  LibraryBig,
  Music2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { storage } from '../storage/database';
import type { Progress, Work } from '../storage/database';
import { newSong, fromLesson } from '../music/song';
import type { Song } from '../music/song';
import { useTransport } from '../audio/useTransport';
import { defaultPlaybackLevels, type PlaybackLevels } from '../audio/playbackLevels';
import Journeys from '../features/lessons/Journeys';
import Daily from '../features/lessons/Daily';
import { Modal } from '../shared/Modal';
import { dateKey } from '../shared/files';
import { Start, Collection } from '../features/compose/Collection';
import Composer from '../features/compose/Composer';
import PlaybackSettings from './PlaybackSettings';
import '../features/compose/compose.css';

const nav = [
  ['make', '만들기', Music2],
  ['lessons', '배우기', BookOpen],
  ['library', '내 음악', LibraryBig],
] as const;
export default function App() {
  const [route, setRoute] = useState(location.hash.slice(1));
  const [path, id] = route.split('/');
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
  const [fallback] = useState(() => newSong(0));
  const work = works.find((w) => w.song.id === id);
  const transport = useTransport(work?.song ?? fallback, notify, levels);
  const [saving, setSaving] = useState(0),
    [failed, setFailed] = useState(false);
  const current =
    path === 'daily' || path === 'lessons' ? 'lessons' : path === 'library' ? 'library' : 'make';
  useEffect(() => {
    let live = true;
    void Promise.all([storage.works(), storage.loadProgress(), storage.loadPlaybackLevels()])
      .then(([songs, record, storedLevels]) => {
        if (live) {
          setWorks(songs);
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
  const create = (song: Song, free = false) => {
    transport.stop();
    save({ song, part: 0, stage: 0, versions: [], free });
    location.hash = 'edit/' + song.id;
  };
  const [lastOpened, setLastOpened] = useState<string>();
  useEffect(() => {
    if ((path === 'edit' || path === 'lessons') && id) setLastOpened(id);
  }, [path, id]);
  const active = works.find((w) => w.song.id === lastOpened) ?? works[0];
  return (
    <div className="mc">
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
      <header className="mc-top">
        <div>
          <a href="#make" className="mc-logo" aria-label="muscool 홈">
            <AudioLines />
            muscool<span>.</span>
          </a>
          <nav aria-label="주 메뉴">
            {nav.map(([to, label, Icon]) => (
              <a
                key={to}
                href={
                  '#' +
                  (to === 'make' && current !== 'make' && active ? 'edit/' + active.song.id : to)
                }
                aria-current={current === to ? 'page' : undefined}
              >
                <Icon size={17} />
                {label}
              </a>
            ))}
          </nav>
          <div className="mc-top-actions">
            <button
              className="mc-settings"
              aria-label="소리 설정"
              disabled={!ready}
              onClick={() => {
                transport.stop();
                setSettingsOpen(true);
              }}
            >
              <SlidersHorizontal size={19} />
              <span>소리 설정</span>
            </button>
            <button className="mc-help" onClick={() => setHelp(true)} aria-label="사용 안내">
              <CircleHelp size={19} />
              <span>사용 안내</span>
            </button>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {!ready ? (
          <p role="status">음악을 준비하고 있어요…</p>
        ) : work && (path === 'edit' || (path === 'lessons' && work.study)) ? (
          <Composer
            key={route}
            studying={path === 'lessons'}
            work={work}
            save={save}
            status={failed ? '저장 실패' : saving ? '저장 중' : '자동 저장됨'}
            transport={transport}
            notify={notify}
          />
        ) : current === 'lessons' ? (
          <>
            {path === 'daily' ? (
              <Daily
                key={id}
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
            ) : (
              <Journeys works={works} transport={transport} save={save} />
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
          <Start transport={transport} create={create} active={active} />
        )}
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
        <PlaybackSettings
          levels={levels}
          onChange={changeLevels}
          transport={transport}
          sample={fallback}
          onClose={() => {
            transport.stop();
            setSettingsOpen(false);
          }}
        />
      )}
      {help && (
        <Modal title="처음 만드는 나의 음악" onClose={() => setHelp(false)}>
          <ol className="help-list">
            <li>
              배우기에서 만들고 싶은 곡을 고르세요. 예시를 비교하고 내 곡에 직접 써 볼 수 있어요.
              작품과 현재 단계는 자동으로 저장돼요.
            </li>
            <li>분위기를 눌러 듣고 하나를 고르세요. 자유 작곡에서는 빈 곡으로 시작할 수 있어요.</li>
            <li>
              왼쪽에서 오른쪽으로 한 칸씩 연주해요. 위쪽일수록 높은 음이에요. 켜진 칸을 다시 누르면
              잠시 쉬어요.
            </li>
            <li>
              한 마디를 네 번 반복한 뒤 끝음을 바꿔보세요. 리듬과 반주를 골라 같은 멜로디에 다른
              표정을 줄 수 있어요.
            </li>
            <li>
              곡 구성에서 네 마디씩 붙이고 마무리에서 이름을 지어 주세요. 이전 버전과 비교하려면
              버전을 보관하세요.
            </li>
          </ol>
          <p>
            작품은 이 브라우저에만 저장돼요. 다른 곳에서 이어 만들려면 마무리에서 작업 파일을
            내려받으세요.
          </p>
          <button className="primary-button" onClick={() => setHelp(false)}>
            확인
          </button>
        </Modal>
      )}
    </div>
  );
}
