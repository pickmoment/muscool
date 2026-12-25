import { lazy, Suspense, useState } from 'react';
import { Guitar, Layers, Music2 } from 'lucide-react';
import { Modal } from '../../shared/Modal';
import type { Editor } from './Composer';
import HarmonyButton from './HarmonyButton';
import RhythmButton from './RhythmButton';
import OrchestraButton from './OrchestraButton';

const MelodyDesigner = lazy(() => import('./MelodyDesigner'));
const BassDesigner = lazy(() => import('./BassDesigner'));

const TextureDesigner = lazy(() => import('./TextureDesigner'));
const designers = { 멜로디: MelodyDesigner, 베이스: BassDesigner, 텍스처: TextureDesigner };
const classes = { 멜로디: 'melody-modal', 베이스: 'bass-modal', 텍스처: 'texture-modal' };
type Kind = keyof typeof designers;

export default function SectionDesignButtons({
  editor,
  arranged,
}: {
  editor: Editor;
  arranged: boolean;
}) {
  const [open, setOpen] = useState<Kind | null>(null);
  const Designer = designers[open ?? '멜로디'];
  function launch(kind: Kind) {
    if (kind !== '텍스처' || !editor.activeLoop) editor.transport.stop();
    setOpen(kind);
  }
  function close() {
    if (open !== '텍스처' || !editor.activeLoop) editor.transport.stop();
    setOpen(null);
  }
  return (
    <>
      <button className="mc-btn" onClick={() => launch('멜로디')}>
        <Music2 size={15} />
        구간 멜로디 설계
      </button>
      <HarmonyButton editor={editor} arranged={arranged} />
      <RhythmButton editor={editor} />
      <button className="mc-btn" onClick={() => launch('베이스')}>
        <Guitar size={15} />
        구간 베이스 설계
      </button>
      <button className="mc-btn" onClick={() => launch('텍스처')}>
        <Layers size={15} />
        구간 텍스처 설계
      </button>
      <OrchestraButton editor={editor} arranged={arranged} />
      {open && (
        <Modal
          className={'section-designer ' + classes[open]}
          title={'구간 ' + open + ' 설계'}
          onClose={close}
        >
          <Suspense fallback={<p role="status">{open} 후보를 준비하고 있어요…</p>}>
            <Designer editor={editor} arranged={arranged} close={close} />
          </Suspense>
        </Modal>
      )}
    </>
  );
}
