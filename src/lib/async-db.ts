import { AsyncLocalStorage } from "node:async_hooks"
import fs from "fs"
import path from "path"
import type { HerdDatabase } from "./sqlite"

export type RunResult = { lastInsertRowid: number; changes: number }

export interface AsyncStatement {
  run(...args: unknown[]): Promise<RunResult>
  get(...args: unknown[]): Promise<unknown>
  all(...args: unknown[]): Promise<unknown[]>
}

export interface AsyncDb {
  exec(sql: string): Promise<void>
  prepare(sql: string): AsyncStatement
  pragma(source: string): Promise<void>
  transaction<T>(fn: () => Promise<T>): () => Promise<T>
  close(): Promise<void>
}

type D1Result = { meta?: { last_row_id?: number; changes?: number } }
type D1Prepared = {
  bind(...values: unknown[]): D1Prepared
  first(): Promise<Record<string, unknown> | null>
  all(): Promise<{ results?: Record<string, unknown>[] }>
  run(): Promise<D1Result>
}
type D1Like = {
  prepare(sql: string): D1Prepared
  exec(sql: string): Promise<unknown>
}

const sqliteScope = new AsyncLocalStorage<true>()
let sqliteTail: Promise<void> = Promise.resolve()

function withSqliteLock<T>(fn: () => Promise<T>): Promise<T> {
  if (sqliteScope.getStore()) return fn()
  const run = sqliteTail.then(() => sqliteScope.run(true, fn))
  sqliteTail = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function readNamed(obj: Record<string, unknown>, key: string) {
  if (Object.prototype.hasOwnProperty.call(obj, key)) return obj[key]
  if (Object.prototype.hasOwnProperty.call(obj, `@${key}`)) return obj[`@${key}`]
  if (Object.prototype.hasOwnProperty.call(obj, `:${key}`)) return obj[`:${key}`]
  if (Object.prototype.hasOwnProperty.call(obj, `$${key}`)) return obj[`$${key}`]
  return null
}

export function boundSql(sql: string, args: unknown[]) {
  if (args.length === 1 && isPlainObject(args[0]) && /[@:$][A-Za-z_]/.test(sql)) {
    const names: string[] = []
    const query = sql.replace(/[@:$][A-Za-z_][A-Za-z0-9_]*/g, (token) => {
      names.push(token.slice(1))
      return "?"
    })
    return {
      sql: query,
      values: names.map((name) => {
        const value = readNamed(args[0] as Record<string, unknown>, name)
        return value === undefined ? null : value
      }),
    }
  }
  return { sql, values: args.map((value) => (value === undefined ? null : value)) }
}

export function wrapSqlite(db: HerdDatabase): AsyncDb {
  return {
    exec(sql) {
      return withSqliteLock(async () => {
        db.exec(sql)
      })
    },
    prepare(sql) {
      const stmt = db.prepare(sql)
      return {
        run(...args) {
          return withSqliteLock(async () => stmt.run(...args))
        },
        get(...args) {
          return withSqliteLock(async () => stmt.get(...args))
        },
        all(...args) {
          return withSqliteLock(async () => stmt.all(...args))
        },
      }
    },
    pragma(source) {
      return withSqliteLock(async () => {
        try {
          db.pragma(source)
        } catch (error) {
          if (!source.trim().toLowerCase().startsWith("journal_mode")) throw error
        }
      })
    },
    transaction(fn) {
      return () =>
        withSqliteLock(async () => {
          db.exec("BEGIN")
          try {
            const result = await fn()
            db.exec("COMMIT")
            return result
          } catch (error) {
            try {
              db.exec("ROLLBACK")
            } catch {
              // Already closed.
            }
            throw error
          }
        })
    },
    async close() {
      await withSqliteLock(async () => {
        db.close()
      })
    },
  }
}

export function d1Database(d1: D1Like): AsyncDb {
  function statement(sql: string): AsyncStatement {
    return {
      async run(...args) {
        const bound = boundSql(sql, args)
        const prepared = d1.prepare(bound.sql)
        const result = bound.values.length ? await prepared.bind(...bound.values).run() : await prepared.run()
        return { lastInsertRowid: Number(result.meta?.last_row_id || 0), changes: Number(result.meta?.changes || 0) }
      },
      async get(...args) {
        const bound = boundSql(sql, args)
        const prepared = d1.prepare(bound.sql)
        const row = bound.values.length ? await prepared.bind(...bound.values).first() : await prepared.first()
        return row ?? undefined
      },
      async all(...args) {
        const bound = boundSql(sql, args)
        const prepared = d1.prepare(bound.sql)
        const result = bound.values.length ? await prepared.bind(...bound.values).all() : await prepared.all()
        return result.results || []
      },
    }
  }
  return {
    async exec(sql) {
      const statements = sql
        .split(";")
        .map((statement) => statement.trim())
        .filter((statement) => statement && !statement.startsWith("--"))
      for (const statement of statements) {
        await d1.prepare(statement).run()
      }
    },
    prepare: statement,
    async pragma(source) {
      if (source.trim().toLowerCase().startsWith("journal_mode")) return
      await d1.exec(`PRAGMA ${source}`)
    },
    transaction(fn) {
      return () => fn()
    },
    async close() {},
  }
}

export function onWorkers() {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers"
}

export async function openAppDatabase(): Promise<AsyncDb> {
  if (onWorkers()) {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare")
    const { env } = await getCloudflareContext({ async: true })
    const binding = (env as { DB?: D1Like }).DB
    if (!binding) throw new Error("The D1 binding DB is missing. Set it in wrangler.toml, then restart.")
    return d1Database(binding)
  }
  const { openDatabaseSync } = await import("./sqlite")
  const file = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "herd.sqlite")
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true })
  return wrapSqlite(openDatabaseSync(file))
}
