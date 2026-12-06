import { execSync } from "child_process"
import fs from "fs"
import os from "os"
import path from "path"
import esbuild from "esbuild"

const root = process.cwd()
const staging = path.join(root, ".hostgator-build")
const artifact = "/opt/cursor/artifacts/herdbook-hostgator.zip"

fs.rmSync(staging, { recursive: true, force: true })
fs.mkdirSync(staging, { recursive: true })
fs.mkdirSync(path.dirname(artifact), { recursive: true })

const buildDb = path.join(os.tmpdir(), "herdbook-build-" + process.pid + ".sqlite")
fs.rmSync(buildDb, { force: true })
const configPath = path.join(root, "next.config.ts")
const originalConfig = fs.readFileSync(configPath, "utf8")
if (!originalConfig.includes('output: "standalone"')) {
  fs.writeFileSync(
    configPath,
    originalConfig.replace("const nextConfig: NextConfig = {", 'const nextConfig: NextConfig = {\n  output: "standalone",'),
  )
}
try {
execSync("npx next build", {
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_PATH: buildDb,
    HERDBOOK_SQLITE: "node",
    SESSION_SECRET: "build-only-secret",
    NEXT_TELEMETRY_DISABLED: "1",
  },
})
} finally {
  fs.writeFileSync(configPath, originalConfig)
}

fs.cpSync(path.join(root, ".next", "standalone"), staging, { recursive: true })
fs.cpSync(path.join(root, ".next", "static"), path.join(staging, ".next", "static"), { recursive: true })
fs.mkdirSync(path.join(staging, "data"), { recursive: true })
fs.copyFileSync(path.join(root, "data", "cow-records.txt"), path.join(staging, "data", "cow-records.txt"))

const sqlPackage = path.join(staging, "node_modules", "sql.js")
fs.rmSync(sqlPackage, { recursive: true, force: true })
fs.mkdirSync(path.join(sqlPackage, "dist"), { recursive: true })
fs.copyFileSync(path.join(root, "node_modules", "sql.js", "package.json"), path.join(sqlPackage, "package.json"))
fs.copyFileSync(path.join(root, "node_modules", "sql.js", "dist", "sql-wasm.js"), path.join(sqlPackage, "dist", "sql-wasm.js"))
fs.copyFileSync(path.join(root, "node_modules", "sql.js", "dist", "sql-wasm.wasm"), path.join(sqlPackage, "dist", "sql-wasm.wasm"))
fs.copyFileSync(path.join(root, "node_modules", "sql.js", "dist", "sql-wasm.wasm"), path.join(staging, "sql-wasm.wasm"))

fs.renameSync(path.join(staging, "server.js"), path.join(staging, "next-server.js"))
for (const extra of ["node_modules/sharp", "node_modules/@img", "node_modules/better-sqlite3"]) {
  fs.rmSync(path.join(staging, extra), { recursive: true, force: true })
}
const stagedPackage = path.join(staging, "package.json")
if (fs.existsSync(stagedPackage)) {
  const pkg = JSON.parse(fs.readFileSync(stagedPackage, "utf8"))
  pkg.scripts = { ...(pkg.scripts || {}), start: "node app.js" }
  fs.writeFileSync(stagedPackage, JSON.stringify(pkg, null, 2) + "\n")
}

await esbuild.build({
  entryPoints: [path.join(root, "src", "passenger.ts")],
  bundle: true,
  platform: "node",
  target: "node16",
  format: "cjs",
  outfile: path.join(staging, "app.js"),
  external: ["next", "react", "react-dom", "sql.js", "./next-server.js"],
  legalComments: "none",
  banner: {
    js: "/* Herd Book startup file for cPanel Application Manager. Passenger expects this file to be named app.js. */",
  },
})

function walk(dir, found) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, found)
    else if (entry.name.endsWith(".node")) found.push(full)
  }
}
const native = []
walk(staging, native)
if (native.length) {
  throw new Error("Native modules are not allowed in the HostGator zip:\n" + native.join("\n"))
}

fs.rmSync(artifact, { force: true })
execSync("zip -r -9 -X " + JSON.stringify(artifact) + " .", { cwd: staging, stdio: "inherit" })
const bytes = fs.statSync(artifact).size
console.log("herdbook-hostgator.zip " + bytes + " bytes")
