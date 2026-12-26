import { useState } from 'react';
import {
  ChevronDown,
  Library,
  Play,
  Square,
  Plus,
  Pencil,
  Replace,
  LayoutPanelTop,
} from 'lucide-react';
import type { Editor } from '../compose/Composer';
import SectionTransition from '../compose/SectionTransition';
import { CoachButton } from '../compose/Practice';
import Dynamics from '../compose/Dynamics';
import SectionDesignButtons from '../compose/SectionDesignButtons';
import { partBars, partLabel, partRange, placeTheme, maxSongBars } from '../../music/song';
import { setLevel } from '../../music/energy';
import ArrangeDialog from './ArrangeDialog';
import { Notes } from './Notes';
import Inspector from './Inspector';
import Flow from './Flow';
import './workspace.css';
import './arrange.css';

type Props = {
  editor: Editor;
  select: (i: number) => void;
  open: () => void;
  theme: (i: number) => void;
};

export default function Workspace({ editor, select, open, theme }: Props) {
  const { song, idx, change, play, playing, notify } = editor;
  const [showThemesInitially] = useState(() => !window.matchMedia?.('(max-width: 1050px)').matches);
  const range = partRange(song, idx);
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
    if (next) {
      change(next, at, 0);
      notify(
        partRange(next, at) +
          (replace ? '에 선택한 원본의 사본을 넣었어요.' : '에 사본을 추가했어요.'),
      );
    } else notify('곡은 최대 ' + maxSongBars + '마디까지 배치할 수 있어요.');
  };

  return (
    <div className="st-work">
      <details className="st-themes" open={showThemesInitially}>
        <summary>
          <Library size={17} />
          원본 주제 <small>{song.themes?.length}개</small>
          <ChevronDown size={16} />
        </summary>
        <small>원본을 고쳐도 곡에 넣은 사본은 그대로예요.</small>
        <div className="st-shelf">
          {song.themes?.map((p, i) => {
            const active = playing === 'theme' + i;
            const name = partLabel(p);
            return (
              <section key={i} data-color={(p.theme ?? i + 1) % 5} aria-label={name}>
                <div className="st-themelabel">
                  <b>{name}</b>
                  <small>{partBars(p)}마디</small>
                </div>
                <Notes part={p} />
                <div className="st-row">
                  <button
                    aria-label={name + (active ? ' 정지' : ' 듣기')}
                    aria-pressed={active}
                    title={active ? '원본 정지' : '원본 듣기'}
                    onClick={() => play('theme' + i, { ...song, parts: [p] }, 0, p.melody.length)}
                  >
                    {active ? <Square size={14} /> : <Play size={14} />}
                  </button>
                  <button
                    aria-label={'원본 편집 · ' + name}
                    title="원본 편집"
                    onClick={() => theme(i)}
                  >
                    <Pencil size={14} />
                    원본 편집
                  </button>
                  <button
                    title={range + ' 뒤에 사본 추가'}
                    aria-label={'곡에 사본 추가 · ' + name + ' · ' + range + ' 뒤'}
                    onClick={() => place(i, false)}
                  >
                    <Plus size={15} />
                    곡에 사본 추가
                  </button>
                  <button
                    title={range + ' 사본 교체'}
                    aria-label={'선택 구간 교체 · ' + range + ' · ' + name + ' 사본'}
                    onClick={() => place(i, true)}
                  >
                    <Replace size={14} />
                    선택 구간 교체
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      </details>
      <section className="st-arrange" aria-label="곡의 흐름">
        <div className="st-row st-flow-heading">
          <h3>
            <LayoutPanelTop size={17} />
            곡의 흐름
          </h3>
          <ArrangeDialog editor={editor} />
          <CoachButton editor={editor} />
          <Dynamics editor={editor} />
        </div>
        <Flow
          song={song}
          selected={idx}
          playingBar={editor.playingBar}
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
        {!editor.free && (
          <p className="st-guide">
            구간을 끌어 순서를 바꾸고, 경계의 연결 버튼으로 앞뒤 한 마디를 다듬어 보세요.
          </p>
        )}
        <details className="st-design">
          <summary>구간 설계 · {range}</summary>
          <div className="st-row">
            <SectionDesignButtons editor={editor} arranged />
            <SectionTransition {...editor} />
          </div>
        </details>
      </section>
      <Inspector editor={editor} move={move} open={open} />
    </div>
  );
}
