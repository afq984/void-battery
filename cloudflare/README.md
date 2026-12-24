# Void Battery on Cloudflare Workers

* `src/` -- the Worker: `POST /api/translate` turns mods and names into English
* `web/` -- the page's script: reads the character from the extension, asks the
  Worker for the texts it needs, and builds the PoB code in the browser
* `pages/` -- HTML, served as static files
* `scripts/` -- packs `patcher/out/release` into `dist/`

The Worker only translates because the free plan allows 10 ms of CPU per
request; XML and compression belong in the browser. The game data is bundled in
the Worker script. **Never put it in `dist/public`**, which is served as is.

## Develop

Build the game data first (see `patcher/README.md`), then:

```
npm ci
npm test
npm run dev          # http://localhost:8787, which the extension accepts
```

`npm run compare` checks this port against the Python original in `../web`. It
needs lxml and the data copied by `patcher/release.sh`. Pass character JSON files
(`{"items": ..., "passive-skills": ...}`) to compare whole exports as well.

## Deploy

`npm run deploy:dev` deploys `void-battery-dev`. The `cloudflare` workflow deploys
production every six hours if the game data or the code changed. GitHub disables
schedules in public repositories after 60 days without activity.
