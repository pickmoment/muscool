import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Play, Square } from 'lucide-react';
import { lessonPlayback, type Track, type Tracks, type Source } from './lessonPlayback';
import type { PlaybackRange } from '../../audio/engine';
import type { LessonSession } from './useLessonSession';
import './live-player.css';

type Settings = {
  id: string;
  session: LessonSession;
  tracks: Tracks;
  range?: PlaybackRange;
  heard?: (track: Track) => void;
};

export function useLivePlayer(settings: Settings) {
  const [source, setSource] = useState<Source>(settings.tracks.example ? 'before' : 'after');
  const [loop, setLoop] = useState(true);
  const [alternate, setAlternate] = useState(false);
  const [pair, setPair] = useState<'example' | 'after'>(
    settings.tracks.example ? 'example' : 'after',
  );
  const current = useRef(source);
  const latest = useRef({ ...settings, loop, alternate, pair });
  useLayoutEffect(() => {
    latest.current = { ...settings, loop, alternate, pair };
  });
  const choose = (key: Source) => {
    current.current = key;
    setSource(key);
    if (key !== 'before') setPair(key);
  };
  const { id, session, tracks } = settings;
  const playing = session.playing === id;
  const toggle = () => {
    if (playing) {
      session.cancel();
      return;
    }
    current.current = tracks[source] ? source : 'after';
    const play = lessonPlayback(() => latest.current, current, setSource, settings.range);
    void session.play(id, play.score, play.range, play.end);
  };
  return {
    playing,
    toggle,
    choose,
    source: tracks[source] ? source : ('after' as Source),
    tracks,
    loop,
    setLoop,
    alternate,
    setAlternate,
    pair,
  };
}

export function LivePlayer({
  player,
  children,
  step,
}: {
  player: ReturnType<typeof useLivePlayer>;
  children?: ReactNode;
  step: number;
}) {
  const { playing, toggle, tracks, source, choose, loop, setLoop, alternate, setAlternate, pair } =
    player;
  return (
    <div className="live-player">
      <div className="live-actions">
        <button className="mc-primary" onClick={toggle}>
          {playing ? (
            <Square size={15} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
          {playing ? '정지' : '재생'}
        </button>
        <div role="group" aria-label="재생할 버전" className="live-sources">
          {(['before', 'example', 'after'] as const).map(
            (key) =>
              tracks[key] && (
                <button key={key} aria-pressed={source === key} onClick={() => choose(key)}>
                  {tracks[key].label}
                </button>
              ),
          )}
        </div>
      </div>
      <div className="live-settings">
        {children}
        <label>
          <input
            type="checkbox"
            checked={loop}
            onChange={(e) => {
              setLoop(e.target.checked);
              if (!e.target.checked) setAlternate(false);
            }}
          />
          반복
        </label>
        {tracks.before && (
          <label>
            <input
              type="checkbox"
              checked={alternate}
              onChange={(e) => {
                setAlternate(e.target.checked);
                if (e.target.checked) setLoop(true);
              }}
            />
            번갈아 듣기{tracks.example && (pair === 'example' ? ' · A ↔ B' : ' · A ↔ 내 설정')}
          </label>
        )}
        {playing && step >= 0 && (
          <small>
            {Math.floor(step / 16) + 1}마디 · {Math.floor((step % 16) / 4) + 1}박
          </small>
        )}
      </div>
    </div>
  );
}
