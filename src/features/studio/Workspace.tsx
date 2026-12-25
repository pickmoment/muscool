import ArrangeDialog from './ArrangeDialog';
import { useState, type ReactNode } from 'react';
import {
  Library,
  Play,
  Square,
  Plus,
  Pencil,
  Replace,
  Repeat2,
  ArrowRight,
  LayoutPanelTop,
} from 'lucide-react';
import type { Editor } from '../compose/Composer';
import SectionTransition from '../compose/SectionTransition';
import { CoachButton } from '../compose/Practice';
import Dynamics from '../compose/Dynamics';
import {
  partBars,
  partLabel,
  placeTheme,
  songDuration,
  songBars,
  maxSongBars,
} from '../../music/song';
import { rekey } from '../../music/development';
import { setLevel } from '../../music/energy';
import { KeySelect } from './KeySelect';
import { Notes } from './Notes';
import Inspector from './Inspector';
import Flow from './Flow';
import './workspace.css';
type Props = {
  editor: Editor;
  select: (i: number) => void;
  open: () => void;
  theme: (i: number) => void;
  listen: () => void;
  loop: boolean;
  toggle: () => void;
  mix: () => void;
  meter: ReactNode;
};
export default function Workspace({
  editor,
  select,
  open,
  theme,
  listen,
  loop,
  toggle,
  mix,
  meter,
}: Props) {
  const { song, idx, change, play, playing, notify } = editor;
  const [editingTempo, setEditingTempo] = useState<string>();
  const move = (from: number, to: number) => {
    if (from === to || !song.parts[from] || !song.parts[to]) return;
    const parts = [...song.parts];
    const [source] = parts.splice(from, 1);
    parts.splice(to, 0, source);
    change({ ...song, parts }, to, 0);
  };
  const place = (index: number, replace: boolean) => {
    const at = replace ? idx : idx + 1;
    const next = placeTheme(song, index, at, replace);
    if (next) change(next, at, 0);
    else notify('곡은 최대 ' + maxSongBars + '마디까지 배치할 수 있어요.');
  };
  return (
    <div className="st-work">
      <div className="st-transport st-row">
        <button className="st-dark" onClick={listen}>
          {playing ? (
            <Square size={15} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
          {playing ? '정지' : '전체 듣기'}
        </button>
        <button aria-label="전체 반복" aria-pressed={loop} onClick={toggle}>
          <Repeat2 size={16} />
        </button>
        <b>
          {songBars(song)}마디　·　{songDuration(song)}
        </b>
        <label>
          <input
            aria-label="빠르기"
            type="number"
            min={50}
            max={220}
            value={editingTempo ?? song.bpm}
            onChange={(e) => {
              setEditingTempo(e.target.value);
              const bpm = e.target.valueAsNumber;
              if (Number.isInteger(bpm) && bpm >= 50 && bpm <= 220 && bpm !== song.bpm)
                change({ ...song, bpm });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            onBlur={(e) => {
              const bpm = Math.max(50, Math.min(220, Math.round(+e.target.value || song.bpm)));
              setEditingTempo(undefined);
              if (song.bpm !== bpm) change({ ...song, bpm });
            }}
          />{' '}
          BPM
        </label>
        <KeySelect
          tonic={song.tonic}
          minor={song.minor}
          change={(tonic, minor) => change(rekey(song, tonic, minor))}
        />
        {meter}
        <ArrangeDialog editor={editor} />
        <CoachButton editor={editor} />
        <Dynamics editor={editor} />
        <button className="st-mix" onClick={mix}>
          믹스와 출력 <ArrowRight size={15} />
        </button>
      </div>
      <div className="st-desk">
        <aside className="st-themes">
          <h3>
            <Library size={18} />
            원본 주제
          </h3>
          <div className="st-shelf">
            {song.themes?.map((p, i) => (
              <section key={i} data-color={(p.theme ?? i + 1) % 5}>
                <div className="st-themelabel">
                  <b>{partLabel(p)}</b>
                  <small>{partBars(p)}마디</small>
                </div>
                <Notes part={p} />
                <div className="st-row">
                  <button
                    aria-label={partLabel(p) + ' 듣기'}
                    title="원본 듣기"
                    onClick={() => play('theme' + i, { ...song, parts: [p] }, 0, p.melody.length)}
                  >
                    {playing === 'theme' + i ? <Square size={14} /> : <Play size={14} />}
                  </button>
                  <button
                    aria-label={partLabel(p) + ' 편집'}
                    title="원본 편집"
                    onClick={() => theme(i)}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    aria-label={partLabel(p) + '로 교체'}
                    title="선택 구간 교체"
                    onClick={() => place(i, true)}
                  >
                    <Replace size={14} />
                  </button>
                  <button
                    aria-label={partLabel(p) + ' 추가'}
                    title="선택 구간 뒤에 추가"
                    onClick={() => place(i, false)}
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </section>
            ))}
          </div>
          <small>원본의 사본을 배치해요. 배치한 구간은 따로 편집할 수 있어요.</small>
        </aside>
        <div className="st-main">
          {!editor.free && (
            <div className="mc-step-tip">
              <b>어디가 가장 기억에 남으면 좋을까요?</b>
              <p>
                구간을 골라 변주를 붙이거나, 작곡 도우미에서 응답을 더해 보세요. 이곳에서 바꾼
                소리는 원본 주제에 영향을 주지 않아요.
              </p>
            </div>
          )}
          <section className="st-arrange">
            <h3>
              <LayoutPanelTop size={18} />
              곡의 흐름 <small>구간을 끌어 순서 변경</small>
            </h3>
            <Flow
              song={song}
              selected={idx}
              move={move}
              select={select}
              connection={(i) => <SectionTransition {...editor} idx={i} slot />}
              energy={(index, level) =>
                change(
                  {
                    ...song,
                    parts: song.parts.map((p, i) => (index === i ? setLevel(p, level) : p)),
                  },
                  index,
                  0,
                )
              }
            />
          </section>
          <Inspector
            key={idx + '-' + (editor.part.harmony.patterns?.[0]?.style ?? '')}
            editor={editor}
            move={move}
            open={open}
          />
        </div>
      </div>
    </div>
  );
}
