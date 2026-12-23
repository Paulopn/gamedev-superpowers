// Draws a link preview: the words on the left, the art on the right.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import satori from 'satori';
import sharp, { type OverlayOptions, type Sharp } from 'sharp';
import type { Card, CardArt } from './cards';
import { posterFile, type CaseStudy } from './handbook';

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

const MARGIN = 64;
const TEXT_WIDTH = 500;
/** The box the art is centered in. */
const ART = { left: 590, top: 45, width: 570, height: 540 };

const COLORS = { page: '#101112', light: '#5c5147', text: '#f6f4ec', muted: '#b6b9ba', plastic: '#34363a', paper: '#ece8dd', ink: '#1d1a17', stage: '#050607' };

/** Pictures on their way to the next step are not worth compressing. */
const QUICK = { compressionLevel: 0 };

const asset = (path: string) => resolve('src/assets', path);
const font = (path: string) => readFileSync(resolve('node_modules/@fontsource', path));
const fonts = [
  { name: 'Serif', data: font('source-serif-4/files/source-serif-4-latin-600-normal.woff') },
  { name: 'Serif Extended', data: font('source-serif-4/files/source-serif-4-latin-ext-600-normal.woff') },
  { name: 'Sans', data: font('host-grotesk/files/host-grotesk-latin-400-normal.woff') },
  { name: 'Sans Extended', data: font('host-grotesk/files/host-grotesk-latin-ext-400-normal.woff') },
];

const element = (style: Record<string, unknown>, children: unknown) => ({ type: 'div', props: { style, children } });
const draw = (tree: unknown, width: number, height: number) => satori(tree as Parameters<typeof satori>[0], { width, height, fonts });

const once = <Value>(make: () => Promise<Value>) => {
  let value: Promise<Value> | undefined;
  return () => (value ??= make());
};

const backdrop = once(() =>
  sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}">
      <radialGradient id="light" gradientUnits="userSpaceOnUse" cx="875" cy="300" r="560">
        <stop offset="0" stop-color="${COLORS.light}"/><stop offset="1" stop-color="${COLORS.page}"/>
      </radialGradient>
      <rect width="100%" height="100%" fill="url(#light)"/>
    </svg>`),
  )
    .composite([{ input: resolve('../design/logo/lockup-dark.svg'), density: 60, left: MARGIN, top: 56 }])
    .png(QUICK)
    .toBuffer(),
);

function words({ title, line }: Card) {
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  const size = title.length > 48 ? 50 : title.length > 28 || longest > 12 ? 60 : 78;
  return draw(
    element({ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: '100%', height: '100%', gap: 24 }, [
      element({ display: 'block', color: COLORS.text, fontFamily: 'Serif, Serif Extended', fontSize: size, lineHeight: 1.08, letterSpacing: '-0.02em', textWrap: 'balance', lineClamp: 5 }, title),
      element({ display: 'block', color: COLORS.muted, fontFamily: 'Sans, Sans Extended', fontSize: 30, lineHeight: 1.35, textWrap: 'balance', lineClamp: 4 }, line),
    ]),
    TEXT_WIDTH,
    CARD_HEIGHT - 190,
  );
}

// Where the glass is in the picture of the monitor. media/retro/monitor.py prints these numbers.
const GLASS = { left: 0.0979, top: 0.1116, width: 0.8042, height: 0.6093 };

const monitor = once(async () => {
  const { data, info } = await sharp(asset('monitor.png')).resize(ART.width).png(QUICK).toBuffer({ resolveWithObject: true });
  const width = Math.round(info.width * GLASS.width);
  const height = Math.round(info.height * GLASS.height);
  const corner = `width="${width}" height="${height}" rx="${width * 0.07}" ry="${height * 0.11}"`;
  const svg = (body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`);
  return {
    data,
    glass: { left: Math.round(info.width * GLASS.left), top: Math.round(info.height * GLASS.top), width, height },
    glare: svg(`<linearGradient id="g" x2="0.4" y2="1"><stop stop-color="#fff" stop-opacity=".12"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/></linearGradient><rect ${corner} fill="url(#g)"/>`),
    mask: svg(`<rect ${corner}/>`),
  };
});

