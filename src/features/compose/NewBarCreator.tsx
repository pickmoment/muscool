import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { insertBar } from '../../music/insertBar';
import { barGrid } from '../../music/meter';
import { newBarCandidates, type NewBarOptions } from '../../music/newBar';
import type { Song } from '../../music/song';
import type { Editor } from './Composer';
import NewBarPanel from './NewBarPanel';
import { useLatest } from './useLivePreview';

type Props = {
  editor: Editor;
  previewBar: (score: Song | null) => void;
  close: () => void;
};

export default function NewBarCreator({ editor, previewBar, close }: Props) {
  const { song, idx, bar, offset, playing, transport, notify } = editor;
  const steps = barGrid(song.meter).steps;
  const position = offset / steps + bar + 1;
  const [options, setOptions] = useState<NewBarOptions>({
    method: 'blank',
    keep: [],
    amount: 35,
    seed: 0,
  });
  const [preferred, select] = useState(0);
  const candidates = useMemo(
    () => newBarCandidates(song, idx, bar, options),
    [song, idx, bar, options],
  );
  const selected = Math.min(preferred, Math.max(0, candidates.length - 1));
  const [auditioning, setAuditioning] = useState(false);
  const preview = useRef<'borrowed' | 'started' | null>(null);
  const latest = useLatest({ previewBar, transport });

  // Closing a draft returns an existing loop to its original range.
  useLayoutEffect(
    () => () => {
      if (!preview.current) return;
      const { previewBar, transport } = latest.current;
      previewBar(null);
      if (preview.current === 'started' && transport.playingId === 'bar-loop') transport.stop();
    },
    [latest],
  );

  const draft = useMemo(() => {
    const candidate = candidates[selected];
    if (!candidate || (options.method === 'parts' && !options.keep.length)) return null;
    return insertBar(song, idx, bar, candidate.measure);
  }, [song, idx, bar, candidates, selected, options]);

  useLayoutEffect(() => {
    if (!auditioning) return;
    if (!draft || (preview.current && playing !== 'bar-loop')) {
      previewBar(null);
      if (playing === 'bar-loop' && preview.current === 'started') transport.stop();
      preview.current = null;
      setAuditioning(false);
      return;
    }
    preview.current ??= playing === 'bar-loop' ? 'borrowed' : 'started';
    previewBar(draft);
  }, [auditioning, draft, playing, latest]);

  function insert(saveAll: boolean) {
    if (!draft) return notify('이 마디를 넣을 수 없어요. 다른 후보를 골라 주세요.');
    preview.current = null;
    previewBar(null);
    editor.change(draft, idx, bar + 1, {
      barEdit: {
        kind: 'insert',
        position,
        candidates: saveAll ? candidates.map((candidate) => candidate.measure) : [],
      },
    });
    close();
    notify(
      saveAll
        ? `${position + 1}마디에 버전 ${candidates.length}개를 저장했어요.`
        : `${position + 1}마디를 넣었어요.`,
    );
  }

  return (
    <NewBarPanel
      barNumber={position}
      options={options}
      onOptions={(next) => {
        setOptions(next);
        if (options.method !== next.method || options.seed !== next.seed) select(0);
        if (playing === 'bar-loop') setAuditioning(true);
      }}
      candidates={candidates}
      selected={selected}
      onSelect={(index) => {
        select(index);
        setAuditioning(true);
      }}
      playing={auditioning}
      hearing={
        transport.step < 0 ? undefined : transport.step < position * steps ? 'source' : 'candidate'
      }
      onPlay={() => {
        if (auditioning) {
          preview.current = null;
          previewBar(null);
          transport.stop();
        }
        setAuditioning(!auditioning);
      }}
      onInsert={insert}
      onClose={close}
    />
  );
}
