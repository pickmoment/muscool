import { useEffect, useMemo, useState } from 'react';
import { bassName } from '../../music/bassline';
import { defaults, design } from '../../music/sectionBass/design';
import {
  approaches,
  developments,
  gaps,
  rhythms,
  styles,
  type Settings,
} from '../../music/sectionBass/types';
import type { Scope } from '../../music/sectionPreview';
import { partBars, partBarSteps, partLabel, partRange } from '../../music/song';
import { layerMode } from '../../music/texture';
import { keyName } from '../../music/tonality';
import type { Editor } from './Composer';
import BassMap from './BassMap';
import SectionPreview from './SectionPreview';
import './section-designer.css';
import './bass-designer.css';

const advice: Record<Settings['style'], string> = {
  근음: '코드의 뿌리가 되는 음으로 박을 짚어요.',
  '근음과 5도': '근음과 5음을 오가며 화음의 중심을 잡아요.',
  옥타브: '같은 음을 한 옥타브씩 오가며 탄력을 줘요.',
  코드톤: '각 화음의 구성음을 차례로 짚어요.',
  워킹: '음계를 따라 가까운 음으로 움직이며 다음 화음으로 걸어가요.',
  '페달 포인트': '코드가 바뀌어도 고정음을 반복해요. 접근음을 켜면 마디 끝에 변화를 줘요.',
  반진행: '멜로디가 오르면 내려가고, 내려가면 올라가는 음을 우선해요.',
};
const timingHint: Partial<Record<Settings['rhythm'], string>> = {
  '기존 베이스': '원래 베이스의 시작 위치와 쉼을 유지해요.',
  '내 마디': '고른 마디의 베이스 리듬을 구간 전체에 반복해요.',
  '킥과 함께': '킥이 있는 칸에서만 연주해요.',
  '멜로디와 함께': '멜로디가 시작하는 칸에서만 연주해요.',
  '멜로디 빈틈': '멜로디가 쉬는 자리에 베이스가 답해요.',
  엇박: '박 사이를 강조해요. 칸이 부족하면 약한 박을 사용해요.',
};
const presets: [
  string,
  Settings['style'],
  Settings['rhythm'],
  Settings['approach'],
  Settings['development'],
][] = [
  ['기본 반주', '근음과 5도', '스타일 기본', '없음', '반복'],
  ['킥에 맞추기', '근음과 5도', '킥과 함께', '없음', '반복'],
  ['댄스 옥타브', '옥타브', '엇박', '없음', '점진적 고조'],
  ['재즈 워킹', '워킹', '스타일 기본', '반음', '반복'],
  ['멜로디에 응답', '코드톤', '멜로디 빈틈', '없음', '반복'],
];

