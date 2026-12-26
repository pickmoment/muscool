import { lazy, Suspense, useState } from 'react';
import { ArrowRight, GitMerge } from 'lucide-react';
import { partLabel, partStartBar, songBars } from '../../music/song';
import { Modal } from '../../shared/Modal';
import type { Editor } from './Composer';

const TransitionDesigner = lazy(() => import('./TransitionDesigner'));
export type TransitionProps = Pick<Editor, 'song' | 'idx' | 'change' | 'transport'>;

export default function SectionTransition(props: TransitionProps & { slot?: boolean }) {
  const { song, idx, transport, slot } = props;
  const [open, setOpen] = useState(false);
  const before = Math.min(idx, song.parts.length - 2);
  if (before < 0) return null;
  function close() {
    transport.stop();
    setOpen(false);
  }
  return (
    <>
      <button
        className={slot ? 'st-join' : 'mc-btn'}
        title="구간 연결 설계"
        aria-label={
          slot
            ? before +
              1 +
              '번 ' +
              partLabel(song.parts[before]) +
              ' → ' +
              partLabel(song.parts[before + 1]) +
              ' 연결 설계'
            : undefined
        }
        aria-haspopup="dialog"
        style={
          slot ? { left: (100 * partStartBar(song, before + 1)) / songBars(song) + '%' } : undefined
        }
        onClick={() => {
          transport.stop();
          setOpen(true);
        }}
      >
        {slot ? (
          <GitMerge size={15} />
        ) : (
          <>
            <ArrowRight size={15} />
            {before === idx ? '다음 구간과 연결' : '이전 구간과 연결'}
          </>
        )}
      </button>
      {open && (
        <Modal title="구간 연결 설계" onClose={close} className="section-designer td-modal">
          <Suspense fallback={<p role="status">연결 후보를 준비하고 있어요…</p>}>
            <TransitionDesigner {...props} idx={before} close={close} />
          </Suspense>
        </Modal>
      )}
    </>
  );
}
