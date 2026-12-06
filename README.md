# Herd Book

A mobile-friendly ledger for one homestead herd: cattle, sheep, goats, pigs, and horses. Add, edit, and delete animals and their records. Everything is stored in a SQLite file on the machine running the app, so it is still there after a restart.

## Run it locally

Node.js 20 or newer. The app does not use native modules. On Node.js 22.5 or newer it stores the herd in the built-in `node:sqlite`. On older Node it uses sql.js (WebAssembly), which also works on the HostGator build.

```bash
npm install
npm run dev
```

Open http://127.0.0.1:47231

The database file is `data/herd.sqlite` (created on first launch). Tests:

```bash
npm test
```

## What you can do

- Herd list with search and filters for species and status.
- Each animal: name, tag, species, sex, breed (a list for that species, or Other), birth date, birth height in inches, another birth size, color, current height, status (active, sold, deceased with date and note). Cattle breeds include Mini Jersey.
- Registration: yes, no, or not recorded; an association list for the species (Other if it is not listed); and a registration number. Mini Jersey associations include AMJA, the Purebred Mini Jersey Society, the Miniature Jersey Herd Book & Registry, and IMCBR. Filter the herd by breed and registration. CSV import and export include these fields.
- Parents use the species’ own words: sire/dam, ram/ewe, billy/nanny, stallion/mare, boar/sow. Pick someone in the herd, or type a name that isn’t (an outside bull).
- Cattle only: A2 status and polled status. Blank means not recorded. Untested is a separate choice.
- Logs for medicines (with an optional withdrawal date), vaccines, heats, breedings, and hoof trims.
- An explicit “no vaccines” flag. An empty vaccine list does not turn that flag on.
- Next heat uses the cycle saved on the latest heat. Defaults are cattle 21 days, sheep 17, goats 21, pigs 21, horses 21. Change them under Defaults.
- Due dates use the gestation saved on the breeding. Starting defaults: cattle 283, sheep 147, goats 150, pigs 114, horses 340. Those are not from the calving notebook.
- Hoof “next due” is the last trim plus the interval saved on that trim. Starting defaults: cattle 180, sheep 120, goats 90, pigs 180, horses 42.
- Halter training is off until you turn it on under Defaults. It then applies only to females: status not started, in progress, or done, and a start date from birth plus a target age (per animal, or the species default: cattle 60 days, sheep 30, goats 30, pigs 21, horses 14). Males and unknown sex are not tracked. CSV export still includes the halter columns.
- Mark an animal sold from her page, with a sale date and optional buyer, price, and notes. Sold animals stay in the pedigree and history, leave the active herd and the reminders, and can be brought back with Undo sale. The herd list defaults to active animals; use the Sold filter to see them.
- The home page lists overdue and upcoming heats, due dates, hoof trims, medicine withdrawals, and — when halter training is on — halter starts for females.
- Each animal page lists offspring and the full history.
- CSV export and import, plus a paste box for a yearly calving page. A calf of `-` becomes a note that there was no calf that year, not an animal.

## Farm website

Herd Book can publish animals, products, favorites, and recipes to minimintfarm.com. Set `MMF_API_KEY` in the server environment, or paste the key under Defaults. The key is stored in SQLite and is never sent to the browser. The default API base is `https://minimintfarm.com/api`. All website calls are made by the Node server. Tests mock the API and do not contact the live site.

## Animals loaded from the notebook

`data/cow-records.txt` is the calving notebook. The first launch loads every named calf as a cow, links parents who are in the herd, and stores outside sires as text. Dash years become a note on the dam. The same decisions are listed under Notebook notes in the app.

There are 18 cattle. Cocoa, coco, and cocoa puff are Cocoa Puff. Cinnamon is Cinnamon Cocoa Puff, who passed in 2022. Rainy the 2023 calf is the same Rainy whose current height is 50 in. Teddy, Tommy, and Rocky are male because they sired calves. Rocking Robins, Jackman, and Charis are outside sires, not animals in the herd. Nessie’s 2023 line does not name a calf.

## Deploy

SQLite needs a real disk. A host that wipes the filesystem on every deploy (typical serverless, including Vercel without an attached volume) will forget the herd. Run this on a VM, a small home server, or any host with a persistent volume.

### Docker Compose

This is the path to use on a VPS or an always-on computer at the farm.

```bash
docker compose up -d --build
```

The app listens on port **47231**. The database is the Docker volume `herd-data`, mounted at `/data/herd.sqlite` inside the container.

Update after a new version:

```bash
git pull
docker compose up -d --build
```

### A Linux server without Compose

```bash
npm ci
npm run build
DATABASE_PATH=/var/lib/herd-book/herd.sqlite PORT=47231 npm start
```

Create `/var/lib/herd-book` first and keep it across deploys. A systemd unit can run that command with `Restart=on-failure`.

Put Caddy or nginx in front if you want HTTPS:

```
herd.example.com {
  reverse_proxy 127.0.0.1:47231
}
```

The app sends `noindex`. Every page asks for a password. Set `HERDBOOK_PASSWORD` and `SESSION_SECRET` in the environment. If `HERDBOOK_PASSWORD` is unset, the first visit lets you choose a password, stored as a scrypt hash in the database. The session cookie is HTTP-only. It is marked Secure when the request arrives as HTTPS (`X-Forwarded-Proto: https`).

For Cloudflare Workers, follow [DEPLOY-CLOUDFLARE.md](DEPLOY-CLOUDFLARE.md). `npm run cf:build` then `npx wrangler deploy`. The herd is in D1 and photos are in KV.

For HostGator shared hosting, see [DEPLOY-HOSTGATOR.md](DEPLOY-HOSTGATOR.md). That zip needs `output: "standalone"` in `next.config.ts`, which the Cloudflare build does not use.

### Backup

Use **Data → Download animals** and **Download records** for a spreadsheet copy.

For a full copy, stop the app and copy the SQLite file:

```bash
docker compose stop
docker compose cp herd-book:/data/herd.sqlite ./herd-backup.sqlite
docker compose start
```

If you copy the file while the app is running, also copy `herd.sqlite-wal` if it exists. CSV export is the safer everyday backup.

## Calving page format

```
2021
Sugar, Teddy, , Sept 19, 2021, 30
Melody, -, , ,
```

Columns are dam, calf, sire, birth date, height in inches. Quote a date if you are unsure about the comma: `"Sept 19, 2021"`. `cocoa`, `coco`, and `cinnamon` are merged into the cows already in the book.
