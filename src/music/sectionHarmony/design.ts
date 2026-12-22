import { partBars, type Song } from '../song';
import { patterns } from './patterns';
import { plan } from './plan';
import { rank } from './rank';
import type { Pattern, Progression, Settings } from './types';

export const patternId = (pattern: Pattern) => pattern.genre + '-' + pattern.name;

export function defaults(song: Song, idx: number, arranged: boolean): Settings {
  const part = song.parts[idx];
  return {
    genre: '전체',
    mood: '자유',
    development: partBars(part) > 4 ? '변형' : '반복',
    color: '원형',
    melody: part.melody.some((n) => n !== null),
    bass: !!part.bassline?.some((n) => n !== null),
    connect:
      arranged &&
      !!(song.parts[idx - 1]?.harmony.chords.at(-1) || song.parts[idx + 1]?.harmony.chords[0]),
    locked: [],
  };
}

export function recommend(song: Song, idx: number, settings: Settings, selected = '') {
  const original = song.parts[idx].harmony.chords;
  const locked = new Set(settings.locked);
  const options = patterns(song)
    .filter((p) => settings.genre === '전체' || settings.genre === p.genre)
    .map((pattern) => {
      const proposed = plan(pattern, song, original.length, settings.development, settings.color);
      const chords = original.map((chord, i) => (locked.has(i) ? chord : proposed[i]));
      return { pattern, chords };
    });
  // A short section or locked bars can make different templates sound identical.
  // Keep the chosen template available as locks are toggled, even if a
  // higher-scoring template produces the same chords while locked.
  const ranked = rank(song, idx, settings, options);
  const preferred = ranked.find(({ pattern }) => patternId(pattern) === selected);
  const seen = new Set<string>();
  if (preferred) seen.add(preferred.chords.join('|'));
  return ranked.filter((candidate) => {
    if (candidate === preferred) return true;
    const id = candidate.chords.join('|');
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export function harmonyDraft(song: Song, idx: number, choice: Progression) {
  const section = song.parts[idx];
  const chords = [...choice.chords];
  const changed = chords.filter((id, i) => id !== section.harmony.chords[i]).length;
  const parts = [...song.parts];
  parts[idx] = { ...section, harmony: { ...section.harmony, chords } };
  return { draft: { ...song, parts }, changed };
}
