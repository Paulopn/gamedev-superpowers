/** What the PC of the home page shows while it has no game to show yet. */
export const SETUP = { width: 500, height: 366 };
/** A cold start takes at least this long, so that the lines can be read. */
export const POWER_ON_MS = 1300;
/** The first lines are on the screen by then. Loading may hold up the page, and must not catch the beam halfway. */
export const GREETING_MS = 560;

const FONT = '"Departure Mono", ui-monospace, monospace';
const GLASS = '#05070b';
const TEXT = '#b9f2cf';
const DIM = '#5f9478';
const BEAM = '#eafff4';
const LEFT = 44;
const TOP = 66;
const LINE = 25;
const BLOCKS = 16;
const TAIL = 5;
/** The beam draws a line, the line opens into a picture, then the machine talks. */
const LINE_S = 0.16;
const OPEN_S = 0.34;
const TALK_S = 0.4;
const LINE_EVERY_S = 0.13;

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** `cold` is true for the first game after the page opened. Later ones only show what is loading. */
export function drawSetup(context: CanvasRenderingContext2D, seconds: number, game: string, cold: boolean) {
  const { width, height } = SETUP;
  context.fillStyle = GLASS;
  context.fillRect(0, 0, width, height);
  const clock = still || !cold ? seconds + TALK_S + LINE_EVERY_S * 4 : seconds;

  if (clock < OPEN_S) {
    const wide = Math.min(1, clock / LINE_S);
    const open = Math.max(0, (clock - LINE_S) / (OPEN_S - LINE_S));
    context.globalAlpha = 1 - open * 0.75;
    context.fillStyle = BEAM;
    const tall = 3 + open ** 2 * height;
    context.fillRect((width * (1 - wide)) / 2, (height - tall) / 2, width * wide, tall);
    context.globalAlpha = 1;
    return;
  }

  const lines = [...(cold ? ['GAMEDEV SUPERPOWERS', 'MEMORY 640K OK', 'JOYSTICK FOUND', ''] : []), `LOADING ${game.toUpperCase()}`];
  const shown = Math.min(lines.length, 1 + Math.floor((clock - TALK_S) / LINE_EVERY_S));
  context.textBaseline = 'top';
  lines.slice(0, Math.max(0, shown)).forEach((line, row) => {
    context.font = `${row === lines.length - 1 || row === 0 ? 20 : 17}px ${FONT}`;
    context.fillStyle = row === lines.length - 1 || row === 0 ? TEXT : DIM;
    context.fillText(line, LEFT, TOP + row * LINE);
  });
  if (shown < lines.length) return;

  // Nobody knows how long the graphics driver needs, so the bar shows that something moves and not how far it is.
  const y = TOP + lines.length * LINE + 14;
  const head = still ? -1 : Math.floor(seconds * 14) % (BLOCKS + TAIL);
  for (let block = 0; block < BLOCKS; block++) {
    const behind = head - block;
    context.globalAlpha = behind >= 0 && behind < TAIL ? 1 - behind / TAIL : 0.16;
    context.fillStyle = TEXT;
    context.fillRect(LEFT + block * 22, y, 17, 16);
  }
  context.globalAlpha = 1;
}
