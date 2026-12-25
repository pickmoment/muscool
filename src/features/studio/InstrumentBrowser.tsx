import {
  AudioLines,
  Check,
  CircleAlert,
  Drum,
  Guitar,
  Headphones,
  LoaderCircle,
  Music2,
  Piano,
  Play,
  Repeat2,
  RotateCcw,
  Square,
  Star,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  isInstrument,
  isRecording,
  programs,
  voices,
  type Instrument,
} from '../../music/instruments';
import type { BrowserProps } from './useInstrumentBrowser';
import './instrument-browser.css';

const layerNames = {
  melody: '멜로디',
  chords: '화음',
  bass: '베이스',
} as const;
const layers = Object.keys(layerNames) as BrowserProps['layer'][];
const lengths = [1, 2, 4, 'all'] as const;
const slots = ['A', 'B'] as const;
const favoriteKey = 'muscool.instrument-favorites';
const instruments = Object.keys(voices) as Instrument[];

const families = [
  { key: 'keys', name: '건반', Icon: Piano },
  { key: 'strings', name: '현악기', Icon: Guitar },
  { key: 'winds', name: '관악기', Icon: Wind },
  { key: 'percussion', name: '타악기', Icon: Drum },
  { key: 'synths', name: '신스', Icon: Waves },
  { key: 'samples', name: '내 샘플', Icon: AudioLines },
] as const;
const studio = { key: 'studio', name: '스튜디오 음원', Icon: Headphones } as const;
const favoritesGroup = { key: 'favorites', name: '즐겨찾기', Icon: Star } as const;
type Family = (typeof families)[number]['key'];
type Filter = Family | 'all' | 'studio' | 'favorites';

function familyOf(id: Instrument): Family {
  if (id === 'custom') return 'samples';
  const program = programs[id];
  if (program < 8 || (program >= 16 && program < 24)) return 'keys';
  if (program < 16) return 'percussion';
  if (program < 56) return 'strings';
  if (program < 80) return 'winds';
  return 'synths';
}

const studioInstruments = instruments.filter((id) => id.startsWith('studio'));
const familyGroups = families.map((family) => ({
  ...family,
  items: instruments.filter((id) => familyOf(id) === family.key),
}));
const fullCatalog = [
  { ...studio, items: studioInstruments },
  ...familyGroups.map((family) => ({
    ...family,
    items: family.items.filter((id) => !studioInstruments.includes(id)),
  })),
];
const defaultGroup = {
  key: 'default',
  name: '기본 악기',
  Icon: Music2,
  items: [undefined],
} as const;
const filters = [
  { key: 'all', name: '전체' },
  favoritesGroup,
  ...(studioInstruments.length ? [{ key: 'studio', name: '스튜디오' } as const] : []),
  ...families,
] as const;

function readFavorites(): Instrument[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(favoriteKey) ?? '[]');
    return Array.isArray(saved) ? [...new Set(saved.filter(isInstrument))] : [];
  } catch {
    return [];
  }
}

function voiceName(id: Instrument | undefined, layer: BrowserProps['layer']) {
  return id ? voices[id].split(' · ')[0] : `기본 ${layerNames[layer]}`;
}

function voiceSource(id: Instrument) {
  if (id === 'custom') return '사용자 샘플';
  if (studioInstruments.includes(id)) return '스튜디오 녹음';
  return isRecording(id) ? '녹음' : '합성';
}

