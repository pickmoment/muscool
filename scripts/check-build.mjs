import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const dist = new URL('../dist/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('.vite/manifest.json', dist), 'utf8'));
const chunks = Object.values(manifest);

// GitHub Pages serves the app below a repository path.
const html = readFileSync(new URL('index.html', dist), 'utf8');
assert.match(html, /rel="manifest" href="\.\/manifest\.webmanifest"/);
const app = JSON.parse(readFileSync(new URL('manifest.webmanifest', dist), 'utf8'));
assert(app.name && app.short_name);
assert.equal(app.display, 'standalone');
assert.equal(app.start_url, './');
assert.equal(app.scope, './');
assert(statSync(new URL('sw.js', dist)).size > 0);
for (const size of [192, 512]) {
  const icon = app.icons.find(
    (item) => item.sizes === `${size}x${size}` && (item.purpose ?? 'any') === 'any',
  );
  assert(icon && icon.type === 'image/png', '설치 아이콘 누락 ' + size);
}
for (const icon of app.icons) {
  const file = new URL(icon.src, dist);
  assert(file.href.startsWith(dist.href), '설치 경로 밖의 아이콘 ' + icon.src);
  const png = readFileSync(file);
  assert.equal(png.toString('ascii', 1, 4), 'PNG');
  assert.equal(icon.sizes, `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`);
}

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
  'MeditationStart',
  'InstrumentBrowser',
  'TemplateStart',
  'OtherStarts',
  'Composer',
  'NewBarCreator',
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
  'Theory',
  'Remix',
  'LessonDetail',
  'SceneLab',
  'ToolGuide',
  'Daily',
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
console.log(
  '빌드 검증 완료 · 시작 JS %d개 · 동적 모듈 %d개',
  initial.size,
  chunks.filter((c) => c.isDynamicEntry).length,
);
