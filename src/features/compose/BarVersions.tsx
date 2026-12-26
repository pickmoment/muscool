import { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  barContent,
  matchesMeter,
  restoreBar,
  snapshotBar,
  type BarVersion,
} from '../../music/barVersions';
import { defaultMeter } from '../../music/meter';
import type { Editor } from './Composer';

export type BarLibrary = {
  versions: BarVersion[];
  versionsAt?: (position: number) => BarVersion[];
  save: (versions: BarVersion[]) => void;
};

export function matchingVersion(
  part: Editor['part'],
  bar: number,
  meter: typeof defaultMeter,
  versions: BarVersion[],
) {
  if (!versions.length) return;
  const content = barContent(snapshotBar(part, bar, meter), meter);
  return versions.find((v) => matchesMeter(v, meter) && barContent(v.measure, meter) === content);
}

export default function BarVersions({
  editor,
  position,
  library,
}: {
  editor: Editor;
  position: number;
  library: BarLibrary;
}) {
  const { part, bar, song, edit } = editor;
  const meter = song.meter ?? defaultMeter;
  const { versions, save } = library;
  // Dropping a different bar here can replace the library at the same position.
  const [deletion, setDeletion] = useState<{ version: BarVersion; remaining: BarVersion[] }>();
  const [working, setWorking] = useState<BarVersion>();
  const removed = deletion?.remaining === versions ? deletion.version : undefined;
  const label = position + 1 + '마디';
  const current = useMemo(() => snapshotBar(part, bar, meter), [part, bar, meter]);
  const selected = useMemo(() => {
    const content = barContent(current, meter);
    return versions.find((v) => matchesMeter(v, meter) && barContent(v.measure, meter) === content);
  }, [versions, current, meter]);

  function store() {
    const number = 1 + Math.max(versions.at(-1)?.number ?? 0, removed?.number ?? 0);
    const next = [...versions, { number, meter, measure: current }];
    if (removed) setDeletion({ version: removed, remaining: next });
    save(next);
  }

  return (
    <div className="mc-bar-versions" role="group" aria-label={label + ' 버전'}>
      <strong>{label} 버전</strong>
      {versions.map((v) => {
        const compatible = matchesMeter(v, meter);
        const title = label + ' 버전 ' + v.number;
        const hint = compatible
          ? title + ' 불러오기'
          : v.meter.signature + ' · ' + v.meter.division + '분할에서 사용 가능';
        return (
          <span key={v.number} className="mc-bar-slot">
            <button
              aria-label={title + ' 불러오기'}
              title={hint}
              aria-pressed={selected === v}
              disabled={!compatible}
              onClick={() => {
                if (selected === v) return;
                if (!selected) setWorking({ number: 0, meter, measure: current });
                edit((p) => restoreBar(p, bar, v, meter));
              }}
            >
              버전 {v.number} {selected === v ? '사용 중' : '불러오기'}
              {!compatible && (
                <small>
                  {' '}
                  · {v.meter.signature} × {v.meter.division}
                </small>
              )}
            </button>
            <button
              aria-label={title + ' 삭제'}
              title={title + ' 삭제'}
              onClick={() => {
                const remaining = versions.filter((item) => item !== v);
                setDeletion({ version: v, remaining });
                save(remaining);
              }}
            >
              <X size={14} />
            </button>
          </span>
        );
      })}
      <button
        className="mc-btn"
        disabled={!!selected}
        onClick={store}
        aria-label={label + ' 새 버전 저장'}
      >
        <Plus size={14} />새 버전 저장
      </button>
      {working && selected && matchesMeter(working, meter) && (
        <button
          className="mc-btn"
          onClick={() => {
            edit((p) => restoreBar(p, bar, working, meter));
            setWorking(undefined);
          }}
        >
          현재 편집본으로 복귀
        </button>
      )}
      {removed && (
        <button
          className="mc-link"
          onClick={() => {
            save([...versions, removed].sort((a, b) => a.number - b.number));
            setDeletion(undefined);
          }}
        >
          {removed.number}번 삭제 취소
        </button>
      )}
    </div>
  );
}
