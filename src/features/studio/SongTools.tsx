import { lazy, Suspense, useState } from 'react';
import { Blocks, ClipboardCheck } from 'lucide-react';
import type { Editor } from '../compose/Composer';
import type { Finding } from '../../music/songReview';
import type { MeasureElement } from '../../music/measure';
import { Modal } from '../../shared/Modal';

const Review = lazy(() => import('./SongReview'));
const Structure = lazy(() => import('./StructureDesigner'));
const Texture = lazy(() => import('../compose/TextureDesigner'));
const Orchestra = lazy(() => import('../compose/OrchestraDesigner'));
const Transition = lazy(() => import('../compose/TransitionDesigner'));

const dialogs = {
  structure: ['곡 전체 구조 설계', 'structure-designer'],
  review: ['작곡 점검', 'song-review'],
  texture: ['구간 텍스처 설계', 'section-designer texture-modal'],
  orchestra: ['다중 악기 편곡', 'section-designer orchestra-modal'],
  transition: ['구간 연결 설계', 'section-designer td-modal'],
};

export default function SongTools({
  editor,
  focus,
}: {
  editor: Editor;
  focus: (bar: number, tab?: MeasureElement | 'mix') => void;
}) {
  const [view, setView] = useState<keyof typeof dialogs | null>(null);
  function show(key: typeof view) {
    editor.transport.stop();
    setView(key);
  }
  const close = () => show(null);
  function go({ start, category, target }: Finding) {
    if (target === 'mix') {
      close();
      focus(start, 'mix');
      return;
    }
    if (target === 'notes') {
      close();
      focus(start, category === '화성' ? '화음' : category === '리듬' ? '리듬' : '멜로디');
      return;
    }
    focus(start);
    show(target);
  }
  return (
    <>
      <div className="song-tools">
        <button className="mc-btn" onClick={() => show('structure')}>
          <Blocks size={16} />곡 전체 구조 설계
        </button>
        <button className="mc-btn" onClick={() => show('review')}>
          <ClipboardCheck size={16} />
          작곡 점검
        </button>
      </div>
      {view && (
        <Modal key={view} title={dialogs[view][0]} className={dialogs[view][1]} onClose={close}>
          <Suspense fallback={<p role="status">곡을 살펴보고 있어요…</p>}>
            {view === 'review' && <Review editor={editor} close={close} go={go} />}
            {view === 'structure' && <Structure editor={editor} close={close} />}
            {view === 'texture' && <Texture editor={editor} arranged close={close} />}
            {view === 'orchestra' && <Orchestra editor={editor} arranged close={close} />}
            {view === 'transition' && editor.song.parts.length > 1 && (
              <Transition
                {...editor}
                idx={Math.min(editor.idx, editor.song.parts.length - 2)}
                close={close}
              />
            )}
          </Suspense>
        </Modal>
      )}
    </>
  );
}
