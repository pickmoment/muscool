import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Copy,
  Trash2,
  Play,
  Music2,
  Square,
  Plus,
} from 'lucide-react';
import {
  partLabel,
  partBars,
  partRange,
  removePlacement,
  songBars,
  maxSongBars,
  type Part,
} from '../../music/song';
import { develop, transformations, type Transformation } from '../../music/development';
import { backingStyles, type BackingStyleId } from '../../music/backing';
import type { GenreLayers } from '../../music/genre';
import BackingLayers from './BackingLayers';
import EnsemblePicker from './EnsemblePicker';
import { restyle } from '../../music/forms';
import type { Editor } from '../compose/Composer';
import { useLivePreview } from '../compose/useLivePreview';
import { Modal } from '../../shared/Modal';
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
  const { song, idx, part, edit, playing, change, transport } = editor;
  const [tab, setTab] = useState('변주');
  const [deleting, setDeleting] = useState(false);
  const range = partRange(song, idx);
  const [kind, setKind] = useState<Transformation>('split');
  const variant = useMemo(() => develop(part, kind, song.tonic), [part, kind, song.tonic]);
  const preview = useMemo(
    () => ({ ...song, parts: song.parts.map((p, i) => (i === idx ? variant : p)) }),
    [song, idx, variant],
  );
  const listen = useLivePreview(transport, {
    variation:
      tab === '변주'
        ? {
            score: preview,
            range: {
              start: editor.offset,
              end: editor.offset + variant.melody.length,
              loop: false,
            },
          }
        : null,
  });
  const room = songBars(song) + partBars(variant) <= maxSongBars;
  const canCopy = songBars(song) + partBars(part) <= maxSongBars;
  function insert(p: Part) {
    if (playing === 'variation') transport.stop();
    const parts = [...song.parts];
    parts.splice(idx + 1, 0, { ...structuredClone(p), repeat: true });
    change({ ...song, parts }, idx + 1, 0);
  }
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
    <details className="st-inspector" open>
      <summary>
        곡 {range}
        <small>{part.themeName ?? (part.theme ? '주제 ' + part.theme : part.role)} 사본</small>
        <ChevronDown size={16} />
      </summary>
      <div className="st-row st-name">
        <input
          className="st-label"
          aria-label="구간 이름"
          title="구간 이름 바꾸기"
          defaultValue={partLabel(part)}
          key={idx + '-' + partLabel(part)}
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
        <button onClick={open} className="st-dark">
          <Music2 size={15} />음 편집
        </button>
      </div>
      <div className="st-row st-titlebar">
        <button aria-label="구간 앞으로" disabled={!idx} onClick={() => move(idx, idx - 1)}>
          <ArrowLeft size={14} />
          앞으로
        </button>
        <button
          aria-label="구간 뒤로"
          disabled={idx === song.parts.length - 1}
          onClick={() => move(idx, idx + 1)}
        >
          뒤로
          <ArrowRight size={14} />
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
          aria-haspopup="dialog"
          title={range + ' 삭제'}
          disabled={song.parts.length === 1}
          onClick={() => {
            transport.stop();
            setDeleting(true);
          }}
        >
          <Trash2 size={15} />
        </button>
      </div>
      {deleting && (
        <Modal title={range + ' 삭제'} onClose={() => setDeleting(false)} focusFirstButton>
          <p>곡에서 ‘{partLabel(part)}’ 구간을 삭제해요. 원본 주제는 그대로 남아요.</p>
          <div className="modal-actions">
            <button className="secondary-button" onClick={() => setDeleting(false)}>
              취소
            </button>
            <button
              className="primary-button"
              onClick={() => {
                const next = removePlacement(song, idx);
                setDeleting(false);
                if (next) change(next, Math.max(0, idx - 1), 0);
              }}
            >
              {range} 삭제
            </button>
          </div>
        </Modal>
      )}
      <div className="st-row st-choices" role="group" aria-label="구간 도구">
        {['변주', '반주', '악기'].map((label) => (
          <button key={label} aria-pressed={tab === label} onClick={() => setTab(label)}>
            {label}
          </button>
        ))}
      </div>
      <div className="st-variation" hidden={tab !== '변주'}>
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
            {playing === 'variation' ? <Square size={14} /> : <Play size={14} />}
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
      <div hidden={tab !== '악기'}>
        <EnsemblePicker
          song={song}
          bar={editor.bar}
          part={part}
          transport={transport}
          change={(patch) => edit((p) => Object.assign(p, patch))}
        />
      </div>
      <div hidden={tab !== '반주'}>
        <Backing key={idx + '-' + (part.harmony.patterns?.[0]?.style ?? '')} editor={editor} />
      </div>
    </details>
  );
}

function Backing({ editor }: { editor: Editor }) {
  const { song, idx, part, edit, change } = editor;
  const [layers, setLayers] = useState<GenreLayers>('all');
  const [style, setStyle] = useState<BackingStyleId>(
    part.harmony.patterns?.[0]?.style ?? 'pop-steady',
  );
  return (
    <div className="st-backing">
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
  );
}
