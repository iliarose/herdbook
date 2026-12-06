import { defineCloudflareConfig } from "@opennextjs/cloudflare"

// Dummy caches avoid R2. Enabling R2 on Cloudflare asks for a payment method.
export default defineCloudflareConfig({
  incrementalCache: "dummy",
  tagCache: "dummy",
  queue: "direct",
})
