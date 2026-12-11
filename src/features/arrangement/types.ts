import type { SectionId } from '../../music/model';
export type AuditionView = {
  order: [SectionId, SectionId] | null;
  section: SectionId | null;
  label: string;
};
