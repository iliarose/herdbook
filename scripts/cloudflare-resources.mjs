import { execSync } from "child_process"
import fs from "fs"

const file = "wrangler.toml"
const remote = process.argv.includes("--remote")
let text = fs.readFileSync(file, "utf8")

function run(command) {
  return execSync(command, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
}

if (text.includes('database_id = "00000000-0000-0000-0000-000000000000"')) {
  const created = JSON.parse(run("npx wrangler d1 create herdbook --json"))
  const id = created.uuid || created.database_id || created.id
  if (!id) throw new Error("wrangler d1 create did not return a database id.")
  text = text.replace("00000000-0000-0000-0000-000000000000", id)
  console.log("D1 database herdbook:", id)
}

if (text.includes('id = "00000000000000000000000000000000"')) {
  let created
  try {
    created = JSON.parse(run("npx wrangler kv namespace create PHOTOS --json"))
  } catch {
    const output = run("npx wrangler kv namespace create PHOTOS")
    const match = output.match(/id = "([a-f0-9]+)"/i)
    if (!match) throw new Error("Could not read the KV namespace id.\n" + output)
    created = { id: match[1] }
  }
  const id = created.id || created.namespace_id
  if (!id) throw new Error("wrangler kv namespace create did not return an id.")
  text = text.replace("00000000000000000000000000000000", id)
  console.log("PHOTOS KV namespace:", id)
}

fs.writeFileSync(file, text)
const where = remote ? "--remote" : "--local"
run(`npx wrangler d1 migrations apply herdbook ${where}`)
console.log(`Applied D1 migrations ${where}.`)
console.log("Secrets are not written by this script. Set them with wrangler secret put.")
