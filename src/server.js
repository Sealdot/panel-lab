import http from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { openStore } from './store.js'
const assets = {
  '/': ['../web/index.html', 'text/html'],
  '/ui.js': ['../web/ui.js', 'text/javascript'],
  '/engine.js': ['./engine.js', 'text/javascript'],
  '/example.json': ['../examples/study.json', 'application/json'],
}
export function server(db) {
  return http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    )
    const send = (status, data) => {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(data))
    }
    const host = '127.0.0.1:' + req.socket.localPort
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== 'http://' + host)
    )
      return send(403, { error: 'Local requests only' })
    try {
      if (req.method === 'GET') {
        if (Object.hasOwn(assets, req.url)) {
          const [file, mime] = assets[req.url]
          const data = readFileSync(new URL(file, import.meta.url))
          res.writeHead(200, { 'content-type': mime + '; charset=utf-8' })
          res.end(data)
          return
        }
        if (req.url === '/api/runs') return send(200, db.list())
        if (/^\/api\/runs\/[a-f\d]{20}$/.test(req.url))
          return send(200, db.get(req.url.split('/').at(-1)))
      }
      if (req.method === 'POST' && req.url === '/api/runs') {
        if (
          req.headers['content-type'] !== 'application/json' ||
          req.headers.origin !== 'http://' + host
        )
          return send(403, { error: 'Expected same-origin JSON' })
        let size = 0,
          parts = []
        for await (const chunk of req) {
          size += chunk.length
          if (size > 512000) return send(413, { error: 'Too large' })
          parts.push(chunk)
        }
        const { spec, parent } = JSON.parse(Buffer.concat(parts).toString())
        return send(200, db.save(spec, parent))
      }
      send(404, { error: 'Not found' })
    } catch (e) {
      send(400, { error: e.message })
    }
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = openStore()
  const app = server(db)
  app.listen(Number(process.env.PORT ?? 4317), '127.0.0.1', () =>
    console.log('Panel Lab http://127.0.0.1:' + app.address().port),
  )
  app.on('close', db.close)
}
