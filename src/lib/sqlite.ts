import fs from "fs"
import path from "path"
import { createRequire } from "module"

declare function require(id: string): unknown

function sqlJsModule() {
  return require("sql.js")
}

function loadNodeSqlite() {
  const from = process.cwd() + "/package.json"
  const create =
    typeof require === "function"
      ? (require("module") as { createRequire: (path: string) => (id: string) => unknown }).createRequire
      : createRequire
  return create(from)("node:" + "sqlite")
}

export type RunResult = { lastInsertRowid: number; changes: number }

export interface Statement {
  run(...args: unknown[]): RunResult
  get(...args: unknown[]): unknown
  all(...args: unknown[]): unknown[]
}

export interface HerdDatabase {
  exec(sql: string): void
  prepare(sql: string): Statement
  pragma(source: string): void
  transaction<T>(fn: () => T): () => T
  close(): void
}

type SqlJsStatement = {
  bind(values: unknown[] | Record<string, unknown>): void
  step(): boolean
  getAsObject(): Record<string, unknown>
  free(): void
}

type SqlJsDatabase = {
  exec(sql: string): void
  prepare(sql: string): SqlJsStatement
  export(): Uint8Array
  close(): void
}

type SqlJsStatic = {
  Database: new (data?: Uint8Array) => SqlJsDatabase
}

type NodeStatement = {
  run(...args: unknown[]): { lastInsertRowid: number | bigint; changes: number }
  get(...args: unknown[]): unknown
  all(...args: unknown[]): unknown[]
}

type NodeDatabase = {
  exec(sql: string): void
  prepare(sql: string): NodeStatement
  close(): void
}

type DriverState = {
  __herdDriver?: "node" | "sqljs"
  __herdSql?: SqlJsStatic
  __herdDriverLogged?: boolean
  __herdReady?: Promise<void>
}

function state(): DriverState {
  return globalThis as DriverState
}

export function chooseDriver(): "node" | "sqljs" {
  const forced = process.env.HERDBOOK_SQLITE
  if (forced === "sqljs") return "sqljs"
  if (forced === "node") return "node"
  const [major, minor] = process.versions.node.split(".").map(Number)
  const builtin = major > 22 || (major === 22 && minor >= 5)
  if (!builtin) return "sqljs"
  try {
    loadNodeSqlite()
    return "node"
  } catch {
    return "sqljs"
  }
}

function logDriver(driver: "node" | "sqljs") {
  const g = state()
  if (g.__herdDriverLogged) return
  g.__herdDriverLogged = true
  console.log(`Herd Book database driver: ${driver} on Node.js ${process.version}. No native modules.`)
}

export function sqlWasmPath(): string {
  const candidates = [
    path.join(process.cwd(), "sql-wasm.wasm"),
    path.join(process.cwd(), "node_modules", "sql.js", "dist", "sql-wasm.wasm"),
  ]
  const found = candidates.find((candidate) => fs.existsSync(candidate))
  if (!found) {
    throw new Error("sql-wasm.wasm was not found next to the app or in sql.js. The HostGator zip must include that file.")
  }
  return found
}

async function loadSqlJs(): Promise<SqlJsStatic> {
  const g = state()
  if (g.__herdSql) return g.__herdSql
  const initSqlJs = sqlJsModule() as (opts: { wasmBinary: Buffer }) => Promise<SqlJsStatic>
  const wasm = fs.readFileSync(sqlWasmPath())
  const SQL = await initSqlJs({ wasmBinary: wasm })
  g.__herdSql = SQL
  g.__herdDriver = "sqljs"
  return SQL
}

export function ensureDatabaseReady(): Promise<void> {
  const g = state()
  if (!g.__herdReady) {
    g.__herdReady = (async () => {
      const wanted = chooseDriver()
      if (wanted === "node") {
        try {
          loadNodeSqlite()
          g.__herdDriver = "node"
          logDriver("node")
          return
        } catch (error) {
          console.error("node:sqlite did not load. Using sql.js instead.", error)
        }
      }
      await loadSqlJs()
      logDriver("sqljs")
    })()
  }
  return g.__herdReady
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value) && !Buffer.isBuffer(value)
}

