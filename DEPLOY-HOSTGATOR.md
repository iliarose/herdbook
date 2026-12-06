# Deploy Herd Book on HostGator

This host is cPanel **Application Manager** (Phusion Passenger). It has no Node version picker, no terminal, and no npm install or Ensure Dependencies button. Upload one zip in File Manager. The app starts from **`app.js`**. Nothing in the zip is a native module.

The zip contains:

- `app.js`, the Passenger startup file, bundled with esbuild for Node 16 syntax so an old Node can at least print a clear error
- the prebuilt Next.js server and static files (already installed; do not run npm)
- `sql-wasm.wasm`, the sql.js database engine
- `data/cow-records.txt`, used only when the database file is created for the first time

## What Node the server needs

sql.js runs on Node.js 14 or newer and is the database this app uses unless the running process is Node.js **22.5 or newer**. On 22.5+ the app switches to Node’s built-in `node:sqlite`. Either way there is no native addon and no compile step.

Next.js itself needs **Node.js 18.18 or newer**. If Application Manager is running Node 16, `app.js` starts, prints that the host must enable Node 18, 20, or 22, and exits. You cannot change that version in cPanel. Ask HostGator to enable Node.js 18.18+ for the account.

On startup the log names the driver, for example: `Herd Book database driver: sqljs on Node.js v18.20.4. No native modules.`

## Build the zip

On your own computer, from this project:

```bash
npm install
npm run hostgator:zip
```

That writes `herdbook-hostgator.zip`. Upload that file. Do not upload `node_modules` from a Mac or Windows machine, and do not upload the git repository instead of the zip.

## Create the subdomain and the database folder

1. In cPanel, open **Domains** and create the subdomain **herd.minimintfarm.com**. The app is the whole site on that subdomain, not a subfolder of minimintfarm.com.
2. In **File Manager**, go to the home directory (the example account path is `/home1/minimintfarm`). Create a folder **outside** the app and outside `public_html`:

   `/home1/minimintfarm/herdbook-data`

   The database file will be `/home1/minimintfarm/herdbook-data/herd.sqlite`. If the home directory is not `home1`, use the path File Manager shows for the account and keep `herdbook-data` next to the home folder’s other private folders, not inside the website folder.

## Upload the app

1. Open the subdomain’s application folder (the document root cPanel created for herd.minimintfarm.com).
2. Upload `herdbook-hostgator.zip` and choose **Extract**.
3. After extract, `app.js` and `sql-wasm.wasm` must sit directly in that folder, along with `next-server.js`. If they are inside an extra folder, move everything up so `app.js` is in the application root. Passenger starts `app.js`. Do not set the startup file to `next-server.js`; `app.js` loads that file after it checks the Node version and the Passenger socket.
4. Do not run npm. Do not look for Ensure Dependencies. The zip already has the JavaScript it needs.

## Register it in Application Manager

1. Open **Application Manager**.
2. Create an application:
   - Application root: the folder that contains `app.js`
   - Application URL: `herd.minimintfarm.com`
   - Startup file: **`app.js`**
3. Add these environment variables in the Passenger form. Names are exact.

| Name | Value |
| --- | --- |
| `DATABASE_PATH` | `/home1/minimintfarm/herdbook-data/herd.sqlite` |
| `HERDBOOK_PASSWORD` | a long password you will type to sign in |
| `MMF_API_KEY` | the minimintfarm.com API key |
| `SESSION_SECRET` | a long random string, different from the password |

`DATABASE_PATH` must stay outside the app folder. If you leave it unset, the file would be created inside the app where a misconfigured web server could offer it for download.

`HERDBOOK_PASSWORD` is the sign-in password. It is not written into the zip. If you leave it unset, the first visit shows a screen to choose a password, and that password is stored in the database as a scrypt hash. Setting it in the environment is the right choice on HostGator.

`SESSION_SECRET` signs the login cookie. Use a long random value. Changing it signs everyone out. The cookie is HTTP-only. Passenger’s HTTPS sets `X-Forwarded-Proto: https`, and the cookie is then marked Secure. Do not set `Secure` by hand.

`MMF_API_KEY` lets Herd Book publish to minimintfarm.com. You can leave it blank and paste the key under Defaults later. The key stays on the server. The browser never receives it.

Optional variables, not required:

| Name | Purpose |
| --- | --- |
| `MMF_API_BASE` | defaults to `https://minimintfarm.com/api` |
| `HERDBOOK_SQLITE` | `sqljs`, `node`, or omit it. Omit it. The app picks sql.js, or `node:sqlite` when Node is 22.5 or newer. |

4. Save and restart the application. Environment changes apply only after a restart.
5. Open `https://herd.minimintfarm.com` and sign in.

There is no `basePath`. The book is the whole subdomain.

## If it does not start

Open the application log in Application Manager.

- “needs Node.js 18.18 or newer” means the host’s Node is too old. HostGator has to enable a newer Node. There is no version menu on this plan.
- “sql-wasm.wasm was not found” means the extract left the wasm file behind or nested it. `sql-wasm.wasm` has to be next to `app.js`.
- A missing `SESSION_SECRET` lets the page load and then tells you to set it. Sign-in will not stick until you do, then restart.

## Backups

Stop the app in Application Manager, then download `herd.sqlite` from `herdbook-data`. With sql.js (Node older than 22.5) that single file is the whole database. On Node 22.5+ there may also be `herd.sqlite-wal`; stop the app before copying so the main file is complete. You can also sign in and use **Data → Download animals** and **Download records**.

The first launch of an empty database loads the 18 cattle from the calving notebook. An existing `herd.sqlite` is kept and only updated with new columns (sessions, login attempts). It is not wiped.

## What you do not do

- Do not run `npm install`, `npm ci`, or Ensure Dependencies.
- Do not upload a `node_modules` folder you built on another computer.
- Do not put the database inside `public_html` or the app folder.
- Do not use SSH. This plan does not need it.
