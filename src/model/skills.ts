/** File-name form of a skill name: "Hunter's Resolve" -> "hunter-s-resolve". */
export const skillSlug = (skill: string): string =>
  skill
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Where a class's skill icon is served from (files live in public/skill-icons/). */
export const skillIconPath = (classId: string, skill: string): string => `skill-icons/${classId}/${skillSlug(skill)}.webp`;
