import { courseChapters } from '../lib/handbook';

/** Every chapter with its lessons, for the sidebar of the handbook. */
const payload = {
  chapters: courseChapters.map(({ id, title, lessons }) => ({
    id,
    title,
    lessons: lessons.map(({ slug, name, terms = [] }) => ({ slug, name, terms: terms.join(' ').toLowerCase() })),
  })),
};

export type HandbookPayload = typeof payload;

export const GET = () => Response.json(payload);
