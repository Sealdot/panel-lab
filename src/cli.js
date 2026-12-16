import { readFileSync } from 'node:fs'
import { openStore } from './store.js'
const [op, a, b, c, d] = process.argv.slice(2)
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const brief = ({ id, parent, engine, totals }) => ({
  id,
  parent,
  engine,
  kind: 'simulation',
  final: Object.fromEntries(Object.entries(totals).map(([k, days]) => [k, days.at(-1)])),
})
const usage =
  'node src/cli.js run FILE | list | show ID | trace ID PERSON [MODE] [DAY] | fork ID PATCH | advance ID DAY | score ID OUTCOME'
if (!op || op === '--help') {
  console.log(usage)
  process.exit(0)
}
const db = openStore()
try {
  const commands = {
    run: () => brief(db.save(read(a))),
    list: () => db.list(),
    show: () => db.get(a),
    trace: () => db.trace(a, Number(b), c, d ? Number(d) : undefined),
    fork: () => brief(db.branch(a, read(b))),
    advance: () => brief(db.advance(a, Number(b))),
    score: () => db.score(a, read(b)),
  }
  if (!Object.hasOwn(commands, op)) throw new Error(usage)
  console.log(JSON.stringify(commands[op](), null, 2))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  db.close()
}
