import { parseRhythmHistory, parseRhythmProfile } from '../music/rhythmPractice';
import type { RhythmProfile, RhythmSummary } from '../music/rhythmPractice';
import { parseProject } from '../music/model';
import type { Project } from '../music/model';
import { parseFirstSong } from '../music/firstSong';
import type { FirstSongSession } from '../music/firstSong';
import { parseSecondSong } from '../music/secondSong';
import type { SecondSongSession } from '../music/secondSong';
import { parseThirdSong } from '../music/thirdSong';
import type { ThirdSongSession } from '../music/thirdSong';
export type Progress = { lessons: string[]; dailyDates: string[] };
let database: Promise<IDBDatabase> | undefined;
function open() {
  if (!database)
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open('muscool', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('projects', { keyPath: 'id' });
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
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('저장 작업이 중단되었습니다.'));
  });
}
export const storage = {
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
  async loadThirdSong(): Promise<ThirdSongSession | null> {
    return parseThirdSong(await transaction('settings', 'readonly', (s) => s.get('thirdSong')));
  },
  async loadSecondSong(): Promise<SecondSongSession | null> {
    return parseSecondSong(await transaction('settings', 'readonly', (s) => s.get('secondSong')));
  },
  async loadFirstSong(): Promise<FirstSongSession | null> {
    return parseFirstSong(await transaction('settings', 'readonly', (s) => s.get('firstSong')));
  },
  async saveWorkspace(
    project: Project,
    firstSong: FirstSongSession | null,
    secondSong: SecondSongSession | null,
    thirdSong: ThirdSongSession | null,
  ) {
    // Commit the draft and course together so a reload never mixes their revisions.
    await transaction('settings', 'readwrite', (s) => {
      s.put(project, 'draft');
      s.put(thirdSong, 'thirdSong');
      s.put(secondSong, 'secondSong');
      return s.put(firstSong, 'firstSong');
    });
  },
  async loadDraft(): Promise<Project | undefined> {
    const value = await transaction('settings', 'readonly', (s) => s.get('draft'));
    return value ? parseProject(value) : undefined;
  },
  async saveDraft(project: Project) {
    await transaction('settings', 'readwrite', (s) => s.put(project, 'draft'));
  },
  async listProjects(): Promise<Project[]> {
    const values = await transaction('projects', 'readonly', (s) => s.getAll());
    return values.map(parseProject).sort((a, b) => b.updatedAt - a.updatedAt);
  },
  async saveProject(project: Project) {
    await transaction('projects', 'readwrite', (s) => s.put(project));
  },
  async deleteProject(id: string) {
    await transaction('projects', 'readwrite', (s) => s.delete(id));
  },
  async loadProgress(): Promise<Progress> {
    const value = await transaction('settings', 'readonly', (s) => s.get('progress'));
    if (!value || !Array.isArray(value.lessons) || !Array.isArray(value.dailyDates))
      return { lessons: [], dailyDates: [] };
    return {
      lessons: value.lessons.filter((s: unknown) => typeof s === 'string'),
      dailyDates: value.dailyDates.filter((s: unknown) => typeof s === 'string'),
    };
  },
  async saveProgress(progress: Progress) {
    await transaction('settings', 'readwrite', (s) => s.put(progress, 'progress'));
  },
};
