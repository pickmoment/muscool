import type { Transport } from '../../audio/useTransport';
import { sceneLesson, type Scene } from '../../content/journeys';
import { lessons } from '../../content/lessons';
import { insights } from '../../content/insights';
import { Modal } from '../../shared/Modal';
import { SoundLab } from './SoundLab';
import { useLessonSession } from './useLessonSession';

export default function SceneLab({
  step,
  transport,
  close,
}: {
  step: Scene;
  transport: Transport;
  close: () => void;
}) {
  const lesson = lessons.find((l) => l.id === sceneLesson[step.topic])!;
  const session = useLessonSession(lesson, transport, () => {});
  return (
    <Modal title={lesson.title} className="mc jr-lab-modal" onClose={close} focusFirstButton>
      <p>작품과 분리된 4/4박자 예시예요. {insights[lesson.id].feel}</p>
      <SoundLab lesson={lesson} transport={transport} session={session} />
      {session.message && <p role="status">{session.message}</p>}
      <p>{insights[lesson.id].why}</p>
      <button className="mc-primary" onClick={close}>
        작품으로 돌아가기
      </button>
    </Modal>
  );
}
