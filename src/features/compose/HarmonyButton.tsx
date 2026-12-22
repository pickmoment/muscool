import { lazy, Suspense, useState } from 'react';
import { Piano } from 'lucide-react';
import { Modal } from '../../shared/Modal';
import type { Editor } from './Composer';

const HarmonyDesigner = lazy(() => import('./HarmonyDesigner'));

export default function HarmonyButton({ editor, arranged }: { editor: Editor; arranged: boolean }) {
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
        <Piano size={15} />
        구간 화성 설계
      </button>
      {open && (
        <Modal className="section-designer harmony-modal" title="구간 화성 설계" onClose={close}>
          <Suspense fallback={<p role="status">화성 진행을 불러오고 있어요…</p>}>
            <HarmonyDesigner editor={editor} arranged={arranged} close={close} />
          </Suspense>
        </Modal>
      )}
    </>
  );
}
