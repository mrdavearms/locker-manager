import { describe, expect, it } from 'vitest'
import { DEFAULT_TERMS } from '../../src/shared/terminology'
import { noStudents } from '../../src/renderer/src/lib/noStudents'

const say = (
  filter: Parameters<typeof noStudents>[0]['filter'],
  searching = false,
  enrolled = 20
): ReturnType<typeof noStudents> =>
  noStudents({ filter, searching, enrolled, terms: DEFAULT_TERMS })

describe('an empty Students list', () => {
  it('offers an import only when the school has no students yet', () => {
    expect(say('current', false, 0)).toMatchObject({ title: 'No students yet', first: true })
    expect(say('no_locker', false, 0).first).toBe(false)
    expect(say('current', true).first).toBe(false)
  })
  it('blames the search when there is one', () => {
    expect(say('left', true).title).toBe('Nobody on this list matches your search')
  })
  it('says what each list is for', () => {
    const lists = ['no_locker', 'possible_leavers', 'name_check', 'left'] as const
    const titles = lists.map((f) => say(f).title)
    expect(new Set(titles).size).toBe(lists.length)
    for (const f of lists) expect(say(f).body).not.toBe('')
  })
  it('uses the school’s own words', () => {
    const terms = { ...DEFAULT_TERMS, locker: { one: 'Cubby', many: 'Cubbies' } }
    const texts = [true, false].map((searching) =>
      Object.values(noStudents({ filter: 'no_locker', searching, enrolled: 5, terms })).join(' ')
    )
    for (const text of texts) {
      expect(text).toMatch(/cubby/)
      expect(text).not.toMatch(/locker/i)
    }
  })
})
