import { lazy, Suspense, useState } from 'react';
import { ListMusic } from 'lucide-react';
import { Modal } from '../../shared/Modal';
import type { Editor } from './Composer';

const OrchestraDesigner = lazy(() => import('./OrchestraDesigner'));
export default function OrchestraButton({
  editor,
  arranged,
}: {
  editor: Editor;
  arranged: boolean;
}) {
  const [open, setOpen] = useState(false);
  const count = editor.part.orchestra?.length ?? 0;
  function toggle(next: boolean) {
    editor.transport.stop();
    setOpen(next);
  }
  return (
    <>
      <button className="mc-btn" onClick={() => toggle(true)} aria-label="다중 악기 편곡">
        <ListMusic size={16} />
        다중 악기 편곡{count > 0 && ' · ' + count}
      </button>
      {open && (
        <Modal
          className="section-designer orchestra-modal"
          title="다중 악기 편곡"
          onClose={() => toggle(false)}
        >
          <Suspense fallback={<p role="status">악기 편성을 준비하고 있어요…</p>}>
            <OrchestraDesigner editor={editor} arranged={arranged} close={() => toggle(false)} />
          </Suspense>
        </Modal>
      )}
    </>
  );
}