function normalizeArgs(args: unknown[]): unknown[] {
  if (args.length === 1 && isPlainObject(args[0])) {
    const out: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(args[0])) out[key] = value === undefined ? null : value
    return [out]
  }
  return args.map((value) => (value === undefined ? null : value))
}

function readNamed(obj: Record<string, unknown>, key: string) {
  if (Object.prototype.hasOwnProperty.call(obj, key)) return obj[key]
  if (Object.prototype.hasOwnProperty.call(obj, `@${key}`)) return obj[`@${key}`]
  if (Object.prototype.hasOwnProperty.call(obj, `:${key}`)) return obj[`:${key}`]
  if (Object.prototype.hasOwnProperty.call(obj, `$${key}`)) return obj[`$${key}`]
  return null
}

function namedParams(sql: string, obj: Record<string, unknown>, prefix: boolean) {
  const wanted = new Set<string>()
  for (const match of sql.matchAll(/[@:$][A-Za-z_][A-Za-z0-9_]*/g)) wanted.add(match[0].slice(1))
  const out: Record<string, unknown> = {}
  for (const key of wanted) {
    const value = readNamed(obj, key)
    out[prefix ? `@${key}` : key] = value === undefined ? null : value
  }
  return out
}

function boundArgs(sql: string, args: unknown[], prefix: boolean): unknown[] | Record<string, unknown> {
  const norm = normalizeArgs(args)
  if (norm.length === 1 && isPlainObject(norm[0]) && /[@:$][A-Za-z_]/.test(sql)) return namedParams(sql, norm[0], prefix)
  return norm
}

function plain(row: unknown) {
  if (row == null || typeof row !== "object") return row
  return { ...(row as Record<string, unknown>) }
}

function openNode(file: string): HerdDatabase {
  const { DatabaseSync } = loadNodeSqlite() as {
    DatabaseSync: new (path: string, options?: { readBigInts?: boolean }) => NodeDatabase
  }
  const raw = new DatabaseSync(file, { readBigInts: false })
  let depth = 0
  const wrap = (sql: string, stmt: NodeStatement): Statement => ({
    run(...args: unknown[]) {
      const bound = boundArgs(sql, args, false)
      const result = Array.isArray(bound) ? stmt.run(...bound) : stmt.run(bound)
      return { lastInsertRowid: Number(result.lastInsertRowid), changes: Number(result.changes) }
    },
    get(...args: unknown[]) {
      const bound = boundArgs(sql, args, false)
      const row = Array.isArray(bound) ? stmt.get(...bound) : stmt.get(bound)
      return plain(row)
    },
    all(...args: unknown[]) {
      const bound = boundArgs(sql, args, false)
      const rows = Array.isArray(bound) ? stmt.all(...bound) : stmt.all(bound)
      return rows.map((row) => plain(row))
    },
  })
  return {
    exec(sql: string) {
      const command = sql.trim().toUpperCase()
      if (command === "BEGIN") depth += 1
      raw.exec(sql)
      if (command === "COMMIT" || command === "ROLLBACK") depth = Math.max(0, depth - 1)
    },
    prepare(sql: string) {
      return wrap(sql, raw.prepare(sql))
    },
    pragma(source: string) {
      raw.exec(`PRAGMA ${source}`)
    },
    transaction<T>(fn: () => T) {
      return () => {
        raw.exec("BEGIN")
        depth += 1
        try {
          const result = fn()
          raw.exec("COMMIT")
          depth = Math.max(0, depth - 1)
          return result
        } catch (error) {
          try {
            raw.exec("ROLLBACK")
          } catch {
            // The statement may already have rolled the transaction back.
          }
          depth = Math.max(0, depth - 1)
          throw error
        }
      }
    },
    close() {
      try {
        raw.exec("PRAGMA wal_checkpoint(TRUNCATE)")
      } catch {
        // An in-memory database has nothing to checkpoint.
      }
      raw.close()
    },
  }
}

