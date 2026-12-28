// Serves the built app to other devices on the same Wi-Fi, such as an iPad.
// Run: bun run build && bun run serve
import { networkInterfaces } from 'node:os'
import { join, normalize } from 'node:path'

const dist = join(import.meta.dir, '../dist')
const server = Bun.serve({
  hostname: '0.0.0.0',
  port: Number(process.env.PORT ?? 4818),
  async fetch(request) {
    const { pathname } = new URL(request.url)
    const file = Bun.file(join(dist, normalize(pathname === '/' ? '/index.html' : pathname)))
    return (await file.exists()) ? new Response(file) : new Response('Not found', { status: 404 })
  },
})
for (const address of Object.values(networkInterfaces()).flat()) {
  if (address?.family === 'IPv4' && !address.internal) console.log(`http://${address.address}:${server.port}`)
}
