// Root pitches are concert MIDI numbers. See scripts/prepare-studio-samples.py.
function layered(prefix: string, roots: number[]) {
  return roots.map((midi) => {
    const id = `${prefix}-${midi}`;
    return { midi, id, softId: id + '-soft' };
  });
}

export const premiumKeys = {
  studioPiano: layered(
    'studioPiano',
    Array.from({ length: 23 }, (_, i) => 30 + i * 3),
  ),
  studioStrings: layered(
    'studioStrings',
    [36, 40, 43, 47, 50, 53, 55, 57, 59, 62, 66, 69, 72, 76, 79, 83, 86],
  ),
  studioGuitar: [
    40, 43, 45, 47, 48, 50, 52, 55, 57, 59, 60, 62, 64, 67, 69, 72, 76, 79, 81, 84,
  ].map((midi) => ({ midi, id: `studioGuitar-${midi}` })),
};
