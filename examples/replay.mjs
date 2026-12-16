// Reproduce the three checkpoints from the README using only fictional seed data.
// Run from the repository root with Node.js 24. No local workspace is opened.
import assert from 'node:assert/strict'
import { openStore } from '../src/store.js'

const db = openStore(':memory:')
try {
  const studio = db.getStudio()
  const { people, revision } = studio.list()
  const lin = people.find((person) => person.demo && person.profile.avatar === 0)
  studio.mutate({ op: 'advance', days: 3, revision })

  console.log('Lin Zhiyao | Simulated openness to a trial (0-100)')
  for (const [day, score, visible, event] of [
    [4, 47, [1, 2], 'A migration lost permission settings.'],
    [12, 86, [1, 3, 4, 5, 6], 'A colleague demonstrated a narrower sync scope.'],
    [15, 55, [1, 3, 4, 5, 6, 7], 'A teammate mentioned a free alternative.'],
  ]) {
    const { snapshot } = await studio.interview({
      op: 'start',
      id: lin.id,
      day,
      revision: studio.list().revision,
      mode: 'local',
      limit: 1,
    })
    const ids = snapshot.memories.map((m) => m.id).sort((a, b) => a - b)
    assert.equal(snapshot.score, score)
    assert.deepEqual(ids, visible)
    console.log(`Day ${String(day).padStart(2)} | ${snapshot.score} | ${event}`)
    console.log('         Recallable evidence:', ids.map((id) => 'M' + id).join(', '))
  }
  console.log('Verified: M7 enters the interview on day 15. M2 has faded by day 12.')
} finally {
  db.close()
}
