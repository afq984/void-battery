import type { Kind } from '../src/protocol.ts';
import { cleanName } from '../src/names.ts';

// Keep in step with the game data, or PoB resolves nodes against an older tree
// and silently drops passives. The test suite fails when the data moves on:
// check that PoB ships the new tree (`treeVersionList` in GameVersions.lua),
// then bump this.
export const TREE_VERSION = '3_30';

type Json = any; // the character API's payload, which has no published schema

/** Returns the English text, or null if there is no translation. */
export type Lookup = (kind: Kind, text: string) => string | null;

const ALTERNATE_QUALITIES: [string, string][] = [
  ['異常的 ', 'Alternate1'],
  ['相異的 ', 'Alternate2'],
  ['幻影的 ', 'Alternate3'],
  ['', 'Default'],
];

const CLASS_IDS: Record<string, [number, number]> = {
  Scion: [0, 0],
  Ascendant: [0, 1],
  Reliquarian: [0, 2],
  Luminary: [0, 3],
  Marauder: [1, 0],
  Juggernaut: [1, 1],
  Berserker: [1, 2],
  Chieftain: [1, 3],
  Ranger: [2, 0],
  Warden: [2, 1],
  Deadeye: [2, 2],
  Pathfinder: [2, 3],
  Witch: [3, 0],
  Occultist: [3, 1],
  Elementalist: [3, 2],
  Necromancer: [3, 3],
  Duelist: [4, 0],
  Slayer: [4, 1],
  Gladiator: [4, 2],
  Champion: [4, 3],
  Templar: [5, 0],
  Inquisitor: [5, 1],
  Hierophant: [5, 2],
  Guardian: [5, 3],
  Shadow: [6, 0],
  Assassin: [6, 1],
  Trickster: [6, 2],
  Saboteur: [6, 3],
};

// Names come from https://pathofexile.tw/passive-skill-tree ("classes").
const CLASS_MAP: Record<string, string> = {
  貴族: 'Scion',
  昇華使徒: 'Ascendant',
  遺守使徒: 'Reliquarian',
  輝耀使徒: 'Luminary',
  野蠻人: 'Marauder',
  勇士: 'Juggernaut',
  暴徒: 'Berserker',
  酋長: 'Chieftain',
  遊俠: 'Ranger',
  守林人: 'Warden',
  銳眼: 'Deadeye',
  追獵者: 'Pathfinder',
  女巫: 'Witch',
  秘術家: 'Occultist',
  元素使: 'Elementalist',
  死靈師: 'Necromancer',
  決鬥者: 'Duelist',
  處刑者: 'Slayer',
  衛士: 'Gladiator',
  冠軍: 'Champion',
  聖堂武僧: 'Templar',
  判官: 'Inquisitor',
  聖宗: 'Hierophant',
  守護者: 'Guardian',
  暗影刺客: 'Shadow',
  刺客: 'Assassin',
  詐欺師: 'Trickster',
  破壞者: 'Saboteur',
};

const JEWEL_SLOTS = [
  26725, 36634, 33989, 41263, 60735, 61834, 31683, 28475, 6230, 48768, 34483, 7960,
  46882, 55190, 61419, 2491, 54127, 32763, 26196, 33631, 21984, 29712, 48679, 9408,
  12613, 16218, 2311, 22994, 40400, 46393, 61305, 12161, 3109, 49080, 17219, 44169,
  24970, 36931, 14993, 10532, 23756, 46519, 23984, 51198, 61666, 6910, 49684, 33753,
  18436, 11150, 22748, 64583, 61288, 13170, 9797, 41876, 59585, 43670, 29914, 18060,
];

const RARITIES: Record<number, string> = {
  0: 'NORMAL', 1: 'MAGIC', 2: 'RARE', 3: 'UNIQUE', 9: 'RELIC', 10: 'RELIC',
};

