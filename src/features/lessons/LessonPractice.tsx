import type { Work } from '../../storage/database';
import type { Song } from '../../music/song';
import type { Lesson } from '../../content/lessons';
import type { Project } from '../../music/model';
import { transferLesson } from '../../music/transfer';

export type PracticeProps = {
  source?: Work;
  onPractice: (song: Song, stage: number, part: number) => void;
};
export function LessonPractice({
  source,
  onPractice,
  lesson,
  example,
}: PracticeProps & { lesson: Lesson; example: Project }) {
  if (!source) return null;
  const { song, part } = source;
  const { description, stage, apply } = transferLesson(lesson, example);
  return (
    <div className="mc-transfer">
      <strong>‘{song.name}’에 써 보기</strong>
      <p>원곡은 보관하고 사본에서 {description}.</p>
      <button className="mc-btn" onClick={() => onPractice(apply(song, part), stage, part)}>
        내 곡 사본으로 연습하기
      </button>
    </div>
  );
}
