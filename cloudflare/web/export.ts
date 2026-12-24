import { KINDS, MAX_BATCH } from '../src/protocol.ts';
import type { Batch, Kind, Translations } from '../src/protocol.ts';
import { Generator, base64Url } from './pobgen.ts';

export type Send = (batch: Batch) => Promise<Translations>;

/** Split the unique texts into requests of at most MAX_BATCH strings. */
export function toBatches(wanted: Record<Kind, Set<string>>, size = MAX_BATCH): Batch[] {
  const all = KINDS.flatMap((kind) => [...wanted[kind]].map((text) => [kind, text] as const));
  const batches: Batch[] = [];
  for (let i = 0; i < all.length; i += size) {
    const batch: Batch = {};
    for (const [kind, text] of all.slice(i, i + size)) (batch[kind] ??= []).push(text);
    batches.push(batch);
  }
  return batches;
}

/**
 * Build the PoB XML. The generator runs twice: once to find out which texts it
 * needs, then again with their translations.
 */
export async function exportXml(items: any, tree: any, send: Send) {
  const wanted = Object.fromEntries(KINDS.map((k) => [k, new Set()])) as Record<Kind, Set<string>>;
  new Generator((kind, text) => {
    wanted[kind].add(text);
    return '';
  }).export(items, tree);

  const known = Object.fromEntries(KINDS.map((k) => [k, new Map()])) as Record<
    Kind,
    Map<string, string | null>
  >;
  await Promise.all(
    toBatches(wanted).map(async (batch) => {
      const reply = await send(batch);
      for (const kind of KINDS) {
        batch[kind]?.forEach((text, i) => known[kind].set(text, reply[kind]![i]));
      }
    }),
  );
  const generator = new Generator((kind, text) => known[kind].get(text) ?? null);
  return { xml: generator.export(items, tree), errors: generator.errors };
}

/** The code PoB imports: zlib-compressed XML in URL-safe base64. */
export async function toPobCode(xml: string): Promise<string> {
  const zlib = new Blob([xml]).stream().pipeThrough(new CompressionStream('deflate'));
  return base64Url(new Uint8Array(await new Response(zlib).arrayBuffer()));
}
