import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';

const dist = new URL('../dist/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('.vite/manifest.json', dist), 'utf8'));
const chunks = Object.values(manifest);

// Vite may assign opaque keys to entries shared by multiple routes. Follow the
// actual emitted graph instead of inferring dependencies from filenames.
function dependencies(key, found = new Set(), visiting = new Set()) {
  assert(!visiting.has(key), '순환 참조 발견 ' + [...visiting, key].join(' → '));
  if (found.has(key)) return found;
  const chunk = manifest[key];
  assert(chunk, '누락된 모듈 ' + key);
  visiting.add(key);
  for (const imported of chunk.imports ?? []) dependencies(imported, found, visiting);
  visiting.delete(key);
  found.add(key);
  return found;
}

const initial = dependencies('index.html');
for (const key of Object.keys(manifest)) {
  const chunk = manifest[key];
  dependencies(key);
  for (const id of chunk.dynamicImports ?? []) assert(manifest[id], '누락된 동적 모듈 ' + id);
  for (const file of [chunk.file, ...(chunk.css ?? []), ...(chunk.assets ?? [])]) {
    assert(statSync(new URL(file, dist)).size > 0, '비어 있는 파일 ' + file);
  }
  if (initial.has(key)) assert(!chunk.isDynamicEntry, '시작 시 함께 로드되는 모듈 ' + key);
}

for (const name of [
  'Launcher',
  'MotifStart',
  'HarmonyStart',
  'BeatStart',
  'PlanStart',
  'EnsembleStart',
  'InstrumentBrowser',
  'TemplateStart',
  'OtherStarts',
  'Composer',
  'RhythmDesigner',
  'HarmonyDesigner',
  'MelodyDesigner',
  'BassDesigner',
  'TextureDesigner',
  'OrchestraDesigner',
  'StructureDesigner',
  'SongReview',
  'StemExport',
  'TransitionDesigner',
  'melody',
  'rhythm',
  'harmony',
  'bass',
  'Workspace',
  'Studio',
  'Collection',
  'Journeys',
  'Lessons',
  'Remix',
  'LessonDetail',
  'SceneLab',
  'ToolGuide',
  'Daily',
  'samples',
]) {
  assert(
    chunks.some((c) => c.name === name && c.isDynamicEntry),
    '동적 모듈을 확인하세요 ' + name,
  );
}
for (const name of ['music', 'audio']) {
  assert(
    chunks.some((c) => c.file.startsWith('assets/engine/' + name + '-')),
    '엔진 모듈 누락 ' + name,
  );
}
const source = new URL('../public/samples/', import.meta.url);
assert(
  readFileSync(new URL('samples/CREDITS.txt', dist)).equals(
    readFileSync(new URL('CREDITS.txt', source)),
  ),
);
const recordings = readdirSync(source).filter((file) => file.endsWith('.mp3'));
assert(recordings.length, '악기 샘플이 없습니다.');
for (const file of recordings) {
  const size = statSync(new URL('samples/' + file, dist)).size;
  assert(size > 0 && size === statSync(new URL(file, source)).size, '샘플 복사 오류 ' + file);
}
console.log(
  '빌드 검증 완료 · 시작 JS %d개 · 동적 모듈 %d개 · 녹음 %d개',
  initial.size,
  chunks.filter((c) => c.isDynamicEntry).length,
  recordings.length,
);
