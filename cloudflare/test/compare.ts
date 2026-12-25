// Differential test: the TypeScript port against the Python original, over a
// line for every stat description, every name, and whole characters.
//
//   node test/compare.ts [character.json ...]
//
// Needs `python3` with lxml (override with PYTHON="uv run ... python") and the
// release files copied into web/nebuloch/data (patcher/release.sh).
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createApi } from '../src/api.ts';
import { exportXml } from '../web/export.ts';
import { pack } from '../scripts/pack.ts';

const release = process.env.RELEASE_DIR ?? join(import.meta.dirname, '../../patcher/out/release');
const data = pack(release);
const api = createApi(data);

const names = Object.keys(data.names);
const passives = Object.keys(data.passives);
let seed = 1;
const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const pick = <T>(list: T[]) => list[random(list.length)];

const FILLS = ['1', '2', '10', '37', '100', '250', '0', '-1', '-15', '0.5', '1.25', '33.3', '0.03', '+3', '+0.40', '99999'];

/** Render a template with numbers in place of its placeholders. */
function render(source: string, number: () => string): string {
  return source
    .replace(/%d%/g, '{}')
    .replace(/(\+?)\{([^}]*)\}/g, (_, plus, spec) => {
      const n = number().replace(/^\+/, '');
      return (plus || spec.includes('+')) && !n.startsWith('-') ? '+' + n : n;
    });
}

const mods = new Set<string>();
data.variants.forEach(([source, ranges, flags]) => {
  for (const fill of FILLS) mods.add(render(source, () => fill));
  for (let i = 0; i < 3; i++) mods.add(render(source, () => pick(FILLS)));
  // The numbers that decide which variant applies, scaled or not.
  for (const bound of ranges.flatMap((r) => r.match(/-?\d+/g) ?? [])) mods.add(render(source, () => bound));
  if (flags.some(([flag]) => flag.startsWith('display_indexable'))) {
    for (let i = 0; i < 300; i++) {
      const gem = i % 3 ? pick(names.filter((n) => n.endsWith('輔助'))) : pick(names);
      const spelled = [gem, gem.replace(/輔助$/, ''), gem.replace(/輔助$/, ' 輔助'), `[X::20|${gem}]`][i % 4];
      mods.add(source.replace(/\{([^}]*)\}/g, (_, s) => (s.startsWith('1') ? spelled : '3')));
    }
  }
  const sample = render(source, () => pick(FILLS));
  if (random(4) === 0) {
    mods.add('附加的小型天賦給予：' + sample);
    mods.add('在巔峰頭目面前時，' + sample);
    mods.add('在傳奇頭目面前時，' + sample);
    mods.add(sample + ' 還有');
    mods.add(sample.replace(/[\u4e00-\u9fff]{2}/, '[Link|$&]'));
  }
});
for (const name of passives) {
  mods.add('配置 ' + name);
  mods.add(`配置 [id|${name}]`);
  mods.add(`天賦樹中在範圍${name}內未連結的天賦仍然可以配置\n通途`);
  mods.add(`若禁忌烈焰上有符合的詞綴，配置 ${name}`);
  mods.add(`若禁忌血肉上有符合的詞綴，配置 [id|${name}]`);
}
for (const name of names) mods.add(`賦予等級 20 的 [X::20|${name}]`);
for (const odd of ['', ' ', '#', 'constructor', '__proto__', '配置 constructor', '這不是一個詞綴']) mods.add(odd);

const affixes = ['', '精良的 ', '追憶之 ', '穢生 ', '灼熱的 ', '巨熊之 ', '<<set:MS>><<set:M>>'];
const gems = names.flatMap((n) => [n, n + '輔助', n.replace(/輔助$/, '')]);
const magic = names.flatMap((n) => [n, pick(affixes) + n, pick(affixes) + pick(affixes) + n]);