function openSqlJs(SQL: SqlJsStatic, file: string): HerdDatabase {
  const existing = file !== ":memory:" && fs.existsSync(file) ? new Uint8Array(fs.readFileSync(file)) : undefined
  const raw = existing ? new SQL.Database(existing) : new SQL.Database()
  let depth = 0

  function persist() {
    if (file === ":memory:" || depth > 0) return
    const dir = path.dirname(file)
    fs.mkdirSync(dir, { recursive: true })
    const tmp = `${file}.tmp`
    fs.writeFileSync(tmp, Buffer.from(raw.export()))
    fs.renameSync(tmp, file)
  }

  function result(): RunResult {
    const stmt = raw.prepare("SELECT last_insert_rowid() AS id, changes() AS changes")
    stmt.step()
    const row = stmt.getAsObject()
    stmt.free()
    return { lastInsertRowid: Number(row.id || 0), changes: Number(row.changes || 0) }
  }

  return {
    exec(sql: string) {
      const command = sql.trim().toUpperCase()
      if (command === "BEGIN") {
        depth += 1
        raw.exec("BEGIN")
        return
      }
      raw.exec(sql)
      if (command === "COMMIT" || command === "ROLLBACK") depth = Math.max(0, depth - 1)
      if (depth === 0) persist()
    },
    prepare(sql: string): Statement {
      return {
        run(...args: unknown[]) {
          const stmt = raw.prepare(sql)
          try {
            const bound = boundArgs(sql, args, true)
            if (Array.isArray(bound) ? bound.length > 0 : Object.keys(bound).length > 0) stmt.bind(bound)
            stmt.step()
          } finally {
            stmt.free()
          }
          const info = result()
          persist()
          return info
        },
        get(...args: unknown[]) {
          const stmt = raw.prepare(sql)
          try {
            const bound = boundArgs(sql, args, true)
            if (Array.isArray(bound) ? bound.length > 0 : Object.keys(bound).length > 0) stmt.bind(bound)
            if (!stmt.step()) return undefined
            return plain(stmt.getAsObject())
          } finally {
            stmt.free()
          }
        },
        all(...args: unknown[]) {
          const stmt = raw.prepare(sql)
          const rows: unknown[] = []
          try {
            const bound = boundArgs(sql, args, true)
            if (Array.isArray(bound) ? bound.length > 0 : Object.keys(bound).length > 0) stmt.bind(bound)
            while (stmt.step()) rows.push(plain(stmt.getAsObject()))
          } finally {
            stmt.free()
          }
          return rows
        },
      }
    },
    pragma(source: string) {
      if (source.trim().toLowerCase().startsWith("journal_mode")) return
      raw.exec(`PRAGMA ${source}`)
      persist()
    },
    transaction<T>(fn: () => T) {
      return () => {
        raw.exec("BEGIN")
        depth += 1
        try {
          const value = fn()
          raw.exec("COMMIT")
          depth = Math.max(0, depth - 1)
          persist()
          return value
        } catch (error) {
          try {
            raw.exec("ROLLBACK")
          } catch {
            // Already rolled back.
          }
          depth = Math.max(0, depth - 1)
          throw error
        }
      }
    },
    close() {
      persist()
      raw.close()
    },
  }
}

export function openDatabaseSync(file: string): HerdDatabase {
  const g = state()
  const driver = g.__herdDriver || chooseDriver()
  if (driver === "sqljs") {
    if (!g.__herdSql) {
      throw new Error("sql.js is not ready. The server must finish starting before it opens the herd database.")
    }
    return openSqlJs(g.__herdSql, file)
  }
  return openNode(file)
}
