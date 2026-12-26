import { useMemo, useState } from 'react';
import { CloudRain, Moon, Waves, Sunrise, Shuffle } from 'lucide-react';
import { catalog, type Instrument } from '../../../music/instruments';
import { meditationSong, scenes, type MeditationOptions } from '../../../music/meditation';
import { songDuration } from '../../../music/song';
import { MeditationControls } from '../MeditationControls';
import { Bars, Launch, Tempo, type StartProps } from './Controls';

const icons = [CloudRain, Moon, Waves, Sunrise];
const voices: Instrument[] = ['feltPiano', 'soft', 'bell', 'harp', 'flute', 'vibraphone'];

function preset(scene: MeditationOptions['scene'], bars: number): MeditationOptions {
  return {
    scene,
    bars,
    bpm: scene.bpm,
    instrument: scene.instrument,
    density: scene.density,
    mix: scene.mix,
    variation: 0,
  };
}

export default function MeditationStart({ start, transport }: StartProps) {
  const [options, set] = useState(() => preset(scenes[0], 16));
  const { scene, bars, bpm, density, instrument, mix, variation } = options;
  const song = useMemo(() => meditationSong(options), [options]);
  const bar = transport.playingId === 'seed' ? Math.floor(transport.step / 16) : -1;
  return (
    <div className="seed-controls">
      <div className="seed-options meditation-scenes" role="group" aria-label="명상 분위기">
        {scenes.map((item, i) => {
          const Icon = icons[i];
          return (
            <button
              key={item.name}
              aria-pressed={item === scene}
              onClick={() => set(preset(item, bars))}
            >
              <Icon size={17} />
              {item.name}
            </button>
          );
        })}
      </div>
      <div className="meditation-score">
        <div>
          <strong>코드 진행</strong>
          <span>
            {bars}마디 · {songDuration(song)}
          </span>
        </div>
        <div>
          {scene.chords.map((chord, i) => (
            <b key={i} data-active={Math.floor(bar / 2) % 4 === i}>
              {chord}
            </b>
          ))}
        </div>
        <small>두 마디마다 화음이 바뀌고 곡 전체가 반복돼요.</small>
      </div>
      <div className="seed-line">
        <label>
          멜로디 악기
          <select
            value={instrument}
            onChange={(e) => set({ ...options, instrument: e.target.value as Instrument })}
          >
            {voices.map((id) => (
              <option key={id} value={id}>
                {catalog[id].name}
              </option>
            ))}
          </select>
        </label>
        <label>
          음표 간격
          <select value={density} onChange={(e) => set({ ...options, density: +e.target.value })}>
            <option value="0">넓게</option>
            <option value="1">보통</option>
            <option value="2">촘촘하게</option>
          </select>
        </label>
        <Bars choices={[8, 16, 32, 64]} value={bars} set={(bars) => set({ ...options, bars })} />
      </div>
      <Tempo value={bpm} max={90} set={(bpm) => set({ ...options, bpm })} />
      <MeditationControls
        song={song}
        transport={transport}
        mix={mix}
        change={(mix) => set({ ...options, mix })}
      />
      <div className="seed-line seed-options meditation-variation">
        <button onClick={() => set({ ...options, variation: variation + 1 })}>
          <Shuffle size={15} />
          다른 가락
        </button>
        <span aria-live="polite">가락 {(variation % 12) + 1}</span>
        <small>시작 후 믹스와 출력에서 5~60분 명상용 WAV로 저장할 수 있어요.</small>
      </div>
      <Launch
        start={start}
        transport={transport}
        song={song}
        preview={song}
        label="이 곡으로 시작"
      />
    </div>
  );
}
