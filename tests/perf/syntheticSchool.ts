import type { OperatorContext } from '../../src/main/db/context'
import { newId, stamp } from '../../src/main/db/context'
import type { LockerDb } from '../../src/main/db/db'
import { createNewDatabase } from '../../src/main/db/newFile'
import { generateDemoSchool, type DemoStudent } from '../../src/main/demo/demoSchool'
import { planBulkLockers } from '../../src/main/locations/lockerNumbers'
import { commitDraft, draftAllocation, savedPlan } from '../../src/main/repos/assignments'
import { generateYearSet } from '../../src/main/repos/codes'
import { addLockers, createArea, createBank } from '../../src/main/repos/locations'
import { DEFAULT_LOCK } from '../../src/shared/locks'

// A SYNTHETIC school of any size for the speed baseline: invented names from the
// demo generator, one locker per student, two year levels in two areas. It is
// built in memory and written only to temporary folders, never to the repository.

/** `count` invented students, made by running the demo generator over and over. */
function students(count: number): DemoStudent[] {
  const out: DemoStudent[] = []
  for (let seed = 2026; out.length < count; seed++) out.push(...generateDemoSchool(seed).students)
  return out
    .slice(0, count)
    .map((s, i) => ({ ...s, externalId: `SYN${String(i + 1).padStart(5, '0')}` }))
}

/** The school before allocation, with next year's code set made. */
export async function unallocatedSchool(
  count: number,
  ctx: OperatorContext,
  appVersion: string
): Promise<Uint8Array> {
  const db = await createNewDatabase(ctx, {
    schoolName: `SYNTHETIC Speed School ${count}`,
    appVersion
  })
  db.transaction(() => {
    const half = Math.ceil(count / 2)
    for (const [year, from, to] of [
      ['7', 1, half],
      ['8', half + 1, count]
    ] as const) {
      const areaId = createArea(db, ctx, { name: `Year ${year} side`, defaultYearLevels: [year] })
      const bankId = createBank(db, ctx, { areaId, name: `Year ${year} bank` })
      addLockers(db, ctx, {
        bankId,
        planned: planBulkLockers({
          prefix: '',
          from,
          to,
          padTo: 0,
          tiers: 3,
          order: 'down_then_across'
        }),
        lock: DEFAULT_LOCK
      })
    }
    const s = stamp(ctx)
    const ts = { $c: s.created_at, $by: s.updated_by }
    for (const st of students(count)) {
      db.run(
        `INSERT INTO student (id, external_id, first_name_raw, last_name_raw, first_name, last_name, year_level, group_code,
                              first_seen, last_seen, created_at, updated_at, updated_by)
         VALUES ($id, $e, $fr, $lr, $f, $l, $y, $g, $c, $c, $c, $c, $by)`,
        {
          $id: newId(),
          $e: st.externalId,
          $fr: st.firstNameRaw,
          $lr: st.lastNameRaw,
          $f: st.firstName,
          $l: st.lastName,
          $y: st.yearLevel,
          $g: st.groupCode,
          ...ts
        }
      )
    }
    // A new file already leaves the ZZZ group out of allocation.
    generateYearSet(db, ctx, { name: 'SYNTHETIC set', schoolYearId: null, seed: 'speed' })
  })
  const bytes = db.export()
  db.close()
  return bytes
}

/** The whole-school allocation with a code for every locker given out. */
export function allocate(db: LockerDb, ctx: OperatorContext): number {
  return db.transaction(() => {
    const { draft } = draftAllocation(db, savedPlan(db))
    return commitDraft(db, ctx, draft.assignments, { issueCodes: true }).assigned
  })
}
