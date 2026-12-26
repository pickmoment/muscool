import { Headphones, Square } from 'lucide-react';
import type { Transport } from '../../audio/useTransport';
import { natureNames, neutralTone, type Nature, type MeditationMix } from '../../music/nature';
import { songLength, type Song } from '../../music/song';
import { useLivePreview } from '../compose/useLivePreview';
import './meditation.css';

const tones = [
  ['원음', neutralTone],
  ['포근하게', { bass: 4, treble: -7, speed: 90 }],
  ['맑게', { bass: -5, treble: 4, speed: 105 }],
  ['멀리서', { bass: -4, treble: -11, speed: 96 }],
] as const;

function Slider({
  label,
  value,
  set,
  min = 0,
  max = 100,
  unit = '%',
  disabled = false,
}: {
  label: string;
  value: number;
  set: (value: number) => void;
  min?: number;
  max?: number;
  unit?: string;
  disabled?: boolean;
}) {
  const display = (min < 0 && value > 0 ? '+' : '') + value + unit;
  return (
    <label>
      {label}
      <span>
        <input
          type="range"
          min={min}
          max={max}
          disabled={disabled}
          aria-label={label}
          aria-valuetext={display}
          value={value}
          onChange={(e) => set(+e.target.value)}
        />
        <b>{disabled ? '꺼짐' : display}</b>
      </span>
    </label>
  );
}

function Recording({
  label,
  value,
  exclude,
  set,
}: {
  label: string;
  value: Nature | 'none';
  exclude?: Nature | 'none';
  set: (value: Nature | 'none') => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => set(e.target.value as Nature | 'none')}>
        <option value="none">없음</option>
        {Object.entries(natureNames)
          .filter(([key]) => key !== exclude)
          .map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
      </select>
    </label>
  );
}

export function MeditationControls({
  mix,
  change,
  song,
  transport,
}: {
  mix: MeditationMix;
  change: (mix: MeditationMix) => void;
  song: Song;
  transport: Transport;
}) {
  const { nature, level, layer, reverb, tone = neutralTone } = mix;
  const enabled = nature !== 'none';
  const playing = transport.playingId === 'nature-preview';
  const listen = useLivePreview(transport, {
    'nature-preview': enabled
      ? { score: song, range: { start: 0, end: songLength(song), loop: true, natureOnly: true } }
      : null,
  });
  return (
    <section className="nature-panel" aria-label="자연음과 잔향">
      <div className="nature-header">
        <strong>자연음과 잔향</strong>
        <button
          type="button"
          onClick={() => listen('nature-preview')}
          disabled={!enabled}
          aria-pressed={playing}
        >
          {playing ? <Square size={14} /> : <Headphones size={16} />}
          {playing ? '자연음 정지' : '자연음만 듣기'}
        </button>
      </div>
      <div className="meditation-mix">
        <Recording
          label="자연음"
          value={nature}
          set={(next) =>
            change({
              ...mix,
              nature: next,
              layer: next === 'none' || next === layer?.nature ? undefined : layer,
            })
          }
        />
        <Slider
          label="자연음 크기"
          value={level}
          disabled={!enabled}
          set={(level) => change({ ...mix, level })}
        />
        <Slider label="악기 잔향" value={reverb} set={(reverb) => change({ ...mix, reverb })} />
      </div>
      {enabled && (
        <>
          <div className="meditation-mix">
            <Recording
              label="함께 섞을 소리"
              value={layer?.nature ?? 'none'}
              exclude={nature}
              set={(next) =>
                change({
                  ...mix,
                  layer: next === 'none' ? undefined : { nature: next, level: layer?.level ?? 20 },
                })
              }
            />
            {layer && (
              <Slider
                label="추가 소리 크기"
                value={layer.level}
                set={(level) => change({ ...mix, layer: { ...layer, level } })}
              />
            )}
          </div>
          <div className="nature-presets" role="group" aria-label="자연음 음색">
            <strong>자연음 음색</strong>
            {tones.map(([name, settings]) => (
              <button
                key={name}
                type="button"
                aria-pressed={
                  tone.bass === settings.bass &&
                  tone.treble === settings.treble &&
                  tone.speed === settings.speed
                }
                onClick={() => change({ ...mix, tone: settings })}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="meditation-mix">
            <Slider
              label="저음"
              value={tone.bass}
              min={-12}
              max={9}
              unit=" dB"
              set={(bass) => change({ ...mix, tone: { ...tone, bass } })}
            />
            <Slider
              label="고음"
              value={tone.treble}
              min={-12}
              max={9}
              unit=" dB"
              set={(treble) => change({ ...mix, tone: { ...tone, treble } })}
            />
            <Slider
              label="자연음 속도"
              value={tone.speed}
              min={65}
              max={135}
              set={(speed) => change({ ...mix, tone: { ...tone, speed } })}
            />
          </div>
          <small>
            음색은 {layer ? '두 자연음에 함께' : '자연음에만'} 적용돼요. 속도를 낮추면 음높이도
            낮아져요.
          </small>
        </>
      )}
    </section>
  );
}
