import { useEffect, useMemo, useState } from 'react';
import { Play, Square } from 'lucide-react';
import { defaultMeter } from '../../music/meter';
import { partLabel, partStartBar, maxSongBars } from '../../music/song';
import { keyName } from '../../music/tonality';
import { designTransitions, groups, insertLimit, type Group } from '../../music/transition/design';
import type { TransitionProps } from './SectionTransition';
import TransitionMap from './TransitionMap';
import './section-designer.css';
import './transition-designer.css';

export default function TransitionDesigner({
  song,
  idx,
  transport,
  change,
  close,
}: TransitionProps & { close: () => void }) {
  const [before, setBefore] = useState(idx);
  const [bars, setBars] = useState(0);
  const [group, setGroup] = useState<Group>('추천');
  const [index, select] = useState(0);
  const [loop, setLoop] = useState(true);
  const { stop, playingId, step } = transport;
  useEffect(() => () => stop(), [stop]);
  const { original, choices } = useMemo(
    () => designTransitions(song, before, bars, group),
    [song, before, bars, group],
  );
  const selected = choices[index];
  const limit = insertLimit(song);
  const left = song.parts[before];
  const right = song.parts[before + 1];
  const boundary = partStartBar(song, before + 1);
  const originalActive = playingId === 'transition-original';
  const candidateActive = playingId === 'transition-candidate';
  const proposing = !originalActive && !!selected;
  const view = proposing ? selected.window : original;
  const changesRight = selected && !bars && selected.song.parts[before + 1] !== right;
  const changesBass = !bars && selected?.song.parts[before].bassline && !left.bassline;
  function reset() {
    stop();
    select(0);
  }
  function listen(candidate: boolean) {
    if (candidate ? candidateActive : originalActive) return stop();
    const source = candidate ? selected.window : original;
    void transport.start(
      candidate ? selected.song : song,
      { ...source.range, loop },
      undefined,
      candidate ? 'transition-candidate' : 'transition-original',
    );
  }
  return (
    <>
      <div className="rg-sub">
        {keyName(song)}　·　{(song.meter ?? defaultMeter).signature}　·　{song.bpm} BPM　·　에너지{' '}
        {original.bars[0].energy}% → {original.bars[1].energy}%
      </div>
      <div className="rg-controls">
        <div className="rg-fields td-fields">
          <label>
            연결할 구간
            <select
              value={before}
              onChange={(e) => {
                reset();
                setBefore(+e.target.value);
              }}
            >
              {song.parts.slice(0, -1).map((part, i) => (
                <option key={i} value={i}>
                  {i + 1}. {partLabel(part)} → {partLabel(song.parts[i + 1])}
                </option>
              ))}
            </select>
          </label>
          <label>
            연결 방식
            <select
              value={bars}
              onChange={(e) => {
                reset();
                setBars(+e.target.value);
              }}
            >
              <option value={0}>경계만 다듬기</option>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n} disabled={n > limit}>
                  {n}마디 연결구 삽입
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="rg-detail">
          {bars
            ? '두 구간은 그대로 두고 사이에 독립 구간을 넣어요. 뒤 구간은 ' + bars + '마디 밀려요.'
            : limit
              ? '곡 길이를 유지해요. 기존 구간을 그대로 두려면 연결구 삽입을 고르세요.'
              : '곡이 ' + maxSongBars + '마디여서 경계만 다듬을 수 있어요.'}
        </p>
        <div role="group" className="td-groups" aria-label="연결 유형">
          {groups.map((g) => (
            <button
              aria-pressed={g === group}
              key={g}
              onClick={() => {
                reset();
                setGroup(g);
              }}
            >
              {g}
            </button>
          ))}
        </div>
        <div className="td-options" role="group" aria-label="연결 후보">
          {choices.map((c, i) => (
            <button
              key={c.title}
              aria-pressed={index === i}
              onClick={() => {
                stop();
                select(i);
              }}
            >
              <span>{i + 1}</span>
              {c.title}
            </button>
          ))}
        </div>
        <div className="td-explain" role="status">
          {selected
            ? selected.detail
            : '현재 음량과 마디별 편성, 마지막 박의 쉼을 반영하면 들리는 변화가 없어요. 다른 유형이나 연결 방식을 골라 보세요.'}
        </div>
        <div className="rg-map">
          <div className="rg-map-title">
            <b>{proposing ? '후보 ' + (index + 1) : '원본'}</b>
            <span className="td-key">
              <i />
              멜로디
              <i />
              화음
              <i />
              베이스
              <i />
              드럼
            </span>
          </div>
          <TransitionMap
            view={view}
            original={original}
            step={originalActive || candidateActive ? step : -1}
          />
          <small>
            {proposing
              ? bars
                ? '연두색 마디가 새 연결구예요.'
                : changesRight
                  ? boundary + 1 + '마디의 첫 박을 바꿔요.'
                  : boundary + '마디를 다듬어요.'
              : '앞 구간의 마지막 마디와 뒤 구간의 첫 마디예요.'}
          </small>
        </div>
        <div className="rg-notes">
          {changesBass && (
            <p>앞 구간의 베이스를 음표로 저장해요. 이후 코드가 바뀌어도 이 베이스는 유지돼요.</p>
          )}
          {bars > 0 && group !== '추천' && group !== '에너지' && (
            <p>선택한 파트만 넣어요. 여러 파트가 어우러진 연결구는 ‘추천’에서 들을 수 있어요.</p>
          )}
          {group === '화성' && (
            <p>
              전조 진행은 다음 구간에서 다른 조성을 추정할 수 있고 연결구가 2마디 이상일 때
              제안해요. 곡의 조성은 유지해요.
            </p>
          )}
          {!bars && left.dropout && (
            <p>앞 구간의 마지막 한 박은 모든 파트가 쉬도록 설정되어 있어요.</p>
          )}
        </div>
      </div>
      <div className="rg-footer">
        <div className="rg-checks">
          <label>
            <input
              type="checkbox"
              checked={loop}
              onChange={(e) => {
                stop();
                setLoop(e.target.checked);
              }}
            />
            반복 듣기
          </label>
          <span className="td-range">앞뒤 한 마디 포함 · 총 {view.bars.length}마디</span>
        </div>
        <div className="rg-actions">
          <button
            className="secondary-button"
            aria-pressed={originalActive}
            disabled={!original.audible}
            onClick={() => listen(false)}
          >
            {originalActive ? <Square size={14} /> : <Play size={14} />}
            {originalActive ? '원본 정지' : '원본 듣기'}
          </button>
          <button
            className="secondary-button"
            aria-pressed={candidateActive}
            disabled={!selected}
            onClick={() => listen(true)}
          >
            {candidateActive ? <Square size={14} /> : <Play size={14} />}
            {candidateActive ? '후보 정지' : '후보 듣기'}
          </button>
          <button className="secondary-button" onClick={close}>
            취소
          </button>
          <button
            className="primary-button"
            disabled={!selected}
            onClick={() => {
              if (!selected) return;
              close();
              change(selected.song, bars || changesRight ? before + 1 : before, 0);
            }}
          >
            {bars ? '연결구 삽입' : '연결 적용'}
          </button>
        </div>
      </div>
    </>
  );
}
