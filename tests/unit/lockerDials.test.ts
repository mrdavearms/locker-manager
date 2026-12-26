import { expect, it } from 'vitest'
import { listLockers } from '../../src/main/repos/locations'
import { replaceLock } from '../../src/main/repos/locks'
import { allocatedDemo } from './fixtures'

it('lists the dials of the lock on each locker now, and none for a keyed lock', async () => {
  const { db, ctx } = await allocatedDemo()
  const [a, b] = listLockers(db)
  db.run('UPDATE lock SET dials = 3, positions_per_dial = 40 WHERE id = $id', { $id: a!.lockId! })
  replaceLock(db, ctx, b!.id, {
    old: 'lost',
    lock: { type: 'keyed_padlock', dials: 4, positionsPerDial: 10 },
    code: null,
    serial: null
  })
  const now = listLockers(db)
  expect(now[0]).toMatchObject({ lockDials: 3, lockPositionsPerDial: 40 })
  expect(now[1]).toMatchObject({ lockDials: null, lockPositionsPerDial: null })
})
