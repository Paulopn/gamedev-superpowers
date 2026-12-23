// The link preview of every page, drawn while the site builds.
import type { APIRoute } from 'astro';
import { cardImage } from '../../lib/card-image';
import { cards } from '../../lib/cards';

const ids = [...cards.keys()];
const drawn = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();

/** The build asks for one card at a time, so the next ones are drawn while it writes this one. */
const AHEAD = import.meta.env.PROD ? 8 : 0;

function draw(id: string) {
  const image = drawn.get(id) ?? cardImage(cards.get(id)!).then((data) => new Uint8Array(data));
  if (AHEAD) drawn.set(id, image);
  return image;
}

export const getStaticPaths = () => ids.map((card) => ({ params: { card } }));

export const GET: APIRoute = async ({ params }) => {
  const id = params.card!;
  const at = ids.indexOf(id);
  const [image] = ids.slice(at, at + 1 + AHEAD).map(draw);
  return new Response(await image, { headers: { 'Content-Type': 'image/jpeg' } });
};
