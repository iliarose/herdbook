import assert from "node:assert/strict"
import test from "node:test"
import { wrapSqlite } from "./async-db"
import { openDatabaseSync } from "./sqlite"
import {
  candidateUrls,
  createMmfClient,
  heightText,
  namesMatch,
  registrationLine,
  slugify,
  suggestedWebsiteTags,
  websiteBreed,
  assertPhoto,
  MmfError,
} from "./mmf"
import { applyAnimalLinks } from "./mmf-sync"

test("website field mapping", () => {
  assert.equal(websiteBreed("Mini Jersey"), "Miniature Jersey")
  assert.equal(websiteBreed("Jersey"), "Jersey")
  assert.equal(websiteBreed(null), "")
  assert.equal(heightText(21), "21 inches")
  assert.equal(heightText(21.5), "21.5 inches")
  assert.equal(slugify("Cocoa Puff"), "cocoa-puff")
  assert.equal(namesMatch("Hermonie", "Hermione"), true)
  assert.equal(namesMatch("Sugar", "sugar"), true)
  assert.equal(namesMatch("Harry", "Ron"), false)
  assert.deepEqual(suggestedWebsiteTags({ a2_status: "A2/A2", polled_status: "Pp", registered: 1 }), ["A2", "Polled", "Registered"])
  assert.equal(registrationLine({ registered: 1, association: "AMJA", registration_number: "42" }), "AMJA 42")
  assert.equal(registrationLine({ registered: 0, association: "AMJA", registration_number: "42" }), "")
  assert.deepEqual(candidateUrls("https://minimintfarm.com/api", "/animals"), [
    "https://minimintfarm.com/api/animals",
    "https://minimintfarm.com/api/index.php/animals",
  ])
})

test("HEIC is rejected before any upload", () => {
  assert.throws(() => assertPhoto({ name: "calf.HEIC", type: "", size: 1000 }), /HEIC/)
  assert.throws(() => assertPhoto({ name: "calf.jpg", type: "image/jpeg", size: 9 * 1024 * 1024 }), /8 MB/)
})

test("client uses method override and the index.php fallback without calling the live site", async () => {
  const calls: { url: string; method: string; override?: string }[] = []
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input)
    const headers = new Headers(init?.headers)
    calls.push({ url, method: init?.method || "GET", override: headers.get("X-HTTP-Method-Override") || undefined })
    assert.equal(headers.get("Authorization"), "Bearer test-key")
    assert.equal(url.includes("minimintfarm.com"), false)
    if (url.endsWith("/api/animals/sugar") && init?.method === "PUT") {
      return new Response("no", { status: 405 })
    }
    if (url.endsWith("/api/missing") && init?.method === "GET") {
      return new Response(JSON.stringify({ error: "missing" }), { status: 404, headers: { "Content-Type": "application/json" } })
    }
    if (url.includes("/index.php/missing")) {
      return new Response(JSON.stringify([{ id: "sugar" }]), { status: 200, headers: { "Content-Type": "application/json" } })
    }
    if (init?.method === "POST" && headers.get("X-HTTP-Method-Override") === "PUT") {
      return new Response(JSON.stringify({ id: "sugar", ok: true }), { status: 200, headers: { "Content-Type": "application/json" } })
    }
    return new Response(JSON.stringify({ error: "unexpected" }), { status: 500 })
  }
  const client = createMmfClient({ baseUrl: "http://example.test/api", apiKey: "test-key" }, fetchImpl)
  const updated = await client.request("PUT", "/animals/sugar", { id: "sugar", name: "Sugar" })
  assert.deepEqual(updated, { id: "sugar", ok: true })
  assert.equal(calls.some((call) => call.method === "PUT"), true)
  assert.equal(calls.some((call) => call.override === "PUT"), true)
  const listed = await client.request("GET", "/missing")
  assert.deepEqual(listed, [{ id: "sugar" }])
  assert.equal(calls.some((call) => call.url.endsWith("/api/index.php/missing")), true)
})

test("linking Hermione only updates the local book", async () => {
  const db = wrapSqlite(openDatabaseSync(":memory:"))
  await db.exec(`
    CREATE TABLE animals (
      id INTEGER PRIMARY KEY,
      name TEXT,
      dam_name TEXT,
      sire_name TEXT,
      website_id TEXT,
      website_published INTEGER,
      website_status TEXT,
      website_price TEXT,
      website_description TEXT,
      website_tags TEXT,
      website_last_synced TEXT,
      website_sync_error TEXT,
      user_id INTEGER NOT NULL DEFAULT 1
    );
  `)
  await db.prepare("INSERT INTO animals (name, dam_name, user_id) VALUES ('Hermonie', 'Sugar', 1)").run()
  await db.prepare("INSERT INTO animals (name, dam_name, user_id) VALUES ('Harry', 'Hermonie', 1)").run()
  const notes = await applyAnimalLinks(db, [
    {
      id: "hermione",
      name: "Hermione",
      nickname: "",
      breed: "Miniature Jersey",
      sex: "Heifer",
      birthDate: "2026-04-19",
      height: "21 inches",
      heightKind: "birth",
      registration: "",
      dam: "Rainy",
      sire: "Tommy",
      offspring: "",
      price: "",
      status: "for-sale",
      tags: [],
      description: "On the site",
    },
  ])
  const renamed = (await db.prepare("SELECT name, website_id, website_status FROM animals WHERE id = 1").get()) as { name: string; website_id: string; website_status: string }
  assert.equal(renamed.name, "Hermione")
  assert.equal(renamed.website_id, "hermione")
  assert.equal(renamed.website_status, "for-sale")
  const calf = (await db.prepare("SELECT dam_name FROM animals WHERE name = 'Harry'").get()) as { dam_name: string }
  assert.equal(calf.dam_name, "Hermione")
  assert.match(notes.join(" "), /was not changed|was not edited/)
  await db.close()
})

test("API errors surface the JSON error string", async () => {
  const fetchImpl: typeof fetch = async () =>
    new Response(JSON.stringify({ error: "Category does not exist" }), { status: 400, headers: { "Content-Type": "application/json" } })
  const client = createMmfClient({ baseUrl: "http://example.test/api", apiKey: "test-key" }, fetchImpl)
  await assert.rejects(() => client.request("POST", "/products", { name: "Jerky" }), (error: unknown) => {
    assert.ok(error instanceof MmfError)
    assert.equal(error.message, "Category does not exist")
    return true
  })
})
