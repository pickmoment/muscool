import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { Play, Square } from 'lucide-react';
import type { BarSpan } from '../../music/editorPlayback';
import type { Song } from '../../music/song';
import { preview, type Scope } from '../../music/sectionPreview';
import type { Editor } from './Composer';
import { useLivePreview } from './useLivePreview';

export default function SectionPreview({
  editor,
  arranged,
  kind,
  draft,
  changed,
  scope,
  setScope,
  notice,
  comparison,
  bar = 0,
  close,
}: {
  editor: Editor;
  arranged: boolean;
  kind: '화성' | '멜로디' | '베이스' | '텍스처' | '편성';
  bar?: number;
  draft: Song;
  changed: number;
  scope: Scope;
  setScope: (scope: Scope) => void;
  notice?: ReactNode;
  comparison?: { original: boolean; choose: (original: boolean) => void; span?: BarSpan };
  close: () => void;
}) {
  const { song, idx, change, notify, transport, playing } = editor;
  const loop = comparison && editor.activeLoop;
  const span = comparison?.span;
  const [repeat, setRepeat] = useState(!!loop);
  const prefix = {
    화성: 'harmony',
    멜로디: 'melody',
    베이스: 'bass',
    텍스처: 'texture',
    편성: 'orchestra',
  }[kind];
  const before = prefix + '-original';
  const after = prefix + '-candidate';
  const running = !!loop || playing === before || playing === after;
  const original = running && (comparison?.original ?? playing === before);
  const candidate = running && !original;
  const around = arranged && song.parts.length > 1;
  const source = useMemo(() => preview(song, idx, scope, bar, span), [song, idx, scope, bar, span]);
  const result = useMemo(
    () => preview(draft, idx, scope, bar, span),
    [draft, idx, scope, bar, span],
  );
  const current = original ? source : result;
  const live = comparison && running ? current : undefined;
  const listen = useLivePreview(transport, {
    [before]: { score: (live ?? source).score, range: { ...source.range, loop: repeat } },
    [after]: { score: (live ?? result).score, range: { ...result.range, loop: repeat } },
  });

  // Keep the editor's clock and restore its score and range on cancel or apply.
  const previewLoop = loop?.preview;
  useLayoutEffect(() => {
    if (!previewLoop) return;
    const { start, end } = current.range;
    previewLoop({ score: current.score, start, end, loop: repeat });
    return () => previewLoop(null);
  }, [previewLoop, current, repeat]);

  function toggle(useOriginal: boolean) {
    if (comparison) {
      if (running && original === useOriginal) return transport.stop();
      comparison.choose(useOriginal);
      if (running) return;
    }
    listen(useOriginal ? before : after);
  }
  return (
    <div className="rg-footer">
      {notice}
      {(kind === '텍스처' || kind === '편성') &&
        !(running ? current : changed ? result : source).audible && (
          <p className="tx-silence">현재 듣기 범위에 소리 나는 파트가 없어요.</p>
        )}
      <div className="rg-checks">
        <select
          aria-label={kind + ' 듣기 범위'}
          value={scope}
          onChange={(e) => setScope(e.target.value as Scope)}
        >
          {span && (
            <option value="현재 루프">
              현재 루프 · {span.first + 1}–{span.last + 1}마디
            </option>
          )}
          <option>합주</option>
          <option>
            {kind === '텍스처' || kind === '편성'
              ? '선택 마디'
              : kind === '화성'
                ? '화음만'
                : kind + '만'}
          </option>
          {kind === '베이스' && <option>킥과 베이스</option>}
          {around && <option>앞뒤 한 마디 포함</option>}
          {around && kind === '편성' && <option>곡 전체</option>}
        </select>
        <label>
          <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
          반복 듣기
        </label>
      </div>
      <div className="rg-actions">
        <button
          className="secondary-button"
          aria-pressed={original}
          disabled={!original && !source.audible}
          onClick={() => toggle(true)}
        >
          {original ? <Square size={14} /> : <Play size={14} />}
          {original ? '원본 정지' : '원본 듣기'}
        </button>
        <button
          className="secondary-button"
          aria-pressed={candidate}
          disabled={!candidate && (!changed || (!result.audible && !comparison))}
          onClick={() => toggle(false)}
        >
          {candidate ? <Square size={14} /> : <Play size={14} />}
          {candidate ? '후보 정지' : '후보 듣기'}
        </button>
        <button className="secondary-button" onClick={close}>
          취소
        </button>
        <button
          className="primary-button"
          disabled={!changed}
          onClick={() => {
            close();
            change(draft);
            notify(
              kind === '편성'
                ? changed + '개 구간에 악기 편성을 적용했어요.'
                : changed + '마디에 ' + kind + (kind === '화성' ? '을' : '를') + ' 적용했어요.',
            );
          }}
        >
          {kind} 적용
        </button>
      </div>
    </div>
  );
}
