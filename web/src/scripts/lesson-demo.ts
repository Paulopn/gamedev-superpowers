import { loadEngine } from './pixel-kit';

const STEP = 1 / 60;
const MAX_FRAME = 0.1;
const MIN_SCALE = 0.5;
const TIMER_SLACK = 2;
const POSTER_WARMUP_SECONDS = 1.0;
const POSTER_BUDGET_MS = 28;
/** A demo that is only scrolled past does not start. */
const REST_MS = 160;
/** The next demo on a page starts when the last one is ready, or after this long. */
const NEXT_MS = 400;

export async function createLessonPlayer(canvas: HTMLCanvasElement, slug: string, scripts: string, fixedScale?: number) {
  const engine = await loadEngine(...scripts.split(' '));
  const definition = engine.defs[slug];
  if (!definition) throw new Error(`Unknown demo: ${slug}`);
  const context = canvas.getContext('2d')!;
  const width = engine.U.W;
  const height = definition.h ?? 300;
  const scale = fixedScale ?? Math.min(Math.max((canvas.clientWidth * devicePixelRatio) / width, MIN_SCALE), 2);
  const params = Object.fromEntries(definition.params.map(({ k, v }) => [k, v]));
  const mouse = { x: -1, y: -1, down: false, clicked: false, inside: false };
  const input = { keys: new Set<string>(), pressed: new Set<string>(), mouse, auto: true };
  let state = definition.init(params);
  let accumulator = 0;

  canvas.width = width * scale;
  canvas.height = height * scale;
  context.scale(scale, scale);

  const advance = (seconds: number) => {
    engine._mouse = mouse;
    accumulator += seconds;
    for (; accumulator >= STEP; accumulator -= STEP) {
      definition.update(state, STEP, params, input);
      input.pressed.clear();
      mouse.clicked = false;
    }
    definition.draw(context, state, params, width, height, input);
  };

  // The first picture shows the demo a moment after its start. The time is capped so that a grid of cards stays smooth.
  const warmUp = () => {
    const start = performance.now();
    for (let elapsed = 0; elapsed < POSTER_WARMUP_SECONDS && performance.now() - start < POSTER_BUDGET_MS; elapsed += STEP) {
      definition.update(state, STEP, params, input);
    }
  };
  const draw = () => {
    engine._mouse = mouse;
    definition.draw(context, state, params, width, height, input);
  };
  warmUp();
  if (await engine.art.first(draw)) {
    // The demo may have measured a picture that was not complete yet.
    definition.dispose?.(state);
    state = definition.init(params);
    warmUp();
    draw();
  }
  return { advance, params, input, state };
}

let turn: Promise<unknown> = Promise.resolve();

/** Runs the demo of a canvas while it is on the screen, or with data-on-point only while its card is pointed at. */
export function mountLessonDemo(canvas: HTMLCanvasElement) {
  let play: ((shouldPlay: boolean) => void) | undefined;
  let active = false;
  let started = false;
  let rest = 0;

  const start = async () => {
    const { advance } = await createLessonPlayer(canvas, canvas.dataset.demo!, canvas.dataset.scripts!);
    canvas.dataset.ready = '';
    let frame = 0;
    let previous = 0;
    const interval = canvas.dataset.rate ? 1000 / Number(canvas.dataset.rate) : 0;

    const tick = (now: number) => {
      if (!canvas.isConnected) {
        cancelAnimationFrame(frame);
        observer?.disconnect();
        return;
      }
      frame = requestAnimationFrame(tick);
      if (now - previous < interval - TIMER_SLACK) return;
      advance(Math.min((now - previous) / 1000, MAX_FRAME));
      previous = now;
    };

    play = (shouldPlay) => {
      cancelAnimationFrame(frame);
      if (!shouldPlay || !canvas.isConnected) return;
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    };
    play(active);
  };

  const wake = (awake: boolean) => {
    active = awake;
    play?.(active);
    clearTimeout(rest);
    if (!active || started) return;
    rest = window.setTimeout(() => {
      turn = turn.then(() => {
        if (!active || started) return;
        started = true;
        const ready = start().catch(console.error);
        return Promise.race([ready, new Promise((done) => setTimeout(done, NEXT_MS))]);
      });
    }, REST_MS);
  };

  let observer: IntersectionObserver | undefined;
  const watch = (rootMargin: string) => {
    observer = new IntersectionObserver(([entry]) => wake(entry.isIntersecting), { rootMargin });
    observer.observe(canvas);
  };
  if (!('onPoint' in canvas.dataset)) return watch('160px');
  if (matchMedia('(hover: none)').matches) return watch('-45% 0px');
  const card = canvas.closest('a') ?? canvas;
  card.addEventListener('pointerenter', () => wake(true));
  card.addEventListener('pointerleave', () => wake(card.matches(':focus-visible')));
  card.addEventListener('focus', () => wake(true));
  card.addEventListener('blur', () => wake(card.matches(':hover')));
}
