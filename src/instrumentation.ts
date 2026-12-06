export async function register() {
  // The database opens on the first request. Importing the SQLite driver here
  // pulls Node modules into the edge bundle, which the Cloudflare build rejects.
}
