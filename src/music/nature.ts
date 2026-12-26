export const natureNames = {
  rain: '빗소리',
  shower: '떨어지는 빗방울',
  waves: '파도 소리',
  shore: '자갈 해변',
  stream: '시냇물',
  birds: '숲속 새소리',
  wind: '숲바람',
  night: '밤의 풀벌레',
  fire: '장작불',
  forest: '여름 숲',
} as const;
export type Nature = keyof typeof natureNames;
export type NatureTone = { bass: number; treble: number; speed: number };
export const neutralTone: NatureTone = { bass: 0, treble: 0, speed: 100 };
export type MeditationMix = {
  nature: 'none' | Nature;
  level: number;
  reverb: number;
  tone?: NatureTone;
  layer?: { nature: Nature; level: number };
};

function isNature(value: unknown): value is Nature {
  return typeof value === 'string' && Object.hasOwn(natureNames, value);
}

export function parseMeditationMix(mix: MeditationMix): MeditationMix {
  const within = (n: number, min = 0, max = 100) => Number.isInteger(n) && n >= min && n <= max;
  const tone = mix?.tone;
  const layer = mix?.layer;
  if (
    !mix ||
    (mix.nature !== 'none' && !isNature(mix.nature)) ||
    !within(mix.level) ||
    !within(mix.reverb) ||
    (tone !== undefined &&
      (!tone ||
        !within(tone.bass, -12, 9) ||
        !within(tone.treble, -12, 9) ||
        !within(tone.speed, 65, 135))) ||
    (layer !== undefined &&
      (!layer ||
        mix.nature === 'none' ||
        !isNature(layer.nature) ||
        layer.nature === mix.nature ||
        !within(layer.level)))
  )
    throw Error('명상 음악의 자연음과 음색 설정을 확인해 주세요.');
  return {
    nature: mix.nature,
    level: mix.level,
    reverb: mix.reverb,
    ...(tone && { tone: { bass: tone.bass, treble: tone.treble, speed: tone.speed } }),
    ...(layer && { layer: { nature: layer.nature, level: layer.level } }),
  };
}
