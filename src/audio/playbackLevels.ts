export const playbackParts = [
  ['kick', '킥 (쿵)'],
  ['snare', '스네어 (짝)'],
  ['hat', '하이햇 (칫)'],
  ['melody', '멜로디'],
  ['chords', '화음'],
  ['bass', '베이스'],
] as const;

export type PlaybackPart = (typeof playbackParts)[number][0];
export type PlaybackLevels = Record<PlaybackPart, number>;
export const maxPlaybackLevel = 2;
export const defaultPlaybackLevels: PlaybackLevels = {
  kick: 1,
  snare: 1,
  hat: 1,
  melody: 1,
  chords: 1,
  bass: 1,
};

export function parsePlaybackLevels(value: unknown): PlaybackLevels {
  const levels = { ...defaultPlaybackLevels };
  if (!value || typeof value !== 'object') return levels;
  const saved = value as Record<string, unknown>;
  for (const [part] of playbackParts) {
    const level = saved[part];
    if (typeof level === 'number' && Number.isFinite(level))
      levels[part] = Math.min(maxPlaybackLevel, Math.max(0, level));
  }
  return levels;
}