export default function BassDesigner({
  editor,
  arranged,
  close,
}: {
  editor: Editor;
  arranged: boolean;
  close: () => void;
}) {
  const { song, idx, part, bar, transport, offset, playing } = editor;
  const { stop } = transport;
  useEffect(() => () => stop(), [stop]);
  const silentBars = part.harmony.chords.filter(
    (_, i) => layerMode(part, i, 'bass') === 'off',
  ).length;
  const muted = silentBars === partBars(part) || !part.volumes.bass;
  const [scope, setScope] = useState<Scope>(muted ? '베이스만' : '합주');
  const [settings, setSettings] = useState(() => defaults(song, idx, arranged, bar));
  const [variant, setVariant] = useState(0);
  const { original, filled, locked, protectedBars, choices } = useMemo(
    () => design(song, idx, settings, variant),
    [song, idx, settings, variant],
  );
  const choice = choices.find((c) => c.variant === variant) ?? choices[0];
  const { count, changed, row, draft } = choice;
  const { style, rhythm, development, approach, density, center, pedal, source } = settings;
  const size = partBarSteps(part);
  const first = offset / size + 1;
  const bars = partBars(part);
  const allLocked = locked.length === bars;
  const hasMelody = part.melody.some(Boolean);
  const hasKick = part.drums.kick.some(Boolean);
  const fixed = rhythm !== '스타일 기본' && rhythm !== '엇박';
  const isPedal = style === '페달 포인트';
  const listeningOriginal = playing === 'bass-original';
  const active =
    (listeningOriginal || playing === 'bass-candidate') && transport.step >= 0
      ? Math.floor((transport.step - offset) / size)
      : -1;
  function unavailable(r: Settings['rhythm']) {
    if (r === '킥과 함께') return !hasKick;
    if (r === '멜로디와 함께' || r === '멜로디 빈틈') return !hasMelody;
    if (r === '내 마디' || r === '기존 베이스') return !filled.length;
    return false;
  }
  function update(patch: Partial<Settings>) {
    stop();
    const next = { ...settings, ...patch };
    if (bars === 1 || (next.rhythm !== '스타일 기본' && next.rhythm !== '엇박'))
      next.development = '반복';
    setSettings(next);
    setVariant(patch.locked || patch.protect !== undefined ? choice.variant : 0);
  }
  function toggle(i: number) {
    const own = settings.locked;
    update({ locked: own.includes(i) ? own.filter((b) => b !== i) : [...own, i] });
  }
  return (
    <>
      <div className="rg-sub">
        {partLabel(part)} · {partRange(song, idx)} · {keyName(song)} · {song.bpm} BPM ·{' '}
        {part.bassline ? '직접 만든 베이스' : filled.length ? '자동 베이스' : '베이스 없음'}
      </div>
      <div className="rg-controls">
        <div className="bd-presets" role="group" aria-label="베이스 빠른 설정">
          {presets.map(([name, s, r, a, d]) => (
            <button
              key={name}
              disabled={unavailable(r)}
              aria-pressed={
                style === s &&
                rhythm === r &&
                approach === a &&
                development === (bars === 1 ? '반복' : d) &&
                density === 50
              }
              onClick={() =>
                update({ style: s, rhythm: r, approach: a, development: d, density: 50 })
              }
            >
              {name}
            </button>
          ))}
        </div>
        <div className="rg-fields bd-fields">
          <label>
            베이스 유형
            <select
              value={style}
              onChange={(e) => update({ style: e.target.value as Settings['style'] })}
            >
              {styles.map((s) => (
                <option key={s} disabled={s === '반진행' && !hasMelody}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label>
            리듬 기준
            <select
              value={rhythm}
              onChange={(e) => update({ rhythm: e.target.value as Settings['rhythm'] })}
            >
              {rhythms.map((r) => (
                <option key={r} disabled={unavailable(r)}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label>
            발전 방식
            <select
              value={development}
              disabled={fixed || bars === 1}
              onChange={(e) => update({ development: e.target.value as Settings['development'] })}
            >
              {developments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label>
            다음 음 접근
            <select
              value={approach}
              onChange={(e) => update({ approach: e.target.value as Settings['approach'] })}
            >
              {approaches.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            {isPedal ? '고정음' : '중심 음역'}
            <select
              value={isPedal ? pedal : center}
              onChange={(e) =>
                update(isPedal ? { pedal: +e.target.value } : { center: +e.target.value })
              }
            >
              {Array.from({ length: isPedal ? 37 : 19 }, (_, i) => i + (isPedal ? 24 : 30)).map(
                (n) => (
                  <option key={n} value={n}>
                    {bassName(n)}
                  </option>
                ),
              )}
            </select>
          </label>
          <label>
            코드 없는 마디
            <select
              value={isPedal && settings.gap === '앞 화음 유지' ? '으뜸음' : settings.gap}
              disabled={part.harmony.chords.every(Boolean)}
              onChange={(e) => update({ gap: e.target.value as Settings['gap'] })}
            >
              {gaps.map((g) => (
                <option key={g} value={g} disabled={isPedal && g === '앞 화음 유지'}>
                  {g === '으뜸음' ? (isPedal ? '고정음' : '으뜸화음') : g}
                </option>
              ))}
            </select>
          </label>
          {rhythm === '내 마디' ? (
            <label>
              가져올 리듬
              <select value={source} onChange={(e) => update({ source: +e.target.value })}>
                {filled.map((i) => (
                  <option key={i} value={i}>
                    {i + first}마디
                  </option>
                ))}
              </select>
            </label>
          ) : (
            !fixed && (
              <label className="bd-density">
                <span>
                  리듬 밀도 <b>{density}%</b>
                </span>
                <input
                  type="range"
                  aria-label="리듬 밀도"
                  min={0}
                  max={100}
                  step={5}
                  value={density}
                  onChange={(e) => update({ density: +e.target.value })}
                />
              </label>
            )
          )}
        </div>
        <p className="rg-detail">
          {advice[style]} {timingHint[rhythm]}{' '}
          {approach !== '없음' && '두 음 이상인 마디의 끝에서 다음 베이스로 접근해요.'}
        </p>
        <div className="rg-checks">
          <label>
            <input
              type="checkbox"
              checked={settings.protect}
              disabled={!filled.length}
              onChange={(e) => update({ protect: e.target.checked })}
            />
            기존 베이스 보호
          </label>
          {arranged && song.parts.length > 1 && (
            <label>
              <input
                type="checkbox"
                checked={settings.connect}
                disabled={isPedal && approach === '없음'}
                onChange={(e) => update({ connect: e.target.checked })}
              />
              앞뒤 구간 연결
            </label>
          )}
          {settings.locked.length > 0 && (
            <button className="bd-unlock" onClick={() => update({ locked: [] })}>
              잠금 해제
            </button>
          )}
        </div>
        {count > 0 && (
          <div role="group" aria-label="베이스 후보 비교" className="bd-choices">
            {choices.map((c, i) => (
              <button
                key={c.variant}
                aria-pressed={c === choice}
                onClick={() => {
                  stop();
                  setVariant(c.variant);
                }}
              >
                <b>후보 {i + 1}</b>
                <span>
                  {c.notes ? c.notes + '음' : '쉼'}
                  {c.low !== null &&
                    c.high !== null &&
                    ' · ' + bassName(c.low) + (c.low === c.high ? '' : '–' + bassName(c.high))}
                </span>
                {hasKick && <small>킥과 일치 {c.aligned}회</small>}
              </button>
            ))}
          </div>
        )}
        <BassMap
          {...{
            part,
            original,
            first,
            active,
            listeningOriginal,
            locked,
            protectedBars,
            changed,
            toggle,
          }}
          candidate={row}
        />
        <div className="rg-notes">
          {part.dropout && <p>마지막 한 박은 원본을 보존하고 합주에서 쉬어요.</p>}
          {muted ? (
            <p>합주에서 베이스가 쉬어요. 마디별 편성과 베이스 음량을 확인하세요.</p>
          ) : (
            silentBars > 0 && (
              <p>
                합주에서 총 {silentBars}개 마디에 베이스가 쉬어요. ‘베이스만’으로 비교해 보세요.
              </p>
            )
          )}
        </div>
      </div>
      <SectionPreview
        {...{ editor, arranged, draft, scope, setScope, close }}
        notice={
          <p role="status" className="bd-status">
            {allLocked ? (
              '모든 마디가 보호돼요. 보호를 끄거나 잠금을 풀어 보세요.'
            ) : !count ? (
              '원본과 같아요. 리듬 기준이나 베이스 유형을 바꿔 보세요.'
            ) : !choice.notes ? (
              <strong>적용하면 구간 전체에서 베이스가 쉬어요.</strong>
            ) : (
              <>
                {count}마디 변경{locked.length ? ' · ' + locked.length + '마디 잠금' : ''}
                {!part.bassline && ' · 적용 후 이 구간의 베이스는 코드가 바뀌어도 유지돼요.'}
              </>
            )}
          </p>
        }
        changed={count}
        kind="베이스"
      />
    </>
  );
}
