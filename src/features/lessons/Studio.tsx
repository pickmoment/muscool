import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, Flag, Play, Square, FlaskConical } from 'lucide-react';
import type { Editor } from '../compose/Composer';
import { type Study, describeChange } from '../../music/journey';
import { planFor, type Scene } from '../../content/journeys';
import { barGrid, isDefaultMeter, type Meter } from '../../music/meter';
import {
  isTheme,
  numberThemes,
  partBars,
  partLabel,
  partRange,
  partStartBar,
  songBars,
  songLength,
  barNotes,
  type Song,
} from '../../music/song';
import { hasAudibleMaterial } from '../../music/arrangement';
import { Examples } from './Journeys';
const SceneLab = lazy(() => import('./SceneLab'));

type Props = {
  editor: Editor;
  study: Study;
  saveStudy: (study: Study, part?: number, stage?: number, keepPlaying?: boolean) => void;
  stage: number;
  children: ReactNode;
  tabs: ReactNode;
  finish: () => void;
  themesOnly: boolean;
  listenScope: '주제' | '구간' | null;
  listenWorkspace: () => void;
  selectStructurePart?: (part: number) => void;
  editMeasure: (absoluteBar: number) => void;
};

export default function Studio({
  editor,
  study,
  saveStudy,
  stage,
  children,
  tabs,
  finish,
  themesOnly,
  listenScope,
  listenWorkspace,
  selectStructurePart,
  editMeasure,
}: Props) {
  const { song, idx, bar, playing, playingBar, transport } = editor;
  const plan = planFor(study.course);
  const step = plan.steps[study.step];
  const [experiment, openExperiment] = useState(false);
  const { task, hint } = lessonInstructions(step, song.meter);
  const last = study.step === plan.steps.length - 1;
  const review = !!study.reviewOf && !last;
  const end = songLength(song);
  const size = barGrid(song.meter).steps;
  const sections = numberThemes(song.parts);
  const visibleSections = sections.flatMap((section, i) =>
    !themesOnly || isTheme(section) ? [{ section, i }] : [],
  );
  const marker = study.marker;
  const canMark = playing === 'all' && transport.step >= 0;
  const hasBoundary =
    ['contrast', 'vary', 'space', 'ending'].includes(step.topic) && song.parts.length > 1;
  const boundary =
    step.topic === 'space' ? Math.min(idx + 1, song.parts.length - 1) : Math.max(1, idx);
  const boundaryBar = partStartBar(song, boundary);

  const go = (n: number) => {
    const targetStep = plan.steps[n];
    if (n === study.step) {
      if (stage !== targetStep.stage) saveStudy({ ...study, bar }, idx, targetStep.stage);
      return;
    }
    let targetPart = idx;
    let targetBar = bar;
    if (targetStep.topic === 'answer') targetBar = 1;
    if (targetStep.topic === 'space') {
      targetPart = Math.min(idx, Math.max(0, song.parts.length - 2));
      targetBar = partBars(song.parts[targetPart]) - 1;
    }
    if (targetStep.topic === 'ending') {
      targetPart = song.parts.length - 1;
      targetBar = partBars(song.parts[targetPart]) - 1;
    }
    saveStudy({ ...study, step: n, bar: targetBar }, targetPart, targetStep.stage);
    window.scrollTo(0, 0);
  };
  const markHelp = () => {
    if (!study.helped.includes(step.topic)) {
      saveStudy({ ...study, helped: [...study.helped, step.topic] }, idx, stage, true);
    }
  };
  return (
    <div className="jr-studio">
      <nav className="jr-steps" aria-label="작품별 과정">
        {plan.steps.map((s, i) => (
          <button
            key={s.topic}
            aria-current={i === study.step ? 'step' : undefined}
            onClick={() => go(i)}
          >
            <span aria-hidden="true">{i + 1}</span>
            {s.label}
          </button>
        ))}
      </nav>
      <div className="jr-layout">
        <section className="jr-work" aria-labelledby="jr-step-title">
          <div className="mc-panel jr-editor">
            <header className="jr-instruction">
              <h2 id="jr-step-title">{review ? '혼자 해 보기' : step.title}</h2>
              <p className="jr-task">{review ? (study.independentTask ?? plan.review) : task}</p>
              <div className="jr-instruction-meta">
                <details
                  key={step.topic}
                  className="jr-theory"
                  onToggle={(e) => {
                    if (review && e.currentTarget.open) markHelp();
                  }}
                >
                  <summary>{step.term}</summary>
                  <p>{step.theory}</p>
                  <p>{hint}</p>
                </details>
                <div className="jr-playing-bar" role="status">
                  {playingBar !== null && (
                    <span>
                      <Play size={12} fill="currentColor" aria-hidden="true" />
                      {playingBar + 1}마디 재생 중
                    </span>
                  )}
                </div>
              </div>
            </header>
            {tabs}
            {song.parts.length > 1 && stage === 3 && (
              <div className="mc-chips jr-section-picker" role="group" aria-label="편집할 구간">
                {sections.map((section, i) => (
                  <button
                    key={i}
                    aria-pressed={i === idx}
                    onClick={() => saveStudy({ ...study, bar }, i)}
                  >
                    {partLabel(section)} · {partRange(song, i)}
                  </button>
                ))}
              </div>
            )}
            {children}
          </div>
          <div className="jr-next">
            <button className="mc-link" onClick={() => go(study.step - 1)} disabled={!study.step}>
              <ArrowLeft size={16} />
              이전
            </button>
            <button className="mc-listen" onClick={listenWorkspace}>
              {transport.playing ? (
                <Square size={14} fill="currentColor" />
              ) : (
                <Play size={14} fill="currentColor" />
              )}
              {transport.playing ? '멈추기' : listenScope ? listenScope + ' 듣기' : '내 곡 듣기'}
            </button>
            {last ? (
              song.finished ? (
                <a href="#lessons/projects" className="mc-primary">
                  다음 곡 고르기 <ArrowRight size={16} />
                </a>
              ) : (
                <button className="mc-primary" onClick={finish}>
                  <Check size={17} />곡 완성하기
                </button>
              )
            ) : (
              <button className="mc-primary" onClick={() => go(study.step + 1)}>
                다음 · {plan.steps[study.step + 1].label}
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        </section>
        <aside
          className="jr-guide"
          aria-label={themesOnly ? '주제와 비교 듣기' : '곡의 흐름과 비교 듣기'}
        >
          <div className="mc-line">
            <h3>{themesOnly ? '주제 목록' : '내 곡의 흐름'}</h3>
            <small>
              {themesOnly ? '주제 ' + visibleSections.length + '개' : songBars(song) + '마디'} ·{' '}
              {song.bpm} BPM
            </small>
          </div>
          <div className="jr-track">
            {visibleSections.map(({ section, i }) => (
              <button
                key={i}
                aria-pressed={idx === i}
                onClick={() => {
                  if (selectStructurePart) selectStructurePart(i);
                  else saveStudy({ ...study, bar }, i);
                }}
              >
                <span>
                  {partLabel(section)} · {partRange(song, i)}
                </span>
                <span className="jr-score" aria-hidden="true">
                  {Array.from({ length: partBars(section) }, (_, j) => (
                    <span
                      key={j}
                      className={playingBar === partStartBar(song, i) + j ? 'is-on' : ''}
                    >
                      {barNotes(section, j).map(({ i: note, midi, from, to }) => (
                        <i
                          key={note}
                          style={{
                            left: (from / size) * 100 + '%',
                            bottom: 4 + (midi - 60) * 1.6,
                            width: ((to - from) / size) * 100 + '%',
                          }}
                        />
                      ))}
                      {section.drums.kick
                        .slice(size * j, size * (j + 1))
                        .map((v, k) =>
                          v ? <em key={k} style={{ left: (k / size) * 100 + '%' }} /> : null,
                        )}
                    </span>
                  ))}
                </span>
              </button>
            ))}
          </div>
          {hasBoundary && !themesOnly && (
            <div className="jr-listen-row">
              <Listen
                editor={editor}
                id="boundary"
                label={boundaryBar + '–' + (boundaryBar + 1) + '마디 이어 듣기'}
                from={(boundaryBar - 1) * size}
                to={(boundaryBar + 1) * size}
              />
            </div>
          )}
          {last && (
            <div className="jr-listen-row">
              <button
                className="mc-btn"
                disabled={!canMark}
                onClick={() =>
                  saveStudy(
                    { ...study, marker: Math.floor(transport.step / size) },
                    idx,
                    stage,
                    true,
                  )
                }
              >
                <Flag size={15} />
                여기 표시
              </button>
              {marker !== undefined && marker * size < end && (
                <>
                  <Listen
                    editor={editor}
                    id="marked"
                    label={marker + 1 + '마디 앞뒤 듣기'}
                    from={Math.max(0, (marker - 1) * size)}
                    to={Math.min(end, (marker + 2) * size)}
                  />
                  <button
                    className="mc-link"
                    onClick={() => {
                      editMeasure(marker);
                      window.scrollTo(0, 0);
                    }}
                  >
                    여기 고치기
                  </button>
                </>
              )}
            </div>
          )}
          {visibleSections.length > 0 && (
            <Compare key={step.topic} editor={editor} scope={listenScope} />
          )}
          <button
            className="mc-btn jr-lab"
            onClick={() => {
              transport.stop();
              if (review) markHelp();
              openExperiment(true);
            }}
          >
            <FlaskConical size={16} />
            관련 원리 실험하기
          </button>
          {experiment && (
            <Suspense fallback={<p role="status">소리 실험실을 열고 있어요…</p>}>
              <SceneLab step={step} transport={transport} close={() => openExperiment(false)} />
            </Suspense>
          )}
          <details
            className="jr-more"
            key={'examples-' + step.topic}
            onToggle={(e) => {
              if (review && e.currentTarget.open) markHelp();
            }}
          >
            <summary>예시 들어보기</summary>
            <Examples step={step} transport={transport} />
          </details>
          {!review && (
            <details className="jr-more">
              <summary>한 번 더 바꿔 보기</summary>
              <p>{step.challenge}</p>
            </details>
          )}
        </aside>
      </div>
    </div>
  );
}

function lessonInstructions(step: Scene, meter?: Meter) {
  if (isDefaultMeter(meter)) return step;
  const { starts, beats, steps } = barGrid(meter);
  switch (step.topic) {
    case 'pulse': {
      const places = [...new Set([1, Math.floor(steps / 4) + 1, Math.floor((steps * 3) / 4) + 1])];
      return {
        task: `멜로디의 미 줄에서 ${places.join('·')}칸에 말의 음절을 놓아 보세요. ‘이 마디 듣기’로 소리 사이의 쉼을 들어보세요.`,
        hint: '막대 끝을 움직여 말의 길이를 표현해 보세요. 쉼을 더 살리고 싶으면 박자 설정에서 칸 수를 늘려 보세요.',
      };
    }
    case 'divide': {
      const between = starts.flatMap((start, i) =>
        beats[i] > 1 ? [start + Math.floor(beats[i] / 2) + 1] : [],
      );
      return {
        task: between.length
          ? `칫 줄의 ${between.join('·')}칸을 켜고 ‘이 마디 듣기’를 눌러 보세요. 칫이 촘촘해져도 빠르기는 같아요.`
          : '박자 설정에서 칸 수를 늘리고, 각 박의 시작과 다음 박 사이에 칫을 놓아 보세요.',
        hint: '쿵은 제자리에 두고 칫만 더해 보세요.',
      };
    }
    case 'sync': {
      const ahead = starts.find((start, i) => start > 0 && beats[i - 1] > 1);
      return {
        task: ahead
          ? `쿵을 ${ahead + 1}칸에 놓고 들어보세요. 이번에는 그 칸을 끄고 바로 앞 ${ahead}칸에 켜세요.`
          : '둘째 마디의 첫 쿵을 들어보세요. 그 쿵을 끄고 첫째 마디 마지막 칸에 놓아 두 마디를 다시 들어보세요.',
        hint: '다른 소리는 제자리에 두고 쿵만 앞당기면 변화를 듣기 쉬워요.',
      };
    }
    case 'space': {
      const first = (starts.at(-1) ?? 0) + 1;
      const range = first === steps ? first : `${first}~${steps}`;
      return {
        task: `곡 구성에서 앞 구간을 골라 ‘음 바꾸기’를 누르세요. 마지막 마디의 드럼 줄에서 ${range}칸을 비워 보세요.`,
        hint: '마지막 박의 드럼이 비어도 다음 마디 첫 박까지 시간은 이어져요.',
      };
    }
    default:
      return step;
  }
}

function Listen({
  editor,
  id,
  label,
  song = editor.song,
  from,
  to,
}: {
  editor: Editor;
  id: string;
  label: string;
  song?: Song;
  from: number;
  to: number;
}) {
  const active = editor.playing === id;
  return (
    <button className="mc-btn" onClick={() => editor.play(id, song, from, to)}>
      {active ? <Square size={14} /> : <Play size={14} />}
      {active ? '정지' : label}
    </button>
  );
}

function Compare({ editor, scope }: { editor: Editor; scope: Props['listenScope'] }) {
  const { song, idx, offset, part, bar } = editor;
  const [before] = useState(song);
  const size = barGrid(song.meter).steps;
  const sameMeter =
    before.meter?.signature === song.meter?.signature &&
    before.meter?.division === song.meter?.division;
  const changed = useMemo(
    () =>
      !sameMeter ||
      JSON.stringify(before.parts) !== JSON.stringify(song.parts) ||
      before.bpm !== song.bpm,
    [song.parts, song.bpm, before, sameMeter],
  );
  if (!changed) return null;
  const theme = numberThemes(song.parts)[idx].theme;
  const originalIndex =
    scope === '주제'
      ? numberThemes(before.parts).findIndex((item) => isTheme(item) && item.theme === theme)
      : idx;
  const original = before.parts[originalIndex];
  const sameSections =
    before.parts.length === song.parts.length &&
    before.parts.every((p, i) => partBars(p) === partBars(song.parts[i]));
  const whole = !scope && (!sameSections || !sameMeter || before.bpm !== song.bpm);
  const from = whole ? 0 : offset;
  const beforeSize = barGrid(before.meter).steps;
  const beforeFrom = whole || !original ? 0 : partStartBar(before, originalIndex) * beforeSize;
  const beforeEnd = whole
    ? songLength(before)
    : beforeFrom + (original ? partBars(original) * beforeSize : 0);
  const afterEnd = whole ? songLength(song) : offset + partBars(part) * size;
  const wasAudible = whole
    ? before.parts.some(hasAudibleMaterial)
    : !!original && hasAudibleMaterial(original);
  const feedback = !sameMeter
    ? '곡의 박자나 칸 나누기가 바뀌었어요.'
    : original && partBars(original) === partBars(part)
      ? describeChange(original, part, bar, barGrid(song.meter).starts)
      : whole
        ? '구간이 바뀌었어요.'
        : '';
  return (
    <div className="jr-ab">
      <h3>{whole ? '전체 곡 비교' : partRange(song, idx) + ' 비교'}</h3>
      {feedback && <p>{feedback}</p>}
      <div className="jr-examples">
        {wasAudible ? (
          <Listen
            editor={editor}
            id="before"
            label="수정 전"
            song={before}
            from={beforeFrom}
            to={beforeEnd}
          />
        ) : (
          <small>수정 전에는 비어 있었어요.</small>
        )}
        <Listen editor={editor} id="after" label="수정 후" from={from} to={afterEnd} />
      </div>
    </div>
  );
}
