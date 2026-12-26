import type { BarVersion } from '../music/barVersions';
import type { MeasureElement } from '../music/measure';
import type { Study } from '../music/journey';
import { parseRhythmHistory, parseRhythmProfile } from '../music/rhythmPractice';
import type { RhythmProfile, RhythmSummary } from '../music/rhythmPractice';
import { parseSong } from '../music/song';
import type { Song } from '../music/song';
import { parsePlaybackLevels, type PlaybackLevels } from '../audio/playbackLevels';
export type Work = {
  theoryId?: string;
  study?: Study;
  course?: Record<string, { bar: number; heard: boolean }>;
  song: Song;
  versions: Song[];
  barVersions?: Record<string, BarVersion[]>;
  stage: number;
  editorTab?: MeasureElement | '베이스';
  editorBar?: number;
  editorSection?: boolean;
  part: number;
  free: boolean;
};
export type Progress = {
  theory?: import('../features/theory/progress').TheoryProgress;
  checked?: string[];
  notes?: Record<string, string>;
  lessons: string[];
  dailyDates: string[];
  focus?: { id: string; stage: number };
};
let database: Promise<IDBDatabase> | undefined;
function open() {
  if (!database)
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open('muscool-composer', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('projects', { keyPath: 'song.id' });
        request.result.createObjectStore('settings');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        database = undefined;
        reject(request.error);
      };
    });
  return database;
}
async function transaction<T>(
  store: 'projects' | 'settings',
  mode: IDBTransactionMode,
  action: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = action(tx.objectStore(store));
    // Explicit commit also starts flushing writes before a tab is closed.
    if (mode === 'readwrite') tx.commit?.();
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('저장 작업이 중단되었습니다.'));
  });
}
export const storage = {
  async loadPlaybackLevels(): Promise<PlaybackLevels> {
    return parsePlaybackLevels(
      await transaction('settings', 'readonly', (s) => s.get('playbackLevels')),
    );
  },
  async savePlaybackLevels(levels: PlaybackLevels) {
    await transaction('settings', 'readwrite', (s) => s.put(levels, 'playbackLevels'));
  },
  async loadRhythmProfile(): Promise<RhythmProfile> {
    return parseRhythmProfile(
      await transaction('settings', 'readonly', (s) => s.get('rhythmProfile')),
    );
  },
  async saveRhythmProfile(profile: RhythmProfile) {
    await transaction('settings', 'readwrite', (s) => s.put(profile, 'rhythmProfile'));
  },
  async loadRhythmHistory(): Promise<RhythmSummary[]> {
    return parseRhythmHistory(
      await transaction('settings', 'readonly', (s) => s.get('rhythmHistory')),
    );
  },
  async saveRhythmHistory(history: RhythmSummary[]) {
    await transaction('settings', 'readwrite', (s) => s.put(history.slice(-20), 'rhythmHistory'));
  },
  async works() {
    const data: Work[] = await transaction('projects', 'readonly', (s) => s.getAll());
    // One invalid project must not prevent the rest of the library from loading.
    const works: Work[] = [];
    for (const work of data) {
      try {
        works.push({ ...work, song: parseSong(work.song), versions: work.versions.map(parseSong) });
      } catch {
        continue;
      }
    }
    works.sort((a, b) => b.song.updatedAt - a.song.updatedAt);
    return { works, skipped: data.length - works.length };
  },
  async put(work: Work) {
    await transaction('projects', 'readwrite', (s) => s.put(work));
  },
  async remove(id: string) {
    await transaction('projects', 'readwrite', (s) => s.delete(id));
  },
  async loadProgress(): Promise<Progress> {
    const value = await transaction('settings', 'readonly', (s) => s.get('progress'));
    if (!value || !Array.isArray(value.lessons) || !Array.isArray(value.dailyDates))
      return { lessons: [], dailyDates: [] };
    return {
      ...(value.theory && typeof value.theory === 'object' && { theory: value.theory }),
      focus:
        typeof value.focus?.id === 'string' && Number.isInteger(value.focus.stage)
          ? { id: value.focus.id, stage: value.focus.stage }
          : undefined,
      notes:
        value.notes && typeof value.notes === 'object'
          ? Object.fromEntries(
              Object.entries(value.notes).filter(
                (entry): entry is [string, string] => typeof entry[1] === 'string',
              ),
            )
          : {},
      checked: Array.isArray(value.checked)
        ? value.checked.filter((s: unknown) => typeof s === 'string')
        : [],
      lessons: value.lessons.filter((s: unknown) => typeof s === 'string'),
      dailyDates: value.dailyDates.filter((s: unknown) => typeof s === 'string'),
    };
  },
  async saveProgress(progress: Progress) {
    await transaction('settings', 'readwrite', (s) => s.put(progress, 'progress'));
  },
};
