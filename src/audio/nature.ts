import type { Nature } from '../music/nature';

// Blend the head into the tail before looping back to the sample after the head.
export function blendLoop(buffer: AudioBuffer) {
  const overlap = Math.min(Math.round(buffer.sampleRate * 2), Math.floor(buffer.length / 4));
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const row = buffer.getChannelData(c);
    for (let i = 0; i < overlap; i++) {
      const angle = ((i / overlap) * Math.PI) / 2;
      const j = row.length - overlap + i;
      row[j] = row[j] * Math.cos(angle) + row[i] * Math.sin(angle);
    }
  }
  return { buffer, loopStart: overlap / buffer.sampleRate };
}

export class NatureLoadError extends Error {}
const cache = new Map<string, Promise<ReturnType<typeof blendLoop>>>();
export function loadNature(ctx: BaseAudioContext, id: Nature) {
  const key = ctx.sampleRate + '/' + id;
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }
  const pending = fetch(import.meta.env.BASE_URL + 'nature/' + id + '.mp3')
    .then((response) => {
      if (!response.ok) throw new Error(response.statusText);
      return response.arrayBuffer();
    })
    .then((data) => ctx.decodeAudioData(data))
    .then(blendLoop)
    .catch(() => {
      if (cache.get(key) === pending) cache.delete(key);
      throw new NatureLoadError(id);
    });
  cache.set(key, pending);
  // Keep the current pair and one recently auditioned recording.
  if (cache.size > 3) cache.delete(cache.keys().next().value!);
  return pending;
}
