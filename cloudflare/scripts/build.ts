// Build dist/ from the patcher's release files:
//   dist/data.txt   game data, bundled into the Worker script (never public)
//   dist/public/    the static pages
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { pack } from './pack.ts';

const root = join(import.meta.dirname, '..');
const release = process.env.RELEASE_DIR ?? join(root, '../patcher/out/release');
const out = join(root, 'dist');
const read = (dir: string, name: string) => readFileSync(join(dir, name), 'utf8');

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'public/pob'), { recursive: true });
mkdirSync(join(out, 'public/privacy'), { recursive: true });
writeFileSync(join(out, 'data.txt'), JSON.stringify(pack(release)));

const compatible = read(release, 'version.txt').trim();
const fingerprint = read(release, 'fingerprint.txt').trim();
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const taipei = new Date(Date.now() + 8 * 3600_000).toISOString();
const application = taipei.slice(0, 19).replace(/[-:]/g, '').replace('T', 't');

function page(path: string, name: string, extra: Record<string, string> = {}) {
  const fill = (text: string, vars: Record<string, string>) =>
    text.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? '');
  const vars: Record<string, string> = {
    version: application,
    extensionId: process.env.EXTENSION_ID ?? 'kiajcecpeadokhboljndajchpgmekmbl',
    ...extra,
  };
  vars.main = fill(read(join(root, 'pages'), name), vars);
  writeFileSync(join(out, 'public', path, 'index.html'), fill(read(join(root, 'pages'), 'base.html'), vars));
}

page('', 'index.html', { homeActive: ' active' });
page('privacy', 'privacy.html');
page('pob', 'pob.html', {
  pobActive: ' active',
  footer: `<span class="item">相容版本 / ${compatible}</span>
          <a class="item" href="https://forum.gamer.com.tw/C.php?bsn=18966&snA=113564" target="_blank">操作說明@巴哈姆特</a>`,
  script: `<script src="/app.js?v=${application}"></script>`,
});
await build({
  entryPoints: [join(root, 'web/app.ts')],
  outfile: join(out, 'public/app.js'),
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'chrome110',
});

// The same URLs the old site had; the deploy workflow compares them.
writeFileSync(join(out, 'public/version'), commit);
writeFileSync(join(out, 'public/version.json'), JSON.stringify({ application, commit, compatible }));
writeFileSync(join(out, 'public/pob/fingerprint'), fingerprint);
writeFileSync(
  join(out, 'public/_headers'),
  '/version\n  Content-Type: text/plain; charset=utf-8\n/pob/fingerprint\n  Content-Type: text/plain; charset=utf-8\n',
);
console.log(`built ${application} for ${compatible}`);
