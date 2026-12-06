# Deploy Herd Book on Cloudflare Workers

Herd Book runs as a Next.js app on Cloudflare Workers through `@opennextjs/cloudflare`. The herd is in D1. Photos are in Workers KV, so you do not enable R2 and you do not need a card on file. Login, the rate limit, and the secure cookie stay. Calls to minimintfarm.com are still made by the Worker, not the browser.

The built Worker is about **6.0 MiB uncompressed** and **1.26 MiB gzipped** (`Total Upload: 6149.63 KiB / gzip: 1295.27 KiB`). That is under the old free-plan cap of 3 MB compressed. On 4 September 2026 Cloudflare stopped using the compressed cap. Free and paid Workers now allow **64 MiB uncompressed**. Gzip is only shown for reference. This app fits either rule.

The free plan still allows **10 ms of CPU time** per request. Waiting on D1, KV, and `fetch` does not count. A heavy page render can still hit Error 1102 (`Worker exceeded resource limits`). If that happens on the real account, the smallest change is the Workers Paid plan, which raises the CPU limit. The script does not need to be rewritten to get under a size cap.

## What a deploy needs

Create an API token at https://dash.cloudflare.com/profile/api-tokens with these permissions:

- Account — **Workers Scripts: Edit**
- Account — **D1: Edit**
- Account — **Workers KV Storage: Edit**
- Account — **Account Settings: Read** (so Wrangler can see the account)

Also copy the **account ID** from the Workers overview in the dashboard.

```bash
export CLOUDFLARE_API_TOKEN=the-token
export CLOUDFLARE_ACCOUNT_ID=the-account-id
```

`wrangler login` in a browser is the other way. Do not put the token in the repo.

## Create D1 and KV

From this project:

```bash
npm install
node scripts/export-herd-seed.mjs
node scripts/cloudflare-resources.mjs
```

The script creates a D1 database named `herdbook` and a KV namespace named `PHOTOS`, then writes their ids into `wrangler.toml` in place of the placeholders. It applies `migrations/0001_schema.sql` and `migrations/0002_seed.sql` to the **local** database.

To create the same tables and the current herd on the account:

```bash
npx wrangler d1 migrations apply herdbook --remote
```

`0002_seed.sql` is the book as it is now: 18 cattle, the breeding, the four herd notes, the import log, species defaults, and website settings. There are no photos in that snapshot. Sessions are not copied. Hermonie stays spelled Hermonie.

If you add photos on this machine first, regenerate the SQL with `node scripts/export-herd-seed.mjs`, apply it, then upload files:

```bash
npx wrangler kv key put "photo/animal/1/example.jpg" --path ./data/uploads/animal/1/example.jpg --binding PHOTOS --remote
```

The filename stored in D1 has to match the KV key.

## Build and deploy

```bash
npm run cf:build
npx wrangler deploy
```

`npm run cf:deploy` does both. `wrangler deploy` alone uses the files already in `.open-next/`. The startup module is `.open-next/worker.js`. Static files are Workers assets, not part of the script limit.

## Secrets

Set these with Wrangler. They are not written into `wrangler.toml` or git.

```bash
npx wrangler secret put HERDBOOK_PASSWORD
npx wrangler secret put SESSION_SECRET
npx wrangler secret put MMF_API_KEY
```

`MMF_API_BASE` is a plain var in `wrangler.toml`. It defaults to `https://minimintfarm.com/api`. Change that line if the API base moves, then deploy again.

The sign-in cookie is HTTP-only. On `https://` it is marked Secure. Failed sign-ins are limited to 8 per 15 minutes per IP, stored in D1.

## Photos

The browser shrinks a JPEG, PNG, or WebP to at most 1600 pixels on the long edge before upload. The Worker still rejects HEIC and anything over 8 MB. The bytes go in KV (`PHOTOS`). A KV value can be up to 25 MB. Publish still sends the photo to minimintfarm.com from the Worker.

## Local Worker

```bash
cp .dev.vars.example .dev.vars
npm run cf:build
npm run cf:dev
```

`wrangler dev` listens on port **47241** and uses the local D1 database and local KV. `.dev.vars` is gitignored.

`npm run dev` and Docker still use the SQLite file at `data/herd.sqlite`. They do not need Cloudflare credentials.
