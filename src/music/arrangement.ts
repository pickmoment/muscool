import { CHORDS } from './chords';
import { NOTE_ROWS, sectionOf } from './model';
import type { MusicSection, Project, SectionId } from './model';
export function getSection(project: Project, id: SectionId): MusicSection {
  return !project.arrangement || project.arrangement.active === id
    ? sectionOf(project)
    : sectionOf(project.arrangement.sections[id]);
}
export function syncArrangement(project: Project): Project {
  if (!project.arrangement) return project;
  return {
    ...project,
    arrangement: {
      ...project.arrangement,
      sections: {
        ...project.arrangement.sections,
        [project.arrangement.active]: sectionOf(project),
      },
    },
  };
}
export function createArrangement(source: Project): Project {
  const project = structuredClone(source),
    a = sectionOf(source);
  project.id = crypto.randomUUID();
  project.name = '반복과 변화로 만든 음악';
  project.updatedAt = Date.now();
  project.arrangement = { sections: { A: a, B: sectionOf(a) }, order: ['A', 'B'], active: 'A' };
  return project;
}
export function selectSection(project: Project, id: SectionId): Project {
  const next = syncArrangement(project);
  if (!next.arrangement) throw new Error('먼저 편곡을 시작해 주세요.');
  return {
    ...next,
    ...sectionOf(next.arrangement.sections[id]),
    arrangement: { ...next.arrangement, active: id },
  };
}
export function updateSection(project: Project, id: SectionId, section: MusicSection): Project {
  const next = syncArrangement(project);
  if (!next.arrangement) throw new Error('먼저 편곡을 시작해 주세요.');
  return {
    ...next,
    ...(next.arrangement.active === id ? sectionOf(section) : {}),
    arrangement: {
      ...next.arrangement,
      sections: { ...next.arrangement.sections, [id]: sectionOf(section) },
    },
  };
}
export function setArrangementOrder(project: Project, order: [SectionId, SectionId]): Project {
  if (!project.arrangement || !order.every((id) => id === 'A' || id === 'B'))
    throw new Error('구간 순서가 올바르지 않습니다.');
  return {
    ...syncArrangement(project),
    arrangement: { ...syncArrangement(project).arrangement!, order: [...order] },
  };
}
export function sectionKey(section: MusicSection) {
  return JSON.stringify(sectionOf(section));
}
export function audibleSectionKey(section: MusicSection) {
  return JSON.stringify([
    section.volumes.drums > 0 && Object.values(section.drums).some((row) => row.some(Boolean))
      ? [section.volumes.drums, section.drums]
      : null,
    section.volumes.melody > 0 && section.melody.some((n) => n !== null)
      ? [section.volumes.melody, section.instrument, section.melody]
      : null,
    section.volumes.chords > 0 && section.harmony.chords.some(Boolean)
      ? [section.volumes.chords, section.harmony.chords.map((id) => (id ? CHORDS[id].notes : null))]
      : null,
    section.bassline
      ? section.volumes.bass > 0 && section.bassline.some(Boolean)
        ? [section.volumes.bass, section.bassline]
        : null
      : section.harmony.bass && section.volumes.bass > 0 && section.harmony.chords.some(Boolean)
        ? [section.volumes.bass, section.harmony.chords.map((id) => (id ? CHORDS[id].root : null))]
        : null,
  ]);
}
export function hasAudibleMaterial(section: MusicSection) {
  const { chords, bass, patterns } = section.harmony;
  return (
    (section.volumes.drums > 0 && Object.values(section.drums).some((row) => row.some(Boolean))) ||
    (section.volumes.melody > 0 && section.melody.some((n) => n !== null)) ||
    (section.volumes.bass > 0 && section.bassline?.some(Boolean)) ||
    chords.some((chord, bar) => {
      if (!chord) return false;
      const pattern = patterns?.[bar];
      return (
        (section.volumes.chords > 0 && (!pattern || pattern.chords.length > 0)) ||
        (!section.bassline &&
          section.volumes.bass > 0 &&
          (pattern ? pattern.bass.length > 0 : bass))
      );
    })
  );
}
export function varySection(
  project: Project,
  kind: 'space' | 'melody' | 'chord',
  id = project.arrangement?.active ?? 'B',
): Project {
  const section = getSection(project, id);
  if (kind === 'space') section.drums.hat = section.drums.hat.map((on, i) => on && i % 4 === 0);
  if (kind === 'melody') {
    const last = section.melody.reduce<number>((found, n, i) => (n !== null ? i : found), -1);
    if (last >= 0)
      section.melody[last] =
        NOTE_ROWS[
          (NOTE_ROWS.indexOf(section.melody[last] as (typeof NOTE_ROWS)[number]) + 1) %
            NOTE_ROWS.length
        ];
  }
  if (kind === 'chord') section.harmony.chords[3] = section.harmony.chords[3] === 'C' ? 'G' : 'C';
  return updateSection(project, id, section);
}
export function playbackLength(project: Project, arranged = false) {
  return arranged && project.arrangement ? project.arrangement.order.length * 64 : 64;
}
export function playbackFrame(
  project: Project,
  step: number,
  arranged = false,
): { section: MusicSection; step: number } | null {
  if (!Number.isInteger(step) || step < 0 || step >= playbackLength(project, arranged)) return null;
  if (!arranged || !project.arrangement) return { section: project, step };
  const id = project.arrangement.order[Math.floor(step / 64)];
  // Return immutable references in the audio scheduler; no deep copies in the timing path.
  return {
    section: project.arrangement.active === id ? project : project.arrangement.sections[id],
    step: step % 64,
  };
}
export function projectBars(project: Project) {
  return project.arrangement ? project.arrangement.order.length * 4 : 4;
}
