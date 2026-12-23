import type { SourceEntry, SourcesPayload } from '../lib/resources';

const SAVED_KEY = 'gfg.saved';
const BATCH = 40;
const NAMED = 2;

function savedKeys(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]') as string[]);
  } catch {
    return new Set();
  }
}

/**
 * Search, formats and saved sources. A search or the saved list replaces the page with results from
 * every chapter. A format does the same on the overview, and narrows the lists of a chapter in place.
 */
export function mountSources(root: HTMLElement) {
  const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const field = find<HTMLInputElement>('[data-find]');
  const base = find('[data-base]');
  const results = find('[data-results]');
  const list = find('[data-results-list]');
  const title = find('[data-results-title]');
  const more = find<HTMLButtonElement>('[data-results-more]');
  const empty = find('[data-results-empty]');
  const savedLink = find('[data-saved-link]');
  const formats = [...root.querySelectorAll<HTMLButtonElement>('[data-format-choice]')];
  const orders = [...root.querySelectorAll<HTMLButtonElement>('[data-order]')];
  const blank = find<HTMLTemplateElement>('[data-blank]').content.querySelector<HTMLElement>('.source')!;
  const groups = [...base.querySelectorAll<HTMLElement>('[data-lesson-sources]')];
  const pageCounts = new Map(formats.map((button) => [button.dataset.formatChoice!, button.querySelector('small')?.textContent ?? '']));
  const inChapter = Boolean(root.dataset.chapter);
  const saved = savedKeys();

  const query = new URLSearchParams(location.search);
  let format = formats.find(({ dataset }) => dataset.formatChoice === query.get('kind'))?.dataset.formatChoice ?? '';
  let onlySaved = query.has('saved');
  let order = 'used';
  let matches: SourceEntry[] = [];
  let shown = 0;
  let catalog: Promise<SourcesPayload> | undefined;
  let turn = 0;
  field.value = query.get('q') ?? '';

  const load = () =>
    (catalog ??= fetch(root.dataset.json!)
      .then((response) => response.json() as Promise<SourcesPayload>)
      .catch((error) => {
        catalog = undefined;
        throw error;
      }));

  function paintSaved() {
    root.querySelectorAll<HTMLElement>('.source').forEach((row) => {
      row.querySelector('[data-save]')!.setAttribute('aria-pressed', String(saved.has(row.dataset.source!)));
    });
    savedLink.hidden = saved.size === 0;
    find('[data-saved-count]').textContent = String(saved.size);
  }

  function paintTools(count?: (id: string) => number) {
    formats.forEach((button) => {
      const id = button.dataset.formatChoice!;
      button.setAttribute('aria-pressed', String(id === format));
      const label = button.querySelector('small');
      if (!label) return;
      label.textContent = count ? String(count(id)) : pageCounts.get(id)!;
      button.disabled = label.textContent === '0' && id !== format;
    });
    orders.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.order === order)));
    if (onlySaved) savedLink.setAttribute('aria-current', 'page');
    else savedLink.removeAttribute('aria-current');
  }

  function rowOf(entry: SourceEntry, lessons: SourcesPayload['lessons']) {
    const row = blank.cloneNode(true) as HTMLElement;
    const part = (name: string) => row.querySelector<HTMLElement>(`[data-${name}]`)!;
    row.dataset.source = entry.key;
    row.querySelector('use')!.setAttribute('href', `#format-${entry.format}`);
    const link = part('title') as HTMLAnchorElement;
    link.href = entry.url;
    link.textContent = entry.title;
    part('line').textContent = entry.line;
    // Odd pieces are the text between a pair of backticks.
    part('why').replaceChildren(
      ...(entry.why ?? '').split('`').map((piece, index) => {
        if (index % 2 === 0) return piece;
        const code = document.createElement('code');
        code.textContent = piece;
        return code;
      }),
    );
    part('used').replaceChildren(
      'Used in ',
      ...entry.lessons.slice(0, NAMED).flatMap((slug, index) => {
        const lesson = document.createElement('a');
        lesson.href = `${root.dataset.lessons}${slug}/`;
        lesson.textContent = lessons[slug].name;
        return index ? [', ', lesson] : [lesson];
      }),
      entry.lessons.length > NAMED ? ` and ${entry.lessons.length - NAMED} more` : '',
    );
    part('save').setAttribute('aria-label', `Save ${entry.title}`);
    return row;
  }

  function showMore(lessons: SourcesPayload['lessons']) {
    list.append(...matches.slice(shown, shown + BATCH).map((entry) => rowOf(entry, lessons)));
    shown = Math.min(shown + BATCH, matches.length);
    more.hidden = shown >= matches.length;
    paintSaved();
  }

  async function showResults(text: string) {
    const mine = ++turn;
    const { rows, lessons } = await load();
    // A newer search has started while this one waited for the catalog.
    if (mine !== turn) return;
    const terms = text.toLowerCase().split(/\s+/).filter(Boolean);
    const has = (value: string) => terms.every((term) => value.includes(term));
    const named = (entry: SourceEntry) => has(`${entry.title} ${entry.line}`.toLowerCase());
    const pool = rows.filter(
      (entry) =>
        (!onlySaved || saved.has(entry.key)) &&
        (terms.length === 0 ||
          named(entry) ||
          has([entry.title, entry.line, entry.why, entry.doi, ...entry.lessons.flatMap((slug) => [lessons[slug].name, lessons[slug].search])].join(' ').toLowerCase())),
    );
    matches = pool.filter((entry) => !format || entry.format === format);
    if (order === 'new') matches.sort((a, b) => b.year - a.year);
    // What the words name comes before what only mentions them.
    else if (terms.length) matches.sort((a, b) => Number(named(b)) - Number(named(a)));

    paintTools((id) => pool.filter((entry) => entry.format === id).length);
    const count = matches.length.toLocaleString('en');
    const what = matches.length === 1 ? 'source' : 'sources';
    title.textContent = text ? `${count} ${what} for “${text}”` : onlySaved ? `${count} saved` : `${count} ${what}`;
    empty.hidden = matches.length > 0;
    empty.textContent = text ? 'Try fewer or shorter words.' : 'Press the bookmark on a source to keep it here. It stays in this browser.';
    list.replaceChildren();
    shown = 0;
    showMore(lessons);
    base.hidden = true;
    results.hidden = false;
  }

  function showPage() {
    turn++;
    base.hidden = false;
    results.hidden = true;
    paintTools();
    groups.forEach((group) => {
      const rows = [...group.querySelectorAll<HTMLElement>('.source')];
      rows.forEach((row) => (row.hidden = Boolean(format) && row.dataset.format !== format));
      group.hidden = rows.every((row) => row.hidden);
    });
  }

  function update() {
    const text = field.value.trim();
    const search = new URLSearchParams();
    if (format) search.set('kind', format);
    if (text) search.set('q', text);
    if (onlySaved) search.set('saved', '1');
    history.replaceState(null, '', `${location.pathname}${search.size ? `?${search}` : ''}`);
    root.toggleAttribute('data-searching', Boolean(text || onlySaved || (format && !inChapter)));
    if (root.hasAttribute('data-searching')) showResults(text).catch(console.error);
    else showPage();
  }

  field.addEventListener('input', update);
  field.addEventListener('focus', () => void load().catch(console.error), { once: true });
  field.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !field.value) return;
    event.preventDefault();
    field.value = '';
    update();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
    if (document.activeElement?.matches('input, select, textarea')) return;
    event.preventDefault();
    field.focus();
  });
  orders.forEach((button) =>
    button.addEventListener('click', () => {
      order = button.dataset.order!;
      update();
    }),
  );
  more.addEventListener('click', async () => showMore((await load()).lessons));

  root.addEventListener('click', (event) => {
    const target = event.target as Element;
    const choice = target.closest<HTMLElement>('[data-format-choice], [data-format-link]');
    if (choice) {
      event.preventDefault();
      format = choice.dataset.formatChoice ?? choice.dataset.formatLink!;
      update();
      if ('formatLink' in choice.dataset) scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    if (!target.closest('[data-save]')) return;
    const { source } = target.closest<HTMLElement>('.source')!.dataset;
    if (!saved.delete(source!)) saved.add(source!);
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify([...saved]));
    } catch {
      // Storage blocked: saved for this page view only.
    }
    paintSaved();
  });

  find('[data-source-tools]').hidden = false;
  paintSaved();
  update();
}
