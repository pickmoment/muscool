import { Play, Square } from 'lucide-react';
import { useState } from 'react';
import {
  defaultPlaybackLevels,
  maxPlaybackLevel,
  playbackParts,
  type PlaybackLevels,
  type PlaybackPart,
} from '../audio/playbackLevels';
import type { Transport } from '../audio/useTransport';
import type { Song } from '../music/song';
import { Modal } from '../shared/Modal';

export default function PlaybackSettings({
  levels,
  onChange,
  onClose,
  transport,
  sample,
}: {
  levels: PlaybackLevels;
  onChange: (levels: PlaybackLevels) => void;
  onClose: () => void;
  transport: Transport;
  sample: Song;
}) {
  const [preview, setPreview] = useState<PlaybackPart | 'all'>('all');
  const active = transport.playingId === 'settings' ? preview : null;
  const play = (part: PlaybackPart | 'all') => {
    if (active === part) transport.stop();
    else {
      setPreview(part);
      void transport.start(
        sample,
        { start: 0, end: 32, solo: part === 'all' ? undefined : part },
        undefined,
        'settings',
      );
    }
  };
  return (
    <Modal title="소리 설정" onClose={onClose}>
      <p>앱 전체에 적용돼요. 100%는 기본 음량이고 0%는 음소거예요.</p>
      <div className="playback-settings">
        {playbackParts.map(([part, label]) => {
          const percent = Math.round(levels[part] * 100);
          const playing = active === part;
          const action = `${label} ${playing ? '정지' : '듣기'}`;
          return (
            <div className="playback-setting" key={part}>
              <label>
                <span>{label}</span>
                <input
                  type="range"
                  min={0}
                  max={maxPlaybackLevel * 100}
                  step={5}
                  value={percent}
                  aria-valuetext={`${percent}%`}
                  onChange={(event) =>
                    onChange({ ...levels, [part]: event.target.valueAsNumber / 100 })
                  }
                />
                <output aria-hidden="true">{percent}%</output>
              </label>
              <button
                className={'icon-button' + (playing ? ' selected' : '')}
                aria-label={action}
                title={percent === 0 && !playing ? `${label} 음소거 상태` : action}
                onClick={() => play(part)}
                disabled={percent === 0 && !playing}
              >
                {playing ? <Square size={16} /> : <Play size={16} />}
              </button>
            </div>
          );
        })}
      </div>
      <div className="modal-actions playback-settings-actions">
        <button className="text-button" onClick={() => onChange(defaultPlaybackLevels)}>
          기본 음량으로
        </button>
        <button className="primary-button" onClick={() => play('all')}>
          {active === 'all' ? <Square size={15} /> : <Play size={15} />}
          {active === 'all' ? '미리듣기 정지' : '설정한 소리 듣기'}
        </button>
      </div>
    </Modal>
  );
}
