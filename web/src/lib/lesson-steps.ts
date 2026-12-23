import {
  casesFor,
  findDemoScripts,
  lessonSection,
  lessons,
  questions,
  relatedLessons,
  type Lesson,
} from './handbook';
import { loadDeepDive, renderCodeBlock, renderInline, renderMarkdown, splitIntoBullets, stripMarks } from './markdown';

export type Act = 'learn' | 'try' | 'deeper' | 'check' | 'done';

export type StepKind = 'idea' | 'try' | 'html' | 'use' | 'why' | 'variants' | 'shipped' | 'recall' | 'check' | 'finish';

export interface LessonStep {
  id: string;
  title: string;
  act: Act;
  kind: StepKind;
  html?: string;
}

export interface RecallCard {
  /** The sentence, with a [data-gap] button in place of every key term. */
  html: string;
  terms: string[];
}

export interface Recall {
  cards: RecallCard[];
  tiles: string[];
}

export const ACT_LABELS: Record<Act, string> = {
  learn: 'Learn',
  try: 'Try it',
  deeper: 'Go deeper',
  check: 'Check',
  done: 'Done',
};

export const GEOMETRY_MARKER = '<!--shadow-geometry-->';

// Lesson-authored headings must not reuse the ids of the page's own steps and sections.
const RESERVED_IDS = new Set([
  'idea', 'simulation', 'science', 'variants', 'shipped-games', 'timeline',
  'recall', 'check', 'prove', 'sources', 'related', 'finish',
]);
const safeId = (id: string) => (RESERVED_IDS.has(id) ? `notes-${id}` : id);
const safeIds = (html: string) => html.replace(/\sid="([^"]+)"/g, (_match, id: string) => ` id="${safeId(id)}"`);
const slugify = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const PAGE_SECTIONS = new Set([
  'When to use it', 'Implementation example', 'Common mistakes', 'Common myths', 'Why it matters today', 'Timeline',
]);

/** A myth is written as “the claim” followed by the answer. */
function parseMyth(text: string) {
  const [, claim, answer] = text.match(/^“([^”]+)”\s*(.+)$/s) ?? [];
  return claim ? { claim, answer } : undefined;
}

const contents = new WeakMap<Lesson, ReturnType<typeof readContent>>();

/** The steps of a lesson and what they say. A lesson is asked for once per step and on two pages, so the answer is kept. */
export function lessonContent(lesson: Lesson) {
  const content = contents.get(lesson) ?? readContent(lesson);
  contents.set(lesson, content);
  return content;
}

