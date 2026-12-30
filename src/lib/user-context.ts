export type Viewer = {
  userId: number
  email: string
  role: "owner" | "user"
  sid: string
  farmName: string | null
}

export async function viewer(): Promise<Viewer> {
  const { currentSession } = await import("./auth")
  const session = await currentSession()
  if (!session) throw new Error("Sign in required.")
  return session
}

export async function viewerId(explicit?: number) {
  if (explicit) return explicit
  return (await viewer()).userId
}
