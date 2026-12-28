// Loopback-only test transport. No real email or credentials are used.
import http from 'node:http'
import { once } from 'node:events'
export async function inbox() {
  const codes = new Map()
  const server = http.createServer(async (req, res) => {
    if (req.url !== '/test-otp' || req.method !== 'POST') {
      res.writeHead(404)
      res.end()
      return
    }
    try {
      let s = ''
      for await (const chunk of req) {
        s += chunk
        if (s.length > 1024) throw Error()
      }
      const { email, otp } = JSON.parse(s)
      if (!email.endsWith('@example.test') || !/^\d{6}$/.test(otp)) throw Error()
      codes.set(email, otp)
      res.writeHead(204)
    } catch {
      res.writeHead(400)
    }
    res.end()
  })
  server.listen(9038, '127.0.0.1')
  await once(server, 'listening')
  return { codes, close: () => server.close() }
}
