import http from "http"

type PassengerApi = { configure: (options: { autoInstall: boolean }) => void }

declare function require(id: string): unknown

function nodeIsSupported() {
  const [major, minor] = process.versions.node.split(".").map(Number)
  if (major > 19) return true
  if (major === 19) return minor >= 8
  if (major === 18) return minor >= 18
  return false
}

function main() {
  if (!nodeIsSupported()) {
    console.error(
      "Herd Book cannot start. This server is Node.js " +
        process.version +
        ". The app needs Node.js 18.18 or newer. cPanel Application Manager has no Node version picker, so the host has to enable Node.js 18, 20, or 22. This startup file is Node 16 syntax so the message can print on an older Node. sql.js itself can run on Node 14, but Next.js cannot.",
    )
    process.exit(1)
  }
  if (!process.env.DATABASE_PATH) {
    console.error(
      "DATABASE_PATH is not set. Put the database outside the app folder, for example /home1/minimintfarm/herdbook-data/herd.sqlite",
    )
  }
  if (!process.env.SESSION_SECRET) {
    console.error("SESSION_SECRET is not set. Sign-in will not stick until it is set in the Passenger environment form.")
  }
  if (!process.env.HERDBOOK_PASSWORD) {
    console.log("HERDBOOK_PASSWORD is not set. The first visit can choose a password, which is stored as a scrypt hash.")
  }
  if (!process.env.MMF_API_KEY) {
    console.log("MMF_API_KEY is not set. The farm website key can still be saved under Defaults.")
  }
  const passenger = (globalThis as { PhusionPassenger?: PassengerApi }).PhusionPassenger
  if (passenger) {
    passenger.configure({ autoInstall: false })
    const listen = http.Server.prototype.listen
    http.Server.prototype.listen = function (this: http.Server, ...args: unknown[]) {
      const done = args.find((arg) => typeof arg === "function") as (() => void) | undefined
      console.log("Herd Book is listening on the Passenger socket. Startup file: app.js")
      return listen.call(this, "passenger" as unknown as number, done)
    } as typeof http.Server.prototype.listen
  }
  require("./" + "next-server.js")
}

main()
