// Measures only the rules, excluding disk, HTTP, interviews and the UI.
import { cpus, arch, platform } from 'node:os'
import { performance } from 'node:perf_hooks'
import { compare, modes, version } from '../src/engine.js'
import spec from '../examples/study.json' with { type: 'json' }

const warmups = 5
const repeats = 40
for (let i = 0; i < warmups; i++) compare(spec)
const times = Array.from({ length: repeats }, () => {
  const start = performance.now()
  compare(spec)
  return performance.now() - start
}).sort((a, b) => a - b)
const percentile = (p) => Number(times[Math.ceil(p * times.length) - 1].toFixed(2))
console.log(
  JSON.stringify(
    {
      engine: version,
      node: process.version,
      system: [platform(), arch(), cpus()[0]?.model],
      people: 500,
      seed: spec.seed,
      days: spec.days,
      modes,
      warmups,
      repeats,
      p50ms: percentile(0.5),
      p95ms: percentile(0.95),
    },
    null,
    2,
  ),
)
