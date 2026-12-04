# Herd Book

A mobile-friendly ledger for one homestead herd: cattle, sheep, goats, pigs, and horses. Add, edit, and delete animals and their records. Everything is stored in a SQLite file on the machine running the app, so it is still there after a restart.

## Run it locally

Node 22 or newer.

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
- Each animal: name, tag, species, sex, breed, birth date, birth height in inches, another birth size, color, current height, status (active, sold, deceased with date and note).
- Parents use the species’ own words: sire/dam, ram/ewe, billy/nanny, stallion/mare, boar/sow. Pick someone in the herd, or type a name that isn’t (an outside bull).
- Cattle only: A2 status and polled status. Blank means not recorded. Untested is a separate choice.
- Logs for medicines (with an optional withdrawal date), vaccines, heats, breedings, and hoof trims.
- An explicit “no vaccines” flag. An empty vaccine list does not turn that flag on.
- Next heat uses the cycle saved on the latest heat. Defaults are cattle 21 days, sheep 17, goats 21, pigs 21, horses 21. Change them under Defaults.
- Due dates use the gestation saved on the breeding. Starting defaults: cattle 283, sheep 147, goats 150, pigs 114, horses 340. Those are not from the calving notebook.
- Hoof “next due” is the last trim plus the interval saved on that trim. Starting defaults: cattle 180, sheep 120, goats 90, pigs 180, horses 42.
- Halter training status is not started, in progress, or done. The start date is the birth date plus a target age (per animal, or the species default: cattle 60 days, sheep 30, goats 30, pigs 21, horses 14).
- The home page lists overdue and upcoming heats, due dates, hoof trims, halter starts, and medicine withdrawals.
- Each animal page lists offspring and the full history.
- CSV export and import, plus a paste box for a yearly calving page. A calf of `-` becomes a note that there was no calf that year, not an animal.

## Animals loaded from the note

Nine animals were loaded from names in the request. The calving notebook files (`cow-records.pdf` and the pdftotext extraction) were not on disk when the book was seeded, so yearly rows were not copied and no missing date, sire, or height was invented.

| Animal | What was stored |
| --- | --- |
| Melody | Female cattle, active, current height 42 in |
| Rainy | Female cattle, active, current height 50 in. A calf who later became a parent; the birth row was not in the text |
| Sugar | Female cattle, active, current height 43 in. Dam of Teddy |
| Cocoa Puff | Female cattle, active, current height 44 in |
| Cinnamon Cocoa Puff | Female cattle, deceased 2022, current height 42 in. No month or day |
| Teddy | Cattle, sex unknown, born September 19, 2021, dam Sugar. Birth height and sire not in the text |
| Tommy | Cattle, sex unknown, active. Birth row not in the text |
| Rocky | Cattle, sex unknown, active. Birth row not in the text |
| Nessie | Female cattle, deceased 2023, put down shortly after giving birth. Bred through the fence to Charolais `charis` (outside sire, not a herd animal). Her calf was not created |

Open **Notebook notes** in the app for the full list. The short version:

- `cocoa`, `cocoa puff`, and `coco` are one cow, Cocoa Puff.
- `cinnamon` is Cinnamon Cocoa Puff, who passed in 2022.
- Height-list names were lowercase and are stored in title case.
- Those heights are current heights, not birth heights.
- The five cows on the height list are recorded as female because the list is “current cow heights.”
- Teddy, Tommy, and Rocky stay sex unknown. A masculine name was not treated as a sex.
- Rainy, Tommy, Teddy, and Rocky are cattle because they are calves from the cow notebook. Their later offspring are not named, so none were added.
- Everyone except Cinnamon Cocoa Puff and Nessie is active, because the note does not say otherwise.
- Rocking Robins and Jackman are examples of outside bulls you can type. They were not added.
- A2, polled, tags, breeds, colors, and the no-vaccines flag were not in the note, so they are blank rather than “untested” or “no vaccines.”
- Dash rows (no calf that year) could not be copied. Pasting a page later treats `-` as a note.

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

The app sends `noindex`. It has no login. Do not put it on the open internet without a VPN, a firewall, or a password in front of it (HTTP basic auth at the proxy is enough for one person).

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
