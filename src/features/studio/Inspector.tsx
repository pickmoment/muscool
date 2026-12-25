import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Trash2,
  Play,
  Music2,
  GitBranch,
  Plus,
  Volume2,
} from 'lucide-react';
import {
  partLabel,
  partBars,
  removePlacement,
  songBars,
  maxSongBars,
  type Part,
} from '../../music/song';
import { develop, transformations, type Transformation } from '../../music/development';
import { backingStyles, type BackingStyleId } from '../../music/backing';
import type { Instrument } from '../../music/instruments';
import type { GenreLayers } from '../../music/genre';
import BackingLayers from './BackingLayers';
import EnsemblePicker from './EnsemblePicker';
import { restyle } from '../../music/forms';
import type { Editor } from '../compose/Composer';
import { useLivePreview } from '../compose/useLivePreview';
import SectionDesignButtons from '../compose/SectionDesignButtons';
import SectionTransition from '../compose/SectionTransition';
import SampleManager from './SampleManager';
import { Notes } from './Notes';
export default function Inspector({
  editor,
  move,
  open,
}: {
  editor: Editor;
  move: (from: number, to: number) => void;
  open: () => void;
}) {
  const { song, idx, part, edit, play, playing, change, transport, notify } = editor;
  const [kind, setKind] = useState<Transformation>('split');
  const [layers, setLayers] = useState<GenreLayers>('all');
  const [style, setStyle] = useState<BackingStyleId>(
    part.harmony.patterns?.[0]?.style ?? 'pop-steady',
  );
  const variant = useMemo(() => develop(part, kind, song.tonic), [part, kind, song.tonic]);
  const preview = useMemo(
    () => ({ ...song, parts: song.parts.map((p, i) => (i === idx ? variant : p)) }),
    [song, idx, variant],
  );
  const listen = useLivePreview(transport, {
    variation: {
      score: preview,
      range: { start: editor.offset, end: editor.offset + variant.melody.length, loop: false },
    },
  });
  const room = songBars(song) + partBars(variant) <= maxSongBars;
  const canCopy = songBars(song) + partBars(part) <= maxSongBars;
  function insert(p: Part) {
    const parts = [...song.parts];
    parts.splice(idx + 1, 0, { ...structuredClone(p), repeat: true });
    change({ ...song, parts }, idx + 1, 0);
  }
  const choose = (id: Instrument) => {
    edit((p) => (p.instrument = id));
    if (!transport.playing) transport.preview(part.melody.find((n) => n !== null) ?? 60, id);
  };
  const changed =
    JSON.stringify([
      variant.melody,
      variant.lengths,
      variant.harmony,
      variant.bassline,
      variant.texture,
      variant.orchestra,
      variant.drums,
    ]) !==
    JSON.stringify([
      part.melody,
      part.lengths,
      part.harmony,
      part.bassline,
      part.texture,
      part.orchestra,
      part.drums,
    ]);
  return (
    <section className="st-inspector">
      <div className="st-row st-titlebar">
        <input
          className="st-label"
          aria-label="구간 이름"
          title="구간 이름 바꾸기"
          defaultValue={partLabel(part)}
          key={partLabel(part)}
          maxLength={60}
          onBlur={(e) => {
            const label = e.target.value.trim();
            if (label && label !== partLabel(part)) edit((p) => (p.label = label));
            else e.target.value = partLabel(part);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
        <button onClick={() => play('section')}>
          <Play size={14} />
          {playing === 'section' ? '정지' : '구간 듣기'}
        </button>
        <button onClick={open}>
          <Music2 size={15} />음 편집
        </button>
        <button aria-label="구간 앞으로" disabled={!idx} onClick={() => move(idx, idx - 1)}>
          <ArrowLeft size={16} />
        </button>
        <button
          aria-label="구간 뒤로"
          disabled={idx === song.parts.length - 1}
          onClick={() => move(idx, idx + 1)}
        >
          <ArrowRight size={16} />
        </button>
        <button
          disabled={!canCopy}
          onClick={() => insert({ ...part, label: (partLabel(part) + ' 반복').slice(0, 60) })}
        >
          <Copy size={15} />
          복제
        </button>
        <button
          aria-label="구간 삭제"
          disabled={song.parts.length === 1}
          onClick={() => {
            const next = removePlacement(song, idx);
            if (next) change(next, Math.max(0, idx - 1), 0);
          }}
        >
          <Trash2 size={15} />
        </button>
      </div>
      <div className="st-columns">
        <div>
          <h3>
            <GitBranch size={17} />
            변주 만들기
          </h3>
          <small>
            {[
              part.themeName ?? (part.theme ? '주제 ' + part.theme : partLabel(part)),
              ...(part.variations ?? []),
            ].join(' → ')}
          </small>
          <div className="st-row">
            <select
              aria-label="변주 기법"
              value={kind}
              onChange={(e) => setKind(e.target.value as Transformation)}
            >
              {Object.entries(transformations).map(([id, label]) => (
                <option value={id} key={id}>
                  {label}
                </option>
              ))}
            </select>
            <div className="st-preview">
              <Notes part={variant} />
            </div>
          </div>
          <div className="st-row">
            <button
              disabled={!changed && playing !== 'variation'}
              onClick={() => listen('variation')}
            >
              <Play size={14} />
              {playing === 'variation' ? '멈추기' : '미리 듣기'}
            </button>
            <button
              className="st-dark"
              disabled={!room || !changed}
              onClick={() => insert({ ...variant, label: transformations[kind] })}
            >
              <Plus size={14} />
              뒤에 변주 추가
            </button>
          </div>
          {(!changed || !room) && (
            <small>
              {!room
                ? '곡은 최대 ' + maxSongBars + '마디예요.'
                : '이 구간에서는 변화가 없어요. 다른 기법을 골라 보세요.'}
            </small>
          )}
        </div>
        <div>
          <h3>
            <Volume2 size={17} />
            음색과 반주
          </h3>
          <EnsemblePicker
            song={song}
            bar={editor.bar}
            part={part}
            transport={transport}
            change={(patch) => edit((p) => Object.assign(p, patch))}
          />
          <div className="st-row">
            <SampleManager transport={transport} notify={notify} select={choose} />
          </div>
          <div className="st-row">
            <select
              aria-label="장르 반주"
              value={style}
              onChange={(e) => setStyle(e.target.value as BackingStyleId)}
            >
              {Object.entries(backingStyles).map(([id, p]) => (
                <option key={id} value={id}>
                  {p.genre} · {p.name}
                </option>
              ))}
            </select>
            <BackingLayers value={layers} change={setLayers} />
            <button
              title="선택한 반주를 이 구간에 적용"
              onClick={() => change(restyle(song, style, idx, layers))}
            >
              반주 적용
            </button>
          </div>
          <div className="st-row">
            <SectionDesignButtons editor={editor} arranged />
            <SectionTransition {...editor} />
            <label>
              <input
                type="checkbox"
                checked={!!part.dropout}
                onChange={(e) => edit((p) => (p.dropout = e.target.checked))}
              />{' '}
              마지막 한 박 모두 쉬기
            </label>
          </div>
        </div>
      </div>
    </section>
  );
}