// `slotMap` in PoB's ImportTab.lua.
const SLOTS: Record<string, string> = {
  Amulet: 'Amulet',
  Belt: 'Belt',
  BodyArmour: 'Body Armour',
  Boots: 'Boots',
  BrequelGrafts: 'Graft 1',
  BrequelGrafts2: 'Graft 2',
  Gloves: 'Gloves',
  Helm: 'Helmet',
  Offhand: 'Weapon 2',
  Offhand2: 'Weapon 2 Swap',
  Ring: 'Ring 1',
  Ring2: 'Ring 2',
  Ring3: 'Ring 3',
  Weapon: 'Weapon 1',
  Weapon2: 'Weapon 1 Swap',
};

// Not equipped, or (Trinket) something PoB refuses to support.
const SKIPPED_INVENTORIES = ['MainInventory', 'Map', 'Cursor', 'ExpandedMainInventory', 'Trinket'];

const RADII: Record<string, string> = { 小: 'Small', 中: 'Medium', 大: 'Large', 可變的: 'Variable' };

const BASE_TYPE_PREFIXES = ['精良的 ', '追憶之 ', '殘存 '];

// PoB's item parser accepts these prefixes (`lineFlags` in Item.lua). The API
// tags mods with flags; older payloads use a `<flag>Mods` list instead.
const MOD_FLAGS = ['crafted', 'fractured', 'mutated', 'vestigial'];

/** A table lookup that fails loudly: a gap here means the game changed. */
function must<T>(table: Record<string, T>, key: string | number, what: string): T {
  if (!Object.hasOwn(table, key)) throw new Error(`unknown ${what}: ${key}`);
  return table[key];
}

function toInt(text: string): number {
  if (!/^\s*[+-]?\d+\s*$/.test(text)) throw new Error(`not a number: ${text}`);
  return Number(text);
}

// --- XML ---------------------------------------------------------------

const xmlEscape = (text: string) =>
  text
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
    .replace(/[&<>\r]|[^\x00-\x7f]/gu, (c) =>
      c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : `&#${c.codePointAt(0)};`,
    );

