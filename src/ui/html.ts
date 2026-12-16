import { skillIconPath } from '../model/skills.ts';

/** Escapes text for use inside HTML markup and attribute values. */
export const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** URL of a skill's icon, under Vite's base path. */
export const skillIconUrl = (classId: string, skill: string): string => `${import.meta.env.BASE_URL}${skillIconPath(classId, skill)}`;
