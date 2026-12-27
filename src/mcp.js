// Minimal, read-only stdio adapter for locally authorized clients.
import { createInterface } from 'node:readline'
import pkg from '../package.json' with { type: 'json' }
import { openStore, defaultDB } from './store.js'
import { fields, ensure } from './engine.js'
const store = openStore(defaultDB(), true)
const schema = (properties = {}, required = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})
const run = { type: 'string', pattern: '^[a-f0-9]{20}$' }
const tools = [
  {
    name: 'list_runs',
    description: 'List the last 100 local simulation versions.',
    inputSchema: schema(),
  },
  {
    name: 'compare_modes',
    description: 'Simulated daily counts by mode. No real customer statements.',
    inputSchema: schema({ run }, ['run']),
  },
  {
    name: 'trace_persona',
    description: 'Inspect fictional contacts and memory up to a selected day.',
    inputSchema: schema(
      {
        run,
        person: { type: 'integer', minimum: 1, maximum: 500 },
        day: { type: 'integer', minimum: 1, maximum: 90 },
      },
      ['run', 'person', 'day'],
    ),
  },
].map((t) => ({ ...t, annotations: { readOnlyHint: true, openWorldHint: false } }))
const content = (data, isError = false) => ({
  content: [{ type: 'text', text: JSON.stringify(data) }],
  isError,
})
let initialized = false
function respond(msg) {
  const { id, method, params } = msg ?? {}
  const error = (code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } })
  if (msg?.jsonrpc !== '2.0' || typeof method !== 'string') return error(-32600, 'Invalid request')
  if (id === undefined) return null
  let result
  if (method === 'initialize') {
    initialized = true
    result = {
      protocolVersion: '2025-11-25',
      capabilities: { tools: {} },
      serverInfo: { name: pkg.name, version: pkg.version },
    }
  } else if (method === 'ping') result = {}
  else if (!initialized) return error(-32600, 'Initialize first')
  else if (method === 'tools/list') result = { tools }
  else if (method === 'tools/call') {
    const tool = tools.find((t) => t.name === params?.name)
    if (!tool) return error(-32602, 'Unknown tool')
    try {
      const a = params.arguments ?? {}
      fields(a, Object.keys(tool.inputSchema.properties))
      ensure(
        tool.inputSchema.required.every((k) => Object.hasOwn(a, k)),
        'Missing arguments',
      )
      if (tool.name === 'list_runs') result = content(store.list())
      if (tool.name === 'compare_modes')
        result = content({ kind: 'simulated', totals: store.get(a.run).totals })
      if (tool.name === 'trace_persona')
        result = content(store.trace(a.run, a.person, 'network', a.day))
    } catch (e) {
      result = content({ message: e.message }, true)
    }
  } else return error(-32601, 'Method not found')
  return { jsonrpc: '2.0', id, result }
}
for await (const line of createInterface({ input: process.stdin })) {
  try {
    const reply = respond(JSON.parse(line))
    if (reply) console.log(JSON.stringify(reply))
  } catch {
    console.log(
      JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }),
    )
  }
}
store.close()
