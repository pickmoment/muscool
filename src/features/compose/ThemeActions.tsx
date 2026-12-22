import { useId, useMemo, useState } from 'react';
import { Dices, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  appendTheme,
  isTheme,
  maxSongBars,
  numberThemes,
  partBars,
  partLabel,
  removeTheme,
  renameTheme,
  resetTheme,
  songBars,
  type Song,
} from '../../music/song';
import { Modal } from '../../shared/Modal';
import type { Editor } from './Composer';
import Hum from './Hum';
import RandomSketch from './RandomSketch';

type Props = Pick<Editor, 'song' | 'idx' | 'transport' | 'change' | 'notify'>;

export default function ThemeActions({ song, idx, transport, change, notify }: Props) {
  const controlsId = useId();
  const [mode, setMode] = useState<'add' | 'replace' | null>(null);
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null);
  const [name, setName] = useState('');
  const [randomOpen, setRandomOpen] = useState(false);
  const part = song.parts[idx];
  const namedParts = numberThemes(song.parts);
  const label = partLabel(namedParts[idx]);
  const remaining = maxSongBars - songBars(song);
  const replacing = mode === 'replace';
  const draft = useMemo(() => {
    if (mode === 'replace') return resetTheme(song, idx, true);
    return mode === 'add' ? appendTheme(song, idx) : null;
  }, [mode, song, idx]);
  const target = replacing ? idx : (draft?.parts.length ?? song.parts.length) - 1;

  function toggleMode(next: NonNullable<typeof mode>) {
    transport.stop();
    setMode(mode === next ? null : next);
  }

  function commit(next: Song, firstBar = 0) {
    setRandomOpen(false);
    setMode(null);
    change(next, target, firstBar);
    notify(replacing ? '주제를 다시 만들었어요.' : '새 주제를 추가했어요.');
  }

  return (
    <>
      <div className="mc-chips" role="group" aria-label="주제 관리">
        <button
          disabled={!remaining}
          aria-expanded={mode === 'add'}
          aria-controls={mode === 'add' ? controlsId : undefined}
          onClick={() => toggleMode('add')}
        >
          <Plus size={15} />새 주제
        </button>
        {isTheme(part) && (
          <>
            <button
              aria-expanded={replacing}
              aria-controls={replacing ? controlsId : undefined}
              onClick={() => toggleMode('replace')}
            >
              <RotateCcw size={14} />
              주제 다시 만들기
            </button>
            <button
              onClick={() => {
                transport.stop();
                setName(part.themeName ?? '');
                setDialog('rename');
              }}
            >
              <Pencil size={14} />
              주제 이름 바꾸기
            </button>
            <button
              onClick={() => {
                transport.stop();
                setDialog('delete');
              }}
            >
              <Trash2 size={14} />
              주제 삭제
            </button>
          </>
        )}
      </div>
      {draft && (
        <div className="mc-theme-start" id={controlsId}>
          {replacing && <p>‘{label}’의 내용을 바꿉니다. 되돌리기로 복구할 수 있어요.</p>}
          <div
            className="mc-chips"
            role="group"
            aria-label={replacing ? '주제를 다시 만드는 방법' : '새 주제 시작 방법'}
          >
            <Hum
              song={draft}
              idx={target}
              bar={0}
              transport={transport}
              availableBars={replacing ? partBars(part) : remaining}
              startFreely
              preserveTiming
              applyLabel={replacing ? '이 가락으로 주제 바꾸기' : '이 가락으로 주제 만들기'}
              apply={commit}
            />
            <button
              onClick={() => {
                const next = replacing ? resetTheme(song, idx) : draft;
                if (next) commit(next);
              }}
            >
              <Plus size={14} />
              {replacing ? '빈 마디로 바꾸기' : '빈 마디로 시작'}
            </button>
            <button
              onClick={() => {
                transport.stop();
                setRandomOpen(true);
              }}
            >
              <Dices size={16} />
              무작위로 변주하기
            </button>
          </div>
        </div>
      )}
      {randomOpen && (
        <RandomSketch
          transport={transport}
          theme={{ song, preferredSource: idx, target: replacing ? idx : undefined }}
          close={() => setRandomOpen(false)}
          apply={commit}
        />
      )}
      {dialog === 'rename' && (
        <Modal title="주제 이름 바꾸기" onClose={() => setDialog(null)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const next = renameTheme(song, idx, name);
              if (next) change(next, idx, undefined, { keepFinished: true });
              setDialog(null);
            }}
          >
            <input
              className="name-input"
              aria-label="주제 이름"
              maxLength={60}
              value={name}
              placeholder={label}
              onChange={(event) => setName(event.currentTarget.value)}
            />
            <div className="modal-actions">
              <button className="secondary-button" type="button" onClick={() => setDialog(null)}>
                취소
              </button>
              <button className="primary-button" type="submit">
                이름 저장
              </button>
            </div>
          </form>
        </Modal>
      )}
      {dialog === 'delete' && (
        <Modal title="주제 삭제" onClose={() => setDialog(null)}>
          <p>
            <strong>
              {label} · {partBars(part)}마디
            </strong>
          </p>
          <p>
            {song.parts.length === 1 ? '삭제 후 빈 한 마디로 돌아갑니다. ' : ''}되돌리기로 복구할 수
            있어요.
          </p>
          <div className="modal-actions">
            <button className="secondary-button" onClick={() => setDialog(null)}>
              취소
            </button>
            <button
              className="primary-button"
              onClick={() => {
                const next = removeTheme(song, idx);
                if (!next) return;
                setDialog(null);
                setMode(null);
                change(next.song, next.selected, 0);
                notify('주제를 삭제했어요.');
              }}
            >
              삭제
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