export default function InstrumentBrowser({
  layer,
  onLayer,
  solo,
  onSolo,
  bars,
  onBars,
  startBar,
  endBar,
  totalBars,
  example,
  slot,
  a,
  b,
  onSlot,
  onChoose,
  playing,
  loading,
  error,
  onPlay,
  onClose,
  onReset,
  onApply,
  changed,
  canApply,
}: BrowserProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const favoritesFilterRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [filter, setFilter] = useState<Filter>('all');
  const [favorites, setFavorites] = useState(readFavorites);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    closeRef.current?.focus();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  function toggleFavorite(id: Instrument) {
    const removing = favorites.includes(id);
    const next = removing ? favorites.filter((favorite) => favorite !== id) : [...favorites, id];
    if (removing && filter === 'favorites') favoritesFilterRef.current?.focus();
    setFavorites(next);
    try {
      window.localStorage.setItem(favoriteKey, JSON.stringify(next));
    } catch {
      // The in-session list still works if browser storage is unavailable.
    }
  }

  let groups;
  switch (filter) {
    case 'all':
      groups =
        layer === 'melody' ? fullCatalog : [fullCatalog[0], defaultGroup, ...fullCatalog.slice(1)];
      break;
    case 'favorites':
      groups = [{ ...favoritesGroup, items: favorites }];
      break;
    case 'studio':
      groups = [{ ...studio, items: studioInstruments }];
      break;
    default:
      groups = familyGroups.filter((family) => family.key === filter);
  }
  const range = startBar === endBar ? `${startBar}마디` : `${startBar}–${endBar}마디`;
  const rangeText = bars === 'all' ? `구간 전체 · ${totalBars}마디` : range;
  const PlayIcon = loading ? LoaderCircle : playing ? Square : Play;

  return createPortal(
    <dialog
      ref={dialogRef}
      className="instrument-browser"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.code === 'Space') event.stopPropagation();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="instrument-browser-shell">
        <header className="instrument-browser-header">
          <span className="instrument-browser-mark">
            <Headphones size={23} aria-hidden="true" />
          </span>
          <h2 id={titleId}>악기 미리듣기</h2>
          <button
            ref={closeRef}
            type="button"
            className="instrument-browser-close"
            onClick={onClose}
            aria-label="닫기"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="instrument-browser-parts" role="group" aria-label="악기를 바꿀 파트">
          <span>파트</span>
          <div className="instrument-browser-segments">
            {layers.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={layer === item}
                onClick={() => {
                  if (layer !== item) onLayer(item);
                }}
              >
                {layerNames[item]}
              </button>
            ))}
          </div>
        </div>

        <div className="instrument-browser-content">
          <section className="instrument-browser-preview" aria-label="미리듣기">
            <div className="instrument-browser-comparison" role="group" aria-label="A/B 음색 비교">
              {slots.map((item) => {
                const voice = item === 'A' ? a : b;
                const name = voice ? voices[voice] : voiceName(undefined, layer);
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={slot === item}
                    onClick={() => onSlot(item)}
                  >
                    <span className="instrument-browser-slot">{item}</span>
                    <span className="instrument-browser-slot-copy">
                      <small>{item === 'A' ? '기존 악기' : '후보 악기'}</small>
                      <strong title={name}>{name}</strong>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="instrument-browser-options">
              <div role="group" aria-label="듣는 방식">
                <span>듣는 방식</span>
                <div className="instrument-browser-segments">
                  <button
                    type="button"
                    aria-pressed={solo}
                    onClick={() => {
                      if (!solo) onSolo(true);
                    }}
                  >
                    솔로
                  </button>
                  <button
                    type="button"
                    aria-pressed={!solo}
                    onClick={() => {
                      if (solo) onSolo(false);
                    }}
                  >
                    합주
                  </button>
                </div>
              </div>

              <div role="group" aria-label="반복 구간">
                <span>반복 구간</span>
                <div className="instrument-browser-segments">
                  {lengths.map((length) => (
                    <button
                      key={length}
                      type="button"
                      aria-pressed={bars === length}
                      onClick={() => {
                        if (bars !== length) onBars(length);
                      }}
                    >
                      {length === 'all' ? '구간 전체' : `${length}마디`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="instrument-browser-playback">
              <div className="instrument-browser-range" role="status">
                <Repeat2 size={15} aria-hidden="true" />
                <span>
                  {example ? '이 파트에 들리는 음이 없어 예시 1마디를 반복해요.' : rangeText}
                </span>
              </div>
              <button
                type="button"
                className="instrument-browser-play"
                data-loading={loading || undefined}
                onClick={onPlay}
              >
                <PlayIcon size={15} fill={loading ? 'none' : 'currentColor'} aria-hidden="true" />
                {loading ? '불러오기 취소' : playing ? '정지' : '재생'}
              </button>
            </div>

            {error && (
              <p className="instrument-browser-error" role="alert">
                <CircleAlert size={16} aria-hidden="true" />
                {error}
              </p>
            )}
            <div className="instrument-browser-info">
              악기를 고르면 B로 들어볼 수 있어요. 적용하면 이 구간 전체의 {layerNames[layer]} 악기가
              바뀌어요.
              <a href="./samples/CREDITS.txt" target="_blank" rel="noreferrer">
                녹음 출처와 이용 조건
              </a>
            </div>
          </section>

          <section className="instrument-browser-catalog" aria-label="악기 목록">
            <div className="instrument-browser-filters" role="group" aria-label="악기 계열">
              {filters.map(({ key, name }) => (
                <button
                  key={key}
                  ref={key === 'favorites' ? favoritesFilterRef : undefined}
                  type="button"
                  aria-pressed={filter === key}
                  onClick={() => {
                    if (filter === key) return;
                    setFilter(key);
                    if (listRef.current) listRef.current.scrollTop = 0;
                  }}
                >
                  {key === 'favorites' && <Star size={13} aria-hidden="true" />}
                  {name}
                </button>
              ))}
            </div>

            <div className="instrument-browser-list" ref={listRef}>
              {filter === 'favorites' && !favorites.length && (
                <p className="instrument-browser-empty">
                  <Star size={21} aria-hidden="true" />
                  악기 옆 별을 누르면 이곳에서 다시 찾을 수 있어요.
                </p>
              )}
              {groups.map(({ key, name, Icon, items }) =>
                items.length ? (
                  <div className="instrument-browser-family" key={key}>
                    <h3>
                      <Icon size={15} aria-hidden="true" />
                      {name}
                    </h3>
                    <ul>
                      {items.map((id) => {
                        const name = voiceName(id, layer);
                        const source = id && voiceSource(id);
                        const favorite = id !== undefined && favorites.includes(id);
                        return (
                          <li key={id ?? 'default'} data-selected={b === id || undefined}>
                            <button
                              className="instrument-browser-choose"
                              type="button"
                              aria-pressed={b === id}
                              onClick={() => onChoose(id)}
                            >
                              <span>
                                <strong>{name}</strong>
                                {source && <small>{source}</small>}
                              </span>
                              {b === id && <Check size={16} aria-hidden="true" />}
                            </button>
                            {id && (
                              <button
                                className="instrument-browser-favorite"
                                type="button"
                                aria-label={`${name} · ${source} 즐겨찾기`}
                                aria-pressed={favorite}
                                onClick={() => toggleFavorite(id)}
                              >
                                <Star
                                  size={17}
                                  fill={favorite ? 'currentColor' : 'none'}
                                  aria-hidden="true"
                                />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null,
              )}
            </div>
          </section>
        </div>

        <footer className="instrument-browser-footer">
          <button type="button" className="secondary-button" disabled={!changed} onClick={onReset}>
            <RotateCcw size={15} aria-hidden="true" />
            원래대로
          </button>
          <button type="button" className="primary-button" disabled={!canApply} onClick={onApply}>
            <Check size={17} aria-hidden="true" />
            {layerNames[layer]}에 B 적용
          </button>
        </footer>
      </div>
    </dialog>,
    document.body,
  );
}