async function demoArt(slug: string) {
  const { data, glass, glare, mask } = await monitor();
  const still = posterFile(slug);
  if (!still) return sharp(data);
  const picture = await sharp(still)
    .resize(glass.width, glass.height, { fit: 'contain', background: COLORS.stage })
    .composite([{ input: glare }, { input: mask, blend: 'dest-in' }])
    .png(QUICK)
    .toBuffer();
  return sharp(data).composite([{ input: picture, left: glass.left, top: glass.top }]);
}

const SHELL = { width: 344, height: 493 };
const LABEL = { left: 46, top: 59, width: 252, height: 367 };
const shell = once(() => sharp(asset('cartridge-shell.webp')).resize(SHELL.width, SHELL.height).png(QUICK).toBuffer());

async function cartridge({ game, cartridge: look }: CaseStudy) {
  const body = await shell();
  const label = look?.cover
    ? await sharp(resolve(`public/covers/${look.cover}.webp`)).resize(LABEL.width, LABEL.height).png(QUICK).toBuffer()
    : Buffer.from(
        await draw(
          element(
            { display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', background: COLORS.paper },
            element({ maxWidth: LABEL.width - 32, color: COLORS.ink, textAlign: 'center', fontFamily: 'Serif, Serif Extended', fontSize: 34, lineHeight: 1.15 }, game),
          ),
          LABEL.width,
          LABEL.height,
        ),
      );
  const plastic = { create: { ...SHELL, channels: 4 as const, background: look?.shell ?? COLORS.plastic } };
  return sharp(body)
    .composite([{ input: plastic, blend: 'multiply' }, { input: body, blend: 'dest-in' }, { input: label, left: LABEL.left, top: LABEL.top }])
    .png(QUICK)
    .toBuffer();
}

async function cartridgeArt(studies: CaseStudy[]) {
  const drawn = await Promise.all(studies.map(cartridge));
  if (drawn.length === 1) return sharp(drawn[0]);
  const place = [
    { turn: -13, left: 0, top: 30 },
    { turn: 12, left: 330, top: 20 },
    { turn: 0, left: 208, top: 70 },
  ];
  const layers = await Promise.all(
    drawn.map(async (input, index): Promise<OverlayOptions> => {
      const { turn, left, top } = place[index];
      return { input: await sharp(input).rotate(turn, { background: '#0000' }).png(QUICK).toBuffer(), left, top };
    }),
  );
  return sharp({ create: { width: 780, height: 600, channels: 4, background: '#0000' } }).composite(layers);
}

function art(card: CardArt): Promise<Sharp> | Sharp {
  switch (card.kind) {
    case 'demo':
      return demoArt(card.slug);
    case 'cartridges':
      return cartridgeArt(card.studies);
    case 'console':
      return sharp(asset(`consoles/${card.slug}.webp`));
    case 'object':
      return sharp(asset(`studio-${card.name}.png`)).trim();
    case 'pc':
      return sharp(asset('og-pc.webp'));
  }
}

export async function cardImage(card: Card) {
  const [base, text, picture] = await Promise.all([backdrop(), words(card), art(card.art)]);
  const flat = await picture.png(QUICK).toBuffer();
  const { data, info } = await sharp(flat).resize(ART.width, ART.height, { fit: 'inside' }).png(QUICK).toBuffer({ resolveWithObject: true });
  return sharp(base)
    .composite([
      { input: data, left: Math.round(ART.left + (ART.width - info.width) / 2), top: Math.round(ART.top + (ART.height - info.height) / 2) },
      { input: Buffer.from(text), left: MARGIN, top: 130 },
    ])
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer();
}
