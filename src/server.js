import { reviewMaterial, exampleText } from './materials.js'
import http from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { openStore } from './store.js'
import { draftService } from './draft.js'
const assets = {
  '/studies': ['../web/studies.html', 'text/html'],
  '/studies.js': ['../web/studies.js', 'text/javascript'],
  '/report.js': ['../web/report.js', 'text/javascript'],
  '/withdrawal.js': ['../web/withdrawal.js', 'text/javascript'],
  '/studies.css': ['../web/studies.css', 'text/css'],
  '/': ['../web/studio.html', 'text/html'],
  '/studio': ['../web/studio.html', 'text/html'],
  '/research.js': ['../web/research.js', 'text/javascript'],
  '/research.css': ['../web/research.css', 'text/css'],
  '/studio.css': ['../web/studio.css', 'text/css'],
  '/studio.js': ['../web/studio.js', 'text/javascript'],
  '/art.js': ['../web/art.js', 'text/javascript'],
  '/lab': ['../web/index.html', 'text/html'],
  '/ui.js': ['../web/ui.js', 'text/javascript'],
  '/engine.js': ['./engine.js', 'text/javascript'],
  '/example.json': ['../examples/study.json', 'application/json'],
}
export function server(db, drafts = draftService()) {
  const app = http.createServer(async (req, res) => {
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
        if (req.url === '/api/studio/events') return send(200, db.getStudio().events())
        if (req.url === '/api/studio') {
          const studio = db.getStudio()
          studio.sync()
          return send(200, { ...studio.list(), model: drafts.model, exampleText })
        }
        const route = req.url.match(/^\/api\/studio\/([a-f0-9-]{36})(?:\?day=([0-9]+))?$/)
        if (route)
          return send(
            200,
            db.getStudio().detail(route[1], route[2] === undefined ? undefined : Number(route[2])),
          )
        if (req.url === '/api/runs') return send(200, db.list())
        if (/^\/api\/runs\/[a-f\d]{20}$/.test(req.url))
          return send(200, db.get(req.url.split('/').at(-1)))
      }
      if (
        req.method === 'POST' &&
        [
          '/api/runs',
          '/api/studio',
          '/api/studio/draft',
          '/api/studio/material',
          '/api/studio/interview',
          '/api/studio/study',
          '/api/studio/recall',
          '/api/studio/withdrawal-preview',
        ].includes(req.url)
      ) {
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
        let data
        try {
          data = JSON.parse(Buffer.concat(parts).toString())
        } catch {
          return send(400, { error: '请提交合法的 JSON' })
        }
        if (req.url === '/api/studio/material') return send(200, await reviewMaterial(data, drafts))
        if (req.url === '/api/studio/study')
          return send(200, await db.getStudio().study(data, drafts))
        if (req.url === '/api/studio/interview')
          return send(200, await db.getStudio().interview(data, drafts))
        if (req.url === '/api/studio/recall') return send(200, db.getStudio().recallAt(data))
        if (req.url === '/api/studio/withdrawal-preview')
          return send(200, db.getStudio().previewWithdrawal(data))
        if (req.url === '/api/studio/draft') return send(200, await drafts.generate(data))
        if (req.url === '/api/studio') return send(200, db.getStudio().mutate(data))
        const { spec, parent } = data
        return send(200, db.save(spec, parent))
      }
      send(404, { error: 'Not found' })
    } catch (e) {
      if (req.url.startsWith('/api/studio') && !e.status)
        return send(500, { error: '工作台暂时不可用，请重新加载' })
      send(e.status ?? 400, { error: e.message })
    }
  })
  // No scheduled model calls. Enabling the local clock only updates SQLite.
  const timer = setInterval(() => {
    try {
      db.getStudio().sync()
    } catch {
      console.error('Studio clock will retry in one minute.')
    }
  }, 60000)
  timer.unref()
  app.once('close', () => clearInterval(timer))
  return app
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = openStore(undefined, false, { seed: process.env.PANEL_DEMO !== '0' })
  let path = process.env.PANEL_GGUF
  if (process.argv[2] === '--local-model') {
    path = process.argv[3] || path
    if (!path) {
      const { readdirSync, existsSync } = await import('node:fs')
      const { join } = await import('node:path')
      const dir = '.panel-lab/models'
      const files = (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []).filter(
        (entry) => entry.isFile() && /\.gguf$/i.test(entry.name),
      )
      if (files.length !== 1)
        throw new Error('请用 npm run start:ai -- 模型文件路径 指定一个 GGUF 文件')
      path = join(dir, files[0].name)
    }
  }
  const drafts = path ? await (await import('./on-device.js')).onDevice(path) : draftService()
  const app = server(db, drafts)
  app.listen(Number(process.env.PORT ?? 4317), '127.0.0.1', () =>
    console.log('Panel Lab http://127.0.0.1:' + app.address().port),
  )
  app.on('close', db.close)
}