const attrEscape = (text: string) =>
  xmlEscape(text).replace(/["\n\t]/g, (c) => (c === '"' ? '&quot;' : `&#${c.charCodeAt(0)};`));

class Xml {
  private readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
  toString() {
    return this.text;
  }
}

function E(tag: string, attrs: Record<string, string | number>, ...children: (Xml | string)[]): Xml {
  const head = Object.entries(attrs).map(([k, v]) => ` ${k}="${attrEscape(String(v))}"`).join('');
  const body = children.map((c) => (c instanceof Xml ? c : xmlEscape(c))).join('');
  return new Xml(children.length ? `<${tag}${head}>${body}</${tag}>` : `<${tag}${head}/>`);
}

export function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_');
}

// --- Passive tree --------------------------------------------------------

const classIds = (name: string) => must(CLASS_IDS, CLASS_MAP[name] ?? name, 'class');

function encodeTree(char: Json, tree: Json): string {
  const bytes: number[] = [];
  const u8 = (n: number) => {
    if (!(n >= 0 && n <= 0xff)) throw new Error(`does not fit a byte: ${n}`);
    bytes.push(n);
  };
  const u16 = (n: number) => {
    if (!(n >= 0 && n <= 0xffff)) throw new Error(`does not fit 16 bits: ${n}`);
    bytes.push(n >> 8, n & 0xff);
  };
  const masteries = Object.entries<number>(tree.mastery_effects);
  [0, 0, 0, 6, ...classIds(char.class), tree.hashes.length].forEach(u8);
  tree.hashes.forEach(u16);
  u8(0);
  u8(masteries.length);
  for (const [node, effect] of masteries) {
    u16(effect);
    u16(Number(node));
  }
  return base64Url(Uint8Array.from(bytes));
}

// --- Generator -----------------------------------------------------------

export class Generator {
  /** Untranslatable texts, in the order they were met. */
  readonly errors: string[] = [];
  private readonly lookup: Lookup;

  constructor(lookup: Lookup) {
    this.lookup = lookup;
  }

  /** The PoB build as XML. */
  export(items: Json, tree: Json): string {
    const char = items.character;
    const [itemsXml, skills] = this.itemsAndSkills([...tree.items, ...items.items]);
    // The first group with the most gems is the main skill.
    const longest = skills.reduce((best, s, i) => (s.gems > skills[best].gems ? i : best), 0);
    return E(
      'PathOfBuilding',
      {},
      E('Build', {
        level: char.level,
        targetVersion: '3_0',
        mainSocketGroup: skills.length ? longest + 1 : 'nil',
      }),
      E('Skills', { sortGemsByDPS: 'true' }, ...skills.map((s) => s.xml)),
      this.tree(char, tree),
      itemsXml,
    ).toString();
  }

  private translate(kind: Kind, text: string): string {
    const english = this.lookup(kind, text);
    if (english !== null) return english;
    this.errors.push(text.trim());
    const type = kind === 'mods' ? 'CannotTranslateMod' : 'CannotTranslateName';
    return `void_battery_${type}_${this.errors.length}`;
  }

  private tree(char: Json, tree: Json): Xml {
    const [classId, ascendClassId] = classIds(char.class);
    const sockets = tree.items.map((item: Json, i: number) =>
      E('Socket', { nodeId: must(JEWEL_SLOTS as any, item.x, 'jewel slot'), itemId: i + 1 }),
    );
    const overrides = Object.entries<Json>(tree.skill_overrides)
      .filter(([, item]) => item.isTattoo)
      .map(([nodeId, item]) => E('Override', { dn: this.translate('names', item.name), nodeId }));
    return E(
      'Tree',
      { activeSpec: 1 },
      E(
        'Spec',
        { ascendClassId, classId, nodes: tree.hashes.join('.'), treeVersion: TREE_VERSION },
        E('URL', {}, 'https://www.pathofexile.com/passive-skill-tree/' + encodeTree(char, tree)),
        E('Sockets', {}, ...sockets),
        E('Overrides', {}, ...overrides),
      ),
    );
  }

  itemsAndSkills(items: Json[]): [Xml, { gems: number; xml: Xml }[]] {
    const itemList: Xml[] = [];
    const slotList: Xml[] = [];
    const skills: { gems: number; xml: Xml }[] = [];
    const jewels: [string, string][] = [];
    items.forEach((item, i) => {
      const inventory: string = item.inventoryId;
      if (SKIPPED_INVENTORIES.includes(inventory) || inventory.endsWith('MasterCrafting')) return;
      if (!Object.hasOwn(RARITIES, item.frameType)) {
        console.warn('skipped item', item.frameType, inventory);
        return;
      }
      itemList.push(E('Item', { id: i + 1 }, this.item(item)));
      if (inventory === 'PassiveJewels') return;
      const slot = inventory === 'Flask' ? `Flask ${item.x + 1}` : must(SLOTS, inventory, 'slot');
      slotList.push(E('Slot', { name: slot, itemId: i + 1 }));
      const abyssJewels: string[] = [];
      skills.push(...this.socketed(item, slot, abyssJewels));
      abyssJewels.forEach((jewel, n) => jewels.push([`${slot} Abyssal Socket ${n + 1}`, jewel]));
    });
    jewels.forEach(([slot, jewel], n) => {
      const id = items.length + n + 1;
      itemList.push(E('Item', { id }, jewel));
      slotList.push(E('Slot', { name: slot, itemId: id }));
    });
    return [E('Items', {}, ...itemList, ...slotList), skills];
  }

  private socketed(item: Json, slot: string, abyssJewels: string[]) {
    const groups = new Map<number, Xml[]>();
    for (const socketed of item.socketedItems ?? []) {
      const { group, sColour } = item.sockets[socketed.socket];
      if (sColour === 'A') {
        abyssJewels.push(this.item(socketed));
      } else {
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group)!.push(this.gem(socketed));
      }
    }
    return [...groups.values()].map((gems) => ({
      gems: gems.length,
      xml: E(
        'Skill',
        { enabled: 'true', slot, mainActiveSkillCalcs: 'nil', mainActiveSkill: 'nil' },
        ...gems,
      ),
    }));
  }

  gem(item: Json): Xml {
    const [prefix, qualityId] = ALTERNATE_QUALITIES.find(([p]) => item.typeLine.startsWith(p))!;
    const nameSpec = this.translate('gems', item.typeLine.slice(prefix.length));
    let level = 20;
    let quality = 0;
    for (const { name, values } of item.properties) {
      if (name === '等級') level = toInt(values[0][0].replace('（最高等級）', ''));
      else if (name === '品質') quality = toInt(percent(values));
    }
    return E('Gem', { level, quality, enabled: 'true', nameSpec, qualityId });
  }

  /** The item in the text format PoB's item parser reads. */
  item(item: Json): string {
    const rarity = must(RARITIES, item.frameType, 'rarity');
    const shortId = item.id.slice(-7);
    const lines = [`Rarity: ${rarity}`];
    if (rarity === 'RARE') lines.push(`RARE ${shortId}`);
    if (rarity === 'UNIQUE' || rarity === 'RELIC') lines.push(this.translate('names', cleanName(item.name)));
    if (rarity === 'MAGIC') {
      const errors = this.errors.length;
      const base = this.translate('magic', item.typeLine);
      lines.push(this.errors.length > errors ? base : `MAGIC ${base} ${shortId}`);
    } else {
      lines.push(this.translate('names', baseType(item)));
    }
    lines.push(`Unique ID: ${item.id}`, `Item Level: ${item.ilvl}`);

    let quality = '0';
    let radius: string | undefined;
    for (const { name, values } of item.properties ?? []) {
      if (name === '品質') quality = percent(values);
      if (name === '範圍') radius = must(RADII, values[0][0], 'radius');
    }
    lines.push(`Quality: ${quality}`);
    if (radius) lines.push(`Radius: ${radius}`);
    if (item.sockets) {
      const groups = new Map<number, string[]>();
      for (const { group, sColour } of item.sockets) {
        groups.set(group, [...(groups.get(group) ?? []), sColour]);
      }
      lines.push('Sockets: ' + [...groups.values()].map((g) => g.join('-')).join(' '));
    }
    if (item.corrupted) lines.push('Corrupted');

    // `Implicits` counts lines, and one mod can span several.
    const implicits = [...(item.implicitMods ?? []), ...(item.enchantMods ?? [])].flatMap((m) =>
      this.modLines(m),
    );
    lines.push(`Implicits: ${implicits.length}`);
    if (item.name === '禁忌烈焰' || item.name === '禁忌血肉') {
      lines.push('Requires Class ' + must(CLASS_MAP, item.requirements[0].values[0][0], 'class'));
    }
    lines.push(...implicits);
    for (const mod of item.explicitMods ?? []) lines.push(...this.modLines(mod));
    for (const flag of MOD_FLAGS) {
      for (const mod of item[`${flag}Mods`] ?? []) lines.push(...this.modLines(mod, `{${flag}}`));
    }
    if (item.shaper) lines.push('Shaper Item');
    if (item.elder) lines.push('Elder Item');
    if (item.fractured) lines.push('Fractured Item');
    if (item.synthesised) lines.push('Synthesised Item');
    return lines.join('\n');
  }

  /** PoB reads flags per line, so the prefix goes on every line of a mod. */
  private modLines(mod: Json, prefix = modPrefix(mod)): string[] {
    const description: string = typeof mod === 'string' ? mod : mod.description;
    const cluster = description.indexOf('\n附加的小型天賦給予：');
    const parts =
      cluster < 0 ? [description] : [description.slice(0, cluster), description.slice(cluster + 1)];
    return parts
      .flatMap((part) => this.translate('mods', part).split('\n'))
      .filter((line) => line)
      .map((line) => prefix + line);
  }
}

const percent = (values: Json): string => values[0][0].replace(/^\++/, '').replace(/%+$/, '');

function modPrefix(mod: Json): string {
  if (typeof mod === 'string') return '';
  return MOD_FLAGS.filter((flag) => mod.flags?.[flag]).map((flag) => `{${flag}}`).join('');
}

function baseType(item: Json): string {
  if (item.baseType) return item.baseType;
  let name: string = item.typeLine;
  for (const prefix of BASE_TYPE_PREFIXES) name = name.split(prefix).at(-1)!;
  return name;
}
