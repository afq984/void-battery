import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApi, parseBatch } from '../src/api.ts';
import { Dec, divide, formatValue, multiply } from '../src/decimal.ts';
import { MAX_BATCH } from '../src/protocol.ts';
import { pack } from '../scripts/pack.ts';
import { exportXml, toBatches } from '../web/export.ts';
import { Generator, TREE_VERSION } from '../web/pobgen.ts';

const release = process.env.RELEASE_DIR ?? join(import.meta.dirname, '../../patcher/out/release');
const api = createApi(pack(release));
const mod = (text: string) => api({ mods: [text] }).mods![0];

test('translates the awkward kinds of mod', () => {
  assert.equal(mod('+79 最大生命'), '+79 to maximum Life');
  assert.equal(mod('每秒回復 0.47% 生命'), 'Regenerate 0.47% of Life per second');
  assert.equal(mod('範圍內每 1 點配置敏捷為 -1 敏捷'), '-1 Dexterity per 1 Dexterity on Allocated Passives in Radius');
  assert.equal(mod('插槽中的寶石被等級 20 的 嗜血 輔助'), 'Socketed Gems are Supported by Level 20 Bloodlust');
  assert.equal(mod('配置 [nimbleness412|輕巧]'), 'Allocates Nimbleness');
  assert.equal(mod('這不是一個詞綴'), null);
  assert.equal(mod('constructor'), null);
});

test('prints numbers as Python does', () => {
  assert.equal(formatValue(Dec.parse('+10').div(3n), false), '3.333333333333333333333333333');
  assert.equal(formatValue(Dec.parse('0.0001').div(1000n), false), '1E-7');
  assert.equal(formatValue(Dec.parse('1.50').mul(-1n), true), '-1.50');
  assert.equal(formatValue(multiply(divide(1n, -1n), -1n), true), '+1.0');
});

test('tree version matches the game data', () => {
  const [major, minor] = readFileSync(join(release, 'version.txt'), 'utf8').split('.');
  assert.equal(TREE_VERSION, `${major}_${minor}`);
});

test('rejects malformed or oversized batches', () => {
  assert.deepEqual(parseBatch({ mods: ['a'], other: 1 }), { mods: ['a'] });
  for (const bad of [null, [], 'x', { mods: 'a' }, { mods: [1] }, { mods: ['x'.repeat(2001)] }]) {
    assert.equal(parseBatch(bad), null);
  }
  const half = Array(MAX_BATCH / 2).fill('a');
  assert.ok(parseBatch({ mods: half, names: half }));
  assert.equal(parseBatch({ mods: half, names: [...half, 'a'] }), null);
});

test('splits large characters into batches', () => {
  const wanted = { mods: new Set(['a', 'b', 'c']), names: new Set(['d', 'e']), gems: new Set<string>(), magic: new Set<string>() };
  assert.deepEqual(toBatches(wanted, 2), [{ mods: ['a', 'b'] }, { mods: ['c'], names: ['d'] }, { names: ['e'] }]);
});

const item = (extra: object) => ({
  frameType: 2, id: '0'.repeat(64), name: '狂喜 護盔', typeLine: '全罩戰盔', ilvl: 82, inventoryId: 'Helm', ...extra,
});
const tree = { items: [], hashes: [1, 2], mastery_effects: [], skill_overrides: [] };

test('exports a character, asking for each text once', async () => {
  const items = {
    character: { class: '輝耀使徒', level: 92 },
    items: [
      item({ explicitMods: ['+88 最大生命', '+88 最大生命', '不存在 <&>'] }),
      item({ inventoryId: 'Trinket' }),
    ],
  };
  const sent: unknown[] = [];
  const { xml, errors } = await exportXml(items, tree, async (batch) => (sent.push(batch), api(batch)));
  assert.deepEqual(sent, [{ mods: ['+88 最大生命', '不存在 <&>'], names: ['全罩戰盔'] }]);
  assert.deepEqual(errors, ['不存在 <&>']);
  assert.match(xml, /\+88 to maximum Life\n\+88 to maximum Life\nvoid_battery_CannotTranslateMod_1</);
  assert.match(xml, /<Slot name="Helmet" itemId="1"\/><\/Items>/);
  assert.match(xml, /ascendClassId="3" classId="0" nodes="1\.2"/);
});

test('an unknown class fails loudly', () => {
  const items = { character: { class: '新職業', level: 1 }, items: [] };
  assert.throws(() => new Generator(() => '').export(items, tree), /unknown class/);
});