function readContent(lesson: Lesson) {
  const deepDive = loadDeepDive(lesson.slug, (code, lang) =>
    lesson.slug === 'shadow-maps' && lang === 'text' && code.includes('C0') ? GEOMETRY_MARKER : renderCodeBlock(code, lang),
  );
  const chunks = deepDive ? safeIds(deepDive.html).split(/(?=<h2[\s>])/) : [];

  const implementation = lessonSection(lesson, 'Implementation example');
  const hasCode = implementation.includes('```');
  // An example without code walks through the demo or its numbers, so it belongs beside the demo.
  const guide = implementation && !hasCode && !deepDive ? safeIds(renderMarkdown(implementation).html) : '';
  const mistakes = splitIntoBullets(lessonSection(lesson, 'Common mistakes'));
  const myth = parseMyth(lessonSection(lesson, 'Common myths'));
  const whenToUse = lessonSection(lesson, 'When to use it');
  const whyToday = lessonSection(lesson, 'Why it matters today');
  const timeline = lessonSection(lesson, 'Timeline')
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [year, ...rest] = line.split('|');
      return { year, text: rest.join('|') };
    });
  const studies = casesFor(lesson.slug);

  const deepSteps = chunks.map((chunk): LessonStep => {
    const id = chunk.match(/<h2[^>]*\bid="([^"]+)"/)?.[1] ?? '';
    const heading = deepDive!.headings.find((item) => item.level === 2 && safeId(item.id) === id);
    return {
      id,
      title: heading ? stripMarks(heading.text) : id,
      act: 'deeper',
      kind: 'html',
      html: chunk.replace(/(<h2[^>]*?)\s+id="[^"]*"/, '$1'),
    };
  });

  const shortSteps: (LessonStep | false | '' | undefined)[] = [
    hasCode && {
      id: 'implementation',
      title: 'Build it',
      act: 'deeper',
      kind: 'html',
      html: `<h2>Build it</h2>${safeIds(renderMarkdown(implementation).html)}`,
    },
    ...lesson.sections
      .filter(([title]) => !PAGE_SECTIONS.has(title))
      .map(([title, body]): LessonStep => ({
        id: safeId(slugify(title)),
        title,
        act: 'deeper',
        kind: 'html',
        html: `<h2>${renderInline(title)}</h2>${safeIds(renderMarkdown(body).html)}`,
      })),
    (whenToUse || whyToday || mistakes.length > 0 || myth) && {
      id: 'when-to-use-it',
      title: mistakes.length > 0 ? 'Use it well' : 'Why it matters',
      act: 'deeper',
      kind: 'use',
    },
  ];

  const steps = [
    { id: 'idea', title: 'The idea', act: 'learn', kind: 'idea' },
    findDemoScripts(lesson.slug) && { id: 'simulation', title: 'Try it', act: 'try', kind: 'try' },
    lesson.brain && { id: 'science', title: 'Why it works on a player', act: 'deeper', kind: 'why' },
    ...(deepDive ? deepSteps : shortSteps),
    lesson.family && { id: 'variants', title: 'Compare the variants', act: 'deeper', kind: 'variants' },
    (studies.length > 0 || timeline.length > 0) && {
      id: studies.length ? 'shipped-games' : 'timeline',
      title: studies.length ? 'In shipped games' : 'Timeline',
      act: 'deeper',
      kind: 'shipped',
    },
    { id: 'recall', title: 'Fill the gaps', act: 'check', kind: 'recall' },
    questions[lesson.slug] && { id: 'prove', title: 'Answer the question', act: 'check', kind: 'check' },
    { id: 'finish', title: 'Done', act: 'done', kind: 'finish' },
  ].filter((step): step is LessonStep => Boolean(step));

  return { steps, isDeep: Boolean(deepDive), guide, mistakes, myth, whenToUse, whyToday, timeline, studies };
}

const TERM = /==([^=\n]+?)==/g;
const FEWEST_TILES = 4;
const termsOf = (lesson: Lesson) => [...lesson.text.matchAll(TERM)].map(([, term]) => stripMarks(term));
const wordCount = (text: string) => text.split(/\s+/).length;

/** Turns the sentences that carry ==key terms== into gaps, with tiles to fill them and a few wrong ones. */
export function lessonRecall(lesson: Lesson): Recall {
  const sentences: string[] = [];
  let open = '';
  for (const { segment } of new Intl.Segmenter('en', { granularity: 'sentence' }).segment(lesson.text)) {
    open += segment;
    // The segmenter can stop inside a marked term; keep reading until every mark is closed.
    if ((open.match(/==/g)?.length ?? 0) % 2) continue;
    if (open.includes('==')) sentences.push(open.trim());
    open = '';
  }

  const cards = sentences.map((sentence): RecallCard => {
    const terms: string[] = [];
    const held = sentence.replace(TERM, (_match, term: string) => `\u0001${terms.push(stripMarks(term)) - 1}\u0001`);
    const html = renderInline(held).replace(
      /\u0001(\d+)\u0001/g,
      (_match, index: string) => `<button type="button" class="gap" data-gap="${index}" aria-label="Gap"></button>`,
    );
    return { html, terms };
  });

  const right = [...new Set(cards.flatMap(({ terms }) => terms))];
  const text = stripMarks(lesson.text).toLowerCase();
  const sizes = right.map(wordCount);
  const wanted = Math.max(2, FEWEST_TILES - right.length);
  const nearby = [...relatedLessons(lesson), ...lessons.filter((item) => item.category_id === lesson.category_id && item !== lesson)];
  const wrong = [...new Set(nearby.flatMap(termsOf))]
    .filter((term) => !text.includes(term.toLowerCase()) && !/\d/.test(term))
    .sort((a, b) => Number(!sizes.includes(wordCount(a))) - Number(!sizes.includes(wordCount(b))))
    .slice(0, wanted);
  return { cards, tiles: [...right, ...wrong].sort((a, b) => a.localeCompare(b)) };
}
