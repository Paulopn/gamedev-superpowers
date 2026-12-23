import { mountPixelCanvas, PIXEL } from './pixel-canvas';

const GROUND_LINE = 0.8;
const DRIFT = 10;
const HERO_HEIGHT = 26;
const HERO_STRIDE = 0.08;

/** Mounts a gentle parallax pixel-art world backdrop on a canvas with data-world-theme. */
export function mountStageBanner(canvas: HTMLCanvasElement) {
  const theme = canvas.dataset.worldTheme || 'city';
  const seed = Number(canvas.dataset.worldSeed || 2);
  const heroMode = canvas.dataset.worldHero || '';
  const showHero = Boolean(heroMode && heroMode !== 'false');
  const fps = showHero ? 24 : 15;
  let time = 0;

  mountPixelCanvas(
    canvas,
    (kit) => ({
      update(dt) {
        time += dt;
      },
      draw(context, width, height) {
        if (!width || !height) return;
        const line = Math.round((height * GROUND_LINE) / PIXEL) * PIXEL;
        // Whole pixels only: half a pixel lets the sky through where two strips of ground meet.
        const camera = Math.round((time * DRIFT) / PIXEL) * PIXEL;
        kit.world(context, 0, 0, width, height, { theme, line, camera, seed, ground: true });
        if (!showHero) return;

        const heroX = heroMode === 'right' ? Math.max(width - 68, width * 0.8) : Math.min(width * 0.58, width - 220);
        if (heroX < 48) return;
        const bob = Math.abs(Math.sin(time * 3.2)) * 2;
        kit.shadow(context, heroX, line, bob);
        kit.hero(context, heroX, line + 2 - bob, {
          h: HERO_HEIGHT,
          color: kit.C.accent,
          run: time * 42 * HERO_STRIDE,
          air: false,
        });
      },
    }),
    fps,
  );
}
