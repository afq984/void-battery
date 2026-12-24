import type { GameData } from './data.ts';
import { Translator } from './mods.ts';
import { translateGem, translateMagicBase, translateName } from './names.ts';
import { KINDS, MAX_BATCH, MAX_STRING_LENGTH } from './protocol.ts';
import type { Batch, Kind, Translations } from './protocol.ts';

export function parseBatch(body: unknown): Batch | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const batch: Batch = {};
  let total = 0;
  for (const kind of KINDS) {
    const list = (body as Record<string, unknown>)[kind];
    if (list === undefined) continue;
    if (!Array.isArray(list) || (total += list.length) > MAX_BATCH) return null;
    if (!list.every((s) => typeof s === 'string' && s.length <= MAX_STRING_LENGTH)) return null;
    batch[kind] = list;
  }
  return batch;
}

export function createApi(data: GameData): (batch: Batch) => Translations {
  const translator = new Translator(data);
  const translate: Record<Kind, (text: string) => string | null> = {
    mods: (text) => translator.translate(text),
    names: (text) => translateName(data.names, text),
    gems: (text) => translateGem(data.names, text),
    magic: (text) => translateMagicBase(data.names, text),
  };
  return (batch) =>
    Object.fromEntries(KINDS.filter((k) => batch[k]).map((k) => [k, batch[k]!.map(translate[k])]));
}
