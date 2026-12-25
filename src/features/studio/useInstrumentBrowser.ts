import { useEffect, useState } from 'react';
import type { Transport } from '../../audio/useTransport';
import type { Instrument } from '../../music/instruments';
import type { Part, Song } from '../../music/song';
import {
  instrumentFields,
  instrumentPreview,
  previewSession,
  type InstrumentLayer,
  type Span,
} from './instrumentPreview';

export type BrowserOptions = {
  song: Song;
  part: Part;
  bar?: number;
  initialLayer?: InstrumentLayer;
  transport: Transport;
  change: (patch: Partial<Part>) => void;
};

type Slot = 'A' | 'B';
type Selection = {
  layer: InstrumentLayer;
  bars: Span;
  solo: boolean;
  slot: Slot;
  candidates: Partial<Part>;
};

export function useInstrumentBrowser({
  song,
  part,
  bar = 0,
  initialLayer = 'melody',
  transport,
  change,
  close,
}: BrowserOptions & { close: () => void }) {
  const [session] = useState(() => previewSession(transport));
  useEffect(() => session.stop, [session]);
  const [selection, setSelection] = useState<Selection>({
    layer: initialLayer,
    bars: 1,
    solo: true,
    slot: 'B',
    candidates: {},
  });
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string>();
  const [readyLayers, setReadyLayers] = useState<Partial<Record<InstrumentLayer, boolean>>>({});
  const { layer, bars, solo, slot, candidates } = selection;
  const field = instrumentFields[layer];
  const a = part[field];
  const b = field in candidates ? candidates[field] : a;
  const canApply = a !== b && !!readyLayers[layer] && !loading && !error;
  function preview(s: Selection) {
    const key = instrumentFields[s.layer];
    const voice = s.slot === 'B' && key in s.candidates ? s.candidates[key] : part[key];
    return instrumentPreview(song, part, bar, { ...s, voice });
  }
  const [{ example, startBar, endBar, totalBars }, setPreview] = useState(() => preview(selection));

  function stop() {
    session.stop();
    setLoading(false);
    setPlaying(false);
  }
  async function update(patch: Partial<Selection>, listen = playing || loading) {
    const next = { ...selection, ...patch };
    setSelection(next);
    const phrase = preview(next);
    setPreview(phrase);
    setError(undefined);
    if (!listen) return;
    if (!transport.levels[next.layer]) {
      stop();
      setError('이 파트의 재생 음량이 0이에요. 재생 설정에서 음량을 올려 주세요.');
      return;
    }
    setLoading(true);
    const ready = await session.play(phrase);
    if (ready === undefined) return;
    setLoading(false);
    setPlaying(ready);
    if (next.slot === 'B') {
      setReadyLayers((was) => ({ ...was, [next.layer]: ready }));
    }
    if (!ready) {
      setError(
        phrase.score.parts[0][instrumentFields[next.layer]] === 'custom'
          ? '내 샘플을 재생할 수 없어요. 등록한 녹음을 확인해 주세요.'
          : '소리를 준비하지 못했어요. 연결과 오디오 권한을 확인한 뒤 다시 들어보세요.',
      );
    }
  }
  const onClose = () => {
    stop();
    close();
  };
  return {
    layer,
    bars,
    solo,
    slot,
    a,
    b,
    example,
    startBar,
    endBar,
    totalBars,
    loading,
    playing,
    error,
    changed: a !== b,
    canApply,
    onLayer: (layer: InstrumentLayer) => update({ layer, slot: 'B' }),
    onBars: (bars: Span) => update({ bars }),
    onSolo: (solo: boolean) => update({ solo }),
    onSlot: (slot: Slot) => update({ slot }, true),
    onChoose: (voice: Instrument | undefined) => {
      if (!voice && layer === 'melody') return;
      setReadyLayers((was) => ({ ...was, [layer]: false }));
      void update({ candidates: { ...candidates, [field]: voice }, slot: 'B' }, true);
    },
    onPlay: () => (playing || loading ? stop() : void update({}, true)),
    onReset: () => update({ candidates: { ...candidates, [field]: a }, slot: 'B' }),
    onClose,
    onApply: () => {
      onClose();
      if (canApply) change({ [field]: b });
    },
  };
}

export type BrowserProps = ReturnType<typeof useInstrumentBrowser>;
