import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, LockKeyhole, Play, Square } from 'lucide-react';
import { barGrid, defaultMeter } from '../../music/meter';
import { chordModes } from '../../music/backing';
import { drumOrder, partBars, partLabel, partRange, type Part } from '../../music/song';
import { layerMode } from '../../music/texture';
import { audibleRange } from '../../music/sounding';
import { patterns } from '../../music/sectionRhythm/patterns';
import {
  defaultSettings,
  design,
  populated,
  type sectionRows,
} from '../../music/sectionRhythm/design';
import type { Settings, Layer, Development, BassMode } from '../../music/sectionRhythm/types';
import type { Editor } from './Composer';
import './section-designer.css';
import './rhythm-designer.css';

const genres = [...new Set(patterns.map((p) => p.genre))];
const methods: Record<Development, string> = {
  steady: '일정 유지',
  rise: '점진적 고조',
  fall: '점진적 감소',
  vary: '반복과 변주',
  answer: '질문과 응답',
  fill: '필인과 전환',
  break: '브레이크',
};
const layers: Record<Layer, string> = {
  drums: '드럼',
  bass: '베이스',
  chords: '화음',
  melody: '멜로디',
};
const bassModes: Record<BassMode, string> = {
  keep: '음높이 유지',
  root: '근음 반복',
  octave: '옥타브 교대',
  walk: '워킹 베이스',
};
const controls = { density: '밀도', variation: '변주 강도', swing: '스윙' };
const laneIds = ['hat', 'snare', 'kick', 'bass', 'chords', 'melody'] as const;
type Row = ReturnType<typeof sectionRows>[number];

function MiniBar({ row, selected, steps }: { row: Row; selected: Layer[]; steps: number }) {
  const tracks = laneIds.filter((lane, i) => selected.includes(i < 3 ? 'drums' : (lane as Layer)));
  const dy = 34 / (tracks.length || 1);
  return (
    <svg viewBox="0 0 84 36" aria-hidden="true" preserveAspectRatio="none">
      {tracks.map((lane, i) =>
        row[lane].map((t) => (
          <rect
            key={lane + t}
            x={(t * 84) / steps}
            y={i * dy + dy / 2 - 1}
            width={Math.max(1, 84 / steps - 1.2)}
            height={Math.min(5, dy * 0.8)}
            rx="1"
            fill="currentColor"
          />
        )),
      )}
    </svg>
  );
}

function monitor(part: Part, full: boolean) {
  return full ? { ...part, texture: undefined, energy: 100, dropout: false } : part;
}

