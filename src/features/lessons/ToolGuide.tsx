import { ArrowLeft } from 'lucide-react';
import { insights } from '../../content/insights';
import { lessons } from '../../content/lessons';

export default function ToolGuide({ id }: { id: string }) {
  const lesson = lessons.find((l) => l.id === id);
  if (!lesson) return null;
  const { path, tip } = insights[id];
  return (
    <section className="mc-graduate">
      <div className="mc-line">
        <b>{path}</b>
        <a className="mc-link" href={'#lessons/' + id}>
          <ArrowLeft size={15} />
          수업으로 돌아가기
        </a>
      </div>
      <p>{tip}</p>
    </section>
  );
}
