import { lazy, Suspense, useState } from 'react';
import { Drum } from 'lucide-react';
import type { Editor } from './Composer';
import { Modal } from '../../shared/Modal';

const RhythmDesigner = lazy(() => import('./RhythmDesigner'));
export default function RhythmButton({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false);
  function close() {
    editor.transport.stop();
    setOpen(false);
  }
  return (
    <>
      <button
        className="mc-btn"
        onClick={() => {
          editor.transport.stop();
          setOpen(true);
        }}
      >
        <Drum size={15} />
        구간 리듬 설계
      </button>
      {open && (
        <Modal className="section-designer" title="구간 리듬 설계" onClose={close}>
          <Suspense fallback={<p role="status">리듬 패턴을 불러오고 있어요…</p>}>
            <RhythmDesigner editor={editor} close={close} />
          </Suspense>
        </Modal>
      )}
    </>
  );
}