export default function RhythmDesigner({ editor, close }: { editor: Editor; close: () => void }) {
  const { song, idx, part, transport, playing, change, notify } = editor;
  const [settings, setSettings] = useState(() => defaultSettings(part));
  const [pattern, setPattern] = useState(patterns[0]);
  const [source, setSource] = useState<number>();
  const [full, setFull] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const grid = barGrid(song.meter);
  const total = partBars(part);
  const first = editor.offset / grid.steps + 1;
  const result = useMemo(
    () => design(song, idx, settings, pattern, source),
    [song, idx, settings, pattern, source],
  );
  const { draft, plans, before, rows, skipped, changed, wroteBass, levels } = result;
  const playable = useMemo(
    () =>
      [part, draft.parts[idx]].map((p) =>
        audibleRange({ ...song, parts: [monitor(p, full)] }, 0, p.melody.length),
      ),
    [part, draft, idx, song, full],
  );
  const count = changed.filter(Boolean).length;
  const { layers: chosen, locked } = settings;
  const low = Math.min(...levels);
  const high = Math.max(...levels);
  const energy = low === high ? low : low + '–' + high;
  const canSwing = grid.beats.some((width) => width >= 4 && width % 2 === 0);
  const previewing = playing === 'groove-candidate';
  const original = playing === 'groove-original';
  const current = previewing || original ? Math.floor(transport.step / grid.steps) : -1;
  const stop = transport.stop;
  useEffect(() => () => stop(), [stop]);
  useEffect(() => {
    const track = strip.current;
    const cell = track?.children[current] as HTMLElement | undefined;
    if (
      track &&
      cell &&
      (cell.offsetLeft < track.scrollLeft ||
        cell.offsetLeft + cell.offsetWidth > track.scrollLeft + track.clientWidth)
    )
      track.scrollLeft = cell.offsetLeft;
  }, [current]);
  function update(patch: Partial<Settings>) {
    stop();
    setSettings((s) => ({ ...s, ...patch }));
  }
  function listen(candidate: boolean) {
    if (candidate ? previewing : original) {
      stop();
      return;
    }
    const section = monitor(candidate ? draft.parts[idx] : part, full);
    void transport.start(
      { ...song, parts: [section] },
      { start: 0, end: section.melody.length, loop: repeat, audition: true },
      undefined,
      candidate ? 'groove-candidate' : 'groove-original',
    );
  }
  const isQuiet = levels.some((_, bar) =>
    chosen.some((id) =>
      id === 'drums'
        ? drumOrder.some((drum) => layerMode(part, bar, drum) !== 'full')
        : layerMode(part, bar, id) !== 'full',
    ),
  );
  const available = (layer: Layer) => before.some((row) => populated(row, layer));
  const noDrums = !plans.some(({ hits }) => hits.kick.length + hits.snare.length + hits.hat.length);
  const skipCount = skipped.filter((row, i) => row.length && !locked.includes(i)).length;
  const firstSource = before.findIndex((row) => Object.values(row).some((l) => l.length));
  const cycleActive = settings.development !== 'steady';
  const message = !chosen.length
    ? '바꿀 파트를 선택하세요.'
    : !count
      ? locked.length === total || skipCount
        ? '보호된 마디를 확인하세요. 바뀌는 마디가 없어요.'
        : '바뀌는 마디가 없어요. 다른 패턴이나 파트를 골라 보세요.'
      : count +
        '마디 변경' +
        (locked.length ? ' · ' + locked.length + '마디 잠금' : '') +
        (skipCount ? ' · ' + skipCount + '마디에 보호된 파트가 있어요.' : '');
  return (
    <>
      <div className="rg-sub">
        {partLabel(part)}　·　{partRange(song, idx)}　·　{(song.meter ?? defaultMeter).signature}
        　·　{song.bpm} BPM
      </div>
      <div className="rg-controls">
        <div className="rg-fields">
          <label>
            장르
            <select
              value={source === undefined ? pattern.genre : 'source'}
              onChange={(e) => {
                stop();
                if (e.target.value === 'source') setSource(firstSource);
                else {
                  setSource(undefined);
                  setPattern(patterns.find((p) => p.genre === e.target.value)!);
                }
              }}
            >
              {genres.map((name) => (
                <option key={name}>{name}</option>
              ))}
              <option value="source" disabled={firstSource < 0}>
                내 마디
              </option>
            </select>
          </label>
          <label>
            패턴
            {source === undefined ? (
              <select
                value={pattern.id}
                onChange={(e) => {
                  stop();
                  setPattern(patterns.find((p) => p.id === e.target.value)!);
                }}
              >
                {patterns
                  .filter((p) => p.genre === pattern.genre)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            ) : (
              <select
                value={source}
                onChange={(e) => {
                  stop();
                  setSource(+e.target.value);
                }}
              >
                {before.map((row, i) => (
                  <option key={i} value={i} disabled={!Object.values(row).some((l) => l.length)}>
                    {first + i}마디
                  </option>
                ))}
              </select>
            )}
          </label>
          <label>
            발전 방식
            <select
              value={settings.development}
              onChange={(e) => update({ development: e.target.value as Development })}
            >
              {Object.entries(methods).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            변주 주기
            <select
              disabled={!cycleActive}
              value={settings.cycle}
              onChange={(e) => update({ cycle: +e.target.value as Settings['cycle'] })}
            >
              {[2, 4, 8].map((n) => (
                <option key={n} value={n}>
                  {n}마디
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="rg-detail">
          {source === undefined
            ? pattern.description
            : '선택한 마디의 리듬을 가져와요. 비어 있는 파트는 가락, 화음, 베이스, 드럼 순으로 리듬을 빌려요.'}
        </p>
        <div className="rg-layers" role="group" aria-label="리듬을 변경할 파트">
          <strong>리듬을 변경할 파트</strong>
          {(Object.keys(layers) as Layer[]).map((id) => (
            <button
              key={id}
              aria-pressed={chosen.includes(id)}
              onClick={() =>
                update({
                  layers: chosen.includes(id) ? chosen.filter((v) => v !== id) : [...chosen, id],
                })
              }
            >
              {chosen.includes(id) && <Check size={14} />}
              {layers[id]}
            </button>
          ))}
        </div>
        {(chosen.includes('bass') || chosen.includes('chords')) && (
          <div className="rg-modes">
            {chosen.includes('bass') && (
              <label>
                베이스 연주법
                <select
                  value={settings.bassMode}
                  onChange={(e) => update({ bassMode: e.target.value as BassMode })}
                >
                  {Object.entries(bassModes).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {chosen.includes('chords') && (
              <label>
                화음 연주법
                <select
                  value={settings.chordMode}
                  onChange={(e) => update({ chordMode: e.target.value as Settings['chordMode'] })}
                >
                  <option value="style">패턴에 맞추기</option>
                  {Object.entries(chordModes).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
        <div className="rg-sliders">
          {(Object.keys(controls) as (keyof typeof controls)[]).map((id) => (
            <label key={id}>
              {controls[id]}
              <b>{settings[id]}%</b>
              <input
                type="range"
                aria-label={controls[id]}
                min="0"
                max="100"
                step={id === 'swing' ? 25 : 5}
                value={settings[id]}
                disabled={
                  (id === 'swing' && !canSwing) ||
                  (id === 'variation' && !cycleActive && !settings.fill)
                }
                onChange={(e) => update({ [id]: +e.target.value })}
              />
            </label>
          ))}
        </div>
        <div className="rg-checks">
          <label>
            <input
              type="checkbox"
              checked={settings.followEnergy}
              onChange={(e) => update({ followEnergy: e.target.checked })}
            />
            에너지 연동 ({energy}%)
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.fill}
              onChange={(e) => update({ fill: e.target.checked })}
            />
            마지막 마디 필인
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.protect}
              onChange={(e) => update({ protect: e.target.checked })}
            />
            기존 입력 보호
          </label>
        </div>
        <div className="rg-map">
          <div className="rg-map-title">
            <b>{original ? '원본' : '후보'} 흐름</b>
            <span>마디를 눌러 잠금 · F는 필인</span>
          </div>
          <div className="rg-bars" ref={strip}>
            {plans.map(({ label }, i) => {
              const lock = locked.includes(i);
              const protectedNames = skipped[i].map((id) => layers[id]).join('·');
              return (
                <button
                  key={i}
                  aria-pressed={lock}
                  aria-label={first + i + '마디 ' + (lock ? '잠금 해제' : '잠금')}
                  title={
                    lock
                      ? '잠금 해제'
                      : protectedNames
                        ? protectedNames + ' 보호 중'
                        : '이 마디 보호'
                  }
                  data-active={i === current}
                  data-change={!original && changed[i]}
                  data-fill={label === 'F'}
                  onClick={() =>
                    update({ locked: lock ? locked.filter((n) => n !== i) : [...locked, i] })
                  }
                >
                  <span>
                    {first + i}
                    {lock ? (
                      <LockKeyhole size={13} />
                    ) : (
                      <b>{original || !changed[i] ? '·' : label}</b>
                    )}
                  </span>
                  <MiniBar
                    row={original ? before[i] : rows[i]}
                    selected={chosen}
                    steps={grid.steps}
                  />
                </button>
              );
            })}
          </div>
          <small role="status">{message}</small>
        </div>
        <div className="rg-notes">
          {settings.protect && (
            <p>마디마다 이미 음이 있는 파트와 기존 화음 연주 패턴은 그대로 둬요.</p>
          )}
          {!canSwing && <p>스윙은 큰 박을 짝수로 4칸 이상 나누면 사용할 수 있어요.</p>}
          {cycleActive && settings.cycle > total && (
            <p>구간이 주기보다 짧아 주기 앞부분만 사용해요.</p>
          )}
          {noDrums && chosen.includes('drums') && (
            <p>이 패턴에는 드럼이 없어요. 드럼을 선택하면 해당 마디의 드럼이 지워져요.</p>
          )}
          {chosen.includes('chords') && !part.harmony.chords.some(Boolean) && (
            <p>코드를 넣은 마디에만 화음 리듬이 적용돼요.</p>
          )}
          {chosen.includes('melody') && !available('melody') && (
            <p>멜로디가 있는 마디에서만 음의 위치를 바꿔요.</p>
          )}
          {wroteBass && !part.bassline && (
            <p>적용하면 이 구간의 자동 베이스가 직접 편집할 음표로 바뀌어요.</p>
          )}
          {chosen.includes('bass') && settings.bassMode === 'keep' && !available('bass') && (
            <p>유지할 저음이 없어요. 근음 반복 등 다른 베이스 연주법을 선택하세요.</p>
          )}
          {isQuiet && (
            <p>
              마디별 편성에 따라 일부 음이 쉬어요. 모든 음을 확인하려면 미리 듣기에서 제한을 풀어
              보세요.
            </p>
          )}
        </div>
      </div>
      <div className="rg-footer">
        <div className="rg-checks">
          <label>
            <input
              type="checkbox"
              checked={repeat}
              onChange={(e) => {
                stop();
                setRepeat(e.target.checked);
              }}
            />
            반복 듣기
          </label>
          {(low < 100 || part.dropout || part.texture?.some((t) => t?.layers)) && (
            <label>
              <input
                type="checkbox"
                checked={full}
                onChange={(e) => {
                  stop();
                  setFull(e.target.checked);
                }}
              />
              미리 듣기만 에너지·편성 제한과 쉼 해제
            </label>
          )}
        </div>
        <div className="rg-actions">
          <button
            className="secondary-button"
            aria-pressed={original}
            disabled={!playable[0]}
            onClick={() => listen(false)}
          >
            {original ? <Square size={14} /> : <Play size={14} />}
            {original ? '원본 정지' : '원본 듣기'}
          </button>
          <button
            className="secondary-button"
            aria-pressed={previewing}
            disabled={!count || !playable[1]}
            onClick={() => listen(true)}
          >
            {previewing ? <Square size={14} /> : <Play size={14} />}
            {previewing ? '후보 정지' : '후보 듣기'}
          </button>
          <button className="secondary-button" onClick={close}>
            취소
          </button>
          <button
            className="primary-button"
            disabled={!count}
            onClick={() => {
              close();
              change(draft);
              notify(count + '마디에 리듬을 적용했어요.');
            }}
          >
            리듬 적용
          </button>
        </div>
      </div>
    </>
  );
}
