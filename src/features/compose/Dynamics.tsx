import { useMemo, useState } from 'react';
import { AudioLines, Play, Square } from 'lucide-react';
import { Modal } from '../../shared/Modal';
import {
  applyDynamics,
  dynamicsLevels,
  dynamicsPresets,
  dynamicsShape,
} from '../../music/dynamics';
import { partBars, partBarSteps, partRange, partStartBar } from '../../music/song';
import type { Editor } from './Composer';
import EnergyCurve from './EnergyCurve';
import { useLivePreview } from './useLivePreview';
import './section-designer.css';
import './dynamics.css';

export default function Dynamics({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false);
  function toggle(show: boolean) {
    editor.transport.stop();
    setOpen(show);
  }
  return (
    <>
      <button className="mc-btn" onClick={() => toggle(true)}>
        <AudioLines size={16} />
        강약 곡선
      </button>
      {open && (
        <Modal
          title="마디별 강약"
          className="section-designer dy-modal"
          onClose={() => toggle(false)}
          focusFirstButton
        >
          <CurveEditor editor={editor} close={() => toggle(false)} />
        </Modal>
      )}
    </>
  );
}

function CurveEditor({ editor, close }: { editor: Editor; close: () => void }) {
  const { song, idx, part, bar, transport, playing, change, notify } = editor;
  const [original] = useState(() => dynamicsLevels(song));
  const [levels, setLevels] = useState(original);
  const [all, setAll] = useState(false);
  const [loop, repeat] = useState(false);
  const [single, setSingle] = useState(false);
  const offset = partStartBar(song, idx);
  const [selected, select] = useState(offset + bar);
  const from = all ? 0 : offset;
  const end = all ? original.length : offset + partBars(part);
  const visible = levels.slice(from, end);
  const { draft, changed } = useMemo(() => applyDynamics(song, levels), [song, levels]);
  const outside = changed.filter((b) => b < from || b >= end).length;
  const size = partBarSteps(part);
  const range = {
    start: (single ? selected : from) * size,
    end: (single ? selected + 1 : end) * size,
    loop,
    audition: true,
  };
  const listen = useLivePreview(transport, {
    'dynamics-original': { score: song, range },
    'dynamics-candidate': changed.length ? { score: draft, range } : null,
  });
  const current = playing.startsWith('dynamics-') ? Math.floor(transport.step / size) - from : -1;
  const silent = levels.flatMap((v, i) => (v === 0 && original[i] !== 0 ? [i + 1] : []));
  function replace(values: number[]) {
    setLevels([...levels.slice(0, from), ...values, ...levels.slice(end)]);
  }
  return (
    <>
      <p className="rg-sub">
        각 마디에서 시작하는 모든 악기의 소리 크기를 함께 조절해요. 100%는 원래 크기예요. 악기가
        들어오는 시점과 음마다 준 강세는 유지돼요.
      </p>
      <div className="dy-options">
        {song.themes && song.parts.length > 1 ? (
          <label>
            편집 범위
            <select
              value={all ? 'all' : 'section'}
              onChange={(e) => {
                const whole = e.target.value === 'all';
                if (!whole && (selected < offset || selected >= offset + partBars(part)))
                  select(offset + bar);
                setAll(whole);
              }}
            >
              <option value="section">이 구간 · {partRange(song, idx)}</option>
              <option value="all">곡 전체 · {original.length}마디</option>
            </select>
          </label>
        ) : (
          <b>{partRange(song, idx)}</b>
        )}
        <button
          className="secondary-button"
          disabled={!changed.length}
          onClick={() => setLevels(original)}
        >
          수정 전으로
        </button>
      </div>
      <div className="dy-presets">
        {dynamicsPresets.map((preset) => (
          <button
            key={preset}
            className="secondary-button"
            disabled={
              preset === '가운데 강조'
                ? visible.length < 3
                : preset.startsWith('점점') && visible.length < 2
            }
            onClick={() => replace(dynamicsShape(visible.length, preset))}
          >
            {preset}
          </button>
        ))}
      </div>
      <EnergyCurve
        label="강약"
        levels={visible}
        locked={[]}
        first={from + 1}
        active={current}
        selected={selected - from}
        select={(b) => select(b + from)}
        change={replace}
      />
      <label className="dy-fine">
        <b>{selected + 1}마디</b>
        <input
          aria-label="선택 마디 강약"
          type="range"
          min={0}
          max={100}
          value={levels[selected]}
          onChange={(e) => {
            const next = levels.slice();
            next[selected] = Number(e.target.value);
            setLevels(next);
          }}
        />
        <span>
          {original[selected]}% → {levels[selected]}%
        </span>
      </label>
      <p className="rg-detail" role="status">
        {changed.length ? changed.length + '마디 변경' : '원본과 같아요.'}
        {outside > 0 && ' · 현재 범위 밖 ' + outside + '마디도 함께 적용돼요.'}
        {silent.length > 0 &&
          ' · ' +
            silent.slice(0, 5).join('·') +
            '마디' +
            (silent.length > 5 ? ' 외 ' + (silent.length - 5) + '곳' : '') +
            '에서 새로 시작하는 음이 들리지 않아요.'}
      </p>
      <div className="rg-footer">
        <div className="rg-checks">
          <label>
            <input type="checkbox" checked={single} onChange={(e) => setSingle(e.target.checked)} />
            선택 마디만 듣기
          </label>
          <label>
            <input type="checkbox" checked={loop} onChange={(e) => repeat(e.target.checked)} />
            반복 듣기
          </label>
        </div>
        <div className="rg-actions">
          {['원본', '후보'].map((label, i) => {
            const id = i ? 'dynamics-candidate' : 'dynamics-original';
            const active = playing === id;
            return (
              <button
                key={id}
                className="secondary-button"
                disabled={i === 1 && !changed.length}
                aria-pressed={active}
                onClick={() => listen(id)}
              >
                {active ? <Square size={14} /> : <Play size={14} />}
                {label}
                {active ? ' 정지' : ' 듣기'}
              </button>
            );
          })}
          <button className="secondary-button" onClick={close}>
            취소
          </button>
          <button
            className="primary-button"
            disabled={!changed.length}
            onClick={() => {
              close();
              change(draft);
              notify(changed.length + '마디에 강약을 적용했어요.');
            }}
          >
            강약 적용
          </button>
        </div>
      </div>
    </>
  );
}
