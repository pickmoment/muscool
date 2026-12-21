import { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CirclePlay,
  Download,
  Play,
  Square,
  Undo2,
  Redo2,
  Music2,
  Repeat2,
  Save,
  Pencil,
  Plus,
  BookOpen,
} from 'lucide-react';
import type { Work } from '../../storage/database';
import type { Transport } from '../../audio/useTransport';
import { songDuration, songLength, arrange, roles, voices } from '../../music/song';
import type { Song, Part, Role } from '../../music/song';
import { hasAudibleMaterial } from '../../music/arrangement';
import { renderMidi } from '../../audio/midi';
import { renderWav } from '../../audio/engine';
import { download } from '../../shared/files';
import { Modal } from '../../shared/Modal';
import { backup } from './Collection';
import Cover from './Cover';
import { Melody, Backing } from './Editors';
import Coach from './Coach';

type Props = {
  work: Work;
  save: (w: Work) => void;
  status: string;
  transport: Transport;
  notify: (s: string) => void;
};
export type Editor = {
  song: Song;
  part: Part;
  idx: number;
  offset: number;
  free: boolean;
  bar: number;
  selectBar: (bar: number) => void;
  transport: Transport;
  edit: (fn: (part: Part) => void, preview?: number) => void;
  play: (id: string, s?: Song, start?: number, end?: number, loop?: boolean) => void;
  playing: string;
  change: (s: Song, part?: number) => void;
  notify: Props['notify'];
};
const stages = ['멜로디', '리듬·반주', '곡 구성', '마무리'];
const nextLabels = ['리듬과 반주 고르기', '곡 구성하기', '마무리하기'];
const learn = ['motif', 'chord-progression', 'sections', 'balance'];
const emptyHistory: { song: Song; part: number }[] = [];
export default function Composer({ work, save, status, transport, notify }: Props) {
  const { song, stage, part: idx, free, versions } = work;
  const part = song.parts[idx],
    offset = idx * 64;
  const [past, setPast] = useState(emptyHistory),
    [future, setFuture] = useState(emptyHistory);
  const [bar, setBar] = useState(0),
    [playId, setPlayId] = useState(''),
    [loop, setLoop] = useState(false);
  const [dialog, show] = useState<'name' | 'finish' | 'history' | null>(null),
    [name, setName] = useState('');
  const playing = transport.playing ? playId : '';
  const play: Editor['play'] = (
    id,
    s = song,
    start = offset,
    end = offset + 64,
    repeat = false,
  ) => {
    if (playing === id && id !== 'sample' && id !== 'progression') {
      transport.stop();
      return;
    }
    setPlayId(id);
    void transport.start(s, { start, end, loop: repeat });
  };
  const update = (patch: Partial<Work>) => {
    transport.stop();
    const course = work.course;
    const final = course?.['complete-piece'];
    save({
      ...work,
      ...patch,
      ...(patch.song && final?.heard
        ? { course: { ...course, 'complete-piece': { ...final, heard: false } } }
        : {}),
      song: patch.song ?? { ...work.song, updatedAt: Date.now() },
    });
  };
  const change = (next: Song, part = idx) => {
    setPast([...past.slice(-39), { song, part: idx }]);
    setFuture([]);
    update({ song: { ...next, updatedAt: Date.now(), finished: false }, part });
  };
  const edit: Editor['edit'] = (fn, preview) => {
    const next = structuredClone(song);
    fn(next.parts[idx]);
    change(next);
    if (preview !== undefined)
      play('sample', next, offset + preview * 16, offset + (preview + 1) * 16);
  };
  const undo = (redo = false) => {
    const source = redo ? future : past,
      target = source.at(-1);
    if (!target) return;
    const snapshot = { song, part: idx };
    if (redo) {
      setPast([...past, snapshot]);
      setFuture(future.slice(0, -1));
    } else {
      setPast(past.slice(0, -1));
      setFuture([...future, snapshot]);
    }
    update({ ...target, song: { ...target.song, updatedAt: Date.now() } });
  };
  const selectBar = (n: number) => {
    transport.stop();
    setBar(n);
  };
  const move = (n: number) => {
    update({ stage: n });
    setBar(0);
    window.scrollTo(0, 0);
  };
  const open = (kind: NonNullable<typeof dialog>) => {
    transport.stop();
    setName(song.name);
    show(kind);
  };
  const editor: Editor = {
    song,
    part,
    idx,
    bar,
    selectBar,
    free,
    offset,
    transport,
    edit,
    change,
    play,
    playing,
    notify,
  };
  const finish = () => {
    if (!song.parts.some(hasAudibleMaterial)) {
      notify('들리는 소리를 하나 이상 넣어주세요.');
      return;
    }
    open('finish');
  };
  const confirm = () => {
    if (!name.trim()) return;
    const next = {
      ...song,
      name: name.trim(),
      updatedAt: Date.now(),
      finished: dialog === 'finish' || song.finished,
    };
    update({
      song: next,
      versions: dialog === 'finish' ? [next, ...versions].slice(0, 10) : versions,
    });
    show(null);
    if (dialog === 'finish') notify('완성한 곡과 이 버전을 내 음악에 담았어요.');
  };
  const full = () => play('all', song, 0, songLength(song), loop);
  const keyRef = useRef(full);
  keyRef.current = full;
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        dialog ||
        e.repeat ||
        (e.target as HTMLElement).closest('button,input,select,textarea,a,[role=dialog]')
      )
        return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (transport.playing) transport.stop();
        else keyRef.current();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [transport.playing, transport.stop, dialog]);
  return (
    <>
      <div className="mc-head">
        <div className="mc-line">
          <a href="#make" aria-label="시작 화면" className="mc-icon">
            <ArrowLeft size={19} />
          </a>
          <button className="mc-title" onClick={() => open('name')}>
            <h1>{song.name}</h1>
            <Pencil size={15} />
          </button>
          <small role="status" className={status === '저장 실패' ? 'mc-error' : ''}>
            {status}
          </small>
        </div>
        <div className="mc-line">
          <button
            className="mc-icon"
            aria-label="되돌리기"
            disabled={!past.length}
            onClick={() => undo()}
          >
            <Undo2 size={18} />
          </button>
          <button
            className="mc-icon"
            aria-label="다시 실행"
            disabled={!future.length}
            onClick={() => undo(true)}
          >
            <Redo2 size={18} />
          </button>
          <button className="mc-btn" onClick={() => open('history')}>
            <Save size={15} />
            버전 보관
          </button>
          <button className="mc-mode" onClick={() => update({ free: !free })}>
            {free ? '가이드 켜기' : '자유 편집'}
          </button>
        </div>
      </div>
      <div className="mc-stages" role="group" aria-label="작곡 단계">
        {stages.map((s, i) => (
          <button key={s} aria-pressed={stage === i} onClick={() => move(i)}>
            {!free && <span aria-hidden="true">{i + 1}</span>}
            {s}
          </button>
        ))}
      </div>
      <div className="mc-layout">
        <div className="mc-panel">
          {song.parts.length > 1 && stage !== 2 && (
            <div className="mc-chips part-switch" aria-label="편집 구간">
              {song.parts.map((p, i) => (
                <button
                  key={i}
                  aria-pressed={idx === i}
                  onClick={() => {
                    update({ part: i });
                    setBar(0);
                  }}
                >
                  {i + 1} · {p.role}
                </button>
              ))}
            </div>
          )}
          {stage === 0 ? (
            <Melody key={idx} {...editor} />
          ) : stage === 1 ? (
            <Backing key={idx} {...editor} />
          ) : stage === 2 ? (
            <Structure {...editor} select={(i) => update({ part: i })} go={move} />
          ) : (
            <Finish {...editor} history={() => open('history')} />
          )}
          <div className="mc-bottom">
            <div className="mc-line">
              <button
                className="mc-listen"
                onClick={() => (transport.playing ? transport.stop() : full())}
              >
                {playing ? (
                  <Square size={16} fill="currentColor" />
                ) : (
                  <Play size={16} fill="currentColor" />
                )}
                {playing ? '멈추기' : '내 곡 듣기'}
              </button>
              <button
                className="mc-icon"
                aria-label="전체 곡 반복"
                aria-pressed={loop}
                onClick={() => {
                  transport.stop();
                  setLoop(!loop);
                }}
              >
                <Repeat2 size={19} />
              </button>
            </div>
            <small>
              {song.parts.length * 4}마디 · {songDuration(song)}
            </small>
            {stage < 3 ? (
              <button className="mc-primary" onClick={() => move(stage + 1)}>
                {nextLabels[stage]}
                <ArrowRight size={17} />
              </button>
            ) : song.finished ? (
              <a href="#library" className="mc-primary">
                내 음악 보기 <ArrowRight size={17} />
              </a>
            ) : (
              <button className="mc-primary" onClick={finish}>
                <Check size={17} />곡 완성하기
              </button>
            )}
          </div>
        </div>
        <aside className="mc-aside">
          <div className="mc-timeline">
            <div className="mc-line">
              <h3>내 곡의 흐름</h3>
              <button onClick={() => move(2)}>구성 편집</button>
            </div>
            {song.parts.map((p, i) => (
              <button
                key={i}
                className="mc-flow"
                aria-label={i + 1 + '구간 ' + p.role + ' 편집'}
                aria-pressed={i === idx}
                onClick={() => {
                  update({ part: i, stage: stage > 1 ? 0 : stage });
                  setBar(0);
                }}
              >
                <span>
                  {i + 1} · {p.role}
                </span>
                <div>
                  {[0, 1, 2, 3].map((j) => (
                    <div
                      className={Math.floor(transport.step / 16) === i * 4 + j ? 'sounding' : ''}
                      key={j}
                    >
                      {p.melody.slice(j * 16, j * 16 + 16).map(
                        (n, k) =>
                          n !== null && (
                            <i
                              key={k}
                              style={{
                                left: k * 6.25 + '%',
                                bottom: 4 + (n - 60) * 1.9,
                                width: Math.min(100 - k * 6.25, p.lengths[j * 16 + k] * 5.2) + '%',
                              }}
                            />
                          ),
                      )}
                    </div>
                  ))}
                </div>
              </button>
            ))}
          </div>
          <Coach key={idx + '-' + stage} {...editor} />
          {!free && (
            <a className="mc-lesson" href={'#lessons/' + learn[stage]}>
              <BookOpen size={16} />
              {
                [
                  '멜로디를 반복하는 이유',
                  '반주가 바뀌면 어떻게 들릴까?',
                  '반복과 변화로 곡 만들기',
                  '소리의 균형 잡기',
                ][stage]
              }
              <ArrowRight size={15} />
            </a>
          )}
        </aside>
      </div>
      {dialog === 'history' ? (
        <Modal
          title="버전 보관함"
          onClose={() => {
            transport.stop();
            show(null);
          }}
        >
          <p>이 곡의 최근 10개 버전을 보관해요. 버전을 불러온 뒤에도 되돌릴 수 있어요.</p>
          <div className="mc-line">
            <button className="mc-btn" onClick={full}>
              {playing === 'all' ? '정지' : '지금 곡 듣기'}
            </button>
            <button
              className="mc-primary"
              onClick={() => {
                update({
                  versions: [{ ...song, updatedAt: Date.now() }, ...versions].slice(0, 10),
                });
                notify('현재 버전을 보관했어요.');
              }}
            >
              현재 버전 보관
            </button>
          </div>
          {versions.map((v, i) => (
            <div key={i} className="mc-version">
              <span>
                {v.name} · {v.parts.length * 4}마디
                <small>{new Date(v.updatedAt).toLocaleString('ko-KR')}</small>
              </span>
              <button onClick={() => play('v' + i, v, 0, songLength(v))}>
                {playing === 'v' + i ? '정지' : '듣기'}
              </button>
              <button
                onClick={() => {
                  change(v, 0);
                  show(null);
                  setBar(0);
                }}
              >
                불러오기
              </button>
            </div>
          ))}
        </Modal>
      ) : (
        dialog && (
          <Modal
            title={dialog === 'finish' ? '완성한 곡에 이름을 붙여주세요' : '곡 이름 바꾸기'}
            onClose={() => show(null)}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                confirm();
              }}
            >
              <input
                className="name-input"
                aria-label="곡 이름"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <div className="modal-actions">
                <button className="secondary-button" type="button" onClick={() => show(null)}>
                  취소
                </button>
                <button className="primary-button" disabled={!name.trim()}>
                  {dialog === 'finish' ? '내 음악에 저장' : '이름 저장'}
                </button>
              </div>
            </form>
          </Modal>
        )
      )}
    </>
  );
}
function Structure({
  song,
  part,
  idx,
  change,
  free,
  select,
  go,
  play,
  playing,
  edit,
}: Editor & { select: (i: number) => void; go: (i: number) => void }) {
  const add = (role?: Role) => {
    const next = structuredClone(song),
      at = role === '도입' ? 0 : role === '마무리' ? song.parts.length : idx + 1;
    next.parts.splice(at, 0, role ? arrange(part, role) : structuredClone(part));
    change(next, at);
  };
  const shift = (delta: number) => {
    const next = structuredClone(song);
    next.parts.splice(idx, 1);
    next.parts.splice(idx + delta, 0, part);
    change(next, idx + delta);
  };
  return (
    <>
      <h2>곡에 흐름을 만들어 볼까요?</h2>
      {!free && (
        <p>
          구간을 고른 뒤 새로운 네 마디를 붙여보세요. 도입은 맨 앞에, 마무리는 맨 끝에 들어가요.
        </p>
      )}
      <div className="mc-parts">
        {song.parts.map((p, i) => (
          <button key={i} aria-pressed={i === idx} onClick={() => select(i)}>
            <small>
              {i * 4 + 1}–{i * 4 + 4}마디
            </small>
            <b>{p.role}</b>
          </button>
        ))}
      </div>
      <div className="mc-line">
        <label>
          구간 이름{' '}
          <select
            value={part.role}
            onChange={(e) => edit((p) => (p.role = e.target.value as Role))}
          >
            {roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <button className="mc-btn" onClick={() => play('section')}>
          {playing === 'section' ? '정지' : '구간 듣기'}
        </button>
        <button className="mc-btn" onClick={() => go(0)}>
          음 바꾸기
        </button>
      </div>
      <div className="mc-chips">
        <button disabled={!idx} onClick={() => shift(-1)}>
          ← 앞으로
        </button>
        <button disabled={idx === song.parts.length - 1} onClick={() => shift(1)}>
          뒤로 →
        </button>
        <button
          disabled={song.parts.length === 1}
          onClick={() =>
            change({ ...song, parts: song.parts.filter((_, i) => i !== idx) }, Math.max(0, idx - 1))
          }
        >
          구간 빼기
        </button>
      </div>
      <h3>{song.parts.length === 8 ? '32마디까지 채웠어요' : '선택한 구간을 바탕으로 더하기'}</h3>
      <div className="mc-actions">
        {(
          [
            ['도입', '가볍게 시작'],
            ['응답', '뒷부분에 변화'],
            ['후렴', '음과 비트를 높여서'],
            ['마무리', '긴 음으로 끝내기'],
            [undefined, '그대로 복사'],
          ] as const
        ).map(([r, label]) => (
          <button key={label} disabled={song.parts.length === 8} onClick={() => add(r)}>
            <Plus size={16} />
            <b>{r ?? '반복'}</b>
            <small>{label}</small>
          </button>
        ))}
      </div>
    </>
  );
}
function Finish({
  song,
  part,
  idx,
  change,
  edit,
  history,
  notify,
}: Editor & { history: () => void }) {
  const [busy, setBusy] = useState(false);
  const wav = async () => {
    setBusy(true);
    try {
      download(await renderWav(song), song.name + '.wav');
    } catch {
      notify('WAV를 만들지 못했어요. 브라우저 메모리를 확인해 주세요.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="mc-line mc-finish">
        <Cover mood={song.mood} />
        <div>
          <small>
            {song.finished ? '완성한 곡' : '미리 듣기'} · {songDuration(song)}
          </small>
          <h2>{song.name}</h2>
        </div>
      </div>
      <label className="mc-slider">
        전체 빠르기
        <input
          type="range"
          min={50}
          max={160}
          value={song.bpm}
          onChange={(e) => change({ ...song, bpm: +e.target.value })}
        />
        <b>{song.bpm} BPM</b>
      </label>
      <h3>
        {idx + 1} · {part.role} 소리 다듬기
      </h3>
      <div className="mc-chips">
        {(Object.keys(voices) as Part['instrument'][]).map((inst) => (
          <button
            key={inst}
            aria-pressed={part.instrument === inst}
            onClick={() => edit((p) => (p.instrument = inst), 0)}
          >
            {voices[inst]}
          </button>
        ))}
      </div>
      {(['melody', 'drums', 'chords', 'bass'] as const).map((id, i) => (
        <label className="mc-slider" key={id}>
          {['멜로디', '드럼', '화음', '베이스'][i]}
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round(part.volumes[id] * 100)}
            onChange={(e) => edit((p) => (p.volumes[id] = +e.target.value / 100))}
          />
          <b>{Math.round(part.volumes[id] * 100)}%</b>
        </label>
      ))}
      {song.parts.length > 1 && (
        <button
          className="mc-link"
          onClick={() => {
            change({
              ...song,
              parts: song.parts.map((p) => ({
                ...p,
                instrument: part.instrument,
                volumes: { ...part.volumes },
              })),
            });
            notify('모든 구간에 같은 음색과 음량을 적용했어요.');
          }}
        >
          이 음색과 음량을 모든 구간에 적용
        </button>
      )}
      {song.finished && (
        <div className="mc-graduate">
          <h3>다음 곡은 직접 시작해 보세요</h3>
          <p>
            방금 만든 곡에서 가장 좋아하는 한 마디를 떠올려 보세요. 빈 곡에서 그 리듬을 먼저 놓고
            다른 음으로 답해 보세요.
          </p>
          <a className="mc-link" href="#make">
            새 곡 시작하기 <ArrowRight size={15} />
          </a>
        </div>
      )}
      <h3>전체 곡 내보내기</h3>
      <div className="mc-chips">
        <button onClick={() => void wav()} disabled={busy}>
          <Download size={15} />
          {busy ? '만드는 중…' : '음원 WAV'}
        </button>
        <button onClick={() => download(renderMidi(song), song.name + '.mid')}>
          <Music2 size={15} />
          MIDI
        </button>
        <button onClick={() => backup(song)}>작업 파일</button>
        <button onClick={history}>
          <CirclePlay size={15} />
          버전 비교
        </button>
      </div>
    </>
  );
}
