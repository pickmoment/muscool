import { type ReactNode, lazy, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import SongTools from '../studio/SongTools';
import type { PlaybackPart } from '../../audio/playbackLevels';
import { planFor } from '../../content/journeys';

import {
  ArrowLeft,
  Lightbulb,
  Check,
  Download,
  Undo2,
  Redo2,
  Save,
  Pencil,
  Plus,
  BookOpen,
} from 'lucide-react';
import { editBarVersions, type BarEdit, type BarUndo } from '../../music/barHistory';
import type { BarVersion } from '../../music/barVersions';
import type { Work } from '../../storage/database';
import type { Transport } from '../../audio/useTransport';
import {
  barPosition,
  isTheme,
  maxSongBars,
  numberThemes,
  partBars,
  partLabel,
  partRange,
  partStartBar,
  placeTheme,
  removePlacement,
  songBars,
  changeMeter,
  songDuration,
  songLength,
  arrange,
  roles,
  themeWorkspace,
  withThemeLibrary,
} from '../../music/song';
import {
  barGrid,
  defaultMeter,
  divisions,
  signatures,
  type Division,
  type Meter,
  type Signature,
} from '../../music/meter';
import type { Song, Part, Role } from '../../music/song';
import { editorRange, loopSpan, type BarSpan } from '../../music/editorPlayback';
import { useLatest } from './useLivePreview';
import { audibleRange } from '../../music/sounding';
import { backup } from '../../shared/files';
import { rekey } from '../../music/development';
import Finish from './Finish';
import TransportBar, { type ListenTarget } from './TransportBar';
import './project.css';
import { Modal } from '../../shared/Modal';
import MeasureEditor from './MeasureEditor';
import Coach from './Coach';
import { RecentComparison, SongTimeline } from './CompositionListening';
import ThemeActions from './ThemeActions';
import SectionTransition from './SectionTransition';

const Studio = lazy(() => import('../lessons/Studio'));
const ToolGuide = lazy(() => import('../lessons/ToolGuide'));
const Workspace = lazy(() => import('../studio/Workspace'));
type Props = {
  menu?: ReactNode;
  studying?: boolean;
  guide?: string;
  work: Work;
  save: (w: Work) => void;
  status: string;
  transport: Transport;
  notify: (s: string) => void;
};
type LoopPreview = { score: Song; start: number; end: number; loop?: boolean };

export type Editor = {
  previewCandidate?: (draft: LoopPreview | null) => void;
  activeLoop?: { span: BarSpan; preview: (value: LoopPreview | null) => void };
  song: Song;
  part: Part;
  idx: number;
  offset: number;
  free: boolean;
  bar: number;
  selectBar: (bar: number) => void;
  transport: Transport;
  edit: (fn: (part: Part) => void, preview?: number) => void;
  play: (
    id: string,
    s?: Song,
    start?: number,
    end?: number,
    loop?: boolean,
    solo?: PlaybackPart,
  ) => void;
  playing: string;
  playingBar: number | null;
  change: (
    s: Song,
    part?: number,
    bar?: number,
    options?: { keepFinished?: boolean; barEdit?: BarEdit },
  ) => void;
  notify: Props['notify'];
};
const stages = [
  [0, '주제 보관함'],
  [2, '곡 구성'],
  [3, '믹스와 출력'],
] as const;
const emptyHistory: { song: Song; part: number; bar: number; stage: number; barUndo?: BarUndo }[] =
  [];
export default function Composer({
  menu,
  studying,
  guide,
  work,
  save,
  status,
  transport,
  notify,
}: Props) {
  const { stage, free, versions } = work;
  const themesOnly = stage < 2;
  const storedSong = useMemo(
    () =>
      stage >= 2 || work.song.parts.some((part) => !isTheme(part))
        ? withThemeLibrary(work.song)
        : work.song,
    [work.song, stage],
  );
  const song = useMemo(
    () => (themesOnly ? themeWorkspace(storedSong) : storedSong),
    [storedSong, themesOnly],
  );
  const meter = song.meter ?? defaultMeter;
  const barSteps = barGrid(meter).steps;
  const namedParts = numberThemes(song.parts);
  const themeIndexes = namedParts.flatMap((part, i) => (isTheme(part) ? [i] : []));
  const visibleParts = namedParts.flatMap((part, i) =>
    !themesOnly || isTheme(part) ? [{ part, i }] : [],
  );
  const totalBars = songBars(song);
  const study = studying ? work.study : undefined;
  const advanced = study?.course === 'solo' || study?.course === 'window';
  const lead = study?.intention?.lead;
  const firstTab =
    lead === '드럼' ? '리듬' : lead === '베이스' || lead === '화음' ? lead : '멜로디';
  const initialPart = Math.min(work.part, song.parts.length - 1);
  const [past, setPast] = useState(emptyHistory),
    [future, setFuture] = useState(emptyHistory);
  const [selectedBar, setSelectedBar] = useState(
      partStartBar(song, initialPart) +
        Math.min(study?.bar ?? work.editorBar ?? 0, partBars(song.parts[initialPart]) - 1),
    ),
    [loop, setLoop] = useState(false);
  const [selection, setSelection] = useState<BarSpan>();
  // A modal can audition an unsaved score on the running bar loop.
  const auditionRef = useRef<LoopPreview | null>(null);
  const previewLoop = useCallback((value: LoopPreview | null) => {
    auditionRef.current = value;
  }, []);
  const [comparingBar, setComparingBar] = useState(false);
  const [dialog, show] = useState<'name' | 'finish' | 'history' | null>(null),
    [name, setName] = useState('');
  const sectionEditor = stage === 2 && !!work.editorSection;
  const [editTarget, setEditTarget] = useState<ListenTarget>('range');
  const [songTarget, setSongTarget] = useState<ListenTarget>('all');
  const [repeatRange, setRepeatRange] = useState(true);
  const [exportRequested, requestExport] = useState(false);
  useEffect(() => {
    if (!exportRequested || stage !== 3) return;
    document.getElementById('mix-export')?.focus();
    requestExport(false);
  }, [exportRequested, stage]);
  const candidateRef = useRef<LoopPreview | null>(null);
  const [candidateSpan, setCandidateSpan] = useState<BarSpan>();
  const listenScope = themesOnly ? '주제' : sectionEditor ? '구간' : null;
  const playing = transport.playingId;
  const target = listenScope ? editTarget : songTarget;
  const songPlayback = useRef('');
  const [pinned, setPinned] = useState(false);
  const playingBar =
    playing &&
    playing === songPlayback.current &&
    transport.step >= 0 &&
    !(playing === 'bar-loop' && comparingBar)
      ? Math.floor(transport.step / barSteps)
      : null;
  const followBar =
    !study ||
    pinned ||
    stage === 3 ||
    playing === 'bar-loop' ||
    playing.startsWith('timeline-') ||
    playing.startsWith('compare-')
      ? null
      : playingBar;
  const requestedBar = Math.min(followBar ?? selectedBar, totalBars - 1);
  const { idx, bar, start: sectionStart } = barPosition(song, requestedBar)!;
  const visibleBar = sectionStart + bar;
  const part = song.parts[idx];
  const snapshot = { song: storedSong, part: idx, bar, stage };
  const previousEdit = past.at(-1);
  // Avoid comparing the complete score again on every playback tick.
  const comparison = useMemo(() => {
    if (!previousEdit || previousEdit.stage < 2 !== themesOnly) return undefined;
    return themesOnly ? themeWorkspace(previousEdit.song) : previousEdit.song;
  }, [previousEdit, themesOnly]);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const sectionSteps = barSteps * partBars(part);
  const offset = sectionStart * barSteps;
  const bassSolo = useMemo(() => {
    const parts = [...song.parts];
    parts[idx] = {
      ...part,
      texture: undefined,
      energy: 100,
      dropout: false,
      volumes: { ...part.volumes, bass: part.volumes.bass || 0.65 },
    };
    return { ...song, parts };
  }, [song, idx, part]);
  const span = loopSpan(
    selection?.first ?? visibleBar,
    selection?.last ?? visibleBar + 1,
    totalBars,
  );
  const latest = useLatest({ song, idx, bar, loop, bassSolo, span, repeatRange });
  // Keep the same grid mounted while dragging a note across a playback boundary.
  const pinMeasure = () => {
    if (followBar === null) return;
    setSelectedBar(visibleBar);
    setPinned(true);
  };
  useEffect(() => {
    if (followBar !== null && followBar === visibleBar) setSelectedBar(followBar);
  }, [followBar, visibleBar]);

  const startPlayback: Editor['play'] = (
    id,
    s = song,
    start = offset,
    end = offset + sectionSteps,
    repeat = false,
    solo,
  ) => {
    setPinned(false);
    const live =
      id === 'sample' ||
      id === 'bass-solo' ||
      (s === song && !id.startsWith('compare-') && !id.startsWith('coach'));
    songPlayback.current = live || s === song || id.startsWith('measure-candidate-') ? id : '';
    const liveMix = stage === 3 && s === song && !id.startsWith('compare-');
    const audition =
      id === 'bar-loop' ||
      id === 'candidate-preview' ||
      id.startsWith('timeline-') ||
      id.startsWith('compare-');
    const draft = () =>
      id === 'candidate-preview'
        ? candidateRef.current
        : id === 'bar-loop'
          ? (candidateRef.current ?? auditionRef.current)
          : null;
    const liveRange = () => {
      const preview = draft();
      return preview
        ? { start: preview.start, end: preview.end, loop: preview.loop ?? true }
        : {
            ...editorRange(id, start / barSteps, end / barSteps, latest.current),
            ...(id === 'bar-loop' && !study && { loop: latest.current.repeatRange }),
            solo,
          };
    };
    const currentScore = () =>
      draft()?.score ?? (id === 'bass-solo' ? latest.current.bassSolo : latest.current.song);
    void transport.start(
      live ? currentScore : s,
      {
        ...(live ? { ...liveRange(), liveRange } : { start, end, loop: repeat, solo }),
        liveMix,
        audition,
      },
      undefined,
      id,
    );
  };
  const play: Editor['play'] = (id, ...args) => {
    if (playing === id && id !== 'sample') transport.stop();
    else startPlayback(id, ...args);
  };
  // A and B share one audio clock, including when auditioning inside an existing loop.
  const player = useLatest({ playing, startPlayback, stop: transport.stop });
  const previewCandidate = useCallback(
    (draft: LoopPreview | null) => {
      const current = player.current;
      candidateRef.current = draft;
      if (!draft) {
        setCandidateSpan(undefined);
        if (current.playing === 'candidate-preview') current.stop();
        return;
      }
      const size = barGrid(draft.score.meter).steps;
      setCandidateSpan({
        first: Math.floor(draft.start / size),
        last: Math.ceil(draft.end / size) - 1,
      });
      if (current.playing !== 'bar-loop' && current.playing !== 'candidate-preview')
        current.startPlayback('candidate-preview');
    },
    [player],
  );
  const update = (patch: Partial<Work>, nextBar = bar) => {
    const nextStage = patch.stage ?? stage;
    if (nextStage < 2 !== themesOnly) setSelection(undefined);
    if (nextStage !== stage || (patch.study && patch.study.step !== study?.step)) transport.stop();
    else if (transport.playing) setPinned(true);
    const draft = patch.song ?? { ...storedSong, updatedAt: Date.now() };
    const nextSong =
      nextStage >= 2 || draft.parts.some((part) => !isTheme(part))
        ? withThemeLibrary(draft)
        : draft;
    const workspace = nextStage < 2 ? themeWorkspace(nextSong) : nextSong;
    const nextPart = Math.min(patch.part ?? idx, workspace.parts.length - 1);
    const nextStudy = patch.study ?? work.study;
    const barInPart = Math.min(nextBar, partBars(workspace.parts[nextPart]) - 1);
    setSelectedBar(partStartBar(workspace, nextPart) + barInPart);
    save({
      ...work,
      ...patch,
      editorSection: nextStage === 2 && (patch.editorSection ?? sectionEditor),
      part: nextPart,
      editorBar: barInPart,
      study: study && nextStudy ? { ...nextStudy, bar: barInPart } : nextStudy,
      song: nextSong,
    });
  };
  const remember = (barUndo?: BarUndo) => {
    setPast((history) => [...history.slice(-39), { ...snapshot, barUndo }]);
    setFuture([]);
  };
  const change: Editor['change'] = (
    next,
    part = idx,
    nextBar = bar,
    { keepFinished = false, barEdit } = {},
  ) => {
    let parts = numberThemes(next.parts);
    let draft = { ...next, parts, finished: keepFinished && next.finished };
    if (themesOnly && storedSong.themes) {
      const nextMeter = next.meter ?? defaultMeter;
      const meterChanged =
        nextMeter.signature !== meter.signature || nextMeter.division !== meter.division;
      const keyChanged =
        (next.tonic ?? 0) !== (storedSong.tonic ?? 0) || !!next.minor !== !!storedSong.minor;
      const arrangement = meterChanged
        ? changeMeter({ ...storedSong, themes: undefined }, nextMeter)
        : keyChanged
          ? rekey({ ...storedSong, themes: undefined }, next.tonic ?? 0, !!next.minor)
          : storedSong;
      if (!arrangement) {
        notify('곡 구성의 소리가 새 박자의 칸에 다 들어가지 않아요.');
        return;
      }
      if (parts.length > song.parts.length) {
        const added = parts[parts.length - 1];
        const highestPlaced = Math.max(0, ...storedSong.parts.map((part) => part.theme ?? 0));
        if ((added.theme ?? 0) <= highestPlaced)
          parts = [...parts.slice(0, -1), { ...added, theme: highestPlaced + 1 }];
      }
      draft = {
        ...draft,
        parts: arrangement.parts,
        themes: parts,
        finished:
          !meterChanged && !keyChanged && next.bpm === storedSong.bpm && storedSong.finished,
      };
    }
    const revision =
      barEdit &&
      editBarVersions(work.barVersions, barEdit, themesOnly ? 'theme' : 'song', meter, selection);
    remember(revision?.inverse);
    if (barEdit?.kind === 'insert')
      setSelection({ first: barEdit.position - 1, last: barEdit.position });
    update(
      {
        ...(revision && { barVersions: revision.versions }),
        song: { ...draft, updatedAt: Date.now() },
        part,
      },
      nextBar,
    );
  };
  const setVolume = (layer: keyof Part['volumes'], volume: number) => {
    transport.setSectionVolume(idx, layer, volume);
    if (part.volumes[layer] === volume) return;
    const parts = [...song.parts];
    parts[idx] = { ...part, volumes: { ...part.volumes, [layer]: volume } };
    remember();
    save({
      ...work,
      part: idx,
      song: { ...song, parts, finished: false, updatedAt: Date.now() },
    });
  };
  const edit: Editor['edit'] = (fn, preview) => {
    const next = structuredClone(song);
    fn(next.parts[idx]);
    change(next);
    if (preview !== undefined && !transport.playing)
      play('sample', next, offset + preview * barSteps, offset + (preview + 1) * barSteps);
  };
  const undo = (redo = false) => {
    const source = redo ? future : past,
      target = source.at(-1);
    if (!target) return;
    const shift = target.barUndo;
    const revision =
      shift && editBarVersions(work.barVersions, shift, shift.scope, meter, selection);
    const other = { ...snapshot, barUndo: revision?.inverse };
    if (shift) setSelection(shift.selection);
    if (redo) {
      setPast([...past, other]);
      setFuture(future.slice(0, -1));
    } else {
      setPast(past.slice(0, -1));
      setFuture([...future, other]);
    }
    const restoredStage = target.stage < 2 === themesOnly ? stage : target.stage;
    update(
      {
        stage: restoredStage,
        part: target.part,
        ...(revision && { barVersions: revision.versions }),
        song: { ...target.song, updatedAt: Date.now() },
      },
      target.bar,
    );
  };
  const selectMeasure = (absoluteBar: number) => {
    const position = barPosition(song, absoluteBar);
    if (!position || (sectionEditor && position.idx !== idx)) return;
    if (study || position.idx !== idx) update({ part: position.idx }, position.bar);
    else {
      setPinned(true);
      setSelectedBar(absoluteBar);
      save({ ...work, part: idx, editorBar: position.bar });
    }
  };
  const selectBar = (n: number) => selectMeasure(sectionStart + n);
  const editMeasure = (absoluteBar: number) => {
    const position = barPosition(song, absoluteBar);
    if (!position) return;
    update(
      { stage: themesOnly ? 0 : 2, editorSection: !themesOnly, part: position.idx },
      position.bar,
    );
  };
  const move = (n: number) => {
    if (n === 2 && sectionEditor) {
      transport.stop();
      update({ editorSection: false });
      return;
    }
    if (n === stage || (n === 0 && stage === 1)) return;
    const nextSong = withThemeLibrary(storedSong);
    const targetParts = n < 2 ? themeWorkspace(nextSong).parts : nextSong.parts;
    const switching = n < 2 !== themesOnly;
    const matching = numberThemes(targetParts).findIndex(
      (part) => part.theme === namedParts[idx].theme,
    );
    const target = switching ? Math.max(0, matching) : idx;
    update({ stage: n, song: nextSong, part: target }, switching ? 0 : bar);
    if (!study) window.scrollTo(0, 0);
  };
  const open = (kind: NonNullable<typeof dialog>) => {
    transport.stop();
    setName(song.name);
    show(kind);
  };
  const editor: Editor = {
    previewCandidate: study ? undefined : previewCandidate,
    activeLoop: playing === 'bar-loop' ? { span, preview: previewLoop } : undefined,
    song,
    part,
    idx,
    bar,
    selectBar,
    free: study ? true : free,
    offset,
    transport,
    edit,
    change,
    play,
    playing,
    playingBar,
    notify,
  };
  const barLoop = {
    span,
    highlight: !study && target === 'range' && repeatRange ? span : undefined,
    totalBars,
    active: playing === 'bar-loop',
    select: setSelection,
    toggle: () => {
      setSelection(span);
      play('bar-loop');
    },
  };
  const finish = () => {
    if (!audibleRange(song, 0, songLength(song))) {
      notify('들리는 소리를 하나 이상 넣어주세요.');
      return;
    }
    open('finish');
  };
  const confirm = () => {
    if (!name.trim()) return;
    const next = {
      ...storedSong,
      name: name.trim(),
      updatedAt: Date.now(),
      finished: dialog === 'finish' || storedSong.finished,
    };
    update({
      song: next,
      ...(dialog === 'finish' && work.study
        ? { study: { ...work.study, completedAt: work.study.completedAt ?? Date.now() } }
        : {}),
      versions: dialog === 'finish' ? [next, ...versions].slice(0, 10) : versions,
    });
    show(null);
    if (dialog === 'finish') notify('완성한 곡과 이 버전을 내 음악에 담았어요.');
  };
  const full = () => {
    const score = themesOnly ? storedSong : song;
    play('all', score, 0, songLength(score), loop);
  };
  const selectStructurePart = (part: number) => {
    if (!study) {
      update({ part }, 0);
      return;
    }
    if (playing !== 'all') {
      update({ part });
      return;
    }
    update({ part }, 0);
    startPlayback('all', song, partStartBar(song, part) * barSteps, songLength(song), loop);
  };
  const listenWorkspace = () => {
    if (transport.playing) {
      transport.stop();
    } else if (candidateRef.current) {
      startPlayback('candidate-preview');
    } else if (!study && target === 'range') {
      barLoop.toggle();
    } else if (!study && target === 'measure') {
      play('measure', song, visibleBar * barSteps, (visibleBar + 1) * barSteps, loop);
    } else if (study ? !listenScope : target === 'all') {
      if (audibleRange(song, 0, songLength(song))) play('all', song, 0, songLength(song), loop);
      else notify('편집기에서 소리를 하나 놓고 다시 들어보세요.');
    } else if (
      (!themesOnly || themeIndexes.length > 0) &&
      audibleRange(song, offset, offset + sectionSteps)
    ) {
      play('section', song, offset, offset + sectionSteps, loop);
    } else {
      notify(
        themesOnly
          ? '주제에 소리를 하나 놓고 다시 들어보세요.'
          : '구간에 소리를 하나 놓고 다시 들어보세요.',
      );
    }
  };
  const undoRef = useLatest(undo);
  const keyRef = useRef(listenWorkspace);
  keyRef.current = listenWorkspace;
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.isComposing || document.querySelector('[aria-modal="true"]')) return;
      if (
        !study &&
        !dialog &&
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        e.code === 'KeyZ' &&
        !(e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')
      ) {
        e.preventDefault();
        undoRef.current(e.shiftKey);
        return;
      }
      if (
        dialog ||
        e.repeat ||
        (e.target as HTMLElement).closest(
          'button,input,select,textarea,a,summary,[contenteditable],[role=dialog]',
        )
      )
        return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (transport.playing) transport.stop();
        else keyRef.current();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [transport.playing, transport.stop, dialog, study, undoRef]);
  const tabs = (
    <div className="mc-stages" role="group" aria-label={study ? '편집기' : '작곡 단계'}>
      {stages.map(([target, label]) => (
        <button
          key={label}
          aria-pressed={target === 0 ? stage < 2 : stage === target}
          onClick={() => move(target)}
        >
          {label}
        </button>
      ))}
    </div>
  );
  const topic = study && planFor(study.course).steps[study.step].topic;
  const meterSettings = (
    <MeterSettings
      key={meter.signature + meter.division}
      meter={meter}
      apply={(nextMeter) => {
        const next = changeMeter(song, nextMeter);
        if (next) change(next);
        else
          notify('한 마디에 소리가 너무 많아요. 칸 수를 늘리거나 음을 덜어낸 뒤 다시 바꿔 보세요.');
      }}
    />
  );
  const previewBar = (score: Song | null) => {
    const start = visibleBar * barSteps;
    previewLoop(score ? { score, start, end: start + 2 * barSteps } : null);
    setComparingBar(!!score);
    if (score && !study) {
      setEditTarget('range');
      setRepeatRange(true);
    }
    if (score && !barLoop.active) startPlayback('bar-loop');
  };
  const barKey = (themesOnly ? 'theme-' : 'song-') + visibleBar;
  const barLibrary = {
    versionsAt: (position: number) =>
      work.barVersions?.[(themesOnly ? 'theme-' : 'song-') + position] ?? [],
    versions: work.barVersions?.[barKey] ?? [],
    save: (versions: BarVersion[]) =>
      save({
        ...work,
        part: idx,
        editorBar: bar,
        barVersions: { ...work.barVersions, [barKey]: versions },
      }),
  };
  const themePicker = themesOnly && (
    <div className="mc-theme-picker">
      <div className="mc-chips" role="group" aria-label="편집할 주제">
        {visibleParts.map(({ part: item, i }) => (
          <button key={i} aria-pressed={idx === i} onClick={() => update({ part: i }, 0)}>
            {partLabel(item)} · {partRange(song, i)}
          </button>
        ))}
      </div>
      <ThemeActions {...editor} />
    </div>
  );
  const tools = (
    <>
      {study && meterSettings}
      {themesOnly ? (
        <>
          {study && themePicker}

          {themeIndexes.length > 0 ? (
            <MeasureEditor
              embeddedTransport={!!study}
              key={topic ?? 'free'}
              barLoop={barLoop}
              barLibrary={barLibrary}
              previewBar={previewBar}
              pinMeasure={pinMeasure}
              editor={editor}
              initial={
                !study || advanced
                  ? (work.editorTab ?? firstTab)
                  : stage === 0
                    ? '멜로디'
                    : topic === 'chord' || topic === 'bass'
                      ? '화음'
                      : '리듬'
              }
              onTab={
                study && !advanced
                  ? undefined
                  : (editorTab) => save({ ...work, part: idx, editorBar: bar, editorTab })
              }
              selectMeasure={selectMeasure}
              guided={!!study && !advanced}
              genre={!study || advanced}
              independent={advanced}
            />
          ) : (
            <p>‘새 주제’로 가락을 시작할 자리를 만드세요.</p>
          )}
        </>
      ) : sectionEditor ? (
        <>
          {study && (
            <div className="mc-line">
              <button className="mc-link" onClick={() => move(2)}>
                <ArrowLeft size={15} />곡 구성으로 돌아가기
              </button>
              <b>
                {partLabel(namedParts[idx])} · {partRange(song, idx)}
              </b>
            </div>
          )}
          <MeasureEditor
            embeddedTransport={!!study}
            crossSections
            barLoop={barLoop}
            barLibrary={barLibrary}
            previewBar={previewBar}
            pinMeasure={pinMeasure}
            editor={editor}
            initial={
              study && !advanced
                ? topic === 'space'
                  ? '리듬'
                  : '멜로디'
                : (work.editorTab ?? firstTab)
            }
            onTab={
              study && !advanced
                ? undefined
                : (editorTab) => save({ ...work, part: idx, editorBar: bar, editorTab })
            }
            selectMeasure={selectMeasure}
            guided={!!study && !advanced}
            genre={!study || advanced}
            independent={advanced}
          />
        </>
      ) : stage === 2 ? (
        <Structure
          {...editor}
          select={selectStructurePart}
          openSection={() => {
            transport.stop();
            update({ editorSection: true });
          }}
        />
      ) : (
        <Finish
          {...editor}
          study={!!study}
          select={(part) => update({ part }, 0)}
          setVolume={setVolume}
          history={() => open('history')}
        />
      )}
    </>
  );
  return (
    <>
      <header className={study ? 'mc-head' : 'project-head'}>
        <div className="project-name">
          {menu || (
            <a
              href={study ? '#lessons/projects' : '#make'}
              aria-label={study ? '배우기로 돌아가기' : '시작 화면'}
              className="mc-icon"
            >
              <ArrowLeft size={18} />
            </a>
          )}
          <h1>
            <button title="곡 이름 바꾸기" onClick={() => open('name')}>
              <span>{song.name}</span>
              <Pencil size={13} />
            </button>
          </h1>
          {status === '저장 실패' ? (
            <button className="mc-error" onClick={() => backup(storedSong)}>
              저장 실패 · 파일 받기
            </button>
          ) : (
            <small title="이 기기에 자동 저장" role="status">
              {status === '자동 저장됨' ? '저장됨' : status}
            </small>
          )}
        </div>
        {!study && tabs}
        <div className="project-actions">
          <button
            className="mc-icon"
            title="되돌리기 (Ctrl+Z)"
            aria-label="되돌리기"
            disabled={!past.length}
            onClick={() => undo()}
          >
            <Undo2 size={17} />
          </button>
          <button
            className="mc-icon"
            title="다시 실행 (Ctrl+Shift+Z)"
            aria-label="다시 실행"
            disabled={!future.length}
            onClick={() => undo(true)}
          >
            <Redo2 size={17} />
          </button>
          <button
            title="곡 버전 보관함"
            aria-label="곡 버전 보관함"
            onClick={() => open('history')}
          >
            <Save size={16} />
            <span>버전</span>
          </button>
          {study ? (
            <a className="mc-mode" href={'#edit/' + song.id}>
              자유 편집
            </a>
          ) : (
            <>
              <button
                title="편집 안내"
                aria-label="편집 안내"
                aria-pressed={!free}
                onClick={() => save({ ...work, free: !free })}
              >
                <Lightbulb size={16} />
                <span>안내</span>
              </button>
              {stage !== 3 ? (
                <button
                  className="project-export"
                  aria-label="내보내기"
                  title="믹스와 출력 열기"
                  onClick={() => {
                    requestExport(true);
                    move(3);
                  }}
                >
                  <Download size={16} />
                  <span>내보내기</span>
                </button>
              ) : song.finished ? (
                <a className="mc-btn" href="#library">
                  내 음악
                </a>
              ) : (
                <button className="mc-primary" onClick={finish}>
                  <Check size={16} />곡 완성
                </button>
              )}
            </>
          )}
        </div>
      </header>
      {guide && <ToolGuide id={guide} />}
      {work.theoryId && (
        <a className="mc-btn" href={'#theory/' + work.theoryId}>
          <BookOpen size={15} /> 음악 이론 {work.theoryId} 돌아가기
        </a>
      )}
      {study ? (
        <Studio
          study={study}
          editor={editor}
          stage={stage}
          tabs={tabs}
          finish={finish}
          themesOnly={themesOnly}
          listenScope={listenScope}
          listenWorkspace={listenWorkspace}
          selectStructurePart={
            stage === 2 && !sectionEditor && playing === 'all' ? selectStructurePart : undefined
          }
          editMeasure={editMeasure}
          saveStudy={(next, part = idx, stage = work.stage, keepPlaying = false) => {
            if (keepPlaying) save({ ...work, study: next, stage, part });
            else {
              update(
                {
                  study: next,
                  part,
                  stage,
                  editorSection: stage === 2 && next.step === study.step && sectionEditor,
                },
                next.bar,
              );
            }
          }}
        >
          {tools}
        </Studio>
      ) : (
        <>
          <TransportBar
            editor={editor}
            barLoop={barLoop}
            scope={listenScope}
            target={target}
            listen={listenWorkspace}
            selectTarget={(next) => {
              if (transport.playing) transport.stop();
              if (listenScope) setEditTarget(next);
              else setSongTarget(next);
            }}
            repeat={target === 'range' ? repeatRange : loop}
            toggleRepeat={() =>
              target === 'range' ? setRepeatRange(!repeatRange) : setLoop(!loop)
            }
            preview={
              candidateSpan ??
              (comparingBar ? { first: visibleBar, last: visibleBar + 1 } : undefined)
            }
            meter={meterSettings}
            context={
              themesOnly ? (
                <details className="project-themes">
                  <summary>{partLabel(namedParts[idx])} · 원본</summary>
                  <div>
                    {themePicker}
                    {storedSong.themes && (
                      <small>여기서 바꾼 음은 곡에 배치한 사본에 반영되지 않습니다.</small>
                    )}
                  </div>
                </details>
              ) : sectionEditor ? (
                <button className="project-back" onClick={() => move(2)}>
                  <ArrowLeft size={14} />곡 구성 · {partRange(song, idx)} 사본
                </button>
              ) : (
                <small>
                  {totalBars}마디 · {songDuration(song)}
                </small>
              )
            }
          />
          {stage >= 2 && (
            <SongTools
              editor={editor}
              focus={(absolute, tab) => {
                const pos = barPosition(song, absolute);
                if (!pos) return;
                if (tab === 'mix') {
                  update({ stage: 3, part: pos.idx }, pos.bar);
                  return;
                }
                update(
                  {
                    stage: 2,
                    part: pos.idx,
                    editorSection: !!tab,
                    ...(tab ? { editorTab: tab } : {}),
                  },
                  pos.bar,
                );
              }}
            />
          )}
          {stage === 2 && !sectionEditor ? (
            <Workspace
              editor={editor}
              select={selectStructurePart}
              open={() => {
                transport.stop();
                update({ editorSection: true });
              }}
              theme={(i) => update({ stage: 0, part: i }, 0)}
            />
          ) : (
            tools
          )}
          <div className="project-extras">
            <details onToggle={(e) => setTimelineOpen(e.currentTarget.open)}>
              <summary>마디별 듣기</summary>
              {timelineOpen && (
                <SongTimeline
                  {...editor}
                  title={themesOnly ? '주제 흐름' : '내 곡의 흐름'}
                  selectedBar={visibleBar}
                  barLoop={barLoop}
                  editBar={listenScope ? editMeasure : undefined}
                  openPart={(i) => {
                    if (listenScope) editMeasure(partStartBar(song, i));
                    else if (stage === 2 && playing === 'all') selectStructurePart(i);
                    else update({ part: i }, 0);
                  }}
                  openStructure={() => move(2)}
                />
              )}
            </details>
            {comparison && <RecentComparison {...editor} before={comparison} />}
            {stage === 3 && (
              <details>
                <summary>작곡 도우미</summary>
                <Coach key={idx + '-' + stage} {...editor} />
              </details>
            )}
            <a className="mc-lesson" href={work.study ? '#lessons/' + song.id : '#lessons'}>
              <BookOpen size={15} />
              {work.study
                ? planFor(work.study.course).title + ' 수업으로 돌아가기'
                : '음악 이론과 작곡 실습'}
            </a>
          </div>
        </>
      )}
      {dialog === 'history' ? (
        <Modal
          title="버전 보관함"
          onClose={() => {
            transport.stop();
            show(null);
          }}
        >
          <p>이 곡의 최근 10개 버전을 보관해요. 버전을 불러온 뒤에도 되돌릴 수 있어요.</p>
          <div className="mc-line">
            <button className="mc-btn" onClick={full}>
              {playing === 'all' ? '정지' : '지금 곡 듣기'}
            </button>
            <button
              className="mc-primary"
              onClick={() => {
                update({
                  versions: [{ ...storedSong, updatedAt: Date.now() }, ...versions].slice(0, 10),
                });
                notify('현재 버전을 보관했어요.');
              }}
            >
              현재 버전 보관
            </button>
          </div>
          {versions.map((v, i) => (
            <div key={i} className="mc-version">
              <span>
                {v.name} · {songBars(v)}마디
                <small>{new Date(v.updatedAt).toLocaleString('ko-KR')}</small>
              </span>
              <button onClick={() => play('v' + i, v, 0, songLength(v))}>
                {playing === 'v' + i ? '정지' : '듣기'}
              </button>
              <button
                onClick={() => {
                  remember();
                  update({ song: { ...v, updatedAt: Date.now() }, part: 0 }, 0);
                  show(null);
                }}
              >
                불러오기
              </button>
            </div>
          ))}
        </Modal>
      ) : (
        dialog && (
          <Modal
            title={dialog === 'finish' ? '완성한 곡에 이름을 붙여주세요' : '곡 이름 바꾸기'}
            onClose={() => show(null)}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                confirm();
              }}
            >
              <input
                className="name-input"
                aria-label="곡 이름"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <div className="modal-actions">
                <button className="secondary-button" type="button" onClick={() => show(null)}>
                  취소
                </button>
                <button className="primary-button" disabled={!name.trim()}>
                  {dialog === 'finish' ? '내 음악에 저장' : '이름 저장'}
                </button>
              </div>
            </form>
          </Modal>
        )
      )}
    </>
  );
}
function MeterSettings({ meter, apply }: { meter: Meter; apply: (meter: Meter) => void }) {
  const [draft, setDraft] = useState(meter);
  const grid = barGrid(draft);
  const changed = draft.signature !== meter.signature || draft.division !== meter.division;
  return (
    <details className="mc-details mc-meter-settings">
      <summary title="박자와 마디당 칸 수">
        <span>박자 </span>
        {meter.signature} · {barGrid(meter).steps}칸
      </summary>
      <div className="meter-form">
        <div className="mc-line">
          <label>
            박자{' '}
            <select
              value={draft.signature}
              onChange={(e) => {
                const signature = e.target.value as Signature;
                const division =
                  signatures[signature].denominator === grid.denominator
                    ? draft.division
                    : signatures[signature].denominator === 4
                      ? 4
                      : 1;
                setDraft({ signature, division });
              }}
            >
              {Object.keys(signatures).map((signature) => (
                <option key={signature}>{signature}</option>
              ))}
            </select>
          </label>
          <label>
            {grid.denominator}분음표를 나누는 칸 수{' '}
            <select
              value={draft.division}
              onChange={(e) => {
                setDraft({ ...draft, division: Number(e.target.value) as Division });
              }}
            >
              {divisions.map((division) => (
                <option key={division} value={division}>
                  {division}칸
                </option>
              ))}
            </select>
          </label>
          <button className="mc-btn" disabled={!changed} onClick={() => apply(draft)}>
            곡에 적용
          </button>
        </div>
        <small>
          한 마디 {grid.steps}칸 · 박마다 {grid.beats.join(' + ')}칸
        </small>
        <p>
          곡 전체에 적용돼요. 칸 수가 달라지면 기존 음을 새 칸에 맞춰 옮겨요. BPM은 4분음표
          기준이에요.
        </p>
      </div>
    </details>
  );
}
function Structure({
  song,
  part,
  idx,
  change,
  free,
  select,
  openSection,
  play,
  playing,
  edit,
  transport,
}: Editor & { select: (i: number) => void; openSection: () => void }) {
  const sections = numberThemes(song.parts);
  const [chosenTheme, chooseTheme] = useState(0);
  const library = song.themes ?? [];
  const source = Math.min(chosenTheme, library.length - 1);
  const theme = library[source];
  const canAdd = songBars(song) + partBars(part) <= maxSongBars;
  const add = (role?: Role) => {
    if (!canAdd) return;
    const at = role === '도입' ? 0 : role === '마무리' ? sections.length : idx + 1;
    const source = sections[idx];
    const added = role
      ? arrange(source, role)
      : { ...structuredClone(source), repeat: true as const };
    change({ ...song, parts: [...sections.slice(0, at), added, ...sections.slice(at)] }, at, 0);
  };
  const shift = (delta: number) => {
    const next = [...sections];
    const [moved] = next.splice(idx, 1);
    next.splice(idx + delta, 0, moved);
    change({ ...song, parts: next }, idx + delta);
  };
  const place = (replace: boolean) => {
    const at = replace ? idx : idx + 1;
    const next = placeTheme(song, source, at, replace);
    if (next) change(next, at, 0);
  };
  return (
    <>
      <h2>주제를 배치해 곡의 흐름을 만들어요</h2>
      {!free && <p>주제나 구간을 골라 순서를 바꾸거나 도입·응답·후렴을 더할 수 있어요.</p>}
      <div className="mc-parts">
        {sections.map((p, i) => (
          <button key={i} aria-pressed={i === idx} onClick={() => select(i)}>
            <small>{partRange(song, i)}</small>
            <b>{partLabel(p)}</b>
          </button>
        ))}
      </div>
      <div className="mc-line">
        <label>
          구간 이름{' '}
          <select
            value={part.role}
            onChange={(e) =>
              edit((p) => {
                p.role = e.target.value as Role;
                delete p.repeat;
              })
            }
          >
            {roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <button className="mc-btn" onClick={() => play('section')}>
          {playing === 'section' ? '정지' : '구간 듣기'}
        </button>
        <button className="mc-btn" onClick={openSection}>
          음 바꾸기
        </button>
        <SectionTransition song={song} idx={idx} change={change} transport={transport} />
      </div>
      {theme && (
        <div className="mc-line mc-theme-placement">
          <label>
            배치할 원본 주제{' '}
            <select
              value={source}
              onChange={(event) => chooseTheme(Number(event.currentTarget.value))}
            >
              {library.map((item, i) => (
                <option key={i} value={i}>
                  {partLabel(item)} · {partBars(item)}마디
                </option>
              ))}
            </select>
          </label>
          <button
            className="mc-btn"
            disabled={songBars(song) + partBars(theme) > maxSongBars}
            onClick={() => place(false)}
          >
            <Plus size={15} />
            뒤에 주제 사본 추가
          </button>
          <button
            className="mc-btn"
            disabled={songBars(song) - partBars(part) + partBars(theme) > maxSongBars}
            onClick={() => place(true)}
          >
            선택 구간 교체
          </button>
        </div>
      )}
      <div className="mc-chips">
        <button disabled={!idx} onClick={() => shift(-1)}>
          ← 앞으로
        </button>
        <button disabled={idx === song.parts.length - 1} onClick={() => shift(1)}>
          뒤로 →
        </button>
        <button
          onClick={() => {
            const next = removePlacement(song, idx);
            if (next) change(next, Math.max(0, idx - 1), 0);
          }}
        >
          구간 빼기
        </button>
      </div>
      <h3>{partLabel(sections[idx])}를 바탕으로 더하기</h3>
      {!canAdd && <p>구간을 더하면 곡 전체가 {maxSongBars}마디를 넘어가요.</p>}
      <div className="mc-actions">
        {(
          [
            ['도입', '가볍게 시작'],
            ['응답', '뒷부분에 변화'],
            ['후렴', '음과 비트를 높여서'],
            ['마무리', '긴 음으로 끝내기'],
            [undefined, '그대로 복사'],
          ] as const
        ).map(([r, label]) => (
          <button key={label} disabled={!canAdd} onClick={() => add(r)}>
            <Plus size={16} />
            <b>{r ?? '반복'}</b>
            <small>{label}</small>
          </button>
        ))}
      </div>
    </>
  );
}
