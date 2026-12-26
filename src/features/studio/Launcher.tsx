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
  Flower2,
  Guitar,
  Layers3,
  LayoutPanelTop,
  Mic,
  Music2,
  Piano,
  Shapes,
} from 'lucide-react';
import type { Progress, Work } from '../../storage/database';
import type { Transport } from '../../audio/useTransport';
import { isCourseWork } from '../../music/lessonTransfer';
import { isTheme, partBars, partStartBar, type Song } from '../../music/song';
import MelodyStart from './start/MelodyStart';
import type { StartProps } from './start/Controls';
import { courseLesson, lessonStageLabel, workHref } from './workEntry';
import './launcher.css';
import './start/studio-start.css';

const MotifStart = lazy(() => import('./MotifStart'));
const HarmonyStart = lazy(() => import('./start/HarmonyStart'));
const BeatStart = lazy(() => import('./start/BeatStart'));
const PlanStart = lazy(() => import('./start/PlanStart'));
const EnsembleStart = lazy(() => import('./start/EnsembleStart'));
const MeditationStart = lazy(() => import('./start/MeditationStart'));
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
  meditation: ['명상 음악', Flower2, '느린 화음 위에 가락과 자연음을 얹어 보세요.'],
  random: ['무작위 생성', Dices, '여러 가락을 비교하고 마음에 드는 곡을 고르세요.'],
  free: ['자유 작곡', FilePlus2, '빈 마디에서 원하는 요소부터 편집하세요.'],
  template: ['템플릿', Shapes, '예시 주제에 장르와 형식을 조합해 보세요.'],
} as const;
type Method = keyof typeof methods;
const quick: Method[] = ['melody', 'hum', 'rhythm', 'template', 'meditation'];
const groups: { title: string; ids: Method[] }[] = [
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
      case 'meditation':
        return <MeditationStart {...props} />;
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
  progress?: Progress;
};

function lastLocation(work: Work, progress?: Progress) {
  if (isCourseWork(work)) {
    const lesson = courseLesson(work, progress);
    const stage = work.song.finished ? 4 : (progress?.focus?.stage ?? 3);
    return `${lesson.title} · ${lessonStageLabel(stage)}`;
  }
  const { stage, part, editorSection, editorTab, editorBar, study } = work;
  const { song } = work;
  const parts = stage < 2 ? (song.themes ?? song.parts.filter(isTheme)) : song.parts;
  const index = Math.min(Math.max(0, part), Math.max(0, parts.length - 1));
  const selected = parts[index] ?? song.parts[0];
  const localBar = Math.min(study?.bar ?? editorBar ?? 0, partBars(selected) - 1);
  const bar = (stage < 2 ? localBar : partStartBar(song, index) + localBar) + 1;
  if (stage < 2 || (stage === 2 && editorSection)) {
    const location = stage < 2 ? `원본 주제 ${index + 1}` : '곡 마디 편집';
    const tab = editorTab === '리듬' ? '드럼' : editorTab;
    return [location, `${bar}마디`, tab].filter(Boolean).join(' · ');
  }
  if (stage === 2) return `곡 구성 · ${bar}마디`;
  return `믹스 · ${bar}마디`;
}

export default function Launcher({ transport, create, active, progress }: Props) {
  const [method, setMethod] = useState<Method>('melody');
  const [expanded, setExpanded] = useState(false);
  const [help, setHelp] = useState(true);
  const [visited, setVisited] = useState<Method[]>(['melody']);
  const [title, , hint] = methods[method];
  const start: StartProps['start'] = (song, tab) =>
    create({ ...song, updatedAt: Date.now() }, !help || !quick.includes(method), tab);
  const methodButton = (id: Method) => {
    const [name, Icon] = methods[id];
    return (
      <button
        key={id}
        aria-pressed={method === id}
        aria-controls="seed-board"
        onClick={() => {
          if (method === id) return;
          transport.stop();
          setMethod(id);
          setVisited((current) => (current.includes(id) ? current : [...current, id]));
        }}
      >
        <Icon size={17} aria-hidden="true" />
        {name}
      </button>
    );
  };
  return (
    <div className="sk-home">
      <div className="sk-title">
        <h1>새 곡</h1>
        {active && (
          <div className="seed-resume">
            <FileMusic size={18} aria-hidden="true" />
            <span>
              <strong>{active.song.name}</strong>
              <small>{lastLocation(active, progress)}</small>
            </span>
            <a href={workHref(active)} aria-label={`${active.song.name} 이어하기`}>
              이어하기 <ArrowRight size={15} aria-hidden="true" />
            </a>
          </div>
        )}
      </div>
      <div className="seed-layout">
        <div className="seed-menu" role="group" aria-label="곡의 출발점">
          <div className="seed-quick">{quick.map(methodButton)}</div>
          <button
            className="seed-more"
            aria-expanded={expanded}
            aria-controls="seed-other-methods"
            onClick={() => setExpanded((open) => !open)}
          >
            <span>다른 시작 방법 8가지</span>
            {!expanded && !quick.includes(method) && <strong>{title}</strong>}
            <ChevronDown size={16} aria-hidden="true" />
          </button>
          <div id="seed-other-methods" className="seed-other-methods" hidden={!expanded}>
            {groups.map(({ title, ids }) => (
              <section key={title}>
                <h2>{title}</h2>
                <div>{ids.map(methodButton)}</div>
              </section>
            ))}
          </div>
          {quick.includes(method) && (
            <label className="seed-guide">
              <input type="checkbox" checked={help} onChange={(e) => setHelp(e.target.checked)} />
              다음 마디를 만드는 방법 안내
            </label>
          )}
        </div>
        <section className="seed-board" id="seed-board" aria-labelledby="seed-heading">
          <header className="seed-board-head">
            <h2 id="seed-heading">{title}</h2>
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
