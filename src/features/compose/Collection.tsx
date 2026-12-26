import { useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowRight,
  Download,
  Ellipsis,
  Music2,
  Play,
  Plus,
  Search,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Work } from '../../storage/database';
import { isCourseWork } from '../../music/lessonTransfer';
import { parseSong, songBars, songDuration, songLength, type Song } from '../../music/song';
import type { Transport } from '../../audio/useTransport';
import { Modal } from '../../shared/Modal';
import { backup } from '../../shared/files';
import { workHref } from '../studio/workEntry';
import Cover from './Cover';
import './collection.css';

const filters = [
  ['all', '전체'],
  ['draft', '만드는 중'],
  ['finished', '완성'],
] as const;
type Filter = (typeof filters)[number][0];

type Props = {
  works: Work[];
  transport: Transport;
  create: (song: Song, free?: boolean) => void;
  remove: (song: Song) => Promise<void>;
  notify: (message: string) => void;
};

export function Collection({ works, transport, create, remove, notify }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const newSongLink = useRef<HTMLAnchorElement>(null);
  const [deleting, setDeleting] = useState<Song | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [openMenu, setOpenMenu] = useState<string>();

  const term = query.trim().normalize().toLocaleLowerCase('ko-KR');
  const filtered = works
    .filter(
      ({ song }) =>
        (filter === 'all' || song.finished === (filter === 'finished')) &&
        song.name.normalize().toLocaleLowerCase('ko-KR').includes(term),
    )
    .sort((a, b) => b.song.updatedAt - a.song.updatedAt);

  const importWork = async (event: ChangeEvent<HTMLInputElement>) => {
    const source = event.target.files?.[0];
    event.target.value = '';
    if (!source) return;
    try {
      if (source.size > 2000000) throw Error('2MB 이하의 작업 파일을 선택해 주세요.');
      const song = parseSong(JSON.parse(await source.text()));
      create({ ...song, id: crypto.randomUUID(), updatedAt: Date.now() }, true);
    } catch (error) {
      notify(
        error instanceof Error && !(error instanceof SyntaxError)
          ? error.message
          : '작업 파일을 읽을 수 없어요.',
      );
    }
  };

  const closeMenu = (target: HTMLElement) => {
    target.closest('.library-more')?.querySelector('button')?.focus();
    setOpenMenu(undefined);
  };

  return (
    <div className="music-library">
      <header className="library-header">
        <h1>내 음악</h1>
        <div className="library-actions">
          <input
            type="file"
            hidden
            ref={file}
            accept=".json,application/json"
            onChange={importWork}
          />
          <button className="mc-btn" onClick={() => file.current?.click()}>
            <Upload size={16} aria-hidden="true" />
            가져오기
          </button>
          <a className="mc-primary" href="#make" ref={newSongLink}>
            <Plus size={16} aria-hidden="true" /> 새 곡
          </a>
        </div>
      </header>
      {works.length > 0 ? (
        <>
          <div className="library-controls">
            <label className="library-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                ref={search}
                aria-label="곡 제목 검색"
                placeholder="곡 제목 검색"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <div className="library-filters" role="group" aria-label="곡 상태">
              {filters.map(([value, label]) => (
                <button
                  key={value}
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <small className="library-count" role="status">
              {filtered.length}곡 · 최근 수정순
            </small>
          </div>
          {filtered.length ? (
            <section className="library-list" aria-label="최근 수정한 곡">
              <div className="library-columns" aria-hidden="true">
                <span />
                <span>제목</span>
                <span>마디 수</span>
                <span>재생 시간</span>
                <span>수정일</span>
                <span>버전 수</span>
                <span />
              </div>
              <ul role="list">
                {filtered.map((work) => {
                  const { song, versions } = work;
                  const id = `library-${song.id}`;
                  const playing = transport.playingId === id;
                  const practice = !!work.study || isCourseWork(work);
                  const expanded = openMenu === id;
                  const editLabel = practice ? '연습 열기' : song.finished ? '열기' : '이어하기';
                  const updated = new Date(song.updatedAt);
                  return (
                    <li className="library-row" key={song.id}>
                      <button
                        aria-label={`${song.name} ${playing ? '정지' : '듣기'}`}
                        aria-pressed={playing}
                        className="library-play"
                        onClick={() => {
                          if (playing) transport.stop();
                          else
                            void transport.start(
                              song,
                              { start: 0, end: songLength(song), loop: false },
                              undefined,
                              id,
                            );
                        }}
                      >
                        <Cover mood={song.mood} />
                        {playing ? (
                          <Square size={14} fill="currentColor" aria-hidden="true" />
                        ) : (
                          <Play size={15} fill="currentColor" aria-hidden="true" />
                        )}
                      </button>
                      <div className="library-title">
                        <h2>{song.name}</h2>
                        <small>
                          {practice ? '연습곡 · ' : ''}
                          {song.finished ? '완성' : '만드는 중'}
                        </small>
                      </div>
                      <dl className="library-details">
                        <div>
                          <dt>마디 수</dt>
                          <dd>{songBars(song)}마디</dd>
                        </div>
                        <div>
                          <dt>재생 시간</dt>
                          <dd>{songDuration(song)}</dd>
                        </div>
                        <div>
                          <dt>수정일</dt>
                          <dd>
                            <time dateTime={updated.toISOString()}>
                              {updated.toLocaleDateString('ko-KR')}
                            </time>
                          </dd>
                        </div>
                        <div>
                          <dt>버전 수</dt>
                          <dd>{versions.length}개</dd>
                        </div>
                      </dl>
                      <div className="library-row-actions">
                        <a
                          className="mc-btn"
                          href={workHref(work)}
                          aria-label={`${song.name} ${editLabel}`}
                        >
                          {editLabel} <ArrowRight size={14} aria-hidden="true" />
                        </a>
                        <div
                          className="library-more"
                          onBlur={(event) => {
                            if (!event.currentTarget.contains(event.relatedTarget))
                              setOpenMenu(undefined);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape' && expanded) {
                              closeMenu(event.currentTarget);
                            }
                          }}
                        >
                          <button
                            className="mc-icon"
                            aria-label={`${song.name} 추가 작업`}
                            aria-expanded={expanded}
                            onClick={() => setOpenMenu(expanded ? undefined : id)}
                          >
                            <Ellipsis size={18} aria-hidden="true" />
                          </button>
                          {expanded && (
                            <div className="library-options">
                              <button
                                onClick={(event) => {
                                  closeMenu(event.currentTarget);
                                  backup(song);
                                }}
                              >
                                <Download size={16} aria-hidden="true" /> 작업 파일 받기
                              </button>
                              <button
                                onClick={(event) => {
                                  closeMenu(event.currentTarget);
                                  transport.stop();
                                  setDeleting(song);
                                }}
                              >
                                <Trash2 size={16} aria-hidden="true" /> 삭제
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : (
            <p className="library-no-results" role="status">
              조건에 맞는 곡이 없어요.
            </p>
          )}
        </>
      ) : (
        <div className="library-empty">
          <Music2 size={26} aria-hidden="true" />
          <h2>저장된 곡이 없어요.</h2>
          <a className="mc-primary" href="#make">
            첫 곡 만들기 <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
      )}
      <p className="library-storage">
        이 기기에 저장해요. 다른 기기에서 작업하려면 작업 파일을 받아 가져오세요.
      </p>
      {deleting && (
        <Modal title="곡을 삭제할까요?" onClose={() => setDeleting(null)}>
          <p>
            <strong>{deleting.name}</strong> 곡과 보관한 버전을 함께 삭제해요.
          </p>
          <div className="modal-actions">
            <button className="secondary-button" onClick={() => setDeleting(null)}>
              취소
            </button>
            <button
              className="danger-button"
              onClick={() => {
                setDeleting(null);
                void remove(deleting).then(() => {
                  if (!document.activeElement || document.activeElement === document.body)
                    (search.current ?? newSongLink.current)?.focus();
                });
              }}
            >
              삭제
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
