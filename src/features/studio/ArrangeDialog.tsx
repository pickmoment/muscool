import { useMemo, useState } from 'react';
import { Layers3, Play } from 'lucide-react';
import { forms, arrangeThemes, restyle, type FormId } from '../../music/forms';
import { backingStyles, type BackingStyleId } from '../../music/backing';
import { songBars, maxSongBars, songLength, partLabel } from '../../music/song';
import BackingLayers from './BackingLayers';
import type { GenreLayers } from '../../music/genre';
import { Modal } from '../../shared/Modal';
import type { Editor } from '../compose/Composer';

export default function ArrangeDialog({ editor }: { editor: Editor }) {
  const { song, change, transport, play, playing } = editor;
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormId | ''>('');
  const [style, setStyle] = useState<BackingStyleId | ''>('');
  const [layers, setLayers] = useState<GenreLayers>('all');
  const [fromParts, setFromParts] = useState(false);
  const draft = useMemo(() => {
    if (!open) return null;
    const layout = form ? arrangeThemes(song, form, fromParts) : song;
    return layout && style ? restyle(layout, style, undefined, layers) : layout;
  }, [open, form, style, song, layers, fromParts]);
  function close() {
    transport.stop();
    setOpen(false);
  }
  return (
    <>
      <button
        onClick={() => {
          transport.stop();
          setOpen(true);
          setForm('');
          setFromParts(false);
          setLayers('all');
          setStyle('');
        }}
      >
        <Layers3 size={16} />
        형식과 반주
      </button>
      {open && (
        <Modal title="전체 편곡 비교" onClose={close}>
          <div className="st-form">
            <label>
              형식
              <select
                value={form}
                onChange={(e) => {
                  transport.stop();
                  setForm(e.target.value as FormId | '');
                }}
              >
                <option value="">현재 구간 유지</option>
                {Object.entries(forms).map(([id, f]) => (
                  <option key={id} value={id}>
                    {f.title} · {f.sequence}
                  </option>
                ))}
              </select>
            </label>
            <label>
              장르 반주
              <select
                value={style}
                onChange={(e) => {
                  transport.stop();
                  setStyle(e.target.value as BackingStyleId | '');
                }}
              >
                <option value="">기존 반주 유지</option>
                {Object.entries(backingStyles).map(([id, p]) => (
                  <option key={id} value={id}>
                    {p.genre} · {p.name}
                  </option>
                ))}
              </select>
            </label>
            {form && (
              <>
                <label>
                  주제 가져오기
                  <select
                    value={fromParts ? 'parts' : 'themes'}
                    onChange={(e) => {
                      transport.stop();
                      setFromParts(e.target.value === 'parts');
                    }}
                  >
                    <option value="themes">원본 주제 보관함</option>
                    <option value="parts">현재 편집한 구간</option>
                  </select>
                </label>
                <p>
                  앞에서부터 순서대로 A, B, C에 배정하고 부족한 주제는 A에서 변주해요. 현재 배치는
                  새 형식으로 교체돼요. 원본 주제는 그대로 남아요.
                </p>
              </>
            )}
            {style && (
              <>
                <label>
                  반주 적용 범위
                  <BackingLayers
                    value={layers}
                    change={(value) => {
                      transport.stop();
                      setLayers(value);
                    }}
                  />
                </label>
                <p>모든 구간에 선택한 반주를 적용해요. 직접 입력한 베이스라인은 유지해요.</p>
              </>
            )}
            {draft ? (
              <b>
                {songBars(draft)}마디　{draft.parts.map(partLabel).join(' → ')}
              </b>
            ) : (
              <p>최대 {maxSongBars}마디를 넘어요. 더 짧은 형식을 골라 주세요.</p>
            )}
            <div className="st-row">
              <button onClick={() => play('current-form', song, 0, songLength(song))}>
                <Play size={14} />
                {playing === 'current-form' ? '정지' : '현재 곡'}
              </button>
              <button
                disabled={!draft || (!form && !style)}
                onClick={() => draft && play('new-form', draft, 0, songLength(draft))}
              >
                <Play size={14} />
                {playing === 'new-form' ? '정지' : '새 편곡'}
              </button>
            </div>
          </div>
          <div className="modal-actions">
            <button className="secondary-button" onClick={close}>
              취소
            </button>
            <button
              className="primary-button"
              disabled={!draft || (!form && !style)}
              onClick={() => {
                if (draft) {
                  close();
                  change(draft, 0, 0);
                }
              }}
            >
              편곡 적용
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