// Real characters, plus shuffled ones that wear random names and mods.
const real = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8')));
const modList = [...mods];
const shuffled = real.flatMap((c) =>
  Array.from({ length: 25 }, () => {
    const copy = structuredClone(c);
    const visit = (item: any) => {
      if (random(3) === 0) item.frameType = random(4);
      if (random(3) === 0) item.name = pick(names);
      if (random(3) === 0) item.typeLine = pick(magic);
      if (random(3) === 0) delete item.baseType;
      if (random(5) === 0) item.shaper = item.corrupted = item.synthesised = true;
      for (const key of ['implicitMods', 'explicitMods', 'enchantMods', 'craftedMods']) {
        if (random(2)) item[key] = Array.from({ length: random(5) }, () =>
          random(2) ? pick(modList) : { description: pick(modList), flags: { crafted: !random(3), fractured: !random(3) } },
        );
      }
      item.socketedItems?.forEach((g: any) => {
        if (random(2)) g.typeLine = pick(['', '異常的 ', '幻影的 ']) + pick(gems);
        // Turn some gems into abyss jewels, which become items of their own.
        if (random(6) === 0) {
          item.sockets[g.socket].sColour = 'A';
          Object.assign(g, { frameType: random(4), name: pick(names), ilvl: 80 + random(9) });
        }
      });
      if (random(8) === 0) {
        item.name = pick(['禁忌烈焰', '禁忌血肉']);
        item.requirements = [{ values: [[pick(['貴族', '女巫', '暴徒'])]] }];
      }
      if (random(8) === 0) item.properties = [{ name: '範圍', values: [[pick(['小', '中', '大', '可變的'])]] }];
    };
    copy.items.items.forEach(visit);
    copy['passive-skills'].items.forEach(visit);
    copy['passive-skills'].skill_overrides = Object.fromEntries(
      Array.from({ length: random(4) }, () => [100 + random(9999), { name: pick(names), isTattoo: random(4) > 0 }]),
    );
    copy['passive-skills'].mastery_effects = Object.fromEntries(
      Array.from({ length: random(5) }, () => [1 + random(65535), 1 + random(65535)]),
    );
    copy.items.character.class = pick(['貴族', '輝耀使徒', '死靈師', 'Slayer', '破壞者']);
    return copy;
  }),
);

const corpus = { mods: modList, names: [...names, ' x ', 'constructor'], gems, magic, characters: [...real, ...shuffled] };
const [command, ...args] = (process.env.PYTHON ?? 'python3').split(' ');
const python = spawnSync(command, [...args, join(import.meta.dirname, 'reference.py')], {
  input: JSON.stringify(corpus),
  maxBuffer: 2 ** 30,
  encoding: 'utf8',
});
if (python.status !== 0) throw new Error(python.stderr);
const expected = JSON.parse(python.stdout);

const attempt = async (f: () => unknown) => {
  try {
    return await f();
  } catch (e) {
    return { crash: String(e) };
  }
};
let failed = 0;
for (const kind of ['mods', 'names', 'gems', 'magic', 'characters'] as const) {
  let same = 0, translated = 0, crashes = 0;
  const examples: unknown[] = [];
  for (const [i, input] of (corpus[kind] as any[]).entries()) {
    const actual: any = await attempt(() =>
      kind === 'characters'
        ? exportXml(input.items, input['passive-skills'], async (batch) => api(batch))
        : api({ [kind]: [input] })[kind]![0],
    );
    const want = expected[kind][i];
    if (want?.crash) crashes++;
    const equal =
      kind === 'characters' && want.xml
        ? want.xml === actual.xml && JSON.stringify(want.errors) === JSON.stringify(actual.errors)
        : want?.crash ? actual === null || actual?.crash !== undefined : want === actual;
    if (want !== null && !want.crash) translated++;
    if (equal) same++;
    else examples.push(kind === 'characters' ? { i, python: want.crash, port: actual.crash } : { input, python: want, port: actual });
  }
  failed += examples.length;
  console.log(`${kind}: ${same}/${corpus[kind].length} agree (${translated} translated, Python crashed on ${crashes})`);
  for (const e of examples.slice(0, 8)) console.log('  ', JSON.stringify(e));
}
process.exitCode = failed ? 1 : 0;
