import { AsyncLocalStorage } from "node:async_hooks"

export type Viewer = {
  userId: number
  email: string
  role: "owner" | "user"
  sid: string
  farmName: string | null
}

const store = new AsyncLocalStorage<Viewer>()

export function setViewer(viewer: Viewer) {
  store.enterWith(viewer)
}

export function peekViewer() {
  return store.getStore()
}

export async function viewer(): Promise<Viewer> {
  const existing = store.getStore()
  if (existing) return existing
  const { currentSession } = await import("./auth")
  const session = await currentSession()
  if (!session) throw new Error("Sign in required.")
  return session
}

export async function viewerId() {
  return (await viewer()).userId
}
