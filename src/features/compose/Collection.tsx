import { useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Headphones,
  Play,
  Plus,
  Square,
  Trash2,
  Upload,
  Download,
  Music2,
} from 'lucide-react';
import type { Work } from '../../storage/database';
import { moods, newSong, parseSong, songBars, songDuration, songLength } from '../../music/song';
import type { Song } from '../../music/song';
import type { Transport } from '../../audio/useTransport';
import { Modal } from '../../shared/Modal';
import { download } from '../../shared/files';
import Cover from './Cover';

type Props = { transport: Transport; create: (s: Song, free?: boolean) => void };
export function backup(song: Song) {
  download(
    new Blob([JSON.stringify(song)], { type: 'application/json' }),
    song.name + '.muscool.json',
  );
}
export function Start({ transport, create, active }: Props & { active?: Work }) {
  const [choice, choose] = useState(0);
  return (
    <div className="mc-start">
      {active && (
        <a className="mc-resume" href={'#edit/' + active.song.id}>
          <Cover mood={active.song.mood} />
          <b>{active.song.name}</b>
          <span>
            이어서 만들기 <ArrowRight size={16} />
          </span>
        </a>
      )}
      <div className="mc-intro">
        <span>
          <Headphones size={16} /> 첫 곡 만들기
        </span>
        <h1>오늘은 어떤 음악을 만들어 볼까요?</h1>
        <p>마음에 드는 그림을 눌러 들어보세요. 고른 반주 위에 내 멜로디를 만들 거예요.</p>
      </div>
      <div className="mc-moods">
        {moods.map((m, i) => {
          const selected = i === choice,
            playing = selected && transport.playing;
          return (
            <button
              key={m.title}
              aria-pressed={selected}
              aria-label={m.title + (playing ? ' 정지' : ' 들어보기')}
              onClick={() => {
                choose(i);
                if (playing) transport.stop();
                else void transport.start(newSong(i), { start: 0, end: 32, loop: false });
              }}
            >
              <div className="mc-poster">
                <Cover mood={i} />
                {selected && (
                  <span>
                    <Check size={16} strokeWidth={3} />
                  </span>
                )}
                <i>
                  {playing ? (
                    <Square size={16} fill="currentColor" />
                  ) : (
                    <Play size={18} fill="currentColor" />
                  )}
                </i>
              </div>
              <div className="mc-mood-label">
                <b>{m.title}</b>
                <span>{m.caption}</span>
              </div>
            </button>
          );
        })}
      </div>
      <div className="mc-begin">
        <button className="mc-primary" onClick={() => create(newSong(choice))}>
          이 분위기로 만들기 <ArrowRight size={19} />
        </button>
        <button className="mc-link" onClick={() => create(newSong(-1, 1), true)}>
          <Plus size={16} />빈 곡으로 자유 작곡
        </button>
      </div>
    </div>
  );
}
export function Collection({
  works,
  transport,
  create,
  remove,
  notify,
}: Props & { works: Work[]; remove: (s: Song) => Promise<void>; notify: (s: string) => void }) {
  const file = useRef<HTMLInputElement>(null),
    [deleting, setDeleting] = useState<Song | null>(null),
    [playing, setPlaying] = useState('');
  return (
    <>
      <div className="mc-line learn-head">
        <h1>내 음악</h1>
        <div className="mc-line">
          <input
            type="file"
            hidden
            ref={file}
            accept=".json,application/json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                if (f.size > 200000) throw Error('200KB 이하의 작업 파일을 선택해 주세요.');
                const song = parseSong(JSON.parse(await f.text()));
                create({ ...song, id: crypto.randomUUID(), updatedAt: Date.now() }, true);
              } catch (err) {
                notify(
                  err instanceof Error && !(err instanceof SyntaxError)
                    ? err.message
                    : '작업 파일을 읽을 수 없어요.',
                );
              }
            }}
          />
          <button className="mc-btn" onClick={() => file.current?.click()}>
            <Upload size={16} />
            가져오기
          </button>
          <a className="mc-primary" href="#make">
            <Plus size={16} />새 곡
          </a>
        </div>
      </div>
      {!works.length && (
        <div className="mc-empty">
          <Music2 size={38} />
          <h2>여기에 내 첫 곡을 담아보세요.</h2>
          <a className="mc-primary" href="#make">
            첫 곡 만들기 <ArrowRight size={18} />
          </a>
        </div>
      )}
      {[false, true].map((done) => {
        const group = works.filter((w) => w.song.finished === done);
        return (
          group.length > 0 && (
            <section key={String(done)} className="mc-collection">
              <h2>
                {done ? '완성한 곡' : '만드는 중'} · {group.length}
              </h2>
              {group.map(({ song: s, versions }) => {
                const on = playing === s.id && transport.playing;
                return (
                  <article key={s.id}>
                    <button
                      aria-label={s.name + (on ? ' 정지' : ' 듣기')}
                      className="mc-mini"
                      onClick={() => {
                        if (on) transport.stop();
                        else {
                          setPlaying(s.id);
                          void transport.start(s, { start: 0, end: songLength(s), loop: false });
                        }
                      }}
                    >
                      <Cover mood={s.mood} />
                      {on ? <Square fill="currentColor" /> : <Play fill="currentColor" />}
                    </button>
                    <a href={'#edit/' + s.id}>
                      <b>{s.name}</b>
                      <small>
                        {songBars(s)}마디 · {songDuration(s)} ·{' '}
                        {new Date(s.updatedAt).toLocaleDateString('ko-KR')}{' '}
                        {versions.length > 0 && ' · 보관한 버전 ' + versions.length + '개'}
                      </small>
                    </a>
                    <div>
                      <button
                        className="mc-icon"
                        aria-label={s.name + ' 작업 파일 받기'}
                        onClick={() => backup(s)}
                      >
                        <Download size={17} />
                      </button>
                      <button
                        className="mc-icon"
                        aria-label={s.name + ' 삭제'}
                        onClick={() => {
                          transport.stop();
                          setDeleting(s);
                        }}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          )
        );
      })}
      <p className="mc-note">
        이 브라우저에만 저장돼요. 다른 기기에서 이어 만들려면 작업 파일을 내려받으세요.
      </p>
      {deleting && (
        <Modal title="작품을 삭제할까요?" onClose={() => setDeleting(null)}>
          <p>‘{deleting.name}’과 보관한 버전이 함께 삭제돼요. 되돌릴 수 없어요.</p>
          <div className="modal-actions">
            <button className="secondary-button" onClick={() => setDeleting(null)}>
              취소
            </button>
            <button
              className="danger-button"
              onClick={() => {
                void remove(deleting);
                setDeleting(null);
              }}
            >
              삭제
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
