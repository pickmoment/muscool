import { lazy, memo, Suspense, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  ChartSpline,
  ChevronDown,
  Dices,
  Drum,
  FileMusic,
  FilePlus2,
  Guitar,
  Layers3,
  LayoutPanelTop,
  Mic,
  Music2,
  Piano,
  Shapes,
} from 'lucide-react';
import type { Work } from '../../storage/database';
import type { Transport } from '../../audio/useTransport';
import type { Song } from '../../music/song';
import MelodyStart from './start/MelodyStart';
import type { StartProps } from './start/Controls';
import './launcher.css';

const MotifStart = lazy(() => import('./MotifStart'));
const HarmonyStart = lazy(() => import('./start/HarmonyStart'));
const BeatStart = lazy(() => import('./start/BeatStart'));
const PlanStart = lazy(() => import('./start/PlanStart'));
const EnsembleStart = lazy(() => import('./start/EnsembleStart'));
const TemplateStart = lazy(() => import('./start/TemplateStart'));
const OtherStarts = lazy(() => import('./start/OtherStarts'));

const methods = {
  melody: ['멜로디', Piano, '건반을 눌러 가락을 차례로 입력하세요.'],
  hum: ['허밍', Mic, '목소리로 떠오른 가락을 담으세요.'],
  motif: ['모티프', Music2, '짧은 동기를 만들고 다음 마디로 발전시켜 보세요.'],
  chords: ['코드 진행', Layers3, '화음을 고르고 선율은 나중에 얹으세요.'],
  rhythm: ['리듬', Drum, '칸을 눌러 나만의 드럼 패턴을 만드세요.'],
  bass: ['베이스라인', Guitar, '한 마디를 여덟 칸으로 나눠 저음의 움직임을 정하세요.'],
  form: ['곡 형식', LayoutPanelTop, '구간의 순서와 길이를 먼저 정하세요.'],
  energy: ['에너지 곡선', ChartSpline, '점을 위아래로 움직여 구간마다 힘을 줄 곳을 정하세요.'],
  ensemble: ['악기 편성', AudioLines, '파트별 소리를 고르고 어울림을 들어 보세요.'],
  random: ['무작위 생성', Dices, '여러 가락을 비교하고 마음에 드는 곡을 고르세요.'],
  free: ['자유 작곡', FilePlus2, '빈 마디에서 원하는 요소부터 편집하세요.'],
  template: ['템플릿', Shapes, '예시 주제에 장르와 형식을 조합해 보세요.'],
} as const;
type Method = keyof typeof methods;
const quick: Method[] = ['melody', 'hum', 'rhythm', 'template'];
const groups: { title: string; ids: Method[] }[] = [
  { title: '어떤 아이디어가 있나요?', ids: quick },
  { title: '음과 리듬', ids: ['motif', 'chords', 'bass'] },
  { title: '구성과 소리', ids: ['form', 'energy', 'ensemble'] },
  { title: '다른 시작', ids: ['free', 'random'] },
];
const Panel = memo(
  function Panel({ id, transport, start }: StartProps & { id: Method; active: boolean }) {
    const props = { transport, start };
    switch (id) {
      case 'melody':
        return <MelodyStart {...props} />;
      case 'chords':
        return <HarmonyStart {...props} />;
      case 'motif':
        return <MotifStart {...props} />;
      case 'rhythm':
      case 'bass':
        return <BeatStart {...props} bass={id === 'bass'} />;
      case 'form':
      case 'energy':
        return <PlanStart {...props} energy={id === 'energy'} />;
      case 'ensemble':
        return <EnsembleStart {...props} />;
      case 'template':
        return <TemplateStart {...props} />;
      default:
        return <OtherStarts mode={id} {...props} />;
    }
  },
  (prev, next) => !prev.active && !next.active,
);

type Props = {
  transport: Transport;
  create: (song: Song, free?: boolean, editorTab?: Work['editorTab']) => void;
  active?: Work;
};
export default function Launcher({ transport, create, active }: Props) {
  const [method, setMethod] = useState<Method>('melody');
  const [expanded, setExpanded] = useState(false);
  const [help, setHelp] = useState(true);
  const [visited, setVisited] = useState<Method[]>(['melody']);
  const [title, , hint] = methods[method];
  const start: StartProps['start'] = (song, tab) =>
    create({ ...song, updatedAt: Date.now() }, !help || !quick.includes(method), tab);
  return (
    <div className="sk-home">
      <div className="sk-title">
        <h1>새 곡 스케치</h1>
        {active && (
          <a href={'#edit/' + active.song.id}>
            <FileMusic size={16} />
            <strong>{active.song.name}</strong> 이어서 작업 <ArrowRight size={16} />
          </a>
        )}
      </div>
      <div className="seed-layout">
        <div className="seed-menu" role="group" aria-label="곡의 출발점">
          {groups.slice(0, expanded ? groups.length : 1).map((group) => (
            <section key={group.title}>
              <h2>{group.title}</h2>
              <div>
                {group.ids.map((id) => {
                  const [name, Icon] = methods[id];
                  return (
                    <button
                      key={id}
                      aria-pressed={method === id}
                      onClick={() => {
                        if (method === id) return;
                        transport.stop();
                        setMethod(id);
                        if (!visited.includes(id)) setVisited([...visited, id]);
                      }}
                    >
                      <Icon size={18} />
                      {name}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          <button
            className="seed-more"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? '간단히 보기' : '다른 시작 방법 8가지'}
            <ChevronDown size={16} />
          </button>
          {quick.includes(method) && (
            <label className="seed-guide">
              <input type="checkbox" checked={help} onChange={(e) => setHelp(e.target.checked)} />
              다음 마디를 만드는 방법 안내
            </label>
          )}
        </div>
        <section className="seed-board" aria-label={title + ' 시작'}>
          <header>
            <div className="seed-record" aria-hidden="true" />
            <h2>{title}</h2>
            <p>{hint}</p>
          </header>
          {visited.map((id) => (
            <div hidden={id !== method} key={id} className="seed-body">
              <Suspense fallback={<p role="status">준비하고 있어요…</p>}>
                <Panel active={id === method} id={id} transport={transport} start={start} />
              </Suspense>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
