import { useEffect, useState } from 'react';
import { Music2, Play, Square } from 'lucide-react';
import { backingStyles, type BackingStyleId } from '../../music/backing';
import { applyGenre, type GenreLayers } from '../../music/genre';
import { measureContents } from '../../music/measure';
import { barGrid } from '../../music/meter';
import { barNotes } from '../../music/song';
import { Modal } from '../../shared/Modal';
import type { Editor } from './Composer';

const styleIds = Object.keys(backingStyles) as BackingStyleId[];
const genres = [...new Set(styleIds.map((id) => backingStyles[id].genre))];
const options: { id: GenreLayers; label: string }[] = [
  { id: 'all', label: '반주 전체' },
  { id: 'rhythm', label: '드럼만' },
  { id: 'harmony', label: '화음·베이스만' },
];

export function GenreBacking({
  editor,
  onApply,
}: {
  editor: Editor;
  onApply: (layers: GenreLayers) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="mc-btn"
        onClick={() => {
          editor.transport.stop();
          setOpen(true);
        }}
      >
        <Music2 size={15} /> 장르 반주
      </button>
      {open && <GenreDialog editor={editor} close={() => setOpen(false)} onApply={onApply} />}
    </>
  );
}

function GenreDialog({
  editor,
  close,
  onApply,
}: {
  editor: Editor;
  close: () => void;
  onApply: (layers: GenreLayers) => void;
}) {
  const { song, part, bar, idx, offset, transport, edit, notify } = editor;
  const [style, setStyle] = useState(part.harmony.patterns?.[bar]?.style ?? styleIds[0]);
  const [layers, setLayers] = useState<GenreLayers>('all');
  const preset = backingStyles[style];
  const grid = barGrid(song.meter);
  const start = offset + bar * grid.steps;
  const measure = start / grid.steps + 1;
  const contents = measureContents(part, bar);
  const melody = barNotes(part, bar);
  const canHearOriginal = contents.rhythm || contents.chord || melody.length > 0;
  const { playingId, start: startPlayback, stop } = transport;
  const previewing = playingId === 'genre-preview';
  const original = playingId === 'genre-original';
  useEffect(() => () => stop(), [stop]);

  const listen = (choice?: { style: BackingStyleId; layers: GenreLayers }) => {
    const draft = structuredClone(song);
    const section = draft.parts[idx];
    if (choice) applyGenre(section, bar, grid, choice.style, choice.layers, song);
    for (const note of melody) {
      // Restart notes carried into the loop and end sustains at its boundary.
      const index = bar * grid.steps + note.from;
      section.melody[index] = note.midi;
      section.lengths[index] = note.to - note.from;
      section.strengths[index] = part.strengths[note.i];
    }
    void startPlayback(
      draft,
      { start, end: start + grid.steps, loop: true },
      undefined,
      choice ? 'genre-preview' : 'genre-original',
    );
  };
  const selectStyle = (next: BackingStyleId) => {
    if (style === next) return;
    setStyle(next);
    if (previewing || original) listen({ style: next, layers });
  };

  return (
    <Modal title={`${measure}마디 장르 반주`} onClose={close}>
      <div className="mc-chips" role="group" aria-label="장르">
        {genres.map((genre) => (
          <button
            key={genre}
            aria-pressed={preset.genre === genre}
            onClick={() => {
              if (preset.genre !== genre)
                selectStyle(styleIds.find((id) => backingStyles[id].genre === genre)!);
            }}
          >
            {genre}
          </button>
        ))}
      </div>
      <div className="mc-chips" role="group" aria-label="반주 변형">
        {styleIds
          .filter((id) => backingStyles[id].genre === preset.genre)
          .map((id) => (
            <button key={id} aria-pressed={style === id} onClick={() => selectStyle(id)}>
              {backingStyles[id].name}
            </button>
          ))}
      </div>
      <p>{preset.description}</p>
      <div className="mc-chips" role="group" aria-label="바꿀 파트">
        {options.map(({ id, label }) => (
          <button
            key={id}
            aria-pressed={layers === id}
            onClick={() => {
              if (layers === id) return;
              setLayers(id);
              if (previewing || original) listen({ style, layers: id });
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mc-line mc-genre-listen">
        <button
          className="mc-btn"
          aria-pressed={previewing}
          onClick={() => (previewing ? stop() : listen({ style, layers }))}
        >
          {previewing ? <Square size={15} /> : <Play size={15} />}
          {previewing ? '미리 듣기 정지' : '바꾼 반주 반복 듣기'}
        </button>
        <button
          className="mc-btn"
          disabled={!canHearOriginal}
          aria-pressed={original}
          onClick={() => (original ? stop() : listen())}
        >
          {original ? <Square size={15} /> : <Play size={15} />}
          {original ? '현재 마디 정지' : '현재 마디 반복 듣기'}
        </button>
      </div>
      <div className="modal-actions">
        <button className="secondary-button" onClick={close}>
          취소
        </button>
        <button
          className="primary-button"
          onClick={() => {
            edit((p) => applyGenre(p, bar, grid, style, layers, song));
            onApply(layers);
            notify(
              `${measure}마디에 ${preset.genre} ${options.find(({ id }) => id === layers)!.label} 적용했어요.`,
            );
            close();
          }}
        >
          {measure}마디에 적용
        </button>
      </div>
    </Modal>
  );
}
